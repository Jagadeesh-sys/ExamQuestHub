import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BrainCircuit,
  CheckCircle2,
  XCircle,
  Globe,
  Eye,
  Trash2,
  Edit2,
  Save,
  RefreshCw,
  BarChart3,
  Sliders,
  AlertTriangle,
  Sparkles,
  Play,
  Loader2,
  ShieldCheck,
  X
} from 'lucide-react';
import {
  fetchAllAIMockTestsForAdmin,
  saveAIMockTest,
  syncAIMockTestToFirestore,
  deleteAIMockTest
} from '../../services/aiMockTestService.js';
import {
  fetchPyqWeightageReport,
  fetchAIMockAdminMetrics,
  updateAIMockAdminSettings
} from '../../services/aiEducationService.js';
import { validateGeneratedQuestion } from '../../../shared/aiMockValidator.js';
import { isFirebaseConfigured } from '../../firebase/config.js';

const WEIGHTAGE_EXAMS = [
  { id: 'all', label: 'All Indexed PYQ Archives' },
  { id: 'rrb-ntpc', label: 'RRB NTPC' },
  { id: 'rrb-group-d', label: 'RRB Group D' },
  { id: 'ssc-cgl', label: 'SSC CGL' },
  { id: 'ssc-chsl', label: 'SSC CHSL' },
  { id: 'appsc-group-2', label: 'APPSC Group 2' }
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export default function AdminAIMockTestsTab({ onNotify }) {
  const [sectionView, setSectionView] = useState('tests'); // tests | weightage | metrics
  const [tests, setTests] = useState([]);
  const [loadingTests, setLoadingTests] = useState(true);
  const [selectedTest, setSelectedTest] = useState(null);
  const [editingQuestionIdx, setEditingQuestionIdx] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [savingTestId, setSavingTestId] = useState(null);

  // PYQ Weightage Explorer
  const [weightageExamId, setWeightageExamId] = useState('all');
  const [weightageReport, setWeightageReport] = useState(null);
  const [loadingWeightage, setLoadingWeightage] = useState(false);

  // Engine Telemetry & Settings
  const [metricsData, setMetricsData] = useState(null);
  const [settingsForm, setSettingsForm] = useState({
    rateLimitPerHour: 25,
    maxQuestionsPerTest: 150,
    batchSize: 10,
    enableAiVerificationPass: true
  });
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadTests = useCallback(async () => {
    setLoadingTests(true);
    try {
      const list = await fetchAllAIMockTestsForAdmin();
      setTests(Array.isArray(list) ? list : []);
    } catch (err) {
      onNotify?.(err?.message || 'Failed to load AI-generated mock tests.', 'error');
    } finally {
      setLoadingTests(false);
    }
  }, [onNotify]);

  const loadWeightage = useCallback(
    async (examId) => {
      setLoadingWeightage(true);
      try {
        const data = await fetchPyqWeightageReport(examId);
        setWeightageReport(data);
      } catch (err) {
        onNotify?.(err?.message || 'Failed to load PYQ weightage report.', 'error');
      } finally {
        setLoadingWeightage(false);
      }
    },
    [onNotify]
  );

  const loadMetrics = useCallback(async () => {
    setLoadingMetrics(true);
    try {
      const data = await fetchAIMockAdminMetrics();
      setMetricsData(data);
      if (data?.settings) {
        setSettingsForm({
          rateLimitPerHour: Number(data.settings.rateLimitPerHour ?? 25),
          maxQuestionsPerTest: Number(data.settings.maxQuestionsPerTest ?? 150),
          batchSize: Number(data.settings.batchSize ?? 10),
          enableAiVerificationPass: Boolean(data.settings.enableAiVerificationPass ?? true)
        });
      }
    } catch (err) {
      onNotify?.(err?.message || 'Failed to load AI engine metrics.', 'error');
    } finally {
      setLoadingMetrics(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadTests();
  }, [loadTests]);

  useEffect(() => {
    if (sectionView === 'weightage' && !weightageReport) {
      loadWeightage(weightageExamId);
    } else if (sectionView === 'metrics' && !metricsData) {
      loadMetrics();
    }
  }, [sectionView, weightageExamId, weightageReport, metricsData, loadWeightage, loadMetrics]);

  const persistUpdatedTest = async (updatedPkg, patch = {}, successMsg = 'AI mock test updated.') => {
    setSavingTestId(updatedPkg.id);
    try {
      const merged = { ...updatedPkg, ...patch };
      let finalPkg = merged;
      if (isFirebaseConfigured) {
        try {
          finalPkg = await syncAIMockTestToFirestore(merged, patch);
        } catch {
          finalPkg = await saveAIMockTest(merged);
        }
      } else {
        finalPkg = await saveAIMockTest(merged);
      }
      setTests((prev) => prev.map((t) => (t.id === finalPkg.id ? finalPkg : t)));
      if (selectedTest?.id === finalPkg.id) {
        setSelectedTest(finalPkg);
      }
      onNotify?.(successMsg, 'success');
    } catch (err) {
      onNotify?.(err?.message || 'Could not update AI mock test.', 'error');
    } finally {
      setSavingTestId(null);
    }
  };

  const handleDeleteTest = async (testId) => {
    setSavingTestId(testId);
    try {
      await deleteAIMockTest(testId);
      setTests((prev) => prev.filter((t) => t.id !== testId));
      if (selectedTest?.id === testId) {
        setSelectedTest(null);
      }
      onNotify?.('AI mock test removed.', 'info');
    } catch (err) {
      onNotify?.(err?.message || 'Failed to delete AI mock test.', 'error');
    } finally {
      setSavingTestId(null);
    }
  };

  const openEditQuestion = (idx, q) => {
    const opts = q.options && typeof q.options === 'object' ? q.options : {};
    setEditingQuestionIdx(idx);
    setEditDraft({
      questionEn: typeof q.question === 'string' ? q.question : q.question?.en || '',
      questionTe: q.questionTe || (typeof q.question === 'object' ? q.question?.te || '' : ''),
      optA: opts.A || '',
      optB: opts.B || '',
      optC: opts.C || '',
      optD: opts.D || '',
      correctAnswer: Number.isInteger(q.correctAnswer)
        ? q.correctAnswer
        : Math.max(0, OPTION_LETTERS.indexOf(String(q.correctOptionId || 'A').toUpperCase())),
      topic: q.topic || '',
      difficulty: q.difficulty || 'Moderate',
      explanationEn: typeof q.explanation === 'string' ? q.explanation : q.explanation?.en || ''
    });
  };

  const handleSaveEditedQuestion = async () => {
    if (!selectedTest || editingQuestionIdx === null || !editDraft) return;
    const questions = Array.isArray(selectedTest.questions) ? [...selectedTest.questions] : [];
    const current = questions[editingQuestionIdx];
    if (!current) return;

    const correctIdx = Math.max(0, Math.min(3, Number(editDraft.correctAnswer) || 0));
    const updatedQ = {
      ...current,
      question: {
        ...(typeof current.question === 'object' ? current.question : {}),
        en: editDraft.questionEn.trim(),
        te: editDraft.questionTe.trim()
      },
      questionTe: editDraft.questionTe.trim(),
      options: {
        A: editDraft.optA.trim(),
        B: editDraft.optB.trim(),
        C: editDraft.optC.trim(),
        D: editDraft.optD.trim()
      },
      correctAnswer: OPTION_LETTERS[correctIdx] || 'A',
      correctOptionId: OPTION_LETTERS[correctIdx] || 'A',
      topic: editDraft.topic.trim() || current.topic,
      difficulty: editDraft.difficulty || 'Moderate',
      explanation: {
        ...(typeof current.explanation === 'object' ? current.explanation : {}),
        en: editDraft.explanationEn.trim()
      },
      adminEditedAt: new Date().toISOString()
    };

    const validation = validateGeneratedQuestion(updatedQ, {
      language: selectedTest.language || selectedTest.meta?.language || 'en',
      isAiGenerated: updatedQ.sourceType !== 'VERIFIED_PYQ'
    });
    if (!validation.valid) {
      onNotify?.(`Validation warning: ${validation.errors.join(', ')}`, 'error');
      return;
    }

    questions[editingQuestionIdx] = updatedQ;
    await persistUpdatedTest(selectedTest, { questions }, 'Question updated and validated.');
    setEditingQuestionIdx(null);
    setEditDraft(null);
  };

  const handleSaveEngineSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const updated = await updateAIMockAdminSettings({
        rateLimitPerHour: Number(settingsForm.rateLimitPerHour) || 25,
        maxQuestionsPerTest: Number(settingsForm.maxQuestionsPerTest) || 150,
        batchSize: Number(settingsForm.batchSize) || 10,
        enableAiVerificationPass: Boolean(settingsForm.enableAiVerificationPass)
      });
      setMetricsData(updated);
      onNotify?.('AI Mock Engine rate limits & batch settings updated!', 'success');
    } catch (err) {
      onNotify?.(err?.message || 'Failed to update AI engine settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Internal Sub-navigation */}
      <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-800 text-[11px] font-bold mb-1.5">
            <BrainCircuit className="w-3.5 h-3.5 text-indigo-600" />
            <span>AI Mock Engine Moderation, Analytics &amp; Rate Controls</span>
          </div>
          <h3 className="text-lg font-black text-[#12345A]">
            Gemini Competitive Exam Mock Studio
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Review &amp; publish AI-generated mock tests, inspect PYQ topic weightage trends, and tune Gemini generation limits.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#F6F8FC] p-1.5 rounded-2xl border border-[#E3EAF2] overflow-x-auto no-scrollbar">
          {[
            { id: 'tests', label: `Review & Publish (${tests.length})`, icon: ShieldCheck },
            { id: 'weightage', label: 'PYQ Weightage', icon: BarChart3 },
            { id: 'metrics', label: 'Usage & Rate Limits', icon: Sliders }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = sectionView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSectionView(tab.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                  active ? 'bg-[#12345A] text-white shadow-xs' : 'text-slate-600 hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: AI MOCK TESTS REVIEW & PUBLISH */}
      {sectionView === 'tests' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">
              Showing {tests.length} saved &amp; cloud-synced AI Mock Tests
            </span>
            <button
              type="button"
              onClick={loadTests}
              disabled={loadingTests}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#E3EAF2] text-xs font-bold text-[#12345A] hover:bg-[#F6F8FC] flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingTests ? 'animate-spin' : ''}`} />
              <span>Refresh List</span>
            </button>
          </div>

          {loadingTests ? (
            <div className="bg-white rounded-3xl p-10 border border-[#E3EAF2] text-center text-slate-500 text-sm flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-[#2468B4]" />
              <span>Loading AI mock packages...</span>
            </div>
          ) : tests.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 sm:p-10 border border-[#E3EAF2] text-center space-y-3">
              <Sparkles className="w-8 h-8 text-[#2468B4] mx-auto" />
              <div className="font-black text-[#12345A]">No AI Mock Tests Found Yet</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Generate a mock test inside the AI Tutor to inspect its questions, verify PYQ mixes, and publish it for all students.
              </p>
              <Link
                to="/ai-tutor"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#12345A] text-white text-xs font-bold"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Open AI Tutor Mock Generator</span>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {tests.map((test) => {
                const meta = test.meta || test;
                const qCount = test.questions?.length || meta.questionsCount || 0;
                const mix = meta.sourceBreakdown || test.sourceBreakdown || {};
                const status = test.reviewStatus || 'Private';
                const isPublished = Boolean(test.published);
                const isBusy = savingTestId === test.id;

                return (
                  <div
                    key={test.id}
                    className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E3EAF2] shadow-2xs space-y-3"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-[#12345A] text-white text-[10px] font-black">
                            {meta.examName || meta.examId || 'Competitive Exam'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              status === 'Approved'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : status === 'Rejected'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {status}
                          </span>
                          {isPublished && (
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold flex items-center gap-1">
                              <Globe className="w-3 h-3" />
                              Published
                            </span>
                          )}
                          <span className="text-[11px] font-mono text-slate-400">{test.id}</span>
                        </div>
                        <h4 className="font-black text-sm sm:text-base text-[#12345A] break-words">
                          {meta.title || test.title}
                        </h4>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>{qCount} Qs · {meta.timeMinutes || 30} min · {meta.difficulty || 'Moderate'}</span>
                          <span>Verified PYQ: {mix.VERIFIED_PYQ || 0}</span>
                          <span>PYQ Pattern: {mix.PYQ_PATTERN || 0}</span>
                          <span>Expected: {mix.EXPECTED_QUESTION || 0}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTest(selectedTest?.id === test.id ? null : test);
                            setEditingQuestionIdx(null);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#EAF3FF] hover:bg-blue-100 text-[#12345A] text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{selectedTest?.id === test.id ? 'Hide Qs' : 'Inspect / Edit'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            persistUpdatedTest(
                              test,
                              { reviewStatus: 'Approved' },
                              'Marked AI mock test as Approved.'
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            persistUpdatedTest(
                              test,
                              {
                                published: !isPublished,
                                reviewStatus: !isPublished ? 'Approved' : status
                              },
                              !isPublished ? 'Published to public Mock Test library!' : 'Unpublished mock test.'
                            )
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                            isPublished
                              ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              : 'bg-[#12345A] text-white hover:bg-[#1E4E8C]'
                          }`}
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>{isPublished ? 'Unpublish' : 'Publish'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            persistUpdatedTest(
                              test,
                              { reviewStatus: 'Rejected', published: false },
                              'Test marked Rejected.'
                            )
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>

                        <Link
                          to={`/mocks/${test.id}`}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1"
                        >
                          <Play className="w-3 h-3" />
                          <span>CBT</span>
                        </Link>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteTest(test.id)}
                          className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                          title="Delete Test"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Expanded Question Review Inspector */}
                    {selectedTest?.id === test.id && (
                      <div className="pt-3 border-t border-slate-100 space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                        {(selectedTest.questions || []).map((q, idx) => {
                          const stem = typeof q.question === 'string' ? q.question : q.question?.en || '';
                          const opts = q.options && typeof q.options === 'object' ? q.options : {};
                          const isEditing = editingQuestionIdx === idx;
                          const validation = validateGeneratedQuestion(q, {
                            language: selectedTest.language || 'en',
                            isAiGenerated: q.sourceType !== 'VERIFIED_PYQ'
                          });

                          return (
                            <div
                              key={q.id || idx}
                              className="p-3.5 rounded-2xl bg-[#F6F8FC] border border-[#E3EAF2] space-y-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-black text-[#12345A]">Q{idx + 1}</span>
                                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-bold text-[10px]">
                                    {q.sourceType || 'PYQ_PATTERN'}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 text-[10px]">
                                    {q.topic || q.subjectId} · {q.difficulty || 'Moderate'}
                                  </span>
                                  {!validation.valid && (
                                    <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                      Flag: {validation.errors[0]}
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => (isEditing ? setEditingQuestionIdx(null) : openEditQuestion(idx, q))}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#2468B4] font-bold text-[#12345A] flex items-center gap-1 cursor-pointer"
                                >
                                  {isEditing ? <X className="w-3 h-3" /> : <Edit2 className="w-3 h-3" />}
                                  <span>{isEditing ? 'Cancel' : 'Edit Q'}</span>
                                </button>
                              </div>

                              {isEditing && editDraft ? (
                                <div className="space-y-2.5 bg-white p-3 rounded-xl border border-blue-200">
                                  <div>
                                    <label className="block font-bold text-slate-700 mb-1">Question (English)</label>
                                    <textarea
                                      rows={2}
                                      value={editDraft.questionEn}
                                      onChange={(e) => setEditDraft((d) => ({ ...d, questionEn: e.target.value }))}
                                      className="w-full p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-lg"
                                    />
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {['A', 'B', 'C', 'D'].map((letter) => (
                                      <div key={letter}>
                                        <label className="block font-bold text-slate-600 mb-0.5">Option {letter}</label>
                                        <input
                                          type="text"
                                          value={editDraft[`opt${letter}`]}
                                          onChange={(e) =>
                                            setEditDraft((d) => ({ ...d, [`opt${letter}`]: e.target.value }))
                                          }
                                          className="w-full p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-lg"
                                        />
                                      </div>
                                    ))}
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <div>
                                      <label className="block font-bold text-slate-600 mb-0.5">Correct Option</label>
                                      <select
                                        value={editDraft.correctAnswer}
                                        onChange={(e) =>
                                          setEditDraft((d) => ({ ...d, correctAnswer: Number(e.target.value) }))
                                        }
                                        className="w-full p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-lg font-bold"
                                      >
                                        {OPTION_LETTERS.map((l, i) => (
                                          <option key={l} value={i}>Option {l}</option>
                                        ))}
                                      </select>
                                    </div>
                                    <div>
                                      <label className="block font-bold text-slate-600 mb-0.5">Topic</label>
                                      <input
                                        type="text"
                                        value={editDraft.topic}
                                        onChange={(e) => setEditDraft((d) => ({ ...d, topic: e.target.value }))}
                                        className="w-full p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-lg"
                                      />
                                    </div>
                                    <div>
                                      <label className="block font-bold text-slate-600 mb-0.5">Difficulty</label>
                                      <select
                                        value={editDraft.difficulty}
                                        onChange={(e) => setEditDraft((d) => ({ ...d, difficulty: e.target.value }))}
                                        className="w-full p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-lg font-bold"
                                      >
                                        <option value="Easy">Easy</option>
                                        <option value="Moderate">Moderate</option>
                                        <option value="Difficult">Difficult</option>
                                      </select>
                                    </div>
                                  </div>
                                  <div>
                                    <label className="block font-bold text-slate-700 mb-0.5">Explanation</label>
                                    <textarea
                                      rows={2}
                                      value={editDraft.explanationEn}
                                      onChange={(e) =>
                                        setEditDraft((d) => ({ ...d, explanationEn: e.target.value }))
                                      }
                                      className="w-full p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-lg"
                                    />
                                  </div>
                                  <div className="flex justify-end">
                                    <button
                                      type="button"
                                      onClick={handleSaveEditedQuestion}
                                      className="px-4 py-1.5 rounded-lg bg-[#12345A] text-white font-bold flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Save className="w-3.5 h-3.5" />
                                      <span>Save Question</span>
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <p className="font-bold text-slate-900">{stem}</p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                                    {OPTION_LETTERS.map((l, optIdx) => {
                                      const corrLetter =
                                        typeof q.correctOptionId === 'string' && OPTION_LETTERS.includes(q.correctOptionId.toUpperCase())
                                          ? q.correctOptionId.toUpperCase()
                                          : Number.isInteger(q.correctAnswer)
                                          ? OPTION_LETTERS[q.correctAnswer]
                                          : String(q.correctAnswer || '').toUpperCase();
                                      const isCorr = corrLetter === l;
                                      return (
                                        <div
                                          key={l}
                                          className={`px-2.5 py-1.5 rounded-lg border ${
                                            isCorr
                                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                                              : 'bg-white border-slate-200 text-slate-600'
                                          }`}
                                        >
                                          <span className="font-black mr-1">{l}.</span>
                                          {opts[l] || '—'}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: PYQ TOPIC WEIGHTAGE ANALYTICS */}
      {sectionView === 'weightage' && (
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="font-black text-base text-[#12345A]">
                Verified PYQ Archive Topic Weightage Explorer
              </h4>
              <p className="text-xs text-slate-500">
                Real-time topic frequencies used by the RAG engine to weight expected &amp; PYQ-pattern mock tests.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={weightageExamId}
                onChange={(e) => {
                  setWeightageExamId(e.target.value);
                  loadWeightage(e.target.value);
                }}
                className="p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl text-xs font-bold text-[#12345A]"
              >
                {WEIGHTAGE_EXAMS.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => loadWeightage(weightageExamId)}
                className="p-2 rounded-xl border border-[#E3EAF2] bg-[#F6F8FC] text-[#12345A] cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loadingWeightage ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {loadingWeightage ? (
            <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#2468B4]" />
              <span>Analyzing indexed PYQ archive...</span>
            </div>
          ) : weightageReport ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#F6F8FC] border border-[#E3EAF2]">
                  <div className="text-[11px] font-bold text-slate-500">Indexed PYQs</div>
                  <div className="text-xl font-black text-[#12345A]">
                    {(weightageReport.totalQuestionsIndexed || 0).toLocaleString()}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                  <div className="text-[11px] font-bold text-emerald-700">Easy</div>
                  <div className="text-xl font-black text-emerald-900">
                    {(weightageReport.byDifficulty?.Easy || 0).toLocaleString()}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
                  <div className="text-[11px] font-bold text-amber-700">Moderate</div>
                  <div className="text-xl font-black text-amber-900">
                    {(weightageReport.byDifficulty?.Moderate || 0).toLocaleString()}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200">
                  <div className="text-[11px] font-bold text-rose-700">Difficult</div>
                  <div className="text-xl font-black text-rose-900">
                    {(weightageReport.byDifficulty?.Difficult || 0).toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-black text-[#12345A]">Top Weighted Topics</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {(weightageReport.topTopics || []).slice(0, 16).map((item, idx) => (
                    <div
                      key={`${item.subjectId}-${item.topic}-${idx}`}
                      className="p-3 rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#12345A] truncate">{item.topic}</span>
                        <span className="font-black text-[#2468B4] shrink-0">
                          {item.count} Qs ({item.percentage}%)
                        </span>
                      </div>
                      <div className="h-1.5 bg-white rounded-full overflow-hidden border border-slate-200/60">
                        <div
                          className="h-full bg-[#2468B4] rounded-full"
                          style={{ width: `${Math.min(100, Math.max(4, (item.percentage || 0) * 4))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* SECTION 3: GEMINI USAGE METRICS, RATE LIMITS & ERROR LOGS */}
      {sectionView === 'metrics' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-black text-base text-[#12345A]">
                AI Generation Telemetry &amp; Validation Yield
              </h4>
              <button
                type="button"
                onClick={loadMetrics}
                className="px-3 py-1.5 rounded-xl border border-[#E3EAF2] bg-[#F6F8FC] text-xs font-bold text-[#12345A] flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingMetrics ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {metricsData?.metrics && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-[#F6F8FC] border border-[#E3EAF2]">
                  <div className="text-slate-500 font-bold">Total Runs</div>
                  <div className="text-lg font-black text-[#12345A]">{metricsData.metrics.totalGenerations}</div>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <div className="text-emerald-700 font-bold">Succeeded</div>
                  <div className="text-lg font-black text-emerald-900">{metricsData.metrics.successfulGenerations}</div>
                </div>
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200">
                  <div className="text-rose-700 font-bold">Failed</div>
                  <div className="text-lg font-black text-rose-900">{metricsData.metrics.failedGenerations}</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#EAF3FF] border border-blue-200">
                  <div className="text-[#2468B4] font-bold">AI Qs Created</div>
                  <div className="text-lg font-black text-[#12345A]">{metricsData.metrics.totalQuestionsGenerated}</div>
                </div>
                <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200">
                  <div className="text-indigo-700 font-bold">Verified PYQs</div>
                  <div className="text-lg font-black text-indigo-900">{metricsData.metrics.totalVerifiedPyqsServed}</div>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200">
                  <div className="text-amber-800 font-bold">Pass Rate</div>
                  <div className="text-lg font-black text-amber-900">{metricsData.metrics.validationPassRate}%</div>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSaveEngineSettings}
            className="bg-white rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] shadow-xs space-y-4 text-xs"
          >
            <h4 className="font-black text-sm sm:text-base text-[#12345A]">
              Server Rate Limits &amp; Verification Guardrails
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Rate Limit (Tests / Hour / IP)</label>
                <input
                  type="number"
                  min="1"
                  max="200"
                  value={settingsForm.rateLimitPerHour}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, rateLimitPerHour: e.target.value }))}
                  className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-[#12345A]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Max Questions / Test</label>
                <input
                  type="number"
                  min="10"
                  max="200"
                  value={settingsForm.maxQuestionsPerTest}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, maxQuestionsPerTest: e.target.value }))}
                  className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-[#12345A]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Questions / Batch Call</label>
                <input
                  type="number"
                  min="5"
                  max="20"
                  value={settingsForm.batchSize}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, batchSize: e.target.value }))}
                  className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-[#12345A]"
                />
              </div>
              <div className="flex items-end">
                <label className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl flex items-center gap-2 cursor-pointer font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={settingsForm.enableAiVerificationPass}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, enableAiVerificationPass: e.target.checked }))
                    }
                    className="rounded"
                  />
                  <span>Secondary AI Verification Pass</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="px-4 py-2 rounded-xl bg-[#12345A] hover:bg-[#1E4E8C] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingSettings ? 'Saving...' : 'Save Engine Controls'}</span>
              </button>
            </div>
          </form>

          {/* Recent Error Logs */}
          <div className="bg-white rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] shadow-xs space-y-3 text-xs">
            <div className="flex items-center gap-2 font-black text-sm text-[#12345A]">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>Recent AI Generation Logs ({metricsData?.metrics?.recentErrors?.length || 0})</span>
            </div>
            {(metricsData?.metrics?.recentErrors || []).length === 0 ? (
              <p className="text-slate-500 py-2">No recent AI mock generation errors recorded in this runtime.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {metricsData.metrics.recentErrors.map((err) => (
                  <div
                    key={err.id}
                    className="p-3 rounded-xl bg-rose-50/60 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-black text-rose-900">{err.examName}</span>
                      <span className="text-rose-700 ml-2">[{err.stage}]</span>
                      <p className="text-rose-800 mt-0.5">{err.message}</p>
                    </div>
                    <span className="text-[10px] font-mono text-rose-600 shrink-0">{err.timestamp}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
