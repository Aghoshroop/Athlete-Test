'use client';

import React from 'react';
import { AthleteMultiEventSummarySheet, TrialMeet } from '@/types/trials';
import { formatDobDisplay, resolveDisplayClub } from '@/lib/scoring/trial-ranking';
import { Download, Medal, Printer, ShieldCheck } from 'lucide-react';

interface TrialAthleteSummaryCardProps {
  sheet: AthleteMultiEventSummarySheet;
  meet: TrialMeet;
  clubName?: string;
  pageNumber?: number;
  totalPages?: number;
  forPrint?: boolean;
  onExportCsv?: (sheet: AthleteMultiEventSummarySheet) => void;
  onPrintSummary?: () => void;
}

export function TrialAthleteSummaryCard({
  sheet,
  meet,
  clubName,
  pageNumber,
  totalPages,
  forPrint = false,
  onExportCsv,
  onPrintSummary,
}: TrialAthleteSummaryCardProps) {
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

  const showDob = sheet.rows.some((r) => Boolean(r.athlete.dateOfBirth?.trim()));
  const showClub = sheet.rows.some((r) => Boolean(resolveDisplayClub(r.athlete.clubOrSquad)));
  const displayOrg = resolveDisplayClub(clubName);

  return (
    <article
      className={`trial-result-page w-full max-w-[297mm] mx-auto bg-white text-slate-950 border border-slate-300 overflow-hidden ${
        forPrint
          ? 'shadow-none sm:shadow-md print:shadow-none print:border-none'
          : 'rounded-2xl shadow-md'
      }`}
    >
      <div className={`h-1.5 w-full ${accentBar}`} />

      <div className={`${forPrint ? 'p-4 sm:p-7 print:p-4' : 'p-4 sm:p-6'}`}>
        {/* Screen-only Controls */}
        {!forPrint && (onExportCsv || onPrintSummary) && (
          <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3.5 mb-4 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
              <span
                className={`px-2 py-0.5 rounded-md border ${accentBadge} text-[11px] uppercase tracking-wider font-extrabold`}
              >
                {sectionLabel} MULTI-EVENT SUMMARY
              </span>
              {pageNumber !== undefined && totalPages !== undefined && (
                <span className="text-slate-500 font-semibold">
                  Page {pageNumber} of {totalPages}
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
              {onPrintSummary && (
                <button
                  type="button"
                  onClick={onPrintSummary}
                  className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  Print Report
                </button>
              )}
            </div>
          </div>
        )}

        {/* Official Championship Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b-2 border-indigo-200">
          <div>
            {displayOrg && (
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">
                {displayOrg}
              </div>
            )}
            <h2 className="text-lg sm:text-xl font-black tracking-tight text-slate-950 uppercase">
              {meet.name || 'Official Event Selection Trials'}
            </h2>
            <div className="text-xs font-semibold text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
              {meet.venue && <span>Venue: {meet.venue}</span>}
              {meet.date && <span>Date: {meet.date}</span>}
            </div>
          </div>

          <div className="sm:text-right">
            <div className={`text-[11px] font-black uppercase tracking-widest ${accentText}`}>
              {sectionLabel} • MULTI-EVENT OFFICIAL POINTS
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight">
              {sheet.categoryLabel}
            </div>
            <div className="text-xs font-bold text-slate-600 mt-0.5">
              {sheet.rows.length} Athlete(s) • {sheet.events.length} Event(s)
            </div>
          </div>
        </header>

        {/* Side-by-Side Events Performance & Official Points Table */}
        <div className={`mt-4 overflow-x-auto border-y-2 ${accentRule}`}>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className={`${isFemale ? 'bg-rose-50/90 text-rose-950' : 'bg-indigo-50/90 text-indigo-950'} border-b border-slate-300`}>
                <th className="py-2.5 px-2 font-black uppercase tracking-wider w-12 text-center">
                  Rank
                </th>
                <th className="py-2.5 px-3 font-black uppercase tracking-wider min-w-[140px]">
                  Athlete Name
                </th>
                {showDob && (
                  <th className="py-2.5 px-2 font-black uppercase tracking-wider whitespace-nowrap">
                    DOB
                  </th>
                )}
                {showClub && (
                  <th className="py-2.5 px-2.5 font-black uppercase tracking-wider">
                    Club / Squad
                  </th>
                )}
                {sheet.events.map((evt) => (
                  <th
                    key={evt.eventId}
                    className="py-2.5 px-2.5 font-black uppercase tracking-wider text-center min-w-[96px] border-l border-slate-300"
                  >
                    <div>{evt.eventName}</div>
                    <div className="text-[9px] font-bold text-slate-500 normal-case">
                      Mark / Pts
                    </div>
                  </th>
                ))}
                <th className="py-2.5 px-3 font-black uppercase tracking-wider text-right border-l-2 border-slate-400 whitespace-nowrap">
                  Total Points
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sheet.rows.map((row) => {
                const isTop1 = row.rank === 1 && row.totalOfficialPoints > 0;
                const isTop2 = row.rank === 2 && row.totalOfficialPoints > 0;
                const isTop3 = row.rank === 3 && row.totalOfficialPoints > 0;
                const cleanClub = resolveDisplayClub(row.athlete.clubOrSquad);
                const rowBg = isTop1 ? 'bg-amber-50/75' : 'odd:bg-white even:bg-slate-50/60';

                const rankBadgeClass = isTop1
                  ? 'bg-amber-400 text-slate-950 border-amber-500'
                  : isTop2
                    ? 'bg-slate-300 text-slate-900 border-slate-400'
                    : isTop3
                      ? 'bg-orange-300 text-slate-950 border-orange-400'
                      : 'text-slate-900 border-transparent';

                return (
                  <tr key={row.athlete.id} className={rowBg}>
                    <td className="py-2.5 px-2 text-center">
                      <span
                        className={`inline-flex items-center justify-center gap-1 min-w-[1.8rem] px-1.5 py-0.5 rounded border font-black text-xs tabular-nums ${rankBadgeClass}`}
                      >
                        {isTop1 && <Medal className="w-3 h-3" />}
                        {row.rank}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-extrabold text-slate-950 text-[13px]">
                      <div>{row.athlete.fullName}</div>
                      {row.u16Pentathlon ? (
                        <div className="mt-0.5">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-100 border border-purple-300 text-purple-950 text-[9px] font-black">
                            ★ U16 Pentathlon ({row.u16Pentathlon.totalPoints} pts •{' '}
                            {row.u16Pentathlon.eventsCount}/5)
                          </span>
                        </div>
                      ) : row.recommendedTriathlon ? (
                        <div className="mt-0.5">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-100 border border-indigo-300 text-indigo-950 text-[9px] font-black">
                            ★ {row.recommendedTriathlon.variant} (
                            {row.recommendedTriathlon.triathlonTotalPoints} pts)
                          </span>
                        </div>
                      ) : row.strongestEvent ? (
                        <div className="mt-0.5">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-950 text-[9px] font-bold">
                            ★ {row.strongestEvent.eventName} ({row.strongestEvent.points} pts)
                          </span>
                        </div>
                      ) : null}
                    </td>
                    {showDob && (
                      <td className="py-2.5 px-2 font-mono font-bold text-slate-700 tabular-nums whitespace-nowrap">
                        {formatDobDisplay(row.athlete.dateOfBirth) || '—'}
                      </td>
                    )}
                    {showClub && (
                      <td className="py-2.5 px-2.5 text-slate-700 font-medium">
                        {cleanClub || '—'}
                      </td>
                    )}
                    {sheet.events.map((evt) => {
                      const cell = row.cellsByEventId[evt.eventId];
                      if (!cell) {
                        return (
                          <td
                            key={`${row.athlete.id}-${evt.eventId}`}
                            className="py-2.5 px-2 text-center text-slate-300 border-l border-slate-200"
                          >
                            —
                          </td>
                        );
                      }
                      return (
                        <td
                          key={`${row.athlete.id}-${evt.eventId}`}
                          className="py-2 px-2 text-center border-l border-slate-200 align-middle"
                        >
                          <div
                            className={`font-mono font-black text-xs tabular-nums ${
                              cell.status === 'DQ' ? 'text-rose-700' : 'text-slate-950'
                            }`}
                          >
                            {cell.bestMarkFormatted}
                          </div>
                          <div className="mt-0.5 flex items-center justify-center gap-1">
                            {cell.waPoints !== undefined && cell.waPoints > 0 ? (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-900 font-bold text-[10px] tabular-nums">
                                {cell.waPoints} pts
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-semibold">
                                {cell.status === 'OK' ? '—' : cell.status}
                              </span>
                            )}
                            {cell.rankDisplay !== '—' && (
                              <span className="text-[9px] font-bold text-slate-500">
                                #{cell.rankDisplay}
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-right border-l-2 border-slate-300">
                      <span className="inline-block font-mono font-black text-sm tabular-nums text-slate-950">
                        {row.totalOfficialPoints}
                      </span>
                      <span className="block text-[9px] font-bold text-slate-500 uppercase">
                        pts ({row.eventsScoredCount}/{row.eventsEnteredCount})
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Official Footer */}
        <footer className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Official WA / AFI Multi-Event Points Summary • Side-by-Side Performance Matrix
          </span>
          <span>Sorted by Total Official Points (Highest #1)</span>
        </footer>
      </div>
    </article>
  );
}
