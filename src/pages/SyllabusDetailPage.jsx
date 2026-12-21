import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Layers,
  AlertTriangle,
  Search,
  ShieldCheck,
  Target,
  Wrench,
  Activity,
  Award,
  Scale,
  CheckSquare,
  Square,
  Download
} from 'lucide-react';
import {
  getExamSyllabusById,
  getSyllabusProgress,
  recordRecentlyViewedSyllabus,
  toggleChapterProgress
} from '../services/syllabusService.js';
import { getCategoryById, getExamChapterCount } from '../data/syllabus/syllabusRegistry.js';
import { sanitizeDocumentUrl, sanitizeExternalUrl } from '../utils/security.js';
import { isFirestoreFileRef, openOrDownloadDocument } from '../firebase/fileStorageService.js';

const DETAIL_TABS = [
  { id: 'all', label: 'Complete Syllabus Guide' },
  { id: 'overview', label: 'Overview & Notification' },
  { id: 'pattern', label: 'Exam Pattern, CBAT & Selection' },
  { id: 'syllabus', label: 'Subject-Wise Syllabus' },
  { id: 'resources', label: 'Important Prep & Official PDF' }
];

export default function SyllabusDetailPage() {
  const { examId } = useParams();

  const [exam, setExam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [activeSubjectId, setActiveSubjectId] = useState('all');
  const [topicSearch, setTopicSearch] = useState('');
  const [expandedSubjects, setExpandedSubjects] = useState({});
  const [expandedChapters, setExpandedChapters] = useState({});
  const [progress, setProgress] = useState({ completedChapters: [], completionPercent: 0 });
  const [selectedVersionIdx, setSelectedVersionIdx] = useState(0);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      try {
        const record = await getExamSyllabusById(examId, false);
        if (!mounted) return;
        setExam(record);
        setSelectedVersionIdx(0);
        setActiveTab('all');
        setActiveSubjectId('all');
        setTopicSearch('');

        if (record) {
          recordRecentlyViewedSyllabus(record.id);
          const prog = await getSyllabusProgress(record.id);
          if (mounted && prog) setProgress(prog);

          const initialSubjects = {};
          const initialChapters = {};
          const subjectsList = record.subjects || [];
          const totalChaptersInRecord = subjectsList.reduce(
            (sum, s) => sum + (s.chapters?.length || 0),
            0
          );

          subjectsList.forEach((subj, sIdx) => {
            initialSubjects[subj.id] = true;
            (subj.chapters || []).forEach((ch, cIdx) => {
              // For concise structured syllabi (<= 12 topic groups), expand core syllabus groups by default;
              // for larger 40+ chapter syllabi, expand the first 2 chapters of the first subject.
              const shouldExpand =
                totalChaptersInRecord <= 12
                  ? ch.topicType !== 'recommended'
                  : sIdx === 0 && cIdx < 2;
              if (shouldExpand) {
                initialChapters[`${subj.id}__${ch.id}`] = true;
              }
            });
          });

          setExpandedSubjects(initialSubjects);
          setExpandedChapters(initialChapters);

          document.title = `${record.name} Syllabus (${record.notificationYear}) | ExamQuestHub`;
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [examId]);

  const category = useMemo(
    () => (exam ? getCategoryById(exam.categoryId) : null),
    [exam]
  );

  const totalChapters = useMemo(() => getExamChapterCount(exam), [exam]);
  const completedSet = useMemo(
    () => new Set(progress?.completedChapters || []),
    [progress]
  );
  const completedCount = completedSet.size;
  const completionPercent = totalChapters > 0
    ? Math.min(100, Math.round((completedCount / totalChapters) * 100))
    : 0;

  const handleToggleChapterCheck = async (chapterKey) => {
    if (!exam) return;
    const updated = await toggleChapterProgress(exam, chapterKey);
    if (updated) setProgress(updated);
  };

  const toggleSubjectAccordion = (subjectId) => {
    setExpandedSubjects((prev) => ({ ...prev, [subjectId]: !prev[subjectId] }));
  };

  const toggleChapterAccordion = (key) => {
    setExpandedChapters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const expandAllInView = () => {
    if (!exam) return;
    const nextSubjects = { ...expandedSubjects };
    const nextChapters = { ...expandedChapters };
    (exam.subjects || []).forEach((subj) => {
      if (activeSubjectId === 'all' || activeSubjectId === subj.id) {
        nextSubjects[subj.id] = true;
        (subj.chapters || []).forEach((ch) => {
          nextChapters[`${subj.id}__${ch.id}`] = true;
        });
      }
    });
    setExpandedSubjects(nextSubjects);
    setExpandedChapters(nextChapters);
  };

  const collapseAllInView = () => {
    setExpandedChapters({});
  };

  const filteredSubjects = useMemo(() => {
    if (!exam) return [];
    const q = topicSearch.trim().toLowerCase();
    return (exam.subjects || [])
      .filter((subj) => activeSubjectId === 'all' || subj.id === activeSubjectId)
      .map((subj) => {
        const chapters = (subj.chapters || []).filter((ch) => {
          if (!q) return true;
          const inTitle = ch.title?.toLowerCase().includes(q);
          const inSubs = (ch.subtopics || []).some((st) => st.toLowerCase().includes(q));
          return inTitle || inSubs || subj.name?.toLowerCase().includes(q);
        });
        return { ...subj, chapters };
      })
      .filter((subj) => subj.chapters.length > 0);
  }, [exam, activeSubjectId, topicSearch]);

  if (loading) {
    return (
      <div className="max-w-[1140px] mx-auto px-4 sm:px-6 py-10 space-y-5">
        <div className="h-44 bg-white rounded-3xl border border-[#E3EAF2] animate-pulse" />
        <div className="h-96 bg-white rounded-3xl border border-[#E3EAF2] animate-pulse" />
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <div className="bg-white rounded-3xl border border-[#E3EAF2] p-10 space-y-4">
          <BookOpen className="w-12 h-12 text-slate-300 mx-auto" />
          <h1 className="font-heading font-extrabold text-xl text-[#182B45]">
            Examination Syllabus Not Found
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            The requested exam syllabus ({examId}) could not be located or may be unpublished.
          </p>
          <Link
            to="/syllabus"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#12345A] text-white text-xs font-bold hover:bg-[#0B1F3A]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Syllabus Library</span>
          </Link>
        </div>
      </div>
    );
  }

  const isProvisional = String(exam.verificationStatus || '').toLowerCase().includes('provisional');
  const activeVersion = exam.versionHistory?.[selectedVersionIdx] || exam.versionHistory?.[0];
  const pdfUrl = sanitizeDocumentUrl(exam.officialSyllabusPdfUrl, '');
  const officialSiteUrl = sanitizeExternalUrl(exam.officialWebsiteUrl, '');
  const showOverview = activeTab === 'all' || activeTab === 'overview';
  const showPattern = activeTab === 'all' || activeTab === 'pattern';
  const showSyllabus = activeTab === 'all' || activeTab === 'syllabus';
  const showResources = activeTab === 'all' || activeTab === 'resources';

  const selectionSteps = String(exam.selectionProcess || '')
    .split('→')
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="min-h-screen bg-[#F6F8FC] pb-24 lg:pb-16">
      {/* Header Summary Banner */}
      <section className="bg-gradient-to-br from-[#0B1F3A] via-[#12345A] to-[#1A4273] text-white border-b border-[#244E82]">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-300 flex-wrap">
            <Link to="/syllabus" className="hover:text-white inline-flex items-center gap-1 font-semibold">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Syllabus Library</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            {category && (
              <>
                <Link
                  to={`/syllabus?category=${category.id}`}
                  className="hover:text-white font-semibold"
                >
                  {category.shortName || category.name}
                </Link>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              </>
            )}
            <span className="text-[#F2BE4F] font-bold truncate">{exam.shortName || exam.examCode}</span>
          </nav>

          {/* Title & Progress Panel */}
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="space-y-2.5 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#F2BE4F] flex items-center gap-2 flex-wrap">
                <span>{exam.examCode}</span>
                <span>·</span>
                <span>{exam.scope} Government</span>
                {exam.state && (
                  <>
                    <span>·</span>
                    <span>{exam.state}</span>
                  </>
                )}
                <span>·</span>
                <span className={isProvisional ? 'text-amber-300' : 'text-emerald-300'}>
                  {exam.verificationStatus || `Verified ${exam.notificationYear}`}
                </span>
              </div>

              <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-white leading-tight">
                {exam.name}
              </h1>

              <p className="text-xs sm:text-sm text-slate-200 font-medium">
                Conducting Authority: <strong className="text-white">{exam.authority}</strong>
                {exam.examMode && (
                  <>
                    <span className="mx-2 text-slate-400">·</span>
                    <span>Mode: <strong className="text-white">{exam.examMode}</strong></span>
                  </>
                )}
              </p>

              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-3xl">
                {exam.introduction}
              </p>
            </div>

            {/* Study Completion Card */}
            <div className="bg-white/10 border border-white/15 rounded-2xl p-4 sm:p-5 w-full lg:w-72 shrink-0 space-y-3 backdrop-blur-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Your Preparation Tracker
                </span>
                <span className="font-heading font-extrabold text-lg text-[#F2BE4F] tabular-nums">
                  {completionPercent}%
                </span>
              </div>

              <progress
                value={completionPercent}
                max={100}
                aria-label="Syllabus preparation progress"
                className="block w-full h-2 rounded-full overflow-hidden appearance-none [&::-webkit-progress-bar]:bg-white/15 [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-value]:bg-[#F2BE4F] [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:bg-[#F2BE4F]"
              />

              <div className="flex items-center justify-between text-[11px] text-slate-200 tabular-nums">
                <span>
                  {completedCount} of {totalChapters} groups completed
                </span>
                <span>{(exam.subjects || []).length} subjects</span>
              </div>

              {Array.isArray(exam.versionHistory) && exam.versionHistory.length > 0 && (
                <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-300 font-medium">Syllabus Version:</span>
                  <select
                    value={selectedVersionIdx}
                    onChange={(e) => setSelectedVersionIdx(Number(e.target.value))}
                    aria-label="Syllabus version"
                    className="bg-[#0B1F3A] text-white border border-white/25 rounded-lg px-2 py-1 text-[11px] font-bold focus:outline-hidden"
                  >
                    {exam.versionHistory.map((v, idx) => (
                      <option key={v.version} value={idx}>
                        {v.version} ({v.year})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Quick 4-Stat Summary Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
            <div className="bg-white/10 border border-white/10 rounded-xl px-3.5 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                Total Questions
              </div>
              <div className="text-xs sm:text-sm font-bold text-white mt-0.5 tabular-nums">
                {exam.totalQuestions}
              </div>
            </div>
            <div className="bg-white/10 border border-white/10 rounded-xl px-3.5 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                Total Marks
              </div>
              <div className="text-xs sm:text-sm font-bold text-white mt-0.5 tabular-nums">
                {exam.totalMarks}
              </div>
            </div>
            <div className="bg-white/10 border border-white/10 rounded-xl px-3.5 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                Exam Duration
              </div>
              <div className="text-xs sm:text-sm font-bold text-white mt-0.5 tabular-nums">
                {exam.duration}
              </div>
            </div>
            <div className="bg-white/10 border border-white/10 rounded-xl px-3.5 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                Marking Scheme
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#F2BE4F] mt-0.5">
                {exam.positiveMarking ? `${exam.positiveMarking} · ` : ''}
                Negative: {exam.negativeMarking}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Provisional / Cycle Verification Banner */}
        {(isProvisional || exam.provisionalNote) && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 space-y-1">
              <p className="font-bold">
                Unconfirmed / Provisional Syllabus Notice ({exam.verificationStatus})
              </p>
              <p className="leading-relaxed">
                {exam.provisionalNote ||
                  `Showing reference framework (${exam.officialNotificationRef}). Verify against the applicable official notification PDF before treating any rule or topic weightage as final.`}
              </p>
            </div>
          </div>
        )}

        {/* Section Filter / Focus Tabs */}
        <div className="bg-white rounded-2xl p-1.5 border border-[#E3EAF2] flex items-center gap-1 overflow-x-auto no-scrollbar">
          {DETAIL_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-[#12345A] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* SECTION 1: EXAM OVERVIEW & NOTIFICATION VERIFICATION CARD */}
        {showOverview && (
          <section aria-label="Examination Overview and Official Notification Status" className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E3EAF2] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
                <h2 className="font-heading font-extrabold text-lg text-[#12345A]">
                  1. Exam Overview
                </h2>
                <span className={`text-[11px] font-bold uppercase tracking-wider ${isProvisional ? 'text-amber-700' : 'text-emerald-700'}`}>
                  {exam.verificationStatus}
                </span>
              </div>

              <dl className="divide-y divide-slate-100 text-xs sm:text-sm">
                <div className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <dt className="font-bold text-slate-600">Exam Name</dt>
                  <dd className="sm:col-span-2 text-[#182B45] font-bold">{exam.name}</dd>
                </div>
                <div className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <dt className="font-bold text-slate-600">Conducting Authority</dt>
                  <dd className="sm:col-span-2 text-[#182B45] font-semibold">{exam.authority}</dd>
                </div>
                <div className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <dt className="font-bold text-slate-600">Examination Mode</dt>
                  <dd className="sm:col-span-2 text-[#182B45] font-medium">{exam.examMode || 'Computer Based Test (CBT)'}</dd>
                </div>
                <div className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <dt className="font-bold text-slate-600">Question Type</dt>
                  <dd className="sm:col-span-2 text-[#182B45] font-medium">{exam.questionType || 'Multiple Choice Questions (MCQs)'}</dd>
                </div>
                <div className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <dt className="font-bold text-slate-600">Selection Process</dt>
                  <dd className="sm:col-span-2 text-[#182B45]">
                    {selectionSteps.length > 1 ? (
                      <ol className="list-decimal pl-4 space-y-1 font-medium">
                        {selectionSteps.map((step, idx) => (
                          <li key={idx}>{step.replace(/^\d+\.\s*/, '')}</li>
                        ))}
                      </ol>
                    ) : (
                      <span className="font-medium leading-relaxed">{exam.selectionProcess}</span>
                    )}
                  </dd>
                </div>
                <div className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <dt className="font-bold text-slate-600">Eligibility & Age Limit</dt>
                  <dd className="sm:col-span-2 text-[#182B45] leading-relaxed">
                    <div>{exam.qualification}</div>
                    {exam.ageLimit && <div className="text-xs text-slate-500 mt-0.5">Age Limit: {exam.ageLimit}</div>}
                  </dd>
                </div>
                <div className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <dt className="font-bold text-slate-600">Languages</dt>
                  <dd className="sm:col-span-2 text-[#182B45]">
                    {(exam.languages || []).join(', ')}
                  </dd>
                </div>
              </dl>
            </div>

            <aside className="space-y-4">
              {/* Notification Number, Publication Date & Official PDF Box */}
              <div className="bg-white rounded-2xl border border-[#E3EAF2] p-5 space-y-3">
                <h3 className="font-heading font-bold text-sm text-[#12345A] flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#2468B4]" />
                  <span>Notification Reference & PDF</span>
                </h3>

                <dl className="space-y-2 text-xs">
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Notification Number
                    </dt>
                    <dd className="font-semibold text-[#182B45] mt-0.5">
                      {exam.notificationNumber || exam.officialNotificationRef}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Publication Date
                    </dt>
                    <dd className="font-semibold text-[#182B45] mt-0.5">
                      {exam.notificationPublicationDate || (isProvisional ? 'Pending Official Publication' : exam.lastVerifiedDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Verification Status
                    </dt>
                    <dd className={`font-bold mt-0.5 ${isProvisional ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {exam.verificationStatus}
                    </dd>
                  </div>
                </dl>

                <div className="pt-2 space-y-2">
                  {pdfUrl ? (
                    isFirestoreFileRef(pdfUrl) ? (
                      <button
                        type="button"
                        onClick={() => openOrDownloadDocument(pdfUrl, exam.shortName || exam.name || 'syllabus', { download: true })}
                        className="w-full py-2.5 px-3.5 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Download className="w-4 h-4 text-[#F2BE4F]" />
                          <span>{exam.syllabusPdfLabel || 'Official Notification PDF'}</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    ) : (
                      <a
                        href={pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2.5 px-3.5 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold flex items-center justify-between transition-colors"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Download className="w-4 h-4 text-[#F2BE4F]" />
                          <span>{exam.syllabusPdfLabel || 'Official Notification PDF'}</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    )
                  ) : (
                    <div className="rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] p-3 text-[11px] text-slate-600 leading-relaxed">
                      <span className="font-bold text-[#182B45] block mb-0.5">Official Notification PDF Pending</span>
                      No official 2026 PDF has been linked yet. Verify on the conducting authority portal before relying on dates or vacancies.
                    </div>
                  )}

                  {officialSiteUrl && (
                    <a
                      href={officialSiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3.5 rounded-xl bg-[#EAF3FF] hover:bg-[#dcebff] text-[#12345A] text-xs font-bold flex items-center justify-between transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#2468B4]" />
                        <span>Official Portal ({exam.officialWebsiteUrl.replace(/^https?:\/\//, '')})</span>
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  )}
                </div>
              </div>

              {/* Version History */}
              <div className="bg-white rounded-2xl border border-[#E3EAF2] p-5 space-y-2.5">
                <h3 className="font-heading font-bold text-sm text-[#12345A] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#2468B4]" />
                  <span>Version History</span>
                </h3>
                <div className="space-y-2 text-xs">
                  {(exam.versionHistory || []).map((ver) => (
                    <div key={ver.version} className="p-3 rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] space-y-1">
                      <div className="flex items-center justify-between font-bold text-[#12345A]">
                        <span>{ver.version}</span>
                        <span className="tabular-nums text-slate-500">{ver.updatedAt}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">{ver.notes}</p>
                    </div>
                  ))}
                  {activeVersion && activeVersion.notes && (
                    <p className="text-[11px] text-slate-500">
                      Viewing {activeVersion.version} ({activeVersion.year})
                    </p>
                  )}
                </div>
              </div>
            </aside>
          </section>
        )}

        {/* SECTION 2: CBT EXAM PATTERN, CBAT DETAILS & FINAL SELECTION PROCESS */}
        {showPattern && (
          <section aria-label="CBT Exam Pattern, CBAT, and Final Selection" className="space-y-5">
            {/* Stage-Wise Exam Pattern Tables */}
            <div className="space-y-4">
              {(exam.examPattern || []).map((block, bIdx) => {
                const numericQuestionsSum = (block.sections || []).reduce(
                  (acc, s) => acc + (Number.isFinite(Number(s.questions)) ? Number(s.questions) : 0),
                  0
                );
                const numericMarksSum = (block.sections || []).reduce(
                  (acc, s) => acc + (Number.isFinite(Number(s.marks)) ? Number(s.marks) : 0),
                  0
                );
                const totalQ = block.total?.questions ?? (numericQuestionsSum > 0 ? numericQuestionsSum : null);
                const totalM = block.total?.marks ?? (numericMarksSum > 0 ? numericMarksSum : null);

                return (
                  <div key={bIdx} className="bg-white rounded-2xl border border-[#E3EAF2] overflow-hidden">
                    <div className="px-5 py-4 bg-[#F6F8FC] border-b border-[#E3EAF2] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h2 className="font-heading font-extrabold text-base sm:text-lg text-[#12345A]">
                        {block.stageName}
                      </h2>
                      <div className="text-xs font-semibold text-slate-600 tabular-nums">
                        Duration: <strong className="text-[#182B45]">{exam.duration}</strong>
                        {exam.positiveMarking && (
                          <>
                            <span className="mx-2 text-slate-300">·</span>
                            <span className="text-emerald-700 font-bold">{exam.positiveMarking}</span>
                          </>
                        )}
                        <span className="mx-2 text-slate-300">·</span>
                        <span className="text-amber-700 font-bold">Negative: {exam.negativeMarking}</span>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 bg-slate-50/70">
                            <th className="py-2.5 px-5 font-bold">Subject</th>
                            <th className="py-2.5 px-4 font-bold text-right tabular-nums">Questions</th>
                            <th className="py-2.5 px-5 font-bold text-right tabular-nums">Marks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(block.sections || []).map((sec, sIdx) => (
                            <tr key={sIdx} className="hover:bg-slate-50/60">
                              <td className="py-3 px-5 font-medium text-[#182B45]">{sec.subject}</td>
                              <td className="py-3 px-4 text-right font-semibold text-slate-700 tabular-nums">
                                {sec.questions}
                              </td>
                              <td className="py-3 px-5 text-right font-bold text-[#12345A] tabular-nums">
                                {sec.marks}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        {totalQ !== null && totalM !== null && (
                          <tfoot>
                            <tr className="border-t-2 border-[#E3EAF2] bg-[#EAF3FF]/50 font-heading font-extrabold text-[#12345A]">
                              <td className="py-3 px-5">Total</td>
                              <td className="py-3 px-4 text-right tabular-nums">{totalQ}</td>
                              <td className="py-3 px-5 text-right tabular-nums">{totalM}</td>
                            </tr>
                          </tfoot>
                        )}
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Dedicated CBAT Section (when applicable) */}
            {exam.cbatDetails && (
              <div className="bg-white rounded-2xl border border-[#E3EAF2] p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h2 className="font-heading font-extrabold text-lg text-[#12345A] flex items-center gap-2">
                    <Wrench className="w-5 h-5 text-[#2468B4]" />
                    <span>Computer Based Aptitude Test (CBAT)</span>
                  </h2>
                  <span className="text-xs font-bold text-[#2468B4] uppercase tracking-wider">
                    Mandatory Qualifying & Merit Stage
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
                  {exam.cbatDetails.summary}
                </p>

                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(exam.cbatDetails.rules || []).map((rule, rIdx) => (
                    <div
                      key={rIdx}
                      className="rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] p-3.5 space-y-1"
                    >
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {rule.label}
                      </dt>
                      <dd className="text-xs sm:text-sm font-bold text-[#182B45]">
                        {rule.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {/* Final Selection Process, Merit Weightage & Medical Standards */}
            <div className="bg-white rounded-2xl border border-[#E3EAF2] p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="font-heading font-extrabold text-lg text-[#12345A] flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[#2468B4]" />
                  <span>Final Selection Process & Merit Weightage</span>
                </h2>
                {exam.medicalStandardBadge && (
                  <span className="text-xs font-bold text-emerald-700">
                    Medical Standard: {exam.medicalStandardBadge}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {(exam.stages || []).map((stage, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-[#2468B4] uppercase tabular-nums">Step {idx + 1}</span>
                      <span className={stage.qualifyingOnly ? 'text-amber-700' : 'text-emerald-700'}>
                        {stage.qualifyingOnly ? 'Qualifying / Verification' : 'Merit Weightage'}
                      </span>
                    </div>
                    <h3 className="font-heading font-bold text-sm text-[#182B45]">{stage.name}</h3>
                    <div className="text-[11px] font-semibold text-slate-500">{stage.mode}</div>
                    <p className="text-xs text-slate-600 leading-relaxed pt-1">{stage.description}</p>
                  </div>
                ))}
              </div>

              {/* Merit Weightage + Physical/Skill/DV Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                {Array.isArray(exam.meritWeightage) && exam.meritWeightage.length > 0 ? (
                  <div className="rounded-xl bg-[#EAF3FF]/50 border border-[#D4E4FA] p-4 space-y-2.5">
                    <h3 className="font-heading font-bold text-sm text-[#12345A] flex items-center gap-2">
                      <Scale className="w-4 h-4 text-[#2468B4]" />
                      <span>Final Merit Weightage</span>
                    </h3>
                    <div className="space-y-2">
                      {exam.meritWeightage.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between text-xs bg-white rounded-lg px-3 py-2 border border-[#E3EAF2]"
                        >
                          <span className="font-semibold text-[#182B45]">{item.stage}</span>
                          <span className="font-heading font-extrabold text-sm text-[#12345A] tabular-nums">
                            {item.weightage}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] p-4 space-y-2">
                    <h3 className="font-heading font-bold text-sm text-[#12345A] flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-[#2468B4]" />
                      <span>Skill, Typing & Aptitude Tests</span>
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {exam.skillTestDetails || 'No separate skill test or typing test prescribed for this examination.'}
                    </p>
                  </div>
                )}

                <div className="rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] p-4 space-y-2">
                  <h3 className="font-heading font-bold text-sm text-[#12345A] flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#2468B4]" />
                    <span>Medical Standard & Physical Criteria</span>
                  </h3>
                  {exam.physicalStandards ? (
                    <dl className="space-y-1.5 text-xs text-slate-600">
                      {exam.physicalStandards.maleHeight && (
                        <div>
                          <dt className="font-bold text-slate-800 inline">Male Height: </dt>
                          <dd className="inline">{exam.physicalStandards.maleHeight}</dd>
                        </div>
                      )}
                      {exam.physicalStandards.femaleHeight && (
                        <div>
                          <dt className="font-bold text-slate-800 inline">Female Height: </dt>
                          <dd className="inline">{exam.physicalStandards.femaleHeight}</dd>
                        </div>
                      )}
                      {exam.physicalStandards.maleChest && (
                        <div>
                          <dt className="font-bold text-slate-800 inline">Male Chest: </dt>
                          <dd className="inline">{exam.physicalStandards.maleChest}</dd>
                        </div>
                      )}
                      {exam.physicalStandards.running && (
                        <div>
                          <dt className="font-bold text-slate-800 inline">Running / PET: </dt>
                          <dd className="inline">{exam.physicalStandards.running}</dd>
                        </div>
                      )}
                      {exam.physicalStandards.otherEvents && (
                        <div>
                          <dt className="font-bold text-slate-800 inline">Other Events: </dt>
                          <dd className="inline">{exam.physicalStandards.otherEvents}</dd>
                        </div>
                      )}
                      {exam.physicalStandards.medicalStandard && (
                        <div>
                          <dt className="font-bold text-slate-800 inline">Medical Standards: </dt>
                          <dd className="inline">{exam.physicalStandards.medicalStandard}</dd>
                        </div>
                      )}
                    </dl>
                  ) : (
                    <p className="text-xs text-slate-500">
                      No physical efficiency test (PET/PST) required. Standard Govt medical fitness at joining.
                    </p>
                  )}
                </div>

                <div className="rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] p-4 space-y-2">
                  <h3 className="font-heading font-bold text-sm text-[#12345A] flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#2468B4]" />
                    <span>Document Verification & Interview</span>
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {exam.interviewDetails || 'Document Verification followed by final merit allotment.'}
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* SECTION 3: COMPLETE SUBJECT-WISE & TOPIC-WISE EXPANDABLE SYLLABUS */}
        {showSyllabus && (
          <section aria-label="Complete Subject-Wise Syllabus" className="space-y-5">
            {/* Subject Filter + Topic Search + Expand Controls */}
            <div className="bg-white rounded-2xl border border-[#E3EAF2] p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading font-extrabold text-lg text-[#12345A]">
                    Complete Subject-Wise Syllabus
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                    Expand any subject or topic group below to view subtopics and mark completed study units.
                    {' '}
                    <span className="font-semibold text-emerald-700">
                      {isProvisional ? 'Syllabus Framework' : 'Official Topic'}
                    </span>
                    {' · '}
                    <span className="font-semibold text-amber-700">Additional Preparation</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={topicSearch}
                    onChange={(e) => setTopicSearch(e.target.value)}
                    placeholder="Filter subjects or topics (e.g., Number System, Kinetic Energy, Venn Diagrams, Syllogism)..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={expandAllInView}
                    className="px-3 py-2 rounded-xl bg-[#EAF3FF] text-[#12345A] hover:bg-[#dcebff] text-xs font-bold cursor-pointer"
                  >
                    Expand All
                  </button>
                  <button
                    type="button"
                    onClick={collapseAllInView}
                    className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold cursor-pointer"
                  >
                    Collapse All
                  </button>
                </div>
              </div>

              {/* Subject Switcher Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
                <button
                  type="button"
                  onClick={() => setActiveSubjectId('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                    activeSubjectId === 'all'
                      ? 'bg-[#12345A] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All Subjects ({(exam.subjects || []).length})
                </button>
                {(exam.subjects || []).map((subj) => (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => setActiveSubjectId(subj.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                      activeSubjectId === subj.id
                        ? 'bg-[#12345A] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {subj.shortName || subj.name} ({(subj.chapters || []).length})
                  </button>
                ))}
              </div>
            </div>

            {/* Subject & Chapter Accordions */}
            {filteredSubjects.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E3EAF2] p-8 text-center space-y-2">
                <p className="text-sm font-bold text-[#182B45]">
                  No chapters matched &ldquo;{topicSearch}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTopicSearch('');
                    setActiveSubjectId('all');
                  }}
                  className="text-xs font-bold text-[#2468B4] hover:underline cursor-pointer"
                >
                  Reset syllabus search
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredSubjects.map((subj) => {
                  const subjChapterKeys = (subj.chapters || []).map((ch) => `${subj.id}__${ch.id}`);
                  const subjDoneCount = subjChapterKeys.filter((k) => completedSet.has(k)).length;
                  const isSubjectOpen = expandedSubjects[subj.id] !== false;

                  return (
                    <div
                      key={subj.id}
                      className="bg-white rounded-2xl border border-[#E3EAF2] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSubjectAccordion(subj.id)}
                        aria-expanded={isSubjectOpen}
                        className="w-full text-left px-5 py-4 bg-[#F6F8FC] hover:bg-[#edf3fb] border-b border-[#E3EAF2] flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-[#2468B4] uppercase tracking-wider">
                            {subj.stageTag || 'All Stages'}
                          </div>
                          <h3 className="font-heading font-extrabold text-base sm:text-lg text-[#12345A]">
                            {subj.name}
                          </h3>
                          {subj.description && (
                            <p className="text-xs text-slate-500 mt-0.5">{subj.description}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs font-bold text-slate-600 tabular-nums">
                            {subjDoneCount}/{subj.chapters.length} Done
                          </span>
                          {isSubjectOpen ? (
                            <ChevronDown className="w-4 h-4 text-[#12345A]" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-[#12345A]" />
                          )}
                        </div>
                      </button>

                      {isSubjectOpen && (
                        <div className="divide-y divide-slate-100">
                          {subj.chapters.map((chapter, chIdx) => {
                            const key = `${subj.id}__${chapter.id}`;
                            const isOpen = !!expandedChapters[key];
                            const isDone = completedSet.has(key);
                            const isRecommended = chapter.topicType === 'recommended';

                            return (
                              <div key={key} className="transition-colors">
                                <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                                  <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleChapterCheck(key)}
                                      aria-label={`Mark ${chapter.title} as completed`}
                                      className="text-[#2468B4] hover:text-[#12345A] shrink-0 cursor-pointer"
                                    >
                                      {isDone ? (
                                        <CheckSquare className="w-4.5 h-4.5 text-emerald-600" />
                                      ) : (
                                        <Square className="w-4.5 h-4.5 text-slate-300" />
                                      )}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => toggleChapterAccordion(key)}
                                      aria-expanded={isOpen}
                                      className="text-left min-w-0 flex-1 flex items-center gap-2 cursor-pointer"
                                    >
                                      <span className="text-xs font-bold text-slate-400 tabular-nums shrink-0">
                                        {String(chIdx + 1).padStart(2, '0')}
                                      </span>
                                      <span
                                        className={`font-semibold text-xs sm:text-sm ${
                                          isDone ? 'text-emerald-800 line-through decoration-emerald-400/60' : 'text-[#182B45]'
                                        }`}
                                      >
                                        {chapter.title}
                                      </span>
                                    </button>
                                  </div>

                                  <div className="flex items-center gap-3 shrink-0">
                                    <span
                                      className={`text-[10px] font-bold uppercase tracking-wider ${
                                        isRecommended ? 'text-amber-700' : 'text-emerald-700'
                                      }`}
                                    >
                                      {isRecommended
                                        ? 'Additional Prep'
                                        : isProvisional
                                          ? 'Syllabus'
                                          : 'Official'}
                                    </span>
                                    <span className="hidden sm:inline text-[11px] text-slate-400 tabular-nums">
                                      {(chapter.subtopics || []).length} topics
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleChapterAccordion(key)}
                                      aria-label={isOpen ? 'Collapse chapter' : 'Expand chapter'}
                                      className="p-1 text-slate-500 hover:text-[#12345A] cursor-pointer"
                                    >
                                      {isOpen ? (
                                        <ChevronDown className="w-4 h-4" />
                                      ) : (
                                        <ChevronRight className="w-4 h-4" />
                                      )}
                                    </button>
                                  </div>
                                </div>

                                {isOpen && (
                                  <div className="px-10 sm:px-12 pb-4 pt-1 bg-[#F6F8FC]/60">
                                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-700">
                                      {(chapter.subtopics || []).map((sub, sIdx) => (
                                        <li key={sIdx} className="leading-relaxed">
                                          {sub}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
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

            {/* Practical / Stage-Specific Requirements when not covered by cbatDetails */}
            {!exam.cbatDetails &&
              Array.isArray(exam.practicalTechnicalTopics) &&
              exam.practicalTechnicalTopics.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#E3EAF2] p-5 sm:p-6 space-y-3">
                  <h3 className="font-heading font-bold text-base text-[#12345A] flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-[#2468B4]" />
                    <span>Practical, Technical & Stage-Specific Requirements</span>
                  </h3>
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-700 list-disc pl-5">
                    {exam.practicalTechnicalTopics.map((item, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
          </section>
        )}

        {/* SECTION 4: IMPORTANT PREPARATION TOPICS & PRACTICE RESOURCES */}
        {showResources && (
          <section aria-label="Important Preparation Topics and Official Resources" className="space-y-5">
            {Array.isArray(exam.importantPreparationTopics) && exam.importantPreparationTopics.length > 0 && (
              <div className="bg-white rounded-2xl border border-[#E3EAF2] p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="font-heading font-extrabold text-lg text-[#12345A]">
                      Important Preparation Topics
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Additional preparation priorities derived from the syllabus areas above — clearly separate from official notification rules.
                    </p>
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 shrink-0">
                    Additional Preparation
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {exam.importantPreparationTopics.map((group, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] p-4 space-y-2.5"
                    >
                      <h3 className="font-heading font-bold text-sm text-[#12345A]">
                        {group.category}
                      </h3>
                      <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                        {(group.items || []).map((item, iIdx) => (
                          <li key={iIdx} className="leading-relaxed">
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-white rounded-2xl border border-[#E3EAF2] p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 text-[#12345A]">
                  <ShieldCheck className={`w-5 h-5 ${isProvisional ? 'text-amber-600' : 'text-emerald-600'}`} />
                  <h2 className="font-heading font-extrabold text-lg">
                    Official Notification & Syllabus References
                  </h2>
                </div>

                <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
                  <p>
                    <strong>Notification Number:</strong> {exam.notificationNumber || exam.officialNotificationRef}
                  </p>
                  <p>
                    <strong>Publication Date:</strong>{' '}
                    {exam.notificationPublicationDate || (isProvisional ? 'Pending Official Publication' : exam.lastVerifiedDate)}
                  </p>
                  <p>
                    <strong>Verification Status:</strong> {exam.verificationStatus}
                  </p>
                </div>

                <div className="space-y-2.5 pt-2">
                  {pdfUrl ? (
                    isFirestoreFileRef(pdfUrl) ? (
                      <button
                        type="button"
                        onClick={() => openOrDownloadDocument(pdfUrl, exam.shortName || exam.name || 'syllabus', { download: true })}
                        className="w-full py-3 px-4 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Download className="w-4 h-4 text-[#F2BE4F]" />
                          <span>{exam.syllabusPdfLabel || 'Download Official Syllabus / Paper PDF'}</span>
                        </span>
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    ) : (
                      <a
                        href={pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-3 px-4 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold flex items-center justify-between transition-colors"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Download className="w-4 h-4 text-[#F2BE4F]" />
                          <span>{exam.syllabusPdfLabel || 'Download Official Syllabus / Paper PDF'}</span>
                        </span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )
                  ) : (
                    <div className="rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] p-3.5 text-xs text-slate-600 leading-relaxed">
                      Official Notification PDF link will appear here once verified against the published RRB recruitment notification.
                    </div>
                  )}

                  {officialSiteUrl && (
                    <a
                      href={officialSiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-3 px-4 rounded-xl bg-[#EAF3FF] hover:bg-[#dcebff] text-[#12345A] text-xs font-bold flex items-center justify-between transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#2468B4]" />
                        <span>Visit Official Authority Portal ({exam.officialWebsiteUrl.replace(/^https?:\/\//, '')})</span>
                      </span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E3EAF2] p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 text-[#12345A]">
                  <Target className="w-5 h-5 text-[#2468B4]" />
                  <h2 className="font-heading font-extrabold text-lg">
                    Practice & Preparation Resources
                  </h2>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  Pair this chapter-wise syllabus checklist with real CBT mock tests, verified previous-year question papers, and daily GK capsules on ExamQuestHub.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <Link
                    to={exam.linkedMockCategory ? `/mocks/category/${exam.linkedMockCategory}` : '/mocks'}
                    className="p-3.5 rounded-xl border border-[#E3EAF2] hover:border-[#2468B4] hover:bg-[#EAF3FF]/40 transition-colors space-y-1"
                  >
                    <div className="font-heading font-bold text-xs text-[#12345A]">Online Mock Tests</div>
                    <div className="text-[11px] text-slate-500">Real CBT interface with negative marking</div>
                  </Link>

                  <Link
                    to="/previous-papers"
                    className="p-3.5 rounded-xl border border-[#E3EAF2] hover:border-[#2468B4] hover:bg-[#EAF3FF]/40 transition-colors space-y-1"
                  >
                    <div className="font-heading font-bold text-xs text-[#12345A]">Previous Year Papers</div>
                    <div className="text-[11px] text-slate-500">Official shift-wise question papers & keys</div>
                  </Link>

                  <Link
                    to="/gk-practice"
                    className="p-3.5 rounded-xl border border-[#E3EAF2] hover:border-[#2468B4] hover:bg-[#EAF3FF]/40 transition-colors space-y-1"
                  >
                    <div className="font-heading font-bold text-xs text-[#12345A]">Daily GK & Subject MCQs</div>
                    <div className="text-[11px] text-slate-500">Topic-wise bilingual practice bank</div>
                  </Link>

                  <Link
                    to="/study-material"
                    className="p-3.5 rounded-xl border border-[#E3EAF2] hover:border-[#2468B4] hover:bg-[#EAF3FF]/40 transition-colors space-y-1"
                  >
                    <div className="font-heading font-bold text-xs text-[#12345A]">Study Capsules & Notes</div>
                    <div className="text-[11px] text-slate-500">Revision PDFs & subject guides</div>
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
