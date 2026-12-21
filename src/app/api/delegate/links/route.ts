import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { isValidCoachGmail, normalizeEmail } from '@/lib/admin/admin-config';
import {
  deleteDelegateTokenOwner,
  getCloudAccountRecord,
  saveCloudAccountRecord,
  saveDelegateTokenOwner,
} from '@/lib/admin/cloud-registry';
import { CloudBackupPayload, DelegateEntryLink } from '@/types/cloud-backup';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
};

function createEmptyAccountStub(email: string): CloudBackupPayload {
  const nowIso = new Date().toISOString();
  return {
    email,
    coachName: 'Lead Coach',
    timestamp: nowIso,
    firstSeenAt: nowIso,
    lastLoginAt: nowIso,
    accountStatus: 'active',
    version: '1.0.0',
    athletes: [],
    assessments: [],
    competitions: [],
    performances: [],
    groups: [],
    multiGroups: [],
    delegateLinks: [],
    stats: {
      athleteCount: 0,
      assessmentCount: 0,
      competitionCount: 0,
      performanceCount: 0,
      groupCount: 0,
    },
  };
}

/**
 * GET /api/delegate/links?email=coach@gmail.com
 * Lists all data-entry permission links owned by this coach.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');

    if (!isValidCoachGmail(email)) {
      return NextResponse.json(
        { success: false, message: 'Valid @gmail.com address is required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const cleanEmail = normalizeEmail(email);
    const { backup } = await getCloudAccountRecord(cleanEmail);
    const links = Array.isArray(backup?.delegateLinks) ? backup.delegateLinks : [];

    return NextResponse.json(
      { success: true, links },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load permission links.';
    return NextResponse.json(
      { success: false, message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * POST /api/delegate/links
 * Creates a new shareable no-login data-entry link for the logged-in coach.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      label?: string;
      meetId?: string;
      canEnroll?: boolean;
      coachName?: string;
    };

    if (!isValidCoachGmail(body.email)) {
      return NextResponse.json(
        { success: false, message: 'Valid @gmail.com address is required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const cleanEmail = normalizeEmail(body.email);
    const existing = await getCloudAccountRecord(cleanEmail);
    const baseRecord: CloudBackupPayload = existing.backup
      ? { ...existing.backup }
      : createEmptyAccountStub(cleanEmail);

    if (body.coachName?.trim() && (!baseRecord.coachName || baseRecord.coachName === 'Lead Coach')) {
      baseRecord.coachName = body.coachName.trim();
    }

    const token = crypto.randomBytes(12).toString('hex');
    const newLink: DelegateEntryLink = {
      token,
      label: body.label?.trim() || 'Data Entry Assistant',
      meetId: body.meetId?.trim() || undefined,
      active: true,
      canEnroll: body.canEnroll !== false,
      createdAt: new Date().toISOString(),
      entriesCount: 0,
    };

    const existingLinks = Array.isArray(baseRecord.delegateLinks) ? baseRecord.delegateLinks : [];
    baseRecord.delegateLinks = [newLink, ...existingLinks];

    await saveCloudAccountRecord(cleanEmail, baseRecord);
    await saveDelegateTokenOwner(token, cleanEmail);

    return NextResponse.json(
      { success: true, link: newLink, links: baseRecord.delegateLinks },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create permission link.';
    return NextResponse.json(
      { success: false, message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * PATCH /api/delegate/links
 * Updates an existing permission link (toggle active, rename label, toggle canEnroll).
 */
export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      token?: string;
      active?: boolean;
      canEnroll?: boolean;
      label?: string;
    };

    if (!isValidCoachGmail(body.email) || !body.token?.trim()) {
      return NextResponse.json(
        { success: false, message: 'Valid email and token are required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const cleanEmail = normalizeEmail(body.email);
    const { backup } = await getCloudAccountRecord(cleanEmail);
    if (!backup || !Array.isArray(backup.delegateLinks)) {
      return NextResponse.json(
        { success: false, message: 'Permission link not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    let found = false;
    const updatedLinks = backup.delegateLinks.map((link) => {
      if (link.token !== body.token) return link;
      found = true;
      return {
        ...link,
        active: typeof body.active === 'boolean' ? body.active : link.active,
        canEnroll: typeof body.canEnroll === 'boolean' ? body.canEnroll : link.canEnroll,
        label: body.label?.trim() || link.label,
      };
    });

    if (!found) {
      return NextResponse.json(
        { success: false, message: 'Permission link not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    await saveCloudAccountRecord(cleanEmail, {
      ...backup,
      delegateLinks: updatedLinks,
    });

    return NextResponse.json(
      { success: true, links: updatedLinks },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update permission link.';
    return NextResponse.json(
      { success: false, message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * DELETE /api/delegate/links
 * Permanently revokes and removes a permission link.
 */
export async function DELETE(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      token?: string;
    };

    if (!isValidCoachGmail(body.email) || !body.token?.trim()) {
      return NextResponse.json(
        { success: false, message: 'Valid email and token are required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const cleanEmail = normalizeEmail(body.email);
    const { backup } = await getCloudAccountRecord(cleanEmail);
    const existingLinks = Array.isArray(backup?.delegateLinks) ? backup.delegateLinks : [];
    const updatedLinks = existingLinks.filter((l) => l.token !== body.token);

    if (backup) {
      await saveCloudAccountRecord(cleanEmail, {
        ...backup,
        delegateLinks: updatedLinks,
      });
    }

    await deleteDelegateTokenOwner(body.token);

    return NextResponse.json(
      { success: true, links: updatedLinks },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to revoke permission link.';
    return NextResponse.json(
      { success: false, message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
