'use client';

import React, { useMemo, useState } from 'react';
import { AgeDivision } from '@/types/athlete';
import { RankedTrialSheet, TrialMeet } from '@/types/trials';
import { db } from '@/lib/storage/local-storage-db';
import {
  buildAthleteMultiEventSummaries,
  buildU14TriathlonComparisonSheets,
  exportAllTrialSheetsToCsv,
  exportTrialSheetToCsv,
} from '@/lib/scoring/trial-ranking';
import { TrialResultSheetCard } from './trial-result-sheet-card';
import { TrialCombinedStandingsCard } from './trial-combined-standings-card';
import { TrialU14TriathlonCard } from './trial-u14-triathlon-card';
import { Download, Printer, X } from 'lucide-react';

export interface TrialPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  meet: TrialMeet | null;
  sheets: RankedTrialSheet[];
  initialSheetKey?: string | null;
  clubName?: string;
}

export function TrialPrintModal({
  isOpen,
  onClose,
  meet,
  sheets,
  initialSheetKey,
  clubName,
}: TrialPrintModalProps) {
  const [scope, setScope] = useState<'all' | 'male' | 'female' | 'single'>(() =>
    initialSheetKey ? 'single' : 'all'
  );
  const [selectedSingleKey, setSelectedSingleKey] = useState<string>(
    () => initialSheetKey || sheets[0]?.sheetKey || ''
  );
  const [divisionFilter, setDivisionFilter] = useState<AgeDivision | 'all'>('all');
  const [includeCombinedPages, setIncludeCombinedPages] = useState<boolean>(
    () => !initialSheetKey
  );

  const resolvedSingleKey = useMemo(() => {
    if (selectedSingleKey && sheets.some((s) => s.sheetKey === selectedSingleKey)) {
      return selectedSingleKey;
    }
    if (initialSheetKey && sheets.some((s) => s.sheetKey === initialSheetKey)) {
      return initialSheetKey;
    }
    return sheets[0]?.sheetKey || '';
  }, [initialSheetKey, selectedSingleKey, sheets]);

  const maleCount = useMemo(() => sheets.filter((s) => s.sex === 'male').length, [sheets]);
  const femaleCount = useMemo(() => sheets.filter((s) => s.sex === 'female').length, [sheets]);

  const filteredSheets = useMemo(() => {
    if (scope === 'single') {
      const match = sheets.find((s) => s.sheetKey === resolvedSingleKey);
      return match ? [match] : sheets.slice(0, 1);
    }
    return sheets.filter((s) => {
      if (scope === 'male' && s.sex !== 'male') return false;
      if (scope === 'female' && s.sex !== 'female') return false;
      if (divisionFilter !== 'all' && s.ageDivision !== divisionFilter) return false;
      return true;
    });
  }, [divisionFilter, resolvedSingleKey, scope, sheets]);

  const filteredCombinedSheets = useMemo(() => {
    if (!meet || scope === 'single' || !includeCombinedPages) return [];
    const meetAthletes = db.getTrialAthletes(meet.id);
    const allSummaries = buildAthleteMultiEventSummaries(meetAthletes, sheets);
    return allSummaries.filter((s) => {
      if (scope === 'male' && s.sex !== 'male') return false;
      if (scope === 'female' && s.sex !== 'female') return false;
      if (divisionFilter !== 'all' && s.ageDivision !== divisionFilter) return false;
      return true;
    });
  }, [divisionFilter, includeCombinedPages, meet, scope, sheets]);

  const filteredU14TriSheets = useMemo(() => {
    if (!meet || scope === 'single' || !includeCombinedPages) return [];
    if (divisionFilter !== 'all' && divisionFilter !== 'u14') return [];
    const meetAthletes = db.getTrialAthletes(meet.id);
    return buildU14TriathlonComparisonSheets(meetAthletes, sheets).filter((s) => {
      if (scope === 'male' && s.sex !== 'male') return false;
      if (scope === 'female' && s.sex !== 'female') return false;
      return true;
    });
  }, [divisionFilter, includeCombinedPages, meet, scope, sheets]);

  const totalPrintPages =
    filteredSheets.length + filteredCombinedSheets.length + filteredU14TriSheets.length;

  if (!isOpen || !meet) return null;

  const handleDownloadCsv = () => {
    if (filteredSheets.length === 0) return;
    const csv =
      filteredSheets.length === 1
        ? exportTrialSheetToCsv(filteredSheets[0], meet)
        : exportAllTrialSheetsToCsv(filteredSheets, meet);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeMeet = (meet.name || 'trials').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `${safeMeet}-${scope}-ranked-results.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="printable-modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-1 sm:p-4 overflow-y-auto w-full max-w-full">
      <div className="printable-modal-card bg-slate-100 rounded-xl sm:rounded-2xl shadow-2xl max-w-5xl w-full border border-slate-300 overflow-hidden my-1 sm:my-4 max-h-[96vh] sm:max-h-[92vh] flex flex-col">
        {/* Top Control Bar (hidden cleanly during print) */}
        <div className="bg-slate-900 text-white px-3 sm:px-6 py-3 space-y-2.5 no-print shrink-0 border-b border-slate-800">
          <div className="flex items-start sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-amber-400 text-slate-950 font-black flex items-center justify-center text-xs shrink-0">
                A4
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-xs sm:text-sm text-white truncate">
                  Official Print Packet — 1 Page / Event + Age Group
                </h3>
                <p className="text-[11px] text-slate-400 truncate">
                  {meet.name} • {totalPrintPages} A4 Page
                  {totalPrintPages === 1 ? '' : 's'}
                  {filteredCombinedSheets.length > 0
                    ? ` (incl. ${filteredCombinedSheets.length} Combined Points)`
                    : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
            <div className="grid grid-cols-4 sm:flex items-center bg-slate-800 rounded-xl p-1 text-[11px] font-bold gap-1">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-2 py-2 sm:py-1 rounded-lg cursor-pointer transition-colors text-center ${
                  scope === 'all' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                All ({sheets.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('male')}
                className={`px-2 py-2 sm:py-1 rounded-lg cursor-pointer transition-colors text-center ${
                  scope === 'male'
                    ? 'bg-indigo-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Boys ({maleCount})
              </button>
              <button
                type="button"
                onClick={() => setScope('female')}
                className={`px-2 py-2 sm:py-1 rounded-lg cursor-pointer transition-colors text-center ${
                  scope === 'female'
                    ? 'bg-rose-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Girls ({femaleCount})
              </button>
              <button
                type="button"
                onClick={() => setScope('single')}
                className={`px-2 py-2 sm:py-1 rounded-lg cursor-pointer transition-colors text-center ${
                  scope === 'single'
                    ? 'bg-emerald-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                1 Sheet
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1">
              {scope === 'single' ? (
                <select
                  value={resolvedSingleKey}
                  onChange={(e) => setSelectedSingleKey(e.target.value)}
                  className="bg-slate-800 text-white border border-slate-700 rounded-xl px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 text-base sm:text-xs font-semibold w-full sm:max-w-[240px]"
                >
                  {sheets.map((s) => (
                    <option key={s.sheetKey} value={s.sheetKey}>
                      {s.categoryShortLabel} — {s.eventName}
                    </option>
                  ))}
                </select>
              ) : (
                <>
                  <select
                    value={divisionFilter}
                    onChange={(e) => setDivisionFilter(e.target.value as AgeDivision | 'all')}
                    className="bg-slate-800 text-white border border-slate-700 rounded-xl px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 text-base sm:text-xs font-semibold w-full sm:w-auto"
                  >
                    <option value="all">All Age Groups</option>
                    <option value="senior">Senior (20+)</option>
                    <option value="u20">Junior U20</option>
                    <option value="u18">Youth U18</option>
                    <option value="u16">Sub-Junior U16</option>
                    <option value="u14">Sub-Junior U14</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700 text-xs font-bold text-slate-200 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={includeCombinedPages}
                      onChange={(e) => setIncludeCombinedPages(e.target.checked)}
                      className="rounded accent-amber-400"
                    />
                    Include Combined Points Page
                  </label>
                </>
              )}

              <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:ml-auto">
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold border border-slate-700 cursor-pointer"
                >
                  <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  Export CSV
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer shadow-sm"
                >
                  <Printer className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  Print / PDF
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Printable A4 Sheet Stack */}
        <div className="printable-scroll-body overflow-y-auto p-3 sm:p-6 space-y-6 print:space-y-0 bg-white">
          {totalPrintPages === 0 ? (
            <div className="bg-white rounded-xl p-8 text-center text-slate-600 text-sm font-semibold">
              No sheets match this filter yet.
            </div>
          ) : (
            <>
              {filteredSheets.map((sheet, idx) => (
                <TrialResultSheetCard
                  key={sheet.sheetKey}
                  sheet={sheet}
                  meet={meet}
                  clubName={clubName}
                  pageNumber={idx + 1}
                  totalPages={totalPrintPages}
                  forPrint
                />
              ))}
              {filteredCombinedSheets.map((summarySheet, idx) => (
                <TrialCombinedStandingsCard
                  key={`print-packet-${summarySheet.sheetKey}`}
                  sheet={summarySheet}
                  meet={meet}
                  clubName={clubName}
                  pageNumber={filteredSheets.length + idx + 1}
                  totalPages={totalPrintPages}
                  forPrint
                />
              ))}
              {filteredU14TriSheets.map((triSheet, idx) => (
                <TrialU14TriathlonCard
                  key={`print-packet-${triSheet.sheetKey}`}
                  sheet={triSheet}
                  meet={meet}
                  clubName={clubName}
                  pageNumber={filteredSheets.length + filteredCombinedSheets.length + idx + 1}
                  totalPages={totalPrintPages}
                  forPrint
                />
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
