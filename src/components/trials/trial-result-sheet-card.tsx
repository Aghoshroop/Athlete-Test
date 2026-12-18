'use client';

import React from 'react';
import { RankedTrialSheet, TrialMeet } from '@/types/trials';
import { Award, Download, Medal, Printer, ShieldCheck } from 'lucide-react';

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
  clubName = 'Athletics Performance & Selection Board',
  pageNumber,
  totalPages,
  forPrint = false,
  onPrintSingleSheet,
  onExportCsv,
}: TrialResultSheetCardProps) {
  const isFemale = sheet.sex === 'female';
  const accentBg = isFemale ? 'bg-rose-700' : 'bg-slate-900';
  const accentSoft = isFemale
    ? 'bg-rose-50 border-rose-200 text-rose-800'
    : 'bg-indigo-50 border-indigo-200 text-indigo-900';
  const sectionLabel = isFemale ? 'GIRLS / WOMEN SECTION' : 'BOYS / MEN SECTION';
  const showAttempts =
    sheet.unit === 'meters' &&
    sheet.rows.some((r) => r.attemptsFormatted && r.attemptsFormatted.length > 0);
  const showBib = sheet.rows.some((r) => Boolean(r.athlete.bibNumber?.trim()));
  const hasWaScoring = sheet.rows.some((r) => (r.waPoints ?? 0) > 0);

  return (
    <section
      className={`trial-result-page bg-white text-slate-900 border border-slate-300 shadow-sm ${
        forPrint ? 'p-4 sm:p-7 rounded-none' : 'rounded-2xl p-3.5 sm:p-7 shadow-md'
      }`}
    >
      {/* Screen-only Sheet Utility Bar */}
      {!forPrint && (onPrintSingleSheet || onExportCsv) && (
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 mb-4 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
            <span
              className={`px-2 py-0.5 rounded-md border ${accentSoft} text-[11px] uppercase tracking-wider`}
            >
              {sectionLabel}
            </span>
            {pageNumber !== undefined && totalPages !== undefined && (
              <span className="text-slate-400 font-semibold">
                Sheet {pageNumber} of {totalPages} • 1 Event / 1 Age Group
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

      {/* Official Result Header Banner */}
      <div className={`${accentBg} text-white rounded-xl p-4 sm:p-5 mb-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300">
              <span>{clubName}</span>
              <span>•</span>
              <span>{sectionLabel}</span>
              {pageNumber !== undefined && totalPages !== undefined && (
                <>
                  <span>•</span>
                  <span>
                    Page {pageNumber}/{totalPages}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight mt-1 text-white">
              {meet.name || 'Official Athletics Selection Trials'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 font-medium">
              {meet.venue ? `${meet.venue} • ` : ''}
              Trial Date: {meet.date}
            </p>
          </div>

          <div className="text-right">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-xs tracking-wide">
              <Award className="w-3.5 h-3.5" />
              OFFICIAL RANKED RESULT
            </div>
            <p className="text-[11px] font-bold text-slate-200 mt-1.5 uppercase tracking-wider">
              1 Page = 1 Event + 1 Age Group
            </p>
          </div>
        </div>
      </div>

      {/* Discipline + Age Group Spec Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-4">
        <div className="sm:col-span-5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            Age Group & Division
          </div>
          <div className="text-base font-black text-slate-900 mt-0.5 flex items-center gap-2">
            <span>{sheet.categoryLabel}</span>
            <span className="text-[11px] px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-bold">
              {sheet.categoryCode}
            </span>
          </div>
        </div>

        <div className="sm:col-span-5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            Trial Event
          </div>
          <div className="text-base font-black text-slate-900 mt-0.5">{sheet.eventName}</div>
          {sheet.implementOrHurdleLabel && (
            <div className="text-[11px] font-semibold text-amber-800 mt-0.5">
              Spec: {sheet.implementOrHurdleLabel}
            </div>
          )}
        </div>

        <div className="sm:col-span-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 flex flex-col justify-center">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            Entries / Ranked
          </div>
          <div className="text-base font-black text-slate-900 mt-0.5">
            {sheet.scoredCount} / {sheet.totalRegistered}
          </div>
          {sheet.qualifyingStandard && (
            <div className="text-[10px] font-semibold text-slate-500 truncate" title={sheet.qualifyingStandard}>
              Std: {sheet.qualifyingStandard}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Zero-Horizontal-Scroll Ranked List (< sm screens when viewing interactively) */}
      {!forPrint && (
        <div className="sm:hidden no-print space-y-2">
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

            return (
              <div
                key={`mobile-${row.athlete.id}`}
                className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                  isTop1
                    ? 'bg-amber-50/90 border-amber-300'
                    : isTop2
                    ? 'bg-slate-50 border-slate-300'
                    : isTop3
                    ? 'bg-orange-50/70 border-orange-200'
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
                    {(row.athlete.bibNumber?.trim() || row.athlete.clubOrSquad) && (
                      <div className="text-[11px] font-semibold text-slate-500 truncate">
                        {row.athlete.bibNumber?.trim() ? `Bib #${row.athlete.bibNumber}` : ''}
                        {row.athlete.bibNumber?.trim() && row.athlete.clubOrSquad ? ' • ' : ''}
                        {row.athlete.clubOrSquad || ''}
                      </div>
                    )}
                    {showAttempts && row.attemptsFormatted && row.attemptsFormatted.length > 0 && (
                      <div className="text-[10px] font-mono text-slate-500 mt-1">
                        Att: {row.attemptsFormatted.slice(0, 3).join(' | ')}
                      </div>
                    )}
                    {row.rank !== null && row.categoryTier && (
                      <div className="text-[10px] font-bold text-slate-600 mt-0.5">
                        {row.categoryTier}
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono font-black text-base text-slate-950">
                    {row.bestMarkFormatted}
                  </div>
                  <div className="flex items-center justify-end gap-1.5 mt-0.5 text-[10px] font-bold text-slate-500">
                    {sheet.unit === 'seconds' && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 uppercase">
                        {row.timingMethod || 'FAT'}
                      </span>
                    )}
                    {sheet.isWindApplicable && row.windMps !== undefined && (
                      <span className="font-mono">
                        {row.windMps > 0 ? '+' : ''}
                        {row.windMps.toFixed(1)}
                      </span>
                    )}
                    {row.rank !== null && row.waPoints !== undefined && row.waPoints > 0 && (
                      <span className="text-emerald-700 font-black">{row.waPoints} pts</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Auto-Ranked Top-to-Last Results Table (Always rendered for sm+ & Print PDF) */}
      <div
        className={`overflow-x-auto rounded-xl border border-slate-300 ${
          forPrint ? 'block' : 'hidden sm:block print:block'
        }`}
      >
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-700 border-b border-slate-300">
              <th className="py-2.5 px-3 font-black uppercase tracking-wider w-16 text-center">
                Rank
              </th>
              {showBib && (
                <th className="py-2.5 px-3 font-black uppercase tracking-wider w-20">Bib #</th>
              )}
              <th className="py-2.5 px-3 font-black uppercase tracking-wider">Athlete Name</th>
              <th className="py-2.5 px-3 font-black uppercase tracking-wider">Club / Squad</th>
              {showAttempts && (
                <>
                  <th className="py-2.5 px-2 font-bold uppercase tracking-wider text-center">A1</th>
                  <th className="py-2.5 px-2 font-bold uppercase tracking-wider text-center">A2</th>
                  <th className="py-2.5 px-2 font-bold uppercase tracking-wider text-center">A3</th>
                </>
              )}
              <th className="py-2.5 px-3 font-black uppercase tracking-wider text-right">
                {sheet.unit === 'seconds'
                  ? 'Time'
                  : sheet.unit === 'meters'
                  ? 'Best Mark'
                  : 'Points'}
              </th>
              {sheet.isWindApplicable && (
                <th className="py-2.5 px-2 font-bold uppercase tracking-wider text-center">
                  Wind
                </th>
              )}
              {sheet.unit === 'seconds' && (
                <th className="py-2.5 px-2 font-bold uppercase tracking-wider text-center">
                  Timing
                </th>
              )}
              {hasWaScoring && (
                <>
                  <th className="py-2.5 px-3 font-black uppercase tracking-wider text-right">
                    WA / Pts
                  </th>
                  <th className="py-2.5 px-3 font-black uppercase tracking-wider">
                    Standard Tier
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {sheet.rows.map((row) => {
              const isTop1 = row.rank === 1;
              const isTop2 = row.rank === 2;
              const isTop3 = row.rank === 3;
              const rowBg = isTop1
                ? 'bg-amber-50/90'
                : isTop2
                ? 'bg-slate-50/90'
                : isTop3
                ? 'bg-orange-50/60'
                : 'bg-white';

              const rankBadgeClass = isTop1
                ? 'bg-amber-400 text-slate-950 border-amber-500'
                : isTop2
                ? 'bg-slate-300 text-slate-900 border-slate-400'
                : isTop3
                ? 'bg-orange-300 text-slate-950 border-orange-400'
                : row.rank !== null
                ? 'bg-slate-100 text-slate-800 border-slate-300'
                : 'bg-rose-50 text-rose-700 border-rose-200';

              return (
                <tr key={row.athlete.id} className={`${rowBg} hover:bg-slate-50/80`}>
                  <td className="py-2.5 px-3 text-center">
                    <span
                      className={`inline-flex items-center justify-center gap-1 min-w-[2rem] px-2 py-0.5 rounded-md border font-black text-xs ${rankBadgeClass}`}
                    >
                      {isTop1 && <Medal className="w-3 h-3" />}
                      {row.rankDisplay}
                    </span>
                  </td>
                  {showBib && (
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-700">
                      {row.athlete.bibNumber || '—'}
                    </td>
                  )}
                  <td className="py-2.5 px-3 font-extrabold text-slate-900">
                    {row.athlete.fullName}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 font-medium">
                    {row.athlete.clubOrSquad || '—'}
                  </td>
                  {showAttempts && (
                    <>
                      <td className="py-2.5 px-2 text-center font-mono text-slate-600">
                        {row.attemptsFormatted?.[0] ?? '—'}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-slate-600">
                        {row.attemptsFormatted?.[1] ?? '—'}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-slate-600">
                        {row.attemptsFormatted?.[2] ?? '—'}
                      </td>
                    </>
                  )}
                  <td className="py-2.5 px-3 text-right font-mono font-black text-slate-950 text-sm">
                    {row.bestMarkFormatted}
                  </td>
                  {sheet.isWindApplicable && (
                    <td className="py-2.5 px-2 text-center font-mono text-[11px] text-slate-600">
                      {row.windMps !== undefined
                        ? `${row.windMps > 0 ? '+' : ''}${row.windMps.toFixed(1)}`
                        : '—'}
                    </td>
                  )}
                  {sheet.unit === 'seconds' && (
                    <td className="py-2.5 px-2 text-center">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold uppercase text-slate-700">
                        {row.timingMethod || 'FAT'}
                      </span>
                    </td>
                  )}
                  {hasWaScoring && (
                    <>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                        {row.rank !== null && row.waPoints !== undefined && row.waPoints > 0
                          ? row.waPoints
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] font-semibold text-slate-700">
                        {row.rank !== null
                          ? row.categoryTier || '—'
                          : row.status === 'OK'
                          ? 'Pending Mark'
                          : row.status}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Sign-Off Strip */}
      <div className="mt-5 pt-4 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-3 gap-4 text-[11px] text-slate-600">
        <div>
          <div className="font-bold text-slate-800 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Track / Field Chief Judge
          </div>
          <div className="mt-5 border-b border-dashed border-slate-400 w-4/5" />
          <div className="mt-1 text-[10px] text-slate-400">Signature & Timestamp</div>
        </div>
        <div>
          <div className="font-bold text-slate-800">Selection Committee / Referee</div>
          <div className="mt-5 border-b border-dashed border-slate-400 w-4/5" />
          <div className="mt-1 text-[10px] text-slate-400">Verified Top-to-Last Rank</div>
        </div>
        <div className="text-right flex flex-col justify-end">
          <div className="font-extrabold text-slate-800">
            {sheet.categoryLabel} — {sheet.eventName}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            Generated automatically • {meet.date}
          </div>
        </div>
      </div>
    </section>
  );
}
