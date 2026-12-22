'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { DelegateEntryLink } from '@/types/cloud-backup';
import { db } from '@/lib/storage/local-storage-db';
import { isValidCoachGmail } from '@/lib/admin/admin-config';
import {
  Check,
  Copy,
  Link2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Share2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';

interface DelegateAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  meetId?: string;
  meetName?: string;
  onSyncAssistantData?: () => void;
}

export function DelegateAccessModal({
  isOpen,
  onClose,
  meetId,
  meetName,
  onSyncAssistantData,
}: DelegateAccessModalProps) {
  const [links, setLinks] = useState<DelegateEntryLink[]>([]);
  const [label, setLabel] = useState('');
  const [canEnroll, setCanEnroll] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isPulling, setIsPulling] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const coachEmail = (db.getCoachEmail() || '').trim().toLowerCase();
  const coachName = db.getCurrentUser()?.fullName || 'Coach';

  const loadLinks = useCallback(async () => {
    if (!isValidCoachGmail(coachEmail)) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/delegate/links?email=${encodeURIComponent(coachEmail)}&_ts=${Date.now()}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (data.success && Array.isArray(data.links)) {
        setLinks(data.links);
      } else {
        setErrorMsg(data.message || 'Could not load permission links.');
      }
    } catch {
      setErrorMsg('Network error loading permission links.');
    } finally {
      setIsLoading(false);
    }
  }, [coachEmail]);

  useEffect(() => {
    if (isOpen) {
      loadLinks();
    }
  }, [isOpen, loadLinks]);

  if (!isOpen) return null;

  const getShareUrl = (token: string) => {
    if (typeof window === 'undefined') return `/enter/${token}`;
    return `${window.location.origin}/enter/${token}`;
  };

  const handleCreate = async () => {
    if (!isValidCoachGmail(coachEmail)) {
      setErrorMsg('Please sign in with a valid @gmail.com account first.');
      return;
    }
    setIsCreating(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      // Ensure latest local roster/meets are pushed to cloud first so assistant sees them immediately
      await db.syncToCloud(coachEmail, coachName).catch(() => {});

      const res = await fetch('/api/delegate/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: coachEmail,
          coachName,
          label: label.trim() || `Assistant ${links.length + 1}`,
          meetId: meetId || undefined,
          canEnroll,
        }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.links)) {
        setLinks(data.links);
        setLabel('');
        setStatusMsg('Permission link created! Copy or share it via WhatsApp — no login needed.');
      } else {
        setErrorMsg(data.message || 'Could not create link.');
      }
    } catch {
      setErrorMsg('Network error creating permission link.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleActive = async (link: DelegateEntryLink) => {
    setErrorMsg(null);
    try {
      const res = await fetch('/api/delegate/links', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: coachEmail,
          token: link.token,
          active: !link.active,
        }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.links)) {
        setLinks(data.links);
      }
    } catch {
      setErrorMsg('Failed to update link status.');
    }
  };

  const handleDelete = async (link: DelegateEntryLink) => {
    if (!window.confirm(`Revoke and delete permission link "${link.label}"? Anyone using it will lose access immediately.`)) {
      return;
    }
    setErrorMsg(null);
    try {
      const res = await fetch('/api/delegate/links', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: coachEmail, token: link.token }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.links)) {
        setLinks(data.links);
        setStatusMsg(`Revoked link "${link.label}".`);
      }
    } catch {
      setErrorMsg('Failed to revoke link.');
    }
  };

  const handleCopy = async (token: string) => {
    const url = getShareUrl(token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedToken(token);
      setTimeout(() => setCopiedToken(null), 2000);
    } catch {
      setStatusMsg(`Link: ${url}`);
    }
  };

  const handleWhatsAppShare = (link: DelegateEntryLink) => {
    const url = getShareUrl(link.token);
    const text = `WellPerform Data Entry Access (${link.label}${meetName ? ` • ${meetName}` : ''})\nOpen this link to enter athlete data directly (no login required):\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handlePullAssistantData = async () => {
    if (!isValidCoachGmail(coachEmail)) return;
    setIsPulling(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await db.fetchCloudBackup(coachEmail);
      if (res.found && res.backup) {
        db.restoreFromBackupPayload(res.backup);
        if (onSyncAssistantData) onSyncAssistantData();
        setStatusMsg(
          `Synced! Loaded ${res.backup.trials?.athletes?.length || 0} trial athlete(s) and ${
            res.backup.trials?.performances?.length || 0
          } mark(s) from the cloud.`
        );
        loadLinks();
      } else {
        setErrorMsg('No cloud backup found yet for this account.');
      }
    } catch {
      setErrorMsg('Network error pulling assistant data.');
    } finally {
      setIsPulling(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 text-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-700 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-slate-950 px-4 sm:px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-slate-950 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base text-white truncate">
                Share Data-Entry Access (No Login)
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Give helpers a private link to enter scores &amp; enroll athletes directly under your account.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-950/40 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-950/40 text-xs text-emerald-200">
              {statusMsg}
            </div>
          )}

          {/* Create New Link */}
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" />
              Create New Assistant Link
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Long Jump Judge, Track Volunteer..."
                className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={handleCreate}
                disabled={isCreating}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                {isCreating ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                Create Link
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={canEnroll}
                onChange={(e) => setCanEnroll(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              Allow this person to enroll new athletes (in addition to entering marks)
            </label>
          </div>

          {/* Pull latest assistant entries */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800/60 border border-slate-700">
            <span className="text-xs text-slate-300">
              Entered data saves automatically to your cloud account.
            </span>
            <button
              type="button"
              onClick={handlePullAssistantData}
              disabled={isPulling}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isPulling ? 'animate-spin' : ''}`} />
              Sync Assistant Data
            </button>
          </div>

          {/* Active Links List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Active &amp; Paused Links ({links.length})
              </h4>
              <button
                type="button"
                onClick={loadLinks}
                disabled={isLoading}
                className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {links.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-700 text-center text-xs text-slate-400">
                No share links yet. Create one above to let an assistant enter scores without logging in.
              </div>
            ) : (
              links.map((link) => {
                const url = getShareUrl(link.token);
                const isCopied = copiedToken === link.token;
                return (
                  <div
                    key={link.token}
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      link.active
                        ? 'bg-slate-950 border-slate-700'
                        : 'bg-slate-950/50 border-slate-800 opacity-75'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-sm text-white truncate">{link.label}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            link.active
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {link.active ? 'Active' : 'Paused'}
                        </span>
                        {link.canEnroll && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                            Can Enroll
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">
                        {link.entriesCount || 0} saved
                        {link.lastUsedAt
                          ? ` • ${new Date(link.lastUsedAt).toLocaleDateString()}`
                          : ''}
                      </span>
                    </div>

                    <div className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-300 truncate select-all">
                      {url}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(link.token)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-emerald-400" />
                            Copy Link
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleWhatsAppShare(link)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        WhatsApp
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleActive(link)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer ml-auto"
                      >
                        {link.active ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5 text-amber-400" />
                            Pause
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5 text-emerald-400" />
                            Resume
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(link)}
                        aria-label={`Revoke ${link.label}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-500/30 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Revoke
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
