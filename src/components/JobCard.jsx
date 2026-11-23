import React from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  Calendar,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  MapPin,
  Users,
  ArrowRight,
  ChevronDown,
  Share2,
  Check,
  Bell
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';
import AgencyLogo from './AgencyLogo.jsx';
import StatusBadge from './StatusBadge.jsx';
import { formatDisplayDate } from '../utils/notificationStatus.js';
import { sanitizeDocumentUrl, sanitizeExternalUrl } from '../utils/security.js';
import {
  NOT_SPECIFIED_LABEL,
  QUALIFICATION_MAP,
  normalizeJobRecord
} from '../utils/jobEngine.js';

export default function JobCard({
  item,
  layout = 'card', // 'card' | 'row'
  expanded = false,
  onToggleExpand,
  isSaved = false,
  onToggleSave,
  hasReminder = false,
  onToggleReminder,
  copied = false,
  onShare
}) {
  const { language, t } = useLanguage();
  if (!item) return null;

  const job = item.titleText ? item : normalizeJobRecord(item, language);
  const detailSlug = job.slug || job.id;

  const displayStatus = job.isClosingSoon ? 'Closing Soon' : job.effectiveStatus;
  const applyHref = sanitizeExternalUrl(job.applyUrl || job.officialUrl || '', '');
  const safePdfUrl = sanitizeDocumentUrl(job.pdfUrl, '');

  const qualLabelList = (job.qualificationCategories || [])
    .map((id) => QUALIFICATION_MAP[id]?.shortLabel)
    .filter(Boolean);

  const qualificationSummary =
    job.qualificationText ||
    (qualLabelList.length > 0 ? qualLabelList.join(', ') : NOT_SPECIFIED_LABEL);

  const departmentDisplay = job.departmentText || job.category || NOT_SPECIFIED_LABEL;
  const vacanciesDisplay = job.vacancies || (job.vacanciesCount > 0 ? job.vacanciesCount.toLocaleString('en-IN') : NOT_SPECIFIED_LABEL);
  const salaryDisplay = job.salaryText || NOT_SPECIFIED_LABEL;
  const startDisplay = job.startDate ? formatDisplayDate(job.startDate) : NOT_SPECIFIED_LABEL;
  const lastDisplay = job.lastDate ? formatDisplayDate(job.lastDate) : NOT_SPECIFIED_LABEL;
  const locationDisplay = job.locationDisplay || NOT_SPECIFIED_LABEL;
  const jobTypeDisplay = job.sector && job.sector !== job.jobType
    ? `${job.jobType} · ${job.sector}`
    : job.jobType || NOT_SPECIFIED_LABEL;

  if (layout === 'row') {
    return (
      <article className="bg-white rounded-2xl border border-slate-200 hover:border-[#2468B4]/50 shadow-2xs hover:shadow-sm transition-all overflow-hidden">
        <div className="p-3.5 sm:p-4 flex items-start sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onToggleExpand?.(job.id)}
            className="flex items-start sm:items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
          >
            <AgencyLogo org={job.organization} size="md" className="shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
                <span className="text-[#2468B4] uppercase tracking-wider truncate max-w-[220px]">
                  {job.organizationText}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-600 truncate max-w-[180px]">{departmentDisplay}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-600">{jobTypeDisplay}</span>
              </div>

              <h3 className="font-heading font-extrabold text-sm sm:text-base text-[#12345A] group-hover:text-[#2468B4] transition-colors line-clamp-2">
                {job.titleText}
              </h3>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <GraduationCap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate max-w-[220px]">{qualificationSummary}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{locationDisplay}</span>
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                  <Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{vacanciesDisplay}</span>
                </span>
                <span className={`inline-flex items-center gap-1 font-semibold ${job.isClosed ? 'text-slate-500' : 'text-amber-900'}`}>
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>Last Date: {lastDisplay}</span>
                </span>
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <StatusBadge
                status={displayStatus}
                subtext={
                  job.isClosingSoon && job.daysRemaining !== null
                    ? job.daysRemaining === 0
                      ? 'Today'
                      : `${job.daysRemaining}d left`
                    : ''
                }
              />
            </div>

            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(job.id)}
                aria-label={isSaved ? 'Remove from saved jobs' : 'Save job'}
                title={isSaved ? 'Saved' : 'Save job'}
                className={`min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                  isSaved
                    ? 'bg-amber-50 border-amber-300 text-amber-700'
                    : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-[#12345A]'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleExpand?.(job.id)}
              aria-label={expanded ? 'Collapse job details' : 'Expand job details'}
              className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                expanded
                  ? 'bg-[#12345A] text-white rotate-180'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile status row */}
        <div className="px-3.5 pb-2.5 sm:hidden flex items-center justify-between gap-2">
          <StatusBadge
            status={displayStatus}
            subtext={
              job.isClosingSoon && job.daysRemaining !== null
                ? job.daysRemaining === 0
                  ? 'Closes today'
                  : `${job.daysRemaining}d left`
                : ''
            }
          />
          <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
            Salary: {salaryDisplay}
          </span>
        </div>

        {expanded && (
          <div className="border-t border-slate-100 bg-[#F8FAFC] p-4 sm:p-5 space-y-4">
            {job.summaryText && (
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-white p-3.5 rounded-xl border border-slate-200/80">
                {job.summaryText}
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 font-semibold block mb-1">Qualification</span>
                <span className="text-slate-800 font-semibold line-clamp-2">{qualificationSummary}</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 font-semibold block mb-1">Salary / Pay Scale</span>
                <span className="text-slate-800 font-semibold">{salaryDisplay}</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 font-semibold block mb-1">Start Date</span>
                <span className="text-slate-800 font-semibold">{startDisplay}</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 font-semibold block mb-1">Last Date</span>
                <span className={`font-bold ${job.isClosed ? 'text-slate-500' : 'text-amber-900'}`}>
                  {lastDisplay}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-200/80">
              <div className="flex flex-wrap items-center gap-2">
                {safePdfUrl && (
                  <a
                    href={safePdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold border border-slate-200 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5 text-red-500" />
                    <span>Official PDF</span>
                  </a>
                )}

                {job.isOpen && applyHref ? (
                  <a
                    href={applyHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F2BE4F] hover:bg-[#E0AC3C] text-[#0B1F3A] rounded-xl text-xs font-extrabold whitespace-nowrap shadow-2xs"
                  >
                    <span>Apply Now</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : job.isUpcoming ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-xs font-semibold whitespace-nowrap">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{job.startDate ? `Opens ${startDisplay}` : 'Upcoming'}</span>
                  </span>
                ) : job.isClosed ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 text-slate-500 border border-slate-200 rounded-xl text-xs font-semibold whitespace-nowrap">
                    <span>Closed</span>
                  </span>
                ) : null}

                {onToggleReminder && !job.isClosed && (
                  <button
                    type="button"
                    onClick={() => onToggleReminder(job)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      hasReminder
                        ? 'bg-blue-50 text-[#12345A] border-blue-200'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Bell className={`w-3.5 h-3.5 ${hasReminder ? 'fill-current text-[#2468B4]' : ''}`} />
                    <span>{hasReminder ? 'Reminder On' : 'Remind Me'}</span>
                  </button>
                )}

                {onShare && (
                  <button
                    type="button"
                    onClick={() => onShare(job)}
                    className="inline-flex items-center gap-1 px-3 py-2 bg-white hover:bg-slate-100 text-slate-600 rounded-xl text-xs font-semibold border border-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <Link
                to={`/jobs/${detailSlug}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#12345A] hover:bg-[#0B1F3A] text-white rounded-xl text-xs font-bold whitespace-nowrap"
              >
                <span>{t('viewDetails') || 'View Details'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </article>
    );
  }

  // Professional Employment Portal Card Layout
  return (
    <article className="bg-white rounded-2xl border border-[#E3EAF2] hover:border-[#2468B4]/50 hover:shadow-md transition-all duration-200 flex flex-col justify-between overflow-hidden">
      <div className="p-4 sm:p-5 space-y-3">
        {/* Top Row: Organization + Status + Save */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <AgencyLogo org={job.organization} size="sm" className="shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#2468B4] uppercase tracking-wider truncate">
                {job.organizationText}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {departmentDisplay} · {jobTypeDisplay}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <StatusBadge
              status={displayStatus}
              size="xs"
              subtext={
                job.isClosingSoon && job.daysRemaining !== null
                  ? job.daysRemaining === 0
                    ? 'Today'
                    : `${job.daysRemaining}d left`
                  : ''
              }
            />
            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(job.id)}
                aria-label={isSaved ? 'Remove from saved jobs' : 'Save job'}
                title={isSaved ? 'Saved' : 'Save job'}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                  isSaved
                    ? 'bg-amber-50 border-amber-300 text-amber-700'
                    : 'bg-white border-slate-200 text-slate-400 hover:text-[#12345A] hover:bg-slate-50'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {/* Job Title */}
        <Link to={`/jobs/${detailSlug}`} className="block group">
          <h3 className="font-heading font-extrabold text-base sm:text-[17px] text-[#182B45] group-hover:text-[#2468B4] transition-colors leading-snug line-clamp-2">
            {job.titleText}
          </h3>
        </Link>

        {/* Clean Structured Metadata Grid (zero pill-badge clutter) */}
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 pt-1 text-xs tabular-nums">
          <div className="col-span-2">
            <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Qualification
            </dt>
            <dd className="text-slate-800 font-semibold mt-0.5 line-clamp-1 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-[#2468B4] shrink-0" />
              <span className="truncate">{qualificationSummary}</span>
            </dd>
          </div>

          <div>
            <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Location
            </dt>
            <dd className="text-slate-700 font-medium mt-0.5 truncate flex items-center gap-1">
              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="truncate">{locationDisplay}</span>
            </dd>
          </div>

          <div>
            <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Vacancies
            </dt>
            <dd className="text-emerald-800 font-bold mt-0.5 truncate flex items-center gap-1">
              <Users className="w-3 h-3 text-emerald-600 shrink-0" />
              <span className="truncate">{vacanciesDisplay}</span>
            </dd>
          </div>

          <div className="col-span-2">
            <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Salary
            </dt>
            <dd className="text-slate-800 font-semibold mt-0.5 truncate">
              {salaryDisplay}
            </dd>
          </div>
        </dl>
      </div>

      {/* Important Dates Strip */}
      <div className="px-4 sm:px-5 py-2.5 bg-[#F6F8FC] border-t border-b border-[#E3EAF2] flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
        <div className="flex items-center gap-1.5 text-slate-600 truncate">
          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">Start: {startDisplay}</span>
        </div>
        <div className={`flex items-center gap-1.5 font-semibold shrink-0 ${job.isClosed ? 'text-slate-500' : 'text-amber-900'}`}>
          <Clock className={`w-3.5 h-3.5 ${job.isClosed ? 'text-slate-400' : 'text-amber-600'}`} />
          <span>Last: {lastDisplay}</span>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="p-3.5 sm:px-5 bg-white flex items-center justify-between gap-2">
        <Link
          to={`/jobs/${detailSlug}`}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#12345A] hover:bg-slate-100 transition-colors whitespace-nowrap"
        >
          <span>{t('viewDetails') || 'View Details'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          {safePdfUrl && (
            <a
              href={safePdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-9 h-9 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center"
              title="Official Notification PDF"
              aria-label="Official Notification PDF"
            >
              <FileText className="w-4 h-4 text-red-500" />
            </a>
          )}

          {job.isOpen && applyHref ? (
            <a
              href={applyHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold rounded-xl transition-colors whitespace-nowrap"
            >
              <span>Apply Now</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-300" />
            </a>
          ) : job.isUpcoming ? (
            <span className="inline-flex items-center gap-1 px-3 py-2 bg-blue-50 text-blue-700 text-xs font-semibold rounded-xl border border-blue-200 whitespace-nowrap">
              <Clock className="w-3.5 h-3.5" />
              <span>{job.startDate ? `Opens ${startDisplay}` : 'Upcoming'}</span>
            </span>
          ) : job.isClosed ? (
            <span className="inline-flex items-center gap-1 px-3 py-2 bg-slate-100 text-slate-500 text-xs font-semibold rounded-xl border border-slate-200 whitespace-nowrap">
              <span>Closed</span>
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
