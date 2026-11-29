'use client';

import React, { useId, useState } from 'react';
import { Assessment } from '@/types/assessment';
import { FitnessCategory, FITNESS_CATEGORIES_INFO } from '@/types/fitness';
import { Sparkles, Award, TrendingUp, Target } from 'lucide-react';
import { db } from '@/lib/storage/local-storage-db';

interface FitnessRadarChartProps {
  currentAssessment: Assessment;
  previousAssessment?: Assessment;
  bestAssessment?: Assessment;
  defaultMode?: 'events' | 'categories';
  accentColor?: string;
  theme?: 'bright' | 'dark';
}

interface RadarDatum {
  axisLabel: string;
  fullEventName: string;
  categoryLabel: string;
  categoryColor: string;
  current: number;
  previous?: number;
  best: number;
  rawValue?: string;
  rating: string;
}

function getShortEventLabel(testName: string): string {
  const lower = testName.toLowerCase();
  if (lower.includes('10m sprint')) return '10m Sprint';
  if (lower.includes('30m sprint')) return '30m Sprint';
  if (lower.includes('flying 10m')) return 'Flying 10m';
  if (lower.includes('flying 30m')) return 'Flying 30m';
  if (lower.includes('cooper')) return '12-Min Cooper';
  if (lower.includes('lactate tolerance') || testName.includes('6 x 400') || testName.includes('6x400')) {
    return '6x400m Lactate';
  }
  if (lower.includes('yo-yo') || lower.includes('yoyo')) return 'Yo-Yo IR2';
  if (lower.includes('countermovement') || testName.includes('CMJ')) return 'CMJ Power';
  if (lower.includes('standing long jump') || lower.includes('broad jump')) return 'Standing Long Jump';
  if (lower.includes('reactive strength') || testName.includes('RSI')) return 'RSI Drop Jump';
  if (lower.includes('wingate')) return 'Wingate 30s';
  if (lower.includes('overhead medicine') || lower.includes('bomst')) return 'BOMST Medball';
  if (lower.includes('squat 1rm') || lower.includes('back squat')) return 'Relative Squat';
  if (lower.includes('handgrip')) return 'Handgrip';
  if (lower.includes('sit and reach') || lower.includes('sit & reach')) return 'Sit & Reach';
  if (lower.includes('ankle') || lower.includes('wblt')) return 'Ankle Lunge';
  if (lower.includes('shoulder')) return 'Shoulder Mobility';
  if (lower.includes('t-test')) return 'T-Test Agility';
  if (lower.includes('illinois')) return 'Illinois Agility';
  if (lower.includes('plate tapping')) return 'Plate Tapping';
  if (lower.includes('shuttle') || lower.includes('beep')) return '20m Shuttle';
  if (lower.includes('y-balance')) return 'Y-Balance';
  if (lower.includes('triple hop')) return 'Triple Hop';
  if (lower.includes('sit-up') || lower.includes('sit up')) return '1-Min Sit-Ups';

  return testName.length > 20 ? `${testName.slice(0, 18)}…` : testName;
}

function splitLabelTwoLines(label: string, maxChars = 15): [string, string?] {
  if (label.length <= maxChars) return [label];
  const words = label.split(/\s+/);
  if (words.length === 1) {
    return [label.slice(0, maxChars), label.slice(maxChars)];
  }
  let line1 = '';
  let line2 = '';
  for (const w of words) {
    if ((line1 ? `${line1} ${w}` : w).length <= maxChars) {
      line1 = line1 ? `${line1} ${w}` : w;
    } else {
      line2 = line2 ? `${line2} ${w}` : w;
    }
  }
  if (!line1) return [words[0], words.slice(1).join(' ')];
  return line2 ? [line1, line2] : [line1];
}

function getTierColor(percentile: number, isDark: boolean): string {
  if (percentile >= 90) return isDark ? '#34d399' : '#059669';
  if (percentile >= 75) return isDark ? '#2dd4bf' : '#0d9488';
  if (percentile >= 50) return isDark ? '#fbbf24' : '#d97706';
  return isDark ? '#94a3b8' : '#64748b';
}

function polarToXY(cx: number, cy: number, radius: number, angleRad: number) {
  return {
    x: cx + radius * Math.cos(angleRad),
    y: cy + radius * Math.sin(angleRad),
  };
}

function buildPolygonPoints(
  cx: number,
  cy: number,
  maxRadius: number,
  values: number[]
): string {
  const n = values.length;
  return values
    .map((val, i) => {
      const clamped = Math.max(4, Math.min(100, val));
      const r = (clamped / 100) * maxRadius;
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
      const pt = polarToXY(cx, cy, r, angle);
      return `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`;
    })
    .join(' ');
}

export function FitnessRadarChart({
  currentAssessment,
  previousAssessment,
  bestAssessment,
  defaultMode = 'events',
  accentColor = '#dc2626',
  theme = 'bright',
}: FitnessRadarChartProps) {
  const [viewMode, setViewMode] = useState<'events' | 'categories'>(defaultMode);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradFillId = `wp-radar-fill-${rawId}`;
  const ringGlowId = `wp-radar-glow-${rawId}`;
  const isDark = theme === 'dark';

  // 1. Extract ONLY the events/tests that were actually inserted and recorded
  const validTests = (currentAssessment?.testResults || []).filter(
    (t) => !t.isMissing && t.finalRawValue !== undefined && t.percentile !== undefined
  );

  // 2. Extract ONLY the categories that have at least one valid inserted test
  const validCategories = (Object.keys(FITNESS_CATEGORIES_INFO) as FitnessCategory[]).filter((cat) => {
    const catScore = currentAssessment?.categoryScores?.[cat];
    const hasValidTest = validTests.some((t) => t.category === cat);
    return (catScore && catScore.validTestsCount > 0 && catScore.categoryScorePercentile > 0) || hasValidTest;
  });

  if (validTests.length === 0) {
    return (
      <div
        className={`w-full h-[290px] flex flex-col items-center justify-center p-6 text-center border border-dashed rounded-xl ${
          isDark
            ? 'border-slate-700/80 bg-slate-900/50 text-slate-300'
            : 'border-slate-200 bg-slate-50/70 text-slate-700'
        }`}
      >
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center mb-2.5 border"
          style={{
            backgroundColor: `${accentColor}18`,
            borderColor: `${accentColor}35`,
            color: accentColor,
          }}
        >
          <Sparkles className="w-5 h-5" />
        </div>
        <h4 className={`font-bold text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>
          No Evaluated Events Yet
        </h4>
        <p className={`text-xs max-w-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          Record test measurements in the assessment form to render the telemetry performance radar.
        </p>
      </div>
    );
  }

  // Retrieve athlete's historical assessments to compute all-time Personal Bests
  const athleteAssessments =
    typeof window !== 'undefined' && currentAssessment?.athleteId
      ? db.getAssessmentsForAthlete(currentAssessment.athleteId)
      : [currentAssessment];

  let chartData: RadarDatum[] = [];

  if (viewMode === 'events' && validTests.length > 0) {
    chartData = validTests.map((t) => {
      const shortName = getShortEventLabel(t.testName);
      const catInfo = FITNESS_CATEGORIES_INFO[t.category];

      const prevTest = previousAssessment?.testResults?.find(
        (pt) => pt.testCode === t.testCode || pt.testId === t.testId
      );
      const prevScore =
        prevTest && !prevTest.isMissing && prevTest.percentile !== undefined
          ? Math.round(prevTest.percentile * 10) / 10
          : undefined;

      let bestScore = Math.round((t.percentile ?? 0) * 10) / 10;
      for (const a of athleteAssessments) {
        const matched = a.testResults?.find(
          (tr) =>
            (tr.testCode === t.testCode || tr.testId === t.testId) &&
            !tr.isMissing &&
            tr.percentile !== undefined
        );
        if (matched && matched.percentile !== undefined && matched.percentile > bestScore) {
          bestScore = Math.round(matched.percentile * 10) / 10;
        }
      }
      if (bestAssessment) {
        const matched = bestAssessment.testResults?.find(
          (tr) =>
            (tr.testCode === t.testCode || tr.testId === t.testId) &&
            !tr.isMissing &&
            tr.percentile !== undefined
        );
        if (matched && matched.percentile !== undefined && matched.percentile > bestScore) {
          bestScore = Math.round(matched.percentile * 10) / 10;
        }
      }

      return {
        axisLabel: shortName,
        fullEventName: t.testName,
        categoryLabel: catInfo?.label ?? t.category,
        categoryColor: catInfo?.color ?? accentColor,
        current: Math.round((t.percentile ?? 0) * 10) / 10,
        previous: prevScore,
        best: bestScore,
        rawValue: `${t.finalRawValue} ${t.unit}`,
        rating: t.rating ?? 'Average',
      };
    });
  } else {
    chartData = validCategories.map((cat) => {
      const catInfo = FITNESS_CATEGORIES_INFO[cat];
      const currScore =
        Math.round((currentAssessment.categoryScores?.[cat]?.categoryScorePercentile ?? 0) * 10) / 10;
      const prevScore = previousAssessment?.categoryScores?.[cat]?.categoryScorePercentile
        ? Math.round(previousAssessment.categoryScores[cat]!.categoryScorePercentile * 10) / 10
        : undefined;

      let bestScore = currScore;
      for (const a of athleteAssessments) {
        const catScore = a.categoryScores?.[cat]?.categoryScorePercentile;
        if (catScore !== undefined && catScore > bestScore) {
          bestScore = Math.round(catScore * 10) / 10;
        }
      }

      return {
        axisLabel: catInfo.label,
        fullEventName: catInfo.label,
        categoryLabel: catInfo.label,
        categoryColor: catInfo.color ?? accentColor,
        current: currScore,
        previous: prevScore,
        best: bestScore,
        rawValue: `${currScore.toFixed(0)}th %ile`,
        rating: currentAssessment.categoryScores?.[cat]?.rating ?? 'Average',
      };
    });
  }

  // Summary metrics for bottom telemetry strip
  const avgCurrent =
    chartData.length > 0
      ? chartData.reduce((acc, d) => acc + d.current, 0) / chartData.length
      : 0;
  const validPrev = chartData.filter((d) => d.previous !== undefined);
  const avgPrevious =
    validPrev.length > 0
      ? validPrev.reduce((acc, d) => acc + (d.previous || 0), 0) / validPrev.length
      : undefined;
  const avgBest =
    chartData.length > 0
      ? chartData.reduce((acc, d) => acc + (d.best ?? d.current), 0) / chartData.length
      : avgCurrent;

  const avgDelta = avgPrevious !== undefined ? avgCurrent - avgPrevious : undefined;

  // SVG Geometry Constants (generous side padding inside viewBox for long test labels)
  const SVG_W = 560;
  const SVG_H = 380;
  const CX = 280;
  const CY = 192;
  const MAX_R = 112;
  const LABEL_R = 132;
  const n = chartData.length;
  const ringPercents = [25, 50, 75, 100];

  const surfaceBg = isDark ? '#12131b' : '#f8fafc';
  const gridColor = isDark ? '#334155' : '#cbd5e1';
  const gridOuterColor = isDark ? '#475569' : '#94a3b8';
  const spokeColor = isDark ? '#334155' : '#cbd5e1';
  const labelPrimary = isDark ? '#f1f5f9' : '#0f172a';
  const labelMuted = isDark ? '#94a3b8' : '#64748b';
  const nodeRing = isDark ? '#15151c' : '#ffffff';
  const pbColor = isDark ? '#f59e0b' : '#b45309';
  const prevColor = isDark ? '#94a3b8' : '#64748b';

  const currentValues = chartData.map((d) => d.current);
  const bestValues = chartData.map((d) => d.best);
  const hasPreviousSeries = chartData.some((d) => d.previous !== undefined);
  const prevValues = chartData.map((d) => d.previous ?? 0);

  const hoveredItem = hoveredIndex !== null ? chartData[hoveredIndex] : null;

  return (
    <div className="w-full flex flex-col gap-2">
      {/* Mode Switcher Bar */}
      <div
        className={`w-full flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b print:hidden text-xs ${
          isDark ? 'border-slate-800' : 'border-slate-100'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className={`font-bold text-[11px] ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
            {chartData.length} Evaluated {viewMode === 'events' ? 'Event' : 'Categor'}
            {viewMode === 'events' ? (chartData.length !== 1 ? 's' : '') : chartData.length !== 1 ? 'ies' : 'y'}
          </span>
          <span className={`text-[10px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            · Multivariate Percentile Profile
          </span>
        </div>

        <div
          className={`flex items-center gap-0.5 p-0.5 rounded-lg border ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={() => setViewMode('events')}
            className={`px-2.5 py-0.5 text-[10px] rounded-md font-bold transition ${
              viewMode === 'events'
                ? isDark
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'bg-white text-slate-900 shadow-xs'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            By Events ({validTests.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('categories')}
            className={`px-2.5 py-0.5 text-[10px] rounded-md font-bold transition ${
              viewMode === 'categories'
                ? isDark
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'bg-white text-slate-900 shadow-xs'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            By Categories ({validCategories.length})
          </button>
        </div>
      </div>

      {/* Main Radar Canvas OR Benchmark Gauge Strip (when N < 3) */}
      {n >= 3 ? (
        <div
          className={`relative w-full rounded-xl border p-1.5 sm:p-2 transition-colors ${
            isDark
              ? 'bg-[#0f1017] border-slate-800/90'
              : 'bg-gradient-to-b from-slate-50/60 to-white border-slate-200/80'
          }`}
        >
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-auto max-h-[340px] print:max-h-[290px] select-none overflow-visible"
            role="img"
            aria-label="Athletic Physical Performance Telemetry Radar"
          >
            <defs>
              {/* Soft radial instrument gradient fill for current assessment polygon */}
              <radialGradient id={gradFillId} cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor={accentColor} stopOpacity={isDark ? 0.14 : 0.08} />
                <stop offset="70%" stopColor={accentColor} stopOpacity={isDark ? 0.30 : 0.22} />
                <stop offset="100%" stopColor={accentColor} stopOpacity={isDark ? 0.42 : 0.32} />
              </radialGradient>

              <radialGradient id={ringGlowId} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={isDark ? '#1e293b' : '#ffffff'} stopOpacity={isDark ? 0.35 : 0.8} />
                <stop offset="100%" stopColor={surfaceBg} stopOpacity={0} />
              </radialGradient>
            </defs>

            {/* Subtle instrument dial backing polygon */}
            <polygon
              points={buildPolygonPoints(
                CX,
                CY,
                MAX_R,
                Array.from({ length: n }, () => 100)
              )}
              fill={`url(#${ringGlowId})`}
            />

            {/* Concentric Polygonal Rings (25%, 50%, 75%, 100%) */}
            {ringPercents.map((pct) => {
              const isOuter = pct === 100;
              const isHighPerf = pct === 75;
              return (
                <polygon
                  key={pct}
                  points={buildPolygonPoints(
                    CX,
                    CY,
                    MAX_R,
                    Array.from({ length: n }, () => pct)
                  )}
                  fill="none"
                  stroke={isOuter ? gridOuterColor : gridColor}
                  strokeWidth={isOuter ? 1.15 : isHighPerf ? 0.85 : 0.7}
                  strokeOpacity={isOuter ? 0.85 : isHighPerf ? 0.75 : 0.55}
                  strokeDasharray={isOuter || isHighPerf ? undefined : '2.5 3'}
                />
              );
            })}

            {/* Radial Axis Spokes + Precision Perimeter Tick Marks */}
            {chartData.map((d, i) => {
              const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
              const endPt = polarToXY(CX, CY, MAX_R, angle);
              const tickEnd = polarToXY(CX, CY, MAX_R + 5, angle);
              const isHovered = hoveredIndex === i;

              return (
                <g key={`spoke-${i}`}>
                  <line
                    x1={CX}
                    y1={CY}
                    x2={endPt.x}
                    y2={endPt.y}
                    stroke={isHovered ? accentColor : spokeColor}
                    strokeWidth={isHovered ? 1.3 : 0.75}
                    strokeOpacity={isHovered ? 0.85 : 0.65}
                  />
                  <line
                    x1={endPt.x}
                    y1={endPt.y}
                    x2={tickEnd.x}
                    y2={tickEnd.y}
                    stroke={isHovered ? accentColor : gridOuterColor}
                    strokeWidth={isHovered ? 1.4 : 1.0}
                    strokeOpacity={0.85}
                  />
                </g>
              );
            })}

            {/* Scale Numerals along 12-o'clock Spoke (25, 50, 75, 100) */}
            {ringPercents.map((pct) => {
              const yPos = CY - (pct / 100) * MAX_R;
              return (
                <text
                  key={`scale-${pct}`}
                  x={CX + 5}
                  y={yPos + 3}
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  fill={labelMuted}
                  stroke={surfaceBg}
                  strokeWidth="3"
                  paintOrder="stroke"
                >
                  {pct}
                </text>
              );
            })}

            {/* Layer 1: All-Time Personal Best Ceiling (Dashed Subtle Amber/Gold) */}
            <polygon
              points={buildPolygonPoints(CX, CY, MAX_R, bestValues)}
              fill={pbColor}
              fillOpacity={0.04}
              stroke={pbColor}
              strokeWidth={1.15}
              strokeDasharray="3.5 3"
              strokeLinejoin="round"
              strokeOpacity={0.8}
            />

            {/* Layer 2: Previous Assessment Baseline (Cool Slate) */}
            {hasPreviousSeries && (
              <polygon
                points={buildPolygonPoints(CX, CY, MAX_R, prevValues)}
                fill={prevColor}
                fillOpacity={0.08}
                stroke={prevColor}
                strokeWidth={1.25}
                strokeLinejoin="round"
                strokeOpacity={0.8}
              />
            )}

            {/* Layer 3: Current Assessment Hero Polygon */}
            <polygon
              points={buildPolygonPoints(CX, CY, MAX_R, currentValues)}
              fill={`url(#${gradFillId})`}
              stroke={accentColor}
              strokeWidth={2.0}
              strokeLinejoin="round"
            />

            {/* Vertex Markers (Personal Best subtle rings + Current surgical nodes) */}
            {chartData.map((d, i) => {
              const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
              const currR = (Math.max(4, Math.min(100, d.current)) / 100) * MAX_R;
              const currPt = polarToXY(CX, CY, currR, angle);
              const bestR = (Math.max(4, Math.min(100, d.best)) / 100) * MAX_R;
              const bestPt = polarToXY(CX, CY, bestR, angle);
              const isHovered = hoveredIndex === i;

              return (
                <g key={`nodes-${i}`}>
                  {/* Subtle PB hollow marker only when PB noticeably exceeds current */}
                  {d.best > d.current + 1.5 && (
                    <circle
                      cx={bestPt.x}
                      cy={bestPt.y}
                      r={2.5}
                      fill={nodeRing}
                      stroke={pbColor}
                      strokeWidth={1.25}
                    />
                  )}

                  {/* Active hover target halo */}
                  {isHovered && (
                    <circle
                      cx={currPt.x}
                      cy={currPt.y}
                      r={8}
                      fill={accentColor}
                      fillOpacity={0.18}
                      stroke={accentColor}
                      strokeWidth={1}
                      strokeOpacity={0.5}
                    />
                  )}

                  {/* Crisp Current Node */}
                  <circle
                    cx={currPt.x}
                    cy={currPt.y}
                    r={isHovered ? 4.6 : 3.4}
                    fill={accentColor}
                    stroke={nodeRing}
                    strokeWidth={1.6}
                  />
                </g>
              );
            })}

            {/* Axis Labels + Live Percentile & Raw Readout */}
            {chartData.map((d, i) => {
              const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
              const cosA = Math.cos(angle);
              const sinA = Math.sin(angle);
              const pos = polarToXY(CX, CY, LABEL_R, angle);

              const textAnchor: 'middle' | 'start' | 'end' =
                Math.abs(cosA) < 0.22 ? 'middle' : cosA > 0 ? 'start' : 'end';

              const [line1, line2] = splitLabelTwoLines(d.axisLabel, 15);
              // Adjust vertical block alignment cleanly so top/bottom vertices never collide
              let startY = pos.y - (line2 ? 6 : 2);
              if (sinA < -0.65) startY = pos.y - (line2 ? 16 : 8);
              else if (sinA > 0.65) startY = pos.y + 8;

              const tierCol = getTierColor(d.current, isDark);
              const isHovered = hoveredIndex === i;

              // Also add an invisible generous hit target around label + vertex
              const vertexPt = polarToXY(
                CX,
                CY,
                (Math.max(4, Math.min(100, d.current)) / 100) * MAX_R,
                angle
              );

              return (
                <g
                  key={`label-${i}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIndex(i)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onClick={() => setHoveredIndex(hoveredIndex === i ? null : i)}
                >
                  <circle cx={vertexPt.x} cy={vertexPt.y} r={18} fill="transparent" />
                  <circle cx={pos.x} cy={pos.y} r={24} fill="transparent" />

                  <text
                    x={pos.x}
                    y={startY}
                    textAnchor={textAnchor}
                    fontSize="10.2"
                    fontWeight={isHovered ? '800' : '700'}
                    fill={isHovered ? accentColor : labelPrimary}
                  >
                    {line1}
                  </text>
                  {line2 && (
                    <text
                      x={pos.x}
                      y={startY + 12}
                      textAnchor={textAnchor}
                      fontSize="10.2"
                      fontWeight={isHovered ? '800' : '700'}
                      fill={isHovered ? accentColor : labelPrimary}
                    >
                      {line2}
                    </text>
                  )}

                  <text
                    x={pos.x}
                    y={startY + (line2 ? 23.5 : 12)}
                    textAnchor={textAnchor}
                    fontSize="9.5"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fontWeight="800"
                    fill={tierCol}
                  >
                    {`${d.current.toFixed(0)}%`}
                    {viewMode === 'events' && d.rawValue ? (
                      <tspan fill={labelMuted} fontWeight="600" fontSize="8.8">
                        {` · ${d.rawValue}`}
                      </tspan>
                    ) : null}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Interactive Floating Telemetry Tooltip on Hover/Tap */}
          {hoveredItem && (
            <div
              className={`pointer-events-none absolute top-2.5 right-2.5 z-20 w-52 p-2.5 rounded-xl border shadow-xl text-xs backdrop-blur-xs print:hidden ${
                isDark
                  ? 'bg-slate-950/95 border-slate-700 text-white'
                  : 'bg-white/95 border-slate-200 text-slate-900'
              }`}
            >
              <div className="font-extrabold text-[11px] truncate" style={{ color: accentColor }}>
                {hoveredItem.fullEventName}
              </div>
              <div className={`text-[10px] mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {hoveredItem.categoryLabel}
              </div>
              {hoveredItem.rawValue && (
                <div className="flex items-center justify-between text-[11px] py-0.5">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Raw Mark</span>
                  <span className="font-mono font-bold">{hoveredItem.rawValue}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-[11px] py-0.5">
                <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Current Rank</span>
                <span
                  className="font-mono font-black"
                  style={{ color: getTierColor(hoveredItem.current, isDark) }}
                >
                  {hoveredItem.current}% ({hoveredItem.rating})
                </span>
              </div>
              {hoveredItem.previous !== undefined && (
                <div className="flex items-center justify-between text-[11px] py-0.5">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Previous</span>
                  <span className="font-mono font-semibold">
                    {hoveredItem.previous}% (
                    {hoveredItem.current - hoveredItem.previous >= 0 ? '+' : ''}
                    {(hoveredItem.current - hoveredItem.previous).toFixed(1)}%)
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-[11px] pt-0.5 mt-0.5 border-t border-slate-500/20">
                <span className="text-amber-500 font-semibold">Personal Best</span>
                <span className="font-mono font-bold text-amber-500">{hoveredItem.best}%</span>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Clean Precision Horizontal Benchmark Bars when < 3 evaluated axes */
        <div
          className={`w-full p-3 rounded-xl border space-y-2.5 ${
            isDark ? 'bg-[#0f1017] border-slate-800' : 'bg-slate-50/70 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-[10px]">
            <span className={`font-black uppercase tracking-wider flex items-center gap-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              <Target className="w-3.5 h-3.5" style={{ color: accentColor }} />
              Linear Benchmark Profile
            </span>
            <span className={`font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Radar polygon forms at 3+ axes
            </span>
          </div>

          <div className="space-y-2.5">
            {chartData.map((d, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-lg border ${
                  isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                  <div className="min-w-0">
                    <div className={`font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {d.fullEventName}
                    </div>
                    <div className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {d.categoryLabel} {d.rawValue ? `· ${d.rawValue}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono">
                    <div
                      className="font-black text-xs"
                      style={{ color: getTierColor(d.current, isDark) }}
                    >
                      {d.current}% ({d.rating})
                    </div>
                    <div className="text-[10px] text-amber-500 font-semibold">PB: {d.best}%</div>
                  </div>
                </div>

                {/* Bar track with PB marker */}
                <div
                  className={`relative h-2 w-full rounded-full overflow-hidden ${
                    isDark ? 'bg-slate-800' : 'bg-slate-100'
                  }`}
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(4, Math.min(100, d.current))}%`,
                      backgroundColor: accentColor,
                    }}
                  />
                  {d.best > d.current && (
                    <div
                      title={`Personal Best: ${d.best}%`}
                      className="absolute top-0 bottom-0 w-0.5 bg-amber-500"
                      style={{ left: `${Math.min(99, d.best)}%` }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sleek Telemetry Strip Below Chart (Un-squeezed full-width series readout) */}
      <div
        className={`grid grid-cols-1 ${
          previousAssessment ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
        } gap-2 text-xs`}
      >
        {/* Current Series */}
        <div
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
            isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/90 border-slate-200/80'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-3.5 h-1 rounded-full shrink-0"
              style={{ backgroundColor: accentColor }}
            />
            <div className="min-w-0">
              <div className={`font-bold text-[11px] leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Current Mean
              </div>
              <div className={`text-[9.5px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {currentAssessment.assessmentDate}
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <span className={`font-mono font-black text-xs ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {avgCurrent.toFixed(0)}%
            </span>
            {avgDelta !== undefined && Math.abs(avgDelta) >= 0.1 && (
              <span
                className={`ml-1 text-[10px] font-mono font-bold ${
                  avgDelta >= 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {avgDelta >= 0 ? '+' : ''}
                {avgDelta.toFixed(0)}%
              </span>
            )}
          </div>
        </div>

        {/* Previous Series */}
        {previousAssessment && (
          <div
            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
              isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50/90 border-slate-200/80'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-3.5 h-0.5 bg-slate-400 rounded-full shrink-0" />
              <div className="min-w-0">
                <div className={`font-bold text-[11px] leading-tight ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                  Previous Mean
                </div>
                <div className={`text-[9.5px] font-mono ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
                  {previousAssessment.assessmentDate}
                </div>
              </div>
            </div>
            <span className={`font-mono font-bold text-xs shrink-0 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {avgPrevious !== undefined ? `${avgPrevious.toFixed(0)}%` : '—'}
            </span>
          </div>
        )}

        {/* All-Time Personal Best */}
        <div
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
            isDark
              ? 'bg-amber-950/20 border-amber-500/25'
              : 'bg-amber-50/60 border-amber-200/80'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-3.5 h-0 border-t-2 border-dashed border-amber-500 shrink-0" />
            <div className="min-w-0">
              <div
                className={`font-bold text-[11px] leading-tight flex items-center gap-1 ${
                  isDark ? 'text-amber-300' : 'text-amber-900'
                }`}
              >
                <Award className="w-3 h-3 text-amber-500 shrink-0" />
                <span>Personal Best</span>
              </div>
              <div className={`text-[9.5px] ${isDark ? 'text-amber-400/70' : 'text-amber-700/80'}`}>
                All-Time Peak Ceiling
              </div>
            </div>
          </div>
          <span
            className={`font-mono font-black text-xs shrink-0 flex items-center gap-0.5 ${
              isDark ? 'text-amber-300' : 'text-amber-800'
            }`}
          >
            <TrendingUp className="w-3 h-3 opacity-70" />
            {avgBest.toFixed(0)}%
          </span>
        </div>
      </div>
    </div>
  );
}
