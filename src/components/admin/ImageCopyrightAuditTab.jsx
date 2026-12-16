import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  AlertTriangle,
  Play,
  Pause,
  Square,
  RotateCcw,
  Search,
  ExternalLink,
  Eye,
  Edit2,
  CheckCircle2,
  RefreshCw,
  Trash2,
  Flag,
  Scale,
  History,
  Copy,
  Layers,
  Database,
  Download,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  FileWarning,
  X
} from 'lucide-react';
import ConfirmModal from '../ConfirmModal.jsx';
import { CURRENT_AFFAIR_TOPICS, topicMatches } from '../../constants/currentAffairs.js';
import {
  IMAGE_AUDIT_STATUSES,
  IMAGE_LICENSES,
  COMPLAINT_STATUSES,
  LICENCE_METADATA,
  getFallbackTopicIllustration,
  isLocalFallbackIllustrationUrl
} from '../../constants/imageCopyright.js';
import {
  computeAuditStatistics,
  findDuplicateImages,
  fetchAdminAuditRecords,
  loadCachedAuditSummary,
  runPaginatedImageAudit,
  removeArticleImageWithAudit,
  markArticleImageStatus,
  executeBulkImageAction,
  inspectMigrationDryRun,
  runResumableMigration,
  getSavedMigrationCheckpoint,
  fetchCopyrightComplaints,
  updateCopyrightComplaintStatus
} from '../../services/imageCopyrightAuditService.js';
import { sanitizeExternalUrl, sanitizeMediaUrl } from '../../utils/security.js';
import { useLanguage } from '../../context/LanguageContext.jsx';
import ImageReplaceVerifyModal from './ImageReplaceVerifyModal.jsx';

const PAGE_SIZE = 15;

function statusBadgeClasses(status) {
  switch (status) {
    case 'Verified':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Needs Review':
    case 'Missing Source':
    case 'Missing Licence':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Replacement Required':
    case 'Broken Image':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'No Image':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-sky-50 text-[#12345A] border-sky-200';
  }
}

export default function ImageCopyrightAuditTab({
  articles = [],
  onArticlesUpdated,
  onToast
}) {
  const { getLocalized } = useLanguage();

  const [subView, setSubView] = useState('table'); // 'table' | 'duplicates' | 'migration' | 'complaints'
  const [auditMap, setAuditMap] = useState(new Map());
  const [complaints, setComplaints] = useState([]);
  const [loadingPrivate, setLoadingPrivate] = useState(true);
  const [cachedSummary, setCachedSummary] = useState(null);

  // Table Filters & Sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [licenceFilter, setLicenceFilter] = useState('ALL');
  const [imageSourceFilter, setImageSourceFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('date-desc');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState({});

  // Automated Paginated Audit State
  const [auditState, setAuditState] = useState('idle'); // 'idle' | 'running' | 'paused' | 'completed' | 'cancelled' | 'error'
  const [auditProgress, setAuditProgress] = useState({ processed: 0, total: 0, percent: 0, lastIndex: 0 });
  const [probeUrlsDuringScan, setProbeUrlsDuringScan] = useState(true);
  const [auditError, setAuditError] = useState('');
  const auditPauseRef = useRef(false);
  const auditCancelRef = useRef(false);

  // Migration State
  const [migrationDryRun, setMigrationDryRun] = useState(null);
  const [migrationBusy, setMigrationBusy] = useState(false);
  const [migrationProgress, setMigrationProgress] = useState(null);
  const [migrationCheckpoint, setMigrationCheckpoint] = useState(() => getSavedMigrationCheckpoint());
  const migrationCancelRef = useRef(false);

  // Bulk Action Preview Modal
  const [bulkPreview, setBulkPreview] = useState(null);
  const [bulkExecuting, setBulkExecuting] = useState(false);

  // Active Article Modals
  const [modalConfig, setModalConfig] = useState(null); // { article, tab }
  const [viewImageArticle, setViewImageArticle] = useState(null);
  const [viewLicenceArticle, setViewLicenceArticle] = useState(null);
  const [confirmRemoveItem, setConfirmRemoveItem] = useState(null);

  // Complaints filter & notes
  const [complaintStatusFilter, setComplaintStatusFilter] = useState('ALL');
  const [complaintNotes, setComplaintNotes] = useState({});
  const [complaintBusyId, setComplaintBusyId] = useState('');

  const handleQuickStatusChange = async (art, nextStatus) => {
    const rec = auditMap.get(art.id) || {};
    const res = await markArticleImageStatus(
      art,
      nextStatus,
      rec,
      `Marked as ${nextStatus} from editorial copyright audit`
    );
    onArticlesUpdated?.(articles.map((x) => (x.id === art.id ? res.article : x)));
    setAuditMap((m) => new Map(m).set(art.id, res.auditRecord));
    onToast?.(`Article image marked as ${nextStatus}.`);
  };

  const handleConfirmRemoveImage = async () => {
    if (!confirmRemoveItem) return;
    const art = confirmRemoveItem;
    const rec = auditMap.get(art.id) || {};
    const res = await removeArticleImageWithAudit(
      art,
      rec,
      'Removed public image via audit table'
    );
    onArticlesUpdated?.(articles.map((x) => (x.id === art.id ? res.article : x)));
    setAuditMap((m) => new Map(m).set(art.id, res.auditRecord));
    setConfirmRemoveItem(null);
    onToast?.('Image removed safely (article text preserved).');
  };

  useEffect(() => {
    let cancelled = false;
    setLoadingPrivate(true);
    Promise.all([
      fetchAdminAuditRecords(),
      fetchCopyrightComplaints(),
      loadCachedAuditSummary()
    ])
      .then(([recordsMap, cmpRows, summary]) => {
        if (cancelled) return;
        setAuditMap(recordsMap);
        setComplaints(cmpRows);
        setCachedSummary(summary);
      })
      .finally(() => {
        if (!cancelled) setLoadingPrivate(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(
    () => computeAuditStatistics(articles, auditMap),
    [articles, auditMap]
  );

  const duplicateGroups = useMemo(
    () => findDuplicateImages(articles, auditMap),
    [articles, auditMap]
  );

  const distinctImageSources = useMemo(() => {
    const set = new Set();
    articles.forEach((a) => {
      const s = String(a.imageSourceName || '').trim();
      if (s) set.add(s);
    });
    return Array.from(set).sort();
  }, [articles]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = articles.filter((art) => {
      const headline = getLocalized(art.headline).toLowerCase();
      const author = String(art.imageAuthor || art.imageCopyrightOwner || '').toLowerCase();
      const imgSrc = String(art.imageSourceName || '').toLowerCase();
      const artSrc = String(art.sourceName || '').toLowerCase();
      const status = art.imageAuditStatus || 'Unverified';
      const lic = art.imageLicense || 'Unknown';

      if (q && !headline.includes(q) && !author.includes(q) && !imgSrc.includes(q) && !artSrc.includes(q) && !String(art.id).toLowerCase().includes(q)) {
        return false;
      }
      if (statusFilter !== 'ALL' && status !== statusFilter) return false;
      if (!topicMatches(art.topic, categoryFilter)) return false;
      if (licenceFilter !== 'ALL' && lic !== licenceFilter) return false;
      if (imageSourceFilter === 'MISSING' && String(art.imageSourceName || '').trim()) return false;
      if (imageSourceFilter !== 'ALL' && imageSourceFilter !== 'MISSING' && art.imageSourceName !== imageSourceFilter) return false;
      if (dateFrom && (art.eventDate || '') < dateFrom) return false;
      if (dateTo && (art.eventDate || '') > dateTo) return false;
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'date-asc') return String(a.eventDate || '').localeCompare(String(b.eventDate || ''));
      if (sortBy === 'status') return String(a.imageAuditStatus || 'Unverified').localeCompare(String(b.imageAuditStatus || 'Unverified'));
      if (sortBy === 'title') return getLocalized(a.headline).localeCompare(getLocalized(b.headline));
      if (sortBy === 'reviewed') return String(b.imageLastReviewedAt || '').localeCompare(String(a.imageLastReviewedAt || ''));
      return String(b.eventDate || '').localeCompare(String(a.eventDate || ''));
    });
    return sorted;
  }, [articles, searchQuery, statusFilter, categoryFilter, licenceFilter, imageSourceFilter, dateFrom, dateTo, sortBy, getLocalized]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter, categoryFilter, licenceFilter, imageSourceFilter, dateFrom, dateTo, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / PAGE_SIZE));
  const pagedArticles = useMemo(
    () => filteredArticles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredArticles, page]
  );

  const selectedArticleList = useMemo(
    () => filteredArticles.filter((a) => selectedIds[a.id]),
    [filteredArticles, selectedIds]
  );

  const startOrResumeAudit = async (fromIndex = 0) => {
    setAuditError('');
    auditPauseRef.current = false;
    auditCancelRef.current = false;
    setAuditState('running');
    setAuditProgress({
      processed: fromIndex,
      total: articles.length,
      percent: articles.length ? Math.round((fromIndex / articles.length) * 100) : 0,
      lastIndex: fromIndex
    });

    try {
      const res = await runPaginatedImageAudit({
        articles,
        existingAuditMap: auditMap,
        startAfterIndex: fromIndex,
        batchSize: 15,
        probeUrls: probeUrlsDuringScan,
        pauseRef: auditPauseRef,
        cancelRef: auditCancelRef,
        onProgress: (p) => setAuditProgress(p)
      });
      setAuditMap(res.auditMap);
      onArticlesUpdated?.(res.articles);
      if (res.status === 'cancelled') {
        setAuditState('cancelled');
        onToast?.(`Audit cancelled at ${res.processed}/${res.total} articles.`);
      } else {
        setAuditState('completed');
        onToast?.(`Image copyright audit completed across ${res.total} articles.`);
      }
    } catch (err) {
      setAuditError(err?.message || 'Audit stopped due to network/quota error.');
      setAuditState('error');
    }
  };

  const handleTriggerBulkPreview = async (action) => {
    const targets = selectedArticleList.length > 0 ? selectedArticleList : filteredArticles;
    if (targets.length === 0) {
      onToast?.('No articles selected or matching current filter.', 'error');
      return;
    }
    const preview = await executeBulkImageAction({
      action,
      targetArticles: targets,
      auditMap,
      dryRun: true
    });
    setBulkPreview({ ...preview, action, targets });
  };

  const handleConfirmBulkAction = async () => {
    if (!bulkPreview) return;
    if (bulkPreview.action === 'export-metadata' && bulkPreview.exportJson) {
      const blob = new Blob([bulkPreview.exportJson], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `examquesthub-image-audit-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBulkPreview(null);
      return;
    }

    setBulkExecuting(true);
    try {
      const res = await executeBulkImageAction({
        action: bulkPreview.action,
        targetArticles: bulkPreview.targets,
        auditMap,
        dryRun: false
      });
      setAuditMap(res.auditMap);
      const mapById = new Map(res.updatedArticles.map((u) => [u.id, u]));
      onArticlesUpdated?.(articles.map((a) => mapById.get(a.id) || a));
      setSelectedIds({});
      setBulkPreview(null);
      onToast?.(`Updated ${res.affectedCount} articles safely.`);
    } catch (err) {
      onToast?.(`Bulk update failed: ${err.message}`, 'error');
    } finally {
      setBulkExecuting(false);
    }
  };

  const handleExportFullBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      articleCount: articles.length,
      articles,
      auditRecords: Array.from(auditMap.entries())
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `examquesthub-ca-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast?.('Backup JSON exported.');
  };

  const handleRunMigration = async (resumeIdx = 0) => {
    migrationCancelRef.current = false;
    setMigrationBusy(true);
    try {
      const res = await runResumableMigration({
        articles,
        existingAuditMap: auditMap,
        resumeFromIndex: resumeIdx,
        batchSize: 15,
        cancelRef: migrationCancelRef,
        onProgress: (p) => setMigrationProgress(p)
      });
      setAuditMap(res.auditMap);
      onArticlesUpdated?.(res.articles);
      setMigrationCheckpoint(getSavedMigrationCheckpoint());
      setMigrationDryRun(inspectMigrationDryRun(res.articles, res.auditMap));
      onToast?.(
        res.status === 'paused'
          ? `Migration paused cleanly at ${res.resumeIndex}/${articles.length}.`
          : `Migration complete (${res.migratedCount} updated, ${res.skippedCount} skipped).`
      );
    } catch (err) {
      onToast?.(`Migration interrupted: ${err.message}`, 'error');
      setMigrationCheckpoint(getSavedMigrationCheckpoint());
    } finally {
      setMigrationBusy(false);
    }
  };

  const pendingComplaintsCount = complaints.filter((c) => c.status === 'Pending' || c.status === 'Under Review').length;

  return (
    <div className="space-y-6">
      {/* 1. REAL-TIME AUDIT METRICS DASHBOARD */}
      <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#2468B4]" />
              <h2 className="font-heading font-extrabold text-lg text-[#182B45]">
                Image Copyright Audit &amp; Compliance
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Live database counts. Unverified external images are automatically hidden from public News Reels &amp; SEO until verified.
            </p>
          </div>

          {/* Start / Pause / Resume / Cancel / Retry Audit Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={probeUrlsDuringScan}
                onChange={(e) => setProbeUrlsDuringScan(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Probe Broken URLs</span>
            </label>

            {auditState === 'running' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    auditPauseRef.current = true;
                    setAuditState('paused');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    auditCancelRef.current = true;
                    auditPauseRef.current = false;
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              </>
            ) : auditState === 'paused' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    auditPauseRef.current = false;
                    setAuditState('running');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    auditCancelRef.current = true;
                    auditPauseRef.current = false;
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={articles.length === 0 || loadingPrivate}
                onClick={() => startOrResumeAudit(auditState === 'error' ? auditProgress.lastIndex : 0)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {auditState === 'error' ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{auditState === 'error' ? 'Retry Audit' : 'Start Audit'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Audit Scan Progress */}
        {(auditState === 'running' || auditState === 'paused' || auditState === 'error') && (
          <div className="rounded-2xl bg-[#F6F8FC] border border-[#E3EAF2] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between font-bold text-[#12345A]">
              <span>
                {auditState === 'running' && `Scanning & classifying metadata (${auditProgress.processed}/${auditProgress.total})…`}
                {auditState === 'paused' && `Audit Paused (${auditProgress.processed}/${auditProgress.total})`}
                {auditState === 'error' && `Audit Interrupted at ${auditProgress.processed}/${auditProgress.total}: ${auditError}`}
              </span>
              <span>{auditProgress.percent}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#2468B4] transition-all duration-200"
                style={{ width: `${auditProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Review Completion Bar */}
        <div className="rounded-2xl bg-[#F8FAFC] border border-[#E3EAF2] p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-[#182B45]">
            <span>Reviewed Images Progress ({stats.reviewedCount} of {stats.totalArticles} articles reviewed)</span>
            <span className="text-[#2468B4]">{stats.reviewedPercentage}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${stats.reviewedPercentage}%` }}
            />
          </div>
          {cachedSummary?.updatedAt && (
            <p className="text-[10.5px] text-slate-400">
              Last full scan cached: {new Date(cachedSummary.updatedAt).toLocaleString()}
            </p>
          )}
        </div>

        {/* All 11 Real Statistics Cards (horizontal swipe strip on mobile; responsive grid on sm+) */}
        <div className="flex sm:grid overflow-x-auto no-scrollbar sm:overflow-visible sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2 sm:gap-2.5 text-xs pb-0.5 sm:pb-0">
          {[
            { label: 'Total Articles', value: stats.totalArticles, tone: 'text-[#12345A] bg-slate-50 border-slate-200' },
            { label: 'With Images', value: stats.articlesWithImages, tone: 'text-[#12345A] bg-slate-50 border-slate-200' },
            { label: 'Verified Images', value: stats.verifiedImages, tone: 'text-emerald-700 bg-emerald-50/70 border-emerald-200' },
            { label: 'Unverified Images', value: stats.unverifiedImages, tone: 'text-amber-800 bg-amber-50/70 border-amber-200' },
            { label: 'Missing Sources', value: stats.missingImageSources, tone: 'text-amber-800 bg-amber-50/70 border-amber-200' },
            { label: 'Missing Licences', value: stats.missingImageLicences, tone: 'text-amber-800 bg-amber-50/70 border-amber-200' },
            { label: 'Missing Credits', value: stats.missingPhotographerCredits, tone: 'text-amber-800 bg-amber-50/70 border-amber-200' },
            { label: 'Needs Replacement', value: stats.imagesRequiringReplacement, tone: 'text-rose-700 bg-rose-50/70 border-rose-200' },
            { label: 'Broken Image URLs', value: stats.brokenImageUrls, tone: 'text-rose-700 bg-rose-50/70 border-rose-200' },
            { label: 'AI Illustrations', value: stats.aiGeneratedIllustrations, tone: 'text-[#2468B4] bg-sky-50/70 border-sky-200' },
            { label: 'Without Images', value: stats.articlesWithoutImages, tone: 'text-slate-600 bg-slate-50 border-slate-200' }
          ].map((card) => (
            <div key={card.label} className={`rounded-2xl border p-2.5 sm:p-3 min-w-[118px] sm:min-w-0 shrink-0 ${card.tone}`}>
              <div className="text-lg sm:text-xl font-heading font-extrabold tabular-nums">{card.value}</div>
              <div className="text-[10.5px] sm:text-[11px] font-semibold mt-0.5 leading-tight">{card.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. AUDIT SUB-VIEW SWITCHER */}
      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar sm:flex-wrap">
        {[
          { id: 'table', label: `Audit Table (${filteredArticles.length})`, icon: Layers },
          { id: 'duplicates', label: `Duplicates (${duplicateGroups.length})`, icon: Copy },
          { id: 'migration', label: 'Data Migration', icon: Database },
          { id: 'complaints', label: `Complaints (${pendingComplaintsCount})`, icon: Flag }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[38px] ${
                active
                  ? 'bg-[#12345A] text-white border-[#12345A] shadow-xs'
                  : 'bg-white text-slate-600 border-[#E3EAF2] hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3A. IMAGE AUDIT TABLE VIEW */}
      {subView === 'table' && (
        <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] space-y-4">
          {/* Search & Filter Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <div className="relative sm:col-span-2">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search headline, photographer, image source, article source..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC]"
            >
              <option value="ALL">All Audit Statuses</option>
              {IMAGE_AUDIT_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <select
              value={licenceFilter}
              onChange={(e) => setLicenceFilter(e.target.value)}
              className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC]"
            >
              <option value="ALL">All Licences</option>
              {IMAGE_LICENSES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC]"
            >
              <option value="All">All Categories</option>
              {CURRENT_AFFAIR_TOPICS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>

            <select
              value={imageSourceFilter}
              onChange={(e) => setImageSourceFilter(e.target.value)}
              className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC]"
            >
              <option value="ALL">All Image Sources</option>
              <option value="MISSING">Missing Image Source</option>
              {distinctImageSources.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-1.5 min-w-0">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Date From"
                className="w-full min-w-0 px-2 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC]"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Date To"
                className="w-full min-w-0 px-2 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC]"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC]"
            >
              <option value="date-desc">Sort: Article Date (Newest)</option>
              <option value="date-asc">Sort: Article Date (Oldest)</option>
              <option value="status">Sort: Audit Status</option>
              <option value="reviewed">Sort: Last Reviewed</option>
              <option value="title">Sort: Headline (A–Z)</option>
            </select>
          </div>

          {/* Bulk Operations Toolbar (dry-run guarded, never bulk-approves unverified photos) */}
          <div className="rounded-2xl bg-[#F8FAFC] border border-[#E3EAF2] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="font-semibold text-slate-600">
              {selectedArticleList.length > 0
                ? `${selectedArticleList.length} selected for bulk action`
                : `Bulk Actions (${filteredArticles.length} matching — tap checkboxes to select)`}
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap w-full sm:w-auto pb-0.5 sm:pb-0">
              {[
                { id: 'mark-needs-review', label: 'Mark Needs Review' },
                { id: 'mark-unverified', label: 'Mark Unverified' },
                { id: 'apply-fallback', label: 'Topic Fallbacks' },
                { id: 'remove-public-images', label: 'Hide Images' },
                { id: 'recheck-broken-urls', label: 'Recheck URLs' },
                { id: 'export-metadata', label: 'Export JSON' }
              ].map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleTriggerBulkPreview(b.id)}
                  className="px-2.5 py-2 sm:py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#2468B4] text-[#12345A] font-bold text-[11px] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500 uppercase tracking-wider">
                  <th className="py-2.5 pr-2">
                    <input
                      type="checkbox"
                      checked={pagedArticles.length > 0 && pagedArticles.every((a) => selectedIds[a.id])}
                      onChange={(e) => {
                        const next = { ...selectedIds };
                        pagedArticles.forEach((a) => {
                          if (e.target.checked) next[a.id] = true;
                          else delete next[a.id];
                        });
                        setSelectedIds(next);
                      }}
                    />
                  </th>
                  <th className="py-2.5 pr-3">Thumb</th>
                  <th className="py-2.5 pr-3">Headline &amp; Category</th>
                  <th className="py-2.5 pr-3">Date</th>
                  <th className="py-2.5 pr-3">Article Source</th>
                  <th className="py-2.5 pr-3">Image Source</th>
                  <th className="py-2.5 pr-3">Licence</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-3">Reviewed</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedArticles.map((art) => {
                  const rec = auditMap.get(art.id) || {};
                  const thumbUrl = sanitizeMediaUrl(
                    art.imageUrl || rec.legacyUnverifiedImageUrl || '',
                    getFallbackTopicIllustration(art.topic)
                  );
                  const headline = getLocalized(art.headline);
                  const status = art.imageAuditStatus || 'Unverified';
                  const licUrl = sanitizeExternalUrl(
                    art.imageLicenseUrl || LICENCE_METADATA[art.imageLicense || '']?.defaultUrl || '',
                    ''
                  );

                  return (
                    <tr key={art.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 pr-2">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedIds[art.id])}
                          onChange={(e) => {
                            const next = { ...selectedIds };
                            if (e.target.checked) next[art.id] = true;
                            else delete next[art.id];
                            setSelectedIds(next);
                          }}
                        />
                      </td>
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          onClick={() => setViewImageArticle(art)}
                          className="w-16 h-11 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 block cursor-pointer"
                          title="View Image"
                        >
                          <img
                            src={thumbUrl}
                            alt=""
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.currentTarget.src = getFallbackTopicIllustration(art.topic);
                            }}
                          />
                        </button>
                      </td>
                      <td className="py-3 pr-3 max-w-[230px]">
                        <div className="font-bold text-[#182B45] line-clamp-2">{headline}</div>
                        <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                          {art.topic}
                        </span>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap text-slate-600 tabular-nums">
                        {art.eventDate || '—'}
                      </td>
                      <td className="py-3 pr-3 max-w-[130px] text-slate-600 truncate" title={art.sourceName}>
                        {art.sourceName || '—'}
                      </td>
                      <td className="py-3 pr-3 max-w-[130px]">
                        <span className={art.imageSourceName ? 'text-slate-800 font-medium' : 'text-amber-700 italic'}>
                          {art.imageSourceName || 'Missing'}
                        </span>
                        {rec.legacyUnverifiedImageUrl && !art.imageUrl && (
                          <span className="block text-[10px] text-amber-700">Quarantined</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        {licUrl ? (
                          <a
                            href={licUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#2468B4] hover:underline font-semibold inline-flex items-center gap-0.5"
                          >
                            <span>{art.imageLicense || 'Unknown'}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        ) : (
                          <span className="text-slate-700">{art.imageLicense || 'Unknown'}</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${statusBadgeClasses(status)}`}>
                          {status}
                        </span>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap text-[11px] text-slate-500">
                        {art.imageLastReviewedAt
                          ? new Date(art.imageLastReviewedAt).toLocaleDateString()
                          : 'Never'}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1 max-w-[230px]">
                          <Link
                            to={`/current-affairs/${art.slug || art.id}`}
                            target="_blank"
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                            title="View Article"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setViewImageArticle(art)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title="View Image"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalConfig({ article: art, tab: 'editor' })}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-[#12345A] cursor-pointer"
                            title="Edit Image Details"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalConfig({ article: art, tab: 'source' })}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-[#2468B4] cursor-pointer"
                            title="Find Original Source"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalConfig({ article: art, tab: 'verify' })}
                            className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                            title="Verify Image"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalConfig({ article: art, tab: 'editor' })}
                            className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#12345A] cursor-pointer"
                            title="Replace Image"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await markArticleImageStatus(art, 'Needs Review', rec, 'Marked for editorial copyright review');
                              onArticlesUpdated?.(articles.map((x) => (x.id === art.id ? res.article : x)));
                              setAuditMap((m) => new Map(m).set(art.id, res.auditRecord));
                              onToast?.('Article image marked as Needs Review.');
                            }}
                            className="p-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 cursor-pointer"
                            title="Mark for Review"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewLicenceArticle(art)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title="View Licence"
                          >
                            <Scale className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalConfig({ article: art, tab: 'history' })}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title="View Audit History"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await removeArticleImageWithAudit(art, rec, 'Removed public image via audit table');
                              onArticlesUpdated?.(articles.map((x) => (x.id === art.id ? res.article : x)));
                              setAuditMap((m) => new Map(m).set(art.id, res.auditRecord));
                              onToast?.('Image removed safely (article text preserved).');
                            }}
                            className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                            title="Remove Image"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Card Layout */}
          <div className="lg:hidden space-y-3">
            {pagedArticles.map((art) => {
              const rec = auditMap.get(art.id) || {};
              const thumbUrl = sanitizeMediaUrl(
                art.imageUrl || rec.legacyUnverifiedImageUrl || '',
                getFallbackTopicIllustration(art.topic)
              );
              const status = art.imageAuditStatus || 'Unverified';
              return (
                <div key={art.id} className="rounded-2xl border border-[#E3EAF2] p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedIds[art.id])}
                      onChange={(e) => {
                        const next = { ...selectedIds };
                        if (e.target.checked) next[art.id] = true;
                        else delete next[art.id];
                        setSelectedIds(next);
                      }}
                      className="mt-1"
                    />
                    <img
                      src={thumbUrl}
                      alt=""
                      className="w-20 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                      onClick={() => setViewImageArticle(art)}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <span className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${statusBadgeClasses(status)}`}>
                        {status}
                      </span>
                      <div className="font-bold text-[#182B45] line-clamp-2">{getLocalized(art.headline)}</div>
                      <div className="text-[11px] text-slate-500">
                        {art.topic} • {art.eventDate}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] bg-slate-50 p-2 rounded-xl">
                    <div className="truncate"><strong>Article:</strong> {art.sourceName || '—'}</div>
                    <div className="truncate"><strong>Image:</strong> {art.imageSourceName || 'Missing'}</div>
                    <div className="truncate"><strong>Licence:</strong> {art.imageLicense || 'Unknown'}</div>
                    <div className="truncate"><strong>Reviewed:</strong> {art.imageLastReviewedAt ? new Date(art.imageLastReviewedAt).toLocaleDateString() : 'Never'}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setModalConfig({ article: art, tab: 'editor' })}
                      className="px-3 py-2 rounded-lg bg-[#12345A] text-white font-bold text-[11px] min-h-[36px] cursor-pointer"
                    >
                      Replace / Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalConfig({ article: art, tab: 'source' })}
                      className="px-3 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold text-[11px] min-h-[36px] cursor-pointer"
                    >
                      Find Source
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalConfig({ article: art, tab: 'verify' })}
                      className="px-3 py-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] min-h-[36px] cursor-pointer"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickStatusChange(art, 'Needs Review')}
                      className="px-3 py-2 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[11px] min-h-[36px] cursor-pointer"
                    >
                      Review
                    </button>
                    <Link
                      to={`/current-affairs/${art.slug || art.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold text-[11px] inline-flex items-center gap-1 min-h-[36px]"
                    >
                      <span>Article</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setModalConfig({ article: art, tab: 'history' })}
                      className="px-3 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold text-[11px] min-h-[36px] cursor-pointer"
                    >
                      History
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveItem(art)}
                      className="px-3 py-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-[11px] min-h-[36px] cursor-pointer"
                    >
                      Remove Image
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
              <span className="text-slate-500">
                Page {page} of {totalPages} ({filteredArticles.length} matching)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3B. DUPLICATE IMAGES VIEW */}
      {subView === 'duplicates' && (
        <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] space-y-4 text-xs">
          <div>
            <h3 className="font-heading font-extrabold text-base text-[#182B45]">
              Duplicate Image Detection
            </h3>
            <p className="text-slate-500 mt-0.5">
              Articles sharing the same external image URL or pixel fingerprint across Current Affairs.
            </p>
          </div>
          {duplicateGroups.length === 0 ? (
            <div className="py-10 text-center text-slate-500">
              No duplicate external images detected right now.
            </div>
          ) : (
            <div className="space-y-3">
              {duplicateGroups.map((grp) => (
                <div key={grp.key} className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-amber-900">
                      {grp.matchType} — Shared across {grp.count} articles
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-600 truncate max-w-full sm:max-w-md">{grp.value}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {grp.articles.map((art) => (
                      <div key={art.id} className="bg-white rounded-xl p-2.5 border border-slate-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[#182B45] truncate">{getLocalized(art.headline)}</div>
                          <div className="text-[10.5px] text-slate-500">{art.eventDate} • {art.topic}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setModalConfig({ article: art, tab: 'editor' })}
                          className="px-2.5 py-1 rounded-lg bg-[#12345A] text-white font-bold text-[11px] shrink-0 cursor-pointer"
                        >
                          Replace
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3C. EXISTING DATA MIGRATION TOOL */}
      {subView === 'migration' && (
        <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] space-y-4 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-heading font-extrabold text-base text-[#182B45]">
                Resumable, Idempotent Existing Data Migration
              </h3>
              <p className="text-slate-500 max-w-2xl mt-0.5">
                Quarantines unverified legacy external image URLs into admin-only audit records and switches public display to locally owned ExamQuestHub topic illustrations until each image is verified. Headlines, summaries, dates, article sources, and exam tags are never altered or deleted.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportFullBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[#12345A] font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Full Backup JSON</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMigrationDryRun(inspectMigrationDryRun(articles, auditMap))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#12345A] font-bold cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Run Dry-Run Inspection</span>
            </button>

            <button
              type="button"
              disabled={migrationBusy || articles.length === 0}
              onClick={() => handleRunMigration(migrationCheckpoint?.lastIndex || 0)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white font-bold disabled:opacity-50 cursor-pointer"
            >
              {migrationBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
              <span>
                {migrationCheckpoint?.lastIndex
                  ? `Resume Migration from #${migrationCheckpoint.lastIndex}`
                  : 'Confirm & Run Batch Migration'}
              </span>
            </button>

            {migrationBusy && (
              <button
                type="button"
                onClick={() => {
                  migrationCancelRef.current = true;
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-white font-bold cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
            )}
          </div>

          {migrationDryRun && (
            <div className="rounded-2xl border border-[#E3EAF2] bg-[#F6F8FC] p-4 space-y-2">
              <div className="font-bold text-[#12345A]">Dry-Run Summary (Read-Only)</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                  <div className="text-lg font-extrabold text-[#12345A]">{migrationDryRun.articlesToUpdate}</div>
                  <div className="text-[11px] text-slate-500">Articles Requiring Update</div>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                  <div className="text-lg font-extrabold text-amber-700">{migrationDryRun.legacyExternalImagesToQuarantine}</div>
                  <div className="text-[11px] text-slate-500">Legacy URLs to Quarantine</div>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                  <div className="text-lg font-extrabold text-emerald-700">{migrationDryRun.alreadyCompliantCount}</div>
                  <div className="text-[11px] text-slate-500">Already Compliant</div>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                  <div className="text-lg font-extrabold text-slate-700">{migrationDryRun.estimatedWrites}</div>
                  <div className="text-[11px] text-slate-500">Estimated Firestore Writes</div>
                </div>
              </div>
            </div>
          )}

          {migrationProgress && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-1.5">
              <div className="flex justify-between font-bold text-[#12345A]">
                <span>
                  Processed {migrationProgress.processed}/{migrationProgress.total} ({migrationProgress.migratedCount} migrated, {migrationProgress.skippedCount} skipped)
                </span>
                <span>{migrationProgress.percent}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-[#2468B4]" style={{ width: `${migrationProgress.percent}%` }} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3D. COPYRIGHT COMPLAINTS MANAGEMENT */}
      {subView === 'complaints' && (
        <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading font-extrabold text-base text-[#182B45]">
                Submitted Image Copyright Notices
              </h3>
              <p className="text-slate-500">Review takedowns, attribution requests, and hide reported media with one click.</p>
            </div>
            <select
              value={complaintStatusFilter}
              onChange={(e) => setComplaintStatusFilter(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-xl border border-slate-200 bg-[#F6F8FC]"
            >
              <option value="ALL">All Statuses</option>
              {COMPLAINT_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {complaints.filter((c) => complaintStatusFilter === 'ALL' || c.status === complaintStatusFilter).length === 0 ? (
            <div className="py-10 text-center text-slate-400">
              No copyright complaints matching this filter.
            </div>
          ) : (
            <div className="space-y-3">
              {complaints
                .filter((c) => complaintStatusFilter === 'ALL' || c.status === complaintStatusFilter)
                .map((cmp) => {
                  const targetArt = articles.find((a) => a.id === cmp.articleId) || null;
                  const noteValue = complaintNotes[cmp.id] ?? cmp.adminNotes ?? '';
                  return (
                    <div key={cmp.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10.5px]">
                            {cmp.status}
                          </span>
                          <span className="font-bold text-[#182B45]">{cmp.reason}</span>
                        </div>
                        <span className="text-[10.5px] text-slate-500">
                          {cmp.createdAt ? new Date(cmp.createdAt).toLocaleString() : ''}
                        </span>
                      </div>

                      <div className="text-slate-700 font-medium">{cmp.details}</div>
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
                        <span><strong>Article:</strong> {cmp.articleHeadline || cmp.articleId}</span>
                        {cmp.reporterEmail && <span><strong>Email:</strong> {cmp.reporterEmail}</span>}
                        {cmp.proofUrl && (
                          <a
                            href={sanitizeExternalUrl(cmp.proofUrl, '#')}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#2468B4] hover:underline font-semibold"
                          >
                            Proof Link
                          </a>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={noteValue}
                          onChange={(e) => setComplaintNotes((p) => ({ ...p, [cmp.id]: e.target.value }))}
                          placeholder="Internal resolution notes..."
                          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          <select
                            value={cmp.status}
                            disabled={complaintBusyId === cmp.id}
                            onChange={async (e) => {
                              const nextStatus = e.target.value;
                              setComplaintBusyId(cmp.id);
                              try {
                                const updated = await updateCopyrightComplaintStatus({
                                  complaint: cmp,
                                  status: nextStatus,
                                  adminNotes: noteValue
                                });
                                setComplaints((list) => list.map((x) => (x.id === cmp.id ? updated : x)));
                                onToast?.(`Complaint status updated to ${nextStatus}.`);
                              } finally {
                                setComplaintBusyId('');
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
                          >
                            {COMPLAINT_STATUSES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>

                          {targetArt && (
                            <>
                              <button
                                type="button"
                                disabled={complaintBusyId === cmp.id}
                                onClick={async () => {
                                  setComplaintBusyId(cmp.id);
                                  try {
                                    const updated = await updateCopyrightComplaintStatus({
                                      complaint: cmp,
                                      status: 'Image Hidden',
                                      adminNotes: noteValue || 'Reported image hidden immediately from public view',
                                      article: targetArt,
                                      hideArticleImage: true
                                    });
                                    setComplaints((list) => list.map((x) => (x.id === cmp.id ? updated : x)));
                                    onToast?.('Reported image hidden publicly and complaint updated.');
                                  } finally {
                                    setComplaintBusyId('');
                                  }
                                }}
                                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                              >
                                Hide Reported Image
                              </button>
                              <button
                                type="button"
                                onClick={() => setModalConfig({ article: targetArt, tab: 'editor' })}
                                className="px-3 py-1.5 rounded-xl bg-[#12345A] text-white font-bold cursor-pointer"
                              >
                                Replace Image
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* Bulk Dry-Run Confirmation Modal */}
      {bulkPreview && (
        <div className="fixed inset-0 z-[135] bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-4 pb-6 sm:p-5 space-y-4 border border-slate-200 shadow-2xl text-xs max-h-[90dvh] overflow-y-auto">
            <h4 className="font-heading font-extrabold text-base text-[#182B45]">
              Confirm Bulk Image Action ({bulkPreview.action})
            </h4>
            <p className="text-slate-600">
              {bulkPreview.action === 'export-metadata'
                ? `Export metadata snapshot for ${bulkPreview.count} articles as JSON.`
                : `This will update ${bulkPreview.affectedCount} articles (${bulkPreview.estimatedWrites} estimated Firestore writes). Existing headlines, summaries, dates, and article sources remain untouched.`}
            </p>
            {Array.isArray(bulkPreview.sampleHeadlines) && bulkPreview.sampleHeadlines.length > 0 && (
              <ul className="bg-slate-50 rounded-xl p-2.5 border border-slate-200 space-y-1 text-[11px] text-slate-600">
                {bulkPreview.sampleHeadlines.map((h, i) => (
                  <li key={i} className="truncate">• {h}</li>
                ))}
              </ul>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkPreview(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkExecuting}
                onClick={handleConfirmBulkAction}
                className="px-4 py-2 rounded-xl bg-[#12345A] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {bulkExecuting ? 'Applying…' : 'Confirm & Proceed'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Image Lightbox Modal */}
      {viewImageArticle && (
        <div
          className="fixed inset-0 z-[135] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewImageArticle(null);
          }}
        >
          <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-xl w-full p-4 pb-6 sm:p-5 space-y-3 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-bold text-sm text-[#182B45] truncate pr-2">
                {getLocalized(viewImageArticle.headline)}
              </h4>
              <button
                type="button"
                onClick={() => setViewImageArticle(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={sanitizeMediaUrl(
                viewImageArticle.imageUrl || auditMap.get(viewImageArticle.id)?.legacyUnverifiedImageUrl || '',
                getFallbackTopicIllustration(viewImageArticle.topic)
              )}
              alt=""
              className="w-full max-h-[65vh] object-contain rounded-xl bg-slate-100"
            />
          </div>
        </div>
      )}

      {/* View Licence Quick Modal */}
      {viewLicenceArticle && (
        <div
          className="fixed inset-0 z-[135] bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewLicenceArticle(null);
          }}
        >
          <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-4 pb-6 sm:p-5 space-y-3 text-xs max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h4 className="font-heading font-extrabold text-sm text-[#182B45] flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-[#2468B4]" />
                <span>Licence Details</span>
              </h4>
              <button type="button" onClick={() => setViewLicenceArticle(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="font-bold text-slate-800">{viewLicenceArticle.imageLicense || 'Unknown'}</p>
            <p className="text-slate-600">
              {LICENCE_METADATA[viewLicenceArticle.imageLicense || 'Unknown']?.summary || 'No verified licence information recorded.'}
            </p>
            {(viewLicenceArticle.imageLicenseUrl || LICENCE_METADATA[viewLicenceArticle.imageLicense || '']?.defaultUrl) && (
              <a
                href={sanitizeExternalUrl(
                  viewLicenceArticle.imageLicenseUrl || LICENCE_METADATA[viewLicenceArticle.imageLicense]?.defaultUrl,
                  '#'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#2468B4] font-bold hover:underline"
              >
                <span>Open Official Licence Deed</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmRemoveItem)}
        title="Remove Article Image?"
        message={`Remove the public image from "${confirmRemoveItem ? getLocalized(confirmRemoveItem.headline) : ''}"? Headline, summary, date, and source link remain intact.`}
        confirmLabel="Remove Image"
        confirmVariant="danger"
        onConfirm={handleConfirmRemoveImage}
        onCancel={() => setConfirmRemoveItem(null)}
      />

      {/* Unified Replace / Verify / Reverse Search / History Modal */}
      <ImageReplaceVerifyModal
        article={modalConfig?.article}
        auditRecord={modalConfig?.article ? auditMap.get(modalConfig.article.id) : {}}
        initialTab={modalConfig?.tab || 'editor'}
        isOpen={Boolean(modalConfig?.article)}
        onClose={() => setModalConfig(null)}
        onSaved={(result) => {
          if (result?.article) {
            onArticlesUpdated?.(articles.map((x) => (x.id === result.article.id ? result.article : x)));
          }
          if (result?.auditRecord && result?.article?.id) {
            setAuditMap((m) => new Map(m).set(result.article.id, result.auditRecord));
          }
          onToast?.(
            result?.article?.imageRightsVerified
              ? 'Image verified & copyright audit log saved.'
              : 'Image metadata saved (pending verification).'
          );
        }}
      />
    </div>
  );
}
