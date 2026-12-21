import { NextRequest, NextResponse } from 'next/server';
import {
  getCloudAccountRecord,
  resolveDelegateTokenOwner,
  saveCloudAccountRecord,
} from '@/lib/admin/cloud-registry';
import { isSystemAdminEmail } from '@/lib/admin/admin-config';
import {
  COMPETITION_GROUPS_INFO,
  CompetitionGroupCategory,
} from '@/types/athlete';
import {
  TrialAthleteEntry,
  TrialBackupData,
  TrialPerformanceEntry,
  TrialPerformanceStatus,
} from '@/types/trials';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
};

function ensureTrialBackup(raw?: TrialBackupData): TrialBackupData {
  return {
    meets: Array.isArray(raw?.meets) ? raw.meets : [],
    athletes: Array.isArray(raw?.athletes) ? raw.athletes : [],
    performances: Array.isArray(raw?.performances) ? raw.performances : [],
    customEvents: Array.isArray(raw?.customEvents) ? raw.customEvents : [],
  };
}

function normalizeDobToIso(raw?: string): string | undefined {
  const s = (raw || '').trim();
  if (!s) return undefined;
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s;
}

async function resolveActiveLink(token?: string | null) {
  const cleanToken = (token || '').trim();
  if (!cleanToken) {
    return { error: 'Missing permission token.', status: 400 as const };
  }

  const ownerEmail = await resolveDelegateTokenOwner(cleanToken);
  if (!ownerEmail) {
    return { error: 'This data-entry link is invalid or has been revoked.', status: 404 as const };
  }

  const { backup } = await getCloudAccountRecord(ownerEmail);
  if (!backup) {
    return { error: 'Owner account not found.', status: 404 as const };
  }

  if (backup.accountStatus === 'suspended' && !isSystemAdminEmail(ownerEmail)) {
    return { error: 'The owner account is currently suspended.', status: 403 as const };
  }

  const link = (backup.delegateLinks || []).find((l) => l.token === cleanToken);
  if (!link || !link.active) {
    return { error: 'This data-entry link has been disabled or revoked by the coach.', status: 403 as const };
  }

  return { ownerEmail, backup, link };
}

/**
 * GET /api/delegate/entry?token=...
 * Loads ONLY the trial data-entry workspace for the authorized delegate link.
 * Never exposes passwordHash, email, other users' data, admin fields, or full app reports.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token');

    const resolved = await resolveActiveLink(token);
    if ('error' in resolved) {
      return NextResponse.json(
        { success: false, message: resolved.error },
        { status: resolved.status, headers: NO_STORE_HEADERS }
      );
    }

    const { backup, link } = resolved;
    const trials = ensureTrialBackup(backup.trials);

    const meets = link.meetId
      ? trials.meets.filter((m) => m.id === link.meetId)
      : trials.meets;
    const effectiveMeets = meets.length > 0 ? meets : trials.meets;
    const meetIdSet = new Set(effectiveMeets.map((m) => m.id));

    const athletes =
      meetIdSet.size > 0
        ? trials.athletes.filter((a) => meetIdSet.has(a.meetId))
        : trials.athletes;
    const performances =
      meetIdSet.size > 0
        ? trials.performances.filter((p) => meetIdSet.has(p.meetId))
        : trials.performances;

    return NextResponse.json(
      {
        success: true,
        coachName: backup.coachName || 'Coach',
        link: {
          label: link.label,
          canEnroll: link.canEnroll,
          meetId: link.meetId,
          entriesCount: link.entriesCount || 0,
          lastUsedAt: link.lastUsedAt,
        },
        trials: {
          meets: effectiveMeets,
          athletes,
          performances,
          customEvents: trials.customEvents || [],
          athleteOrderByCategory: {},
          activeMeetId: link.meetId || effectiveMeets[0]?.id,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load entry workspace.';
    return NextResponse.json(
      { success: false, message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * POST /api/delegate/entry
 * Allows an authorized delegate (without logging in) to:
 *   - action: 'save_mark' -> save/update an athlete's mark/attempts under the coach's account
 *   - action: 'enroll_athlete' -> enroll a new trial athlete under the coach's account
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      token?: string;
      action?: 'save_mark' | 'enroll_athlete';
      // save_mark fields
      meetId?: string;
      trialAthleteId?: string;
      eventId?: string;
      competitionCategory?: CompetitionGroupCategory;
      rawMark?: number | null;
      attempts?: Array<number | null>;
      timingMethod?: 'FAT' | 'hand' | 'transponder';
      status?: TrialPerformanceStatus;
      notes?: string;
      // enroll_athlete fields
      fullName?: string;
      dateOfBirth?: string;
      clubOrSquad?: string;
      selectedEventIds?: string[];
    };

    const resolved = await resolveActiveLink(body.token);
    if ('error' in resolved) {
      return NextResponse.json(
        { success: false, message: resolved.error },
        { status: resolved.status, headers: NO_STORE_HEADERS }
      );
    }

    const { ownerEmail, backup, link } = resolved;
    const trials = ensureTrialBackup(backup.trials);
    const nowIso = new Date().toISOString();

    // Ensure there is always a valid meet
    let targetMeetId = (link.meetId || body.meetId || trials.meets[0]?.id || '').trim();
    if (!targetMeetId || !trials.meets.some((m) => m.id === targetMeetId)) {
      if (trials.meets.length > 0) {
        targetMeetId = trials.meets[0].id;
      } else {
        targetMeetId = `meet-${Date.now()}`;
        trials.meets.push({
          id: targetMeetId,
          name: 'Selection Trials',
          venue: '',
          date: nowIso.split('T')[0],
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }

    if (body.action === 'enroll_athlete') {
      if (!link.canEnroll) {
        return NextResponse.json(
          { success: false, message: 'This link does not have permission to enroll new athletes.' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      const fullName = (body.fullName || '').trim();
      if (!fullName) {
        return NextResponse.json(
          { success: false, message: 'Athlete full name is required.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const category = body.competitionCategory;
      if (!category || !COMPETITION_GROUPS_INFO[category]) {
        return NextResponse.json(
          { success: false, message: 'Please select a valid age group / category.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const catInfo = COMPETITION_GROUPS_INFO[category];
      const newAthlete: TrialAthleteEntry = {
        id: `tath-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        meetId: targetMeetId,
        fullName,
        dateOfBirth: normalizeDobToIso(body.dateOfBirth),
        ageDivision: catInfo.division,
        sex: catInfo.sex,
        competitionCategory: category,
        clubOrSquad: body.clubOrSquad?.trim() || undefined,
        selectedEventIds: Array.isArray(body.selectedEventIds) ? body.selectedEventIds : [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      trials.athletes = [...trials.athletes, newAthlete];

      const updatedLinks = (backup.delegateLinks || []).map((l) =>
        l.token === link.token
          ? { ...l, lastUsedAt: nowIso, entriesCount: (l.entriesCount || 0) + 1 }
          : l
      );

      await saveCloudAccountRecord(ownerEmail, {
        ...backup,
        timestamp: nowIso,
        delegateLinks: updatedLinks,
        trials,
      });

      return NextResponse.json(
        {
          success: true,
          message: `Enrolled ${newAthlete.fullName} under ${backup.coachName || 'Coach'}.`,
          athlete: newAthlete,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'save_mark') {
      const trialAthleteId = (body.trialAthleteId || '').trim();
      const eventId = (body.eventId || '').trim();
      if (!trialAthleteId || !eventId) {
        return NextResponse.json(
          { success: false, message: 'Athlete and event are required.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const athlete = trials.athletes.find((a) => a.id === trialAthleteId);
      if (!athlete) {
        return NextResponse.json(
          { success: false, message: 'Athlete not found.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const competitionCategory = body.competitionCategory || athlete.competitionCategory;
      const status: TrialPerformanceStatus = body.status || 'OK';

      // Normalize attempts
      const cleanAttempts = Array.isArray(body.attempts)
        ? body.attempts.map((v) =>
            typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null
          )
        : undefined;

      const numericRaw =
        typeof body.rawMark === 'number' && Number.isFinite(body.rawMark) && body.rawMark >= 0
          ? body.rawMark
          : undefined;

      const existingIdx = trials.performances.findIndex(
        (p) =>
          p.meetId === athlete.meetId &&
          p.trialAthleteId === athlete.id &&
          p.eventId === eventId
      );

      const entry: TrialPerformanceEntry = {
        id:
          existingIdx >= 0
            ? trials.performances[existingIdx].id
            : `tperf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        meetId: athlete.meetId,
        trialAthleteId: athlete.id,
        eventId,
        competitionCategory,
        attempts: cleanAttempts,
        rawMark: numericRaw,
        timingMethod: body.timingMethod || 'FAT',
        status,
        notes: body.notes?.trim() || undefined,
        updatedAt: nowIso,
      };

      if (existingIdx >= 0) {
        trials.performances = trials.performances.map((p, idx) =>
          idx === existingIdx ? entry : p
        );
      } else {
        trials.performances = [...trials.performances, entry];
      }

      // Ensure the event is listed in the athlete's selectedEventIds so it appears in coach reports
      if (!athlete.selectedEventIds.includes(eventId)) {
        trials.athletes = trials.athletes.map((a) =>
          a.id === athlete.id
            ? {
                ...a,
                selectedEventIds: [...a.selectedEventIds, eventId],
                updatedAt: nowIso,
              }
            : a
        );
      }

      const updatedLinks = (backup.delegateLinks || []).map((l) =>
        l.token === link.token
          ? { ...l, lastUsedAt: nowIso, entriesCount: (l.entriesCount || 0) + 1 }
          : l
      );

      await saveCloudAccountRecord(ownerEmail, {
        ...backup,
        timestamp: nowIso,
        delegateLinks: updatedLinks,
        trials,
      });

      return NextResponse.json(
        {
          success: true,
          message: `Saved mark for ${athlete.fullName}.`,
          entry,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, message: 'Invalid action.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to save data.';
    return NextResponse.json(
      { success: false, message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
