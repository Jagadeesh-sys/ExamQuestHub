import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Upload,
  FileJson,
  ClipboardPaste,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Download,
  Eye,
  Pencil,
  Trash2,
  Send,
  Save,
  Search,
  Loader2,
  Plus,
  X,
  ChevronDown,
  ChevronUp,
  Play,
  RefreshCw,
  Layers,
  Clock,
  Award,
  GlobeLock,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { resolvedConfig } from '../../firebase/config.js';
import {
  EXAM_CATEGORIES,
  SAMPLE_FULL_LENGTH_MOCK_JSON,
  parseBulkMockTestsJson,
  getExamCategoryById
} from '../../utils/fullMockJsonParser.js';
import {
  saveFullLengthMockTest,
  bulkSaveFullLengthMockTests,
  getAllFullLengthMockTestsForAdmin,
  getFullLengthMockTestById,
  toggleFullLengthMockPublish,
  deleteFullLengthMockTest
} from '../../services/fullLengthMockService.js';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export default function AdminFullLengthMockTab({ onNotify }) {
  const { isAdmin } = useAuth();
  const fileInputRef = useRef(null);

  // Upload state
  const [inputMode, setInputMode] = useState('file'); // 'file' | 'paste'
  const [rawJsonText, setRawJsonText] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [parseError, setParseError] = useState('');
  const [validationResults, setValidationResults] = useState([]);
  const [expandedPreviewIdx, setExpandedPreviewIdx] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [rulesMissing, setRulesMissing] = useState(false);

  // Existing tests manager state
  const [savedTests, setSavedTests] = useState([]);
  const [loadingTests, setLoadingTests] = useState(true);
  const [listError, setListError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'published' | 'draft'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [busyTestId, setBusyTestId] = useState('');

  // Modals
  const [previewTest, setPreviewTest] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [editTest, setEditTest] = useState(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editQuestionFilter, setEditQuestionFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const notify = useCallback(
    (msg, type = 'success') => {
      if (typeof onNotify === 'function') {
        onNotify(msg, type);
      }
    },
    [onNotify]
  );

  const loadSavedTests = useCallback(async () => {
    setLoadingTests(true);
    setListError('');
    setRulesMissing(false);
    try {
      const list = await getAllFullLengthMockTestsForAdmin();
      setSavedTests(list);
    } catch (err) {
      if (err?.code === 'firestore-rules-missing') {
        setRulesMissing(true);
      }
      setListError(err?.message || 'Could not load uploaded full-length mock tests.');
    } finally {
      setLoadingTests(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      loadSavedTests();
    }
  }, [isAdmin, loadSavedTests]);

  const handleValidateText = (text) => {
    setParseError('');
    setRulesMissing(false);
    const { parseError: errMsg, results } = parseBulkMockTestsJson(text);
    if (errMsg) {
      setParseError(errMsg);
      setValidationResults([]);
      return;
    }
    setValidationResults(results);
    setExpandedPreviewIdx(results.length === 1 ? 0 : null);
  };

  const handleProcessFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) =>
      f.name.toLowerCase().endsWith('.json') || f.type.includes('json')
    );
    if (files.length === 0) {
      setParseError('Please select one or more valid .json files.');
      return;
    }
    setSelectedFiles(files.map((f) => ({ name: f.name, size: f.size })));
    setParseError('');
    setRulesMissing(false);

    const combined = [];
    for (const file of files) {
      try {
        const text = await file.text();
        const { parseError: fileErr, results } = parseBulkMockTestsJson(text);
        if (fileErr) {
          combined.push({
            index: combined.length,
            sourceFile: file.name,
            isValid: false,
            errors: [`${file.name}: ${fileErr}`],
            warnings: [],
            normalizedTest: null,
            sectionsSummary: [],
            duplicateQuestionNumbers: []
          });
        } else {
          results.forEach((r) => {
            combined.push({ ...r, index: combined.length, sourceFile: file.name });
          });
        }
      } catch {
        combined.push({
          index: combined.length,
          sourceFile: file.name,
          isValid: false,
          errors: [`Failed to read file "${file.name}".`],
          warnings: [],
          normalizedTest: null,
          sectionsSummary: [],
          duplicateQuestionNumbers: []
        });
      }
    }

    setValidationResults(combined);
    setExpandedPreviewIdx(combined.length === 1 ? 0 : null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleLoadSample = () => {
    const formatted = JSON.stringify(SAMPLE_FULL_LENGTH_MOCK_JSON, null, 2);
    setInputMode('paste');
    setRawJsonText(formatted);
    setSelectedFiles([]);
    handleValidateText(formatted);
  };

  const handleDownloadSample = () => {
    const blob = new Blob([JSON.stringify(SAMPLE_FULL_LENGTH_MOCK_JSON, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'full_length_mock_sample.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const validResults = useMemo(
    () => validationResults.filter((r) => r.isValid && r.normalizedTest),
    [validationResults]
  );

  const handleUploadValidated = async (status = 'draft', singleResult = null) => {
    const targets = singleResult
      ? (singleResult.isValid && singleResult.normalizedTest ? [singleResult.normalizedTest] : [])
      : validResults.map((r) => r.normalizedTest);

    if (targets.length === 0) {
      notify('No valid mock tests to upload. Fix validation errors first.', 'error');
      return;
    }

    setUploading(true);
    setRulesMissing(false);
    setUploadProgressText(`Preparing ${targets.length} test(s)...`);

    try {
      const { saved, failed } = await bulkSaveFullLengthMockTests(targets, {
        status,
        onProgress: (msg) => setUploadProgressText(msg)
      });

      if (failed.some((f) => f.code === 'firestore-rules-missing')) {
        setRulesMissing(true);
      }

      if (saved.length > 0) {
        notify(
          `${saved.length} mock test(s) ${status === 'published' ? 'published live' : 'saved as draft'}!`,
          'success'
        );
        if (!singleResult) {
          setValidationResults([]);
          setRawJsonText('');
          setSelectedFiles([]);
        } else {
          setValidationResults((prev) => prev.filter((r) => r.normalizedTest?.id !== singleResult.normalizedTest.id));
        }
        await loadSavedTests();
      }
      if (failed.length > 0) {
        setParseError(failed.map((f) => `${f.title}: ${f.error}`).join(' | '));
        notify(`${failed.length} test(s) failed to upload.`, 'error');
      }
    } catch (err) {
      if (err?.code === 'firestore-rules-missing') setRulesMissing(true);
      setParseError(err?.message || 'Upload failed.');
      notify(err?.message || 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      setUploadProgressText('');
    }
  };

  const handleOpenPreview = async (meta) => {
    setLoadingPreview(true);
    setPreviewTest({ ...meta, questions: [] });
    try {
      const full = await getFullLengthMockTestById(meta.id, { bypassCache: true });
      if (full) setPreviewTest(full);
    } catch (err) {
      notify(err?.message || 'Could not load test preview.', 'error');
      setPreviewTest(null);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleOpenEdit = async (meta) => {
    setLoadingEdit(true);
    setEditQuestionFilter('all');
    try {
      const full = await getFullLengthMockTestById(meta.id, { bypassCache: true });
      if (!full) {
        notify('Mock test record not found.', 'error');
        return;
      }
      setEditTest(full);
    } catch (err) {
      notify(err?.message || 'Could not load test for editing.', 'error');
    } finally {
      setLoadingEdit(false);
    }
  };

  const handleSaveEdit = async (overrideStatus = null) => {
    if (!editTest) return;
    const questions = Array.isArray(editTest.questions) ? editTest.questions : [];
    if (!String(editTest.title || '').trim() || !String(editTest.examName || '').trim()) {
      notify('Title and Exam Name are required.', 'error');
      return;
    }
    if (questions.length === 0) {
      notify('A mock test must contain at least 1 question.', 'error');
      return;
    }

    // Validate edited questions before saving
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!String(q.question || '').trim()) {
        notify(`Q${i + 1}: Question text cannot be empty.`, 'error');
        return;
      }
      const missingOpt = OPTION_LETTERS.find((l) => !String(q.options?.[l] || '').trim());
      if (missingOpt) {
        notify(`Q${i + 1}: Option ${missingOpt} cannot be empty.`, 'error');
        return;
      }
    }

    const basePos = Number(editTest.marksPerQuestion);
    const safeBasePos = Number.isFinite(basePos) && basePos > 0 ? basePos : 1;
    const baseNeg = Number(editTest.negativeMarking);
    const safeBaseNeg = Number.isFinite(baseNeg) && baseNeg >= 0 ? baseNeg : 0;

    // Recompute sections & totals dynamically from current questions
    const secMap = new Map();
    let totalMarks = 0;
    const normalizedQs = questions.map((q, idx) => {
      const secName = String(q.sectionName || q.subject || 'General').trim() || 'General';
      const rawPos = Number(q.marksPerQuestion);
      const pos = Number.isFinite(rawPos) && rawPos > 0 ? rawPos : safeBasePos;
      const rawNeg = Number(q.negativeMarkingPerQuestion);
      const neg = Number.isFinite(rawNeg) && rawNeg >= 0 ? rawNeg : safeBaseNeg;
      totalMarks += pos;
      const secKey = secName.toLowerCase();
      if (!secMap.has(secKey)) {
        secMap.set(secKey, { name: secName, questionCount: 0, marks: 0, marksPerQuestion: pos, negativeMarking: neg });
      }
      const s = secMap.get(secKey);
      s.questionCount += 1;
      s.marks = Number((s.marks + pos).toFixed(2));
      return {
        ...q,
        questionNumber: idx + 1,
        sectionName: s.name,
        subject: s.name,
        marksPerQuestion: pos,
        negativeMarkingPerQuestion: neg,
        correctOptionId: String(q.correctAnswer || q.correctOptionId || 'A').toUpperCase(),
        correctAnswer: String(q.correctAnswer || q.correctOptionId || 'A').toUpperCase()
      };
    });

    const sections = Array.from(secMap.values());
    const cat = getExamCategoryById(editTest.examCategory);
    const targetStatus = overrideStatus || (editTest.published ? 'published' : 'draft');

    setSavingEdit(true);
    try {
      await saveFullLengthMockTest(
        {
          ...editTest,
          examCategory: cat.id,
          examCategoryLabel: cat.label,
          agency: cat.agency,
          marksPerQuestion: safeBasePos,
          negativeMarking: safeBaseNeg,
          markingScheme: {
            correctMarks: safeBasePos,
            negativeMarks: safeBaseNeg,
            unattemptedMarks: 0
          },
          totalQuestions: normalizedQs.length,
          questionsCount: normalizedQs.length,
          totalMarks: Number(totalMarks.toFixed(2)),
          marks: Number(totalMarks.toFixed(2)),
          sections,
          pattern: sections.map((s) => `${s.questionCount} ${s.name}`).join(' · ').slice(0, 260),
          questions: normalizedQs
        },
        { status: targetStatus }
      );
      notify(`Saved "${editTest.title}" (${targetStatus === 'published' ? 'Published' : 'Draft'}).`, 'success');
      setEditTest(null);
      await loadSavedTests();
    } catch (err) {
      if (err?.code === 'firestore-rules-missing') setRulesMissing(true);
      notify(err?.message || 'Failed to save changes.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleTogglePublish = async (test) => {
    setBusyTestId(test.id);
    try {
      const nextPub = !test.published;
      await toggleFullLengthMockPublish(test.id, nextPub);
      setSavedTests((prev) =>
        prev.map((item) =>
          item.id === test.id
            ? { ...item, published: nextPub, status: nextPub ? 'published' : 'draft' }
            : item
        )
      );
      notify(
        nextPub ? `"${test.title}" is now live on Mock Tests!` : `"${test.title}" moved to Drafts.`,
        'success'
      );
    } catch (err) {
      if (err?.code === 'firestore-rules-missing') setRulesMissing(true);
      notify(err?.message || 'Could not update publish status.', 'error');
    } finally {
      setBusyTestId('');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyTestId(deleteTarget.id);
    try {
      await deleteFullLengthMockTest(deleteTarget.id);
      setSavedTests((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      notify(`Deleted "${deleteTarget.title}".`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      notify(err?.message || 'Could not delete mock test.', 'error');
    } finally {
      setBusyTestId('');
    }
  };

  const updateEditQuestion = (qIndex, patch) => {
    setEditTest((prev) => {
      if (!prev) return prev;
      const nextQs = prev.questions.map((q, i) => (i === qIndex ? { ...q, ...patch } : q));
      return { ...prev, questions: nextQs };
    });
  };

  const addEditQuestion = () => {
    setEditTest((prev) => {
      if (!prev) return prev;
      const defaultSec = prev.sections?.[0]?.name || 'General';
      const nextNum = prev.questions.length + 1;
      const newQ = {
        id: `q_${Date.now()}_${nextNum}`,
        questionNumber: nextNum,
        sectionName: defaultSec,
        subject: defaultSec,
        topic: defaultSec,
        difficulty: prev.difficulty || 'Moderate',
        question: '',
        options: { A: '', B: '', C: '', D: '' },
        correctAnswer: 'A',
        correctOptionId: 'A',
        explanation: '',
        marksPerQuestion: Number(prev.marksPerQuestion ?? 1),
        negativeMarkingPerQuestion: Number(prev.negativeMarking ?? 0),
        sourceType: 'ADMIN_FULL_MOCK',
        isVerified: true,
        verificationStatus: 'Verified'
      };
      return { ...prev, questions: [...prev.questions, newQ] };
    });
  };

  const removeEditQuestion = (qIndex) => {
    setEditTest((prev) => {
      if (!prev) return prev;
      return { ...prev, questions: prev.questions.filter((_, i) => i !== qIndex) };
    });
  };

  const filteredTests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedTests.filter((t) => {
      if (statusFilter === 'published' && !t.published) return false;
      if (statusFilter === 'draft' && t.published) return false;
      if (categoryFilter !== 'all' && t.examCategory !== categoryFilter) return false;
      if (q) {
        const hay = `${t.title || ''} ${t.examName || ''} ${t.notification || ''} ${t.examCategoryLabel || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [savedTests, statusFilter, categoryFilter, searchQuery]);

  const publishedCount = useMemo(() => savedTests.filter((t) => t.published).length, [savedTests]);
  const draftCount = savedTests.length - publishedCount;

  if (!isAdmin) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center space-y-2">
        <GlobeLock className="w-7 h-7 text-red-600 mx-auto" />
        <h3 className="font-bold text-red-800 text-sm">Admin Access Required</h3>
        <p className="text-xs text-red-700">
          Only verified administrators can upload, edit, publish, or delete full-length mock tests.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Firebase Rules Notice if Live Rules Need Publishing */}
      {rulesMissing && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Publish updated Firestore rules to enable cloud uploads</p>
              <p className="text-amber-800 mt-0.5">
                Your Firebase project ({resolvedConfig?.projectId || 'examquesthub'}) needs the new <code>fullLengthMockTests</code> rules from <code>firestore.rules</code> published in Firebase Console.
              </p>
            </div>
          </div>
          <a
            href={`https://console.firebase.google.com/project/${encodeURIComponent(resolvedConfig?.projectId || 'examquesthub')}/firestore/rules`}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs text-center transition-colors"
          >
            Open Firebase Rules
          </a>
        </div>
      )}

      {/* Upload & Validation Studio Card */}
      <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF3FF] text-[#12345A] text-[11px] font-bold">
              <FileJson className="w-3.5 h-3.5 text-[#2468B4]" />
              <span>Full-Length Mock Test JSON Uploader</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black text-[#12345A]">
              Bulk Upload Full-Length CBT Mock Tests
            </h3>
            <p className="text-xs text-slate-500 max-w-2xl">
              Upload one or more <code>.json</code> files or paste JSON directly (single test object, array of tests, or <code>{'{ mockTests: [...] }'}</code>). Automatically validates counts, duplicate questions, answers, and section-wise marks before saving.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleLoadSample}
              className="px-3 py-2 rounded-xl bg-[#EAF3FF] hover:bg-[#DCEBFF] text-[#12345A] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#2468B4]" />
              <span>Load Sample</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSample}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Sample JSON</span>
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-1.5 bg-[#F6F8FC] p-1 rounded-xl border border-[#E3EAF2] w-fit">
          <button
            type="button"
            onClick={() => setInputMode('file')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              inputMode === 'file' ? 'bg-[#12345A] text-white shadow-xs' : 'text-slate-600 hover:bg-white'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload JSON File(s)</span>
          </button>
          <button
            type="button"
            onClick={() => setInputMode('paste')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              inputMode === 'paste' ? 'bg-[#12345A] text-white shadow-xs' : 'text-slate-600 hover:bg-white'
            }`}
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>Paste JSON</span>
          </button>
        </div>

        {/* File Picker Tab */}
        {inputMode === 'file' && (
          <div className="space-y-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              multiple
              onChange={(e) => handleProcessFiles(e.target.files)}
              className="hidden"
            />
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleProcessFiles(e.dataTransfer.files);
              }}
              className={`border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center cursor-pointer transition-all ${
                isDragging
                  ? 'border-[#2468B4] bg-blue-50/70 ring-4 ring-[#2468B4]/15'
                  : 'border-slate-300 hover:border-[#2468B4] bg-[#F6F8FC] hover:bg-blue-50/30'
              }`}
            >
              <div className="w-12 h-12 rounded-2xl bg-blue-100 text-[#2468B4] flex items-center justify-center mx-auto mb-2.5">
                <FileJson className="w-6 h-6" />
              </div>
              <p className="font-bold text-sm text-[#12345A]">
                Click to select .json file(s) or Drag &amp; Drop here
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Supports bulk multi-file upload and all competitive exams (RRB, SSC, APPSC, TGPSC, UPSC, Banking, Police, Defence, Teaching &amp; more).
              </p>
            </div>
            {selectedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedFiles.map((f, i) => (
                  <span key={`${f.name}-${i}`} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold">
                    <FileJson className="w-3.5 h-3.5 text-[#2468B4]" />
                    {f.name} ({Math.max(1, Math.round(f.size / 1024))} KB)
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Paste JSON Tab */}
        {inputMode === 'paste' && (
          <div className="space-y-3">
            <textarea
              value={rawJsonText}
              onChange={(e) => setRawJsonText(e.target.value)}
              rows={10}
              placeholder='Paste full-length mock test JSON here (single object, array [...], or { "mockTests": [...] })'
              className="w-full p-3.5 bg-[#F6F8FC] border border-slate-300 rounded-2xl font-mono text-xs text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#2468B4] resize-y"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleValidateText(rawJsonText)}
                className="px-4 py-2.5 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-[#F2BE4F]" />
                <span>Validate &amp; Preview JSON</span>
              </button>
              {rawJsonText && (
                <button
                  type="button"
                  onClick={() => {
                    setRawJsonText('');
                    setValidationResults([]);
                    setParseError('');
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {/* Parse Error */}
        {parseError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="break-words">{parseError}</span>
          </div>
        )}

        {/* Validation Preview Reports */}
        {validationResults.length > 0 && (
          <div className="space-y-4 pt-2 border-t border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h4 className="font-black text-sm text-[#12345A]">
                  Validation Summary ({validResults.length} / {validationResults.length} Valid)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Review extracted metadata, section-wise marks, duplicates, and sample questions before uploading.
                </p>
              </div>
              {validResults.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => handleUploadValidated('draft')}
                    className="px-4 py-2 rounded-xl bg-white border border-[#12345A] text-[#12345A] hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>Save {validResults.length > 1 ? `All ${validResults.length}` : ''} as Draft</span>
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => handleUploadValidated('published')}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 shadow-xs cursor-pointer"
                  >
                    {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Publish {validResults.length > 1 ? `All ${validResults.length}` : 'Now'}</span>
                  </button>
                </div>
              )}
            </div>

            {uploadProgressText && (
              <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-[#12345A] text-xs font-semibold flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#2468B4]" />
                <span>{uploadProgressText}</span>
              </div>
            )}

            <div className="space-y-3">
              {validationResults.map((res) => {
                const t = res.normalizedTest;
                const isExpanded = expandedPreviewIdx === res.index;
                return (
                  <div
                    key={`${res.index}-${t?.id || 'err'}`}
                    className={`rounded-2xl border p-4 space-y-3 ${
                      res.isValid
                        ? res.warnings.length > 0
                          ? 'bg-amber-50/40 border-amber-200'
                          : 'bg-emerald-50/35 border-emerald-200'
                        : 'bg-red-50/40 border-red-200'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              res.isValid
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {res.isValid ? 'VALID' : 'ERRORS FOUND'}
                          </span>
                          {res.warnings.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                              {res.warnings.length} Warning{res.warnings.length > 1 ? 's' : ''}
                            </span>
                          )}
                          {t && (
                            <span className="px-2 py-0.5 rounded-full bg-[#EAF3FF] text-[#12345A] text-[10px] font-bold">
                              {t.examCategoryLabel}
                            </span>
                          )}
                          {res.sourceFile && (
                            <span className="text-[10px] text-slate-500 font-medium truncate">
                              {res.sourceFile}
                            </span>
                          )}
                        </div>
                        <h5 className="font-black text-sm text-[#12345A] break-words">
                          {t?.title || `Entry #${res.index + 1}`}
                        </h5>
                        {t && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-600">
                            <span>Exam: {t.examName}</span>
                            {t.notification && <span>• {t.notification}</span>}
                            <span>• {t.timeMinutes} Mins</span>
                            <span>• {t.totalQuestions} Qs</span>
                            <span>• {t.totalMarks} Marks</span>
                            <span>• +{t.marksPerQuestion} / -{t.negativeMarking}</span>
                          </div>
                        )}
                      </div>

                      {t && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setExpandedPreviewIdx(isExpanded ? null : res.index)}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            <span>{isExpanded ? 'Hide Preview' : 'Inspect'}</span>
                          </button>
                          {res.isValid && validationResults.length > 1 && (
                            <button
                              type="button"
                              disabled={uploading}
                              onClick={() => handleUploadValidated('draft', res)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#12345A] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                            >
                              Save Draft
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Errors */}
                    {res.errors.length > 0 && (
                      <div className="p-2.5 rounded-xl bg-red-100/70 text-red-800 text-[11px] space-y-1">
                        <div className="font-bold">Blocking Errors ({res.errors.length}):</div>
                        <ul className="list-disc pl-4 space-y-0.5 max-h-40 overflow-y-auto">
                          {res.errors.slice(0, 25).map((e, i) => (
                            <li key={i}>{e}</li>
                          ))}
                          {res.errors.length > 25 && (
                            <li className="font-semibold">...and {res.errors.length - 25} more error(s)</li>
                          )}
                        </ul>
                      </div>
                    )}

                    {/* Warnings */}
                    {res.warnings.length > 0 && (
                      <div className="p-2.5 rounded-xl bg-amber-100/70 text-amber-900 text-[11px] space-y-1">
                        <div className="font-bold">Warnings ({res.warnings.length}):</div>
                        <ul className="list-disc pl-4 space-y-0.5 max-h-32 overflow-y-auto">
                          {res.warnings.slice(0, 15).map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                          {res.warnings.length > 15 && (
                            <li className="font-semibold">...and {res.warnings.length - 15} more warning(s)</li>
                          )}
                        </ul>
                      </div>
                    )}

                    {/* Section-wise Breakdown Table */}
                    {res.sectionsSummary.length > 0 && (
                      <div className="overflow-x-auto bg-white rounded-xl border border-slate-200">
                        <table className="w-full text-left text-[11px] border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                              <th className="py-2 px-3">Section</th>
                              <th className="py-2 px-3 text-center">Questions</th>
                              <th className="py-2 px-3 text-center">Marks</th>
                              <th className="py-2 px-3 text-right">Marking Scheme</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {res.sectionsSummary.map((s) => (
                              <tr key={s.name}>
                                <td className="py-1.5 px-3 font-bold text-[#12345A]">{s.name}</td>
                                <td className="py-1.5 px-3 text-center font-semibold">
                                  {s.questionCount}
                                  {s.declaredQuestions !== null && s.declaredQuestions !== s.questionCount ? (
                                    <span className="text-red-600 ml-1">(expected {s.declaredQuestions})</span>
                                  ) : null}
                                </td>
                                <td className="py-1.5 px-3 text-center font-semibold">{s.marks}</td>
                                <td className="py-1.5 px-3 text-right text-slate-600">
                                  +{s.marksPerQuestion} / -{s.negativeMarking}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Expanded Question-by-Question Preview */}
                    {isExpanded && t && (
                      <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                        {t.questions.slice(0, 50).map((q) => (
                          <div key={q.id} className="bg-white rounded-xl border border-slate-200 p-3 text-xs space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[10.5px]">
                              <span className="font-bold text-[#2468B4]">
                                Q{q.questionNumber} · {q.sectionName}
                              </span>
                              <span className="text-slate-500">
                                +{q.marksPerQuestion} / -{q.negativeMarkingPerQuestion} · Answer: <strong className="text-emerald-700">{q.correctAnswer}</strong>
                              </span>
                            </div>
                            <p className="font-semibold text-[#182B45] leading-snug">{q.question}</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                              {OPTION_LETTERS.map((l) => (
                                <div
                                  key={l}
                                  className={`px-2 py-1 rounded-lg border ${
                                    q.correctAnswer === l
                                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                                      : 'bg-slate-50 border-slate-100 text-slate-700'
                                  }`}
                                >
                                  <strong>{l}.</strong> {q.options?.[l] || <em className="text-red-500">empty</em>}
                                </div>
                              ))}
                            </div>
                            {q.explanation && (
                              <p className="text-[11px] text-slate-600 bg-blue-50/50 rounded-lg px-2.5 py-1.5">
                                <strong>Explanation:</strong> {q.explanation}
                              </p>
                            )}
                          </div>
                        ))}
                        {t.questions.length > 50 && (
                          <p className="text-center text-[11px] text-slate-500 py-1">
                            Showing first 50 of {t.questions.length} questions in preview.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Saved Full-Length Mock Tests Manager */}
      <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-black text-[#12345A]">
              Uploaded Full-Length Mock Tests ({savedTests.length})
            </h3>
            <p className="text-xs text-slate-500">
              {publishedCount} Published (live on Mock Tests page) · {draftCount} Drafts (hidden from users)
            </p>
          </div>
          <button
            type="button"
            onClick={loadSavedTests}
            disabled={loadingTests}
            className="self-start sm:self-auto px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingTests ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative sm:col-span-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, exam, notification..."
              className="w-full pl-9 pr-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white"
          >
            <option value="all">All Statuses ({savedTests.length})</option>
            <option value="published">Published ({publishedCount})</option>
            <option value="draft">Drafts ({draftCount})</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white"
          >
            <option value="all">All Exam Categories</option>
            {EXAM_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </div>

        {listError && !rulesMissing && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">{listError}</div>
        )}

        {loadingTests ? (
          <div className="py-10 flex flex-col items-center gap-2 text-slate-500 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-[#2468B4]" />
            <span>Loading full-length mock tests...</span>
          </div>
        ) : filteredTests.length === 0 ? (
          <div className="py-10 text-center space-y-1.5 text-slate-500">
            <Layers className="w-7 h-7 mx-auto text-slate-300" />
            <p className="font-bold text-slate-700 text-sm">No full-length mock tests found</p>
            <p className="text-xs">Upload a JSON file or paste JSON above to create your first full-length mock test.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredTests.map((t) => (
              <div key={t.id} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        t.published
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {t.published ? 'Published' : 'Draft'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#EAF3FF] text-[#12345A] text-[10px] font-bold">
                      {t.examCategoryLabel || t.examName}
                    </span>
                    {t.notification && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                        {t.notification}
                      </span>
                    )}
                  </div>
                  <h4 className="font-bold text-sm text-[#12345A] break-words">{t.title}</h4>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 font-medium">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3 h-3" /> {t.totalQuestions} Qs
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {t.timeMinutes} Mins
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Award className="w-3 h-3" /> {t.totalMarks} Marks (+{t.marksPerQuestion} / -{t.negativeMarking})
                    </span>
                    <span>{t.sections?.length || 1} Section(s)</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenPreview(t)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    disabled={loadingEdit}
                    onClick={() => handleOpenEdit(t)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#EAF3FF] hover:bg-[#DCEBFF] text-[#12345A] text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyTestId === t.id}
                    onClick={() => handleTogglePublish(t)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
                      t.published
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    {busyTestId === t.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : t.published ? (
                      <Save className="w-3.5 h-3.5" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{t.published ? 'Move to Draft' : 'Publish'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(t)}
                    className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                    title="Delete mock test"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* PREVIEW MODAL */}
      {previewTest && (
        <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-3xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-[#12345A] text-white">
              <div className="min-w-0">
                <h3 className="font-heading font-extrabold text-base truncate">{previewTest.title}</h3>
                <p className="text-[11px] text-slate-200 mt-0.5">
                  {previewTest.examName} {previewTest.notification ? `· ${previewTest.notification}` : ''} · {previewTest.timeMinutes} Mins · {previewTest.totalQuestions} Qs · {previewTest.totalMarks} Marks
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTest(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {loadingPreview ? (
                <div className="py-12 flex flex-col items-center gap-2 text-slate-500 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-[#2468B4]" />
                  <span>Loading questions...</span>
                </div>
              ) : (
                <>
                  {previewTest.sections?.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {previewTest.sections.map((s) => (
                        <div key={s.name} className="p-2.5 rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] text-xs">
                          <div className="font-bold text-[#12345A] truncate">{s.name}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {s.questionCount} Qs · {s.marks} Marks
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {(previewTest.questions || []).map((q, idx) => (
                      <div key={q.id || idx} className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2 text-xs">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-[#2468B4]">Q{idx + 1} · {q.sectionName}</span>
                          <span className="text-emerald-700 font-bold">Ans: {q.correctAnswer}</span>
                        </div>
                        <p className="font-semibold text-[#182B45]">{q.question}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                          {OPTION_LETTERS.map((l) => (
                            <div
                              key={l}
                              className={`px-2.5 py-1.5 rounded-lg border ${
                                q.correctAnswer === l ? 'bg-emerald-50 border-emerald-300 font-bold text-emerald-900' : 'bg-slate-50 border-slate-100 text-slate-700'
                              }`}
                            >
                              <strong>{l}.</strong> {q.options?.[l]}
                            </div>
                          ))}
                        </div>
                        {q.explanation && (
                          <p className="text-[11px] text-slate-600 bg-blue-50/50 rounded-lg px-2.5 py-1.5">
                            <strong>Explanation:</strong> {q.explanation}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <a
                href={`/mocks/${previewTest.id}?mode=cbt`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 text-[#F2BE4F]" />
                <span>Launch in CBT Engine</span>
              </a>
              <button
                type="button"
                onClick={() => setPreviewTest(null)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editTest && (
        <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-4xl w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#12345A] text-white">
              <h3 className="font-heading font-extrabold text-base">Edit Full-Length Mock Test</h3>
              <button
                type="button"
                onClick={() => setEditTest(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1 text-xs">
              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">Test Title *</label>
                  <input
                    type="text"
                    value={editTest.title || ''}
                    onChange={(e) => setEditTest({ ...editTest, title: e.target.value })}
                    className="w-full p-2.5 bg-[#F6F8FC] border border-slate-200 rounded-xl focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Exam Name *</label>
                  <input
                    type="text"
                    value={editTest.examName || ''}
                    onChange={(e) => setEditTest({ ...editTest, examName: e.target.value })}
                    className="w-full p-2.5 bg-[#F6F8FC] border border-slate-200 rounded-xl focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Exam Category</label>
                  <select
                    value={editTest.examCategory || 'other'}
                    onChange={(e) => setEditTest({ ...editTest, examCategory: e.target.value })}
                    className="w-full p-2.5 bg-[#F6F8FC] border border-slate-200 rounded-xl focus:bg-white"
                  >
                    {EXAM_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Notification / Stage</label>
                  <input
                    type="text"
                    value={editTest.notification || ''}
                    onChange={(e) => setEditTest({ ...editTest, notification: e.target.value })}
                    className="w-full p-2.5 bg-[#F6F8FC] border border-slate-200 rounded-xl focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Duration (Minutes)</label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={editTest.timeMinutes ?? ''}
                    onChange={(e) => setEditTest({ ...editTest, timeMinutes: e.target.value === '' ? '' : Number(e.target.value) })}
                    className="w-full p-2.5 bg-[#F6F8FC] border border-slate-200 rounded-xl focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Correct Marks (+)</label>
                  <input
                    type="number"
                    step="0.25"
                    min={0.25}
                    value={editTest.marksPerQuestion ?? ''}
                    onChange={(e) => setEditTest({ ...editTest, marksPerQuestion: e.target.value === '' ? '' : Number(e.target.value) })}
                    className="w-full p-2.5 bg-[#F6F8FC] border border-slate-200 rounded-xl focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Negative Marks (-)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={editTest.negativeMarking ?? ''}
                    onChange={(e) => setEditTest({ ...editTest, negativeMarking: e.target.value === '' ? '' : Math.max(0, Number(e.target.value)) })}
                    className="w-full p-2.5 bg-[#F6F8FC] border border-slate-200 rounded-xl focus:bg-white"
                  />
                </div>
              </div>

              {/* Questions Editor */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-black text-sm text-[#12345A]">
                    Questions ({editTest.questions?.length || 0})
                  </h4>
                  <div className="flex items-center gap-2">
                    <select
                      value={editQuestionFilter}
                      onChange={(e) => setEditQuestionFilter(e.target.value)}
                      className="px-2.5 py-1.5 bg-[#F6F8FC] border border-slate-200 rounded-lg text-[11px] font-semibold"
                    >
                      <option value="all">All Sections</option>
                      {Array.from(new Set((editTest.questions || []).map((q) => q.sectionName || 'General'))).map((sec) => (
                        <option key={sec} value={sec}>{sec}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={addEditQuestion}
                      className="px-3 py-1.5 rounded-lg bg-[#12345A] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Question</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {(editTest.questions || []).map((q, idx) => {
                    if (editQuestionFilter !== 'all' && (q.sectionName || 'General') !== editQuestionFilter) {
                      return null;
                    }
                    return (
                      <div key={q.id || idx} className="p-3.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-[#12345A]">Q{idx + 1}</span>
                            <input
                              type="text"
                              value={q.sectionName || ''}
                              onChange={(e) => updateEditQuestion(idx, { sectionName: e.target.value, subject: e.target.value })}
                              placeholder="Section name"
                              className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold w-44"
                            />
                            <select
                              value={q.correctAnswer || 'A'}
                              onChange={(e) => updateEditQuestion(idx, { correctAnswer: e.target.value, correctOptionId: e.target.value })}
                              className="px-2 py-1 bg-emerald-50 border border-emerald-300 rounded-lg text-[11px] font-bold text-emerald-900"
                            >
                              {OPTION_LETTERS.map((l) => (
                                <option key={l} value={l}>Correct: {l}</option>
                              ))}
                            </select>
                            <input
                              type="number"
                              step="0.25"
                              min={0.25}
                              value={q.marksPerQuestion ?? editTest.marksPerQuestion ?? ''}
                              onChange={(e) => updateEditQuestion(idx, { marksPerQuestion: e.target.value === '' ? '' : Number(e.target.value) })}
                              title="Positive marks"
                              className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] w-16"
                            />
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={q.negativeMarkingPerQuestion ?? editTest.negativeMarking ?? ''}
                              onChange={(e) => updateEditQuestion(idx, { negativeMarkingPerQuestion: e.target.value === '' ? '' : Math.max(0, Number(e.target.value)) })}
                              title="Negative marks"
                              className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] w-16"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => removeEditQuestion(idx)}
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                            title="Remove question"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <textarea
                          rows={2}
                          value={q.question || ''}
                          onChange={(e) => updateEditQuestion(idx, { question: e.target.value })}
                          placeholder="Question text"
                          className="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {OPTION_LETTERS.map((l) => (
                            <input
                              key={l}
                              type="text"
                              value={q.options?.[l] || ''}
                              onChange={(e) =>
                                updateEditQuestion(idx, {
                                  options: { ...(q.options || {}), [l]: e.target.value }
                                })
                              }
                              placeholder={`Option ${l}`}
                              className="p-2 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                          ))}
                        </div>

                        <textarea
                          rows={2}
                          value={q.explanation || ''}
                          onChange={(e) => updateEditQuestion(idx, { explanation: e.target.value })}
                          placeholder="Detailed explanation"
                          className="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTest(null)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => handleSaveEdit('draft')}
                className="px-4 py-2 rounded-xl bg-white border border-[#12345A] text-[#12345A] hover:bg-slate-100 text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => handleSaveEdit('published')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save &amp; Publish</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRM MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[130] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="font-heading font-black text-base text-[#12345A]">Delete Mock Test?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will permanently remove <strong>{deleteTarget.title}</strong> and all its questions from Firestore.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyTestId === deleteTarget.id}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {busyTestId === deleteTarget.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
