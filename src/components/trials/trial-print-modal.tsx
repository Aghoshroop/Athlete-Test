'use client';

import React, { useMemo, useState } from 'react';
import { AgeDivision } from '@/types/athlete';
import { RankedTrialSheet, TrialMeet } from '@/types/trials';
import { exportAllTrialSheetsToCsv, exportTrialSheetToCsv } from '@/lib/scoring/trial-ranking';
import { TrialResultSheetCard } from './trial-result-sheet-card';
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
        <div className="bg-slate-900 text-white px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 no-print shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-400 text-slate-950 font-black flex items-center justify-center text-xs shrink-0">
              A4
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-xs sm:text-sm text-white truncate">
                Official Event Trial Print Packet — 1 Page = 1 Event + 1 Age Group
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {meet.name} • {filteredSheets.length} A4 Result Page
                {filteredSheets.length === 1 ? '' : 's'} Ready
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center bg-slate-800 rounded-lg p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  scope === 'all' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                All ({sheets.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('male')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  scope === 'male'
                    ? 'bg-indigo-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Boys/Men ({maleCount})
              </button>
              <button
                type="button"
                onClick={() => setScope('female')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  scope === 'female'
                    ? 'bg-rose-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Girls/Women ({femaleCount})
              </button>
              <button
                type="button"
                onClick={() => setScope('single')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  scope === 'single'
                    ? 'bg-emerald-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Single Event
              </button>
            </div>

            {scope === 'single' ? (
              <select
                value={resolvedSingleKey}
                onChange={(e) => setSelectedSingleKey(e.target.value)}
                className="bg-slate-800 text-white border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold max-w-[220px]"
              >
                {sheets.map((s) => (
                  <option key={s.sheetKey} value={s.sheetKey}>
                    {s.categoryShortLabel} — {s.eventName}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={divisionFilter}
                onChange={(e) => setDivisionFilter(e.target.value as AgeDivision | 'all')}
                className="bg-slate-800 text-white border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="all">All Age Groups</option>
                <option value="senior">Senior (20+)</option>
                <option value="u20">Junior U20</option>
                <option value="u18">Youth U18</option>
                <option value="u16">Sub-Junior U16</option>
                <option value="u14">Sub-Junior U14</option>
              </select>
            )}

            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold border border-slate-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet Stack */}
        <div className="printable-scroll-body overflow-y-auto p-3 sm:p-6 space-y-6 bg-slate-200">
          {filteredSheets.length === 0 ? (
            <div className="bg-white rounded-xl p-8 text-center text-slate-600 text-sm font-semibold">
              No sheets match this filter yet.
            </div>
          ) : (
            filteredSheets.map((sheet, idx) => (
              <TrialResultSheetCard
                key={sheet.sheetKey}
                sheet={sheet}
                meet={meet}
                clubName={clubName}
                pageNumber={idx + 1}
                totalPages={filteredSheets.length}
                forPrint
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
