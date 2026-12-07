import { NextRequest, NextResponse } from 'next/server';
import {
  isSystemAdminEmail,
  isValidCoachGmail,
  normalizeEmail,
} from '@/lib/admin/admin-config';
import {
  getActiveCloudStorageInfo,
  getCloudAccountRecord,
  recordAccountLoginHeartbeat,
  saveCloudAccountRecord,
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

      return NextResponse.json(
        {
          success: true,
          found: true,
          coachName: backup.coachName,
          role: isSystemAdminEmail(cleanEmail) ? 'ADMIN' : 'COACH',
          accountStatus,
          backup: {
            ...backup,
            accountStatus,
          },
          provider,
          persistent: provider !== 'Local Server Storage',
          timestamp: backup.timestamp,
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
    const { email, payload, action, coachName, lastActiveZone } = body as {
      email?: string;
      payload?: CloudBackupPayload;
      action?: 'login_ping' | 'sync';
      coachName?: string;
      lastActiveZone?: CloudBackupPayload['lastActiveZone'];
    };

    if (!isValidCoachGmail(email)) {
      return NextResponse.json(
        { success: false, message: 'A valid @gmail.com address is required.' },
        { status: 400 }
      );
    }

    const cleanEmail = normalizeEmail(email);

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
    const mergedPayload: CloudBackupPayload = {
      ...payload,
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
