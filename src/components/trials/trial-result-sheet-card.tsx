'use client';

import React from 'react';
import { RankedTrialSheet, TrialMeet } from '@/types/trials';
import { formatDobDisplay, resolveDisplayClub } from '@/lib/scoring/trial-ranking';
import { Download, Medal, Printer, ShieldCheck } from 'lucide-react';

interface TrialResultSheetCardProps {
  sheet: RankedTrialSheet;
  meet: TrialMeet;
  clubName?: string;
  pageNumber?: number;
  totalPages?: number;
  forPrint?: boolean;
  onPrintSingleSheet?: (sheet: RankedTrialSheet) => void;
  onExportCsv?: (sheet: RankedTrialSheet) => void;
}

export function TrialResultSheetCard({
  sheet,
  meet,
  clubName,
  pageNumber,
  totalPages,
  forPrint = false,
  onPrintSingleSheet,
  onExportCsv,
}: TrialResultSheetCardProps) {
  const isFemale = sheet.sex === 'female';
  const sectionLabel = isFemale ? 'GIRLS / WOMEN' : 'BOYS / MEN';
  const accentRule = isFemale ? 'border-rose-300' : 'border-indigo-300';
  const accentBar = isFemale
    ? 'bg-gradient-to-r from-rose-500 via-pink-500 to-rose-600'
    : 'bg-gradient-to-r from-indigo-600 via-sky-500 to-indigo-700';
  const accentText = isFemale ? 'text-rose-700' : 'text-indigo-700';
  const accentBadge = isFemale
    ? 'bg-rose-50 border-rose-200 text-rose-800'
    : 'bg-indigo-50 border-indigo-200 text-indigo-800';

  const maxAttempts = Math.max(
    0,
    ...sheet.rows.map((r) => r.attemptsFormatted?.length ?? 0)
  );
  const showAttempts = maxAttempts > 0;
  const showDob = sheet.rows.some((r) => Boolean(r.athlete.dateOfBirth?.trim()));
  const showClub = sheet.rows.some((r) => Boolean(resolveDisplayClub(r.athlete.clubOrSquad)));
  const showWind =
    sheet.isWindApplicable && sheet.rows.some((r) => r.windMps !== undefined);
  const showTiming =
    sheet.unit === 'seconds' &&
    sheet.rows.some((r) => r.bestMark !== undefined || r.status !== 'OK');

  // Show organizer name only if explicitly customized (never print boilerplate fallback)
  const displayOrg = resolveDisplayClub(clubName);

  return (
    <article
      className={`trial-result-page w-full max-w-[210mm] mx-auto bg-white text-slate-950 border border-slate-300 overflow-hidden ${forPrint
        ? 'shadow-none sm:shadow-md print:shadow-none print:border-none'
        : 'rounded-2xl shadow-md'
        }`}
    >
      {/* Top Federation Color Rule */}
      <div className={`h-1.5 w-full ${accentBar}`} />

      <div className={`${forPrint ? 'p-4 sm:p-8 print:p-4' : 'p-4 sm:p-7'}`}>
        {/* Screen-only Sheet Controls */}
        {!forPrint && (onPrintSingleSheet || onExportCsv) && (
          <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3.5 mb-4 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
              <span
                className={`px-2 py-0.5 rounded-md border ${accentBadge} text-[11px] uppercase tracking-wider font-extrabold`}
              >
                {sectionLabel} SECTION
              </span>
              {pageNumber !== undefined && totalPages !== undefined && (
                <span className="text-slate-500 font-semibold">
                  Sheet {pageNumber} of {totalPages}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
              {onExportCsv && (
                <button
                  type="button"
                  onClick={() => onExportCsv(sheet)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  Export CSV
                </button>
              )}
              {onPrintSingleSheet && (
                <button
                  type="button"
                  onClick={() => onPrintSingleSheet(sheet)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  Print Sheet
                </button>
              )}
            </div>
          </div>
        )}

        {/* Crisp Editorial A4 Letterhead */}
        <header className="flex flex-col sm:flex-row print:flex-row sm:items-start print:items-start justify-between gap-3 pb-4">
          <div className="min-w-0">
            <div
              className={`text-[10px] font-black uppercase tracking-[0.2em] ${accentText} flex flex-wrap items-center gap-2`}
            >
              <span>OFFICIAL SELECTION TRIALS RESULT SHEET</span>
              {displayOrg && (
                <>
                  <span>•</span>
                  <span>{displayOrg}</span>
                </>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl print:text-2xl font-black tracking-tight text-slate-950 mt-1 leading-tight">
              {meet.name || 'Athletics Selection Trials'}
            </h2>
            <p className="text-xs text-slate-600 font-semibold mt-1">
              {meet.venue ? `${meet.venue}  •  ` : ''}
              Date: {meet.date}
            </p>
          </div>

          <div className="sm:text-right print:text-right shrink-0 flex sm:flex-col print:flex-col items-center sm:items-end print:items-end justify-between gap-1.5">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 border-2 ${accentRule} text-slate-950 font-black text-[11px] uppercase tracking-wider`}
            >
              {sectionLabel}
            </div>
            <div className="text-[11px] font-bold text-slate-600">
              {pageNumber !== undefined && totalPages !== undefined
                ? `Page ${pageNumber} of ${totalPages}`
                : 'Official Ranked Result'}
            </div>
          </div>
        </header>

        {/* Clean Event & Age Group Header Band */}
        <div
          className={`border-y-2 ${accentRule} bg-slate-50/80 px-3.5 py-3 mb-4 flex flex-col sm:flex-row print:flex-row sm:items-center print:items-center justify-between gap-2.5`}
        >
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-500">
              Trial Event
            </div>
            <div className="text-lg sm:text-xl print:text-xl font-black text-slate-950 leading-snug">
              {sheet.eventName}
            </div>
            {sheet.implementOrHurdleLabel && (
              <div className="text-xs font-semibold text-slate-700 mt-0.5">
                {sheet.implementOrHurdleLabel}
              </div>
            )}
          </div>

          <div className="sm:text-right print:text-right">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-500">
              Age Group
            </div>
            <div className="text-base sm:text-lg print:text-lg font-black text-slate-950 flex sm:justify-end print:justify-end items-center gap-2">
              <span>{sheet.categoryLabel}</span>
              <span
                className={`text-[10px] px-2 py-0.5 border font-extrabold rounded ${accentBadge}`}
              >
                {sheet.categoryCode}
              </span>
            </div>
            <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
              Entries: {sheet.totalRegistered} &nbsp;·&nbsp; Ranked: {sheet.scoredCount}
            </div>
          </div>
        </div>

        {/* Mobile Interactive Ranked List (hidden on sm+ and hidden during Print) */}
        {!forPrint && (
          <div className="sm:hidden no-print space-y-2 mb-4">
            {sheet.rows.map((row) => {
              const isTop1 = row.rank === 1;
              const isTop2 = row.rank === 2;
              const isTop3 = row.rank === 3;
              const rankBadgeClass = isTop1
                ? 'bg-amber-400 text-slate-950 border-amber-500'
                : isTop2
                  ? 'bg-slate-300 text-slate-900 border-slate-400'
                  : isTop3
                    ? 'bg-orange-300 text-slate-950 border-orange-400'
                    : row.rank !== null
                      ? 'bg-slate-100 text-slate-800 border-slate-300'
                      : 'bg-rose-50 text-rose-700 border-rose-200';
              const cleanClub = resolveDisplayClub(row.athlete.clubOrSquad);

              return (
                <div
                  key={`mobile-${row.athlete.id}`}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${isTop1
                    ? 'bg-amber-50/70 border-amber-300'
                    : 'bg-white border-slate-200'
                    }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`inline-flex items-center justify-center gap-1 min-w-[2.4rem] px-2 py-1 rounded-lg border font-black text-xs shrink-0 mt-0.5 ${rankBadgeClass}`}
                    >
                      {isTop1 && <Medal className="w-3 h-3" />}
                      {row.rankDisplay}
                    </span>
                    <div className="min-w-0">
                      <div className="font-black text-sm text-slate-900 truncate">
                        {row.athlete.fullName}
                      </div>
                      {(row.athlete.dateOfBirth?.trim() || cleanClub) && (
                        <div className="text-[11px] font-semibold text-slate-500 truncate">
                          {row.athlete.dateOfBirth?.trim() ? `DOB: ${formatDobDisplay(row.athlete.dateOfBirth)}` : ''}
                          {row.athlete.dateOfBirth?.trim() && cleanClub ? ' • ' : ''}
                          {cleanClub}
                        </div>
                      )}
                      {showAttempts && row.attemptsFormatted && row.attemptsFormatted.length > 0 && (
                        <div className="text-[10px] font-mono text-slate-500 mt-1">
                          Att: {row.attemptsFormatted.join(' | ')}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono font-black text-base tabular-nums ${row.status === 'DQ' ? 'text-rose-700' : 'text-slate-950'
                        }`}
                    >
                      {row.bestMarkFormatted}
                    </div>
                    <div className="flex items-center justify-end gap-1.5 mt-0.5 text-[10px] font-bold text-slate-500">
                      {showTiming && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 uppercase">
                          {row.timingMethod || 'FAT'}
                        </span>
                      )}
                      {showWind && row.windMps !== undefined && (
                        <span className="font-mono">
                          {row.windMps > 0 ? '+' : ''}
                          {row.windMps.toFixed(1)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Official Ranked A4 Table (Clean Championship Lines, Printed Always) */}
        <div
          className={`overflow-x-auto border-y-2 ${accentRule} ${forPrint ? 'block' : 'hidden sm:block print:block'
            }`}
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className={`${isFemale ? 'bg-rose-50/90 text-rose-950' : 'bg-indigo-50/90 text-indigo-950'} border-b border-slate-300`}>
                <th className="py-2.5 px-2.5 font-black uppercase tracking-wider w-14 text-center">
                  Rank
                </th>
                <th className="py-2.5 px-3 font-black uppercase tracking-wider">
                  Athlete Name
                </th>
                {showDob && (
                  <th className="py-2.5 px-2.5 font-black uppercase tracking-wider w-24">
                    DOB
                  </th>
                )}
                {showClub && (
                  <th className="py-2.5 px-3 font-black uppercase tracking-wider">
                    Club / Squad
                  </th>
                )}
                {Array.from({ length: maxAttempts }, (_, idx) => (
                  <th
                    key={`h-att-${idx}`}
                    className="py-2.5 px-2 font-bold uppercase tracking-wider text-center"
                  >
                    A{idx + 1}
                  </th>
                ))}
                <th className="py-2.5 px-3 font-black uppercase tracking-wider text-right">
                  {sheet.unit === 'seconds'
                    ? 'Time'
                    : sheet.unit === 'meters'
                      ? 'Best Mark'
                      : 'Points'}
                </th>
                {showWind && (
                  <th className="py-2.5 px-2 font-bold uppercase tracking-wider text-center w-16">
                    Wind
                  </th>
                )}
                {showTiming && (
                  <th className="py-2.5 px-2 font-bold uppercase tracking-wider text-center w-16">
                    Timing
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sheet.rows.map((row) => {
                const isTop1 = row.rank === 1;
                const isTop2 = row.rank === 2;
                const isTop3 = row.rank === 3;
                const cleanClub = resolveDisplayClub(row.athlete.clubOrSquad);
                const rowBg = isTop1
                  ? 'bg-amber-50/75'
                  : 'odd:bg-white even:bg-slate-50/60';

                const rankBadgeClass = isTop1
                  ? 'bg-amber-400 text-slate-950 border-amber-500'
                  : isTop2
                    ? 'bg-slate-300 text-slate-900 border-slate-400'
                    : isTop3
                      ? 'bg-orange-300 text-slate-950 border-orange-400'
                      : row.rank !== null
                        ? 'text-slate-900 border-transparent'
                        : 'bg-rose-50 text-rose-700 border-rose-200';

                return (
                  <tr key={row.athlete.id} className={rowBg}>
                    <td className="py-2.5 px-2.5 text-center">
                      <span
                        className={`inline-flex items-center justify-center gap-1 min-w-[1.8rem] px-1.5 py-0.5 rounded border font-black text-xs tabular-nums ${rankBadgeClass}`}
                      >
                        {isTop1 && <Medal className="w-3 h-3" />}
                        {row.rankDisplay}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-extrabold text-slate-950 text-[13px]">
                      {row.athlete.fullName}
                    </td>
                    {showDob && (
                      <td className="py-2.5 px-2.5 font-mono font-bold text-slate-700 tabular-nums whitespace-nowrap">
                        {formatDobDisplay(row.athlete.dateOfBirth) || '—'}
                      </td>
                    )}
                    {showClub && (
                      <td className="py-2.5 px-3 text-slate-700 font-medium">
                        {cleanClub || '—'}
                      </td>
                    )}
                    {Array.from({ length: maxAttempts }, (_, idx) => (
                      <td
                        key={`c-att-${idx}`}
                        className="py-2.5 px-2 text-center font-mono text-slate-700 tabular-nums"
                      >
                        {row.attemptsFormatted?.[idx] ?? '—'}
                      </td>
                    ))}
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-black text-sm tabular-nums ${row.status === 'DQ' ? 'text-rose-700' : 'text-slate-950'
                        }`}
                    >
                      {row.bestMarkFormatted}
                    </td>
                    {showWind && (
                      <td className="py-2.5 px-2 text-center font-mono text-[11px] text-slate-700 tabular-nums">
                        {row.windMps !== undefined
                          ? `${row.windMps > 0 ? '+' : ''}${row.windMps.toFixed(1)}`
                          : '—'}
                      </td>
                    )}
                    {showTiming && (
                      <td className="py-2.5 px-2 text-center">
                        <span className="text-[10px] font-bold uppercase text-slate-700">
                          {row.timingMethod || 'FAT'}
                        </span>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Official Chief Judge / Selection Signature Strip */}
        <footer className="mt-6 pt-4 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-5 text-[11px] text-slate-700">
          <div>
            <div className="font-bold text-slate-900 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-700" />
              Chief Judge (Track / Field)
            </div>
            <div className="mt-7 border-b border-slate-400 w-4/5" />
            <div className="mt-1 text-[10px] text-slate-500">Signature &amp; Time Verified</div>
          </div>
          <div>
            <div className="font-bold text-slate-900">Selection Committee / Referee</div>
            <div className="mt-7 border-b border-slate-400 w-4/5" />
            <div className="mt-1 text-[10px] text-slate-500">Endorsed Official Result</div>
          </div>
          <div className="sm:text-right print:text-right flex flex-col justify-end">
            <div className="font-black text-slate-900">
              {sheet.categoryLabel} — {sheet.eventName}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              1 Page = 1 Event + 1 Age Group • {meet.date}
            </div>
          </div>
        </footer>
      </div>

      {/* Bottom Accent Rule */}
      <div className={`h-1 w-full ${accentBar}`} />
    </article>
  );
}
