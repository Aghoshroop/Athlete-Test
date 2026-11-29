'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import {
  Shield,
  Users,
  Activity,
  Database,
  RefreshCw,
  LogOut,
  Search,
  Edit3,
  Trash2,
  Save,
  CheckCircle2,
  AlertTriangle,
  Ban,
  ArrowLeftRight,
  Download,
  Crown,
  X,
  FileText,
  Trophy,
  Layers,
  Clock,
  HardDrive,
} from 'lucide-react';
import { AdminAccountSummary, AdminSystemTelemetry } from '@/types/admin';
import { AthleteProfile, AthleteStatus } from '@/types/athlete';
import { CloudAccountStatus } from '@/types/cloud-backup';
import { SportZone, getAthleteZone } from '@/types/zone';
import { ADMIN_EMAIL, isSystemAdminEmail } from '@/lib/admin/admin-config';

interface AdminCommandCenterProps {
  adminEmail: string;
  adminName: string;
  onExitToZones: () => void;
  onLogout: () => void;
  onLocalDataUpdated?: () => void;
}

type AccountFilter = 'all' | 'active_now' | 'active_today' | 'with_athletes' | 'suspended';

function formatRelativeTime(iso?: string): string {
  if (!iso) return 'Never';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms) || ms <= 0) return 'Unknown';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function AdminCommandCenter({
  adminEmail,
  adminName,
  onExitToZones,
  onLogout,
  onLocalDataUpdated,
}: AdminCommandCenterProps) {
  const isVerifiedAdmin = isSystemAdminEmail(adminEmail);

  const [accounts, setAccounts] = useState<AdminAccountSummary[]>([]);
  const [telemetry, setTelemetry] = useState<AdminSystemTelemetry | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Filters & search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMode, setFilterMode] = useState<AccountFilter>('all');

  // Selected account inspector state
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'athletes' | 'assessments' | 'controls'>('athletes');

  // Editable draft for selected account
  const [draftCoachName, setDraftCoachName] = useState<string>('');
  const [draftStatus, setDraftStatus] = useState<CloudAccountStatus>('active');
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [draftAthletes, setDraftAthletes] = useState<AthleteProfile[]>([]);
  const [editingAthleteId, setEditingAthleteId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState<string | null>(null);

  const loadAccountEditorDraft = useCallback((acc: AdminAccountSummary) => {
    setSelectedEmail(acc.email);
    setDraftCoachName(acc.coachName);
    setDraftStatus(acc.accountStatus);
    setDraftNotes(acc.adminNotes || '');
    setDraftAthletes(acc.payload.athletes || []);
    setEditingAthleteId(null);
    setInspectorTab('athletes');
  }, []);

  const fetchAdminData = useCallback(
    async (preserveSelection: boolean = true) => {
      if (!isVerifiedAdmin) return;
      setIsLoading(true);
      setErrorMessage('');
      try {
        // Ensure HttpOnly admin session cookie is active before reading admin endpoint
        await fetch('/api/admin/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email: adminEmail }),
        });

        const res = await fetch('/api/admin/accounts', {
          method: 'GET',
          credentials: 'include',
          headers: { 'x-admin-email': adminEmail },
          cache: 'no-store',
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setErrorMessage(data.message || 'Unable to load Root Admin telemetry.');
          return;
        }
        const loadedAccounts = (data.accounts || []) as AdminAccountSummary[];
        setAccounts(loadedAccounts);
        setTelemetry(data.telemetry || null);

        if (preserveSelection && selectedEmail) {
          const updatedSelected = loadedAccounts.find((a) => a.email === selectedEmail);
          if (updatedSelected) {
            loadAccountEditorDraft(updatedSelected);
          }
        }
      } catch {
        setErrorMessage('Network error loading system telemetry.');
      } finally {
        setIsLoading(false);
      }
    },
    [adminEmail, isVerifiedAdmin, loadAccountEditorDraft, selectedEmail]
  );

  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!isVerifiedAdmin) return;
      try {
        await fetch('/api/admin/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email: adminEmail }),
        });
        const res = await fetch('/api/admin/accounts', {
          method: 'GET',
          credentials: 'include',
          headers: { 'x-admin-email': adminEmail },
          cache: 'no-store',
        });
        const data = await res.json();
        if (cancelled) return;
        if (res.ok && data.success) {
          setAccounts(data.accounts || []);
          setTelemetry(data.telemetry || null);
        } else {
          setErrorMessage(data.message || 'Access denied.');
        }
      } catch {
        if (!cancelled) setErrorMessage('Network error communicating with Admin API.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [adminEmail, isVerifiedAdmin]);

  // Strict client-side visibility failsafe
  if (!isVerifiedAdmin) {
    return null;
  }

  const selectedAccount = accounts.find((a) => a.email === selectedEmail) || null;

  const filteredAccounts = accounts.filter((acc) => {
    const q = searchQuery.trim().toLowerCase();
    const matchQuery =
      !q ||
      acc.email.toLowerCase().includes(q) ||
      acc.coachName.toLowerCase().includes(q) ||
      acc.payload.athletes?.some((ath) => ath.fullName.toLowerCase().includes(q));

    if (!matchQuery) return false;
    if (filterMode === 'active_now') return acc.isActiveNow;
    if (filterMode === 'active_today') return acc.isActiveToday;
    if (filterMode === 'with_athletes') return acc.athleteCount > 0;
    if (filterMode === 'suspended') return acc.accountStatus === 'suspended';
    return true;
  });

  const maxAthletesPerAccount = Math.max(1, ...accounts.map((a) => a.athleteCount));

  const handleSaveAccountChanges = async (overridePayload?: {
    targetEmail?: string;
    coachName?: string;
    accountStatus?: CloudAccountStatus;
    adminNotes?: string;
    athletes?: AthleteProfile[];
  }) => {
    const emailToUpdate = overridePayload?.targetEmail || selectedAccount?.email;
    if (!emailToUpdate) return;
    setIsSaving(true);
    setStatusBanner(null);

    const fallbackAthletesCount =
      overridePayload?.athletes?.length ??
      accounts.find((a) => a.email === emailToUpdate)?.athleteCount ??
      0;

    try {
      const bodyPayload: Record<string, unknown> = { email: emailToUpdate };
      if (overridePayload?.coachName !== undefined) {
        bodyPayload.coachName = overridePayload.coachName;
      } else if (selectedAccount?.email === emailToUpdate) {
        bodyPayload.coachName = draftCoachName;
      }
      if (overridePayload?.accountStatus !== undefined) {
        bodyPayload.accountStatus = overridePayload.accountStatus;
      } else if (selectedAccount?.email === emailToUpdate) {
        bodyPayload.accountStatus = draftStatus;
      }
      if (overridePayload?.adminNotes !== undefined) {
        bodyPayload.adminNotes = overridePayload.adminNotes;
      } else if (selectedAccount?.email === emailToUpdate) {
        bodyPayload.adminNotes = draftNotes;
      }
      if (overridePayload?.athletes !== undefined) {
        bodyPayload.athletes = overridePayload.athletes;
      } else if (selectedAccount?.email === emailToUpdate && !overridePayload?.targetEmail) {
        bodyPayload.athletes = draftAthletes;
      }

      const res = await fetch('/api/admin/accounts', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-email': adminEmail,
        },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setStatusBanner({
          type: 'error',
          text: data.message || 'Failed to update account cloud data.',
        });
        return;
      }

      const updatedAcc = data.account as AdminAccountSummary | undefined;
      if (updatedAcc?.accountStatus && selectedAccount?.email === emailToUpdate) {
        setDraftStatus(updatedAcc.accountStatus);
      }

      setStatusBanner({
        type: 'success',
        text:
          overridePayload?.accountStatus === 'suspended'
            ? `Suspended ${emailToUpdate} immediately — sign-in and cloud sync are now blocked.`
            : overridePayload?.accountStatus === 'active'
            ? `Reactivated ${emailToUpdate} — access restored.`
            : `Updated cloud data for ${emailToUpdate} (${updatedAcc?.athleteCount ?? fallbackAthletesCount} athletes).`,
      });
      await fetchAdminData(true);
      onLocalDataUpdated?.();
    } catch {
      setStatusBanner({
        type: 'error',
        text: 'Network error saving account updates.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickToggleStatus = async (acc: AdminAccountSummary) => {
    if (isSystemAdminEmail(acc.email)) return;
    const nextStatus: CloudAccountStatus =
      acc.accountStatus === 'suspended' ? 'active' : 'suspended';
    await handleSaveAccountChanges({
      targetEmail: acc.email,
      accountStatus: nextStatus,
    });
  };

  const handleUpdateAthleteField = (
    athleteId: string,
    patch: Partial<AthleteProfile>
  ) => {
    setDraftAthletes((prev) =>
      prev.map((ath) =>
        ath.id === athleteId
          ? { ...ath, ...patch, updatedAt: new Date().toISOString() }
          : ath
      )
    );
  };

  const handleRemoveAthleteFromDraft = (athleteId: string) => {
    setDraftAthletes((prev) => prev.filter((ath) => ath.id !== athleteId));
  };

  const handleDeleteAssessment = async (assessmentId: string) => {
    if (!selectedAccount) return;
    setIsSaving(true);
    setStatusBanner(null);
    try {
      const nextAssessments = (selectedAccount.payload.assessments || []).filter(
        (ass) => ass.id !== assessmentId
      );
      const res = await fetch('/api/admin/accounts', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-email': adminEmail,
        },
        body: JSON.stringify({
          email: selectedAccount.email,
          assessments: nextAssessments,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStatusBanner({
          type: 'success',
          text: `Removed assessment from ${selectedAccount.email}.`,
        });
        await fetchAdminData(true);
      } else {
        setStatusBanner({ type: 'error', text: data.message || 'Failed to remove assessment.' });
      }
    } catch {
      setStatusBanner({ type: 'error', text: 'Network error removing assessment.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAccount = async (targetEmail: string) => {
    setIsSaving(true);
    setStatusBanner(null);
    try {
      const res = await fetch(
        `/api/admin/accounts?email=${encodeURIComponent(targetEmail)}`,
        {
          method: 'DELETE',
          credentials: 'include',
          headers: { 'x-admin-email': adminEmail },
        }
      );
      const data = await res.json();
      if (res.ok && data.success) {
        setStatusBanner({ type: 'success', text: `Deleted cloud records for ${targetEmail}.` });
        if (selectedEmail === targetEmail) setSelectedEmail(null);
        setDeleteConfirmEmail(null);
        await fetchAdminData(false);
      } else {
        setStatusBanner({ type: 'error', text: data.message || 'Failed to delete account.' });
      }
    } catch {
      setStatusBanner({ type: 'error', text: 'Network error deleting account.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportAccountJson = (acc: AdminAccountSummary) => {
    const json = JSON.stringify(acc.payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wellperform-admin-export-${acc.email.replace(/[^a-z0-9]/gi, '_')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#05060a] text-slate-100 flex flex-col font-sans selection:bg-amber-500/30">
      {/* ==================================================================== */}
      {/* ROOT ADMIN COMMAND HEADER (DISTINCT OBSIDIAN + GOLD MISSION CONTROL) */}
      {/* ==================================================================== */}
      <header className="sticky top-0 z-40 bg-[#090b12]/95 border-b border-amber-500/30 backdrop-blur-xl px-4 sm:px-8 py-3">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl overflow-hidden border border-amber-400/50 shadow-[0_0_20px_rgba(245,158,11,0.35)] bg-[#ed0303] shrink-0">
              <Image
                src="/logo.png"
                alt="WellPerform"
                width={40}
                height={40}
                priority
                unoptimized
                className="w-full h-full object-cover scale-[1.08]"
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm sm:text-base font-black tracking-wide text-white">
                  Well<span className="text-amber-400">Perform</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-sm">
                  <Crown className="w-3 h-3" /> Root Admin Console
                </span>
              </div>
              <p className="text-[11px] text-amber-200/75 font-mono truncate">
                Private System Control • Signed in as {adminName} ({ADMIN_EMAIL})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fetchAdminData(true)}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Telemetry</span>
            </button>

            <button
              type="button"
              onClick={onExitToZones}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-bold text-amber-300 transition cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Coach Zones</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-950/60 hover:bg-red-600 border border-red-500/40 text-xs font-bold text-rose-200 hover:text-white transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN COMMAND CANVAS */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
        {errorMessage && (
          <div className="p-4 rounded-2xl bg-red-950/50 border border-red-500/40 text-rose-200 text-xs flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {statusBanner && (
          <div
            className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
              statusBanner.type === 'success'
                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                : 'bg-red-950/40 border-red-500/40 text-rose-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {statusBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              )}
              <span className="font-semibold">{statusBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 1. PLATFORM-WIDE TELEMETRY OVERVIEW */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-[#0c0e17] border border-amber-500/25 shadow-lg space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span>Signed-In Accounts</span>
              <Shield className="w-4 h-4 text-amber-400" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-white">
                {telemetry?.totalAccounts ?? accounts.length}
              </span>
              <span className="text-[11px] font-mono text-amber-400">
                {telemetry?.suspendedCount ?? 0} suspended
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Every unique coach email recorded across WellPerform
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#0c0e17] border border-emerald-500/25 shadow-lg space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span>Currently Active</span>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> LIVE
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-emerald-400">
                {telemetry?.activeNowCount ?? 0}
              </span>
              <span className="text-xs font-mono text-slate-300">
                active ≤15m • {telemetry?.activeTodayCount ?? 0} today
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Real-time sign-ins and recent cloud activity
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#0c0e17] border border-cyan-500/25 shadow-lg space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span>Total Athletes Managed</span>
              <Users className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-white">
                {telemetry?.totalAthletes ?? 0}
              </span>
              <span className="text-[11px] font-mono text-cyan-300">
                T&amp;F: {telemetry?.totalTrackAthletes ?? 0} | Multi: {telemetry?.totalMultiAthletes ?? 0}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Isolated athlete datasets across all active accounts
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#0c0e17] border border-slate-800 shadow-lg space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span>Assessments &amp; Cloud Data</span>
              <HardDrive className="w-4 h-4 text-rose-400" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-white">
                {telemetry?.totalAssessments ?? 0}
              </span>
              <span className="text-[11px] font-mono text-slate-300">
                {telemetry?.totalPerformances ?? 0} comps • {telemetry?.totalStorageKb ?? 0} KB
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Cumulative scientific diagnostics stored in cloud
            </p>
          </div>
        </section>

        {/* 2. ACCOUNTS DIRECTORY & RECENT SIGN-IN MONITOR + LIVE EDITOR SPLIT */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: ALL ACCOUNTS TABLE / LIST */}
          <div className={`${selectedAccount ? 'xl:col-span-7' : 'xl:col-span-12'} space-y-4`}>
            <div className="p-4 rounded-2xl bg-[#0c0e17] border border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                    <Database className="w-4 h-4 text-amber-400" />
                    <span>All Signed-In Accounts &amp; Athlete Data Allocation</span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    Track who just signed in, which accounts are active, and click any account to inspect or update its data
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search email, coach or athlete..."
                    className="w-full bg-[#06070c] border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${accounts.length})` },
                    { id: 'active_now', label: `Active Now (${accounts.filter((a) => a.isActiveNow).length})` },
                    { id: 'active_today', label: `Active 24h (${accounts.filter((a) => a.isActiveToday).length})` },
                    { id: 'with_athletes', label: `Using Athlete Data (${accounts.filter((a) => a.athleteCount > 0).length})` },
                    { id: 'suspended', label: `Suspended (${accounts.filter((a) => a.accountStatus === 'suspended').length})` },
                  ] as Array<{ id: AccountFilter; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      filterMode === tab.id
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-[#06070c] text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Accounts List */}
              {isLoading && accounts.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 font-mono">
                  Loading platform accounts &amp; telemetry...
                </div>
              ) : filteredAccounts.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                  No signed-in accounts match this filter yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredAccounts.map((acc) => {
                    const isSelected = selectedEmail === acc.email;
                    const usagePct = Math.min(100, Math.round((acc.athleteCount / maxAthletesPerAccount) * 100));

                    return (
                      <div
                        key={acc.email}
                        className={`p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-amber-500/10 border-amber-500 shadow-lg shadow-amber-950/30'
                            : 'bg-[#070910] border-slate-800/90 hover:border-slate-700'
                        }`}
                      >
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {acc.accountStatus === 'suspended' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-red-950 text-rose-300 border border-red-500/40">
                                <Ban className="w-3 h-3" /> SUSPENDED
                              </span>
                            ) : acc.isActiveNow ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-950 text-emerald-300 border border-emerald-500/40">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> ACTIVE NOW
                              </span>
                            ) : acc.isActiveToday ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-500/30">
                                ACTIVE TODAY
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 text-slate-400 border border-slate-700">
                                IDLE
                              </span>
                            )}

                            {acc.role === 'ADMIN' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black bg-amber-500 text-slate-950">
                                <Crown className="w-3 h-3" /> ADMIN
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300">
                                COACH
                              </span>
                            )}

                            <span className="font-bold text-sm text-white truncate">
                              {acc.coachName}
                            </span>
                            <span className="text-xs font-mono text-amber-300/90 truncate">
                              {acc.email}
                            </span>
                          </div>

                          {/* Athletes Data Usage Bar */}
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                            <span className="font-semibold text-cyan-300 flex items-center gap-1">
                              <Users className="w-3.5 h-3.5" />
                              {acc.athleteCount} Athlete{acc.athleteCount === 1 ? '' : 's'}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-950/50 text-rose-300 border border-red-500/20">
                              T&amp;F: {acc.trackAthleteCount}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950/50 text-emerald-300 border border-emerald-500/20">
                              Multi: {acc.multiAthleteCount}
                            </span>
                            <span className="font-mono text-slate-300">
                              {acc.assessmentCount} Tests • {acc.payloadSizeKb} KB
                            </span>
                            <span className="flex items-center gap-1 font-mono text-slate-400">
                              <Clock className="w-3 h-3" />
                              Signed in: {formatRelativeTime(acc.lastLoginAt)}
                            </span>
                          </div>

                          <div className="w-full max-w-md h-1.5 bg-slate-900 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-amber-500 to-cyan-400 rounded-full transition-all"
                              style={{ width: `${acc.athleteCount > 0 ? Math.max(8, usagePct) : 0}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {!isSystemAdminEmail(acc.email) && (
                            <button
                              type="button"
                              onClick={() => handleQuickToggleStatus(acc)}
                              disabled={isSaving}
                              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-black border transition cursor-pointer disabled:opacity-50 ${
                                acc.accountStatus === 'suspended'
                                  ? 'bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-500/50 text-emerald-300'
                                  : 'bg-red-950/60 hover:bg-red-600 border-red-500/40 text-rose-200 hover:text-white'
                              }`}
                              title={
                                acc.accountStatus === 'suspended'
                                  ? 'Reactivate account immediately'
                                  : 'Suspend account immediately (blocks login & sync)'
                              }
                            >
                              {acc.accountStatus === 'suspended' ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Reactivate</span>
                                </>
                              ) : (
                                <>
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Suspend</span>
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleExportAccountJson(acc)}
                            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition"
                            title="Export Account JSON Snapshot"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => loadAccountEditorDraft(acc)}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                              isSelected
                                ? 'bg-amber-500 text-slate-950 shadow-md'
                                : 'bg-amber-500/15 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300'
                            }`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isSelected ? 'Inspecting' : 'Control & Edit'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: ACCOUNT CONTROLLER & DATA EDITOR PANEL */}
          {selectedAccount && (
            <div className="xl:col-span-5 rounded-2xl bg-[#0c0e17] border border-amber-500/35 shadow-2xl overflow-hidden">
              <div className="px-5 py-4 bg-gradient-to-r from-amber-500/15 to-transparent border-b border-amber-500/20 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-amber-400 font-bold">
                    Admin Data Controller
                  </div>
                  <h3 className="text-sm font-black text-white truncate">
                    {selectedAccount.email}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Provider: {selectedAccount.provider} • Last Sync: {formatRelativeTime(selectedAccount.lastSyncAt)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedEmail(null)}
                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Inspector Navigation Tabs */}
              <div className="px-4 pt-3 pb-2 border-b border-slate-800 flex items-center gap-1.5 bg-[#080a11]">
                <button
                  type="button"
                  onClick={() => setInspectorTab('athletes')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    inspectorTab === 'athletes'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  Athletes ({draftAthletes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('assessments')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    inspectorTab === 'assessments'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  Tests ({selectedAccount.assessmentCount})
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('controls')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    inspectorTab === 'controls'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  Account Controls
                </button>
              </div>

              {/* Inspector Body */}
              <div className="p-4 sm:p-5 space-y-4 max-h-[68vh] overflow-y-auto">
                {/* SUBTAB 1: EDIT ATHLETE RECORDS */}
                {inspectorTab === 'athletes' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-300">
                        Live Cloud Athletes Roster
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSaveAccountChanges()}
                        disabled={isSaving}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isSaving ? 'Saving...' : 'Save Athlete Changes'}</span>
                      </button>
                    </div>

                    {draftAthletes.length === 0 ? (
                      <div className="p-8 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-500">
                        This account currently has 0 registered athletes.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {draftAthletes.map((ath) => {
                          const isEditing = editingAthleteId === ath.id;
                          const zone = getAthleteZone(ath);

                          return (
                            <div
                              key={ath.id}
                              className="p-3 rounded-xl bg-[#070910] border border-slate-800 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-amber-300">
                                      {ath.athleteCode}
                                    </span>
                                    <span className="font-bold text-xs text-white truncate">
                                      {ath.fullName}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                                    <span className="inline-flex items-center gap-1">
                                      {zone === 'multi_sports' ? (
                                        <Layers className="w-3 h-3 text-emerald-400" />
                                      ) : (
                                        <Trophy className="w-3 h-3 text-rose-400" />
                                      )}
                                      {ath.sportName || ath.primaryEventName}
                                    </span>
                                    <span>•</span>
                                    <span>{ath.trainingSquad || 'Unassigned'}</span>
                                    <span>•</span>
                                    <span className="uppercase font-mono text-[10px] text-cyan-300">
                                      {ath.status}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setEditingAthleteId(isEditing ? null : ath.id)}
                                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200"
                                  >
                                    {isEditing ? 'Close' : 'Edit'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveAthleteFromDraft(ath.id)}
                                    className="p-1.5 rounded-lg bg-red-950/50 hover:bg-red-600 text-rose-300 hover:text-white transition"
                                    title="Remove athlete from draft (click Save to apply)"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {isEditing && (
                                <div className="pt-2.5 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-0.5">
                                      Full Name
                                    </label>
                                    <input
                                      type="text"
                                      value={ath.fullName}
                                      onChange={(e) =>
                                        handleUpdateAthleteField(ath.id, { fullName: e.target.value })
                                      }
                                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-0.5">
                                      Primary Event / Role
                                    </label>
                                    <input
                                      type="text"
                                      value={ath.primaryEventName}
                                      onChange={(e) =>
                                        handleUpdateAthleteField(ath.id, {
                                          primaryEventName: e.target.value,
                                        })
                                      }
                                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-0.5">
                                      Squad Group
                                    </label>
                                    <input
                                      type="text"
                                      value={ath.trainingSquad || ''}
                                      onChange={(e) =>
                                        handleUpdateAthleteField(ath.id, {
                                          trainingSquad: e.target.value,
                                        })
                                      }
                                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-0.5">
                                      Zone &amp; Status
                                    </label>
                                    <div className="flex gap-1.5">
                                      <select
                                        value={zone}
                                        onChange={(e) =>
                                          handleUpdateAthleteField(ath.id, {
                                            sportZone: e.target.value as SportZone,
                                          })
                                        }
                                        className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-white"
                                      >
                                        <option value="track_and_field">Track &amp; Field</option>
                                        <option value="multi_sports">Multi-Sports</option>
                                      </select>
                                      <select
                                        value={ath.status}
                                        onChange={(e) =>
                                          handleUpdateAthleteField(ath.id, {
                                            status: e.target.value as AthleteStatus,
                                          })
                                        }
                                        className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-white"
                                      >
                                        <option value="active">active</option>
                                        <option value="injured">injured</option>
                                        <option value="rehabilitation">rehab</option>
                                        <option value="off-season">off-season</option>
                                      </select>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* SUBTAB 2: ASSESSMENTS */}
                {inspectorTab === 'assessments' && (
                  <div className="space-y-2.5">
                    {(selectedAccount.payload.assessments || []).length === 0 ? (
                      <div className="p-8 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-500">
                        No diagnostic assessments stored under this account.
                      </div>
                    ) : (
                      (selectedAccount.payload.assessments || []).map((ass) => (
                        <div
                          key={ass.id}
                          className="p-3 rounded-xl bg-[#070910] border border-slate-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span className="font-bold text-xs text-white truncate">
                                {ass.athleteName}
                              </span>
                              <span className="text-[10px] font-mono text-cyan-300">
                                {ass.overallFitnessScore?.toFixed(1) ?? '—'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {ass.assessmentDate} • {ass.batteryName} ({ass.testResults?.length ?? 0} tests)
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteAssessment(ass.id)}
                            disabled={isSaving}
                            className="p-1.5 rounded-lg bg-red-950/50 hover:bg-red-600 text-rose-300 hover:text-white transition shrink-0"
                            title="Delete assessment from cloud"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* SUBTAB 3: ACCOUNT GOVERNANCE & PROFILE CONTROLS */}
                {inspectorTab === 'controls' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Coach Display Name
                      </label>
                      <input
                        type="text"
                        value={draftCoachName}
                        onChange={(e) => setDraftCoachName(e.target.value)}
                        className="w-full bg-[#06070c] border border-slate-700 rounded-xl px-3.5 py-2 text-xs font-bold text-white focus:outline-hidden focus:border-amber-500"
                      />
                    </div>

                    {!isSystemAdminEmail(selectedAccount.email) && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Account Access Status
                          </label>
                          <span className="text-[10px] font-mono text-amber-300/80">
                            Applies immediately
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => {
                              setDraftStatus('active');
                              handleSaveAccountChanges({ accountStatus: 'active' });
                            }}
                            className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                              draftStatus === 'active'
                                ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                                : 'bg-[#06070c] border-slate-800 text-slate-400 hover:border-slate-700'
                            }`}
                          >
                            <Activity className="w-3.5 h-3.5" /> Active
                          </button>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => {
                              setDraftStatus('suspended');
                              handleSaveAccountChanges({ accountStatus: 'suspended' });
                            }}
                            className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                              draftStatus === 'suspended'
                                ? 'bg-red-600/20 border-red-500 text-rose-300'
                                : 'bg-[#06070c] border-slate-800 text-slate-400 hover:border-red-500/40 hover:text-rose-200'
                            }`}
                          >
                            <Ban className="w-3.5 h-3.5" /> Suspended
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Private Admin Notes
                      </label>
                      <textarea
                        rows={3}
                        value={draftNotes}
                        onChange={(e) => setDraftNotes(e.target.value)}
                        placeholder="Add internal audit notes visible only in Root Admin Console..."
                        className="w-full bg-[#06070c] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-hidden focus:border-amber-500"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSaveAccountChanges()}
                      disabled={isSaving}
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSaving ? 'Updating Cloud Record...' : 'Update Cloud Account Data'}</span>
                    </button>

                    {!isSystemAdminEmail(selectedAccount.email) && (
                      <div className="pt-3 border-t border-slate-800 space-y-2">
                        {deleteConfirmEmail === selectedAccount.email ? (
                          <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 space-y-2 text-xs">
                            <p className="text-rose-200 font-semibold">
                              Permanently delete cloud data for {selectedAccount.email}?
                            </p>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleDeleteAccount(selectedAccount.email)}
                                disabled={isSaving}
                                className="flex-1 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmEmail(null)}
                                className="flex-1 py-1.5 rounded-lg bg-slate-800 text-slate-300 font-bold"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmEmail(selectedAccount.email)}
                            className="w-full py-2 rounded-xl border border-red-500/30 bg-red-950/20 hover:bg-red-950/50 text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Purge Cloud Account Record</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
