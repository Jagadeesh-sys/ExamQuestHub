import React, { useState, useMemo, useEffect } from 'react';
import { X, Sparkles, SlidersHorizontal, CheckCircle2, AlertTriangle } from 'lucide-react';
import { EXAM_HIERARCHY, mergeHierarchyWithCustom } from '../constants/examHierarchy.js';
import { getCustomExamHierarchyFromStorage } from '../services/aiMockTestService.js';

const MOCK_TYPE_OPTIONS = [
  { id: 'full_length', label: 'Full-Length Pattern Mock (Mixed PYQ + Expected)' },
  { id: 'pyq_mix', label: 'Previous-Year Papers & Trends (PYQ Heavy)' },
  { id: 'expected', label: 'Most Expected Exam Questions' },
  { id: 'topic_practice', label: 'Subject / Topic Focus Practice' },
  { id: 'weak_topic', label: 'Adaptive Weak-Topics Improvement Test' },
  { id: 'current_affairs', label: 'Daily Current Affairs Exam Quiz' },
];

export default function AIMockConfigModal({
  open,
  initialBlueprint = null,
  defaultLanguage = 'en',
  onClose,
  onConfirmGenerate,
}) {
  const catalog = useMemo(
    () => mergeHierarchyWithCustom(EXAM_HIERARCHY, getCustomExamHierarchyFromStorage()),
    [open]
  );

  const [examId, setExamId] = useState(initialBlueprint?.examId || catalog[0]?.examId || 'rrb-ntpc');
  const [stageId, setStageId] = useState(initialBlueprint?.stageId || '');
  const [mockType, setMockType] = useState(initialBlueprint?.mockType || 'full_length');
  const [questionCount, setQuestionCount] = useState(initialBlueprint?.questionCount || 30);
  const [difficulty, setDifficulty] = useState(initialBlueprint?.difficulty || 'Moderate');
  const [language, setLanguage] = useState(initialBlueprint?.language || defaultLanguage || 'en');
  const [durationMinutes, setDurationMinutes] = useState(initialBlueprint?.durationMinutes || 30);
  const [topicFocus, setTopicFocus] = useState(initialBlueprint?.topicName || '');

  useEffect(() => {
    if (!open) return;
    const initExamId =
      initialBlueprint?.examId && catalog.some((e) => e.examId === initialBlueprint.examId)
        ? initialBlueprint.examId
        : catalog[0]?.examId || 'rrb-ntpc';
    const examObj = catalog.find((e) => e.examId === initExamId);
    const stages = examObj?.stages || [];
    const initStageId =
      initialBlueprint?.stageId && stages.some((s) => s.stageId === initialBlueprint.stageId)
        ? initialBlueprint.stageId
        : stages[0]?.stageId || '';

    setExamId(initExamId);
    setStageId(initStageId);
    setMockType(initialBlueprint?.mockType || 'full_length');
    setQuestionCount(Number(initialBlueprint?.questionCount || stages[0]?.totalQuestions || 30));
    setDifficulty(initialBlueprint?.difficulty || 'Moderate');
    setLanguage(initialBlueprint?.language || defaultLanguage || 'en');
    setDurationMinutes(Number(initialBlueprint?.durationMinutes || stages[0]?.durationMinutes || 30));
    setTopicFocus(initialBlueprint?.topicName || '');
  }, [open, initialBlueprint, catalog, defaultLanguage]);

  if (!open) return null;

  const selectedExam = catalog.find((e) => e.examId === examId) || catalog[0];
  const stages = selectedExam?.stages || [];
  const selectedStage = stages.find((s) => s.stageId === stageId) || stages[0];

  const handleExamChange = (nextExamId) => {
    setExamId(nextExamId);
    const nextExam = catalog.find((e) => e.examId === nextExamId);
    const nextStage = nextExam?.stages?.[0];
    setStageId(nextStage?.stageId || '');
    if (nextStage) {
      setQuestionCount(Math.min(100, Number(nextStage.totalQuestions || 30)));
      setDurationMinutes(Number(nextStage.durationMinutes || 30));
    }
  };

  const handleStageChange = (nextStageId) => {
    setStageId(nextStageId);
    const st = stages.find((s) => s.stageId === nextStageId);
    if (st) {
      setQuestionCount(Math.min(100, Number(st.totalQuestions || questionCount)));
      setDurationMinutes(Number(st.durationMinutes || durationMinutes));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const clampedCount = Math.max(5, Math.min(150, Number(questionCount || 25)));
    const clampedDuration = Math.max(5, Math.min(180, Number(durationMinutes || clampedCount)));

    const rawSections = Array.isArray(selectedStage?.sections) ? selectedStage.sections : [];
    let sectionsPlan = [];

    if (topicFocus.trim()) {
      sectionsPlan = [
        {
          id: 'custom-topic-section',
          name: topicFocus.trim(),
          subjectIds: selectedStage?.sections?.[0]?.subjectIds || ['general-knowledge', 'quantitative-aptitude', 'reasoning'],
          topicName: topicFocus.trim(),
          count: clampedCount,
          marksPerQuestion: selectedStage?.marksPerQuestion ?? 1,
          negativeMarking: selectedStage?.negativeMarking ?? 0.25,
        },
      ];
    } else if (rawSections.length > 0) {
      const baseTotal = rawSections.reduce((s, r) => s + (r.questionCount || 0), 0) || clampedCount;
      let assigned = 0;
      sectionsPlan = rawSections.map((sec, idx) => {
        const share =
          idx === rawSections.length - 1
            ? Math.max(1, clampedCount - assigned)
            : Math.max(1, Math.round(((sec.questionCount || 1) / baseTotal) * clampedCount));
        assigned += share;
        return {
          id: sec.id,
          name: sec.name,
          subjectIds: sec.subjectIds || ['general-knowledge'],
          topicIds: sec.topicIds || [],
          count: share,
          marksPerQuestion: sec.marksPerQuestion ?? selectedStage?.marksPerQuestion ?? 1,
          negativeMarking: sec.negativeMarking ?? selectedStage?.negativeMarking ?? 0.25,
        };
      });
    }

    const blueprint = {
      examId: selectedExam?.examId || 'general-competitive',
      examName: selectedExam?.shortName || selectedExam?.name || 'Competitive Exam',
      examFullName: selectedExam?.name || 'Competitive Examination',
      agency: selectedExam?.agency || 'EQH',
      stageId: selectedStage?.stageId || null,
      stageName: selectedStage?.shortName || selectedStage?.name || 'Mock Test',
      examLevel: selectedStage?.examLevel || 'Graduate / General',
      verificationStatus: selectedStage?.verificationStatus || selectedExam?.verificationStatus || 'verified',
      mockType,
      questionCount: clampedCount,
      durationMinutes: clampedDuration,
      marksPerQuestion: selectedStage?.marksPerQuestion ?? 1,
      negativeMarking: selectedStage?.negativeMarking ?? 0.25,
      totalMarks: Math.round(clampedCount * (selectedStage?.marksPerQuestion ?? 1) * 100) / 100,
      difficulty,
      language,
      topicName: topicFocus.trim(),
      subjectIds: sectionsPlan.flatMap((s) => s.subjectIds || []),
      sectionsPlan,
      originalPrompt: `Generate ${clampedCount} ${difficulty} ${mockType.replace('_', ' ')} questions for ${selectedExam?.shortName} ${selectedStage?.shortName || ''}${topicFocus.trim() ? ` on ${topicFocus.trim()}` : ''}`,
    };

    onConfirmGenerate?.(blueprint);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white rounded-3xl border border-[#DCE6F5] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="bg-[#12345A] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#F2BE4F]" />
            <h2 className="font-heading font-bold text-base">Configure AI Mock Test</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close configuration modal"
            className="p-1.5 rounded-lg hover:bg-white/10 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-slate-700">
              Examination
              <select
                value={examId}
                onChange={(e) => handleExamChange(e.target.value)}
                className="mt-1 w-full bg-[#F8FAFC] border border-[#DCE6F5] rounded-xl px-3 py-2.5 text-xs font-semibold text-[#0F172A] min-h-[44px]"
              >
                {catalog.map((ex) => (
                  <option key={ex.examId} value={ex.examId}>
                    {ex.agency} · {ex.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Stage / Tier
              <select
                value={stageId}
                onChange={(e) => handleStageChange(e.target.value)}
                className="mt-1 w-full bg-[#F8FAFC] border border-[#DCE6F5] rounded-xl px-3 py-2.5 text-xs font-semibold text-[#0F172A] min-h-[44px]"
              >
                {stages.map((st) => (
                  <option key={st.stageId} value={st.stageId}>
                    {st.name} ({st.totalQuestions} Qs)
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="rounded-xl bg-[#F4F8FF] border border-[#DCE6F5] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 font-medium text-[#12345A]">
              {selectedStage?.verificationStatus === 'unverified' ? (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Custom / Unverified Pattern</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Official Pattern: {selectedStage?.totalQuestions || 100} Qs · {selectedStage?.totalMarks || 100} Marks · {selectedStage?.durationMinutes || 90} min · -{selectedStage?.negativeMarking ?? 0.25}/wrong
                  </span>
                </>
              )}
            </span>
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Mock Test Strategy
            <select
              value={mockType}
              onChange={(e) => setMockType(e.target.value)}
              className="mt-1 w-full bg-[#F8FAFC] border border-[#DCE6F5] rounded-xl px-3 py-2.5 text-xs font-semibold text-[#0F172A] min-h-[44px]"
            >
              {MOCK_TYPE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="block text-xs font-semibold text-slate-700">
              Questions (5–150)
              <input
                type="number"
                min={5}
                max={150}
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
                className="mt-1 w-full bg-[#F8FAFC] border border-[#DCE6F5] rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] tabular-nums min-h-[44px]"
              />
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Duration (min)
              <input
                type="number"
                min={5}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="mt-1 w-full bg-[#F8FAFC] border border-[#DCE6F5] rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] tabular-nums min-h-[44px]"
              />
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Difficulty
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="mt-1 w-full bg-[#F8FAFC] border border-[#DCE6F5] rounded-xl px-2.5 py-2 text-xs font-semibold text-[#0F172A] min-h-[44px]"
              >
                <option value="Easy">Easy</option>
                <option value="Moderate">Moderate</option>
                <option value="Difficult">Difficult</option>
                <option value="Mixed">Mixed</option>
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Language
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="mt-1 w-full bg-[#F8FAFC] border border-[#DCE6F5] rounded-xl px-2.5 py-2 text-xs font-semibold text-[#0F172A] min-h-[44px]"
              >
                <option value="en">English</option>
                <option value="te">Telugu (తెలుగు)</option>
                <option value="bilingual">EN + Telugu</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Focus Subject or Topic (optional — leave blank for full syllabus pattern)
            <input
              type="text"
              value={topicFocus}
              onChange={(e) => setTopicFocus(e.target.value)}
              placeholder="e.g., Syllogism, Indian Polity, Operating Systems, Data Interpretation"
              className="mt-1 w-full bg-[#F8FAFC] border border-[#DCE6F5] rounded-xl px-3 py-2.5 text-xs text-[#0F172A] min-h-[44px]"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#DCE6F5] text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer min-h-[44px]"
            >
              <Sparkles className="w-4 h-4" />
              <span>Generate Mock Test</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
