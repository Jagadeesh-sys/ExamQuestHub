import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Loader2,
  ArrowUp,
  Square,
  AlertCircle,
  ChevronUp,
  Zap,
  HelpCircle,
  Copy,
  Check,
} from 'lucide-react';
import {
  streamQuestionExplanation,
  getSavedPreferredModel,
  savePreferredModel,
} from '../services/aiEducationService.js';
import AIModelSelector from './AIModelSelector.jsx';
import AISpeakButton from './AISpeakButton.jsx';
import AIMarkdownMessage from './AIMarkdownMessage.jsx';

export default function AIQuestionTutor({
  questionText,
  options = [],
  correctAnswer = '',
  userAnswer = '',
  subject = '',
  topic = '',
  examName = '',
  existingExplanation = '',
  defaultLanguage = 'en',
  compact = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [lang, setLang] = useState(defaultLanguage === 'te' ? 'te' : 'en');
  const [selectedModel, setSelectedModel] = useState(() => getSavedPreferredModel());
  const [activeModelInfo, setActiveModelInfo] = useState({ label: '', latencyMs: null });
  const [loading, setLoading] = useState(false);
  const [streamingFollowUp, setStreamingFollowUp] = useState(false);
  const [error, setError] = useState('');
  const [explanation, setExplanation] = useState('');
  const [copied, setCopied] = useState(false);
  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpHistory, setFollowUpHistory] = useState([]);
  const abortRef = useRef(null);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const stopGeneration = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setLoading(false);
    setStreamingFollowUp(false);
  };

  const fetchAiExplanation = async ({
    targetLang = lang,
    targetModel = selectedModel,
    customFollowUp = '',
  } = {}) => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setIsOpen(true);
    setError('');

    if (customFollowUp) {
      setStreamingFollowUp(true);
      const entryIdx = followUpHistory.length;
      setFollowUpHistory((prev) => [
        ...prev,
        { question: customFollowUp, answer: '', isStreaming: true },
      ]);
      setFollowUpInput('');

      try {
        await streamQuestionExplanation({
          questionText,
          options,
          correctAnswer,
          userAnswer,
          subject,
          topic,
          examName,
          existingExplanation,
          language: targetLang,
          model: targetModel,
          followUpPrompt: customFollowUp,
          signal: controller.signal,
          onMeta: (meta) => {
            setActiveModelInfo((prev) => ({
              ...prev,
              label: meta.modelLabel || meta.modelId || prev.label,
            }));
          },
          onReset: () => {
            setFollowUpHistory((prev) =>
              prev.map((item, idx) =>
                idx === entryIdx ? { ...item, answer: '', isStreaming: true } : item
              )
            );
          },
          onDelta: (_chunk, accumulated) => {
            setFollowUpHistory((prev) =>
              prev.map((item, idx) =>
                idx === entryIdx ? { ...item, answer: accumulated, isStreaming: true } : item
              )
            );
          },
          onDone: (doneMeta, finalText) => {
            setActiveModelInfo({
              label: doneMeta.modelLabel || doneMeta.model || '',
              latencyMs: typeof doneMeta.latencyMs === 'number' ? doneMeta.latencyMs : null,
            });
            setFollowUpHistory((prev) =>
              prev.map((item, idx) =>
                idx === entryIdx ? { ...item, answer: finalText || item.answer, isStreaming: false } : item
              )
            );
          },
        });
      } catch (err) {
        if (err?.name !== 'AbortError') {
          setError(err?.message || 'Could not load follow-up answer.');
          setFollowUpHistory((prev) => prev.filter((_, idx) => idx !== entryIdx));
        }
      } finally {
        setStreamingFollowUp(false);
        setFollowUpHistory((prev) =>
          prev.map((item) => (item.isStreaming ? { ...item, isStreaming: false } : item))
        );
      }
      return;
    }

    setLoading(true);
    setExplanation('');

    try {
      await streamQuestionExplanation({
        questionText,
        options,
        correctAnswer,
        userAnswer,
        subject,
        topic,
        examName,
        existingExplanation,
        language: targetLang,
        model: targetModel,
        signal: controller.signal,
        onMeta: (meta) => {
          setActiveModelInfo((prev) => ({
            ...prev,
            label: meta.modelLabel || meta.modelId || prev.label,
          }));
        },
        onReset: () => {
          setExplanation('');
        },
        onDelta: (_chunk, accumulated) => {
          setExplanation(accumulated);
        },
        onDone: (doneMeta, finalText) => {
          setExplanation((prev) => finalText || prev);
          setActiveModelInfo({
            label: doneMeta.modelLabel || doneMeta.model || '',
            latencyMs: typeof doneMeta.latencyMs === 'number' ? doneMeta.latencyMs : null,
          });
        },
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setError(err?.message || 'Could not load AI explanation right now.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleToggleOpen = () => {
    if (!isOpen) {
      setIsOpen(true);
      if (!explanation && !loading) {
        fetchAiExplanation({ targetLang: lang, targetModel: selectedModel });
      }
    } else {
      setIsOpen(false);
    }
  };

  const handleLanguageSwitch = (nextLang) => {
    setLang(nextLang);
    fetchAiExplanation({ targetLang: nextLang, targetModel: selectedModel });
  };

  const handleModelSwitch = (nextModel) => {
    setSelectedModel(nextModel);
    savePreferredModel(nextModel);
    if (isOpen) {
      fetchAiExplanation({ targetLang: lang, targetModel: nextModel });
    }
  };

  const handleFollowUpSubmit = (e) => {
    e.preventDefault();
    const trimmed = followUpInput.trim();
    if (!trimmed || loading || streamingFollowUp) return;
    fetchAiExplanation({ targetLang: lang, targetModel: selectedModel, customFollowUp: trimmed });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(explanation);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className={compact ? 'pt-2' : 'pt-2.5'}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleToggleOpen}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer min-h-[38px] whitespace-nowrap shrink-0 ${
            isOpen
              ? 'bg-[#12345A] text-white border-[#12345A]'
              : 'bg-[#F8FAFC] hover:bg-[#EAF3FF] text-[#12345A] border-[#D5E2F2]'
          }`}
        >
          {isOpen ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Hide AI Tutor</span>
            </>
          ) : (
            <>
              <img
                src="/assets/aistudio/be5adc4b28823e5b74b7a7f5c219df21d8ed0d00b920db3391c4ae186c71fbea_f6553622.png"
                alt="AI Tutor"
                className="w-4 h-4 object-contain shrink-0 rounded-sm"
              />
              <span>Explain with AI</span>
            </>
          )}
        </button>

        {!isOpen && (
          <button
            type="button"
            onClick={() => {
              const target = defaultLanguage === 'te' ? 'te' : lang;
              fetchAiExplanation({
                targetLang: target,
                targetModel: selectedModel,
                customFollowUp: '',
              });
            }}
            className="text-[11px] font-medium text-slate-500 hover:text-[#12345A] underline-offset-2 hover:underline cursor-pointer"
          >
            Shortcut &amp; Elimination
          </button>
        )}
      </div>

      {isOpen && (
        <div className="mt-3 rounded-2xl bg-white border border-[#DCE6F3] p-4 sm:p-5 space-y-3.5">
          {/* Sleek Minimal Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <img
                src="/assets/aistudio/be5adc4b28823e5b74b7a7f5c219df21d8ed0d00b920db3391c4ae186c71fbea_f6553622.png"
                alt="AI Tutor"
                className="w-4 h-4 object-contain shrink-0 rounded-sm"
              />
              <span className="font-heading font-bold text-[#12345A]">AI Mentor</span>
              {activeModelInfo.label && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="text-[11px] text-slate-500">
                    {activeModelInfo.label}
                    {activeModelInfo.latencyMs ? ` · ${(activeModelInfo.latencyMs / 1000).toFixed(1)}s` : ''}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <AIModelSelector
                compact
                value={selectedModel}
                onChange={handleModelSwitch}
                label="AI Model"
              />

              <div className="flex items-center gap-0.5 bg-[#F4F7FB] p-0.5 rounded-lg border border-slate-200/70">
                <button
                  type="button"
                  onClick={() => handleLanguageSwitch('en')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    lang === 'en' ? 'bg-white text-[#12345A] shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => handleLanguageSwitch('te')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap telugu-text ${
                    lang === 'te' ? 'bg-white text-[#12345A] shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  తెలుగు
                </button>
              </div>
            </div>
          </div>

          {loading && !explanation && (
            <div className="flex items-center justify-between gap-2 py-3 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2468B4] shrink-0" />
                <span>Generating explanation...</span>
              </div>
              <button
                type="button"
                onClick={stopGeneration}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 hover:text-[#12345A] cursor-pointer"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Stop</span>
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-center justify-between gap-3 text-xs text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchAiExplanation({ targetLang: lang, targetModel: selectedModel })}
                className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {explanation && (
            <AIMarkdownMessage
              text={explanation}
              isStreaming={loading}
              className={lang === 'te' ? 'telugu-text' : ''}
            />
          )}

          {explanation && !loading && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={streamingFollowUp}
                  onClick={() =>
                    fetchAiExplanation({
                      targetLang: lang,
                      targetModel: selectedModel,
                      customFollowUp: 'Give me the fastest 20-second shortcut or elimination trick for this question.',
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-slate-200 hover:border-[#2468B4] text-[11px] font-semibold text-slate-700 hover:text-[#12345A] cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-3 h-3 text-amber-600" />
                  <span>20s Shortcut</span>
                </button>
                <button
                  type="button"
                  disabled={streamingFollowUp}
                  onClick={() =>
                    fetchAiExplanation({
                      targetLang: lang,
                      targetModel: selectedModel,
                      customFollowUp: 'Give me one similar practice question with step-by-step answer.',
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-slate-200 hover:border-[#2468B4] text-[11px] font-semibold text-slate-700 hover:text-[#12345A] cursor-pointer whitespace-nowrap"
                >
                  <HelpCircle className="w-3 h-3 text-[#2468B4]" />
                  <span>Similar Question</span>
                </button>
                <button
                  type="button"
                  disabled={streamingFollowUp}
                  onClick={() =>
                    fetchAiExplanation({
                      targetLang: lang,
                      targetModel: selectedModel,
                      customFollowUp: 'Teach the full topic behind this question with key formulas, rules, and 2 extra solved examples.',
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-slate-200 hover:border-[#2468B4] text-[11px] font-semibold text-slate-700 hover:text-[#12345A] cursor-pointer whitespace-nowrap"
                >
                  <span>Full Topic Notes</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-[#F8FAFC] text-slate-600 text-[11px] font-medium cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <AISpeakButton text={explanation} language={lang} />
              </div>
            </div>
          )}

          {followUpHistory.length > 0 && (
            <div className="space-y-2.5 pt-1">
              {followUpHistory.map((item, idx) => (
                <div key={idx} className="bg-[#F8FAFC] rounded-xl border border-[#E3EAF2] p-3.5 space-y-2">
                  <div className="text-[11px] font-bold text-[#12345A]">{item.question}</div>
                  {item.answer ? (
                    <AIMarkdownMessage
                      text={item.answer}
                      isStreaming={Boolean(item.isStreaming)}
                      className={lang === 'te' ? 'telugu-text' : ''}
                    />
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2468B4]" />
                      <span>Thinking...</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={handleFollowUpSubmit}
            className="flex items-center gap-2 bg-[#F8FAFC] border border-[#DCE6F3] focus-within:border-[#2468B4] focus-within:bg-white rounded-xl px-3 py-1.5 transition-colors"
          >
            <input
              type="text"
              value={followUpInput}
              onChange={(e) => setFollowUpInput(e.target.value)}
              placeholder={
                lang === 'te' ? 'మీ సందేహాన్ని అడగండి...' : 'Ask a follow-up question...'
              }
              className="flex-1 min-w-0 py-1 text-xs bg-transparent focus:outline-hidden text-slate-800 placeholder-slate-400"
            />
            {streamingFollowUp ? (
              <button
                type="button"
                onClick={stopGeneration}
                aria-label="Stop"
                className="w-8 h-8 rounded-lg bg-[#12345A] text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={loading || !followUpInput.trim()}
                aria-label="Ask follow-up"
                className="w-8 h-8 rounded-lg bg-white border border-[#2468B4]/35 hover:border-[#2468B4] disabled:opacity-35 flex items-center justify-center shrink-0 cursor-pointer p-0.5 overflow-hidden"
              >
                <img
                  src="/assets/aistudio/be5adc4b28823e5b74b7a7f5c219df21d8ed0d00b920db3391c4ae186c71fbea_f6553622.png"
                  alt="Send"
                  className="w-full h-full object-contain"
                />
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
