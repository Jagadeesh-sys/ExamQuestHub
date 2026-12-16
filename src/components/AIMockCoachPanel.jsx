import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Target,
  ArrowRight,
  BookOpen
} from 'lucide-react';
import {
  requestMockPerformanceAnalysis,
  getSavedPreferredModel,
  savePreferredModel,
} from '../services/aiEducationService.js';
import AIModelSelector from './AIModelSelector.jsx';
import AISpeakButton from './AISpeakButton.jsx';

export default function AIMockCoachPanel({
  testTitle,
  stats,
  subjects = [],
  topics = [],
}) {
  const [lang, setLang] = useState('en');
  const [selectedModel, setSelectedModel] = useState(() => getSavedPreferredModel());
  const [modelInfo, setModelInfo] = useState({ label: '', latencyMs: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [analysis, setAnalysis] = useState(null);

  const handleAnalyze = async (targetLang = lang, targetModel = selectedModel) => {
    setLoading(true);
    setError('');
    try {
      const data = await requestMockPerformanceAnalysis({
        testTitle,
        stats,
        subjects,
        topics,
        language: targetLang,
        model: targetModel,
      });
      setAnalysis(data.analysis);
      setModelInfo({
        label: data.modelLabel || data.model || '',
        latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : null,
      });
    } catch (err) {
      setError(err?.message || 'Unable to generate AI performance coaching.');
    } finally {
      setLoading(false);
    }
  };

  const speakableSummary = analysis
    ? [
        analysis.summary || '',
        ...(Array.isArray(analysis.nextSteps) ? analysis.nextSteps : []),
      ]
        .filter(Boolean)
        .join('. ')
    : '';

  return (
    <section
      aria-label="AI Performance Coach"
      className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E3EAF2] space-y-4 text-left"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#2468B4]">AI Study Coach</span>
            {modelInfo.label && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-600">
                  {modelInfo.label}
                  {modelInfo.latencyMs ? ` · ${(modelInfo.latencyMs / 1000).toFixed(1)}s` : ''}
                </span>
              </>
            )}
          </div>
          <h3 className="font-heading text-base sm:text-lg font-bold text-[#12345A]">
            Weak-Area Study Plan
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AIModelSelector
            compact
            value={selectedModel}
            onChange={(nextModel) => {
              setSelectedModel(nextModel);
              savePreferredModel(nextModel);
              if (analysis) handleAnalyze(lang, nextModel);
            }}
            label="Select AI Coach Model"
          />

          <div className="flex items-center gap-0.5 bg-[#F4F7FB] p-0.5 rounded-lg border border-slate-200/70">
            <button
              type="button"
              onClick={() => {
                setLang('en');
                if (analysis) handleAnalyze('en', selectedModel);
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                lang === 'en' ? 'bg-white text-[#12345A] shadow-2xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => {
                setLang('te');
                if (analysis) handleAnalyze('te', selectedModel);
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 telugu-text ${
                lang === 'te' ? 'bg-white text-[#12345A] shadow-2xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              తెలుగు
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => handleAnalyze(lang, selectedModel)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer min-h-[38px] whitespace-nowrap shrink-0"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{analysis ? 'Refresh' : 'Analyze Attempt'}</span>
          </button>
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2468B4] shrink-0" />
          <span>Analyzing topic accuracy...</span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-center justify-between gap-3 text-xs text-rose-800">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => handleAnalyze(lang, selectedModel)}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {analysis && !loading && (
        <div className={`space-y-4 pt-1 ${lang === 'te' ? 'telugu-text' : ''}`}>
          {analysis.summary && (
            <div className="rounded-2xl bg-[#F8FAFC] border border-[#DCE6F3] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#2468B4]">
                  Score Diagnosis
                </span>
                {speakableSummary && <AISpeakButton text={speakableSummary} language={lang} />}
              </div>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{analysis.summary}</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Strengths */}
            {Array.isArray(analysis.strengths) && analysis.strengths.length > 0 && (
              <div className="rounded-2xl bg-emerald-50/50 border border-emerald-200/80 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Strong Areas</span>
                </div>
                <ul className="space-y-1.5 text-xs text-emerald-950">
                  {analysis.strengths.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <span className="font-bold text-emerald-700">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Next 48-Hour Actions */}
            {Array.isArray(analysis.nextSteps) && analysis.nextSteps.length > 0 && (
              <div className="rounded-2xl bg-[#F6F8FC] border border-slate-200 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#12345A]">
                  <BookOpen className="w-4 h-4 text-[#2468B4] shrink-0" />
                  <span>48-Hour Action Plan</span>
                </div>
                <ol className="space-y-1.5 text-xs text-slate-700">
                  {analysis.nextSteps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <span className="font-mono tabular-nums font-bold text-[#12345A]">{idx + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          {/* Priority Weak Topics */}
          {Array.isArray(analysis.priorityFocus) && analysis.priorityFocus.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#12345A]">
                <Target className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Priority Topics to Strengthen</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {analysis.priorityFocus.map((focus, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <h4 className="font-heading font-bold text-xs sm:text-sm text-[#12345A]">
                        {focus.topic}
                      </h4>
                      <p className="text-[11.5px] text-slate-600 leading-relaxed">
                        {focus.reason}
                      </p>
                      <p className="text-[11.5px] font-medium text-slate-800 leading-relaxed pt-1 border-t border-slate-100">
                        {focus.drillTip}
                      </p>
                    </div>
                    <Link
                      to={`/ai-tutor?topic=${encodeURIComponent(focus.topic || '')}`}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2468B4] hover:text-[#12345A] transition-colors"
                    >
                      <span>Drill in AI Tutor</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
