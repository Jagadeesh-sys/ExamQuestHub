import React, { useState } from 'react';
import {
  Sparkles,
  Loader2,
  AlertCircle,
  BookMarked,
  CheckCircle2,
  XCircle
} from 'lucide-react';
import {
  requestCurrentAffairsBrief,
  getSavedPreferredModel,
  savePreferredModel,
} from '../services/aiEducationService.js';
import AIModelSelector from './AIModelSelector.jsx';
import AISpeakButton from './AISpeakButton.jsx';

export default function AICurrentAffairsCoach({
  headline,
  content,
  topic,
  defaultLanguage = 'en',
}) {
  const [lang, setLang] = useState(defaultLanguage === 'te' ? 'te' : 'en');
  const [selectedModel, setSelectedModel] = useState(() => getSavedPreferredModel());
  const [modelInfo, setModelInfo] = useState({ label: '', latencyMs: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [brief, setBrief] = useState(null);
  const [answers, setAnswers] = useState({});

  const loadBrief = async (targetLang = lang, targetModel = selectedModel) => {
    setLoading(true);
    setError('');
    setAnswers({});
    try {
      const data = await requestCurrentAffairsBrief({
        headline,
        content,
        topic,
        language: targetLang,
        model: targetModel,
      });
      setBrief(data.brief);
      setModelInfo({
        label: data.modelLabel || data.model || '',
        latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : null,
      });
    } catch (err) {
      setError(err?.message || 'Unable to generate exam revision notes.');
    } finally {
      setLoading(false);
    }
  };

  const speakableBrief = brief
    ? [
        ...(Array.isArray(brief.examTakeaways) ? brief.examTakeaways : []),
        brief.staticLink ? `Static Syllabus Connection: ${brief.staticLink}` : '',
      ]
        .filter(Boolean)
        .join('. ')
    : '';

  return (
    <section
      aria-label="AI Exam Revision"
      className="rounded-2xl bg-[#F8FAFC] border border-[#DCE6F3] p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#2468B4]">AI Study Notes &amp; Quiz</span>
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
          <h3 className="font-heading font-bold text-base text-[#12345A]">
            Exam Takeaways &amp; 2 Practice MCQs
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AIModelSelector
            compact
            value={selectedModel}
            onChange={(nextModel) => {
              setSelectedModel(nextModel);
              savePreferredModel(nextModel);
              if (brief) loadBrief(lang, nextModel);
            }}
            label="Select AI Model"
          />

          <div className="flex items-center gap-0.5 bg-white p-0.5 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setLang('en');
                if (brief) loadBrief('en', selectedModel);
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                lang === 'en' ? 'bg-[#12345A] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => {
                setLang('te');
                if (brief) loadBrief('te', selectedModel);
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 telugu-text ${
                lang === 'te' ? 'bg-[#12345A] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              తెలుగు
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => loadBrief(lang, selectedModel)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer min-h-[38px] whitespace-nowrap shrink-0"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{brief ? 'Regenerate' : 'Generate Notes & Quiz'}</span>
          </button>
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-2.5 text-xs text-slate-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2468B4]" />
          <span>Generating notes &amp; MCQs...</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-center justify-between gap-3 text-xs text-rose-800">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadBrief(lang, selectedModel)}
            className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 font-semibold text-rose-700 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {brief && !loading && (
        <div className={`space-y-4 ${lang === 'te' ? 'telugu-text' : ''}`}>
          {Array.isArray(brief.examTakeaways) && brief.examTakeaways.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#12345A]">
                  <BookMarked className="w-4 h-4 text-[#2468B4]" />
                  <span>High-Yield Exam Takeaways</span>
                </div>
                {speakableBrief && <AISpeakButton text={speakableBrief} language={lang} />}
              </div>
              <ul className="space-y-1.5 text-xs sm:text-[13px] text-slate-700">
                {brief.examTakeaways.map((pt, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="font-bold text-[#2468B4]">•</span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              {brief.staticLink && (
                <div className="pt-2 mt-2 border-t border-slate-100 text-xs text-slate-600">
                  <strong className="text-[#12345A]">Static Syllabus Connection: </strong>
                  {brief.staticLink}
                </div>
              )}
            </div>
          )}

          {Array.isArray(brief.practiceMcqs) && brief.practiceMcqs.length > 0 && (
            <div className="space-y-3">
              <h4 className="font-heading font-bold text-xs sm:text-sm text-[#12345A]">
                Quick Self-Test from This Article
              </h4>
              {brief.practiceMcqs.map((mcq, qIdx) => {
                const chosen = answers[qIdx];
                const isAnswered = chosen !== undefined;
                return (
                  <div key={qIdx} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
                    <p className="text-xs sm:text-sm font-bold text-slate-900">
                      Q{qIdx + 1}. {mcq.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(mcq.options || []).slice(0, 4).map((opt, oIdx) => {
                        const isRight = oIdx === mcq.correctIndex;
                        const isSelected = chosen === oIdx;
                        let styleClass = 'bg-[#F8FAFC] border-slate-200 hover:border-[#2468B4] text-slate-800';
                        if (isAnswered) {
                          if (isRight) styleClass = 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold';
                          else if (isSelected) styleClass = 'bg-rose-50 border-rose-400 text-rose-900 font-semibold';
                          else styleClass = 'bg-white border-slate-200 text-slate-500';
                        }
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={isAnswered}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                            className={`text-left px-3 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer min-h-[40px] ${styleClass}`}
                          >
                            <span>
                              <strong className="mr-1.5">{String.fromCharCode(65 + oIdx)}.</strong>
                              {opt}
                            </span>
                            {isAnswered && isRight && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                            {isAnswered && isSelected && !isRight && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    {isAnswered && mcq.explanation && (
                      <p className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5 border border-slate-200/80 leading-relaxed">
                        <strong className="text-slate-800">Explanation: </strong>
                        {mcq.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
