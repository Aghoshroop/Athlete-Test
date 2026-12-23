'use client';

import { AthleteProfile } from '@/types/athlete';
import { getAthleteZone, SportZone } from '@/types/zone';
import { Assessment } from '@/types/assessment';
import { Competition, PerformanceRecord } from '@/types/athletics';
import { NormDataset, ScoringConfiguration } from '@/types/benchmark';
import { TestDefinition, TestingBattery } from '@/types/fitness';
import { AuditLog, UserProfile } from '@/types/user';
import { ReportSnapshot } from '@/types/report';

import { SEED_ATHLETES } from '../data/seed-athletes';
import { SEED_NORM_DATASETS } from '../data/seed-norm-datasets';
import { SEED_TEST_DEFINITIONS, SEED_TESTING_BATTERIES } from '../data/seed-tests';
import { SEED_COMPETITIONS, SEED_PERFORMANCES } from '../data/seed-competitions';
import { SEED_ASSESSMENTS } from '../data/seed-assessments';
import { DEFAULT_SCORING_CONFIG } from '../scoring/benchmark-engine';
import { createDefaultAssessmentForAthlete } from '../data/generate-athlete-assessment';
import { ReportDesignConfig, DEFAULT_REPORT_DESIGN } from '@/types/report-design';
import { AiTrainingPlan } from '@/types/ai-training-plan';
import { CloudBackupPayload, CloudSyncResponse } from '@/types/cloud-backup';
import {
  TrialAthleteEntry,
  TrialCustomEvent,
  TrialMeet,
  TrialPerformanceEntry,
} from '@/types/trials';
import { isSystemAdminEmail, isValidCoachGmail, resolveUserRoleForEmail } from '@/lib/admin/admin-config';

const STORAGE_KEYS = {
  ATHLETES: 'athletics_intel_athletes_v1',
  ASSESSMENTS: 'athletics_intel_assessments_v1',
  COMPETITIONS: 'athletics_intel_competitions_v1',
  PERFORMANCES: 'athletics_intel_performances_v1',
  NORM_DATASETS: 'athletics_intel_norm_datasets_v1',
  TESTS: 'athletics_intel_tests_v1',
  BATTERIES: 'athletics_intel_batteries_v1',
  CONFIG: 'athletics_intel_scoring_config_v1',
  REPORTS: 'athletics_intel_reports_v1',
  AUDIT_LOGS: 'athletics_intel_audit_logs_v1',
  CURRENT_USER: 'athletics_intel_current_user_v1',
  REPORT_DESIGN: 'athletics_intel_report_design_v1',
  TRAINING_PLANS: 'athletics_intel_training_plans_v1',
  GROUPS: 'athletics_intel_groups_v1',
  MULTI_GROUPS: 'athletics_intel_groups_multi_v1',
  TRIAL_MEETS: 'athletics_intel_trial_meets_v1',
  TRIAL_ATHLETES: 'athletics_intel_trial_athletes_v1',
  TRIAL_PERFORMANCES: 'athletics_intel_trial_performances_v1',
  TRIAL_CUSTOM_EVENTS: 'athletics_intel_trial_custom_events_v1',
  COACH_EMAIL: 'athletics_coach_gmail',
  LAST_SYNC: 'athletics_last_cloud_sync',
};

export const DEFAULT_CURRENT_USER: UserProfile = {
  id: 'coach-lead',
  email: '',
  fullName: '',
  role: 'COACH',
  organizationId: 'org-nahpc',
  organizationName: 'National Athletics High Performance Centre',
  assignedSquads: ['Senior Sprint & Hurdle Group A', 'Jumps & Multi-Events'],
  createdAt: '2023-01-01T00:00:00Z',
};

class LocalStorageDB {
  private autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private isSyncingNow: boolean = false;
  private isPullingNow: boolean = false;
  private hasPendingAutoSync = false;
  private autoFlushRegistered = false;

  private isBrowser(): boolean {
    return typeof window !== 'undefined';
  }

  private emitSyncStatus(
    state: 'syncing' | 'synced' | 'error' | 'suspended',
    detail?: { email?: string; timestamp?: string; provider?: string; message?: string }
  ): void {
    if (!this.isBrowser()) return;
    window.dispatchEvent(
      new CustomEvent('wellperform-cloud-sync-status', {
        detail: { state, ...detail },
      })
    );
  }

  private ensureAutoFlushListeners(): void {
    if (!this.isBrowser() || this.autoFlushRegistered) return;
    this.autoFlushRegistered = true;

    const flushOnLeave = () => {
      if (this.hasPendingAutoSync) {
        this.flushPendingAutoBackup(true);
      }
    };

    window.addEventListener('pagehide', flushOnLeave);
    window.addEventListener('beforeunload', flushOnLeave);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.hasPendingAutoSync) {
        this.flushPendingAutoBackup(true);
      }
    });
  }

  scheduleAutoCloudBackup(delayMs: number = 120): void {
    if (!this.isBrowser()) return;
    const activeCoach = localStorage.getItem('athletics_active_coach')?.trim();
    const email = this.getCoachEmail().toLowerCase().trim();
    if (!activeCoach || !isValidCoachGmail(email)) {
      return;
    }

    this.ensureAutoFlushListeners();
    this.hasPendingAutoSync = true;
    this.emitSyncStatus('syncing', { email });

    if (this.autoSyncTimer) {
      clearTimeout(this.autoSyncTimer);
    }

    this.autoSyncTimer = setTimeout(() => {
      this.autoSyncTimer = null;
      this.hasPendingAutoSync = false;
      this.syncToCloud(email, activeCoach, { keepalive: false }).catch(() => { });
    }, delayMs);
  }

  flushPendingAutoBackup(useKeepalive: boolean = true): void {
    if (!this.isBrowser()) return;
    if (this.autoSyncTimer) {
      clearTimeout(this.autoSyncTimer);
      this.autoSyncTimer = null;
    }
    if (!this.hasPendingAutoSync) return;
    this.hasPendingAutoSync = false;

    const activeCoach = localStorage.getItem('athletics_active_coach')?.trim();
    const email = this.getCoachEmail().toLowerCase().trim();
    if (!activeCoach || !isValidCoachGmail(email)) {
      return;
    }
    this.syncToCloud(email, activeCoach, { keepalive: useKeepalive }).catch(() => { });
  }

  private commitAccountChange(): void {
    if (!this.isBrowser()) return;
    this.saveWorkspaceToVault();
    this.scheduleAutoCloudBackup(80);
  }

  private getItem<T>(key: string, fallback: T): T {
    if (!this.isBrowser()) return fallback;
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : fallback;
    } catch {
      return fallback;
    }
  }

  private setItem<T>(key: string, value: T): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error('LocalStorage write error:', e);
    }
  }

  // --- Current User & Role Management ---
  getCurrentUser(): UserProfile {
    const user: UserProfile = {
      ...this.getItem(STORAGE_KEYS.CURRENT_USER, DEFAULT_CURRENT_USER),
    };
    if (user.email === 'coach@athletics.org') {
      user.email = '';
    }
    const rawStoredEmail = this.isBrowser()
      ? (localStorage.getItem(STORAGE_KEYS.COACH_EMAIL) || '').trim()
      : '';
    const storedCoachEmail = rawStoredEmail === 'coach@athletics.org' ? '' : rawStoredEmail;
    if (this.isBrowser()) {
      const activeCoach = localStorage.getItem('athletics_active_coach');
      if (activeCoach && activeCoach.trim() && activeCoach !== 'Coach Rudra Roy' && activeCoach !== 'Coach David Miller') {
        user.fullName = activeCoach.trim();
      }
      if (storedCoachEmail && !user.email) {
        user.email = storedCoachEmail;
      }
    }
    const effectiveEmail = user.email || storedCoachEmail;
    user.role = resolveUserRoleForEmail(effectiveEmail, user.role);
    // Auto-migrate legacy coach identity from previous browser local storage
    if (user && (user.id === 'coach-david-miller' || user.fullName?.includes('David Miller') || user.fullName === 'Coach Rudra Roy')) {
      const activeCoach = this.isBrowser() ? localStorage.getItem('athletics_active_coach') : null;
      const cleanCoach = activeCoach && activeCoach !== 'Coach Rudra Roy' && activeCoach !== 'Coach David Miller' ? activeCoach : '';
      const migratedUser: UserProfile = {
        ...DEFAULT_CURRENT_USER,
        email: effectiveEmail || '',
        fullName: cleanCoach,
        role: resolveUserRoleForEmail(effectiveEmail, user.role),
      };
      this.setItem(STORAGE_KEYS.CURRENT_USER, migratedUser);
      return migratedUser;
    }
    return user;
  }

  setCurrentUser(user: UserProfile): void {
    const enforced: UserProfile = {
      ...user,
      role: resolveUserRoleForEmail(user.email || this.getCoachEmail(), user.role),
    };
    this.setItem(STORAGE_KEYS.CURRENT_USER, enforced);
    this.addAuditLog('update', 'users' as any, enforced.id, `User switched profile to ${enforced.fullName} (${enforced.role})`);
  }

  // --- Clean Production Slate (0 Dummy Athletes) ---
  purgeInitialSeedData(): void {
    if (!this.isBrowser()) return;
    const purged = localStorage.getItem('athletics_seed_data_purged_v3');
    if (!purged) {
      localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify([]));
      localStorage.setItem(STORAGE_KEYS.ASSESSMENTS, JSON.stringify([]));
      localStorage.setItem(STORAGE_KEYS.COMPETITIONS, JSON.stringify([]));
      localStorage.setItem(STORAGE_KEYS.PERFORMANCES, JSON.stringify([]));
      localStorage.setItem(STORAGE_KEYS.TRAINING_PLANS, JSON.stringify([]));
      localStorage.removeItem('athletics_active_squad_athletes');
      localStorage.setItem('athletics_seed_data_purged_v3', 'true');
    }
  }

  // --- Athletes ---
  getAthletes(): AthleteProfile[] {
    this.purgeInitialSeedData();
    const list = this.getItem<AthleteProfile[]>(STORAGE_KEYS.ATHLETES, []);
    return list;
  }

  getAthleteById(id: string): AthleteProfile | undefined {
    return this.getAthletes().find((a) => a.id === id);
  }

  // --- Squad / Training Groups Management (Zone-Isolated) ---
  getGroups(zone?: SportZone): string[] {
    if (zone === 'multi_sports') {
      const storedMulti = this.getItem<string[]>(STORAGE_KEYS.MULTI_GROUPS, []);
      const multiAthleteGroups = this.getAthletes()
        .filter((a) => getAthleteZone(a) === 'multi_sports')
        .map((a) => a.trainingSquad?.trim())
        .filter((s): s is string => Boolean(s && s.length > 0));
      return Array.from(new Set([...storedMulti, ...multiAthleteGroups]))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));
    }

    if (zone === 'track_and_field') {
      const storedTrack = this.getItem<string[]>(STORAGE_KEYS.GROUPS, []);
      const trackAthleteGroups = this.getAthletes()
        .filter((a) => getAthleteZone(a) === 'track_and_field')
        .map((a) => a.trainingSquad?.trim())
        .filter((s): s is string => Boolean(s && s.length > 0));
      return Array.from(new Set([...storedTrack, ...trackAthleteGroups]))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));
    }

    const storedGroups = this.getItem<string[]>(STORAGE_KEYS.GROUPS, []);
    const storedMultiGroups = this.getItem<string[]>(STORAGE_KEYS.MULTI_GROUPS, []);
    const athleteGroups = this.getAthletes()
      .map((a) => a.trainingSquad?.trim())
      .filter((s): s is string => Boolean(s && s.length > 0));

    return Array.from(new Set([...storedGroups, ...storedMultiGroups, ...athleteGroups]))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  }

  saveGroup(groupName: string, zone: SportZone = 'track_and_field'): string[] {
    const trimmed = groupName?.trim();
    if (!trimmed) return this.getGroups(zone);

    const key = zone === 'multi_sports' ? STORAGE_KEYS.MULTI_GROUPS : STORAGE_KEYS.GROUPS;
    const current = this.getItem<string[]>(key, []);
    if (!current.includes(trimmed)) {
      const updated = [...current, trimmed].sort((a, b) => a.localeCompare(b));
      this.setItem(key, updated);
      this.commitAccountChange();
    }
    return this.getGroups(zone);
  }

  deleteGroup(groupName: string, zone: SportZone = 'track_and_field'): string[] {
    const trimmed = groupName?.trim();
    const key = zone === 'multi_sports' ? STORAGE_KEYS.MULTI_GROUPS : STORAGE_KEYS.GROUPS;
    const current = this.getItem<string[]>(key, []);
    const filtered = current.filter((g) => g !== trimmed);
    this.setItem(key, filtered);
    this.commitAccountChange();
    return this.getGroups(zone);
  }

  saveAthlete(athlete: AthleteProfile): void {
    const list = this.getAthletes();
    const idx = list.findIndex((a) => a.id === athlete.id);
    if (idx >= 0) {
      list[idx] = { ...athlete, updatedAt: new Date().toISOString() };
    } else {
      list.unshift(athlete);
    }
    this.setItem(STORAGE_KEYS.ATHLETES, list);
    if (athlete.trainingSquad?.trim()) {
      this.saveGroup(athlete.trainingSquad.trim(), getAthleteZone(athlete));
    }
    this.addAuditLog('update', 'athlete', athlete.id, `Saved athlete profile ${athlete.fullName} (${athlete.athleteCode})`);
    this.commitAccountChange();
  }

  deleteAthlete(athleteId: string): void {
    const list = this.getAthletes();
    const athlete = list.find((a) => a.id === athleteId);
    if (!athlete) return;

    // Remove athlete
    const remainingAthletes = list.filter((a) => a.id !== athleteId);
    this.setItem(STORAGE_KEYS.ATHLETES, remainingAthletes);

    // Cascade remove assessments associated with this athlete
    const allAssessments = this.getAssessments();
    const deletedAssessmentIds = new Set(allAssessments.filter((a) => a.athleteId === athleteId).map((a) => a.id));
    const remainingAssessments = allAssessments.filter((a) => a.athleteId !== athleteId);
    this.setItem(STORAGE_KEYS.ASSESSMENTS, remainingAssessments);

    // Cascade remove performance records associated with this athlete
    const allPerformances = this.getPerformanceRecords();
    const remainingPerformances = allPerformances.filter((p) => p.athleteId !== athleteId);
    this.setItem(STORAGE_KEYS.PERFORMANCES, remainingPerformances);

    // Cascade remove snapshots associated with deleted assessments
    const allReports = this.getReportSnapshots();
    const remainingReports = allReports.filter((r) => !deletedAssessmentIds.has(r.assessmentId));
    this.setItem(STORAGE_KEYS.REPORTS, remainingReports);

    this.addAuditLog(
      'delete',
      'athlete',
      athleteId,
      `Removed athlete profile ${athlete.fullName} (${athlete.athleteCode}) and associated records`
    );
    this.commitAccountChange();
  }

  // --- Assessments ---
  getAssessments(): Assessment[] {
    this.purgeInitialSeedData();
    const list = this.getItem<Assessment[]>(STORAGE_KEYS.ASSESSMENTS, []);
    return list;
  }

  ensureAllAthletesHaveAssessments(zone?: SportZone): Assessment[] {
    const allAthletes = this.getAthletes();
    const athletes = zone ? allAthletes.filter((a) => getAthleteZone(a) === zone) : allAthletes;
    if (athletes.length === 0) return this.getAssessments();
    const currentAssessments = this.getAssessments();
    const existingAthleteIds = new Set(currentAssessments.map((a) => a.athleteId));

    let hasNew = false;
    const updated = [...currentAssessments];

    for (const ath of athletes) {
      if (!existingAthleteIds.has(ath.id)) {
        const generated = createDefaultAssessmentForAthlete(ath);
        updated.push(generated);
        existingAthleteIds.add(ath.id);
        hasNew = true;
      }
    }

    if (hasNew) {
      this.setItem(STORAGE_KEYS.ASSESSMENTS, updated);
      this.addAuditLog(
        'finalize',
        'assessment',
        'all-athletes-batch',
        `Completed standardized physical fitness test batteries for all remaining squad athletes`
      );
      this.commitAccountChange();
    }

    return updated;
  }

  getAssessmentById(id: string): Assessment | undefined {
    return this.getAssessments().find((a) => a.id === id);
  }

  getAssessmentsForAthlete(athleteId: string): Assessment[] {
    return this.getAssessments()
      .filter((a) => a.athleteId === athleteId)
      .sort((a, b) => new Date(b.assessmentDate).getTime() - new Date(a.assessmentDate).getTime());
  }

  saveAssessment(assessment: Assessment): void {
    const list = this.getAssessments();
    const idx = list.findIndex((a) => a.id === assessment.id);
    if (idx >= 0) {
      list[idx] = { ...assessment, updatedAt: new Date().toISOString(), revision: (list[idx].revision ?? 1) + 1 };
    } else {
      list.unshift(assessment);
    }
    this.setItem(STORAGE_KEYS.ASSESSMENTS, list);
    this.addAuditLog(
      assessment.status === 'finalized' ? 'finalize' : 'create',
      'assessment',
      assessment.id,
      `${assessment.status.toUpperCase()} assessment for ${assessment.athleteName} on ${assessment.assessmentDate}`
    );
    this.commitAccountChange();
  }

  // --- Competitions ---
  getCompetitions(): Competition[] {
    this.purgeInitialSeedData();
    return this.getItem<Competition[]>(STORAGE_KEYS.COMPETITIONS, []);
  }

  saveCompetition(comp: Competition): void {
    const list = this.getCompetitions();
    const idx = list.findIndex((c) => c.id === comp.id);
    if (idx >= 0) {
      list[idx] = comp;
    } else {
      list.unshift(comp);
    }
    this.setItem(STORAGE_KEYS.COMPETITIONS, list);
    this.addAuditLog('create', 'competition', comp.id, `Saved competition ${comp.name}`);
    this.commitAccountChange();
  }

  // --- Performance Records ---
  getPerformanceRecords(): PerformanceRecord[] {
    this.purgeInitialSeedData();
    return this.getItem<PerformanceRecord[]>(STORAGE_KEYS.PERFORMANCES, []);
  }

  getPerformanceRecordsForAthlete(athleteId: string): PerformanceRecord[] {
    return this.getPerformanceRecords()
      .filter((p) => p.athleteId === athleteId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  savePerformanceRecord(record: PerformanceRecord): void {
    const list = this.getPerformanceRecords();
    const idx = list.findIndex((p) => p.id === record.id);
    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }
    this.setItem(STORAGE_KEYS.PERFORMANCES, list);
    this.addAuditLog('create', 'performanceRecord', record.id, `Recorded performance for ${record.eventName}: ${record.timeSeconds ? record.timeSeconds + 's' : record.distanceOrHeightMeters + 'm'}`);
    this.commitAccountChange();
  }

  // --- Event-Wise Selection Trials ---
  getTrialMeets(): TrialMeet[] {
    return this.getItem<TrialMeet[]>(STORAGE_KEYS.TRIAL_MEETS, []);
  }

  saveTrialMeet(meet: TrialMeet): void {
    const list = this.getTrialMeets();
    const idx = list.findIndex((m) => m.id === meet.id);
    if (idx >= 0) {
      list[idx] = meet;
    } else {
      list.unshift(meet);
    }
    this.setItem(STORAGE_KEYS.TRIAL_MEETS, list);
    this.commitAccountChange();
  }

  deleteTrialMeet(meetId: string): void {
    const meets = this.getTrialMeets().filter((m) => m.id !== meetId);
    const athletes = this.getTrialAthletes().filter((a) => a.meetId !== meetId);
    const performances = this.getTrialPerformances().filter((p) => p.meetId !== meetId);
    this.setItem(STORAGE_KEYS.TRIAL_MEETS, meets);
    this.setItem(STORAGE_KEYS.TRIAL_ATHLETES, athletes);
    this.setItem(STORAGE_KEYS.TRIAL_PERFORMANCES, performances);
    this.commitAccountChange();
  }

  getTrialAthletes(meetId?: string): TrialAthleteEntry[] {
    const list = this.getItem<TrialAthleteEntry[]>(STORAGE_KEYS.TRIAL_ATHLETES, []);
    return meetId ? list.filter((a) => a.meetId === meetId) : list;
  }

  saveTrialAthlete(entry: TrialAthleteEntry): void {
    const list = this.getTrialAthletes();
    const idx = list.findIndex((a) => a.id === entry.id);
    if (idx >= 0) {
      list[idx] = entry;
    } else {
      list.push(entry);
    }
    this.setItem(STORAGE_KEYS.TRIAL_ATHLETES, list);
    // Clean up any marks whose events were unselected from this athlete
    const allowed = new Set(entry.selectedEventIds);
    const perfs = this.getTrialPerformances().filter(
      (p) =>
        p.trialAthleteId !== entry.id ||
        (allowed.has(p.eventId) && p.competitionCategory === entry.competitionCategory)
    );
    this.setItem(STORAGE_KEYS.TRIAL_PERFORMANCES, perfs);
    this.commitAccountChange();
  }

  deleteTrialAthlete(trialAthleteId: string): void {
    const athletes = this.getTrialAthletes().filter((a) => a.id !== trialAthleteId);
    const perfs = this.getTrialPerformances().filter((p) => p.trialAthleteId !== trialAthleteId);
    this.setItem(STORAGE_KEYS.TRIAL_ATHLETES, athletes);
    this.setItem(STORAGE_KEYS.TRIAL_PERFORMANCES, perfs);
    this.commitAccountChange();
  }

  getTrialPerformances(meetId?: string): TrialPerformanceEntry[] {
    const list = this.getItem<TrialPerformanceEntry[]>(STORAGE_KEYS.TRIAL_PERFORMANCES, []);
    return meetId ? list.filter((p) => p.meetId === meetId) : list;
  }

  saveTrialPerformance(perf: TrialPerformanceEntry): void {
    const list = this.getTrialPerformances();
    const idx = list.findIndex(
      (p) =>
        p.id === perf.id ||
        (p.meetId === perf.meetId &&
          p.trialAthleteId === perf.trialAthleteId &&
          p.eventId === perf.eventId &&
          p.competitionCategory === perf.competitionCategory)
    );
    if (idx >= 0) {
      list[idx] = perf;
    } else {
      list.push(perf);
    }
    this.setItem(STORAGE_KEYS.TRIAL_PERFORMANCES, list);
    this.commitAccountChange();
  }

  deleteTrialPerformance(perfId: string): void {
    const list = this.getTrialPerformances().filter((p) => p.id !== perfId);
    this.setItem(STORAGE_KEYS.TRIAL_PERFORMANCES, list);
    this.commitAccountChange();
  }

  getTrialCustomEvents(): TrialCustomEvent[] {
    return this.getItem<TrialCustomEvent[]>(STORAGE_KEYS.TRIAL_CUSTOM_EVENTS, []);
  }

  saveTrialCustomEvent(evt: TrialCustomEvent): void {
    const list = this.getTrialCustomEvents();
    const idx = list.findIndex((e) => e.id === evt.id);
    if (idx >= 0) {
      list[idx] = evt;
    } else {
      list.push(evt);
    }
    this.setItem(STORAGE_KEYS.TRIAL_CUSTOM_EVENTS, list);
    this.commitAccountChange();
  }

  deleteTrialCustomEvent(eventId: string): void {
    const nextEvents = this.getTrialCustomEvents().filter((e) => e.id !== eventId);
    const nextAthletes = this.getTrialAthletes().map((ath) =>
      ath.selectedEventIds.includes(eventId)
        ? {
            ...ath,
            selectedEventIds: ath.selectedEventIds.filter((id) => id !== eventId),
          }
        : ath
    );
    const nextPerfs = this.getTrialPerformances().filter((p) => p.eventId !== eventId);
    this.setItem(STORAGE_KEYS.TRIAL_CUSTOM_EVENTS, nextEvents);
    this.setItem(STORAGE_KEYS.TRIAL_ATHLETES, nextAthletes);
    this.setItem(STORAGE_KEYS.TRIAL_PERFORMANCES, nextPerfs);
    this.commitAccountChange();
  }

  // --- Norm Datasets ---
  getNormDatasets(): NormDataset[] {
    const list = this.getItem(STORAGE_KEYS.NORM_DATASETS, SEED_NORM_DATASETS);
    const existingIds = new Set(list.map((d) => d.id));
    let hasAdditions = false;
    const merged = [...list];

    for (const seedNorm of SEED_NORM_DATASETS) {
      if (!existingIds.has(seedNorm.id)) {
        merged.push(seedNorm);
        existingIds.add(seedNorm.id);
        hasAdditions = true;
      }
    }

    if (hasAdditions && this.isBrowser()) {
      this.setItem(STORAGE_KEYS.NORM_DATASETS, merged);
    }
    return merged;
  }

  getNormDatasetForTest(testCode: string): NormDataset | undefined {
    return this.getNormDatasets().find((d) => d.testCode === testCode);
  }

  saveNormDataset(dataset: NormDataset): void {
    const list = this.getNormDatasets();
    const idx = list.findIndex((d) => d.id === dataset.id || d.testCode === dataset.testCode);
    if (idx >= 0) {
      list[idx] = dataset;
    } else {
      list.push(dataset);
    }
    this.setItem(STORAGE_KEYS.NORM_DATASETS, list);
    this.addAuditLog('create', 'settings', dataset.id, `Saved benchmark norm dataset for test ${dataset.testCode}`);
    this.commitAccountChange();
  }

  // --- Test Definitions & Batteries ---
  getTestDefinitions(): TestDefinition[] {
    const list = this.getItem(STORAGE_KEYS.TESTS, SEED_TEST_DEFINITIONS);
    const existingIds = new Set(list.map((t) => t.id));
    let hasAdditions = false;
    const merged = [...list];

    for (const seedTest of SEED_TEST_DEFINITIONS) {
      if (!existingIds.has(seedTest.id)) {
        merged.push(seedTest);
        existingIds.add(seedTest.id);
        hasAdditions = true;
      }
    }

    if (hasAdditions && this.isBrowser()) {
      this.setItem(STORAGE_KEYS.TESTS, merged);
    }
    return merged;
  }

  saveTestDefinition(test: TestDefinition): void {
    const list = this.getTestDefinitions();
    const idx = list.findIndex((t) => t.id === test.id);
    if (idx >= 0) {
      list[idx] = test;
    } else {
      list.push(test);
    }
    this.setItem(STORAGE_KEYS.TESTS, list);
    this.addAuditLog('create', 'settings', test.id, `Registered test definition ${test.name}`);
    this.commitAccountChange();
  }

  deleteTestDefinition(testId: string): void {
    const list = this.getTestDefinitions();
    const test = list.find((t) => t.id === testId);
    if (!test) return;
    const remaining = list.filter((t) => t.id !== testId);
    this.setItem(STORAGE_KEYS.TESTS, remaining);

    // Cascade remove associated norm dataset
    const normList = this.getNormDatasets();
    const remainingNorms = normList.filter((d) => d.testCode !== test.code);
    this.setItem(STORAGE_KEYS.NORM_DATASETS, remainingNorms);

    this.addAuditLog('delete', 'settings', testId, `Deleted test definition ${test.name} (${test.code})`);
    this.commitAccountChange();
  }

  getTestingBatteries(): TestingBattery[] {
    const list = this.getItem(STORAGE_KEYS.BATTERIES, SEED_TESTING_BATTERIES);
    const existingIds = new Set(list.map((b) => b.id));
    let hasAdditions = false;
    const merged = [...list];

    for (const seedBattery of SEED_TESTING_BATTERIES) {
      if (!existingIds.has(seedBattery.id)) {
        merged.push(seedBattery);
        existingIds.add(seedBattery.id);
        hasAdditions = true;
      }
    }

    if (hasAdditions && this.isBrowser()) {
      this.setItem(STORAGE_KEYS.BATTERIES, merged);
    }
    return merged;
  }

  // --- Scoring Configurations ---
  getScoringConfig(): ScoringConfiguration {
    return this.getItem(STORAGE_KEYS.CONFIG, DEFAULT_SCORING_CONFIG);
  }

  saveScoringConfig(config: ScoringConfiguration): void {
    this.setItem(STORAGE_KEYS.CONFIG, config);
    this.addAuditLog('update', 'settings', config.id, `Updated scoring configuration weights and thresholds`);
    this.commitAccountChange();
  }

  // --- Report Snapshots ---
  getReportSnapshots(): ReportSnapshot[] {
    return this.getItem(STORAGE_KEYS.REPORTS, []);
  }

  saveReportSnapshot(report: ReportSnapshot): void {
    const list = this.getReportSnapshots();
    list.unshift(report);
    this.setItem(STORAGE_KEYS.REPORTS, list);
    this.addAuditLog('export_report', 'assessment', report.assessmentId, `Generated immutable report snapshot ${report.reportCode}`);
    this.commitAccountChange();
  }

  // --- Audit Logs ---
  getAuditLogs(): AuditLog[] {
    return this.getItem(STORAGE_KEYS.AUDIT_LOGS, [
      {
        id: 'log-seed-1',
        organizationId: 'org-nahpc',
        userId: 'coach-rudra-roy',
        userEmail: 'rudra.roy@athletics.org',
        userName: 'Coach Rudra Roy',
        role: 'COACH',
        action: 'finalize',
        entityType: 'assessment',
        entityId: 'ass-mv-2024-10',
        details: 'FINALIZED assessment for Marcus Vance (ATH-2024-001) with 89.6 overall fitness score.',
        timestamp: '2024-10-15T12:30:00Z',
      },
    ]);
  }

  addAuditLog(
    action: AuditLog['action'],
    entityType: AuditLog['entityType'],
    entityId: string,
    details: string
  ): void {
    if (!this.isBrowser()) return;
    const currentUser = this.getCurrentUser();
    const newLog: AuditLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      organizationId: currentUser.organizationId,
      userId: currentUser.id,
      userEmail: currentUser.email,
      userName: currentUser.fullName,
      role: currentUser.role,
      action,
      entityType,
      entityId,
      details,
      timestamp: new Date().toISOString(),
    };
    const list = this.getAuditLogs();
    list.unshift(newLog);
    // Keep last 100 logs
    this.setItem(STORAGE_KEYS.AUDIT_LOGS, list.slice(0, 100));
  }

  // Report Design Configuration
  getReportDesignConfig(): ReportDesignConfig {
    const saved = this.getItem<ReportDesignConfig>(STORAGE_KEYS.REPORT_DESIGN, DEFAULT_REPORT_DESIGN);
    return { ...DEFAULT_REPORT_DESIGN, ...saved };
  }

  saveReportDesignConfig(config: ReportDesignConfig): void {
    this.setItem(STORAGE_KEYS.REPORT_DESIGN, config);
    this.commitAccountChange();
  }

  // AI Training Plans
  getTrainingPlans(): AiTrainingPlan[] {
    return this.getItem<AiTrainingPlan[]>(STORAGE_KEYS.TRAINING_PLANS, []);
  }

  getTrainingPlansForAthlete(athleteId: string): AiTrainingPlan[] {
    return this.getTrainingPlans()
      .filter((p) => p.athleteId === athleteId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  saveTrainingPlan(plan: AiTrainingPlan): void {
    const list = this.getTrainingPlans();
    const idx = list.findIndex((p) => p.id === plan.id);
    if (idx >= 0) {
      list[idx] = plan;
    } else {
      list.unshift(plan);
    }
    this.setItem(STORAGE_KEYS.TRAINING_PLANS, list);
    this.addAuditLog(
      'create',
      'training_plan',
      plan.id,
      `Generated AI Training Plan (${plan.focusGoal}) for ${plan.athleteName} via ${plan.modelUsed}`
    );
    this.commitAccountChange();
  }

  // --- Cloud Backup & Gmail Sync Engine ---
  getCoachEmail(): string {
    if (!this.isBrowser()) return '';
    const direct = (localStorage.getItem(STORAGE_KEYS.COACH_EMAIL) || '').trim();
    if (direct && direct !== 'coach@athletics.org') return direct;
    const rawUser = this.getItem<UserProfile>(STORAGE_KEYS.CURRENT_USER, DEFAULT_CURRENT_USER);
    const userEmail = (rawUser?.email || '').trim();
    return userEmail && userEmail !== 'coach@athletics.org' ? userEmail : '';
  }

  clearCoachSession(): void {
    if (!this.isBrowser()) return;
    localStorage.removeItem(STORAGE_KEYS.COACH_EMAIL);
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    localStorage.removeItem(STORAGE_KEYS.LAST_SYNC);
  }

  setCoachEmail(email: string): void {
    if (!this.isBrowser()) return;
    const cleanEmail = email.toLowerCase().trim();
    localStorage.setItem(STORAGE_KEYS.COACH_EMAIL, cleanEmail);
    const user = { ...this.getCurrentUser(), email: cleanEmail };
    this.setCurrentUser(user);
  }

  getLastCloudSyncTime(): string | null {
    if (!this.isBrowser()) return null;
    return localStorage.getItem(STORAGE_KEYS.LAST_SYNC);
  }

  setLastCloudSyncTime(time: string): void {
    if (!this.isBrowser()) return;
    localStorage.setItem(STORAGE_KEYS.LAST_SYNC, time);
  }

  getBackupPayload(customEmail?: string, customCoachName?: string): CloudBackupPayload {
    const email = customEmail || this.getCoachEmail() || '';
    const athletes = this.getAthletes();
    const assessments = this.getAssessments();
    const competitions = this.getCompetitions();
    const performances = this.getPerformanceRecords();
    const trainingPlans = this.getTrainingPlans();
    const groups = this.getGroups('track_and_field');
    const multiGroups = this.getGroups('multi_sports');
    const scoringConfig = this.getScoringConfig();
    const reportDesign = this.getReportDesignConfig();
    const customTestDefinitions = this.getTestDefinitions();
    const normDatasets = this.getNormDatasets();
    const trialMeets = this.getTrialMeets();
    const trialAthletes = this.getTrialAthletes();
    const trialPerformances = this.getTrialPerformances();
    const trialCustomEvents = this.getTrialCustomEvents();
    const coachName =
      customCoachName?.trim() ||
      (this.isBrowser() ? localStorage.getItem('athletics_active_coach')?.trim() : '') ||
      this.getCurrentUser().fullName?.trim() ||
      'Lead Coach';

    return {
      email,
      coachName,
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      athletes,
      assessments,
      competitions,
      performances,
      trainingPlans,
      groups,
      multiGroups,
      scoringConfig,
      reportDesign,
      customTestDefinitions,
      normDatasets,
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

  // --- Per-Email Account Vault (Isolates & Preserves Every Coach's Data on This Browser) ---
  private getVaultKey(email: string): string {
    return `wellperform_vault_v1:${email.toLowerCase().trim()}`;
  }

  getAccountVault(email: string): CloudBackupPayload | null {
    if (!this.isBrowser()) return null;
    const clean = email.toLowerCase().trim();
    if (!clean || !clean.includes('@')) return null;
    try {
      const raw = localStorage.getItem(this.getVaultKey(clean));
      return raw ? (JSON.parse(raw) as CloudBackupPayload) : null;
    } catch {
      return null;
    }
  }

  saveWorkspaceToVault(customEmail?: string, customCoachName?: string): void {
    if (!this.isBrowser()) return;
    const rawEmail = (customEmail || this.getCoachEmail() || '').toLowerCase().trim();
    if (!isValidCoachGmail(rawEmail)) return;
    const payload = this.getBackupPayload(rawEmail, customCoachName);
    try {
      localStorage.setItem(this.getVaultKey(rawEmail), JSON.stringify(payload));
    } catch (e) {
      console.error('Vault write error:', e);
    }
  }

  clearWorkingWorkspace(): void {
    if (!this.isBrowser()) return;
    if (this.autoSyncTimer) {
      clearTimeout(this.autoSyncTimer);
      this.autoSyncTimer = null;
    }
    this.hasPendingAutoSync = false;
    localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.ASSESSMENTS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.COMPETITIONS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.PERFORMANCES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.TRAINING_PLANS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.GROUPS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.MULTI_GROUPS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.TRIAL_MEETS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.TRIAL_ATHLETES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.TRIAL_PERFORMANCES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.TRIAL_CUSTOM_EVENTS, JSON.stringify([]));
    localStorage.removeItem(STORAGE_KEYS.TESTS);
    localStorage.removeItem(STORAGE_KEYS.NORM_DATASETS);
    localStorage.removeItem(STORAGE_KEYS.CONFIG);
    localStorage.removeItem(STORAGE_KEYS.REPORT_DESIGN);
    localStorage.removeItem('athletics_active_squad_athletes');
    localStorage.setItem('athletics_seed_data_purged_v3', 'true');
  }

  restoreFromBackupPayload(payload: CloudBackupPayload): boolean {
    if (!this.isBrowser() || !payload) return false;
    try {
      this.setItem(STORAGE_KEYS.ATHLETES, Array.isArray(payload.athletes) ? payload.athletes : []);
      this.setItem(STORAGE_KEYS.ASSESSMENTS, Array.isArray(payload.assessments) ? payload.assessments : []);
      this.setItem(STORAGE_KEYS.COMPETITIONS, Array.isArray(payload.competitions) ? payload.competitions : []);
      this.setItem(STORAGE_KEYS.PERFORMANCES, Array.isArray(payload.performances) ? payload.performances : []);
      this.setItem(STORAGE_KEYS.TRAINING_PLANS, Array.isArray(payload.trainingPlans) ? payload.trainingPlans : []);
      this.setItem(STORAGE_KEYS.GROUPS, Array.isArray(payload.groups) ? payload.groups : []);
      this.setItem(STORAGE_KEYS.MULTI_GROUPS, Array.isArray(payload.multiGroups) ? payload.multiGroups : []);
      this.setItem(STORAGE_KEYS.TRIAL_MEETS, Array.isArray(payload.trials?.meets) ? payload.trials.meets : []);
      this.setItem(STORAGE_KEYS.TRIAL_ATHLETES, Array.isArray(payload.trials?.athletes) ? payload.trials.athletes : []);
      this.setItem(
        STORAGE_KEYS.TRIAL_PERFORMANCES,
        Array.isArray(payload.trials?.performances) ? payload.trials.performances : []
      );
      this.setItem(
        STORAGE_KEYS.TRIAL_CUSTOM_EVENTS,
        Array.isArray(payload.trials?.customEvents) ? payload.trials.customEvents : []
      );
      localStorage.removeItem('athletics_active_squad_athletes');
      if (payload.scoringConfig) {
        this.setItem(STORAGE_KEYS.CONFIG, payload.scoringConfig);
      } else {
        localStorage.removeItem(STORAGE_KEYS.CONFIG);
      }
      if (payload.reportDesign) {
        this.setItem(STORAGE_KEYS.REPORT_DESIGN, payload.reportDesign);
      } else {
        localStorage.removeItem(STORAGE_KEYS.REPORT_DESIGN);
      }
      if (Array.isArray(payload.customTestDefinitions) && payload.customTestDefinitions.length > 0) {
        this.setItem(STORAGE_KEYS.TESTS, payload.customTestDefinitions);
      } else {
        localStorage.removeItem(STORAGE_KEYS.TESTS);
      }
      if (Array.isArray(payload.normDatasets) && payload.normDatasets.length > 0) {
        this.setItem(STORAGE_KEYS.NORM_DATASETS, payload.normDatasets);
      } else {
        localStorage.removeItem(STORAGE_KEYS.NORM_DATASETS);
      }
      const cloudCoachName = payload.coachName?.trim();
      if (cloudCoachName && cloudCoachName !== 'Lead Coach') {
        localStorage.setItem('athletics_active_coach', cloudCoachName);
        const user = this.getCurrentUser();
        user.fullName = cloudCoachName;
        if (payload.email) user.email = payload.email;
        this.setCurrentUser(user);
      } else if (payload.email) {
        const user = this.getCurrentUser();
        user.email = payload.email;
        this.setCurrentUser(user);
      }
      if (payload.email) {
        this.setCoachEmail(payload.email);
        this.saveWorkspaceToVault(payload.email, cloudCoachName);
      }
      this.setLastCloudSyncTime(payload.timestamp || new Date().toISOString());
      this.addAuditLog(
        'update',
        'users' as any,
        payload.email || 'cloud',
        `Restored complete cloud backup with ${payload.athletes?.length ?? 0} athletes and ${payload.assessments?.length ?? 0} assessments`
      );
      return true;
    } catch (e) {
      console.error('Error restoring cloud backup payload:', e);
      return false;
    }
  }

  resolveAndRestoreAccountData(
    email: string,
    coachName: string,
    cloudBackup?: CloudBackupPayload | null
  ): { athletes: AthleteProfile[]; needsCloudHeal: boolean } {
    const cleanEmail = email.toLowerCase().trim();
    const vault = this.getAccountVault(cleanEmail);

    const cloudAthletesCount =
      (cloudBackup?.athletes?.length ?? 0) +
      (cloudBackup?.trials?.athletes?.length ?? 0) +
      (cloudBackup?.trials?.performances?.length ?? 0) +
      (cloudBackup?.trials?.customEvents?.length ?? 0);
    const vaultAthletesCount =
      (vault?.athletes?.length ?? 0) +
      (vault?.trials?.athletes?.length ?? 0) +
      (vault?.trials?.performances?.length ?? 0) +
      (vault?.trials?.customEvents?.length ?? 0);
    const cloudMs = cloudBackup?.timestamp ? Date.parse(cloudBackup.timestamp) || 0 : 0;
    const vaultMs = vault?.timestamp ? Date.parse(vault.timestamp) || 0 : 0;
    const adminMs = cloudBackup?.adminModifiedAt ? Date.parse(cloudBackup.adminModifiedAt) || 0 : 0;

    // 1. If Admin explicitly modified/cleared data in Admin Console newer than local vault, honor Cloud
    if (cloudBackup && adminMs > 0 && adminMs >= vaultMs) {
      this.restoreFromBackupPayload({
        ...cloudBackup,
        coachName:
          cloudBackup.coachName && cloudBackup.coachName !== 'Lead Coach'
            ? cloudBackup.coachName
            : coachName,
      });
      return { athletes: this.getAthletes(), needsCloudHeal: false };
    }

    // 2. Both Cloud & Local Vault have athletes -> prefer newer timestamp
    if (cloudBackup && cloudAthletesCount > 0 && vault && vaultAthletesCount > 0) {
      if (vaultMs > cloudMs) {
        this.restoreFromBackupPayload({ ...vault, email: cleanEmail, coachName });
        return { athletes: this.getAthletes(), needsCloudHeal: true };
      }
      this.restoreFromBackupPayload(cloudBackup);
      return { athletes: this.getAthletes(), needsCloudHeal: false };
    }

    // 3. Cloud has athletes -> restore Cloud
    if (cloudBackup && cloudAthletesCount > 0) {
      this.restoreFromBackupPayload(cloudBackup);
      return { athletes: this.getAthletes(), needsCloudHeal: false };
    }

    // 4. Cloud missed or returned an empty ping stub, while this email has athletes saved locally in Vault
    if (vault && vaultAthletesCount > 0) {
      this.restoreFromBackupPayload({
        ...vault,
        email: cleanEmail,
        coachName: vault.coachName && vault.coachName !== 'Lead Coach' ? vault.coachName : coachName,
      });
      return { athletes: this.getAthletes(), needsCloudHeal: true };
    }

    // 5. Cloud exists with 0 athletes & no local athletes -> restore clean empty cloud profile
    if (cloudBackup) {
      this.restoreFromBackupPayload({
        ...cloudBackup,
        email: cleanEmail,
        coachName:
          cloudBackup.coachName && cloudBackup.coachName !== 'Lead Coach'
            ? cloudBackup.coachName
            : coachName,
      });
      return { athletes: this.getAthletes(), needsCloudHeal: false };
    }

    // 6. Fresh email with no existing cloud or vault data -> clean empty workspace (never inherit prior user's data)
    this.clearWorkingWorkspace();
    localStorage.setItem('athletics_active_coach', coachName);
    this.setCoachEmail(cleanEmail);
    const current = this.getCurrentUser();
    this.setCurrentUser({
      ...current,
      fullName: coachName,
      email: cleanEmail,
      role: resolveUserRoleForEmail(cleanEmail),
    });
    this.saveWorkspaceToVault(cleanEmail, coachName);
    return { athletes: [], needsCloudHeal: true };
  }

  async syncToCloud(
    customEmail?: string,
    customCoachName?: string,
    options?: { keepalive?: boolean }
  ): Promise<{ success: boolean; suspended?: boolean; message: string; provider?: string; persistent?: boolean }> {
    const email = customEmail || this.getCoachEmail();
    if (!isValidCoachGmail(email)) {
      return { success: false, message: 'Valid @gmail.com address is required to sync to cloud.' };
    }

    this.emitSyncStatus('syncing', { email: email.toLowerCase().trim() });
    this.isSyncingNow = true;

    try {
      const payload = this.getBackupPayload(email, customCoachName);
      const clientLastSyncAt = this.getLastCloudSyncTime() || undefined;
      const bodyStr = JSON.stringify({ email, payload, clientLastSyncAt });
      // Browsers reject fetch(..., { keepalive: true }) with TypeError: Failed to fetch when body >= 64 KiB
      const canUseKeepalive = Boolean(options?.keepalive) && bodyStr.length < 60_000;
      const res = await fetch('/api/cloud-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: canUseKeepalive,
        body: bodyStr,
      });
      const data: CloudSyncResponse = await res.json();
      if (res.status === 403 || data.suspended) {
        this.emitSyncStatus('suspended', {
          email: email.toLowerCase().trim(),
          message: data.message,
        });
        if (this.isBrowser()) {
          window.dispatchEvent(
            new CustomEvent('wellperform-account-suspended', {
              detail: {
                email: email.toLowerCase().trim(),
                message: data.message || 'This account has been suspended by the System Administrator.',
              },
            })
          );
        }
        return {
          success: false,
          suspended: true,
          message: data.message || 'Account suspended by administrator.',
        };
      }
      if (data.success) {
        const ts = data.timestamp || new Date().toISOString();
        this.setLastCloudSyncTime(ts);
        this.emitSyncStatus('synced', {
          email: email.toLowerCase().trim(),
          timestamp: ts,
          provider: data.provider,
        });
        return {
          success: true,
          message: data.message,
          provider: data.provider,
          persistent: data.persistent,
        };
      }
      this.emitSyncStatus('error', {
        email: email.toLowerCase().trim(),
        message: data.message || 'Sync failed.',
      });
      return { success: false, message: data.message || 'Sync failed.' };
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : 'Network error during cloud sync.';
      console.warn('Cloud sync network warning:', errMsg);
      this.emitSyncStatus('error', {
        email: email.toLowerCase().trim(),
        message: errMsg,
      });
      return { success: false, message: errMsg };
    } finally {
      this.isSyncingNow = false;
    }
  }

  /**
   * Lightweight cross-device live pull:
   * Fetches the latest cloud backup if its timestamp is strictly newer than the last synced timestamp
   * (and there are no unsaved local writes in flight), then notifies active UI views immediately.
   */
  async pullLatestFromCloudIfNewer(
    customEmail?: string
  ): Promise<{ updated: boolean; suspended?: boolean; message?: string }> {
    if (!this.isBrowser()) return { updated: false };
    if (this.hasPendingAutoSync || this.isSyncingNow || this.isPullingNow) {
      return { updated: false };
    }

    const email = (customEmail || this.getCoachEmail()).toLowerCase().trim();
    if (!isValidCoachGmail(email)) return { updated: false };

    this.isPullingNow = true;
    try {
      const res = await fetch(
        `/api/cloud-sync?email=${encodeURIComponent(email)}&_ts=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return { updated: false };
      const data: CloudSyncResponse = await res.json();
      if (!data.success || !data.found || !data.backup) return { updated: false };

      if (data.accountStatus === 'suspended' || data.backup.accountStatus === 'suspended') {
        window.dispatchEvent(
          new CustomEvent('wellperform-account-suspended', {
            detail: {
              email,
              message:
                data.message || 'This account has been suspended by the System Administrator.',
            },
          })
        );
        return { updated: false, suspended: true, message: data.message };
      }

      // Skip if user started editing while request was in flight
      if (this.hasPendingAutoSync || this.isSyncingNow) {
        return { updated: false };
      }

      const remoteTs = data.backup.timestamp || data.timestamp || '';
      const localTs = this.getLastCloudSyncTime() || '';
      const remoteMs = remoteTs ? Date.parse(remoteTs) || 0 : 0;
      const localMs = localTs ? Date.parse(localTs) || 0 : 0;

      const remoteTrialAthCount = data.backup.trials?.athletes?.length ?? 0;
      const remoteTrialPerfCount = data.backup.trials?.performances?.length ?? 0;
      const localTrialAthCount = this.getTrialAthletes().length;
      const localTrialPerfCount = this.getTrialPerformances().length;
      const trialCountsDiffer =
        remoteTrialAthCount !== localTrialAthCount ||
        remoteTrialPerfCount !== localTrialPerfCount;

      if ((remoteMs > 0 && remoteMs > localMs) || (remoteMs >= localMs && trialCountsDiffer)) {
        const ok = this.restoreFromBackupPayload(data.backup);
        if (ok) {
          this.setLastCloudSyncTime(remoteTs);
          this.emitSyncStatus('synced', {
            email,
            timestamp: remoteTs,
            provider: data.provider,
          });
          window.dispatchEvent(
            new CustomEvent('wellperform-cloud-data-updated', {
              detail: { email, timestamp: remoteTs },
            })
          );
          return { updated: true };
        }
      }
      return { updated: false };
    } catch {
      return { updated: false };
    } finally {
      this.isPullingNow = false;
    }
  }

  async fetchCloudBackup(
    email: string
  ): Promise<{
    found: boolean;
    backup?: CloudBackupPayload;
    message?: string;
    provider?: string;
    persistent?: boolean;
    accountStatus?: 'active' | 'suspended';
    hasPassword?: boolean;
  }> {
    if (!email || !email.includes('@')) {
      return { found: false, message: 'Please enter a valid Gmail address.' };
    }

    try {
      const clean = email.toLowerCase().trim();
      const res = await fetch(`/api/cloud-sync?email=${encodeURIComponent(clean)}&_ts=${Date.now()}`, {
        cache: 'no-store',
      });
      const data: CloudSyncResponse = await res.json();
      if (data.success && data.found && data.backup) {
        return {
          found: true,
          backup: data.backup,
          provider: data.provider,
          persistent: data.persistent,
          message: data.message,
          accountStatus: data.accountStatus || data.backup.accountStatus || 'active',
          hasPassword: Boolean(data.hasPassword),
        };
      }
      return {
        found: false,
        provider: data.provider,
        persistent: data.persistent,
        message: data.message || 'No backup found.',
        accountStatus: data.accountStatus || 'active',
        hasPassword: Boolean(data.hasPassword),
      };
    } catch (e: any) {
      console.error('Cloud fetch exception:', e);
      return { found: false, message: e?.message || 'Network error looking up cloud backup.' };
    }
  }

  async authenticateWithPassword(
    email: string,
    password: string,
    coachName?: string
  ): Promise<{
    success: boolean;
    found?: boolean;
    hasPassword?: boolean;
    invalidPassword?: boolean;
    suspended?: boolean;
    backup?: CloudBackupPayload;
    coachName?: string;
    accountStatus?: 'active' | 'suspended';
    provider?: string;
    persistent?: boolean;
    message?: string;
  }> {
    if (!isValidCoachGmail(email)) {
      return { success: false, message: 'Please enter a valid @gmail.com address.' };
    }
    try {
      const clean = email.toLowerCase().trim();
      const res = await fetch('/api/cloud-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: clean,
          action: 'auth',
          password,
          coachName,
        }),
      });
      const data: CloudSyncResponse = await res.json();
      if (!res.ok || !data.success) {
        return {
          success: false,
          invalidPassword: Boolean(data.invalidPassword || res.status === 401),
          suspended: Boolean(data.suspended || res.status === 403),
          hasPassword: data.hasPassword,
          accountStatus: data.accountStatus,
          message: data.message || 'Authentication failed.',
        };
      }
      return {
        success: true,
        found: data.found,
        hasPassword: Boolean(data.hasPassword),
        backup: data.backup,
        coachName: data.coachName,
        accountStatus: data.accountStatus || data.backup?.accountStatus || 'active',
        provider: data.provider,
        persistent: data.persistent,
        message: data.message,
      };
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Network error verifying password.';
      return { success: false, message };
    }
  }

  async recordLoginPing(
    email: string,
    coachName?: string,
    lastActiveZone?: SportZone
  ): Promise<{ success: boolean; suspended?: boolean; message?: string }> {
    if (!email || !email.includes('@')) {
      return { success: false };
    }
    try {
      const res = await fetch('/api/cloud-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.toLowerCase().trim(),
          action: 'login_ping',
          coachName,
          lastActiveZone,
        }),
      });
      const data: CloudSyncResponse = await res.json();
      const isSuspended = Boolean(data.suspended || res.status === 403);
      if (isSuspended && this.isBrowser()) {
        window.dispatchEvent(
          new CustomEvent('wellperform-account-suspended', {
            detail: {
              email: email.toLowerCase().trim(),
              message:
                data.message || 'This account has been suspended by the System Administrator.',
            },
          })
        );
      }
      return {
        success: Boolean(data.success),
        suspended: isSuspended,
        message: data.message,
      };
    } catch {
      return { success: false };
    }
  }

  async establishAdminSession(email: string): Promise<boolean> {
    if (!isSystemAdminEmail(email)) return false;
    try {
      const res = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: email.toLowerCase().trim() }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async clearAdminSession(): Promise<void> {
    try {
      await fetch('/api/admin/session', {
        method: 'DELETE',
        credentials: 'include',
      });
    } catch {
      // Ignore
    }
  }

  // Reset database back to clean empty state (0 dummy athletes)
  resetToSeed(): void {
    if (!this.isBrowser()) return;
    this.clearWorkingWorkspace();
    const activeEmail = this.getCoachEmail().toLowerCase().trim();
    if (activeEmail && activeEmail.includes('@')) {
      localStorage.removeItem(this.getVaultKey(activeEmail));
    }
  }
}

export const db = new LocalStorageDB();
