'use client';

import React from 'react';
import { TrialMeet, U14TriathlonComparisonSheet } from '@/types/trials';
import { formatDobDisplay, resolveDisplayClub } from '@/lib/scoring/trial-ranking';
import { Download, Medal, Printer, ShieldCheck } from 'lucide-react';

interface TrialU14TriathlonCardProps {
  sheet: U14TriathlonComparisonSheet;
  meet: TrialMeet;
  clubName?: string;
  pageNumber?: number;
  totalPages?: number;
  forPrint?: boolean;
  onExportCsv?: (sheet: U14TriathlonComparisonSheet) => void;
  onPrint?: () => void;
}

export function TrialU14TriathlonCard({
  sheet,
  meet,
  clubName,
  pageNumber,
  totalPages,
  forPrint = false,
  onExportCsv,
  onPrint,
}: TrialU14TriathlonCardProps) {
  const isFemale = sheet.sex === 'female';
  const sectionLabel = isFemale ? 'GIRLS U14' : 'BOYS U14';
  const accentBar = isFemale
    ? 'bg-gradient-to-r from-rose-500 via-pink-500 to-rose-600'
    : 'bg-gradient-to-r from-indigo-600 via-sky-500 to-indigo-700';
  const accentRule = isFemale ? 'border-rose-300' : 'border-indigo-300';
  const headerBg = isFemale ? 'bg-rose-50/90 text-rose-950' : 'bg-indigo-50/90 text-indigo-950';
  const accentText = isFemale ? 'text-rose-700' : 'text-indigo-700';
  const accentBadge = isFemale
    ? 'bg-rose-50 border-rose-200 text-rose-800'
    : 'bg-indigo-50 border-indigo-200 text-indigo-800';

  const showDob = sheet.rows.some((r) => Boolean(r.athlete.dateOfBirth?.trim()));
  const displayOrg = resolveDisplayClub(clubName);

  return (
    <article
      className={`trial-result-page w-full max-w-[210mm] mx-auto bg-white text-slate-900 border border-slate-200 overflow-hidden print:overflow-visible ${
        forPrint
          ? 'shadow-none sm:shadow-md print:shadow-none print:border-none'
          : 'rounded-2xl shadow-md'
      }`}
    >
      <div className={`h-1.5 w-full ${accentBar}`} />

      <div className={`${forPrint ? 'p-4 sm:p-7 print:p-4' : 'p-4 sm:p-6'} bg-white`}>
        {/* Screen-only Controls */}
        {!forPrint && (onExportCsv || onPrint) && (
          <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3.5 mb-4 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
              <span
                className={`px-2 py-0.5 rounded-md border ${accentBadge} text-[11px] uppercase tracking-wider font-extrabold`}
              >
                {sectionLabel} • TRIATHLON A / B / C MATRIX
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
              {onPrint && (
                <button
                  type="button"
                  onClick={onPrint}
                  className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  Print Report
                </button>
              )}
            </div>
          </div>
        )}

        {/* Decorated Official Championship Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3.5 border-b-2 border-indigo-200">
          <div>
            {displayOrg && (
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">
                {displayOrg}
              </div>
            )}
            <h2 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 uppercase">
              {meet.name || 'Official Event Selection Trials'}
            </h2>
            <div className="text-xs font-semibold text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
              {meet.venue && <span>Venue: {meet.venue}</span>}
              {meet.date && <span>Date: {meet.date}</span>}
            </div>
          </div>

          <div className="sm:text-right">
            <div className={`text-[11px] font-black uppercase tracking-widest ${accentText}`}>
              U14 TRIATHLON A · B · C COMPARISON (50M → 60M)
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {sheet.categoryLabel}
            </div>
            <div className="text-xs font-semibold text-slate-600 mt-0.5">
              {sheet.rows.length} Athlete(s) • Ranked by Highest Triathlon Total
            </div>
          </div>
        </header>

        {/* U14 Triathlon A, B, C Row-Wise Table */}
        <div className={`mt-4 overflow-x-auto print:overflow-visible border-y-2 ${accentRule} bg-white`}>
          <table className="w-full text-left border-collapse text-xs bg-white">
            <thead>
              <tr className={`${headerBg} border-b border-slate-300`}>
                <th className="py-2.5 px-2 font-black uppercase tracking-wider w-11 text-center">
                  Rank
                </th>
                <th className="py-2.5 px-2.5 font-black uppercase tracking-wider min-w-[130px]">
                  Athlete Name
                </th>
                {showDob && (
                  <th className="py-2.5 px-2 font-black uppercase tracking-wider whitespace-nowrap">
                    DOB
                  </th>
                )}
                <th className="py-2.5 px-2 font-black uppercase tracking-wider text-center border-l border-slate-200">
                  <div>60m Dash</div>
                  <div className="text-[9px] font-semibold text-slate-500 normal-case">
                    (50m→60m)
                  </div>
                </th>
                <th className="py-2.5 px-2 font-black uppercase tracking-wider text-center border-l border-slate-200">
                  <div>Long Jump</div>
                  <div className="text-[9px] font-semibold text-slate-500 normal-case">
                    Mark / Pts
                  </div>
                </th>
                <th className="py-2.5 px-2.5 font-black uppercase tracking-wider text-center border-l border-indigo-200 bg-indigo-50/60">
                  <div>Triathlon A</div>
                  <div className="text-[9px] font-semibold text-indigo-700 normal-case">
                    + High Jump
                  </div>
                </th>
                <th className="py-2.5 px-2.5 font-black uppercase tracking-wider text-center border-l border-emerald-200 bg-emerald-50/60">
                  <div>Triathlon B</div>
                  <div className="text-[9px] font-semibold text-emerald-700 normal-case">
                    + Back Throw
                  </div>
                </th>
                <th className="py-2.5 px-2.5 font-black uppercase tracking-wider text-center border-l border-amber-200 bg-amber-50/60">
                  <div>Triathlon C</div>
                  <div className="text-[9px] font-semibold text-amber-700 normal-case">
                    + 600m
                  </div>
                </th>
                <th className="py-2.5 px-2.5 font-black uppercase tracking-wider text-center border-l border-slate-200">
                  Best Fit
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {sheet.rows.map((row) => {
                const isTop1 = row.rank === 1 && row.bestTotalPoints > 0;
                const isTop2 = row.rank === 2 && row.bestTotalPoints > 0;
                const isTop3 = row.rank === 3 && row.bestTotalPoints > 0;
                const rowBg = isTop1 ? 'bg-amber-50/50' : 'bg-white';

                const rankBadgeClass = isTop1
                  ? 'bg-amber-300 text-slate-900 border-amber-400'
                  : isTop2
                    ? 'bg-slate-200 text-slate-900 border-slate-300'
                    : isTop3
                      ? 'bg-orange-200 text-slate-900 border-orange-300'
                      : 'text-slate-800 border-transparent';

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
                    <td className="py-2.5 px-2.5 font-extrabold text-slate-900 text-[13px]">
                      {row.athlete.fullName}
                    </td>
                    {showDob && (
                      <td className="py-2.5 px-2 font-mono font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDobDisplay(row.athlete.dateOfBirth) || '—'}
                      </td>
                    )}
                    <td className="py-2 px-2 text-center border-l border-slate-200">
                      <div className="font-mono font-bold text-slate-900">
                        {row.sprint60mTimeStr}
                      </div>
                      {row.sprintConvertedFrom50m && (
                        <div className="text-[9px] font-semibold text-sky-700">
                          {row.sprintConvertedFrom50m}
                        </div>
                      )}
                      {row.sprint60mPoints > 0 && (
                        <div className="text-[10px] font-bold text-slate-500">
                          {row.sprint60mPoints} pts
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2 text-center border-l border-slate-200">
                      <div className="font-mono font-bold text-slate-900">
                        {row.longJumpMarkStr}
                      </div>
                      {row.longJumpPoints > 0 && (
                        <div className="text-[10px] font-bold text-slate-500">
                          {row.longJumpPoints} pts
                        </div>
                      )}
                    </td>
                    <td
                      className={`py-2 px-2.5 text-center border-l border-indigo-100 ${
                        row.bestVariant === 'Triathlon A' ? 'bg-indigo-50/70' : ''
                      }`}
                    >
                      <div className="font-mono font-black text-sm text-indigo-950 tabular-nums">
                        {row.triathlonA.totalPoints}
                      </div>
                      <div className="text-[9px] font-semibold text-slate-500">
                        {row.triathlonA.hasThirdEvent
                          ? `HJ: ${row.triathlonA.thirdEventMarkStr} (${row.triathlonA.thirdEventPoints})`
                          : 'No HJ'}
                      </div>
                    </td>
                    <td
                      className={`py-2 px-2.5 text-center border-l border-emerald-100 ${
                        row.bestVariant === 'Triathlon B' ? 'bg-emerald-50/70' : ''
                      }`}
                    >
                      <div className="font-mono font-black text-sm text-emerald-950 tabular-nums">
                        {row.triathlonB.totalPoints}
                      </div>
                      <div className="text-[9px] font-semibold text-slate-500">
                        {row.triathlonB.hasThirdEvent
                          ? `BT: ${row.triathlonB.thirdEventMarkStr} (${row.triathlonB.thirdEventPoints})`
                          : 'No BT'}
                      </div>
                    </td>
                    <td
                      className={`py-2 px-2.5 text-center border-l border-amber-100 ${
                        row.bestVariant === 'Triathlon C' ? 'bg-amber-50/70' : ''
                      }`}
                    >
                      <div className="font-mono font-black text-sm text-amber-950 tabular-nums">
                        {row.triathlonC.totalPoints}
                      </div>
                      <div className="text-[9px] font-semibold text-slate-500">
                        {row.triathlonC.hasThirdEvent
                          ? `600m: ${row.triathlonC.thirdEventMarkStr} (${row.triathlonC.thirdEventPoints})`
                          : 'No 600m'}
                      </div>
                    </td>
                    <td className="py-2 px-2.5 text-center border-l border-slate-200">
                      {row.bestVariant !== '—' ? (
                        <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-900 font-black text-[10px]">
                          {row.bestVariant.replace('Triathlon ', 'Tri ')}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Top-to-Bottom Ranked Lists per Triathlon Variant (A, then B, then C) */}
        <div className="mt-6 space-y-5">
          {(
            [
              {
                key: 'triathlonA' as const,
                title: 'Triathlon A Rankings',
                subtitle: '60m Dash + Long Jump + High Jump (Scissor)',
                thirdLabel: 'High Jump',
                headerCls: 'bg-indigo-50 text-indigo-950 border-indigo-200',
                accentCls: 'text-indigo-800',
                borderCls: 'border-indigo-200',
              },
              {
                key: 'triathlonB' as const,
                title: 'Triathlon B Rankings',
                subtitle: '60m Dash + Long Jump + Back Throw (1kg)',
                thirdLabel: 'Back Throw',
                headerCls: 'bg-emerald-50 text-emerald-950 border-emerald-200',
                accentCls: 'text-emerald-800',
                borderCls: 'border-emerald-200',
              },
              {
                key: 'triathlonC' as const,
                title: 'Triathlon C Rankings',
                subtitle: '60m Dash + Long Jump + 600m Run',
                thirdLabel: '600m Run',
                headerCls: 'bg-amber-50 text-amber-950 border-amber-200',
                accentCls: 'text-amber-800',
                borderCls: 'border-amber-200',
              },
            ] as const
          ).map((variant) => {
            const rankedRows = [...sheet.rows]
              .sort((a, b) => {
                const diff = b[variant.key].totalPoints - a[variant.key].totalPoints;
                if (diff !== 0) return diff;
                return a.athlete.fullName.localeCompare(b.athlete.fullName);
              })
              .map((row, idx, arr) => {
                let rank = idx + 1;
                if (
                  idx > 0 &&
                  arr[idx][variant.key].totalPoints === arr[idx - 1][variant.key].totalPoints
                ) {
                  let j = idx - 1;
                  while (
                    j >= 0 &&
                    arr[j][variant.key].totalPoints === row[variant.key].totalPoints
                  ) {
                    j--;
                  }
                  rank = j + 2;
                }
                return { row, rank };
              });

            return (
              <section
                key={variant.key}
                className={`border ${variant.borderCls} rounded-xl overflow-hidden print:overflow-visible bg-white`}
                style={{ breakInside: 'avoid-page', pageBreakInside: 'avoid' }}
              >
                <div
                  className={`px-3 py-2 border-b ${variant.headerCls} flex flex-wrap items-center justify-between gap-2`}
                >
                  <div>
                    <h3 className={`text-xs sm:text-sm font-black uppercase tracking-wide ${variant.accentCls}`}>
                      {sheet.categoryLabel} — {variant.title}
                    </h3>
                    <p className="text-[10px] font-semibold text-slate-600">
                      {variant.subtitle}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold text-slate-600">
                    Top to Bottom • {rankedRows.length} Athlete(s)
                  </span>
                </div>

                <div className="overflow-x-auto print:overflow-visible bg-white">
                  <table className="w-full text-left border-collapse text-xs bg-white">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                        <th className="py-1.5 px-2 font-black uppercase text-center w-12">
                          Rank
                        </th>
                        <th className="py-1.5 px-2.5 font-black uppercase min-w-[130px]">
                          Athlete Name
                        </th>
                        {showDob && (
                          <th className="py-1.5 px-2 font-black uppercase whitespace-nowrap">
                            DOB
                          </th>
                        )}
                        <th className="py-1.5 px-2 font-black uppercase text-center">
                          60m Pts
                        </th>
                        <th className="py-1.5 px-2 font-black uppercase text-center">
                          LJ Pts
                        </th>
                        <th className="py-1.5 px-2 font-black uppercase text-center">
                          {variant.thirdLabel}
                        </th>
                        <th className="py-1.5 px-2.5 font-black uppercase text-right w-20">
                          Total Pts
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {rankedRows.map(({ row, rank }) => {
                        const vData = row[variant.key];
                        const isGold = rank === 1 && vData.totalPoints > 0;
                        return (
                          <tr
                            key={`${variant.key}-${row.athlete.id}`}
                            className={isGold ? 'bg-amber-50/40' : 'bg-white'}
                          >
                            <td className="py-1.5 px-2 text-center font-black tabular-nums">
                              {rank}
                            </td>
                            <td className="py-1.5 px-2.5 font-bold text-slate-900">
                              {row.athlete.fullName}
                            </td>
                            {showDob && (
                              <td className="py-1.5 px-2 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                {formatDobDisplay(row.athlete.dateOfBirth) || '—'}
                              </td>
                            )}
                            <td className="py-1.5 px-2 text-center font-mono tabular-nums text-slate-800">
                              {row.sprint60mPoints}
                              {row.sprintConvertedFrom50m ? (
                                <span className="block text-[9px] text-sky-700 font-semibold">
                                  ({row.sprint60mTimeStr})
                                </span>
                              ) : null}
                            </td>
                            <td className="py-1.5 px-2 text-center font-mono tabular-nums text-slate-800">
                              {row.longJumpPoints}
                            </td>
                            <td className="py-1.5 px-2 text-center font-mono tabular-nums text-slate-800">
                              {vData.hasThirdEvent
                                ? `${vData.thirdEventPoints} (${vData.thirdEventMarkStr})`
                                : '—'}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono font-black tabular-nums text-slate-950">
                              {vData.totalPoints}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>

        {/* Clean Decorated Footer */}
        <footer className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-slate-500 bg-white">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            U14 Triathlon A / B / C Matrix • 50m Sprint converted to 60m Dash (×1.175) when 60m is absent
          </span>
          <span>Sorted by Best Triathlon Total</span>
        </footer>
      </div>
    </article>
  );
}
