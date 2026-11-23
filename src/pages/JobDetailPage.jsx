import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Building2,
  Clock,
  GraduationCap,
  FileText,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  Share2,
  Check,
  Copy,
  Info,
  Bookmark,
  Bell,
  MapPin,
  Briefcase,
  BookOpen,
  CheckSquare,
  ListChecks,
  Globe
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import {
  getUpdateById,
  getUpdates,
  subscribeToUserJobProfile,
  toggleSavedJob,
  recordRecentlyViewedJob,
  toggleJobReminder
} from '../firebase/firestoreService.js';
import useSeo from '../hooks/useSeo.js';
import { buildJobPageSeo, buildNotFoundSeo, getOrigin } from '../utils/seo.js';
import StatusBadge from '../components/StatusBadge.jsx';
import Breadcrumbs from '../components/Breadcrumbs.jsx';
import SkeletonLoader from '../components/SkeletonLoader.jsx';
import JobCard from '../components/JobCard.jsx';
import AgencyLogo from '../components/AgencyLogo.jsx';
import { formatDisplayDate } from '../utils/notificationStatus.js';
import useAutoStatusRefresh from '../hooks/useAutoStatusRefresh.js';
import { sanitizeDocumentUrl, sanitizeExternalUrl } from '../utils/security.js';
import {
  NOT_SPECIFIED_LABEL,
  QUALIFICATION_MAP,
  normalizeJobRecord,
  getSimilarJobs
} from '../utils/jobEngine.js';

export default function JobDetailPage() {
  const { slug } = useParams();
  const { language, t } = useLanguage();
  const { currentUser } = useAuth();
  useAutoStatusRefresh();

  const [rawJob, setRawJob] = useState(null);
  const [similarRaw, setSimilarRaw] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [userProfile, setUserProfile] = useState({
    savedJobIds: [],
    reminders: []
  });

  useEffect(() => {
    const unsub = subscribeToUserJobProfile((prof) => {
      if (prof) setUserProfile(prof);
    }, currentUser?.uid || null);
    return () => unsub();
  }, [currentUser?.uid]);

  useEffect(() => {
    let cancelled = false;
    async function loadDetail() {
      setLoading(true);
      try {
        const item = await getUpdateById(slug);
        if (cancelled) return;
        setRawJob(item);
        if (item) {
          recordRecentlyViewedJob(item, currentUser?.uid || null).catch(() => {});
          const all = await getUpdates(false);
          if (!cancelled) {
            setSimilarRaw(getSimilarJobs(item, all, 3, language));
          }
        } else {
          setSimilarRaw([]);
        }
      } catch (err) {
        console.error('Failed to load job detail:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadDetail();
    return () => {
      cancelled = true;
    };
  }, [slug, language, currentUser?.uid]);

  useSeo(
    rawJob
      ? buildJobPageSeo(rawJob, getOrigin())
      : loading
        ? null
        : buildNotFoundSeo(`/jobs/${slug}`, 'Notification Not Found')
  );

  const job = useMemo(
    () => (rawJob ? normalizeJobRecord(rawJob, language) : null),
    [rawJob, language]
  );

  const isSaved = !!(job && (userProfile.savedJobIds || []).includes(job.id));
  const hasReminder = !!(
    job && (userProfile.reminders || []).some((r) => r && r.jobId === job.id)
  );

  const handleShare = () => {
    if (!job) return;
    if (navigator.share) {
      navigator
        .share({
          title: job.titleText,
          url: window.location.href
        })
        .catch(() => {});
    } else if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  const handleWhatsAppShare = () => {
    if (!job) return;
    const formattedLast = job.lastDate ? formatDisplayDate(job.lastDate) : NOT_SPECIFIED_LABEL;
    const text = encodeURIComponent(
      `*${job.titleText}*\nOrganization: ${job.organizationText}\nLast Date: ${formattedLast}\nVerified Details: ${window.location.href}`
    );
    const link = document.createElement('a');
    link.href = `https://api.whatsapp.com/send?text=${text}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  if (loading) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8">
        <SkeletonLoader count={1} type="card" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 text-center">
        <div className="bg-white rounded-3xl p-8 border border-slate-200 max-w-md mx-auto">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h2 className="text-xl font-bold text-slate-800">Notification Not Found</h2>
          <p className="text-xs text-slate-500 mt-2 mb-6">
            The requested recruitment record does not exist or may have been removed.
          </p>
          <Link
            to="/jobs"
            className="px-4 py-2 bg-[#12345A] text-white text-xs font-semibold rounded-xl"
          >
            Back to Jobs Portal
          </Link>
        </div>
      </div>
    );
  }

  const displayStatus = job.isClosingSoon ? 'Closing Soon' : job.effectiveStatus;
  const applyHref = sanitizeExternalUrl(job.applyUrl || job.officialUrl || '', '');
  const safePdfUrl = sanitizeDocumentUrl(job.pdfUrl, '');
  const safeOfficialWebsite = sanitizeExternalUrl(job.officialWebsite || job.officialUrl || '', '');

  const qualCategoryLabels = (job.qualificationCategories || [])
    .map((id) => QUALIFICATION_MAP[id]?.label)
    .filter(Boolean);

  const categoryVacancyEntries =
    job.categoryWiseVacancies && typeof job.categoryWiseVacancies === 'object'
      ? Object.entries(job.categoryWiseVacancies).filter(
          ([, v]) => v !== null && v !== undefined && String(v).trim() !== ''
        )
      : [];

  const requiredDocsList = Array.isArray(job.requiredDocuments)
    ? job.requiredDocuments.filter(Boolean)
    : typeof job.requiredDocuments === 'string' && job.requiredDocuments.trim()
      ? job.requiredDocuments.split(/\r?\n|;/).map((s) => s.trim()).filter(Boolean)
      : [];

  const streamsList = Array.isArray(job.streams)
    ? job.streams.filter(Boolean)
    : typeof job.streams === 'string' && job.streams.trim()
      ? job.streams.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

  const certificationsList = Array.isArray(job.certifications)
    ? job.certifications.filter(Boolean)
    : typeof job.certifications === 'string' && job.certifications.trim()
      ? job.certifications.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

  return (
    <div className="max-w-[1200px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-8 pb-52 sm:pb-56 lg:pb-12">
      <Breadcrumbs
        items={[
          { label: t('navJobs') || 'Latest Jobs', to: '/jobs' },
          { label: job.titleText }
        ]}
      />

      {/* Main Header Card */}
      <div className="bg-white rounded-3xl p-5 sm:p-8 border border-[#E3EAF2] shadow-xs space-y-6">
        {/* Top Metadata + Status */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-semibold">
            <span className="text-[#2468B4] font-bold flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              <span>{job.organizationText}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>{job.departmentText || job.category || NOT_SPECIFIED_LABEL}</span>
            <span aria-hidden="true">·</span>
            <span>
              {job.jobType} ({job.sector})
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span>{job.locationDisplay}</span>
            </span>
          </div>

          <StatusBadge
            status={displayStatus}
            subtext={
              job.isUpcoming && job.startDate
                ? `Starts ${formatDisplayDate(job.startDate)}`
                : job.isClosingSoon && job.daysRemaining !== null
                  ? job.daysRemaining === 0
                    ? 'Closes Today'
                    : `${job.daysRemaining} days left`
                  : job.isOpen && job.lastDate
                    ? `Until ${formatDisplayDate(job.lastDate)}`
                    : job.isClosed && job.lastDate
                      ? `Closed on ${formatDisplayDate(job.lastDate)}`
                      : ''
            }
          />
        </div>

        {/* Title & Logo */}
        <div className="flex items-start gap-4">
          <AgencyLogo org={job.organization} size="xl" />
          <div className="space-y-1.5 min-w-0">
            <h1 className="font-heading font-extrabold text-xl sm:text-3xl lg:text-4xl text-[#182B45] leading-tight">
              {job.titleText}
            </h1>
            <p className="text-xs sm:text-sm font-semibold text-slate-600">
              Notification / Advt No.:{' '}
              <span className="text-[#12345A] font-bold">
                {job.recruitmentNumber || NOT_SPECIFIED_LABEL}
              </span>
              {job.examName ? ` · Exam: ${job.examName}` : ''}
            </p>
          </div>
        </div>

        {/* Quick Facts Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-[#F6F8FC] p-4 rounded-2xl border border-[#E3EAF2] tabular-nums">
          <div>
            <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider block">
              Published Date
            </span>
            <span className="text-xs sm:text-sm font-bold text-[#182B45]">
              {job.publishedAt ? formatDisplayDate(job.publishedAt) : NOT_SPECIFIED_LABEL}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider block">
              Application Start
            </span>
            <span className="text-xs sm:text-sm font-bold text-[#182B45]">
              {job.startDate ? formatDisplayDate(job.startDate) : NOT_SPECIFIED_LABEL}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider block">
              Last Date to Apply
            </span>
            <span className={`text-xs sm:text-sm font-bold ${job.isClosed ? 'text-slate-500' : 'text-amber-900'}`}>
              {job.lastDate ? formatDisplayDate(job.lastDate) : NOT_SPECIFIED_LABEL}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider block">
              Total Vacancies
            </span>
            <span className="text-xs sm:text-sm font-bold text-emerald-800">
              {job.vacancies || (job.vacanciesCount > 0 ? job.vacanciesCount.toLocaleString('en-IN') : NOT_SPECIFIED_LABEL)}
            </span>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider block">
              Salary / Pay Scale
            </span>
            <span className="text-xs sm:text-sm font-bold text-[#12345A] line-clamp-1">
              {job.salaryText || NOT_SPECIFIED_LABEL}
            </span>
          </div>
        </div>

        {/* Action Buttons Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {job.isOpen && applyHref && (
              <a
                href={applyHref}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden lg:inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs sm:text-sm font-bold rounded-xl transition-all shadow-sm whitespace-nowrap"
              >
                <span>
                  {job.type === 'admit-card'
                    ? t('downloadAdmitCard')
                    : job.type === 'result'
                      ? t('checkResult')
                      : 'Apply Now'}
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            {job.isUpcoming && (
              <div className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-blue-50 text-blue-700 border border-blue-200 text-xs sm:text-sm font-bold rounded-xl cursor-default">
                <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  {job.startDate ? `Applications Open on ${formatDisplayDate(job.startDate)}` : 'Applications Starting Soon'}
                </span>
              </div>
            )}

            {job.isClosed && (
              <div className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-slate-100 text-slate-600 border border-slate-300 text-xs sm:text-sm font-bold rounded-xl cursor-not-allowed">
                <AlertCircle className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  {job.lastDate ? `Applications Closed on ${formatDisplayDate(job.lastDate)}` : 'Applications Closed'}
                </span>
              </div>
            )}

            {safePdfUrl && (
              <a
                href={safePdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap"
              >
                <FileText className="w-4 h-4 text-red-500" />
                <span>Download Notification PDF</span>
              </a>
            )}
          </div>

          {/* Save, Reminder & Share */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => toggleSavedJob(job.id, currentUser?.uid || null)}
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                isSaved
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
              <span>{isSaved ? 'Saved' : 'Save Job'}</span>
            </button>

            {!job.isClosed && (
              <button
                type="button"
                onClick={() => toggleJobReminder(job, currentUser?.uid || null)}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  hasReminder
                    ? 'bg-blue-50 border-blue-200 text-[#12345A]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Bell className={`w-4 h-4 ${hasReminder ? 'fill-current text-[#2468B4]' : ''}`} />
                <span>{hasReminder ? 'Reminder On' : 'Remind Me'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="px-3 py-2.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold transition-colors cursor-pointer"
            >
              WhatsApp
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              title="Share / Copy link"
              aria-label="Share job link"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: All 20 Verification & Portal Fields */}
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Job Overview */}
          <section className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E3EAF2] space-y-4">
            <h2 className="font-heading font-bold text-lg text-[#182B45] flex items-center gap-2">
              <Info className="w-5 h-5 text-[#2468B4]" />
              <span>Job Overview</span>
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed">
              {job.summaryText || NOT_SPECIFIED_LABEL}
            </p>
            {job.descriptionText && (
              <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line pt-1">
                {job.descriptionText}
              </p>
            )}
          </section>

          {/* 2. Vacancies & Category-wise Breakdown */}
          <section className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E3EAF2] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading font-bold text-lg text-[#182B45] flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-[#16845D]" />
                <span>Vacancy Details</span>
              </h2>
              <span className="text-sm font-extrabold text-emerald-800 tabular-nums">
                Total: {job.vacancies || (job.vacanciesCount > 0 ? job.vacanciesCount.toLocaleString('en-IN') : NOT_SPECIFIED_LABEL)}
              </span>
            </div>

            {categoryVacancyEntries.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                {categoryVacancyEntries.map(([catKey, catCount]) => (
                  <div
                    key={catKey}
                    className="p-3 rounded-xl bg-[#F6F8FC] border border-slate-200/80 text-center"
                  >
                    <span className="text-[11px] font-bold uppercase text-slate-500 block">
                      {catKey}
                    </span>
                    <span className="text-base font-extrabold text-[#12345A]">
                      {String(catCount)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-slate-600">
                Category-wise Vacancies: <span className="font-semibold text-slate-800">{NOT_SPECIFIED_LABEL}</span>
              </p>
            )}
          </section>

          {/* 3. Eligibility, Age, Salary, Selection, Fee & Important Dates */}
          <section className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E3EAF2] space-y-5">
            <h2 className="font-heading font-bold text-lg text-[#182B45] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#16845D]" />
              <span>Eligibility, Pay Scale &amp; Selection Details</span>
            </h2>

            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-slate-500 text-xs uppercase tracking-wider">
                  Organization &amp; Department
                </dt>
                <dd className="sm:col-span-2 text-slate-800 font-medium">
                  {job.organizationText}
                  {job.departmentText ? ` — ${job.departmentText}` : ''}
                </dd>
              </div>

              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-slate-500 text-xs uppercase tracking-wider">
                  Notification Number
                </dt>
                <dd className="sm:col-span-2 text-slate-800 font-medium">
                  {job.recruitmentNumber || NOT_SPECIFIED_LABEL}
                </dd>
              </div>

              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-slate-500 text-xs uppercase tracking-wider">
                  Educational Qualifications
                </dt>
                <dd className="sm:col-span-2 text-slate-800 space-y-1.5">
                  <p className="leading-relaxed">
                    {job.qualificationText || NOT_SPECIFIED_LABEL}
                  </p>
                  {qualCategoryLabels.length > 0 && (
                    <p className="text-xs text-[#2468B4] font-semibold">
                      Eligible Categories: {qualCategoryLabels.join(', ')}
                    </p>
                  )}
                  {streamsList.length > 0 && (
                    <p className="text-xs text-slate-600">
                      Required Subject / Stream: <strong className="text-slate-800">{streamsList.join(', ')}</strong>
                    </p>
                  )}
                  {job.specialization && (
                    <p className="text-xs text-slate-600">
                      Specialization: <strong className="text-slate-800">{job.specialization}</strong>
                    </p>
                  )}
                  {job.experience && (
                    <p className="text-xs text-slate-600">
                      Experience: <strong className="text-slate-800">{job.experience}</strong>
                    </p>
                  )}
                  {certificationsList.length > 0 && (
                    <p className="text-xs text-slate-600">
                      Additional Certifications: <strong className="text-slate-800">{certificationsList.join(', ')}</strong>
                    </p>
                  )}
                </dd>
              </div>

              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-slate-500 text-xs uppercase tracking-wider">
                  Age Limit
                </dt>
                <dd className="sm:col-span-2 text-slate-800 leading-relaxed">
                  {job.ageLimitText || NOT_SPECIFIED_LABEL}
                </dd>
              </div>

              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-slate-500 text-xs uppercase tracking-wider">
                  Age Relaxation
                </dt>
                <dd className="sm:col-span-2 text-slate-800 leading-relaxed">
                  {job.ageRelaxationText || NOT_SPECIFIED_LABEL}
                </dd>
              </div>

              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-slate-500 text-xs uppercase tracking-wider">
                  Salary &amp; Pay Scale
                </dt>
                <dd className="sm:col-span-2 text-slate-800 font-semibold leading-relaxed">
                  {job.salaryText || NOT_SPECIFIED_LABEL}
                </dd>
              </div>

              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-slate-500 text-xs uppercase tracking-wider">
                  Selection Process
                </dt>
                <dd className="sm:col-span-2 text-slate-800 leading-relaxed">
                  {job.selectionProcessText || NOT_SPECIFIED_LABEL}
                </dd>
              </div>

              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <dt className="font-semibold text-slate-500 text-xs uppercase tracking-wider">
                  Application Fee
                </dt>
                <dd className="sm:col-span-2 text-slate-800 leading-relaxed">
                  {job.applicationFeeText || NOT_SPECIFIED_LABEL}
                </dd>
              </div>

              {/* Important Dates Breakdown */}
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2 tabular-nums">
                <dt className="font-semibold text-slate-500 text-xs uppercase tracking-wider">
                  Important Dates (IST)
                </dt>
                <dd className="sm:col-span-2 space-y-2 text-xs">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-600 font-medium">Notification Published:</span>
                    <strong className="text-[#182B45]">
                      {job.publishedAt ? formatDisplayDate(job.publishedAt) : NOT_SPECIFIED_LABEL}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-blue-50/60 border border-blue-200">
                    <span className="text-blue-900 font-medium">Application Start Date:</span>
                    <strong className="text-[#12345A]">
                      {job.startDate ? formatDisplayDate(job.startDate) : NOT_SPECIFIED_LABEL}
                    </strong>
                  </div>
                  <div className={`flex items-center justify-between p-2.5 rounded-xl border ${job.isClosed ? 'bg-slate-100 border-slate-300' : 'bg-amber-50 border-amber-200'}`}>
                    <span className={`${job.isClosed ? 'text-slate-600' : 'text-amber-900'} font-medium`}>Application Last Date:</span>
                    <strong className={`${job.isClosed ? 'text-slate-700' : 'text-amber-950'}`}>
                      {job.lastDate ? `${formatDisplayDate(job.lastDate)} (23:59:59 IST)` : NOT_SPECIFIED_LABEL}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-600 font-medium">Examination Date:</span>
                    <strong className="text-[#12345A]">
                      {job.examDate || NOT_SPECIFIED_LABEL}
                    </strong>
                  </div>
                  {job.admitCardDate && (
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-slate-600 font-medium">Admit Card Date:</span>
                      <strong className="text-[#12345A]">{formatDisplayDate(job.admitCardDate)}</strong>
                    </div>
                  )}
                  {job.resultDate && (
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-slate-600 font-medium">Result Date:</span>
                      <strong className="text-[#12345A]">{formatDisplayDate(job.resultDate)}</strong>
                    </div>
                  )}
                </dd>
              </div>
            </dl>
          </section>

          {/* 4. Examination Pattern & Syllabus */}
          <section className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E3EAF2] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading font-bold text-lg text-[#182B45] flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#2468B4]" />
                <span>Examination Pattern &amp; Syllabus</span>
              </h2>
              {job.syllabusExamId && (
                <Link
                  to={`/syllabus/${job.syllabusExamId}`}
                  className="text-xs font-bold text-[#2468B4] hover:underline"
                >
                  Open Full Interactive Syllabus →
                </Link>
              )}
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Examination Pattern
                </h3>
                <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                  {job.examPattern || NOT_SPECIFIED_LABEL}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Syllabus Overview
                </h3>
                <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                  {job.syllabus || NOT_SPECIFIED_LABEL}
                </p>
              </div>
            </div>
          </section>

          {/* 5. Required Documents & Application Procedure */}
          <section className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E3EAF2] space-y-5">
            <h2 className="font-heading font-bold text-lg text-[#182B45] flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-[#2468B4]" />
              <span>Required Documents &amp; How to Apply</span>
            </h2>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Required Documents
              </h3>
              {requiredDocsList.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {requiredDocsList.map((docItem, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{docItem}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-700">{NOT_SPECIFIED_LABEL}</p>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-100">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Application Procedure
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {job.applicationProcedure || NOT_SPECIFIED_LABEL}
              </p>
            </div>
          </section>

          {/* Statutory Verification Notice */}
          <div className="bg-amber-50/80 rounded-2xl p-5 border border-amber-200 text-xs text-amber-900 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold uppercase tracking-wider text-[11px] block">
                Official Verification Log
              </span>
              <p className="leading-relaxed">
                This notice was verified on{' '}
                <strong>
                  {job.verifiedAt || job.publishedAt
                    ? formatDisplayDate(job.verifiedAt || job.publishedAt)
                    : NOT_SPECIFIED_LABEL}
                </strong>{' '}
                from {job.organizationText} official communications. {t('disclaimerNotice')}
              </p>
            </div>
          </div>
        </div>

        {/* Right Sidebar: Official Sources & Study Links */}
        <aside className="space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-[#E3EAF2] space-y-4">
            <h3 className="font-heading font-bold text-xs text-[#182B45] uppercase tracking-wider">
              Official Links &amp; Notification
            </h3>

            <div className="space-y-2.5 text-xs">
              {job.isOpen && applyHref ? (
                <a
                  href={applyHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full hidden lg:flex items-center justify-between p-3.5 rounded-xl bg-[#12345A] text-white hover:bg-[#0B1F3A] font-bold transition-colors"
                >
                  <span>Direct Application Link</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : job.isUpcoming ? (
                <div className="w-full flex items-center justify-between p-3 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 font-semibold">
                  <span>Opens: {job.startDate ? formatDisplayDate(job.startDate) : 'Soon'}</span>
                  <Clock className="w-4 h-4 text-blue-600" />
                </div>
              ) : job.isClosed ? (
                <div className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-100 text-slate-500 border border-slate-200 font-semibold cursor-not-allowed">
                  <span>Applications Closed</span>
                  <AlertCircle className="w-4 h-4 text-slate-400" />
                </div>
              ) : null}

              {safePdfUrl ? (
                <a
                  href={safePdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 font-semibold transition-colors"
                >
                  <span>Official Notification PDF</span>
                  <FileText className="w-4 h-4 text-red-500" />
                </a>
              ) : (
                <div className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 text-slate-500 border border-slate-200">
                  <span>Official Notification PDF: {NOT_SPECIFIED_LABEL}</span>
                </div>
              )}

              {safeOfficialWebsite ? (
                <a
                  href={safeOfficialWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold transition-colors"
                >
                  <span>Official Website</span>
                  <Globe className="w-4 h-4 text-[#2468B4]" />
                </a>
              ) : (
                <div className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 text-slate-500 border border-slate-200">
                  <span>Official Website: {NOT_SPECIFIED_LABEL}</span>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
              Always submit applications solely on the verified organization portal linked above.
            </div>
          </div>

          {/* Exam Preparation Resources */}
          <div className="bg-gradient-to-br from-[#EAF3FF] to-white rounded-3xl p-6 border border-[#2468B4]/20 space-y-3">
            <h3 className="font-heading font-bold text-sm text-[#12345A]">
              Prepare for this Examination
            </h3>
            <p className="text-xs text-slate-600">
              Access verified syllabus chapters, previous year papers, and mock tests.
            </p>
            <div className="space-y-2 pt-1 text-xs">
              <Link
                to={job.syllabusExamId ? `/syllabus/${job.syllabusExamId}` : '/syllabus'}
                className="block p-2.5 rounded-xl bg-white border border-[#2468B4]/20 text-[#12345A] font-semibold hover:border-[#2468B4]"
              >
                Check Official Exam Syllabus →
              </Link>
              <Link
                to="/mocks"
                className="block p-2.5 rounded-xl bg-white border border-[#2468B4]/20 text-[#12345A] font-semibold hover:border-[#2468B4]"
              >
                Attempt Free Mock Tests →
              </Link>
              <Link
                to="/previous-papers"
                className="block p-2.5 rounded-xl bg-white border border-[#2468B4]/20 text-[#12345A] font-semibold hover:border-[#2468B4]"
              >
                Download Past Papers &amp; Keys →
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {/* Similar Jobs Section */}
      {similarRaw.length > 0 && (
        <section className="pt-6 border-t border-slate-200 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading font-bold text-xl text-[#182B45]">Similar Jobs</h2>
            <Link to="/jobs" className="text-xs font-bold text-[#2468B4] hover:underline">
              Browse All Jobs →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {similarRaw.map((item) => (
              <JobCard
                key={item.id}
                item={item}
                layout="card"
                isSaved={(userProfile.savedJobIds || []).includes(item.id)}
                onToggleSave={(id) => toggleSavedJob(id, currentUser?.uid || null)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Floating Mobile Sticky Action Bar (ONLY for OPEN jobs) */}
      {job.isOpen && applyHref && (
        <div className="lg:hidden fixed bottom-[78px] left-0 right-0 z-[65] bg-white/95 backdrop-blur-md px-4 py-2.5 border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.12)] flex items-center gap-2">
          <a
            href={applyHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 py-3 px-4 bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs sm:text-sm font-bold rounded-xl text-center shadow-xs flex items-center justify-center gap-1.5"
          >
            <span>
              {job.type === 'admit-card'
                ? t('downloadAdmitCard')
                : job.type === 'result'
                  ? t('checkResult')
                  : 'Apply Now'}
            </span>
            <ExternalLink className="w-4 h-4" />
          </a>
          {safePdfUrl && (
            <a
              href={safePdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="py-3 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl flex items-center justify-center gap-1 border border-slate-200 shrink-0"
              title="Official PDF"
            >
              <FileText className="w-4 h-4 text-red-500" />
              <span>PDF</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}
