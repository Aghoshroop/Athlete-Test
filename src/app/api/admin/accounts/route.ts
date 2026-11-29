import { NextRequest, NextResponse } from 'next/server';
import { isSystemAdminEmail, normalizeEmail } from '@/lib/admin/admin-config';
import {
  buildAdminAccountSummary,
  deleteCloudAccountRecord,
  getCloudAccountRecord,
  isAuthorizedAdminRequest,
  listAllCloudAccounts,
  saveCloudAccountRecord,
} from '@/lib/admin/cloud-registry';
import { Assessment } from '@/types/assessment';
import { AthleteProfile } from '@/types/athlete';
import { CloudAccountStatus, CloudBackupPayload } from '@/types/cloud-backup';

function unauthorizedResponse() {
  return NextResponse.json(
    {
      success: false,
      message: 'Forbidden: System Admin Console access is restricted strictly to the root administrator.',
    },
    { status: 403 }
  );
}

/**
 * GET /api/admin/accounts
 * Returns all signed-in accounts, telemetry, and full cloud payloads (Admin ONLY)
 */
export async function GET(req: NextRequest) {
  if (!isAuthorizedAdminRequest(req)) {
    return unauthorizedResponse();
  }

  try {
    const data = await listAllCloudAccounts();
    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load system accounts.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

/**
 * PATCH /api/admin/accounts
 * Updates coach account metadata, status, athletes, or assessments directly in cloud storage (Admin ONLY)
 */
export async function PATCH(req: NextRequest) {
  if (!isAuthorizedAdminRequest(req)) {
    return unauthorizedResponse();
  }

  try {
    const body = (await req.json()) as {
      email?: string;
      coachName?: string;
      accountStatus?: CloudAccountStatus;
      adminNotes?: string;
      athletes?: AthleteProfile[];
      assessments?: Assessment[];
      groups?: string[];
      multiGroups?: string[];
    };

    const targetEmail = normalizeEmail(body.email);
    if (!targetEmail || !targetEmail.includes('@')) {
      return NextResponse.json(
        { success: false, message: 'Valid target email is required.' },
        { status: 400 }
      );
    }

    const existing = await getCloudAccountRecord(targetEmail);
    if (!existing.backup) {
      return NextResponse.json(
        { success: false, message: `No cloud record found for ${targetEmail}.` },
        { status: 404 }
      );
    }

    const prev = existing.backup;
    const nowIso = new Date().toISOString();

    const nextStatus: CloudAccountStatus = isSystemAdminEmail(targetEmail)
      ? 'active'
      : body.accountStatus === 'suspended'
      ? 'suspended'
      : body.accountStatus === 'active'
      ? 'active'
      : prev.accountStatus === 'suspended'
      ? 'suspended'
      : 'active';

    const updatedPayload: CloudBackupPayload = {
      ...prev,
      email: targetEmail,
      coachName:
        typeof body.coachName === 'string' && body.coachName.trim()
          ? body.coachName.trim()
          : prev.coachName,
      accountStatus: nextStatus,
      adminModifiedAt: nowIso,
      adminNotes: typeof body.adminNotes === 'string' ? body.adminNotes : prev.adminNotes,
      athletes: Array.isArray(body.athletes) ? body.athletes : prev.athletes,
      assessments: Array.isArray(body.assessments) ? body.assessments : prev.assessments,
      groups: Array.isArray(body.groups) ? body.groups : prev.groups,
      multiGroups: Array.isArray(body.multiGroups) ? body.multiGroups : prev.multiGroups,
      timestamp: nowIso,
    };

    const saved = await saveCloudAccountRecord(targetEmail, updatedPayload);
    const summary = buildAdminAccountSummary(targetEmail, saved.record, saved.provider);

    return NextResponse.json({
      success: true,
      message: `Updated cloud data for ${targetEmail}`,
      account: summary,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update account data.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

/**
 * DELETE /api/admin/accounts?email=coach@gmail.com
 * Removes a coach account's cloud record & data (Admin ONLY)
 */
export async function DELETE(req: NextRequest) {
  if (!isAuthorizedAdminRequest(req)) {
    return unauthorizedResponse();
  }

  try {
    const { searchParams } = new URL(req.url);
    const emailParam = searchParams.get('email');
    const targetEmail = normalizeEmail(emailParam);

    if (!targetEmail || !targetEmail.includes('@')) {
      return NextResponse.json(
        { success: false, message: 'Valid email parameter is required.' },
        { status: 400 }
      );
    }

    if (isSystemAdminEmail(targetEmail)) {
      return NextResponse.json(
        { success: false, message: 'Root Admin account cannot be deleted.' },
        { status: 400 }
      );
    }

    await deleteCloudAccountRecord(targetEmail);
    return NextResponse.json({
      success: true,
      message: `Deleted cloud records for ${targetEmail}.`,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete account data.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
