import { CloudAccountStatus, CloudBackupPayload } from './cloud-backup';

export interface AdminAccountSummary {
  email: string;
  coachName: string;
  role: 'ADMIN' | 'COACH';
  accountStatus: CloudAccountStatus;
  provider: string;
  firstSeenAt: string;
  lastLoginAt: string;
  lastSyncAt: string;
  isActiveNow: boolean;
  isActiveToday: boolean;
  athleteCount: number;
  trackAthleteCount: number;
  multiAthleteCount: number;
  assessmentCount: number;
  competitionCount: number;
  performanceCount: number;
  groupCount: number;
  payloadSizeKb: number;
  adminNotes: string;
  payload: CloudBackupPayload;
}

export interface AdminSystemTelemetry {
  totalAccounts: number;
  activeNowCount: number;
  activeTodayCount: number;
  suspendedCount: number;
  totalAthletes: number;
  totalTrackAthletes: number;
  totalMultiAthletes: number;
  totalAssessments: number;
  totalPerformances: number;
  totalStorageKb: number;
  fetchedAt: string;
}
