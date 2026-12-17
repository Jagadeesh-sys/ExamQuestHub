import React, { useState } from 'react';
import {
  Layers,
  RotateCcw,
  Save,
  CheckCircle2,
  Clock,
  Award,
  ShieldCheck,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth, isFirebaseConfigured } from '../../firebase/config.js';
import {
  CANONICAL_SUBJECTS,
  CORE_EXAM_HIERARCHY,
  getConfigurableExamHierarchy,
  saveExamHierarchyOverride,
  resetExamHierarchyOverride
} from '../../constants/examHierarchy.js';

const DEFAULT_CORE_IDS = new Set((CORE_EXAM_HIERARCHY || []).map((e) => e.examId));

function slugifyId(text, prefix = 'custom') {
  const cleaned = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || `${prefix}-${Date.now().toString(36)}`;
}

export default function AdminHierarchyConfigurator({ onNotify }) {
  const [hierarchy, setHierarchy] = useState(() => getConfigurableExamHierarchy());
  const [expandedExamId, setExpandedExamId] = useState(() => hierarchy[0]?.examId || 'ssc-cgl');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const [showAddExam, setShowAddExam] = useState(false);
  const [newExam, setNewExam] = useState({
    name: '',
    shortName: '',
    agency: 'State PSC',
    category: 'Custom Exam',
    syllabusVersion: '2025-26 Pattern',
    stageName: 'Screening / CBT 1',
    examLevel: 'Graduate',
    durationMinutes: 90,
    marksPerQuestion: 1,
    negativeMarking: 0.25,
    primarySubjectId: 'general-knowledge',
    primaryCount: 50,
    secondarySubjectId: 'quantitative-aptitude',
    secondaryCount: 50
  });

  const [addingStageForExamId, setAddingStageForExamId] = useState(null);
  const [newStageForm, setNewStageForm] = useState({
    name: '',
    shortName: '',
    examLevel: 'Graduate',
    durationMinutes: 90,
    marksPerQuestion: 1,
    negativeMarking: 0.25,
    subjectId: 'general-knowledge',
    questionsCount: 100
  });

  const updateStageField = (examId, stageId, field, value) => {
    setHierarchy((prev) =>
      prev.map((exam) => {
        if (exam.examId !== examId) return exam;
        return {
          ...exam,
          stages: (exam.stages || []).map((stage) => {
            if (stage.stageId !== stageId) return stage;
            const next = { ...stage, [field]: value };
            if (field === 'marksPerQuestion' || field === 'totalQuestions') {
              const tq = Number(field === 'totalQuestions' ? value : next.totalQuestions) || 0;
              const mpq = Number(field === 'marksPerQuestion' ? value : next.marksPerQuestion) || 1;
              next.totalMarks = Math.round(tq * mpq * 100) / 100;
            }
            return next;
          })
        };
      })
    );
    setDirty(true);
  };

  const updateSectionCount = (examId, stageId, sectionId, newCountRaw) => {
    const count = Math.max(0, Math.min(300, parseInt(newCountRaw || '0', 10) || 0));
    setHierarchy((prev) =>
      prev.map((exam) => {
        if (exam.examId !== examId) return exam;
        return {
          ...exam,
          stages: (exam.stages || []).map((stage) => {
            if (stage.stageId !== stageId) return stage;
            const sections = (stage.sections || []).map((sec) =>
              sec.id === sectionId ? { ...sec, count } : sec
            );
            const totalQuestions = sections.reduce((acc, s) => acc + (Number(s.count) || 0), 0);
            const totalMarks = sections.reduce(
              (acc, s) => acc + (Number(s.count) || 0) * (Number(s.marksPerQuestion ?? stage.marksPerQuestion) || 1),
              0
            );
            return {
              ...stage,
              sections,
              totalQuestions,
              totalMarks: Math.round(totalMarks * 100) / 100
            };
          })
        };
      })
    );
    setDirty(true);
  };

  const handleCreateCustomExam = (e) => {
    e.preventDefault();
    const trimmedName = newExam.name.trim();
    if (!trimmedName) {
      onNotify?.('Please enter an examination name.', 'error');
      return;
    }

    const baseExamId = slugifyId(trimmedName, 'exam');
    const examId = hierarchy.some((ex) => ex.examId === baseExamId)
      ? `${baseExamId}-${Date.now().toString(36).slice(-4)}`
      : baseExamId;

    const c1 = Math.max(1, Math.min(300, Number(newExam.primaryCount) || 50));
    const c2 = Math.max(0, Math.min(300, Number(newExam.secondaryCount) || 0));
    const mpq = Math.max(0.5, Number(newExam.marksPerQuestion) || 1);
    const neg = Math.max(0, Number(newExam.negativeMarking) || 0);
    const dur = Math.max(10, Number(newExam.durationMinutes) || 90);

    const subjLookup = Object.fromEntries(CANONICAL_SUBJECTS.map((s) => [s.id, s.name]));
    const sections = [
      {
        id: 'sec-1',
        name: subjLookup[newExam.primarySubjectId] || newExam.primarySubjectId,
        subjectIds: [newExam.primarySubjectId],
        count: c1,
        marksPerQuestion: mpq,
        negativeMarking: neg
      }
    ];
    if (c2 > 0) {
      sections.push({
        id: 'sec-2',
        name: subjLookup[newExam.secondarySubjectId] || newExam.secondarySubjectId,
        subjectIds: [newExam.secondarySubjectId],
        count: c2,
        marksPerQuestion: mpq,
        negativeMarking: neg
      });
    }

    const totalQuestions = sections.reduce((acc, s) => acc + s.count, 0);
    const createdExam = {
      examId,
      name: trimmedName,
      shortName: newExam.shortName.trim() || trimmedName.slice(0, 32),
      agency: newExam.agency.trim() || 'Board',
      category: newExam.category.trim() || newExam.agency.trim() || 'Custom',
      syllabusVersion: newExam.syllabusVersion.trim() || 'Custom Pattern',
      verificationStatus: 'verified',
      isCustom: true,
      stages: [
        {
          stageId: `${examId}-${slugifyId(newExam.stageName, 'stage')}`,
          name: newExam.stageName.trim() || 'Stage 1 CBT',
          shortName: newExam.stageName.trim().slice(0, 24) || 'Stage 1',
          examLevel: newExam.examLevel || 'Graduate',
          supportedQuestionTypes: ['MCQ'],
          languages: ['en', 'te'],
          qualifyingOnly: false,
          totalQuestions,
          totalMarks: Math.round(totalQuestions * mpq * 100) / 100,
          durationMinutes: dur,
          marksPerQuestion: mpq,
          negativeMarking: neg,
          sections,
          allowedSubjectIds: Array.from(new Set(sections.flatMap((s) => s.subjectIds)))
        }
      ]
    };

    const next = [createdExam, ...hierarchy];
    setHierarchy(next);
    saveExamHierarchyOverride(next);
    setExpandedExamId(examId);
    setDirty(true);
    setShowAddExam(false);
    setNewExam((prev) => ({ ...prev, name: '', shortName: '' }));
    onNotify?.(`Added "${createdExam.name}" to the Exam Pattern Engine!`, 'success');
  };

  const handleAddStageToExam = (e, examId) => {
    e.preventDefault();
    const stageTitle = newStageForm.name.trim();
    if (!stageTitle) {
      onNotify?.('Please enter a stage name.', 'error');
      return;
    }
    const qCount = Math.max(5, Math.min(300, Number(newStageForm.questionsCount) || 100));
    const mpq = Math.max(0.5, Number(newStageForm.marksPerQuestion) || 1);
    const neg = Math.max(0, Number(newStageForm.negativeMarking) || 0);
    const dur = Math.max(10, Number(newStageForm.durationMinutes) || 90);
    const subjLookup = Object.fromEntries(CANONICAL_SUBJECTS.map((s) => [s.id, s.name]));

    const stageObj = {
      stageId: `${examId}-${slugifyId(stageTitle, 'stage')}-${Date.now().toString(36).slice(-3)}`,
      name: stageTitle,
      shortName: newStageForm.shortName.trim() || stageTitle.slice(0, 24),
      examLevel: newStageForm.examLevel || 'Graduate',
      supportedQuestionTypes: ['MCQ'],
      languages: ['en', 'te'],
      qualifyingOnly: false,
      totalQuestions: qCount,
      totalMarks: Math.round(qCount * mpq * 100) / 100,
      durationMinutes: dur,
      marksPerQuestion: mpq,
      negativeMarking: neg,
      isCustomStage: true,
      sections: [
        {
          id: `sec-${slugifyId(newStageForm.subjectId, 's')}`,
          name: subjLookup[newStageForm.subjectId] || newStageForm.subjectId,
          subjectIds: [newStageForm.subjectId],
          count: qCount,
          marksPerQuestion: mpq,
          negativeMarking: neg
        }
      ],
      allowedSubjectIds: [newStageForm.subjectId]
    };

    setHierarchy((prev) =>
      prev.map((ex) => (ex.examId === examId ? { ...ex, stages: [...(ex.stages || []), stageObj] } : ex))
    );
    setDirty(true);
    setAddingStageForExamId(null);
    setNewStageForm((prev) => ({ ...prev, name: '', shortName: '' }));
    onNotify?.(`Added stage "${stageTitle}". Click Save Pattern Changes to publish.`, 'success');
  };

  const handleDeleteCustomExam = (examId) => {
    setHierarchy((prev) => prev.filter((ex) => ex.examId !== examId));
    setDirty(true);
    onNotify?.('Custom exam removed. Click Save Pattern Changes to finalize.', 'info');
  };

  const handleSaveAll = async () => {
    setSaving(true);
    const ok = saveExamHierarchyOverride(hierarchy);
    if (!ok) {
      setSaving(false);
      onNotify?.('Failed to save hierarchy overrides locally.', 'error');
      return;
    }

    let firestoreSynced = 0;
    if (isFirebaseConfigured && db && auth?.currentUser) {
      const customOrModified = hierarchy.filter((e) => e.isCustom || (e.stages || []).some((s) => s.isCustomStage));
      for (const exam of customOrModified.slice(0, 12)) {
        try {
          await setDoc(
            doc(db, 'examHierarchyConfigs', exam.examId),
            {
              examId: exam.examId,
              name: String(exam.name || '').slice(0, 150),
              shortName: String(exam.shortName || '').slice(0, 80),
              agency: String(exam.agency || 'Board').slice(0, 60),
              syllabusVersion: String(exam.syllabusVersion || '').slice(0, 120),
              stages: exam.stages || [],
              updatedAt: new Date().toISOString(),
              serverUpdatedAt: serverTimestamp()
            },
            { merge: true }
          );
          firestoreSynced++;
        } catch {
          // keep local persistence working even if not admin-bootstrapped in Firestore
        }
      }
    }

    setSaving(false);
    setDirty(false);
    onNotify?.(
      firestoreSynced > 0
        ? `Exam hierarchy saved & synced ${firestoreSynced} custom configs to cloud!`
        : 'Exam hierarchy & official stage patterns saved!',
      'success'
    );
  };

  const handleResetDefaults = () => {
    resetExamHierarchyOverride();
    const fresh = getConfigurableExamHierarchy();
    setHierarchy(fresh);
    setDirty(false);
    onNotify?.('Exam hierarchy restored to official syllabus defaults.', 'info');
  };

  const subjectNameMap = Object.fromEntries(CANONICAL_SUBJECTS.map((s) => [s.id, s.shortName]));

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#EAF3FF] text-[#12345A] text-[11px] font-bold mb-1.5">
            <Layers className="w-3.5 h-3.5 text-[#2468B4]" />
            <span>Configurable Exam Hierarchy &amp; Stage Patterns ({hierarchy.length} Exams)</span>
          </div>
          <h3 className="text-lg font-black text-[#12345A]">
            Exam → Stage → Section Quotas &amp; Marking Rules
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Maintains verified stages and lets administrators add new examinations or custom stages without code changes.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setShowAddExam((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-[#EAF3FF] hover:bg-blue-100 text-[#12345A] border border-blue-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
          >
            {showAddExam ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showAddExam ? 'Close Form' : 'Add New Exam'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 rounded-xl border border-[#E3EAF2] bg-[#F6F8FC] hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAll}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-xs disabled:opacity-60 ${
              dirty
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-[#12345A] hover:bg-[#1E4E8C] text-white'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : dirty ? 'Save Pattern Changes' : 'Saved'}</span>
          </button>
        </div>
      </div>

      {showAddExam && (
        <form
          onSubmit={handleCreateCustomExam}
          className="bg-white rounded-3xl p-4 sm:p-6 border-2 border-[#2468B4]/30 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="font-black text-sm sm:text-base text-[#12345A]">
                Add New Competitive Examination to Pattern Engine
              </h4>
              <p className="text-[11px] text-slate-500">
                Immediately usable in the AI Tutor Mock Engine, NLU parser, and Custom Mock Configurator.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddExam(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Full Examination Name *</label>
              <input
                type="text"
                required
                placeholder="e.g., APPSC Panchayat Secretary Grade-IV"
                value={newExam.name}
                onChange={(e) => setNewExam((p) => ({ ...p, name: e.target.value }))}
                className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-semibold text-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Short Name</label>
              <input
                type="text"
                placeholder="e.g., APPSC Gr-IV"
                value={newExam.shortName}
                onChange={(e) => setNewExam((p) => ({ ...p, shortName: e.target.value }))}
                className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-semibold text-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Conducting Agency / Board</label>
              <input
                type="text"
                placeholder="e.g., APPSC / SSC / RRB"
                value={newExam.agency}
                onChange={(e) => setNewExam((p) => ({ ...p, agency: e.target.value }))}
                className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-semibold text-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Initial Stage Name</label>
              <input
                type="text"
                value={newExam.stageName}
                onChange={(e) => setNewExam((p) => ({ ...p, stageName: e.target.value }))}
                className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-semibold text-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Duration (Mins)</label>
              <input
                type="number"
                min="10"
                max="240"
                value={newExam.durationMinutes}
                onChange={(e) => setNewExam((p) => ({ ...p, durationMinutes: e.target.value }))}
                className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Marks / Question</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="10"
                value={newExam.marksPerQuestion}
                onChange={(e) => setNewExam((p) => ({ ...p, marksPerQuestion: e.target.value }))}
                className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Negative Marking</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="5"
                value={newExam.negativeMarking}
                onChange={(e) => setNewExam((p) => ({ ...p, negativeMarking: e.target.value }))}
                className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Section 1 Subject</label>
              <select
                value={newExam.primarySubjectId}
                onChange={(e) => setNewExam((p) => ({ ...p, primarySubjectId: e.target.value }))}
                className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-semibold text-slate-800"
              >
                {CANONICAL_SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Section 1 Questions</label>
              <input
                type="number"
                min="1"
                max="300"
                value={newExam.primaryCount}
                onChange={(e) => setNewExam((p) => ({ ...p, primaryCount: e.target.value }))}
                className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Section 2 Subject (Optional)</label>
              <select
                value={newExam.secondarySubjectId}
                onChange={(e) => setNewExam((p) => ({ ...p, secondarySubjectId: e.target.value }))}
                className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-semibold text-slate-800"
              >
                {CANONICAL_SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Section 2 Questions (0 = skip)</label>
              <input
                type="number"
                min="0"
                max="300"
                value={newExam.secondaryCount}
                onChange={(e) => setNewExam((p) => ({ ...p, secondaryCount: e.target.value }))}
                className="w-full p-2.5 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-slate-800"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddExam(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#12345A] hover:bg-[#1E4E8C] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Examination</span>
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {hierarchy.map((exam) => {
          const isOpen = expandedExamId === exam.examId;
          const isCustomExam = exam.isCustom || !DEFAULT_CORE_IDS.has(exam.examId);
          return (
            <div key={exam.examId} className="bg-white rounded-3xl border border-[#E3EAF2] overflow-hidden shadow-2xs">
              <button
                type="button"
                onClick={() => setExpandedExamId(isOpen ? '' : exam.examId)}
                className="w-full p-4 sm:p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F6F8FC]/60 transition cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-md bg-[#12345A] text-white text-[11px] font-black">
                      {exam.agency}
                    </span>
                    <h4 className="font-black text-[#12345A] text-sm sm:text-base break-words">{exam.name}</h4>
                    <span className="text-[11px] font-semibold text-[#2468B4]">
                      ({(exam.stages || []).length} {(exam.stages || []).length === 1 ? 'Stage' : 'Stages'})
                    </span>
                    {exam.isCustom && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        Admin Custom
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">Syllabus Version: {exam.syllabusVersion}</p>
                </div>
                <span className="text-xs font-bold text-[#2468B4] shrink-0">
                  {isOpen ? 'Collapse Stages ▲' : 'Configure Stages ▼'}
                </span>
              </button>

              {isOpen && (
                <div className="px-3 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-[#E3EAF2] space-y-3 sm:space-y-4 bg-[#F6F8FC]/40">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setAddingStageForExamId(addingStageForExamId === exam.examId ? null : exam.examId)
                      }
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#2468B4]/30 text-[#12345A] hover:bg-[#EAF3FF] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#2468B4]" />
                      <span>Add Stage to {exam.shortName || exam.name}</span>
                    </button>

                    {isCustomExam && exam.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomExam(exam.examId)}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove Custom Exam</span>
                      </button>
                    )}
                  </div>

                  {addingStageForExamId === exam.examId && (
                    <form
                      onSubmit={(e) => handleAddStageToExam(e, exam.examId)}
                      className="bg-white rounded-2xl p-4 border border-blue-200 space-y-3 text-xs"
                    >
                      <div className="font-black text-[#12345A]">Add Stage under {exam.name}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          required
                          placeholder="Stage Name (e.g., Tier 2 Paper-II)"
                          value={newStageForm.name}
                          onChange={(e) => setNewStageForm((p) => ({ ...p, name: e.target.value }))}
                          className="p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-semibold text-slate-800"
                        />
                        <select
                          value={newStageForm.subjectId}
                          onChange={(e) => setNewStageForm((p) => ({ ...p, subjectId: e.target.value }))}
                          className="p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-semibold text-slate-800"
                        >
                          {CANONICAL_SUBJECTS.map((s) => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </select>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="5"
                            max="300"
                            placeholder="Questions"
                            value={newStageForm.questionsCount}
                            onChange={(e) => setNewStageForm((p) => ({ ...p, questionsCount: e.target.value }))}
                            className="w-24 p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-slate-800"
                          />
                          <button
                            type="submit"
                            className="flex-1 px-3 py-2 rounded-xl bg-[#12345A] text-white font-bold cursor-pointer"
                          >
                            Add Stage
                          </button>
                        </div>
                      </div>
                    </form>
                  )}

                  {(exam.stages || []).map((stage) => (
                    <div key={stage.stageId} className="bg-white rounded-2xl p-3.5 sm:p-5 border border-[#E3EAF2] space-y-3 sm:space-y-4 min-w-0">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-sm text-[#12345A]">{stage.name}</span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-mono">
                              {stage.stageId}
                            </span>
                            {stage.qualifyingOnly && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                Qualifying Stage
                              </span>
                            )}
                          </div>
                          {stage.note && (
                            <p className="text-[11px] text-slate-500 mt-1">{stage.note}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#12345A]">
                          <span className="inline-flex items-center gap-1 bg-[#EAF3FF] px-2.5 py-1 rounded-lg">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#2468B4]" />
                            {stage.totalQuestions} Qs
                          </span>
                          <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 px-2.5 py-1 rounded-lg">
                            <Award className="w-3.5 h-3.5 text-emerald-600" />
                            {stage.totalMarks} Marks
                          </span>
                          <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg">
                            <Clock className="w-3.5 h-3.5 text-slate-500" />
                            {stage.durationMinutes} min
                          </span>
                        </div>
                      </div>

                      {/* Configurable Stage Parameters */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <label className="block font-bold text-slate-600 mb-1">Duration (Minutes)</label>
                          <input
                            type="number"
                            min="10"
                            max="240"
                            value={stage.durationMinutes}
                            onChange={(e) =>
                              updateStageField(
                                exam.examId,
                                stage.stageId,
                                'durationMinutes',
                                Math.max(10, parseInt(e.target.value || '60', 10) || 60)
                              )
                            }
                            className="w-full p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-600 mb-1">Marks / Question</label>
                          <input
                            type="number"
                            step="0.5"
                            min="0.5"
                            max="10"
                            value={stage.marksPerQuestion}
                            onChange={(e) =>
                              updateStageField(
                                exam.examId,
                                stage.stageId,
                                'marksPerQuestion',
                                Math.max(0.5, parseFloat(e.target.value || '1') || 1)
                              )
                            }
                            className="w-full p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-600 mb-1">Negative Marking</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="5"
                            value={stage.negativeMarking}
                            onChange={(e) =>
                              updateStageField(
                                exam.examId,
                                stage.stageId,
                                'negativeMarking',
                                Math.max(0, parseFloat(e.target.value || '0') || 0)
                              )
                            }
                            className="w-full p-2 bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl font-bold text-slate-800"
                          />
                        </div>
                      </div>

                      {/* Sections Breakdown */}
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                          Official Section Quotas (Total: {stage.totalQuestions} Questions)
                        </span>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {(stage.sections || []).map((sec) => (
                            <div
                              key={sec.id}
                              className="p-3 rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 min-w-0"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-[#12345A] break-words sm:truncate">{sec.name}</div>
                                <div className="text-[10px] text-slate-500 mt-0.5 flex flex-wrap gap-1">
                                  {(sec.subjectIds || []).map((sid) => (
                                    <span key={sid} className="px-1.5 py-0.5 rounded bg-white border border-slate-200">
                                      {subjectNameMap[sid] || sid}
                                    </span>
                                  ))}
                                  <span className="text-slate-400">
                                    (+{sec.marksPerQuestion ?? stage.marksPerQuestion} / -{sec.negativeMarking ?? stage.negativeMarking})
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <input
                                  type="number"
                                  min="0"
                                  max="300"
                                  value={sec.count}
                                  onChange={(e) =>
                                    updateSectionCount(exam.examId, stage.stageId, sec.id, e.target.value)
                                  }
                                  className="w-16 p-1.5 text-center text-xs font-black bg-white border border-slate-300 rounded-lg text-[#12345A]"
                                />
                                <span className="text-[10px] font-bold text-slate-500">Qs</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-xs text-emerald-900 flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>
          Mock Engine, AI Tutor NLU, and Custom Mock Builder read directly from this hierarchy configuration for quotas, duration, and positive/negative marks.
        </span>
      </div>
    </div>
  );
}
