import { AthleteProfile } from './athlete';
import { Assessment } from './assessment';
import { Competition, PerformanceRecord } from './athletics';
import { ScoringConfiguration, NormDataset } from './benchmark';
import { TestDefinition } from './fitness';
import { ReportDesignConfig } from './report-design';
import { AiTrainingPlan } from './ai-training-plan';
import { SportZone } from './zone';
import { TrialBackupData } from './trials';

export interface CloudBackupStats {
  athleteCount: number;
  assessmentCount: number;
  competitionCount: number;
  performanceCount: number;
  groupCount: number;
  trialAthleteCount?: number;
  trialPerformanceCount?: number;
}

export type CloudAccountStatus = 'active' | 'suspended';

export interface DelegateEntryLink {
  token: string;
  label: string;
  meetId?: string;
  active: boolean;
  canEnroll: boolean;
  createdAt: string;
  lastUsedAt?: string;
  entriesCount?: number;
}

export interface CloudBackupPayload {
  email: string;
  coachName: string;
  timestamp: string;
  lastLoginAt?: string;
  firstSeenAt?: string;
  accountStatus?: CloudAccountStatus;
  passwordHash?: string;
  delegateLinks?: DelegateEntryLink[];
  adminModifiedAt?: string;
  adminNotes?: string;
  lastActiveZone?: SportZone;
  version: string;
  athletes: AthleteProfile[];
  assessments: Assessment[];
  competitions: Competition[];
  performances: PerformanceRecord[];
  trainingPlans?: AiTrainingPlan[];
  groups: string[];
  multiGroups?: string[];
  scoringConfig?: ScoringConfiguration;
  reportDesign?: ReportDesignConfig;
  customTestDefinitions?: TestDefinition[];
  normDatasets?: NormDataset[];
  trials?: TrialBackupData;
  stats: CloudBackupStats;
}

export interface CloudSyncResponse {
  success: boolean;
  message: string;
  found?: boolean;
  coachName?: string;
  role?: 'ADMIN' | 'COACH';
  accountStatus?: CloudAccountStatus;
  hasPassword?: boolean;
  invalidPassword?: boolean;
  suspended?: boolean;
  backup?: CloudBackupPayload;
  timestamp?: string;
  provider?: string;
  persistent?: boolean;
}
