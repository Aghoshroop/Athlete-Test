import { NextRequest, NextResponse } from 'next/server';
import {
  isSystemAdminEmail,
  isValidCoachGmail,
  normalizeEmail,
} from '@/lib/admin/admin-config';
import {
  getActiveCloudStorageInfo,
  getCloudAccountRecord,
  hashAccountPassword,
  recordAccountLoginHeartbeat,
  saveCloudAccountRecord,
  stripSensitiveBackupFields,
  verifyAccountPassword,
} from '@/lib/admin/cloud-registry';
import { CloudBackupPayload } from '@/types/cloud-backup';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
};

/**
 * GET /api/cloud-sync?email=coach@gmail.com
 * Fetches the latest backup payload & account status for the requested Gmail address
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');

    if (!isValidCoachGmail(email)) {
      return NextResponse.json(
        { success: false, message: 'A valid @gmail.com address is required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const cleanEmail = normalizeEmail(email);
    const storageInfo = getActiveCloudStorageInfo();
    const { backup, provider } = await getCloudAccountRecord(cleanEmail);

    if (backup) {
      const accountStatus = isSystemAdminEmail(cleanEmail)
        ? 'active'
        : backup.accountStatus === 'suspended'
        ? 'suspended'
        : 'active';

      const hasPassword = Boolean(backup.passwordHash);
      const safeBackup = stripSensitiveBackupFields(backup);

      return NextResponse.json(
        {
          success: true,
          found: true,
          hasPassword,
          coachName: safeBackup.coachName,
          role: isSystemAdminEmail(cleanEmail) ? 'ADMIN' : 'COACH',
          accountStatus,
          backup: {
            ...safeBackup,
            accountStatus,
          },
          provider,
          persistent: provider !== 'Local Server Storage',
          timestamp: safeBackup.timestamp,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        found: false,
        role: isSystemAdminEmail(cleanEmail) ? 'ADMIN' : 'COACH',
        accountStatus: 'active',
        provider: storageInfo.provider,
        persistent: storageInfo.persistent,
        message: `No cloud backup found yet for ${cleanEmail}. Ready to initialize initial backup.`,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to retrieve cloud backup.';
    console.error('Error fetching cloud backup:', error);
    return NextResponse.json({ success: false, message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

/**
 * POST /api/cloud-sync
 * Stores/updates backup payload OR records login heartbeat for the given Gmail address
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, payload, action, coachName, lastActiveZone, password, clientLastSyncAt } = body as {
      email?: string;
      payload?: CloudBackupPayload;
      action?: 'auth' | 'login_ping' | 'sync';
      coachName?: string;
      lastActiveZone?: CloudBackupPayload['lastActiveZone'];
      password?: string;
      clientLastSyncAt?: string;
    };

    if (!isValidCoachGmail(email)) {
      return NextResponse.json(
        { success: false, message: 'A valid @gmail.com address is required.' },
        { status: 400 }
      );
    }

    const cleanEmail = normalizeEmail(email);

    // Password-authenticated Gmail login / first-time password registration
    if (action === 'auth') {
      const trimmedPassword = (password || '').trim();
      if (!trimmedPassword) {
        return NextResponse.json(
          {
            success: false,
            invalidPassword: true,
            message: 'Password is required for every Gmail login.',
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const existing = await getCloudAccountRecord(cleanEmail);
      const existingBackup = existing.backup;
      const nowIso = new Date().toISOString();

      if (existingBackup?.accountStatus === 'suspended' && !isSystemAdminEmail(cleanEmail)) {
        return NextResponse.json(
          {
            success: false,
            suspended: true,
            accountStatus: 'suspended',
            message: 'This account has been suspended by the System Administrator.',
          },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      if (existingBackup?.passwordHash) {
        const ok = verifyAccountPassword(trimmedPassword, existingBackup.passwordHash);
        if (!ok) {
          return NextResponse.json(
            {
              success: false,
              invalidPassword: true,
              hasPassword: true,
              message: 'Incorrect password for this Gmail account. Please try again.',
            },
            { status: 401, headers: NO_STORE_HEADERS }
          );
        }

        const safeBackup = stripSensitiveBackupFields(existingBackup);
        return NextResponse.json(
          {
            success: true,
            found: true,
            hasPassword: true,
            message: `Authenticated ${cleanEmail}`,
            coachName: safeBackup.coachName,
            role: isSystemAdminEmail(cleanEmail) ? 'ADMIN' : 'COACH',
            accountStatus: isSystemAdminEmail(cleanEmail)
              ? 'active'
              : safeBackup.accountStatus || 'active',
            backup: {
              ...safeBackup,
              accountStatus: isSystemAdminEmail(cleanEmail)
                ? 'active'
                : safeBackup.accountStatus || 'active',
            },
            provider: existing.provider,
            persistent: existing.provider !== 'Local Server Storage',
            timestamp: safeBackup.timestamp,
          },
          { headers: NO_STORE_HEADERS }
        );
      }

      // First-time password setup (new account or legacy account without password yet)
      if (trimmedPassword.length < 4) {
        return NextResponse.json(
          {
            success: false,
            invalidPassword: true,
            hasPassword: false,
            message: 'Please choose a password of at least 4 characters.',
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const passwordHash = hashAccountPassword(trimmedPassword);
      const baseRecord: CloudBackupPayload = existingBackup
        ? {
            ...existingBackup,
            passwordHash,
            lastLoginAt: nowIso,
            coachName:
              existingBackup.coachName?.trim() || coachName?.trim() || 'Lead Coach',
          }
        : {
            email: cleanEmail,
            coachName: coachName?.trim() || 'Lead Coach',
            timestamp: nowIso,
            firstSeenAt: nowIso,
            lastLoginAt: nowIso,
            accountStatus: 'active',
            passwordHash,
            lastActiveZone: lastActiveZone || 'track_and_field',
            version: '1.0.0',
            athletes: [],
            assessments: [],
            competitions: [],
            performances: [],
            groups: [],
            stats: {
              athleteCount: 0,
              assessmentCount: 0,
              competitionCount: 0,
              performanceCount: 0,
              groupCount: 0,
            },
          };

      const { provider, record } = await saveCloudAccountRecord(cleanEmail, baseRecord);
      const safeRecord = stripSensitiveBackupFields(record);
      return NextResponse.json(
        {
          success: true,
          found: Boolean(existingBackup),
          hasPassword: true,
          message: existingBackup
            ? `Password set and verified for ${cleanEmail}`
            : `Account created and password set for ${cleanEmail}`,
          coachName: safeRecord.coachName,
          role: isSystemAdminEmail(cleanEmail) ? 'ADMIN' : 'COACH',
          accountStatus: safeRecord.accountStatus || 'active',
          backup: safeRecord,
          provider,
          persistent: provider !== 'Local Server Storage',
          timestamp: safeRecord.timestamp,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Lightweight login presence ping without overwriting existing cloud athletes/assessments
    if (action === 'login_ping' || !payload) {
      const result = await recordAccountLoginHeartbeat(cleanEmail, coachName, lastActiveZone);
      if (result.blockedSuspended) {
        return NextResponse.json(
          {
            success: false,
            suspended: true,
            accountStatus: 'suspended',
            message: 'This account has been suspended by the System Administrator.',
          },
          { status: 403 }
        );
      }
      return NextResponse.json(
        {
          success: true,
          message: `Session activity recorded for ${cleanEmail}`,
          provider: result.provider,
          persistent: result.provider !== 'Local Server Storage',
          timestamp: result.record.timestamp,
          coachName: result.record.coachName,
          role: isSystemAdminEmail(cleanEmail) ? 'ADMIN' : 'COACH',
          accountStatus: result.record.accountStatus,
          stats: result.record.stats,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Preserve server-side governance fields & login timestamps when syncing client payload
    const existing = await getCloudAccountRecord(cleanEmail);
    if (existing.backup?.accountStatus === 'suspended' && !isSystemAdminEmail(cleanEmail)) {
      return NextResponse.json(
        {
          success: false,
          suspended: true,
          accountStatus: 'suspended',
          message: 'This account is suspended and cannot sync changes to the cloud.',
        },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();

    // Protect against stale-device overwrites of trial data:
    // If the cloud already has newer changes than this client's last sync timestamp,
    // merge trials collections by `id` (keeping whichever record has the newer `updatedAt`).
    const mergeByIdNewer = <T extends { id: string; updatedAt?: string }>(
      serverList: T[],
      clientList: T[]
    ): T[] => {
      const map = new Map<string, T>();
      for (const item of serverList) {
        if (item?.id) map.set(item.id, item);
      }
      for (const item of clientList) {
        if (!item?.id) continue;
        const prev = map.get(item.id);
        if (!prev) {
          map.set(item.id, item);
        } else {
          const prevMs = prev.updatedAt ? Date.parse(prev.updatedAt) || 0 : 0;
          const nextMs = item.updatedAt ? Date.parse(item.updatedAt) || 0 : 0;
          if (nextMs >= prevMs) {
            map.set(item.id, item);
          }
        }
      }
      return Array.from(map.values());
    };

    const existingMs = existing.backup?.timestamp ? Date.parse(existing.backup.timestamp) || 0 : 0;
    const clientBaseMs = clientLastSyncAt ? Date.parse(clientLastSyncAt) || 0 : 0;
    const clientIsStale = existing.backup && existingMs > 0 && (clientBaseMs === 0 || existingMs > clientBaseMs);

    const serverTrials = existing.backup?.trials;
    const clientTrials = payload.trials;
    const mergedTrials =
      clientIsStale && serverTrials
        ? {
            meets: mergeByIdNewer(
              Array.isArray(serverTrials.meets) ? serverTrials.meets : [],
              Array.isArray(clientTrials?.meets) ? clientTrials.meets : []
            ),
            athletes: mergeByIdNewer(
              Array.isArray(serverTrials.athletes) ? serverTrials.athletes : [],
              Array.isArray(clientTrials?.athletes) ? clientTrials.athletes : []
            ),
            performances: mergeByIdNewer(
              Array.isArray(serverTrials.performances) ? serverTrials.performances : [],
              Array.isArray(clientTrials?.performances) ? clientTrials.performances : []
            ),
            customEvents: mergeByIdNewer(
              Array.isArray(serverTrials.customEvents) ? serverTrials.customEvents : [],
              Array.isArray(clientTrials?.customEvents) ? clientTrials.customEvents : []
            ),
          }
        : clientTrials || serverTrials || { meets: [], athletes: [], performances: [], customEvents: [] };

    const mergedPayload: CloudBackupPayload = {
      ...payload,
      trials: mergedTrials,
      email: cleanEmail,
      coachName:
        payload.coachName?.trim() ||
        existing.backup?.coachName?.trim() ||
        coachName?.trim() ||
        'Lead Coach',
      timestamp: nowIso,
      firstSeenAt: existing.backup?.firstSeenAt || existing.backup?.timestamp || nowIso,
      lastLoginAt: payload.lastLoginAt || existing.backup?.lastLoginAt || nowIso,
      accountStatus: isSystemAdminEmail(cleanEmail)
        ? 'active'
        : existing.backup?.accountStatus || payload.accountStatus || 'active',
      passwordHash: existing.backup?.passwordHash,
      delegateLinks: existing.backup?.delegateLinks,
      adminModifiedAt: existing.backup?.adminModifiedAt ?? payload.adminModifiedAt,
      adminNotes: existing.backup?.adminNotes ?? payload.adminNotes,
      lastActiveZone: lastActiveZone || payload.lastActiveZone || existing.backup?.lastActiveZone,
      version: '1.0.0',
    };

    const { provider, record } = await saveCloudAccountRecord(cleanEmail, mergedPayload);

    return NextResponse.json(
      {
        success: true,
        message: `Cloud backup saved successfully for ${cleanEmail}!`,
        provider,
        persistent: provider !== 'Local Server Storage',
        timestamp: record.timestamp,
        role: isSystemAdminEmail(cleanEmail) ? 'ADMIN' : 'COACH',
        accountStatus: record.accountStatus,
        stats: record.stats,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to save cloud backup.';
    console.error('Error saving cloud backup:', error);
    return NextResponse.json({ success: false, message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
