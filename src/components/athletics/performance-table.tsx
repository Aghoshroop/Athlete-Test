'use client';

import React from 'react';
import { PerformanceRecord } from '@/types/athletics';
import { COMPETITION_GROUPS_INFO } from '@/types/athlete';
import { Trophy, Wind } from 'lucide-react';

interface PerformanceTableProps {
  performances: PerformanceRecord[];
}

export function PerformanceTable({ performances }: PerformanceTableProps) {
  if (performances.length === 0) {
    return (
      <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-xl">
        <Trophy className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-700">No competition performances recorded yet.</p>
        <p className="text-xs text-slate-500 mt-1">Use "Record Competition Result" to log official track or field marks.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-left text-xs text-slate-700">
        <thead className="bg-slate-900 text-white uppercase text-[10px] tracking-wider font-bold">
          <tr>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3">Competition</th>
            <th className="px-4 py-3">Event &amp; Category</th>
            <th className="px-4 py-3">Round</th>
            <th className="px-4 py-3 text-right">Official Mark</th>
            <th className="px-4 py-3 text-center">Wind</th>
            <th className="px-4 py-3 text-right">WA Pts &amp; Tier</th>
            <th className="px-4 py-3 text-center">Milestones</th>
            <th className="px-4 py-3">Notes</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {performances.map((perf) => {
            const isTrack = perf.eventCategory === 'track';
            const displayMark = isTrack
              ? `${perf.timeSeconds?.toFixed(2)}s`
              : `${perf.distanceOrHeightMeters?.toFixed(2)}m`;

            return (
              <tr key={perf.id} className="hover:bg-slate-50 transition">
                <td className="px-4 py-3 font-mono font-medium whitespace-nowrap">{perf.date}</td>
                <td className="px-4 py-3 font-bold text-slate-900">{perf.competitionName}</td>
                <td className="px-4 py-3 font-semibold text-slate-800">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="px-2 py-0.5 rounded bg-red-50 text-red-900 border border-red-200">
                      {perf.eventName}
                    </span>
                    {perf.competitionCategory && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                          COMPETITION_GROUPS_INFO[perf.competitionCategory].division === 'u14'
                            ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                            : COMPETITION_GROUPS_INFO[perf.competitionCategory].division === 'u16'
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : COMPETITION_GROUPS_INFO[perf.competitionCategory].division === 'u18'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : COMPETITION_GROUPS_INFO[perf.competitionCategory].division === 'u20'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        }`}
                        title={COMPETITION_GROUPS_INFO[perf.competitionCategory].label}
                      >
                        {COMPETITION_GROUPS_INFO[perf.competitionCategory].shortLabel}
                      </span>
                    )}
                    {perf.implementWeightKg && (
                      <span className="text-[10px] font-mono text-slate-500">
                        ({perf.implementWeightKg}kg)
                      </span>
                    )}
                    {!perf.implementWeightKg && perf.hurdleHeightM && (
                      <span className="text-[10px] font-mono text-slate-500">
                        ({perf.hurdleHeightM}m)
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 capitalize font-medium">{perf.round} (Pos: {perf.position ?? 1})</td>
                <td className="px-4 py-3 text-right font-black text-slate-900 text-sm whitespace-nowrap">
                  {displayMark}
                </td>
                <td className="px-4 py-3 text-center whitespace-nowrap">
                  {perf.windReading !== undefined ? (
                    <span
                      className={`inline-flex items-center gap-1 font-mono font-semibold px-2 py-0.5 rounded text-[11px] ${
                        perf.windLegalStatus === 'legal'
                          ? 'bg-slate-100 text-slate-800'
                          : 'bg-rose-100 text-rose-800 font-bold'
                      }`}
                    >
                      <Wind className="w-3 h-3 text-slate-400" />
                      {perf.windReading > 0 ? `+${perf.windReading.toFixed(1)}` : perf.windReading.toFixed(1)}
                    </span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <div className="font-black text-red-600">
                    {perf.worldAthleticsPoints ? `${perf.worldAthleticsPoints} pts` : '—'}
                  </div>
                  {(perf.categoryPercentile !== undefined || perf.categoryPerformanceTier) && (
                    <div className="text-[10px] font-semibold text-slate-600">
                      {perf.categoryPercentile ? `${perf.categoryPercentile.toFixed(0)}%` : ''}
                      {perf.categoryPercentile && perf.categoryPerformanceTier ? ' • ' : ''}
                      {perf.categoryPerformanceTier ?? ''}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-center whitespace-nowrap">
                  <div className="flex items-center justify-center gap-1">
                    {perf.isPersonalBest && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-extrabold text-[10px]">
                        PB
                      </span>
                    )}
                    {perf.isSeasonBest && !perf.isPersonalBest && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white font-extrabold text-[10px]">
                        SB
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-500 max-w-[200px] truncate" title={perf.notes}>
                  {perf.notes || '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
