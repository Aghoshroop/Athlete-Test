'use client';

import React, { useState } from 'react';
import {
  evaluateCategoryPerformance,
  TimingMethod,
  WA_OUTDOOR_TABLES,
} from '@/lib/scoring/wa-points';
import {
  ALL_COMPETITION_GROUPS,
  COMPETITION_GROUPS_INFO,
  CompetitionGroupCategory,
  getSexFromCompetitionCategory,
} from '@/types/athlete';
import { Calculator, X, Wind, Check, AlertCircle } from 'lucide-react';

interface WACalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function WACalculatorModal({ isOpen, onClose }: WACalculatorModalProps) {
  const [category, setCategory] = useState<CompetitionGroupCategory>('senior_men');
  const [eventCode, setEventCode] = useState('100m');
  const [resultInput, setResultInput] = useState('10.20');
  const [windMps, setWindMps] = useState('1.2');
  const [timingMethod, setTimingMethod] = useState<TimingMethod>('FAT');

  if (!isOpen) return null;

  const sex = getSexFromCompetitionCategory(category);
  const availableEvents = Object.keys(WA_OUTDOOR_TABLES[sex]);
  const safeEventCode = availableEvents.includes(eventCode)
    ? eventCode
    : eventCode === '110m_hurdles' && sex === 'female'
    ? '100m_hurdles'
    : eventCode === '100m_hurdles' && sex === 'male'
    ? '110m_hurdles'
    : availableEvents[0];
  const currentEventCoeffs = WA_OUTDOOR_TABLES[sex][safeEventCode];

  const rawVal = parseFloat(resultInput) || 0;
  const windVal = parseFloat(windMps);

  const evalResult = evaluateCategoryPerformance(
    safeEventCode,
    rawVal,
    category,
    !isNaN(windVal) ? windVal : undefined,
    timingMethod
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden my-4">
        {/* Header */}
        <div className="bg-slate-900 text-white px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className="p-1.5 sm:p-2 rounded-lg bg-red-600 text-white font-bold">
              <Calculator className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white">World Athletics Category Calculator</h3>
              <p className="text-[11px] sm:text-xs text-slate-400">Senior, U20, U18, U16 &amp; U14 WA Points + Category Grading</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-4 sm:p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* 10-Group Competition Category Selection */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 bg-slate-100 rounded-xl">
            {ALL_COMPETITION_GROUPS.map((grp) => {
              const meta = COMPETITION_GROUPS_INFO[grp];
              const active = category === grp;
              return (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setCategory(grp)}
                  className={`py-1.5 px-2 text-center rounded-lg transition ${
                    active
                      ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <div className="text-[11px] font-bold leading-tight">{meta.label}</div>
                  <div className={`text-[9px] ${active ? 'text-rose-100' : 'text-slate-400'}`}>
                    {meta.ageRule}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Event Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Athletics Discipline</label>
            <select
              value={safeEventCode}
              onChange={(e) => setEventCode(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:outline-hidden font-semibold text-slate-900"
            >
              {availableEvents.map((evt) => (
                <option key={evt} value={evt}>
                  {evt.replace(/_/g, ' ').toUpperCase()} ({WA_OUTDOOR_TABLES[sex][evt].unit})
                </option>
              ))}
            </select>

            {/* Category-specific Event Parameters Note */}
            {evalResult.resolvedParameters && (
              <div className="mt-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-0.5">
                <div className="font-semibold text-slate-800 flex items-center justify-between">
                  <span>Official Specs ({evalResult.categoryLabel}):</span>
                  {evalResult.resolvedParameters.qualifyingStandard && (
                    <span className="text-emerald-600 font-bold">Standard: {evalResult.resolvedParameters.qualifyingStandard}</span>
                  )}
                </div>
                {evalResult.resolvedParameters.implementSpec && (
                  <p><span className="text-slate-500">Implement:</span> {evalResult.resolvedParameters.implementSpec}</p>
                )}
                {evalResult.resolvedParameters.hurdleHeightM && (
                  <p><span className="text-slate-500">Hurdles:</span> {evalResult.resolvedParameters.hurdleHeightM}m ({evalResult.resolvedParameters.barrierCount || 10} barriers)</p>
                )}
                {evalResult.resolvedParameters.worldRecord && (
                  <p>
                    <span className="text-slate-500">
                      {COMPETITION_GROUPS_INFO[category].isYouthOrJunior
                        ? `${COMPETITION_GROUPS_INFO[category].division.toUpperCase()} World Record:`
                        : 'World Record:'}
                    </span>{' '}
                    <strong className="text-amber-600">{evalResult.resolvedParameters.worldRecord.mark}</strong> ({evalResult.resolvedParameters.worldRecord.athlete})
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Result Input */}
          <div className={`grid gap-3 ${currentEventCoeffs?.isField ? 'grid-cols-2' : 'grid-cols-3'}`}>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mark / Time ({currentEventCoeffs?.unit ?? 'seconds'})
              </label>
              <input
                type="number"
                step="0.01"
                value={resultInput}
                onChange={(e) => setResultInput(e.target.value)}
                placeholder="e.g. 10.20 or 7.85"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:outline-hidden font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Wind className="w-3.5 h-3.5 text-slate-400" /> Wind (m/s)
              </label>
              <input
                type="number"
                step="0.1"
                value={windMps}
                onChange={(e) => setWindMps(e.target.value)}
                placeholder="+1.2"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:outline-hidden font-mono"
              />
            </div>

            {!currentEventCoeffs?.isField && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Timing</label>
                <select
                  value={timingMethod}
                  onChange={(e) => setTimingMethod(e.target.value as TimingMethod)}
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:outline-hidden font-semibold text-slate-800"
                >
                  <option value="FAT">FAT (Auto)</option>
                  <option value="hand">Hand (+WA Conv)</option>
                </select>
              </div>
            )}
          </div>

          {/* Result Calculation Card */}
          <div className="mt-4 p-4 rounded-xl bg-slate-900 text-white space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                  {evalResult.categoryLabel} Performance Score
                </div>
                <div className="text-3xl font-black text-rose-400 mt-0.5 flex items-baseline gap-1.5">
                  {evalResult.waPoints}
                  <span className="text-xs font-normal text-slate-300">WA pts</span>
                </div>
                {evalResult.handTimingOffsetSec > 0 && (
                  <div className="text-[11px] text-amber-300 mt-0.5">
                    Hand time converted: {rawVal.toFixed(2)}s &rarr; {evalResult.effectiveMark.toFixed(2)}s (+{evalResult.handTimingOffsetSec.toFixed(2)}s)
                  </div>
                )}
              </div>

              <div className="text-right">
                {evalResult.isLegalForPoints ? (
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-semibold border border-emerald-500/30">
                    <Check className="w-3.5 h-3.5" /> Legal Mark
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-400 text-xs font-semibold border border-rose-500/30">
                    <AlertCircle className="w-3.5 h-3.5" /> Wind Assisted
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2.5 border-t border-slate-800 flex items-center justify-between gap-2 text-xs">
              <div>
                <span className="text-slate-400 text-[10px] uppercase block font-bold">Category Standing ({evalResult.categoryShortLabel})</span>
                <span className="font-bold text-amber-300">{evalResult.categoryTier}</span>
              </div>
              <div className="text-right">
                <span className="text-slate-400 text-[10px] uppercase block font-bold">Category Percentile</span>
                <span className="font-black text-sm text-white">
                  {evalResult.categoryPercentile > 0 ? `${evalResult.categoryPercentile.toFixed(1)}%` : '—'}
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Note: World Athletics scoring points compare performances across track and field disciplines. Under no circumstances are competition points confused with physical fitness percentiles.
          </p>
        </div>

        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-bold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition"
          >
            Close Calculator
          </button>
        </div>
      </div>
    </div>
  );
}
