import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import {
  ADMIN_EMAIL,
  isSystemAdminEmail,
  normalizeEmail,
} from '@/lib/admin/admin-config';
import { AdminAccountSummary, AdminSystemTelemetry } from '@/types/admin';
import { CloudAccountStatus, CloudBackupPayload } from '@/types/cloud-backup';
import { getAthleteZone } from '@/types/zone';

export const ADMIN_SESSION_COOKIE = 'wp_admin_session';

const globalForCloud = globalThis as unknown as {
  __wellperformMemoryBackups?: Record<string, CloudBackupPayload>;
  __wellperformDelegateTokenIndex?: Record<string, string>;
};
const memoryBackups: Record<string, CloudBackupPayload> =
  (globalForCloud.__wellperformMemoryBackups ??= {});
const memoryDelegateTokens: Record<string, string> =
  (globalForCloud.__wellperformDelegateTokenIndex ??= {});
const DATA_DIR = path.join(process.cwd(), '.data');
const LOCAL_BACKUP_FILE = path.join(DATA_DIR, 'cloud_backups.json');
const LOCAL_DELEGATE_TOKENS_FILE = path.join(DATA_DIR, 'delegate_tokens.json');
const UPSTASH_INDEX_KEY = 'athletics_admin:emails_index';
const UPSTASH_DELEGATE_TOKEN_PREFIX = 'athletics_delegate:token:';

function getSessionSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.OPENROUTER_API_KEY ||
    'wellperform-admin-session-v1'
  );
}

export function createAdminSessionToken(email: string): string {
  const cleanEmail = normalizeEmail(email);
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days
  const payload = `${cleanEmail}|${exp}`;
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('hex');
  return `${Buffer.from(payload).toString('base64url')}.${sig}`;
}

export function hashAccountPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyAccountPassword(password: string, storedHash?: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  try {
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(keyHex, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

export function stripSensitiveBackupFields(backup: CloudBackupPayload): CloudBackupPayload {
  const { passwordHash: _omitted, ...safe } = backup;
  void _omitted;
  return safe;
}

export function verifyAdminSessionToken(token?: string | null): { valid: boolean; email?: string } {
  if (!token || !token.includes('.')) return { valid: false };
  try {
    const [encodedPayload, providedSig] = token.split('.');
    const payload = Buffer.from(encodedPayload, 'base64url').toString('utf-8');
    const [email, expStr] = payload.split('|');
    if (!isSystemAdminEmail(email)) return { valid: false };

    const exp = Number(expStr);
    if (!Number.isFinite(exp) || Date.now() > exp) return { valid: false };

    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(payload)
      .digest('hex');

    const a = Buffer.from(providedSig, 'utf-8');
    const b = Buffer.from(expectedSig, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }

    return { valid: true, email };
  } catch {
    return { valid: false };
  }
}

export function isAuthorizedAdminRequest(req: NextRequest): boolean {
  const token = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const verified = verifyAdminSessionToken(token);
  if (!verified.valid || !isSystemAdminEmail(verified.email)) {
    return false;
  }
  const headerEmail = req.headers.get('x-admin-email');
  if (headerEmail && !isSystemAdminEmail(headerEmail)) {
    return false;
  }
  return true;
}

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // Read-only filesystem on serverless
  }
}

function readLocalBackups(): Record<string, CloudBackupPayload> {
  const merged: Record<string, CloudBackupPayload> = { ...memoryBackups };
  try {
    if (fs.existsSync(LOCAL_BACKUP_FILE)) {
      const raw = fs.readFileSync(LOCAL_BACKUP_FILE, 'utf-8');
      const disk = JSON.parse(raw) as Record<string, CloudBackupPayload>;
      for (const [k, v] of Object.entries(disk)) {
        merged[normalizeEmail(k)] = v;
      }
    }
  } catch {
    // Ignore disk parse error
  }
  return merged;
}

function writeLocalBackup(email: string, payload: CloudBackupPayload) {
  const cleanEmail = normalizeEmail(email);
  memoryBackups[cleanEmail] = payload;
  try {
    ensureDataDir();
    const existing = readLocalBackups();
    existing[cleanEmail] = payload;
    fs.writeFileSync(LOCAL_BACKUP_FILE, JSON.stringify(existing, null, 2), 'utf-8');
  } catch {
    // Ignore write error on read-only FS
  }
}

function deleteLocalBackup(email: string) {
  const cleanEmail = normalizeEmail(email);
  delete memoryBackups[cleanEmail];
  try {
    ensureDataDir();
    if (fs.existsSync(LOCAL_BACKUP_FILE)) {
      const existing = readLocalBackups();
      delete existing[cleanEmail];
      fs.writeFileSync(LOCAL_BACKUP_FILE, JSON.stringify(existing, null, 2), 'utf-8');
    }
  } catch {
    // Ignore
  }
}

function getUpstashCreds(): { url: string; token: string } | null {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url, token };
}

export function getActiveCloudStorageInfo(): { provider: string; persistent: boolean } {
  if (getUpstashCreds()) {
    return { provider: 'Upstash Redis / Vercel KV', persistent: true };
  }
  if (process.env.FIREBASE_PROJECT_ID) {
    return { provider: 'Google Firebase Firestore', persistent: true };
  }
  return { provider: 'Local Server Storage', persistent: false };
}

export async function getFromUpstash(email: string): Promise<CloudBackupPayload | null> {
  const creds = getUpstashCreds();
  if (!creds) return null;

  try {
    const key = `athletics_backup:${normalizeEmail(email)}`;
    const res = await fetch(`${creds.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${creds.token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.result) return null;
    return typeof json.result === 'string' ? JSON.parse(json.result) : json.result;
  } catch (e) {
    console.error('Upstash GET error:', e);
    return null;
  }
}

async function addEmailToUpstashIndex(email: string, creds: { url: string; token: string }) {
  try {
    const cleanEmail = normalizeEmail(email);
    const res = await fetch(`${creds.url}/get/${encodeURIComponent(UPSTASH_INDEX_KEY)}`, {
      headers: { Authorization: `Bearer ${creds.token}` },
      cache: 'no-store',
    });
    let emails: string[] = [];
    if (res.ok) {
      const json = await res.json();
      if (json.result) {
        const parsed = typeof json.result === 'string' ? JSON.parse(json.result) : json.result;
        if (Array.isArray(parsed)) emails = parsed;
      }
    }
    if (!emails.includes(cleanEmail)) {
      emails.push(cleanEmail);
      await fetch(`${creds.url}/set/${encodeURIComponent(UPSTASH_INDEX_KEY)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(emails),
      });
    }
  } catch {
    // Non-critical index update
  }
}

export async function saveToUpstash(email: string, payload: CloudBackupPayload): Promise<boolean> {
  const creds = getUpstashCreds();
  if (!creds) return false;

  try {
    const cleanEmail = normalizeEmail(email);
    const key = `athletics_backup:${cleanEmail}`;
    const res = await fetch(`${creds.url}/set/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      await addEmailToUpstashIndex(cleanEmail, creds);
    }
    return res.ok;
  } catch (e) {
    console.error('Upstash SET error:', e);
    return false;
  }
}

async function deleteFromUpstash(email: string): Promise<void> {
  const creds = getUpstashCreds();
  if (!creds) return;
  try {
    const cleanEmail = normalizeEmail(email);
    const key = `athletics_backup:${cleanEmail}`;
    await fetch(`${creds.url}/del/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${creds.token}` },
    });
  } catch {
    // Ignore
  }
}

async function listUpstashEmails(creds: { url: string; token: string }): Promise<string[]> {
  const emailSet = new Set<string>();
  try {
    const idxRes = await fetch(`${creds.url}/get/${encodeURIComponent(UPSTASH_INDEX_KEY)}`, {
      headers: { Authorization: `Bearer ${creds.token}` },
      cache: 'no-store',
    });
    if (idxRes.ok) {
      const idxJson = await idxRes.json();
      if (idxJson.result) {
        const parsed =
          typeof idxJson.result === 'string' ? JSON.parse(idxJson.result) : idxJson.result;
        if (Array.isArray(parsed)) {
          for (const e of parsed) {
            if (typeof e === 'string' && e.includes('@')) emailSet.add(normalizeEmail(e));
          }
        }
      }
    }
  } catch {
    // Ignore
  }

  try {
    const keysRes = await fetch(`${creds.url}/keys/${encodeURIComponent('athletics_backup:*')}`, {
      headers: { Authorization: `Bearer ${creds.token}` },
      cache: 'no-store',
    });
    if (keysRes.ok) {
      const keysJson = await keysRes.json();
      if (Array.isArray(keysJson.result)) {
        for (const k of keysJson.result) {
          if (typeof k === 'string' && k.startsWith('athletics_backup:')) {
            emailSet.add(normalizeEmail(k.slice('athletics_backup:'.length)));
          }
        }
      }
    }
  } catch {
    // Ignore if KEYS disabled
  }

  return Array.from(emailSet);
}

export async function getFromFirebase(email: string): Promise<CloudBackupPayload | null> {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const apiKey = process.env.FIREBASE_API_KEY;
  if (!projectId) return null;

  try {
    const docId = encodeURIComponent(normalizeEmail(email).replace(/[@.]/g, '_'));
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/athletics_backups/${docId}${
      apiKey ? `?key=${apiKey}` : ''
    }`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.fields?.payload?.stringValue) return null;
    return JSON.parse(json.fields.payload.stringValue);
  } catch (e) {
    console.error('Firebase GET error:', e);
    return null;
  }
}

export async function saveToFirebase(email: string, payload: CloudBackupPayload): Promise<boolean> {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const apiKey = process.env.FIREBASE_API_KEY;
  if (!projectId) return false;

  try {
    const cleanEmail = normalizeEmail(email);
    const docId = encodeURIComponent(cleanEmail.replace(/[@.]/g, '_'));
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/athletics_backups/${docId}${
      apiKey ? `?key=${apiKey}` : ''
    }`;
    const res = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          email: { stringValue: cleanEmail },
          updatedAt: { stringValue: new Date().toISOString() },
          payload: { stringValue: JSON.stringify(payload) },
        },
      }),
    });
    return res.ok;
  } catch (e) {
    console.error('Firebase SET error:', e);
    return false;
  }
}

async function listFirebaseBackups(): Promise<Array<{ email: string; payload: CloudBackupPayload }>> {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const apiKey = process.env.FIREBASE_API_KEY;
  if (!projectId) return [];

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/athletics_backups?pageSize=300${
      apiKey ? `&key=${apiKey}` : ''
    }`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return [];
    const json = await res.json();
    if (!Array.isArray(json.documents)) return [];

    const out: Array<{ email: string; payload: CloudBackupPayload }> = [];
    for (const doc of json.documents) {
      const payloadRaw = doc?.fields?.payload?.stringValue;
      const docEmail = doc?.fields?.email?.stringValue;
      if (payloadRaw) {
        try {
          const parsed = JSON.parse(payloadRaw) as CloudBackupPayload;
          const clean = normalizeEmail(parsed.email || docEmail);
          if (clean) out.push({ email: clean, payload: parsed });
        } catch {
          // Ignore malformed doc
        }
      }
    }
    return out;
  } catch {
    return [];
  }
}

async function deleteFromFirebase(email: string): Promise<void> {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const apiKey = process.env.FIREBASE_API_KEY;
  if (!projectId) return;
  try {
    const docId = encodeURIComponent(normalizeEmail(email).replace(/[@.]/g, '_'));
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/athletics_backups/${docId}${
      apiKey ? `?key=${apiKey}` : ''
    }`;
    await fetch(url, { method: 'DELETE' });
  } catch {
    // Ignore
  }
}

export async function getCloudAccountRecord(
  email: string
): Promise<{ backup: CloudBackupPayload | null; provider: string }> {
  const cleanEmail = normalizeEmail(email);

  const upstashData = await getFromUpstash(cleanEmail);
  if (upstashData) {
    return { backup: upstashData, provider: 'Upstash Redis / Vercel KV' };
  }

  const firebaseData = await getFromFirebase(cleanEmail);
  if (firebaseData) {
    return { backup: firebaseData, provider: 'Google Firebase Firestore' };
  }

  const localBackups = readLocalBackups();
  if (localBackups[cleanEmail]) {
    return { backup: localBackups[cleanEmail], provider: 'Local Server Storage' };
  }

  return { backup: null, provider: 'None' };
}

export function normalizePayloadStats(payload: CloudBackupPayload): CloudBackupPayload {
  const athletes = Array.isArray(payload.athletes) ? payload.athletes : [];
  const assessments = Array.isArray(payload.assessments) ? payload.assessments : [];
  const competitions = Array.isArray(payload.competitions) ? payload.competitions : [];
  const performances = Array.isArray(payload.performances) ? payload.performances : [];
  const groups = Array.isArray(payload.groups) ? payload.groups : [];
  const multiGroups = Array.isArray(payload.multiGroups) ? payload.multiGroups : [];

  const trialMeets = Array.isArray(payload.trials?.meets) ? payload.trials.meets : [];
  const trialAthletes = Array.isArray(payload.trials?.athletes) ? payload.trials.athletes : [];
  const trialPerformances = Array.isArray(payload.trials?.performances) ? payload.trials.performances : [];
  const trialCustomEvents = Array.isArray(payload.trials?.customEvents) ? payload.trials.customEvents : [];

  return {
    ...payload,
    athletes,
    assessments,
    competitions,
    performances,
    groups,
    multiGroups,
    trials: {
      meets: trialMeets,
      athletes: trialAthletes,
      performances: trialPerformances,
      customEvents: trialCustomEvents,
    },
    stats: {
      athleteCount: athletes.length,
      assessmentCount: assessments.length,
      competitionCount: competitions.length,
      performanceCount: performances.length,
      groupCount: groups.length + multiGroups.length,
      trialAthleteCount: trialAthletes.length,
      trialPerformanceCount: trialPerformances.length,
    },
  };
}

export async function saveCloudAccountRecord(
  email: string,
  payload: CloudBackupPayload
): Promise<{ provider: string; record: CloudBackupPayload }> {
  const cleanEmail = normalizeEmail(email);
  const nowIso = new Date().toISOString();
  const normalized = normalizePayloadStats({
    ...payload,
    email: cleanEmail,
    timestamp: payload.timestamp || nowIso,
    firstSeenAt: payload.firstSeenAt || nowIso,
    lastLoginAt: payload.lastLoginAt || nowIso,
    accountStatus: isSystemAdminEmail(cleanEmail)
      ? 'active'
      : payload.accountStatus === 'suspended'
      ? 'suspended'
      : 'active',
    version: payload.version || '1.0.0',
  });

  let savedProvider = 'Local Server Storage';
  if (await saveToUpstash(cleanEmail, normalized)) {
    savedProvider = 'Upstash Redis / Vercel KV';
  }
  if (await saveToFirebase(cleanEmail, normalized)) {
    savedProvider = 'Google Firebase Firestore';
  }
  writeLocalBackup(cleanEmail, normalized);

  return { provider: savedProvider, record: normalized };
}

export async function recordAccountLoginHeartbeat(
  email: string,
  coachName?: string,
  lastActiveZone?: CloudBackupPayload['lastActiveZone']
): Promise<{ record: CloudBackupPayload; provider: string; blockedSuspended: boolean }> {
  const cleanEmail = normalizeEmail(email);
  const nowIso = new Date().toISOString();
  const { backup } = await getCloudAccountRecord(cleanEmail);

  if (backup) {
    if (backup.accountStatus === 'suspended' && !isSystemAdminEmail(cleanEmail)) {
      return { record: backup, provider: 'Cloud', blockedSuspended: true };
    }
    const existingName = backup.coachName?.trim();
    const resolvedName =
      existingName && existingName !== 'Lead Coach'
        ? existingName
        : coachName?.trim() || existingName || 'Lead Coach';

    const merged: CloudBackupPayload = {
      ...backup,
      coachName: resolvedName,
      lastLoginAt: nowIso,
      firstSeenAt: backup.firstSeenAt || backup.timestamp || nowIso,
      lastActiveZone: lastActiveZone || backup.lastActiveZone,
    };
    const saved = await saveCloudAccountRecord(cleanEmail, merged);
    return { record: saved.record, provider: saved.provider, blockedSuspended: false };
  }

  const freshPayload: CloudBackupPayload = {
    email: cleanEmail,
    coachName: coachName?.trim() || (isSystemAdminEmail(cleanEmail) ? 'Aviroop (Admin)' : 'Lead Coach'),
    timestamp: nowIso,
    firstSeenAt: nowIso,
    lastLoginAt: nowIso,
    accountStatus: 'active',
    lastActiveZone: lastActiveZone || 'track_and_field',
    version: '1.0.0',
    athletes: [],
    assessments: [],
    competitions: [],
    performances: [],
    groups: [],
    multiGroups: [],
    stats: {
      athleteCount: 0,
      assessmentCount: 0,
      competitionCount: 0,
      performanceCount: 0,
      groupCount: 0,
    },
  };
  const saved = await saveCloudAccountRecord(cleanEmail, freshPayload);
  return { record: saved.record, provider: saved.provider, blockedSuspended: false };
}

export function buildAdminAccountSummary(
  email: string,
  payload: CloudBackupPayload,
  provider: string,
  nowMs: number = Date.now()
): AdminAccountSummary {
  const cleanEmail = normalizeEmail(email);
  const normalized = normalizePayloadStats(payload);
  const trackAthleteCount = normalized.athletes.filter(
    (a) => getAthleteZone(a) === 'track_and_field'
  ).length;
  const multiAthleteCount = normalized.athletes.filter(
    (a) => getAthleteZone(a) === 'multi_sports'
  ).length;

  const lastLoginAt = normalized.lastLoginAt || normalized.timestamp || new Date(0).toISOString();
  const lastSyncAt = normalized.timestamp || lastLoginAt;
  const firstSeenAt = normalized.firstSeenAt || lastSyncAt;
  const lastActivityMs = Math.max(
    Date.parse(lastLoginAt) || 0,
    Date.parse(lastSyncAt) || 0
  );

  const accountStatus: CloudAccountStatus = isSystemAdminEmail(cleanEmail)
    ? 'active'
    : normalized.accountStatus === 'suspended'
    ? 'suspended'
    : 'active';

  const isActiveNow =
    accountStatus === 'active' && lastActivityMs > 0 && nowMs - lastActivityMs <= 15 * 60 * 1000;
  const isActiveToday =
    accountStatus === 'active' && lastActivityMs > 0 && nowMs - lastActivityMs <= 24 * 60 * 60 * 1000;

  const sizeBytes = Buffer.byteLength(JSON.stringify(normalized), 'utf8');

  return {
    email: cleanEmail,
    coachName: normalized.coachName?.trim() || 'Lead Coach',
    role: cleanEmail === ADMIN_EMAIL ? 'ADMIN' : 'COACH',
    accountStatus,
    provider,
    firstSeenAt,
    lastLoginAt,
    lastSyncAt,
    isActiveNow,
    isActiveToday,
    athleteCount: normalized.athletes.length,
    trackAthleteCount,
    multiAthleteCount,
    assessmentCount: normalized.assessments.length,
    competitionCount: normalized.competitions.length,
    performanceCount: normalized.performances.length,
    groupCount: normalized.stats.groupCount,
    payloadSizeKb: Math.max(0.1, Math.round((sizeBytes / 1024) * 10) / 10),
    adminNotes: normalized.adminNotes || '',
    payload: normalized,
  };
}

export async function listAllCloudAccounts(): Promise<{
  accounts: AdminAccountSummary[];
  telemetry: AdminSystemTelemetry;
}> {
  const accountMap = new Map<string, { payload: CloudBackupPayload; provider: string }>();

  // 1. Local disk + memory baseline
  const localBackups = readLocalBackups();
  for (const [email, payload] of Object.entries(localBackups)) {
    const clean = normalizeEmail(email);
    if (clean) {
      accountMap.set(clean, { payload, provider: 'Local Server Storage' });
    }
  }

  // 2. Firebase Firestore
  const firebaseRows = await listFirebaseBackups();
  for (const row of firebaseRows) {
    accountMap.set(row.email, { payload: row.payload, provider: 'Google Firebase Firestore' });
  }

  // 3. Upstash Redis / Vercel KV (highest priority if present)
  const upstashCreds = getUpstashCreds();
  if (upstashCreds) {
    const upstashEmails = await listUpstashEmails(upstashCreds);
    await Promise.all(
      upstashEmails.map(async (e) => {
        const data = await getFromUpstash(e);
        if (data) {
          accountMap.set(e, { payload: data, provider: 'Upstash Redis / Vercel KV' });
        }
      })
    );
  }

  const nowMs = Date.now();
  const accounts: AdminAccountSummary[] = Array.from(accountMap.entries())
    .map(([email, entry]) => buildAdminAccountSummary(email, entry.payload, entry.provider, nowMs))
    .sort((a, b) => {
      const timeA = Math.max(Date.parse(a.lastLoginAt) || 0, Date.parse(a.lastSyncAt) || 0);
      const timeB = Math.max(Date.parse(b.lastLoginAt) || 0, Date.parse(b.lastSyncAt) || 0);
      return timeB - timeA;
    });

  const telemetry: AdminSystemTelemetry = {
    totalAccounts: accounts.length,
    activeNowCount: accounts.filter((a) => a.isActiveNow).length,
    activeTodayCount: accounts.filter((a) => a.isActiveToday).length,
    suspendedCount: accounts.filter((a) => a.accountStatus === 'suspended').length,
    totalAthletes: accounts.reduce((sum, a) => sum + a.athleteCount, 0),
    totalTrackAthletes: accounts.reduce((sum, a) => sum + a.trackAthleteCount, 0),
    totalMultiAthletes: accounts.reduce((sum, a) => sum + a.multiAthleteCount, 0),
    totalAssessments: accounts.reduce((sum, a) => sum + a.assessmentCount, 0),
    totalPerformances: accounts.reduce((sum, a) => sum + a.performanceCount, 0),
    totalStorageKb: Math.round(accounts.reduce((sum, a) => sum + a.payloadSizeKb, 0) * 10) / 10,
    fetchedAt: new Date(nowMs).toISOString(),
  };

  return { accounts, telemetry };
}

export async function deleteCloudAccountRecord(email: string): Promise<void> {
  const cleanEmail = normalizeEmail(email);
  deleteLocalBackup(cleanEmail);
  await deleteFromUpstash(cleanEmail);
  await deleteFromFirebase(cleanEmail);
}

// ============================================================
// DELEGATE ENTRY TOKEN INDEX (No-Login Assistant Permissions)
// ============================================================

function readLocalDelegateTokens(): Record<string, string> {
  const merged: Record<string, string> = { ...memoryDelegateTokens };
  try {
    if (fs.existsSync(LOCAL_DELEGATE_TOKENS_FILE)) {
      const raw = fs.readFileSync(LOCAL_DELEGATE_TOKENS_FILE, 'utf-8');
      const disk = JSON.parse(raw) as Record<string, string>;
      for (const [k, v] of Object.entries(disk)) {
        if (k && typeof v === 'string') merged[k] = normalizeEmail(v);
      }
    }
  } catch {
    // Ignore parse error
  }
  return merged;
}

function writeLocalDelegateToken(token: string, ownerEmail: string) {
  const cleanEmail = normalizeEmail(ownerEmail);
  memoryDelegateTokens[token] = cleanEmail;
  try {
    ensureDataDir();
    const existing = readLocalDelegateTokens();
    existing[token] = cleanEmail;
    fs.writeFileSync(LOCAL_DELEGATE_TOKENS_FILE, JSON.stringify(existing, null, 2), 'utf-8');
  } catch {
    // Read-only FS on serverless
  }
}

function deleteLocalDelegateToken(token: string) {
  delete memoryDelegateTokens[token];
  try {
    ensureDataDir();
    if (fs.existsSync(LOCAL_DELEGATE_TOKENS_FILE)) {
      const existing = readLocalDelegateTokens();
      delete existing[token];
      fs.writeFileSync(LOCAL_DELEGATE_TOKENS_FILE, JSON.stringify(existing, null, 2), 'utf-8');
    }
  } catch {
    // Ignore
  }
}

export async function saveDelegateTokenOwner(token: string, ownerEmail: string): Promise<void> {
  const cleanEmail = normalizeEmail(ownerEmail);
  const creds = getUpstashCreds();
  if (creds) {
    try {
      await fetch(`${creds.url}/set/${encodeURIComponent(UPSTASH_DELEGATE_TOKEN_PREFIX + token)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cleanEmail),
      });
    } catch {
      // Fall through
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const apiKey = process.env.FIREBASE_API_KEY;
  if (projectId) {
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/delegate_tokens/${encodeURIComponent(token)}${
        apiKey ? `?key=${apiKey}` : ''
      }`;
      await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            email: { stringValue: cleanEmail },
            updatedAt: { stringValue: new Date().toISOString() },
          },
        }),
      });
    } catch {
      // Fall through
    }
  }

  writeLocalDelegateToken(token, cleanEmail);
}

export async function resolveDelegateTokenOwner(token: string): Promise<string | null> {
  const cleanToken = (token || '').trim();
  if (!cleanToken || cleanToken.length < 12) return null;

  const creds = getUpstashCreds();
  if (creds) {
    try {
      const res = await fetch(
        `${creds.url}/get/${encodeURIComponent(UPSTASH_DELEGATE_TOKEN_PREFIX + cleanToken)}`,
        {
          headers: { Authorization: `Bearer ${creds.token}` },
          cache: 'no-store',
        }
      );
      if (res.ok) {
        const json = await res.json();
        if (json.result) {
          const parsed = typeof json.result === 'string' ? JSON.parse(json.result) : json.result;
          if (typeof parsed === 'string' && parsed.includes('@')) {
            return normalizeEmail(parsed);
          }
        }
      }
    } catch {
      // Fall through
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const apiKey = process.env.FIREBASE_API_KEY;
  if (projectId) {
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/delegate_tokens/${encodeURIComponent(cleanToken)}${
        apiKey ? `?key=${apiKey}` : ''
      }`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const emailVal = json.fields?.email?.stringValue;
        if (typeof emailVal === 'string' && emailVal.includes('@')) {
          return normalizeEmail(emailVal);
        }
      }
    } catch {
      // Fall through
    }
  }

  const localMap = readLocalDelegateTokens();
  if (localMap[cleanToken]) {
    return localMap[cleanToken];
  }

  // Fallback scan in local backups if index file was cleared
  const localBackups = readLocalBackups();
  for (const [email, payload] of Object.entries(localBackups)) {
    if (payload.delegateLinks?.some((l) => l.token === cleanToken)) {
      return normalizeEmail(email);
    }
  }

  return null;
}

export async function deleteDelegateTokenOwner(token: string): Promise<void> {
  const cleanToken = (token || '').trim();
  if (!cleanToken) return;

  const creds = getUpstashCreds();
  if (creds) {
    try {
      await fetch(`${creds.url}/del/${encodeURIComponent(UPSTASH_DELEGATE_TOKEN_PREFIX + cleanToken)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${creds.token}` },
      });
    } catch {
      // Ignore
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const apiKey = process.env.FIREBASE_API_KEY;
  if (projectId) {
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/delegate_tokens/${encodeURIComponent(cleanToken)}${
        apiKey ? `?key=${apiKey}` : ''
      }`;
      await fetch(url, { method: 'DELETE' });
    } catch {
      // Ignore
    }
  }

  deleteLocalDelegateToken(cleanToken);
}
