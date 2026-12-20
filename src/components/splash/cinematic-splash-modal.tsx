'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { AthleteProfile } from '@/types/athlete';
import {
  ArrowRight,
  UserCheck,
  ShieldCheck,
  Cloud,
  CheckCircle2,
  RefreshCw,
  Lock,
  Eye,
  EyeOff,
  FileText,
  HeartPulse,
  Cookie,
  Scale,
  AlertTriangle,
} from 'lucide-react';
import { db } from '@/lib/storage/local-storage-db';
import { CloudBackupPayload } from '@/types/cloud-backup';
import { LegalDocumentsModal, LegalDocTab } from '@/components/legal/legal-documents-modal';
import { isSystemAdminEmail, isValidCoachGmail } from '@/lib/admin/admin-config';

interface CinematicSplashModalProps {
  isOpen: boolean;
  onClose: () => void;
  athletes?: AthleteProfile[];
  onComplete: (
    coachName: string,
    selectedAthleteIds: string[],
    organizationName: string,
    coachEmail?: string
  ) => void;
  onAddNewAthlete?: (athlete: AthleteProfile) => void;
  defaultCoachName?: string;
  defaultOrganization?: string;
  initialPhase?: 'typewriter' | 'prompt_coach';
}

const FULL_HEADLINE = 'THE MOST ADVANCED ATHLETIC TESTING PLATFORM';
const FULL_SUBTITLE =
  'WellPerform Olympic biomechanical kinetics. World Athletics scoring models. AI periodization.';

export function CinematicSplashModal(props: CinematicSplashModalProps) {
  if (!props.isOpen) return null;
  return <CinematicSplashContent {...props} />;
}

function CinematicSplashContent({
  onClose,
  onComplete,
  defaultOrganization = 'National Athletics High Performance Centre',
  initialPhase = 'typewriter',
}: CinematicSplashModalProps) {
  const [phase, setPhase] = useState<'typewriter' | 'prompt_coach' | 'welcome'>(initialPhase);
  const [isDissolving, setIsDissolving] = useState(false);

  // User input states (always blank at first so every user enters their mandatory Gmail)
  const [coachName, setCoachName] = useState('');
  const [coachEmail, setCoachEmail] = useState('');
  const [coachPassword, setCoachPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [accountHasPassword, setAccountHasPassword] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  // Cloud detection state
  const [isCheckingCloud, setIsCheckingCloud] = useState(false);
  const [foundCloudBackup, setFoundCloudBackup] = useState<CloudBackupPayload | null>(null);
  const [cloudMessage, setCloudMessage] = useState<string | null>(null);
  const [verifiedCloudName, setVerifiedCloudName] = useState<string | null>(null);
  const [correctedNotice, setCorrectedNotice] = useState<string | null>(null);
  const [showEphemeralWarning, setShowEphemeralWarning] = useState(false);

  // Legal document modal state
  const [legalModalTab, setLegalModalTab] = useState<LegalDocTab | null>(null);

  // Typewriter state
  const [displayedHeadline, setDisplayedHeadline] = useState('');
  const [displayedSubtitle, setDisplayedSubtitle] = useState('');
  const [isHeadlineDone, setIsHeadlineDone] = useState(false);
  const [isSubtitleDone, setIsSubtitleDone] = useState(false);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const coachNameRef = useRef(coachName);

  const handleNameChange = (val: string) => {
    coachNameRef.current = val;
    setCoachName(val);
    if (errorMessage) setErrorMessage('');
    if (correctedNotice) setCorrectedNotice(null);
  };

  const handleEmailChange = (val: string) => {
    setCoachEmail(val);
    if (errorMessage) setErrorMessage('');
    const clean = val.trim().toLowerCase();
    if (!isValidCoachGmail(clean)) {
      setFoundCloudBackup(null);
      setCloudMessage(null);
      setVerifiedCloudName(null);
      setCorrectedNotice(null);
      setAccountHasPassword(null);
      setShowEphemeralWarning(false);
    }
  };

  // 1. Scene 1: Slow cinematic typewriter execution on mount (when starting from intro)
  useEffect(() => {
    if (initialPhase !== 'typewriter') {
      return;
    }

    let headIdx = 0;
    let subIdx = 0;
    let subTimeout: NodeJS.Timeout | null = null;
    let subInterval: NodeJS.Timeout | null = null;
    let dissolveTimeout: NodeJS.Timeout | null = null;

    const headInterval = setInterval(() => {
      headIdx++;
      if (headIdx <= FULL_HEADLINE.length) {
        setDisplayedHeadline(FULL_HEADLINE.slice(0, headIdx));
      } else {
        clearInterval(headInterval);
        setIsHeadlineDone(true);

        subTimeout = setTimeout(() => {
          subInterval = setInterval(() => {
            subIdx++;
            if (subIdx <= FULL_SUBTITLE.length) {
              setDisplayedSubtitle(FULL_SUBTITLE.slice(0, subIdx));
            } else {
              if (subInterval) clearInterval(subInterval);
              setIsSubtitleDone(true);

              dissolveTimeout = setTimeout(() => {
                setIsDissolving(true);
                setTimeout(() => {
                  setPhase('prompt_coach');
                  setIsDissolving(false);
                }, 800);
              }, 2200);
            }
          }, 20);
        }, 250);
      }
    }, 38);

    return () => {
      clearInterval(headInterval);
      if (subInterval) clearInterval(subInterval);
      if (subTimeout) clearTimeout(subTimeout);
      if (dissolveTimeout) clearTimeout(dissolveTimeout);
    };
  }, [initialPhase]);

  // Focus mandatory Gmail input when entering Scene 2
  useEffect(() => {
    if (phase === 'prompt_coach' && !isDissolving) {
      const t = setTimeout(() => {
        emailInputRef.current?.focus();
      }, 100);
      return () => clearTimeout(t);
    }
  }, [phase, isDissolving]);

  // Cloud backup detector: Debounced lookup when valid Gmail is entered (auto-fetches & auto-corrects Coach Name)
  useEffect(() => {
    const clean = coachEmail.trim().toLowerCase();
    if (!isValidCoachGmail(clean)) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsCheckingCloud(true);
      try {
        const res = await db.fetchCloudBackup(clean);
        const localVault = db.getAccountVault(clean);
        if (cancelled) return;

        setAccountHasPassword(Boolean(res.hasPassword));

        const isDeployedHost =
          typeof window !== 'undefined' &&
          !['localhost', '127.0.0.1'].includes(window.location.hostname);
        setShowEphemeralWarning(isDeployedHost && res.persistent === false);

        const cloudBackup = res.found && res.backup ? res.backup : null;
        const cloudCount = cloudBackup?.athletes?.length ?? 0;
        const vaultCount = localVault?.athletes?.length ?? 0;
        const cloudMs = cloudBackup?.timestamp ? Date.parse(cloudBackup.timestamp) || 0 : 0;
        const vaultMs = localVault?.timestamp ? Date.parse(localVault.timestamp) || 0 : 0;
        const adminMs = cloudBackup?.adminModifiedAt ? Date.parse(cloudBackup.adminModifiedAt) || 0 : 0;

        let effectiveBackup: CloudBackupPayload | null = null;
        if (cloudBackup && adminMs > 0 && adminMs >= vaultMs) {
          effectiveBackup = cloudBackup;
        } else if (cloudBackup && cloudCount > 0 && localVault && vaultCount > 0) {
          effectiveBackup = vaultMs > cloudMs ? localVault : cloudBackup;
        } else if (cloudBackup && cloudCount > 0) {
          effectiveBackup = cloudBackup;
        } else if (localVault && vaultCount > 0) {
          effectiveBackup = localVault;
        } else {
          effectiveBackup = cloudBackup || localVault || null;
        }

        if (effectiveBackup) {
          setFoundCloudBackup(effectiveBackup);
          const remoteName = effectiveBackup.coachName?.trim();
          const hasRealRemoteName = Boolean(remoteName && remoteName !== 'Lead Coach');
          if (hasRealRemoteName && remoteName) {
            setVerifiedCloudName(remoteName);
            const previousName = coachNameRef.current.trim();
            if (previousName !== remoteName) {
              coachNameRef.current = remoteName;
              setCoachName(remoteName);
              setCorrectedNotice(
                previousName
                  ? `Auto-corrected from "${previousName}" to verified Gmail account name`
                  : 'Auto-fetched your name from verified Gmail account'
              );
            } else {
              setCorrectedNotice('Verified Gmail • Matches registered coach profile');
            }
          } else {
            setVerifiedCloudName(null);
            setCorrectedNotice(null);
          }

          const athCount = effectiveBackup.stats?.athleteCount ?? effectiveBackup.athletes?.length ?? 0;
          const assCount = effectiveBackup.stats?.assessmentCount ?? effectiveBackup.assessments?.length ?? 0;
          const isSuspended =
            (res.accountStatus === 'suspended' || effectiveBackup.accountStatus === 'suspended') &&
            !isSystemAdminEmail(clean);
          setCloudMessage(
            isSuspended
              ? `Account Suspended: Access for ${clean} has been disabled by the System Administrator.`
              : hasRealRemoteName
              ? `Account Verified! Recognized Coach ${remoteName} (${clean}) with ${athCount} athletes & ${assCount} assessments. Data will restore automatically on entry.`
              : `Account Recognized! Found saved profile for ${clean} with ${athCount} athletes and ${assCount} assessments. All data will be restored automatically on entry.`
          );
        } else {
          setFoundCloudBackup(null);
          setVerifiedCloudName(null);
          setCorrectedNotice(null);
          setCloudMessage(
            `Ready to link: All squad data and testing records will automatically backup under ${clean}.`
          );
        }
      } catch {
        // Ignore lookup error
      } finally {
        if (!cancelled) setIsCheckingCloud(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [coachEmail]);

  const handleCoachSubmit = async () => {
    const trimmedName = coachName.trim();
    const trimmedEmail = coachEmail.trim().toLowerCase();
    const trimmedPassword = coachPassword.trim();

    if (!isValidCoachGmail(trimmedEmail)) {
      setErrorMessage('A valid @gmail.com address is mandatory for every coach and admin account.');
      emailInputRef.current?.focus();
      return;
    }

    if (!trimmedPassword) {
      setErrorMessage('Password is required for every Gmail login.');
      passwordInputRef.current?.focus();
      return;
    }

    if (accountHasPassword !== true && trimmedPassword.length < 4) {
      setErrorMessage('Please create a password of at least 4 characters.');
      passwordInputRef.current?.focus();
      return;
    }

    setErrorMessage('');
    let backupToUse: CloudBackupPayload | null = null;
    let latestAccountStatus: 'active' | 'suspended' = 'active';

    // Always verify password & fresh account status directly against cloud on submit
    setIsCheckingCloud(true);
    try {
      const authRes = await db.authenticateWithPassword(
        trimmedEmail,
        trimmedPassword,
        trimmedName || undefined
      );

      if (!authRes.success) {
        if (authRes.suspended && !isSystemAdminEmail(trimmedEmail)) {
          setErrorMessage(
            authRes.message ||
              'Access suspended by System Administrator. Contact aviroopdeca@gmail.com to reactivate this account.'
          );
          return;
        }
        setErrorMessage(authRes.message || 'Incorrect password for this Gmail account.');
        if (authRes.invalidPassword) {
          passwordInputRef.current?.focus();
        }
        return;
      }

      setAccountHasPassword(true);
      latestAccountStatus = authRes.accountStatus || authRes.backup?.accountStatus || 'active';
      if (authRes.found && authRes.backup) {
        backupToUse = authRes.backup;
        setFoundCloudBackup(authRes.backup);
      } else if (authRes.backup) {
        backupToUse = authRes.backup;
      } else {
        setFoundCloudBackup(null);
      }
    } finally {
      setIsCheckingCloud(false);
    }

    if (
      !isSystemAdminEmail(trimmedEmail) &&
      (latestAccountStatus === 'suspended' || backupToUse?.accountStatus === 'suspended')
    ) {
      setErrorMessage(
        'Access suspended by System Administrator. Contact aviroopdeca@gmail.com to reactivate this account.'
      );
      return;
    }

    const localVault = db.getAccountVault(trimmedEmail);
    const remoteName = backupToUse?.coachName?.trim() || localVault?.coachName?.trim();
    const hasRealRemoteName = Boolean(remoteName && remoteName !== 'Lead Coach');
    let finalName = trimmedName;

    // Auto-correct or auto-fill username from verified cloud/vault Gmail profile
    if (hasRealRemoteName && remoteName) {
      finalName = remoteName;
      if (trimmedName !== remoteName) {
        coachNameRef.current = remoteName;
        setCoachName(remoteName);
        setVerifiedCloudName(remoteName);
        setCorrectedNotice(
          trimmedName
            ? `Auto-corrected from "${trimmedName}" to verified Gmail account name`
            : 'Auto-fetched your name from verified Gmail account'
        );
      }
    }

    if (!finalName) {
      setErrorMessage(
        'No existing cloud backup found for this Gmail — please enter your Coach Full Name to continue.'
      );
      nameInputRef.current?.focus();
      return;
    }

    if (backupToUse?.accountStatus === 'suspended' && !isSystemAdminEmail(trimmedEmail)) {
      setErrorMessage(
        'Access suspended by System Administrator. Contact support to reactivate this account.'
      );
      return;
    }

    db.setCoachEmail(trimmedEmail);

    if (isSystemAdminEmail(trimmedEmail)) {
      await db.establishAdminSession(trimmedEmail);
    } else {
      db.clearAdminSession().catch(() => {});
    }

    const resolved = db.resolveAndRestoreAccountData(trimmedEmail, finalName, backupToUse);
    const restoredIds = resolved.athletes.map((a) => a.id);

    if (resolved.needsCloudHeal || !backupToUse) {
      db.syncToCloud(trimmedEmail, finalName).catch(() => {});
    } else {
      const ping = await db.recordLoginPing(trimmedEmail, finalName);
      if (ping.suspended && !isSystemAdminEmail(trimmedEmail)) {
        setErrorMessage(
          'Access suspended by System Administrator. Contact support to reactivate this account.'
        );
        return;
      }
    }

    setIsDissolving(true);
    setTimeout(() => {
      setPhase('welcome');
      setIsDissolving(false);

      setTimeout(() => {
        setIsDissolving(true);
        setTimeout(() => {
          onComplete(finalName, restoredIds, defaultOrganization, trimmedEmail);
          onClose();
        }, 700);
      }, 2200);
    }, 700);
  };

  return (
    <div className="fixed inset-0 z-[9999] w-screen h-[100dvh] min-h-[100dvh] bg-[#020204] text-white flex flex-col justify-between px-4 sm:px-8 py-4 sm:py-6 select-none overflow-y-auto overflow-x-hidden">
      {/* Background cinematic vignette and subtle ambient glow */}
      <div className="fixed inset-0 bg-radial-vignette opacity-85 pointer-events-none" />
      <div className="fixed -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[500px] bg-red-600/12 rounded-full blur-[140px] pointer-events-none" />
      <div className="fixed -bottom-40 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-rose-600/10 rounded-full blur-[120px] pointer-events-none" />

      {/* ======================================================================= */}
      {/* TOP BRAND ANCHOR: OFFICIAL WELLPERFORM LOGO & WORDMARK                  */}
      {/* ======================================================================= */}
      <header className="relative z-10 w-full max-w-5xl mx-auto flex items-center justify-between gap-3 shrink-0 pt-1">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl overflow-hidden shadow-[0_0_22px_rgba(237,3,3,0.55)] border border-red-400/40 bg-[#ed0303] flex items-center justify-center shrink-0">
            <Image
              src="/logo.png"
              alt="WellPerform Logo"
              width={44}
              height={44}
              priority
              unoptimized
              className="w-full h-full object-cover scale-[1.08]"
            />
          </div>
          <div className="text-left">
            <div className="text-sm sm:text-base font-black tracking-wide leading-none flex items-center">
              <span className="text-white">Well</span>
              <span className="text-rose-500">Perform</span>
            </div>
            <div className="text-[10px] text-slate-400 font-medium tracking-wide mt-0.5">
              High-Performance Athletics &amp; Sports Science Lab
            </div>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/80 border border-slate-800 text-[10px] font-mono text-slate-300">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Local-First Privacy &bull; Verified WA &amp; AFI Norms</span>
        </div>
      </header>

      {/* ======================================================================= */}
      {/* CENTER CONTENT STAGE                                                    */}
      {/* ======================================================================= */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center my-auto py-6 sm:py-8 w-full">
        {/* SCENE 1: TYPEWRITER */}
        {phase === 'typewriter' && (
          <div
            className={`max-w-4xl mx-auto text-center space-y-5 transition-all duration-700 ${
              isDissolving ? 'opacity-0 scale-95 blur-md' : 'opacity-100 scale-100 blur-0'
            }`}
          >
            <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto rounded-2xl overflow-hidden shadow-[0_0_40px_rgba(237,3,3,0.65)] border border-red-400/45 bg-[#ed0303]">
              <Image
                src="/logo.png"
                alt="WellPerform Emblem"
                width={80}
                height={80}
                priority
                unoptimized
                className="w-full h-full object-cover scale-[1.08]"
              />
            </div>

            <h1 className="text-2xl sm:text-5xl md:text-6xl font-black tracking-tight text-white uppercase leading-[1.1] min-h-[90px] sm:min-h-[140px] flex items-center justify-center">
              <span className="text-white drop-shadow-[0_10px_30px_rgba(255,255,255,0.15)]">
                {displayedHeadline}
              </span>
              {!isHeadlineDone && (
                <span className="inline-block w-2 sm:w-3.5 h-7 sm:h-12 ml-2 bg-rose-500 animate-pulse align-middle shrink-0" />
              )}
            </h1>

            <p className="text-xs sm:text-lg text-slate-400 font-normal max-w-2xl mx-auto leading-relaxed min-h-[44px] flex items-center justify-center">
              <span>{displayedSubtitle}</span>
              {isHeadlineDone && !isSubtitleDone && (
                <span className="inline-block w-1.5 h-4 ml-1.5 bg-amber-400 animate-pulse align-middle shrink-0" />
              )}
            </p>

            <div>
              <button
                type="button"
                onClick={() => setPhase('prompt_coach')}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-semibold text-slate-300 hover:text-white transition"
              >
                <span>Skip to Coach Login</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}

        {/* SCENE 2: LOGIN / COACH AUTHORIZATION */}
        {phase === 'prompt_coach' && (
          <div
            className={`max-w-xl w-full mx-auto text-center space-y-5 sm:space-y-6 transition-all duration-700 ${
              isDissolving ? 'opacity-0 scale-95 blur-md' : 'opacity-100 scale-100 blur-0'
            }`}
          >
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-[10px] font-mono tracking-[0.22em] text-rose-400 uppercase">
                <UserCheck className="w-3.5 h-3.5 text-rose-500" />
                <span>WELLPERFORM &bull; COACH PORTAL</span>
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight">
                Authorize Coach Identity &amp; Cloud Sync
              </h2>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Your <span className="text-rose-400 font-semibold">@gmail.com</span> address is mandatory for every account to sync squads securely across mobile, tablet, and desktop.
              </p>
            </div>

            {/* Inputs: Mandatory Gmail first, then Coach Full Name */}
            <div className="space-y-4 max-w-md mx-auto text-left">
              <div>
                <label className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1 ml-1">
                  <span>
                    Coach Gmail <span className="text-rose-500">* Required</span>
                  </span>
                  {isCheckingCloud && (
                    <span className="text-[10px] text-rose-400 flex items-center gap-1 font-mono normal-case">
                      <RefreshCw className="w-3 h-3 animate-spin" /> Checking cloud...
                    </span>
                  )}
                </label>
                <input
                  ref={emailInputRef}
                  type="email"
                  name="coach-gmail-login"
                  required
                  autoComplete="off"
                  value={coachEmail}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCoachSubmit();
                  }}
                  placeholder="Enter your @gmail.com address..."
                  className={`w-full bg-slate-950/90 border-b-2 rounded-t-xl px-4 py-3 text-sm sm:text-base font-semibold text-white placeholder:text-slate-600 focus:outline-hidden transition shadow-inner ${
                    coachEmail.trim() && !isValidCoachGmail(coachEmail)
                      ? 'border-amber-500 focus:border-rose-500'
                      : isValidCoachGmail(coachEmail)
                      ? 'border-emerald-500 focus:border-emerald-400'
                      : 'border-slate-700 focus:border-rose-500'
                  }`}
                />
                {coachEmail.trim() && !isValidCoachGmail(coachEmail) && (
                  <p className="mt-1 ml-1 text-[11px] text-amber-400 font-medium">
                    Gmail is mandatory — please enter a valid <span className="font-mono">@gmail.com</span> address.
                  </p>
                )}
              </div>

              <div>
                <label className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1 ml-1">
                  <span>
                    Password <span className="text-rose-500">* Required</span>
                  </span>
                  {accountHasPassword === true ? (
                    <span className="text-[10px] text-amber-400 font-semibold normal-case tracking-normal flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Password protected
                    </span>
                  ) : isValidCoachGmail(coachEmail) && accountHasPassword === false ? (
                    <span className="text-[10px] text-emerald-400 font-semibold normal-case tracking-normal">
                      New password setup
                    </span>
                  ) : null}
                </label>
                <div className="relative">
                  <input
                    ref={passwordInputRef}
                    type={showPassword ? 'text' : 'password'}
                    name="coach-gmail-password"
                    required
                    autoComplete="current-password"
                    value={coachPassword}
                    onChange={(e) => {
                      setCoachPassword(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCoachSubmit();
                    }}
                    placeholder={
                      accountHasPassword === true
                        ? 'Enter your account password...'
                        : 'Create a password (min 4 chars)...'
                    }
                    className={`w-full bg-slate-950/90 border-b-2 rounded-t-xl px-4 pr-11 py-3 text-sm sm:text-base font-semibold text-white placeholder:text-slate-600 focus:outline-hidden transition shadow-inner ${
                      coachPassword.trim().length > 0
                        ? 'border-emerald-500 focus:border-emerald-400'
                        : 'border-slate-700 focus:border-rose-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {isValidCoachGmail(coachEmail) && accountHasPassword === false && (
                  <p className="mt-1 ml-1 text-[11px] text-slate-400">
                    {foundCloudBackup
                      ? 'Set a password once to lock this existing Gmail account.'
                      : 'Choose a password to protect your new Gmail account.'}
                  </p>
                )}
              </div>

              <div>
                <label className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 ml-1">
                  <span>
                    Coach Full Name <span className="text-rose-500">*</span>
                  </span>
                  {verifiedCloudName && (
                    <span className="text-[10px] text-emerald-400 font-semibold normal-case tracking-normal flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Synced from Gmail
                    </span>
                  )}
                </label>
                <input
                  ref={nameInputRef}
                  type="text"
                  name="coach-full-name"
                  autoComplete="off"
                  value={coachName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCoachSubmit();
                  }}
                  placeholder="Type your name (auto-fetches if Gmail already exists)..."
                  className={`w-full bg-slate-950/90 border-b-2 rounded-t-xl px-4 py-3 text-base sm:text-lg font-bold text-white placeholder:text-slate-600 focus:outline-hidden transition shadow-inner ${
                    verifiedCloudName && coachName.trim() === verifiedCloudName
                      ? 'border-emerald-500 focus:border-emerald-400'
                      : 'border-slate-700 focus:border-rose-500'
                  }`}
                />
                {correctedNotice && (
                  <p className="mt-1 ml-1 text-[11px] text-emerald-400 font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>{correctedNotice}</span>
                  </p>
                )}
              </div>

              {cloudMessage && (
                <div
                  className={`p-3 rounded-xl border text-xs leading-relaxed transition-all ${
                    foundCloudBackup?.accountStatus === 'suspended' &&
                    !isSystemAdminEmail(coachEmail)
                      ? 'bg-red-950/60 border-red-500/50 text-rose-200'
                      : foundCloudBackup
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {foundCloudBackup?.accountStatus === 'suspended' &&
                    !isSystemAdminEmail(coachEmail) ? (
                      <Lock className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    ) : foundCloudBackup ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Cloud className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <span>{cloudMessage}</span>
                  </div>
                </div>
              )}

              {showEphemeralWarning && (
                <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-950/35 text-[11px] text-amber-200 leading-relaxed flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Shared Cloud DB Not Connected Yet:</strong> This Vercel deployment is using temporary per-instance server RAM (
                    <span className="font-mono text-amber-300">Local Server Storage</span>), so phone &amp; desktop can see different athlete counts. Add{' '}
                    <strong>Upstash Redis</strong> in Vercel Dashboard &rarr; Storage &amp; redeploy so all devices share one database.
                  </span>
                </div>
              )}

              {errorMessage && (
                <p className="text-xs text-rose-400 font-mono tracking-wide animate-shake text-center">
                  {errorMessage}
                </p>
              )}

              {(() => {
                const emailReady = isValidCoachGmail(coachEmail);
                const passwordReady =
                  accountHasPassword === true
                    ? coachPassword.trim().length > 0
                    : coachPassword.trim().length >= 4;
                const canSubmit = emailReady && passwordReady && !isCheckingCloud && (Boolean(coachName.trim()) || Boolean(verifiedCloudName) || emailReady);
                return (
                  <button
                    type="button"
                    onClick={handleCoachSubmit}
                    disabled={!canSubmit}
                    className={`w-full py-3.5 sm:py-4 px-6 rounded-xl font-bold text-xs uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 ${
                      canSubmit
                        ? 'bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white shadow-[0_0_30px_rgba(225,29,72,0.4)] hover:scale-[1.02] cursor-pointer'
                        : 'bg-slate-900 border border-slate-800 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    <span>
                      {isCheckingCloud
                        ? 'VERIFYING GMAIL IN CLOUD...'
                        : !coachName.trim() && emailReady
                        ? 'VERIFY GMAIL & RECOVER NAME'
                        : 'AUTHORIZE COACH & ENTER'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                );
              })()}

              <p className="text-[10px] text-slate-400 tracking-wide text-center leading-relaxed">
                By authorizing entry, you acknowledge WellPerform&apos;s{' '}
                <button
                  type="button"
                  onClick={() => setLegalModalTab('privacy')}
                  className="underline text-rose-400 hover:text-rose-300 font-semibold"
                >
                  Privacy Policy
                </button>
                ,{' '}
                <button
                  type="button"
                  onClick={() => setLegalModalTab('biometric')}
                  className="underline text-rose-400 hover:text-rose-300 font-semibold"
                >
                  Biometric Data Terms
                </button>
                , and{' '}
                <button
                  type="button"
                  onClick={() => setLegalModalTab('terms')}
                  className="underline text-rose-400 hover:text-rose-300 font-semibold"
                >
                  Terms of Service
                </button>
                .
              </p>
            </div>
          </div>
        )}

        {/* SCENE 3: WELCOME */}
        {phase === 'welcome' && (
          <div
            className={`max-w-2xl mx-auto text-center space-y-5 transition-all duration-700 ${
              isDissolving ? 'opacity-0 scale-105 blur-lg' : 'opacity-100 scale-100 blur-0'
            }`}
          >
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] font-mono tracking-[0.3em] uppercase border ${
                isSystemAdminEmail(coachEmail)
                  ? 'bg-amber-950/60 border-amber-500/50 text-amber-300'
                  : 'bg-rose-950/60 border-rose-500/40 text-rose-300'
              }`}
            >
              <ShieldCheck
                className={`w-3.5 h-3.5 ${
                  isSystemAdminEmail(coachEmail) ? 'text-amber-400' : 'text-rose-400'
                }`}
              />
              <span>
                {isSystemAdminEmail(coachEmail) ? 'ROOT ADMIN AUTHORIZED' : 'ACCESS AUTHORIZED'}
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight uppercase">
              Welcome, {coachName.trim()}
            </h1>

            <p className="text-xs sm:text-sm text-slate-400 font-mono tracking-widest uppercase">
              {foundCloudBackup
                ? `Cloud Backup Restored for ${coachEmail.trim()} • Launching WellPerform...`
                : `Cloud Sync Active for ${coachEmail.trim()} • Launching WellPerform...`}
            </p>

            <div className="w-36 h-1 bg-gradient-to-r from-red-600 via-rose-500 to-amber-400 mx-auto rounded-full animate-pulse mt-6" />
          </div>
        )}
      </div>

      {/* ======================================================================= */}
      {/* BOTTOM LEGAL, PRIVACY POLICY & COMPLIANCE FOOTER                        */}
      {/* ======================================================================= */}
      <footer className="relative z-10 w-full max-w-5xl mx-auto pt-3.5 pb-1 border-t border-slate-800/80 shrink-0 text-center space-y-2.5">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => setLegalModalTab('privacy')}
            className="inline-flex items-center gap-1 text-slate-300 hover:text-rose-400 font-semibold transition"
          >
            <Lock className="w-3 h-3 text-rose-500" />
            <span>Privacy Policy</span>
          </button>
          <span className="text-slate-700">&bull;</span>
          <button
            type="button"
            onClick={() => setLegalModalTab('terms')}
            className="inline-flex items-center gap-1 text-slate-300 hover:text-rose-400 font-semibold transition"
          >
            <FileText className="w-3 h-3 text-rose-500" />
            <span>Terms of Service</span>
          </button>
          <span className="text-slate-700">&bull;</span>
          <button
            type="button"
            onClick={() => setLegalModalTab('biometric')}
            className="inline-flex items-center gap-1 text-slate-300 hover:text-rose-400 font-semibold transition"
          >
            <ShieldCheck className="w-3 h-3 text-rose-500" />
            <span>Athlete Data &amp; DPDP Compliance</span>
          </button>
          <span className="text-slate-700">&bull;</span>
          <button
            type="button"
            onClick={() => setLegalModalTab('medical')}
            className="inline-flex items-center gap-1 text-slate-300 hover:text-rose-400 font-semibold transition"
          >
            <HeartPulse className="w-3 h-3 text-rose-500" />
            <span>Medical &amp; Anti-Doping Notice</span>
          </button>
          <span className="text-slate-700">&bull;</span>
          <button
            type="button"
            onClick={() => setLegalModalTab('cookies')}
            className="inline-flex items-center gap-1 text-slate-300 hover:text-rose-400 font-semibold transition"
          >
            <Cookie className="w-3 h-3 text-rose-500" />
            <span>Cookie &amp; Offline Storage</span>
          </button>
          <span className="text-slate-700">&bull;</span>
          <button
            type="button"
            onClick={() => setLegalModalTab('legal')}
            className="inline-flex items-center gap-1 text-slate-300 hover:text-rose-400 font-semibold transition"
          >
            <Scale className="w-3 h-3 text-rose-500" />
            <span>Legal &amp; Scientific Attributions</span>
          </button>
        </div>

        <div className="space-y-1 text-[10px] text-slate-500 leading-relaxed max-w-3xl mx-auto">
          <p>
            Not a medical device &bull; Maximal testing requires qualified coaching supervision &amp; clearance &bull;
            Supports WADA &amp; NADA clean sport guidelines &bull; Zero third-party ad tracking cookies.
          </p>
          <p className="text-slate-400 font-medium">
            &copy; 2026 WellPerform. All rights reserved. World Athletics, AFI, Olympic &amp; Eurofit standards cited strictly for empirical sports benchmarking.
          </p>
        </div>
      </footer>

      <LegalDocumentsModal
        isOpen={legalModalTab !== null}
        initialTab={legalModalTab ?? 'privacy'}
        onClose={() => setLegalModalTab(null)}
      />
    </div>
  );
}
