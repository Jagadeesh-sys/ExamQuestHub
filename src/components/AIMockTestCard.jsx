import React, { useState } from 'react';
import {
  Play,
  SlidersHorizontal,
  RotateCw,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Award,
  Layers,
  ShieldCheck,
} from 'lucide-react';

const SOURCE_LABELS = {
  VERIFIED_PYQ: { label: 'Verified PYQs', tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  PYQ_PATTERN: { label: 'PYQ-Pattern', tone: 'text-blue-700 bg-blue-50 border-blue-200' },
  EXPECTED_QUESTION: { label: 'Expected', tone: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
  CONCEPT_PRACTICE: { label: 'Concept Practice', tone: 'text-slate-700 bg-slate-100 border-slate-200' },
};

const LANG_LABELS = {
  en: 'English',
  te: 'తెలుగు',
  bilingual: 'EN + తెలుగు',
};

export default function AIMockTestCard({
  mockTest,
  onStartTest,
  onCustomizeTest,
  onRegenerateTest,
  disabled = false,
}) {
  const [showDistribution, setShowDistribution] = useState(false);
  if (!mockTest) return null;

  const qCount = Number(mockTest.questionsCount || mockTest.questions?.length || 0);
  const totalMarks = Number(mockTest.totalMarks || qCount);
  const timeMinutes = Number(mockTest.timeMinutes || 30);
  const neg = Number(mockTest.negativeMarking ?? 0);
  const sections = Array.isArray(mockTest.sections) ? mockTest.sections : [];
  const sourceBreakdown = mockTest.sourceBreakdown || {};
  const activeSources = Object.entries(sourceBreakdown).filter(([, count]) => Number(count) > 0);
  const isVerifiedPattern = mockTest.verificationStatus !== 'unverified';

  return (
    <div className="rounded-2xl border border-[#C7DAFA] bg-gradient-to-b from-[#FFFFFF] to-[#F5F9FF] shadow-[0_8px_24px_rgba(37,99,235,0.08)] overflow-hidden">
      {/* Header strip */}
      <div className="bg-[#12345A] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-4 h-4 text-[#F2BE4F] shrink-0" />
          <span className="text-xs font-bold tracking-wide truncate">
            {mockTest.examName || 'Competitive Exam'}
            {mockTest.stageName ? ` · ${mockTest.stageName}` : ''}
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md ${
            isVerifiedPattern
              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
              : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
          }`}
        >
          {isVerifiedPattern ? (
            <>
              <CheckCircle2 className="w-3 h-3" />
              <span>Official Pattern</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-3 h-3" />
              <span>Custom Pattern</span>
            </>
          )}
        </span>
      </div>

      {/* Main summary body */}
      <div className="p-4 space-y-3.5">
        <div>
          <h3 className="font-heading font-bold text-[15px] sm:text-base text-[#0F172A] leading-snug">
            {mockTest.title || `${mockTest.examName} Mock Test`}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Level: <span className="font-semibold text-slate-800">{mockTest.examLevel || 'Standard'}</span>
            {' · '}Difficulty: <span className="font-semibold text-slate-800">{mockTest.difficulty || 'Moderate'}</span>
            {' · '}Language: <span className="font-semibold text-slate-800">{LANG_LABELS[mockTest.language] || 'English'}</span>
          </p>
        </div>

        {/* Key metrics grid */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-white border border-[#DCE6F5] px-3 py-2">
            <div className="text-[10.5px] font-medium text-slate-500 flex items-center gap-1">
              <Layers className="w-3 h-3 text-[#2563EB]" />
              <span>Questions</span>
            </div>
            <div className="text-sm sm:text-base font-extrabold text-[#0F172A] tabular-nums mt-0.5">
              {qCount}
            </div>
          </div>

          <div className="rounded-xl bg-white border border-[#DCE6F5] px-3 py-2">
            <div className="text-[10.5px] font-medium text-slate-500 flex items-center gap-1">
              <Award className="w-3 h-3 text-[#2563EB]" />
              <span>Marks</span>
            </div>
            <div className="text-sm sm:text-base font-extrabold text-[#0F172A] tabular-nums mt-0.5">
              {totalMarks}{' '}
              <span className="text-[10.5px] font-medium text-slate-500">
                ({neg > 0 ? `-${neg}` : 'No -ve'})
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-white border border-[#DCE6F5] px-3 py-2">
            <div className="text-[10.5px] font-medium text-slate-500 flex items-center gap-1">
              <Clock className="w-3 h-3 text-[#2563EB]" />
              <span>Duration</span>
            </div>
            <div className="text-sm sm:text-base font-extrabold text-[#0F172A] tabular-nums mt-0.5">
              {timeMinutes} min
            </div>
          </div>
        </div>

        {/* Source Provenance Bar */}
        {activeSources.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeSources.map(([srcKey, count]) => {
              const info = SOURCE_LABELS[srcKey] || { label: srcKey, tone: 'text-slate-700 bg-slate-100 border-slate-200' };
              return (
                <span
                  key={srcKey}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${info.tone}`}
                >
                  <span>{info.label}:</span>
                  <span>{count}</span>
                </span>
              );
            })}
          </div>
        )}

        {/* Collapsible Section Distribution */}
        {sections.length > 0 && (
          <div className="border-t border-[#E2ECFA] pt-2">
            <button
              type="button"
              onClick={() => setShowDistribution((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-semibold text-[#1E3A8A] hover:text-[#2563EB] py-1 cursor-pointer"
            >
              <span>Subject Distribution ({sections.length} {sections.length === 1 ? 'Section' : 'Sections'})</span>
              {showDistribution ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showDistribution && (
              <div className="mt-2 space-y-1.5">
                {sections.map((sec, idx) => (
                  <div
                    key={sec.id || idx}
                    className="flex items-center justify-between text-xs bg-white border border-[#E5EEFB] rounded-lg px-2.5 py-1.5"
                  >
                    <span className="font-medium text-slate-800 truncate pr-2">{sec.name}</span>
                    <span className="font-bold text-[#12345A] tabular-nums shrink-0">
                      {sec.count} Qs
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onStartTest?.(mockTest)}
            className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs sm:text-[13px] font-bold shadow-xs transition-colors cursor-pointer min-h-[44px]"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>Start Mock Test</span>
          </button>

          {onCustomizeTest && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onCustomizeTest(mockTest)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#C7DAFA] bg-white hover:bg-[#EFF5FF] disabled:opacity-50 text-[#12345A] text-xs font-semibold transition-colors cursor-pointer min-h-[44px]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Customize Test</span>
            </button>
          )}

          {onRegenerateTest && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onRegenerateTest(mockTest)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#C7DAFA] bg-white hover:bg-[#EFF5FF] disabled:opacity-50 text-[#12345A] text-xs font-semibold transition-colors cursor-pointer min-h-[44px]"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Regenerate</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
