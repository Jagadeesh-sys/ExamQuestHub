import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
  Lock,
  LogOut,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Search,
  ExternalLink,
  RotateCcw,
  RefreshCw,
  BookOpen,
  Globe2,
  HelpCircle,
  Eye,
  X,
  Layers,
  Database,
  Image as ImageIcon,
  Clipboard,
  Activity,
  Award,
  Loader2,
  Upload,
  FileUp,
  Sparkles,
  Download,
  Check,
  Scale,
  Info
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import {
  getUpdates,
  saveUpdate,
  deleteUpdate,
  deleteAllUpdates,
  getCurrentAffairs,
  subscribeToCurrentAffairs,
  saveCurrentAffair,
  bulkSaveCurrentAffairs,
  publishAllDraftCurrentAffairs,
  deleteCurrentAffair,
  getQuestions,
  saveQuestion,
  deleteQuestion,
  getMockQuestions,
  getUploadedResources,
  saveResource,
  deleteResource,
  getAllPdfPurchases,
  updatePdfPurchaseStatus,
  resetDemonstrationData,
  getSyncState,
  subscribeToSyncState
} from '../firebase/firestoreService.js';
import StatusBadge from '../components/StatusBadge.jsx';
import JobCard from '../components/JobCard.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import FirebaseBanner from '../components/FirebaseBanner.jsx';
import ImagePasteUploader from '../components/ImagePasteUploader.jsx';
import DocumentFileUploader from '../components/DocumentFileUploader.jsx';
import AdminDiagnosticsTab from '../components/AdminDiagnosticsTab.jsx';
import AdminMockTestsTab from '../components/AdminMockTestsTab.jsx';
import AdminSyllabusTab from '../components/AdminSyllabusTab.jsx';
import ImageCopyrightAuditTab from '../components/admin/ImageCopyrightAuditTab.jsx';
import { CURRENT_AFFAIR_TOPICS, topicMatches, normalizeTopic } from '../constants/currentAffairs.js';
import {
  IMAGE_TYPES,
  IMAGE_LICENSES,
  LICENCE_METADATA,
  resolvePublicArticleImage,
  getFallbackTopicIllustration,
  formatImageCreditLabel,
  isLocalFallbackIllustrationUrl
} from '../constants/imageCopyright.js';
import {
  getEffectiveStatus,
  getApplicationStartDate,
  getApplicationLastDate,
  calculateJobStatus,
  normalizeDateIST,
  formatDisplayDate,
  getTodayIST,
  isJobOpen,
  isJobUpcoming,
  isJobClosed,
  STATUS_CLOSED,
  STATUS_OPEN,
  STATUS_UPCOMING,
  STATUS_DATE_NOT_ANNOUNCED
} from '../utils/notificationStatus.js';
import {
  QUALIFICATION_CATEGORIES,
  JOB_TYPES,
  JOB_SECTORS,
  INDIAN_STATES,
  findDuplicateJob,
  normalizeJobRecord
} from '../utils/jobEngine.js';
import { SAMPLE_NOTIFICATIONS_JSON, SAMPLE_MINIMAL_TEMPLATE_JSON } from '../data/sampleImportNotifications.js';
import { getAllShifts, loadAllShifts } from '../services/rrbMockService.js';
import { computeUnifiedStats } from '../utils/questionStats.js';
import {
  safeJsonParse,
  sanitizeExternalUrl,
  sanitizeDocumentUrl,
  sanitizeMediaUrl,
  stripDangerousKeys
} from '../utils/security.js';

/**
 * Comparison key for a current affairs headline. Case, spacing and punctuation
 * are ignored so "India's GDP rises" and "indias gdp rises" count as the same
 * article instead of slipping past duplicate detection.
 */
function normalizeHeadlineKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function splitCommaList(val) {
  if (Array.isArray(val)) return val.map((v) => String(v || '').trim()).filter(Boolean);
  return String(val || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitLinesList(val) {
  if (Array.isArray(val)) return val.map((v) => String(v || '').trim()).filter(Boolean);
  return String(val || '')
    .split(/\r?\n|;/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function formatCategoryVacanciesText(obj) {
  if (!obj || typeof obj !== 'object') return '';
  return Object.entries(obj)
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
}

function parseCategoryVacanciesInput(raw) {
  const str = String(raw || '').trim();
  if (!str) return undefined;
  const out = {};
  str.split(/[,\n]+/).forEach((part) => {
    const idx = part.indexOf(':');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k && v) out[k] = /^\d+$/.test(v) ? Number(v) : v;
    }
  });
  return Object.keys(out).length > 0 ? out : undefined;
}

function buildAdminUpdateFormState(item = null) {
  const todayStr = getTodayIST();
  if (!item) {
    return {
      title: { en: '', te: '' },
      organization: { en: '', te: '' },
      department: '',
      category: 'State PSC',
      jobType: 'Government',
      sector: 'State Government',
      region: 'All India',
      state: 'All India',
      city: '',
      locationsText: '',
      notificationNo: '',
      recruitmentNumber: '',
      recruitmentYear: todayStr.slice(0, 4),
      examName: '',
      publishedAt: todayStr,
      applicationStartDate: todayStr,
      applicationLastDate: '',
      openingDate: todayStr,
      deadline: '',
      examDate: '',
      admitCardDate: '',
      resultDate: '',
      vacancies: '',
      categoryWiseVacanciesText: '',
      qualifications: [],
      minimumQualification: '',
      streamsText: '',
      specialization: '',
      certificationsText: '',
      experience: 'Freshers Eligible',
      experienceLevel: 'Freshers',
      skillsText: '',
      qualification: { en: '', te: '' },
      ageLimit: { en: '', te: '' },
      ageMin: '',
      ageMax: '',
      ageRelaxation: '',
      applicationFee: { en: '', te: '' },
      selectionProcess: { en: '', te: '' },
      examPattern: '',
      syllabus: '',
      syllabusExamId: '',
      requiredDocumentsText: '',
      applicationProcedure: '',
      salary: { en: '', te: '' },
      salaryMin: '',
      salaryMax: '',
      summary: { en: '', te: '' },
      description: { en: '', te: '' },
      officialUrl: '',
      officialWebsite: '',
      applyUrl: '',
      pdfUrl: '',
      status: 'OPEN',
      isDraft: false,
      featured: false
    };
  }

  return {
    ...item,
    title: typeof item.title === 'object' ? { en: '', te: '', ...item.title } : { en: item.title || '', te: '' },
    organization: typeof item.organization === 'object' ? { en: '', te: '', ...item.organization } : { en: item.organization || '', te: '' },
    department: item.department || '',
    jobType: item.jobType || 'Government',
    sector: item.sector || 'Central Government',
    state: item.state || item.region || 'All India',
    city: item.city || '',
    locationsText: Array.isArray(item.locations) ? item.locations.join(', ') : '',
    notificationNo: item.notificationNo || item.recruitmentNumber || '',
    recruitmentNumber: item.recruitmentNumber || item.notificationNo || '',
    recruitmentYear: item.recruitmentYear || (normalizeDateIST(item.publishedAt) || '').slice(0, 4) || todayStr.slice(0, 4),
    examName: item.examName || '',
    applicationStartDate: getApplicationStartDate(item),
    applicationLastDate: getApplicationLastDate(item),
    publishedAt: item.publishedAt || '',
    examDate: item.examDate || '',
    admitCardDate: item.admitCardDate || '',
    resultDate: item.resultDate || '',
    vacancies: item.vacancies || '',
    categoryWiseVacanciesText: formatCategoryVacanciesText(item.categoryWiseVacancies),
    qualifications: Array.isArray(item.qualifications) ? item.qualifications : [],
    minimumQualification: item.minimumQualification || '',
    streamsText: Array.isArray(item.streams) ? item.streams.join(', ') : (item.streams || ''),
    specialization: item.specialization || '',
    certificationsText: Array.isArray(item.certifications) ? item.certifications.join(', ') : (item.certifications || ''),
    experience: item.experience || '',
    experienceLevel: item.experienceLevel || 'Freshers',
    skillsText: Array.isArray(item.skills) ? item.skills.join(', ') : (item.skills || ''),
    qualification: typeof item.qualification === 'object' ? { en: '', te: '', ...item.qualification } : { en: item.qualification || '', te: '' },
    ageLimit: typeof item.ageLimit === 'object' ? { en: '', te: '', ...item.ageLimit } : { en: item.ageLimit || '', te: '' },
    ageMin: item.ageMin ?? '',
    ageMax: item.ageMax ?? '',
    ageRelaxation: item.ageRelaxation || '',
    applicationFee: typeof item.applicationFee === 'object' ? { en: '', te: '', ...item.applicationFee } : { en: item.applicationFee || '', te: '' },
    selectionProcess: typeof item.selectionProcess === 'object' ? { en: '', te: '', ...item.selectionProcess } : { en: item.selectionProcess || '', te: '' },
    examPattern: item.examPattern || '',
    syllabus: item.syllabus || '',
    syllabusExamId: item.syllabusExamId || '',
    requiredDocumentsText: Array.isArray(item.requiredDocuments)
      ? item.requiredDocuments.join('\n')
      : (item.requiredDocuments || ''),
    applicationProcedure: item.applicationProcedure || '',
    salary: typeof item.salary === 'object' ? { en: '', te: '', ...item.salary } : { en: item.salary || '', te: '' },
    salaryMin: item.salaryMin ?? '',
    salaryMax: item.salaryMax ?? '',
    summary: typeof item.summary === 'object' ? { en: '', te: '', ...item.summary } : { en: item.summary || '', te: '' },
    description: typeof item.description === 'object' ? { en: '', te: '', ...item.description } : { en: item.description || '', te: '' },
    officialWebsite: item.officialWebsite || '',
    isDraft: item.status === 'Draft' || item.isDraft
  };
}

function buildAdminUpdatePayload(formItem) {
  const normStart = normalizeDateIST(formItem.applicationStartDate || formItem.openingDate);
  const normLast = normalizeDateIST(formItem.applicationLastDate || formItem.deadline);
  const autoStatus = formItem.isDraft ? 'Draft' : calculateJobStatus(normStart, normLast);
  const {
    locationsText: _lt,
    streamsText: _st,
    certificationsText: _ct,
    skillsText: _skt,
    requiredDocumentsText: _rdt,
    categoryWiseVacanciesText: _cwt,
    ...rest
  } = formItem;

  const recNo = (formItem.recruitmentNumber || formItem.notificationNo || '').trim();
  const minSal = Number(formItem.salaryMin);
  const maxSal = Number(formItem.salaryMax);
  const minAge = Number(formItem.ageMin);
  const maxAge = Number(formItem.ageMax);

  return {
    ...rest,
    notificationNo: recNo,
    recruitmentNumber: recNo,
    recruitmentYear:
      (formItem.recruitmentYear || '').trim() ||
      (normalizeDateIST(formItem.publishedAt) || '').slice(0, 4) ||
      undefined,
    department: (formItem.department || '').trim() || undefined,
    jobType: formItem.jobType || 'Government',
    sector: formItem.sector || 'Central Government',
    state: (formItem.state || '').trim() || formItem.region || 'All India',
    city: (formItem.city || '').trim() || undefined,
    locations: splitCommaList(formItem.locationsText),
    qualifications: Array.isArray(formItem.qualifications) ? formItem.qualifications : [],
    minimumQualification: formItem.minimumQualification || undefined,
    streams: splitCommaList(formItem.streamsText),
    specialization: (formItem.specialization || '').trim() || undefined,
    certifications: splitCommaList(formItem.certificationsText),
    experience: (formItem.experience || '').trim() || undefined,
    experienceLevel: formItem.experienceLevel || 'Freshers',
    skills: splitCommaList(formItem.skillsText),
    categoryWiseVacancies: parseCategoryVacanciesInput(formItem.categoryWiseVacanciesText),
    salaryMin: Number.isFinite(minSal) && minSal > 0 ? minSal : undefined,
    salaryMax: Number.isFinite(maxSal) && maxSal > 0 ? maxSal : undefined,
    ageMin: Number.isFinite(minAge) && minAge > 0 ? minAge : undefined,
    ageMax: Number.isFinite(maxAge) && maxAge > 0 ? maxAge : undefined,
    ageRelaxation: (formItem.ageRelaxation || '').trim() || undefined,
    examName: (formItem.examName || '').trim() || undefined,
    examPattern: (formItem.examPattern || '').trim() || undefined,
    syllabus: (formItem.syllabus || '').trim() || undefined,
    syllabusExamId: (formItem.syllabusExamId || '').trim() || undefined,
    requiredDocuments: splitLinesList(formItem.requiredDocumentsText),
    applicationProcedure: (formItem.applicationProcedure || '').trim() || undefined,
    officialWebsite: (formItem.officialWebsite || '').trim() || undefined,
    applicationStartDate: normStart,
    applicationLastDate: normLast,
    openingDate: normStart,
    deadline: normLast,
    publishedAt: normalizeDateIST(formItem.publishedAt) || normStart,
    examDate: formItem.examDate?.trim() || '',
    admitCardDate: normalizeDateIST(formItem.admitCardDate) || '',
    resultDate: normalizeDateIST(formItem.resultDate) || '',
    vacancies: formItem.vacancies?.trim() || '',
    status: autoStatus
  };
}

export default function AdminPage() {
  const { currentUser, isAdmin, loading: authLoading, loginWithGoogle, loginWithEmail, logoutAdmin, logoutUser, authError, isFirebaseConfigured } = useAuth();
  const { t, getLocalized } = useLanguage();

  // Login form state
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // Active admin tab: 'overview' | 'notifications' | 'currentAffairs' | 'questions' | 'resources'
  const [activeTab, setActiveTab] = useState('overview');

  // Datasets
  const [updates, setUpdates] = useState([]);
  const [currentAffairs, setCurrentAffairs] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [mockQuestions, setMockQuestions] = useState([]);
  const [resources, setResources] = useState([]);
  const [pdfPurchases, setPdfPurchases] = useState([]);
  const [purchaseBusyId, setPurchaseBusyId] = useState('');
  const [loading, setLoading] = useState(true);

  // Filter & Search inside Admin
  const [searchQuery, setSearchQuery] = useState('');
  const [notifSearchQuery, setNotifSearchQuery] = useState('');
  const [notifStatusFilter, setNotifStatusFilter] = useState('ALL'); // 'ALL' | 'OPEN' | 'UPCOMING' | 'CLOSED' | 'DRAFT'
  const [caTopicFilter, setCaTopicFilter] = useState('All');
  const [caStatusFilter, setCaStatusFilter] = useState('ALL'); // 'ALL' | 'Published' | 'Draft'
  const [caSearchQuery, setCaSearchQuery] = useState('');
  const [caPublishingAll, setCaPublishingAll] = useState(false);
  const [caSectionTab, setCaSectionTab] = useState('articles'); // 'articles' | 'audit'
  const [caPage, setCaPage] = useState(1);
  const [gkPage, setGkPage] = useState(1);

  // Modals state
  const [editingItem, setEditingItem] = useState(null);
  const [editType, setEditType] = useState(''); // 'update' | 'ca' | 'gk' | 'resource'
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, id: null, type: null, title: '' });
  const [successToast, setSuccessToast] = useState('');
  const [toastType, setToastType] = useState('success');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [previewJobModal, setPreviewJobModal] = useState(null);
  // Verified live-sync state (only ever set from real Firestore responses).
  const [syncState, setSyncState] = useState(getSyncState);

  // Quick image modal state for Current Affairs
  const [imageModalItem, setImageModalItem] = useState(null);
  const [quickImageUrl, setQuickImageUrl] = useState('');
  const [quickImageMeta, setQuickImageMeta] = useState({
    imageSourceName: '',
    imageSourceUrl: '',
    imageAuthor: '',
    imageCopyrightOwner: '',
    imageLicense: 'Unknown',
    imageLicenseUrl: '',
    imageType: 'Representational Image',
    imageCredit: ''
  });
  const [imageSaving, setImageSaving] = useState(false);

  // Quick document upload modal state for Study Materials & Previous Papers
  const [documentModalItem, setDocumentModalItem] = useState(null);
  const [quickDocUrl, setQuickDocUrl] = useState('');
  const [quickDocSize, setQuickDocSize] = useState('');
  const [quickDocCoverUrl, setQuickDocCoverUrl] = useState('');
  const [quickDocIsPaid, setQuickDocIsPaid] = useState(true);
  const [quickDocPrice, setQuickDocPrice] = useState(9);
  const [docSaving, setDocSaving] = useState(false);

  // Bulk JSON import for notifications
  const [importOpen, setImportOpen] = useState(false);
  const [importJson, setImportJson] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importSummary, setImportSummary] = useState(null);

  // Bulk JSON import for current affairs (supports a per-article imageUrl)
  const [caImportOpen, setCaImportOpen] = useState(false);
  const [caImportJson, setCaImportJson] = useState('');
  const [caImportBusy, setCaImportBusy] = useState(false);
  const [caImportSummary, setCaImportSummary] = useState(null);

  // Bulk JSON import for GK practice questions
  const [gkImportOpen, setGkImportOpen] = useState(false);
  const [gkImportJson, setGkImportJson] = useState('');
  const [gkImportBusy, setGkImportBusy] = useState(false);
  const [gkImportSummary, setGkImportSummary] = useState(null);

  const [shifts, setShifts] = useState(() => getAllShifts());

  const adminMockStats = useMemo(
    () => computeUnifiedStats(mockQuestions, shifts, { gkQuestionsCount: questions.length }),
    [mockQuestions, shifts, questions.length]
  );

  const loadAllAdminData = async () => {
    setLoading(true);
    try {
      const [up, ca, gk, mockGk, res, loadedShifts, loadedPurchases] = await Promise.all([
        getUpdates(true), // include drafts
        getCurrentAffairs(true),
        getQuestions(),
        getMockQuestions(),
        getUploadedResources(),
        loadAllShifts().catch(() => getAllShifts()),
        getAllPdfPurchases().catch(() => [])
      ]);
      setUpdates(up);
      setCurrentAffairs(ca);
      setQuestions(gk);
      setMockQuestions(mockGk);
      setResources(res);
      setPdfPurchases(Array.isArray(loadedPurchases) ? loadedPurchases : []);
      if (Array.isArray(loadedShifts) && loadedShifts.length > 0) {
        setShifts(loadedShifts);
      }
      return true;
    } catch (e) {
      console.error('Error loading admin dataset:', e);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleManualReload = async () => {
    if (loading) return;
    const ok = await loadAllAdminData();
    if (ok) {
      triggerToast('Latest details reloaded from server.');
    } else {
      triggerToast('Failed to reload details from server.', 'error');
    }
  };

  const refreshCurrentAffairsOnly = async () => {
    try {
      const ca = await getCurrentAffairs(true);
      setCurrentAffairs(ca);
    } catch (e) {
      console.error('Error refreshing current affairs:', e);
    }
  };

  const handlePublishAllDraftCa = async () => {
    setCaPublishingAll(true);
    try {
      const { publishedCount } = await publishAllDraftCurrentAffairs();
      await refreshCurrentAffairsOnly();
      if (publishedCount > 0) {
        triggerToast(`Published ${publishedCount} draft Current Affairs articles live to News Reels!`);
      } else {
        triggerToast('All Current Affairs articles are already published.');
      }
    } catch (err) {
      triggerToast(`Publish all failed: ${err.message}`, 'error');
    } finally {
      setCaPublishingAll(false);
    }
  };

  const handleTogglePublish = async (item, type = 'update') => {
    try {
      if (type === 'update') {
        const isCurrentlyDraft = item.status === 'Draft' || item.isDraft;
        const newStatus = isCurrentlyDraft
          ? calculateJobStatus(getApplicationStartDate(item), getApplicationLastDate(item))
          : 'Draft';
        const saved = await saveUpdate({ ...item, status: newStatus, isDraft: !isCurrentlyDraft });
        triggerToast(
          saved._firestoreSynced === false
            ? `Notification marked as ${isCurrentlyDraft ? newStatus : 'Draft'} (saved locally — Firestore sync pending)`
            : `Notification marked as ${isCurrentlyDraft ? newStatus : 'Draft'}`
        );
        await loadAllAdminData();
      } else if (type === 'ca') {
        const newStatus = item.status === 'Draft' ? 'Published' : 'Draft';
        await saveCurrentAffair({ ...item, status: newStatus, published: newStatus !== 'Draft' });
        triggerToast(`Current Affair marked as ${newStatus} & synced to Reels`);
        await refreshCurrentAffairsOnly();
      }
    } catch (err) {
      triggerToast(`Failed to update status: ${err.message}`, 'error');
    }
  };

  useEffect(() => {
    if (currentUser && isAdmin) {
      loadAllAdminData();
      const unsubCa = subscribeToCurrentAffairs((caList) => {
        setCurrentAffairs(caList || []);
      }, true);
      return () => unsubCa();
    }
    return undefined;
  }, [currentUser, isAdmin]);

  // Track verified Firestore sync health for the dashboard banner + diagnostics.
  useEffect(() => {
    const unsubscribe = subscribeToSyncState(setSyncState);
    return () => {
      unsubscribe();
    };
  }, []);

  const triggerToast = (msg, type = 'success') => {
    setToastType(type);
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(''), type === 'error' ? 5000 : 3000);
  };

  const handleBulkImport = async () => {
    setImportSummary(null);

    const parsed = safeJsonParse(importJson, null, 2 * 1024 * 1024);
    if (!parsed) {
      setImportSummary({ ok: 0, failed: 0, errors: ['Invalid JSON syntax or payload exceeds 2 MB safety limit.'], duplicates: [], items: [] });
      return;
    }

    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.updates)
        ? parsed.updates
        : Array.isArray(parsed?.jobs)
          ? parsed.jobs
          : Array.isArray(parsed?.notifications)
            ? parsed.notifications
            : Array.isArray(parsed?.items)
              ? parsed.items
              : null;

    if (!items || items.length === 0) {
      setImportSummary({ ok: 0, failed: 0, errors: ['Expected a non-empty array of job notifications.'], duplicates: [], items: [] });
      return;
    }
    if (items.length > 500) {
      setImportSummary({ ok: 0, failed: 0, errors: ['Bulk import is capped at 500 notifications per batch.'], duplicates: [], items: [] });
      return;
    }

    setImportBusy(true);
    const errors = [];
    const duplicates = [];
    const savedItems = [];
    let ok = 0;

    // Fetch fresh database state so duplicates from other sessions or recent saves are never missed
    let knownJobs = Array.isArray(updates) ? [...updates] : [];
    try {
      const freshUpdates = await getUpdates(true);
      if (Array.isArray(freshUpdates) && freshUpdates.length > 0) {
        knownJobs = [...freshUpdates];
      }
    } catch {
      // Fallback to in-memory updates
    }

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item || typeof item !== 'object') {
        errors.push(`Item ${i + 1} — Invalid item object format.`);
        continue;
      }

      // Title normalization (string or multilingual object)
      const enTitle = typeof item.title === 'string'
        ? item.title.trim()
        : item?.title?.en || item?.title?.te || item?.jobTitle || item?.name || '';
      const teTitle = typeof item.title === 'object' ? item.title?.te || '' : '';

      const label = enTitle || item?.id || `Item ${i + 1}`;

      // Organization normalization (string or multilingual object)
      const enOrg = typeof item.organization === 'string'
        ? item.organization.trim()
        : item?.organization?.en || item?.organization?.te || item?.org || item?.department || '';
      const teOrg = typeof item.organization === 'object' ? item.organization?.te || '' : '';

      // URL normalization & scheme validation
      const rawOfficialUrl = item.officialUrl || item.official_url || item.website || item.applyUrl || item.apply_url || '';
      const rawApplyUrl = item.applyUrl || item.apply_url || rawOfficialUrl || '';
      const rawPdfUrl = item.pdfUrl || item.pdf_url || item.notificationPdf || '';
      const officialUrl = sanitizeExternalUrl(rawOfficialUrl, '');
      const applyUrl = sanitizeExternalUrl(rawApplyUrl, officialUrl);
      const pdfUrl = rawPdfUrl ? sanitizeDocumentUrl(rawPdfUrl, '') : '';

      // Summary normalization
      const enSummary = typeof item.summary === 'string'
        ? item.summary.trim()
        : item?.summary?.en || (enTitle ? `${enTitle} recruitment notification issued by ${enOrg || 'Government Organization'}. Check official eligibility and important dates.` : '');
      const teSummary = typeof item.summary === 'object' ? item.summary?.te || '' : '';

      if (!enTitle) {
        errors.push(`Item ${i + 1} — missing required job title.`);
        continue;
      }
      if (!enOrg) {
        errors.push(`${label} — missing required organization name.`);
        continue;
      }
      if (!officialUrl) {
        errors.push(`${label} — missing or unsafe official website URL (must start with https:// or http://).`);
        continue;
      }

      // Important Date normalization
      const rawStart = item.applicationStartDate || item.startDate || item.openingDate || item.applicationStart || '';
      const rawLast = item.applicationLastDate || item.deadline || item.lastDate || item.closingDate || item.applicationEnd || '';
      const rawPublished = item.publishedAt || item.publishedDate || item.publishDate || '';
      const rawExam = item.examDate || item.examinationDate || '';
      const rawAdmit = item.admitCardDate || item.hallTicketDate || '';
      const rawResult = item.resultDate || '';

      const normStart = normalizeDateIST(rawStart);
      const normLast = normalizeDateIST(rawLast);
      const normPublished = normalizeDateIST(rawPublished) || rawPublished;
      const normAdmit = normalizeDateIST(rawAdmit) || rawAdmit;
      const normResult = normalizeDateIST(rawResult) || rawResult;

      // Validate dates order if both provided
      if (normStart && normLast && normStart > normLast) {
        errors.push(`${label} — Application Start Date (${normStart}) cannot be after Application Last Date (${normLast}).`);
        continue;
      }

      const payload = {
        ...item,
        title: { en: enTitle, te: teTitle },
        organization: { en: enOrg, te: teOrg },
        summary: { en: enSummary, te: teSummary },
        officialUrl,
        applyUrl,
        pdfUrl,
        applicationStartDate: normStart || rawStart || undefined,
        applicationLastDate: normLast || rawLast || undefined,
        openingDate: normStart || rawStart || undefined,
        deadline: normLast || rawLast || undefined,
        publishedAt: normPublished || undefined,
        examDate: rawExam ? String(rawExam).trim() : undefined,
        admitCardDate: normAdmit || undefined,
        resultDate: normResult || undefined
      };

      // Check against ALL existing DB records AND full records already accepted in this batch
      const duplicate = findDuplicateJob(knownJobs, payload, { isNewUpload: true });
      if (duplicate) {
        const dupTitle = duplicate.title?.en || duplicate.title?.te || duplicate.title || duplicate.id;
        duplicates.push(`${label} — duplicate skipped (matches "${dupTitle}")`);
        continue;
      }

      try {
        // Sequential save guarantees predictable order and triggers automatic status calculation via calculateJobStatus
        // eslint-disable-next-line no-await-in-loop
        const saved = await saveUpdate(payload, { isNewUpload: true, existingJobs: knownJobs });
        ok += 1;
        knownJobs.push(saved);
        savedItems.push({
          title: enTitle,
          status: saved.status,
          applicationStartDate: saved.applicationStartDate,
          applicationLastDate: saved.applicationLastDate,
          firestoreSynced: saved._firestoreSynced
        });
      } catch (err) {
        if (String(err?.message || '').toLowerCase().includes('duplicate')) {
          duplicates.push(`${label} — ${err.message}`);
        } else {
          errors.push(`${label} — ${err.message}`);
        }
      }
    }

    setImportBusy(false);
    setImportSummary({ ok, failed: errors.length, errors, duplicates, items: savedItems });

    if (ok > 0) {
      await loadAllAdminData();
      const anyLocalOnly = savedItems.some((entry) => entry.firestoreSynced === false);
      const dupSuffix = duplicates.length > 0 ? ` (${duplicates.length} duplicate${duplicates.length === 1 ? '' : 's'} skipped)` : '';
      triggerToast(
        anyLocalOnly
          ? `Imported ${ok} notification${ok === 1 ? '' : 's'} locally${dupSuffix}`
          : `Imported ${ok} notification${ok === 1 ? '' : 's'}${dupSuffix}`
      );
    } else if (duplicates.length > 0 && errors.length === 0) {
      triggerToast(`No new notifications imported — ${duplicates.length} duplicate${duplicates.length === 1 ? '' : 's'} blocked.`, 'error');
    }
  };

  const importParseStatus = React.useMemo(() => {
    if (!importJson || !importJson.trim()) return null;
    const parsed = safeJsonParse(importJson, null, 2 * 1024 * 1024);
    if (!parsed) {
      return { valid: false, message: 'Invalid JSON syntax or payload exceeds 2 MB limit.' };
    }
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.updates)
        ? parsed.updates
        : Array.isArray(parsed?.jobs)
          ? parsed.jobs
          : Array.isArray(parsed?.notifications)
            ? parsed.notifications
            : Array.isArray(parsed?.items)
              ? parsed.items
              : null;
    if (!list) return { valid: false, message: 'JSON is valid syntax, but could not detect an array of jobs.' };

    const seen = [...updates];
    let duplicateCount = 0;
    for (const rawItem of list) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      if (findDuplicateJob(seen, rawItem, { isNewUpload: true })) {
        duplicateCount += 1;
      } else {
        seen.push(rawItem);
      }
    }

    return {
      valid: true,
      count: list.length,
      duplicateCount,
      newCount: Math.max(0, list.length - duplicateCount)
    };
  }, [importJson, updates]);

  const handleImportFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === 'string') {
        setImportJson(content);
        setImportSummary(null);
        triggerToast(`Loaded file: ${file.name}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadSample = () => {
    try {
      const blob = new Blob([SAMPLE_NOTIFICATIONS_JSON], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'examquesthub-notifications-sample.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      // ignore
    }
  };

  const handleDownloadCaTemplate = () => {
    const sample = [
      {
        headline: { en: 'Sample Current Affairs Headline', te: '' },
        summary: { en: 'Concise exam-oriented summary citing verified article facts.', te: '' },
        content: { en: 'Detailed background notes for UPSC, APPSC, TGPSC, SSC, and Banking.', te: '' },
        topic: 'National Affairs',
        eventDate: new Date().toISOString().split('T')[0],
        sourceName: 'Press Information Bureau',
        sourceUrl: 'https://pib.gov.in/',
        imageUrl: '',
        imageSourceName: '',
        imageSourceUrl: '',
        imageAuthor: '',
        imageCopyrightOwner: '',
        imageLicense: 'Unknown',
        imageLicenseUrl: '',
        imageType: 'No Image',
        imageCredit: '',
        examRelevance: ['UPSC', 'APPSC', 'SSC'],
        status: 'Published'
      }
    ];
    try {
      const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'examquesthub-current-affairs-template.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // ignore download failure
    }
  };

  const handleCaBulkImport = async () => {
    setCaImportSummary(null);

    const parsed = safeJsonParse(caImportJson, null, 2 * 1024 * 1024);
    if (!parsed) {
      setCaImportSummary({ ok: 0, failed: 0, errors: ['Invalid JSON syntax or payload exceeds 2 MB safety limit.'], warnings: [], duplicates: [] });
      return;
    }

    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.currentAffairs)
        ? parsed.currentAffairs
        : Array.isArray(parsed?.articles)
          ? parsed.articles
          : null;
    if (!items || items.length === 0) {
      setCaImportSummary({ ok: 0, failed: 0, errors: ['Expected a non-empty array of current affairs articles.'], warnings: [], duplicates: [] });
      return;
    }
    if (items.length > 500) {
      setCaImportSummary({ ok: 0, failed: 0, errors: ['Bulk import is capped at 500 articles per batch.'], warnings: [], duplicates: [] });
      return;
    }

    setCaImportBusy(true);
    const errors = [];
    const warnings = [];
    const duplicates = [];
    // Duplicates are rejected on a normalized headline, so the same story cannot
    // be imported twice under slightly different punctuation or casing.
    const dbHeadlines = new Set(
      currentAffairs.map((entry) => normalizeHeadlineKey(entry.headline?.en || entry.headline)).filter(Boolean)
    );
    const payloadHeadlines = new Set();
    const validPayloads = [];
    const today = new Date().toISOString().split('T')[0];

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i] || {};
      const headlineObj =
        typeof item.headline === 'string'
          ? { en: item.headline, te: '' }
          : typeof item.title === 'string'
            ? { en: item.title, te: '' }
            : item.headline?.en
              ? item.headline
              : item.title?.en
                ? item.title
                : null;
      const summaryObj =
        typeof item.summary === 'string'
          ? { en: item.summary, te: '' }
          : typeof item.description === 'string'
            ? { en: item.description, te: '' }
            : item.summary?.en
              ? item.summary
              : item.description?.en
                ? item.description
                : null;
      const contentObj =
        typeof item.content === 'string'
          ? { en: item.content, te: '' }
          : item.content;
      const rawSourceUrl = item.sourceUrl || item.url || item.link || '';
      const sourceUrl = sanitizeExternalUrl(rawSourceUrl, '');
      const label = headlineObj?.en || item?.id || `item ${i + 1}`;

      if (!headlineObj?.en || !sourceUrl || !summaryObj?.en) {
        errors.push(`${label} — missing required field or unsafe URL (headline.en, https sourceUrl, summary.en)`);
        continue;
      }

      const headlineKey = normalizeHeadlineKey(headlineObj.en);
      if (dbHeadlines.has(headlineKey)) {
        duplicates.push(`${label} — already exists in the database`);
        continue;
      }
      if (payloadHeadlines.has(headlineKey)) {
        duplicates.push(`${label} — repeated earlier in this import`);
        continue;
      }
      payloadHeadlines.add(headlineKey);

      const rawTopic = item.topic ?? item.category ?? item.subject;
      if (!rawTopic) {
        warnings.push(`${label} — no topic given, defaulted to "National Affairs"`);
      }

      const cleanImageUrl = sanitizeMediaUrl(item.imageUrl || '', '');
      const isExternalImg = Boolean(cleanImageUrl && !isLocalFallbackIllustrationUrl(cleanImageUrl));
      const hasImageSource = Boolean(String(item.imageSourceName || item.imageSource || '').trim());
      const hasKnownLicence = Boolean(
        item.imageLicense && IMAGE_LICENSES.includes(item.imageLicense) && item.imageLicense !== 'Unknown'
      );

      if (isExternalImg && (!hasImageSource || !hasKnownLicence)) {
        warnings.push(
          `${label} — external image imported as Unverified (missing image source or licence); public Reels will display a safe topic illustration until audited.`
        );
      }
      if (item.imageRightsVerified === true && isExternalImg) {
        warnings.push(
          `${label} — imageRightsVerified:true ignored on bulk import; complete admin verification checklist in Image Copyright Audit.`
        );
      }

      validPayloads.push({
        ...item,
        headline: headlineObj,
        summary: summaryObj,
        ...(contentObj ? { content: contentObj } : {}),
        sourceUrl,
        imageUrl: cleanImageUrl,
        imageSourceName: String(item.imageSourceName || item.imageSource || '').trim(),
        imageSourceUrl: sanitizeExternalUrl(item.imageSourceUrl || '', ''),
        imageAuthor: String(item.imageAuthor || '').trim(),
        imageCopyrightOwner: String(item.imageCopyrightOwner || '').trim(),
        imageLicense: IMAGE_LICENSES.includes(item.imageLicense) ? item.imageLicense : (cleanImageUrl ? 'Unknown' : ''),
        imageLicenseUrl: sanitizeExternalUrl(item.imageLicenseUrl || '', ''),
        imageCredit: String(item.imageCredit || '').trim(),
        imageType: IMAGE_TYPES.includes(item.imageType) ? item.imageType : (cleanImageUrl ? 'Representational Image' : 'No Image'),
        imageRightsVerified: isLocalFallbackIllustrationUrl(cleanImageUrl) && item.imageLicense === 'Original Content',
        imageAuditStatus:
          isLocalFallbackIllustrationUrl(cleanImageUrl) && item.imageLicense === 'Original Content'
            ? 'Verified'
            : cleanImageUrl
              ? 'Unverified'
              : 'No Image',
        topic: normalizeTopic(rawTopic),
        eventDate: item.eventDate || today,
        publishedAt: item.publishedAt || today,
        status: item.status || 'Published'
      });
    }

    let ok = 0;
    if (validPayloads.length > 0) {
      try {
        await bulkSaveCurrentAffairs(validPayloads);
        ok = validPayloads.length;
      } catch (batchErr) {
        for (let i = 0; i < validPayloads.length; i += 1) {
          const payload = validPayloads[i];
          try {
            // eslint-disable-next-line no-await-in-loop
            await saveCurrentAffair(payload);
            ok += 1;
          } catch (err) {
            errors.push(`${payload.headline?.en || payload.id} — ${err.message}`);
          }
        }
        if (ok === 0 && errors.length === 0) {
          errors.push(batchErr.message);
        }
      }
    }

    setCaImportBusy(false);
    setCaImportSummary({ ok, failed: errors.length, errors, warnings, duplicates });

    if (ok > 0) {
      setCaImportJson('');
      refreshCurrentAffairsOnly();
      triggerToast(
        `Imported ${ok} current affairs article${ok === 1 ? '' : 's'} & synced to Reels${
          duplicates.length ? `, ${duplicates.length} duplicate skipped` : ''
        }`
      );
    }
  };

  const handleGkBulkImport = async () => {
    setGkImportSummary(null);

    const parsed = safeJsonParse(gkImportJson, null, 2 * 1024 * 1024);
    if (!parsed) {
      setGkImportSummary({ ok: 0, failed: 0, errors: ['Invalid JSON syntax or payload exceeds 2 MB safety limit.'], duplicates: [] });
      return;
    }

    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.questions)
        ? parsed.questions
        : null;
    if (!items || items.length === 0) {
      setGkImportSummary({ ok: 0, failed: 0, errors: ['Expected a non-empty array of GK questions.'], duplicates: [] });
      return;
    }
    if (items.length > 500) {
      setGkImportSummary({ ok: 0, failed: 0, errors: ['Bulk import is capped at 500 GK questions per batch.'], duplicates: [] });
      return;
    }

    // Duplicate detection is based on the English question text, ignoring case and
    // extra whitespace.
    const normalizeText = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const dbText = new Set(questions.map((q) => normalizeText(q?.question?.en)).filter(Boolean));
    const payloadText = new Set();

    setGkImportBusy(true);
    const errors = [];
    const duplicates = [];
    let ok = 0;

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const label = item?.question?.en || item?.id || `item ${i + 1}`;

      const enOptions = Array.isArray(item?.options?.en) ? item.options.en : null;
      if (!item?.question?.en || !enOptions || enOptions.length < 4 || enOptions.slice(0, 4).some((o) => !o || !String(o).trim()) || !item?.explanation?.en) {
        errors.push(`${label} — missing required field (question.en, 4 options in options.en, explanation.en)`);
        continue;
      }

      // Accept correctAnswer as a number (0-3) or a letter (A-D).
      let correctAnswer = item.correctAnswer;
      if (typeof correctAnswer === 'string') {
        correctAnswer = 'ABCD'.indexOf(correctAnswer.trim().toUpperCase());
      }
      if (!Number.isInteger(correctAnswer) || correctAnswer < 0 || correctAnswer > 3) {
        errors.push(`${label} — correctAnswer must be 0-3 or "A"-"D"`);
        continue;
      }

      // Skip questions that already exist in Firestore, or repeat within this payload.
      const key = normalizeText(item.question.en);
      if (dbText.has(key)) {
        duplicates.push(`${label} — already exists in the database`);
        continue;
      }
      if (payloadText.has(key)) {
        duplicates.push(`${label} — repeated earlier in this import`);
        continue;
      }
      payloadText.add(key);

      try {
        const payload = stripDangerousKeys({
          ...item,
          options: { ...item.options, en: enOptions.slice(0, 4) },
          correctAnswer,
          topic: item.topic || 'General Knowledge',
          isPyq: Boolean(item.isPyq),
          examSource: item.examSource || 'ExamQuestHub Practice'
        });
        // Sequential on purpose: surfaces the first real Firestore error (e.g.
        // permission-denied) instead of firing N failing writes at once.
        // eslint-disable-next-line no-await-in-loop
        await saveQuestion(payload);
        ok += 1;
      } catch (err) {
        errors.push(`${label} — ${err.message}`);
      }
    }

    setGkImportBusy(false);
    setGkImportSummary({ ok, failed: errors.length, errors, duplicates });

    if (ok > 0) {
      await loadAllAdminData();
      triggerToast(`Imported ${ok} GK question${ok === 1 ? '' : 's'}${duplicates.length ? `, ${duplicates.length} duplicate skipped` : ''}`);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginLoading(true);
    await loginWithEmail(emailInput, passwordInput);
    setLoginLoading(false);
  };

  const handleDemoLogin = async () => {
    setLoginLoading(true);
    await loginWithEmail('admin@examquesthub.com', 'AdminPass123!');
    setLoginLoading(false);
  };

  // Metric counts calculated dynamically from real data
  const totalPublished = updates.filter(u => u.status !== 'Draft' && !u.isDraft).length;
  const totalDrafts = updates.filter(u => u.status === 'Draft' || u.isDraft).length;
  const totalOpen = updates.filter(u => !u.isDraft && u.status !== 'Draft' && isJobOpen(u)).length;
  const totalUpcoming = updates.filter(u => !u.isDraft && u.status !== 'Draft' && isJobUpcoming(u)).length;
  const totalClosed = updates.filter(u => !u.isDraft && u.status !== 'Draft' && isJobClosed(u)).length;
  const needsVerification = updates.filter(u => !u.verifiedAt && u.status !== 'Draft' && !u.isDraft).length;

  // Delete handler
  const confirmDeleteAction = async () => {
    const { id, type } = deleteConfirm;
    if (!id || !type) return;

    try {
      if (type === 'all-updates') {
        await deleteAllUpdates();
        setUpdates([]);
        triggerToast('All job notifications deleted from database.');
      } else if (type === 'update') {
        await deleteUpdate(id);
        setUpdates(prev => prev.filter(i => i.id !== id));
        triggerToast('Notification deleted successfully.');
      } else if (type === 'ca') {
        await deleteCurrentAffair(id);
        setCurrentAffairs(prev => prev.filter(i => i.id !== id));
        triggerToast('Current affairs item removed.');
      } else if (type === 'gk') {
        await deleteQuestion(id);
        setQuestions(prev => prev.filter(i => i.id !== id));
        triggerToast('GK Question deleted.');
      } else if (type === 'resource') {
        await deleteResource(id);
        setResources(prev => prev.filter(i => i.id !== id));
        triggerToast('Study resource deleted.');
      }
    } catch (err) {
      triggerToast(`Delete failed: ${err.message}`);
    }
    setDeleteConfirm({ isOpen: false, id: null, type: null, title: '' });
  };

  // Reset demo data handler
  const handleResetData = () => {
    resetDemonstrationData();
    loadAllAdminData();
    triggerToast('Demonstration records restored to initial state.');
  };

  if (authLoading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center px-4">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-slate-200 border-t-[#12345A] rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-[#12345A]">Checking admin session...</p>
        </div>
      </div>
    );
  }

  // -----------------------------------------------------------------
  // 1. RENDER LOGIN SCREEN IF NOT AUTHENTICATED OR NOT ADMIN
  // -----------------------------------------------------------------
  if (!currentUser || !isAdmin) {
    return (
      <div className="max-w-[480px] mx-auto px-3 sm:px-4 py-8 sm:py-16 pb-24 sm:pb-16">
        <div className="bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-8 border border-[#E3EAF2] shadow-sm space-y-5 sm:space-y-6">
          <div className="text-center space-y-2">
            <img
              src="/assets/aistudio/examquesthub-logo.png"
              alt="ExamQuestHub Logo"
              className="w-16 h-16 object-contain mx-auto drop-shadow-sm"
            />
            <h1 className="font-heading font-extrabold text-2xl text-[#182B45]">
              {t('adminLogin')}
            </h1>
            <p className="text-xs text-slate-500">
              {t('adminLoginDesc')}
            </p>
          </div>

          <FirebaseBanner forceShow={false} />

          {currentUser && !isAdmin && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
              <p className="font-semibold">
                Signed in as <strong>{currentUser.email || 'User'}</strong>, which does not have administrator privileges.
              </p>
              <button
                type="button"
                onClick={logoutUser}
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold hover:bg-amber-100 cursor-pointer"
              >
                Sign out and switch to Admin account
              </button>
            </div>
          )}

          {authError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{authError}</span>
            </div>
          )}

          {isFirebaseConfigured && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={loginLoading}
                onClick={async () => {
                  setLoginLoading(true);
                  await loginWithGoogle();
                  setLoginLoading(false);
                }}
                className="w-full py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all flex items-center justify-center gap-2.5 shadow-xs disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>{loginLoading ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>

              <div className="relative flex items-center justify-center py-1">
                <div className="border-t border-slate-200 w-full" />
                <span className="bg-white px-2.5 text-[11px] text-slate-400 uppercase font-semibold">Or with Email</span>
              </div>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('email')}
              </label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="editor@examquesthub.com"
                className="w-full px-3.5 py-2.5 text-sm sm:text-xs bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('password')}
              </label>
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm sm:text-xs bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3 bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold rounded-xl transition-colors shadow-sm disabled:opacity-50"
            >
              {loginLoading ? 'Verifying...' : t('loginButton')}
            </button>
          </form>

          {!isFirebaseConfigured && (
          <div className="pt-4 border-t border-slate-100 text-center">
            <p className="text-[11px] text-slate-400 mb-2">
              Firebase is not connected. Local preview login only:
            </p>
            <button
              type="button"
              onClick={handleDemoLogin}
              className="w-full py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
            >
              Log in as Demo Administrator
            </button>
          </div>
          )}
        </div>
      </div>
    );
  }

  // -----------------------------------------------------------------
  // 2. AUTHENTICATED ADMIN DASHBOARD
  // -----------------------------------------------------------------
  return (
    <div className="w-full min-w-0 max-w-[1200px] mx-auto px-3 sm:px-6 py-3 sm:py-6 pb-28 sm:pb-10 space-y-3.5 sm:space-y-6 overflow-x-hidden">
      
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 border border-[#E3EAF2] flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/assets/aistudio/examquesthub-logo.png"
            alt="ExamQuestHub Logo"
            className="w-10 h-10 sm:w-12 sm:h-12 object-contain rounded-full shadow-xs shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-heading font-extrabold text-lg sm:text-2xl text-[#182B45]">
                {t('adminDashboard')}
              </h1>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase tracking-wider shrink-0">
                Authorized
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate" title={currentUser.email || ''}>
              Signed in as <strong className="text-slate-700">{currentUser.email}</strong>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            disabled={loading}
            onClick={handleManualReload}
            aria-label="Reload data from server"
            title="Reload latest details from server"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[40px] sm:min-h-0 rounded-xl border border-[#DCE6F3] bg-[#F6F8FC] hover:bg-[#EAF3FF] hover:border-[#2468B4]/40 text-[#12345A] text-xs font-bold transition-colors disabled:opacity-75 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#2468B4] shrink-0 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Reloading...' : 'Reload'}</span>
          </button>

          {!isFirebaseConfigured && (
          <button
            type="button"
            onClick={handleResetData}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[40px] sm:min-h-0 rounded-xl text-slate-600 hover:text-[#12345A] hover:bg-slate-100 text-xs font-semibold transition-colors col-span-2 sm:col-span-1 border border-slate-200 sm:border-0"
            title="Reset demonstration data to default"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Reset Demo Data</span>
          </button>
          )}

          <button
            type="button"
            onClick={logoutAdmin}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[40px] sm:min-h-0 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-semibold transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>{t('logout')}</span>
          </button>
        </div>
      </div>

      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#F4F8FD] border border-[#DCE6F3] text-xs font-semibold text-[#12345A]"
        >
          <span
            aria-hidden="true"
            className="w-4 h-4 shrink-0 rounded-full border-2 border-[#C7DAEF] border-t-[#2468B4] animate-spin"
          />
          <span>Fetching details from server...</span>
        </div>
      )}

      {/* Firebase Status Banner */}
      <FirebaseBanner forceShow={false} />

      {/* Success Toast */}
      {successToast && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-150 border ${
            toastType === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {toastType === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{successToast}</span>
        </div>
      )}

      {/* Real Summary Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2 sm:gap-4">
        <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-5 border border-[#E3EAF2] min-w-0">
          <span className="text-[10.5px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider block truncate">
            {t('totalPublished')}
          </span>
          <div className="text-lg sm:text-2xl font-extrabold text-[#12345A] mt-0.5 sm:mt-1 tabular-nums">
            {totalPublished}
          </div>
          <span className="text-[10px] text-emerald-600 font-medium block truncate">
            Active on public portal
          </span>
        </div>

        <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-5 border border-[#E3EAF2] min-w-0">
          <span className="text-[10.5px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider block truncate">
            {t('draftsCount')}
          </span>
          <div className="text-lg sm:text-2xl font-extrabold text-amber-900 mt-0.5 sm:mt-1 tabular-nums">
            {totalDrafts}
          </div>
          <span className="text-[10px] text-amber-700 font-medium block truncate">
            Hidden from public
          </span>
        </div>

        <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-5 border border-[#E3EAF2] min-w-0">
          <span className="text-[10.5px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider block truncate">
            {t('needsVerification')}
          </span>
          <div className="text-lg sm:text-2xl font-extrabold text-[#2468B4] mt-0.5 sm:mt-1 tabular-nums">
            {needsVerification}
          </div>
          <span className="text-[10px] text-slate-400 font-medium block truncate">
            Requires gazette check
          </span>
        </div>

        <div className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-5 border border-[#E3EAF2] min-w-0">
          <span className="text-[10.5px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider block truncate">
            {t('closedCount')}
          </span>
          <div className="text-lg sm:text-2xl font-extrabold text-slate-600 mt-0.5 sm:mt-1 tabular-nums">
            {totalClosed}
          </div>
          <span className="text-[10px] text-slate-400 font-medium block truncate">
            Past application window
          </span>
        </div>

        <div
          onClick={() => setActiveTab('mockTests')}
          className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-5 border border-[#E3EAF2] hover:border-[#2468B4] transition cursor-pointer group col-span-2 lg:col-span-1 shadow-2xs flex sm:block items-center justify-between gap-2 min-w-0"
        >
          <div className="min-w-0">
            <span className="text-[10.5px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider block group-hover:text-[#2468B4] transition truncate">
              Verified Mock Bank
            </span>
            <div className="text-lg sm:text-2xl font-extrabold text-[#12345A] mt-0.5 sm:mt-1 flex items-center gap-1.5 tabular-nums">
              <span>{mockQuestions.length > 0 ? adminMockStats.verifiedQuestions.toLocaleString() : '...'}</span>
              <Award className="w-4 h-4 text-[#F2BE4F] shrink-0" />
            </div>
          </div>
          <span className="text-[10px] text-[#2468B4] font-medium flex items-center gap-1 text-right sm:text-left">
            {mockQuestions.length > 0
              ? `${adminMockStats.importantQuestions.toLocaleString()} Important · ${adminMockStats.totalShifts} Shifts · ${adminMockStats.totalMockTests} Tests`
              : 'Loading Question Bank...'}
          </span>
        </div>
      </div>

      {/* Verified sync health — never claims success unless Firestore actually answered */}
      {!syncState.live && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-xs sm:text-sm font-bold text-red-800">
              {syncState.quotaExceeded
                ? 'Firestore daily free-tier quota exceeded'
                : 'Live Firebase sync is not active'}
            </p>
            <p className="text-[11px] sm:text-xs text-red-700 leading-relaxed break-words">
              {syncState.quotaExceeded
                ? 'Daily Firestore read/write quota has been reached and resets tomorrow at midnight Pacific. Any updates you make now stay cached in this browser until quota resets or your project plan is upgraded.'
                : syncState.configured
                  ? 'Firestore has not answered yet. Anything you publish now is stored only in this browser and will NOT reach other devices.'
                  : 'Firebase is not configured in this build. Changes stay local to this browser only.'}
              {!syncState.quotaExceeded && syncState.lastError ? ` (${syncState.lastError})` : ''}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5">
              <button
                type="button"
                onClick={() => setActiveTab('diagnostics')}
                className="text-[11px] font-bold text-red-800 underline underline-offset-2 cursor-pointer"
              >
                Open diagnostics
              </button>
              {syncState.quotaExceeded && (
                <>
                  <a
                    href="https://console.firebase.google.com/project/examquesthub/firestore/databases/(default)/data?openUpgradeDialog=true"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-bold text-red-900 underline underline-offset-2"
                  >
                    Upgrade Firestore plan in Firebase Console
                  </a>
                  <a
                    href="https://firebase.google.com/pricing#cloud-firestore"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-red-700 underline underline-offset-2"
                  >
                    View Spark &amp; Blaze quota limits
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Tab Bar (Single-row swipeable strip on mobile; wrapped/inline bar on desktop) */}
      <div className="bg-white rounded-2xl p-1.5 border border-[#E3EAF2] flex items-center gap-1.5 sm:gap-1 overflow-x-auto no-scrollbar sm:flex-wrap text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-3 sm:px-4 py-2 min-h-[40px] sm:min-h-0 rounded-xl transition-all whitespace-nowrap shrink-0 text-center cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-[#12345A] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 bg-slate-50 sm:bg-transparent'
          }`}
        >
          Notifications ({updates.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('currentAffairs')}
          className={`px-3 sm:px-4 py-2 min-h-[40px] sm:min-h-0 rounded-xl transition-all whitespace-nowrap shrink-0 text-center cursor-pointer ${
            activeTab === 'currentAffairs'
              ? 'bg-[#12345A] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 bg-slate-50 sm:bg-transparent'
          }`}
        >
          Current Affairs ({currentAffairs.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('questions')}
          className={`px-3 sm:px-4 py-2 min-h-[40px] sm:min-h-0 rounded-xl transition-all whitespace-nowrap shrink-0 text-center cursor-pointer ${
            activeTab === 'questions'
              ? 'bg-[#12345A] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 bg-slate-50 sm:bg-transparent'
          }`}
        >
          GK Questions ({questions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('mockTests')}
          className={`px-3 sm:px-4 py-2 min-h-[40px] sm:min-h-0 rounded-xl transition-all whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'mockTests'
              ? 'bg-[#12345A] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 bg-slate-50 sm:bg-transparent'
          }`}
        >
          <Award className="w-3.5 h-3.5 text-[#F2BE4F] shrink-0" />
          <span>
            Question Bank ({mockQuestions.length > 0 ? adminMockStats.totalQuestions.toLocaleString() : '...'})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('resources')}
          className={`px-3 sm:px-4 py-2 min-h-[40px] sm:min-h-0 rounded-xl transition-all whitespace-nowrap shrink-0 text-center cursor-pointer ${
            activeTab === 'resources'
              ? 'bg-[#12345A] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 bg-slate-50 sm:bg-transparent'
          }`}
        >
          Resources ({resources.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('syllabus')}
          className={`px-3 sm:px-4 py-2 min-h-[40px] sm:min-h-0 rounded-xl transition-all whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'syllabus'
              ? 'bg-[#12345A] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 bg-slate-50 sm:bg-transparent'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 text-[#F2BE4F] shrink-0" />
          <span>Exam Syllabi</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('diagnostics')}
          className={`px-3 sm:px-4 py-2 min-h-[40px] sm:min-h-0 rounded-xl transition-all whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'diagnostics'
              ? 'bg-[#12345A] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 bg-slate-50 sm:bg-transparent'
          }`}
        >
          <Activity className="w-3.5 h-3.5 text-[#F2BE4F] shrink-0" />
          <span>System Diagnostics</span>
        </button>
      </div>

      {activeTab === 'overview' && (
        <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] space-y-4 sm:space-y-5">
          {/* Header & Primary Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-heading font-bold text-base sm:text-lg text-[#182B45]">
                Manage Exam Notifications
              </h2>
              <p className="text-xs text-slate-500">
                Application status is automatically calculated in Indian Standard Time (Asia/Kolkata) using Start Date & Deadline.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  setEditingItem(buildAdminUpdateFormState(null));
                  setEditType('update');
                  setFormError('');
                  setIsFormOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold rounded-xl transition-colors shadow-xs active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="truncate">{t('addNewUpdate')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setImportJson('');
                  setImportSummary(null);
                  setImportOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 bg-white border border-[#12345A] text-[#12345A] hover:bg-[#EAF3FF] text-xs font-bold rounded-xl transition-colors shadow-xs active:scale-95 cursor-pointer"
              >
                <Clipboard className="w-4 h-4 shrink-0" />
                <span>Bulk Import</span>
              </button>

              {updates.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirm({
                      isOpen: true,
                      id: 'all',
                      type: 'all-updates',
                      title: `ALL (${updates.length}) job notifications`
                    });
                  }}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold rounded-xl transition-colors shadow-2xs active:scale-95 cursor-pointer"
                  title="Delete all job notifications from database"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Delete All</span>
                </button>
              )}
            </div>
          </div>

          {/* Search Bar & Status Filter Tabs */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1 border-t border-slate-100">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={notifSearchQuery}
                onChange={(e) => setNotifSearchQuery(e.target.value)}
                placeholder="Search by job title or organization..."
                className="w-full pl-9 pr-8 py-2 text-xs bg-[#F6F8FC] border border-[#E3EAF2] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
              />
              {notifSearchQuery && (
                <button
                  type="button"
                  onClick={() => setNotifSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Status Filter Badges / Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs">
              <button
                type="button"
                onClick={() => setNotifStatusFilter('ALL')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                  notifStatusFilter === 'ALL'
                    ? 'bg-[#12345A] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All ({updates.length})
              </button>
              <button
                type="button"
                onClick={() => setNotifStatusFilter('OPEN')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  notifStatusFilter === 'OPEN'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>Open ({totalOpen})</span>
              </button>
              <button
                type="button"
                onClick={() => setNotifStatusFilter('UPCOMING')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  notifStatusFilter === 'UPCOMING'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                <span>Upcoming ({totalUpcoming})</span>
              </button>
              <button
                type="button"
                onClick={() => setNotifStatusFilter('CLOSED')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  notifStatusFilter === 'CLOSED'
                    ? 'bg-slate-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
                <span>Closed ({totalClosed})</span>
              </button>
              <button
                type="button"
                onClick={() => setNotifStatusFilter('DRAFT')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  notifStatusFilter === 'DRAFT'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                }`}
              >
                <span>Drafts ({totalDrafts})</span>
              </button>
            </div>
          </div>

          {/* Filtered Dataset Calculation */}
          {(() => {
            const filteredUpdates = updates.filter((item) => {
              const title = (getLocalized(item.title) || '').toLowerCase();
              const org = (getLocalized(item.organization) || '').toLowerCase();
              const q = notifSearchQuery.toLowerCase().trim();
              if (q && !title.includes(q) && !org.includes(q)) return false;

              const isDraftItem = item.status === 'Draft' || item.isDraft;
              if (notifStatusFilter === 'DRAFT') return isDraftItem;
              if (isDraftItem && notifStatusFilter !== 'ALL') return false;

              if (notifStatusFilter === 'OPEN') return isJobOpen(item);
              if (notifStatusFilter === 'UPCOMING') return isJobUpcoming(item);
              if (notifStatusFilter === 'CLOSED') return isJobClosed(item);

              return true;
            });

            if (filteredUpdates.length === 0) {
              if (loading) {
                return (
                  <div className="py-12 text-center bg-[#F6F8FC] rounded-2xl border border-[#DCE6F3]">
                    <div
                      aria-hidden="true"
                      className="w-8 h-8 border-[3px] border-[#DCE6F3] border-t-[#2468B4] rounded-full animate-spin mx-auto mb-3"
                    />
                    <p className="text-xs font-semibold text-[#12345A]">Fetching notifications from server...</p>
                  </div>
                );
              }
              return (
                <div className="py-12 text-center bg-[#F6F8FC] rounded-2xl border border-dashed border-slate-200">
                  <Clock className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-700">No job notifications found</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Try altering your search or status filter</p>
                </div>
              );
            }

            return (
              <>
                {/* Mobile Card View (md:hidden) with Status Highlighting */}
                <div className="space-y-3 md:hidden">
                  {filteredUpdates.map((item) => {
                    const effectiveSt = getEffectiveStatus(item);
                    const openNow = isJobOpen(item);
                    const upcomingNow = isJobUpcoming(item);
                    const closedNow = isJobClosed(item);
                    const draftNow = item.status === 'Draft' || item.isDraft;

                    const highlightClass = draftNow
                      ? 'border-amber-200 bg-amber-50/20'
                      : openNow
                      ? 'border-emerald-200 bg-emerald-50/20'
                      : upcomingNow
                      ? 'border-blue-200 bg-blue-50/20'
                      : 'border-slate-200 bg-[#F6F8FC]';

                    return (
                      <div
                        key={item.id}
                        className={`p-3.5 rounded-2xl border space-y-2.5 transition-all ${highlightClass}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <span className="text-[10px] font-semibold text-[#2468B4] uppercase tracking-wider block truncate">
                              {getLocalized(item.organization)}
                            </span>
                            <h4 className="font-heading font-bold text-xs text-[#182B45] line-clamp-2">
                              {getLocalized(item.title)}
                            </h4>
                          </div>
                          <StatusBadge status={effectiveSt} />
                        </div>

                        {/* Dates Breakdown */}
                        <div className="grid grid-cols-2 gap-2 text-[11px] bg-white/80 p-2.5 rounded-xl border border-slate-200/60">
                          <div>
                            <span className="text-[10px] text-slate-400 block font-medium">Application Start</span>
                            <span className="font-bold text-slate-800">
                              {getApplicationStartDate(item) ? formatDisplayDate(getApplicationStartDate(item)) : 'Not Announced'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block font-medium">Application Deadline</span>
                            <span className={`font-bold ${closedNow ? 'text-slate-500' : 'text-amber-900'}`}>
                              {getApplicationLastDate(item) ? formatDisplayDate(getApplicationLastDate(item)) : 'Not Announced'}
                            </span>
                          </div>
                          {item.publishedAt && (
                            <div className="col-span-2 pt-1 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                              <span>Published: {formatDisplayDate(item.publishedAt)}</span>
                              <span>{item.category} • {item.region}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60">
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(item, 'update')}
                            className={`px-2.5 py-1.5 min-h-[36px] rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                              item.status === 'Draft'
                                ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            {item.status === 'Draft' ? 'Draft • Publish' : 'Published'}
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItem(buildAdminUpdateFormState(item));
                                setEditType('update');
                                setFormError('');
                                setIsFormOpen(true);
                              }}
                              className="px-3 py-1.5 min-h-[36px] rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 active:bg-slate-100 cursor-pointer shadow-2xs"
                            >
                              <Edit2 className="w-3.5 h-3.5 text-[#12345A]" />
                              <span>Edit Dates & Info</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteConfirm({
                                  isOpen: true,
                                  id: item.id,
                                  type: 'update',
                                  title: getLocalized(item.title)
                                });
                              }}
                              className="px-2.5 py-1.5 min-h-[36px] min-w-[36px] rounded-lg bg-red-50 border border-red-100 text-red-600 text-xs font-semibold flex items-center justify-center gap-1 active:bg-red-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table View with Visual Highlighting */}
                <div className="overflow-x-auto hidden md:block">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-400 font-semibold uppercase text-[10px]">
                        <th className="py-3 px-3">Title & Organization</th>
                        <th className="py-3 px-3">Category</th>
                        <th className="py-3 px-3">Region</th>
                        <th className="py-3 px-3">Application Dates (IST)</th>
                        <th className="py-3 px-3">Calculated Status</th>
                        <th className="py-3 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUpdates.map((item) => {
                        const effectiveSt = getEffectiveStatus(item);
                        const openNow = isJobOpen(item);
                        const upcomingNow = isJobUpcoming(item);
                        const closedNow = isJobClosed(item);
                        const draftNow = item.status === 'Draft' || item.isDraft;

                        const rowBg = draftNow
                          ? 'bg-amber-50/30'
                          : openNow
                          ? 'bg-emerald-50/20'
                          : upcomingNow
                          ? 'bg-blue-50/20'
                          : 'hover:bg-slate-50/70';

                        return (
                          <tr key={item.id} className={`${rowBg} transition-colors`}>
                            <td className="py-3 px-3">
                              <div className="font-bold text-[#182B45] line-clamp-1 max-w-[280px]">
                                {getLocalized(item.title)}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {getLocalized(item.organization)}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                                {item.category}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-600">
                              {item.region}
                            </td>
                            <td className="py-3 px-3 text-slate-600 text-[11px]">
                              <div className="font-medium text-[#12345A]">
                                Start: {getApplicationStartDate(item) ? formatDisplayDate(getApplicationStartDate(item)) : <span className="text-slate-400 italic">Not Announced</span>}
                              </div>
                              <div className={`font-semibold ${closedNow ? 'text-slate-500' : 'text-amber-900'}`}>
                                End: {getApplicationLastDate(item) ? formatDisplayDate(getApplicationLastDate(item)) : <span className="text-slate-400 italic">Not Announced</span>}
                              </div>
                              {item.publishedAt && (
                                <div className="text-slate-400 text-[10px]">
                                  Pub: {formatDisplayDate(item.publishedAt)}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2">
                                <StatusBadge status={effectiveSt} />
                                <button
                                  type="button"
                                  onClick={() => handleTogglePublish(item, 'update')}
                                  className="text-[10px] font-semibold text-slate-500 hover:text-[#12345A] underline cursor-pointer"
                                >
                                  {item.status === 'Draft' ? 'Publish' : 'Unpublish'}
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingItem(buildAdminUpdateFormState(item));
                                    setEditType('update');
                                    setFormError('');
                                    setIsFormOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-600 hover:text-[#12345A] hover:bg-slate-100 cursor-pointer"
                                  title="Edit Dates & Details"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteConfirm({
                                      isOpen: true,
                                      id: item.id,
                                      type: 'update',
                                      title: getLocalized(item.title)
                                    });
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                                  title="Delete"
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
              </>
            );
          })()}
        </div>
      )}

      {/* -------------------------------------------------------------
          TAB 2: CURRENT AFFAIRS MANAGER
         ------------------------------------------------------------- */}
      {activeTab === 'currentAffairs' && (() => {
        const draftCaCount = currentAffairs.filter((c) => c.status === 'Draft' || c.published === false).length;
        const publishedCaCount = currentAffairs.length - draftCaCount;
        const unverifiedCaCount = currentAffairs.filter(
          (c) => Boolean(c.imageUrl) && !isLocalFallbackIllustrationUrl(c.imageUrl) && c.imageRightsVerified !== true
        ).length;
        const filteredCa = currentAffairs.filter((ca) => {
          const isCaDraft = ca.status === 'Draft' || ca.published === false;
          const matchesStatus =
            caStatusFilter === 'ALL' ||
            (caStatusFilter === 'Draft' && isCaDraft) ||
            (caStatusFilter === 'Published' && !isCaDraft);
          const matchesTopic = topicMatches(ca.topic, caTopicFilter);
          const text = ((ca.headline?.en || '') + ' ' + (ca.headline?.te || '') + ' ' + (ca.summary?.en || '')).toLowerCase();
          const matchesSearch = !caSearchQuery || text.includes(caSearchQuery.toLowerCase());
          return matchesStatus && matchesTopic && matchesSearch;
        });

        const caPageSize = 25;
        const caTotalPages = Math.max(1, Math.ceil(filteredCa.length / caPageSize));
        const safeCaPage = Math.min(caPage, caTotalPages);
        const pagedCa = filteredCa.slice((safeCaPage - 1) * caPageSize, safeCaPage * caPageSize);

        return (
        <div className="space-y-4">
          {/* Sub-Tab Bar inside Current Affairs: Articles List vs Image Copyright Audit */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:gap-2 bg-white p-1.5 sm:p-2 rounded-2xl border border-[#E3EAF2]">
            <button
              type="button"
              onClick={() => setCaSectionTab('articles')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                caSectionTab === 'articles'
                  ? 'bg-[#12345A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 bg-slate-50 sm:bg-transparent'
              }`}
            >
              <Globe2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Articles ({currentAffairs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setCaSectionTab('audit')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                caSectionTab === 'audit'
                  ? 'bg-[#12345A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 bg-slate-50 sm:bg-transparent'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Image Audit</span>
              {unverifiedCaCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-[#0B1F3A] text-[10px] font-extrabold shrink-0">
                  {unverifiedCaCount}
                </span>
              )}
            </button>
          </div>

          {caSectionTab === 'audit' ? (
            <ImageCopyrightAuditTab
              articles={currentAffairs}
              onArticlesUpdated={setCurrentAffairs}
              onToast={triggerToast}
            />
          ) : (
        <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-heading font-bold text-base sm:text-lg text-[#182B45]">
                Manage Current Affairs Articles
              </h2>
              <p className="text-xs text-slate-500">
                {publishedCaCount} live in News Reels{draftCaCount > 0 ? ` • ${draftCaCount} hidden in Draft` : ''}. Changes sync to Reels immediately.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
              {draftCaCount > 0 && (
                <button
                  type="button"
                  disabled={caPublishingAll}
                  onClick={handlePublishAllDraftCa}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {caPublishingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>{caPublishingAll ? 'Publishing...' : `Publish All Drafts (${draftCaCount})`}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setCaImportSummary(null);
                  setCaImportOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 bg-white border border-[#12345A]/20 text-[#12345A] hover:bg-[#EAF3FF] text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                <Clipboard className="w-4 h-4 shrink-0" />
                <span>Bulk Import</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingItem({
                    headline: { en: '', te: '' },
                    summary: { en: '', te: '' },
                    content: { en: '', te: '' },
                    topic: 'National Affairs',
                    eventDate: new Date().toISOString().split('T')[0],
                    publishedAt: new Date().toISOString().split('T')[0],
                    sourceName: 'PIB New Delhi',
                    sourceUrl: 'https://pib.gov.in',
                    imageUrl: '',
                    imageSourceName: '',
                    imageSourceUrl: '',
                    imageAuthor: '',
                    imageCopyrightOwner: '',
                    imageLicense: 'Unknown',
                    imageLicenseUrl: '',
                    imageCredit: '',
                    imageType: 'No Image',
                    imageRightsVerified: false,
                    imageAuditStatus: 'No Image',
                    status: 'Published',
                    createdAt: new Date().toISOString(),
                    examRelevance: ['UPSC', 'APPSC', 'SSC'],
                    tags: ['Current Affairs']
                  });
                  setEditType('ca');
                  setIsFormOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="truncate">{t('addNewCA')}</span>
              </button>
            </div>
          </div>

          {/* Current Affairs Status, Topic Filter & Search Bar */}
          <div className="bg-[#F8FAFC] border border-[#E3EAF2] rounded-2xl p-2.5 sm:p-3 flex flex-col lg:flex-row gap-2.5 sm:gap-3 items-stretch lg:items-center justify-between">
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 min-w-0">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar sm:flex-wrap bg-white border border-slate-200 rounded-xl p-1">
                {[
                  { key: 'ALL', label: `All (${currentAffairs.length})` },
                  { key: 'Published', label: `Published (${publishedCaCount})` },
                  { key: 'Draft', label: `Drafts (${draftCaCount})` }
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setCaStatusFilter(opt.key);
                      setCaPage(1);
                    }}
                    className={`px-2.5 py-1.5 sm:py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer text-center whitespace-nowrap shrink-0 ${
                      caStatusFilter === opt.key
                        ? 'bg-[#12345A] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                value={caTopicFilter}
                onChange={(e) => {
                  setCaTopicFilter(e.target.value);
                  setCaPage(1);
                }}
                className="w-full sm:w-auto max-w-full min-w-0 px-3 py-2 sm:py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 focus:outline-hidden focus:border-[#2468B4]"
              >
                <option value="All">All Topics ({currentAffairs.length})</option>
                {CURRENT_AFFAIR_TOPICS.map((topicName) => (
                  <option key={topicName} value={topicName}>
                    {topicName} ({currentAffairs.filter((c) => topicMatches(c.topic, topicName)).length})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-60">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search articles..."
                  value={caSearchQuery}
                  onChange={(e) => {
                    setCaSearchQuery(e.target.value);
                    setCaPage(1);
                  }}
                  className="w-full pl-8 pr-3 py-2 sm:py-1.5 bg-white border border-slate-300 rounded-xl text-xs placeholder:text-slate-400 focus:outline-hidden focus:border-[#2468B4]"
                />
              </div>
              {(caTopicFilter !== 'All' || caStatusFilter !== 'ALL' || caSearchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setCaTopicFilter('All');
                    setCaStatusFilter('ALL');
                    setCaSearchQuery('');
                    setCaPage(1);
                  }}
                  className="px-2.5 py-2 sm:py-1.5 rounded-lg text-slate-500 hover:text-slate-800 text-[11px] font-semibold hover:bg-slate-200/60 shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {pagedCa.map((ca) => {
              const caMedia = resolvePublicArticleImage(ca);
              const caFallback = getFallbackTopicIllustration(ca.topic);
              return (
              <div key={ca.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  {/* Thumbnail & Quick Paste Trigger */}
                  <div className="relative group shrink-0">
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                      <img
                        src={caMedia.displayUrl}
                        alt={getLocalized(ca.headline)}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = caFallback;
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setImageModalItem(ca);
                        setQuickImageUrl(ca.imageUrl || '');
                        setQuickImageMeta({
                          imageSourceName: ca.imageSourceName || '',
                          imageSourceUrl: ca.imageSourceUrl || '',
                          imageAuthor: ca.imageAuthor || '',
                          imageCopyrightOwner: ca.imageCopyrightOwner || '',
                          imageLicense: ca.imageLicense || 'Unknown',
                          imageLicenseUrl: ca.imageLicenseUrl || '',
                          imageType: ca.imageType || 'Representational Image',
                          imageCredit: ca.imageCredit || ''
                        });
                      }}
                      className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center rounded-xl text-[9px] font-bold"
                      title="Paste or change image"
                    >
                      <Clipboard className="w-3.5 h-3.5 mb-0.5" />
                      <span>Image</span>
                    </button>
                  </div>

                  {/* Headline & Metadata */}
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[10px] font-semibold border border-emerald-100">
                        {ca.topic}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          ca.imageRightsVerified && ca.imageAuditStatus === 'Verified'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        Img: {ca.imageAuditStatus || 'Unverified'}
                      </span>
                      {ca.examRelevance && (
                        <div className="flex flex-wrap items-center gap-1">
                          {ca.examRelevance.map((r, i) => (
                            <span key={i} className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[9px] font-medium">
                              {r}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <h4 className="font-bold text-[#182B45] text-sm leading-snug line-clamp-2 break-words">
                      {getLocalized(ca.headline)}
                    </h4>
                    <div className="text-[11px] text-slate-400 flex items-center gap-x-2 gap-y-0.5 flex-wrap">
                      <span>Event Date: {ca.eventDate}</span>
                      <span>•</span>
                      <span>Article Source: {ca.sourceName || '—'}</span>
                      <span>•</span>
                      <span>Image Source: {ca.imageSourceName || 'Not Set'}</span>
                    </div>
                  </div>
                </div>

                {/* Actions: Quick Publish, Image Paste, Edit, Delete */}
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-0 border-slate-100 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(ca, 'ca')}
                    className={`px-2.5 py-1.5 sm:py-1 min-h-[36px] sm:min-h-0 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                      ca.status === 'Draft'
                        ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    {ca.status === 'Draft' ? 'Draft • Publish' : 'Published'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setImageModalItem(ca);
                        setQuickImageUrl(ca.imageUrl || '');
                        setQuickImageMeta({
                          imageSourceName: ca.imageSourceName || '',
                          imageSourceUrl: ca.imageSourceUrl || '',
                          imageAuthor: ca.imageAuthor || '',
                          imageCopyrightOwner: ca.imageCopyrightOwner || '',
                          imageLicense: ca.imageLicense || 'Unknown',
                          imageLicenseUrl: ca.imageLicenseUrl || '',
                          imageType: ca.imageType || 'Representational Image',
                          imageCredit: ca.imageCredit || ''
                        });
                      }}
                      className="px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg bg-blue-50 border border-blue-200 text-[#12345A] hover:bg-blue-100 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      title="Update image & copyright source"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[#2468B4]" />
                      <span>Image</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem({
                          ...ca,
                          imageUrl: ca.imageUrl || '',
                          imageSourceName: ca.imageSourceName || '',
                          imageSourceUrl: ca.imageSourceUrl || '',
                          imageAuthor: ca.imageAuthor || '',
                          imageCopyrightOwner: ca.imageCopyrightOwner || '',
                          imageLicense: ca.imageLicense || 'Unknown',
                          imageLicenseUrl: ca.imageLicenseUrl || '',
                          imageCredit: ca.imageCredit || '',
                          imageType: ca.imageType || (ca.imageUrl ? 'Representational Image' : 'No Image'),
                          status: ca.status || 'Published',
                          examRelevance: ca.examRelevance || ['UPSC', 'APPSC', 'SSC']
                        });
                        setEditType('ca');
                        setFormError('');
                        setIsFormOpen(true);
                      }}
                      className="p-2 sm:p-1.5 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg text-slate-600 hover:text-[#12345A] hover:bg-slate-100 border border-slate-200 sm:border-0 cursor-pointer"
                      title="Edit full article"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDeleteConfirm({
                          isOpen: true,
                          id: ca.id,
                          type: 'ca',
                          title: getLocalized(ca.headline)
                        });
                      }}
                      className="p-2 sm:p-1.5 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200 sm:border-0"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
              );
            })}

            {filteredCa.length === 0 && (
              <div className="py-12 text-center text-slate-500 space-y-2">
                <p className="font-semibold text-sm text-slate-700">No articles found under &ldquo;{caTopicFilter}&rdquo;</p>
                <p className="text-xs text-slate-400">Click &quot;Add New CA&quot; to publish a current affair article for this topic.</p>
              </div>
            )}
          </div>

          {caTotalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
              <span className="text-slate-500 tabular-nums">
                Showing {(safeCaPage - 1) * caPageSize + 1}–{Math.min(safeCaPage * caPageSize, filteredCa.length)} of {filteredCa.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeCaPage <= 1}
                  onClick={() => setCaPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span className="px-2 font-bold text-[#12345A] tabular-nums">
                  {safeCaPage}/{caTotalPages}
                </span>
                <button
                  type="button"
                  disabled={safeCaPage >= caTotalPages}
                  onClick={() => setCaPage((p) => Math.min(caTotalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
          )}
        </div>
        );
      })()}

      {/* -------------------------------------------------------------
          TAB 3: GK QUESTIONS MANAGER
         ------------------------------------------------------------- */}
      {activeTab === 'questions' && (() => {
        const gkPageSize = 25;
        const gkTotalPages = Math.max(1, Math.ceil(questions.length / gkPageSize));
        const safeGkPage = Math.min(gkPage, gkTotalPages);
        const pagedGk = questions.slice((safeGkPage - 1) * gkPageSize, safeGkPage * gkPageSize);
        return (
        <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-heading font-bold text-base sm:text-lg text-[#182B45]">
                Manage GK Practice Questions
              </h2>
              <p className="text-xs text-slate-500">
                Add bilingual questions with options, verified answer keys, and explanations.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={() => {
                  setGkImportSummary(null);
                  setGkImportOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 bg-white border border-[#12345A]/20 text-[#12345A] hover:bg-[#EAF3FF] text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                <Clipboard className="w-4 h-4 shrink-0" />
                <span>Bulk Import</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingItem({
                    topic: 'Polity',
                    isPyq: false,
                    examSource: 'ExamQuestHub Practice',
                    question: { en: '', te: '' },
                    options: {
                      en: ['', '', '', ''],
                      te: ['', '', '', '']
                    },
                    correctAnswer: 0,
                    explanation: { en: '', te: '' }
                  });
                  setEditType('gk');
                  setIsFormOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="truncate">{t('addNewGK')}</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {pagedGk.map((q, idx) => (
              <div key={q.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-4">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[#12345A] tabular-nums">Q{(safeGkPage - 1) * gkPageSize + idx + 1}.</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                      {q.topic}
                    </span>
                    {q.isPyq && (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[10px] font-semibold">
                        PYQ: {q.examSource}
                      </span>
                    )}
                  </div>
                  <p className="font-medium text-[#182B45] break-words">
                    {getLocalized(q.question)}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-semibold">
                    Key: Option {String.fromCharCode(65 + q.correctAnswer)}
                  </p>
                </div>

                <div className="flex items-center justify-end gap-1.5 shrink-0 pt-1 sm:pt-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(q);
                      setEditType('gk');
                      setIsFormOpen(true);
                    }}
                    className="p-2 sm:p-1.5 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg text-slate-600 hover:text-[#12345A] hover:bg-slate-100 border border-slate-200 sm:border-0"
                    title="Edit"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteConfirm({
                        isOpen: true,
                        id: q.id,
                        type: 'gk',
                        title: getLocalized(q.question)
                      });
                    }}
                    className="p-2 sm:p-1.5 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200 sm:border-0"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {gkTotalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
              <span className="text-slate-500 tabular-nums">
                Showing {(safeGkPage - 1) * gkPageSize + 1}–{Math.min(safeGkPage * gkPageSize, questions.length)} of {questions.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeGkPage <= 1}
                  onClick={() => setGkPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span className="px-2 font-bold text-[#12345A] tabular-nums">
                  {safeGkPage}/{gkTotalPages}
                </span>
                <button
                  type="button"
                  disabled={safeGkPage >= gkTotalPages}
                  onClick={() => setGkPage((p) => Math.min(gkTotalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
        );
      })()}

      {/* -------------------------------------------------------------
          TAB 4: SUBJECT-WISE MOCK TEST QUESTIONS
         ------------------------------------------------------------- */}
      {activeTab === 'mockTests' && (
        <AdminMockTestsTab
          initialQuestions={mockQuestions}
          gkQuestionsCount={questions.length}
          onQuestionsChanged={setMockQuestions}
          onNotify={(message, type) => {
            triggerToast(message, type);
          }}
        />
      )}

      {/* -------------------------------------------------------------
          TAB 5: STUDY RESOURCES & PREVIOUS PAPERS MANAGER
         ------------------------------------------------------------- */}
      {activeTab === 'resources' && (
        <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-[#E3EAF2] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-heading font-bold text-base sm:text-lg text-[#182B45]">
                Manage Study Resources & Previous Papers
              </h2>
              <p className="text-xs text-slate-500">
                Upload official question papers, model test keys, and syllabus documents (PDF, DOC).
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingItem({
                  title: { en: '', te: '' },
                  category: 'Previous-Year Papers',
                  examBoard: 'UPSC',
                  year: '2025',
                  fileSize: '2.0 MB PDF',
                  downloadUrl: '',
                  coverImageUrl: '',
                  officialSource: '',
                  description: { en: '', te: '' },
                  subject: '',
                  pages: '',
                  isPaid: true,
                  price: 9
                });
                setEditType('resource');
                setIsFormOpen(true);
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>{t('addNewResource')}</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {resources.length === 0 ? (
              <div className="py-10 text-center space-y-1.5 text-slate-500">
                <FileText className="w-7 h-7 mx-auto text-slate-300" />
                <p className="font-semibold text-slate-700 text-sm">No materials uploaded yet</p>
                <p className="text-xs">
                  Click <strong>{t('addNewResource')}</strong> to upload a PDF, custom thumbnail, and price.
                </p>
              </div>
            ) : resources.map((res) => (
              <div key={res.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  {/* Thumbnail Preview or Document Format Badge */}
                  {res.coverImageUrl ? (
                    <img
                      src={res.coverImageUrl}
                      alt={getLocalized(res.title)}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200 bg-slate-50"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 flex flex-col items-center justify-center shrink-0 border border-purple-200">
                      <FileText className="w-4 h-4" />
                      <span className="text-[8px] font-bold uppercase">
                        {res.fileSize?.includes('DOC') ? 'DOC' : 'PDF'}
                      </span>
                    </div>
                  )}

                  {/* Title & Metadata */}
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-800 text-[10px] font-semibold border border-purple-100">
                        {res.category}
                      </span>
                      <span className="text-[11px] text-slate-500 font-medium">
                        {res.examBoard} {res.year ? `(${res.year})` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const paid = res.isPaid !== false && Number(res.price ?? 9) > 0;
                          setDocumentModalItem(res);
                          setQuickDocUrl(res.downloadUrl || '');
                          setQuickDocSize(res.fileSize || '');
                          setQuickDocCoverUrl(res.coverImageUrl || '');
                          setQuickDocIsPaid(paid);
                          setQuickDocPrice(paid ? (Number(res.price) > 0 ? Math.round(Number(res.price)) : 9) : 0);
                        }}
                        title="Click to fix material cost"
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                          res.isPaid === false || Number(res.price) === 0
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-[#FFF4D6] text-[#8B5E00] border-[#F2BE4F] hover:bg-[#FEEAB8]'
                        }`}
                      >
                        {res.isPaid === false || Number(res.price) === 0
                          ? 'Free'
                          : `₹${Number(res.price) > 0 ? Math.round(Number(res.price)) : 9}`}
                      </button>
                      {res.downloadUrl && (
                        <span className="px-2 py-0.2 rounded bg-emerald-50 text-emerald-700 text-[9px] font-bold border border-emerald-200 flex items-center gap-1">
                          <span>✓ File Attached</span>
                          {res.fileSize && <span>• {res.fileSize}</span>}
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-[#182B45] text-sm leading-snug break-words">
                      {getLocalized(res.title)}
                    </h4>
                  </div>
                </div>

                {/* Actions: Quick Document Upload, Edit, Delete */}
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-0 border-slate-100 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const paid = res.isPaid !== false && Number(res.price ?? 9) > 0;
                      setDocumentModalItem(res);
                      setQuickDocUrl(res.downloadUrl || '');
                      setQuickDocSize(res.fileSize || '');
                      setQuickDocCoverUrl(res.coverImageUrl || '');
                      setQuickDocIsPaid(paid);
                      setQuickDocPrice(paid ? (Number(res.price) > 0 ? Math.round(Number(res.price)) : 9) : 0);
                    }}
                    className="px-3 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg bg-purple-50 border border-purple-200 text-purple-800 hover:bg-purple-100 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                    title="Upload or change document file"
                  >
                    <FileText className="w-3.5 h-3.5 text-purple-600" />
                    <span>Upload Doc</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(res);
                        setEditType('resource');
                        setIsFormOpen(true);
                      }}
                      className="p-2 sm:p-1.5 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg text-slate-600 hover:text-[#12345A] hover:bg-slate-100 border border-slate-200 sm:border-0"
                      title="Edit resource"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDeleteConfirm({
                          isOpen: true,
                          id: res.id,
                          type: 'resource',
                          title: getLocalized(res.title)
                        });
                      }}
                      className="p-2 sm:p-1.5 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200 sm:border-0"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Materials Orders Verification Panel */}
          <div className="pt-5 mt-2 border-t border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-heading font-bold text-sm sm:text-base text-[#182B45]">
                  Materials Orders & Verification
                </h3>
                <p className="text-[11px] text-slate-500">
                  Approve or reject pending ₹9 UPI/payment requests submitted from Materials.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F6F8FC] border border-[#E3EAF2] text-[11px] font-bold text-[#12345A]">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  {pdfPurchases.filter((p) => p.status === 'pending_verification').length} pending
                </span>
              </span>
            </div>

            {pdfPurchases.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] text-xs text-slate-500 text-center">
                No Materials orders yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-[#E3EAF2] overflow-hidden text-xs">
                {pdfPurchases.slice(0, 50).map((order) => {
                  const isBusy = purchaseBusyId === order.id;
                  const statusClass =
                    order.status === 'approved'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : order.status === 'rejected'
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200';
                  return (
                    <div key={order.id} className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusClass}`}>
                            {order.status === 'approved'
                              ? 'Approved'
                              : order.status === 'rejected'
                              ? 'Rejected'
                              : 'Pending'}
                          </span>
                          <span className="font-bold text-[#12345A]">₹{order.amount}</span>
                          <span className="text-[11px] text-slate-500">
                            {order.paymentMethod === 'razorpay' ? 'Razorpay' : 'Direct UPI'}
                          </span>
                          {order.utrRef && (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 bg-slate-100 rounded text-slate-700">
                              UTR: {order.utrRef}
                            </span>
                          )}
                          {order.razorpayPaymentId && (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 bg-slate-100 rounded text-slate-700">
                              PayID: {order.razorpayPaymentId}
                            </span>
                          )}
                        </div>
                        <div className="font-semibold text-[#182B45] truncate">{order.resourceTitle}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {order.userName || 'User'} {order.userEmail ? `(${order.userEmail})` : ''} • {order.createdAt ? new Date(order.createdAt).toLocaleString() : ''}
                        </div>
                      </div>

                      {order.status !== 'approved' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setPurchaseBusyId(order.id);
                              try {
                                await updatePdfPurchaseStatus(order.id, 'approved', 'Verified by admin', currentUser?.email || '');
                                setPdfPurchases((prev) =>
                                  prev.map((p) => (p.id === order.id ? { ...p, status: 'approved' } : p))
                                );
                                triggerToast('Purchase approved and PDF unlocked for user.');
                              } catch (err) {
                                triggerToast(`Could not approve order: ${err.message}`, 'error');
                              } finally {
                                setPurchaseBusyId('');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-50"
                          >
                            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                            <span>Approve & Unlock</span>
                          </button>
                          {order.status !== 'rejected' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setPurchaseBusyId(order.id);
                                try {
                                  await updatePdfPurchaseStatus(order.id, 'rejected', 'Payment reference could not be verified', currentUser?.email || '');
                                  setPdfPurchases((prev) =>
                                    prev.map((p) => (p.id === order.id ? { ...p, status: 'rejected' } : p))
                                  );
                                  triggerToast('Purchase marked as rejected.');
                                } catch (err) {
                                  triggerToast(`Could not reject order: ${err.message}`, 'error');
                                } finally {
                                  setPurchaseBusyId('');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold disabled:opacity-50"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------
          TAB 5B: EXAM SYLLABUS LIBRARY MANAGER (2026)
         ------------------------------------------------------------- */}
      {activeTab === 'syllabus' && (
        <AdminSyllabusTab
          onNotify={(message, type) => triggerToast(message, type)}
        />
      )}

      {/* -------------------------------------------------------------
          TAB 6: SYSTEM DIAGNOSTICS & TELEMETRY
         ------------------------------------------------------------- */}
      {activeTab === 'diagnostics' && (
        <AdminDiagnosticsTab
          currentUser={currentUser}
          lastSyncTime={syncState.lastSyncAt}
          onRefreshData={loadAllAdminData}
        />
      )}

      {/* -------------------------------------------------------------
          MODAL: EDIT / CREATE MODAL
         ------------------------------------------------------------- */}
      {isFormOpen && editingItem && (
        <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 max-w-2xl w-full p-4 pb-6 sm:p-7 shadow-2xl space-y-4 sm:space-y-5 animate-in fade-in duration-150 max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            
            <div className="sticky top-0 z-10 bg-white -mx-4 -mt-4 px-4 pt-4 pb-3 sm:static sm:m-0 sm:p-0 sm:pb-3 flex items-center justify-between gap-2 border-b border-slate-100">
              <h3 className="font-heading font-bold text-base sm:text-lg text-[#182B45] min-w-0 truncate">
                {editingItem.id ? 'Edit Entry' : 'Create New Entry'} ({editType.toUpperCase()})
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-2 sm:p-1 rounded-lg hover:bg-slate-100 shrink-0 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* FORM FOR NOTIFICATIONS / JOBS */}
            {editType === 'update' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setFormError('');
                  setIsSaving(true);
                  try {
                    if (!editingItem.title?.en?.trim()) {
                      throw new Error('Title (English) is required.');
                    }
                    if (!editingItem.organization?.en?.trim()) {
                      throw new Error('Organization (English) is required.');
                    }
                    const cleanOfficial = sanitizeExternalUrl(editingItem.officialUrl || '', '');
                    if (!cleanOfficial) {
                      throw new Error('A valid Official Portal URL (https://...) is required.');
                    }

                    const normStart = normalizeDateIST(editingItem.applicationStartDate || editingItem.openingDate);
                    const normLast = normalizeDateIST(editingItem.applicationLastDate || editingItem.deadline);

                    if (!normStart) {
                      throw new Error('Application Start Date is required (format: YYYY-MM-DD).');
                    }
                    if (!normLast) {
                      throw new Error('Application Last Date is required (format: YYYY-MM-DD).');
                    }
                    if (normStart > normLast) {
                      throw new Error('Application Start Date cannot be after Application Last Date.');
                    }

                    const payloadToSave = buildAdminUpdatePayload({
                      ...editingItem,
                      officialUrl: cleanOfficial
                    });

                    const isNewJob = !editingItem?.id;
                    let latestUpdates = updates;
                    try {
                      const fresh = await getUpdates(true);
                      if (Array.isArray(fresh) && fresh.length > 0) {
                        latestUpdates = fresh;
                      }
                    } catch {
                      // Use current state if refresh fails
                    }

                    const prospectiveSlug = String(payloadToSave.slug || payloadToSave.title?.en || '')
                      .toLowerCase()
                      .replace(/[^a-z0-9_-]/g, '-')
                      .replace(/-+/g, '-')
                      .replace(/(^-|-$)/g, '');

                    const duplicate = findDuplicateJob(
                      latestUpdates,
                      { ...payloadToSave, slug: prospectiveSlug || undefined },
                      { isNewUpload: isNewJob }
                    );
                    if (duplicate) {
                      const dupTitle = duplicate.title?.en || duplicate.title?.te || duplicate.title || duplicate.id;
                      throw new Error(
                        `Duplicate job prevented: matches existing "${dupTitle}" (same organization + notification number/year or title).`
                      );
                    }

                    const saved = await saveUpdate(payloadToSave, {
                      isNewUpload: isNewJob,
                      existingJobs: latestUpdates
                    });
                    await loadAllAdminData();
                    setIsFormOpen(false);
                    triggerToast(
                      saved._firestoreSynced === false
                        ? 'Notification saved locally (Firestore sync failed — check connection/permissions).'
                        : 'Notification saved and permanently synced to Firestore database.'
                    );
                  } catch (err) {
                    setFormError(err.message || 'Failed to save to Firestore.');
                  } finally {
                    setIsSaving(false);
                  }
                }}
                className="space-y-4 text-xs"
              >
                {formError && (
                  <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Title Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Job Title (English) *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. AP DSC Teacher Recruitment 2026"
                      value={editingItem.title?.en || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, title: { ...editingItem.title, en: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Job Title (Telugu)</label>
                    <input
                      type="text"
                      value={editingItem.title?.te || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, title: { ...editingItem.title, te: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                {/* Organization & Department */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Organization (English) *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. SSC / APPSC / ISRO"
                      value={editingItem.organization?.en || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, organization: { ...editingItem.organization, en: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Organization (Telugu)</label>
                    <input
                      type="text"
                      value={editingItem.organization?.te || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, organization: { ...editingItem.organization, te: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Department / Ministry</label>
                    <input
                      type="text"
                      placeholder="e.g. Ministry of Railways"
                      value={editingItem.department || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, department: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                {/* Job Type, Sector, Category & Exam Name */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Job Type *</label>
                    <select
                      value={editingItem.jobType || 'Government'}
                      onChange={(e) => setEditingItem({ ...editingItem, jobType: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    >
                      {JOB_TYPES.map((jt) => (
                        <option key={jt} value={jt}>{jt}</option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Sector *</label>
                    <select
                      value={editingItem.sector || 'Central Government'}
                      onChange={(e) => setEditingItem({ ...editingItem, sector: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    >
                      {JOB_SECTORS.map((sec) => (
                        <option key={sec} value={sec}>{sec}</option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Board Category *</label>
                    <select
                      value={editingItem.category || 'State PSC'}
                      onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    >
                      <option value="UPSC">UPSC</option>
                      <option value="SSC">SSC</option>
                      <option value="State PSC">State PSC</option>
                      <option value="Banking">Banking</option>
                      <option value="RRB and Railway">RRB &amp; Railway</option>
                      <option value="Defence">Defence</option>
                      <option value="Teaching">Teaching</option>
                      <option value="GATE, ISRO, and other technical examinations">Technical / ISRO / GATE</option>
                      <option value="Private Sector">Private Sector</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Exam Name</label>
                    <input
                      type="text"
                      placeholder="e.g. SSC CGL 2026"
                      value={editingItem.examName || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, examName: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                {/* Location: Region, State, City, Locations */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Coverage Region *</label>
                    <select
                      value={editingItem.region || 'All India'}
                      onChange={(e) => setEditingItem({ ...editingItem, region: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    >
                      <option value="All India">All India</option>
                      <option value="Andhra Pradesh">Andhra Pradesh</option>
                      <option value="Telangana">Telangana</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">State</label>
                    <select
                      value={editingItem.state || 'All India'}
                      onChange={(e) => setEditingItem({ ...editingItem, state: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">City</label>
                    <input
                      type="text"
                      placeholder="e.g. Hyderabad, Bengaluru"
                      value={editingItem.city || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, city: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Other Locations</label>
                    <input
                      type="text"
                      placeholder="Comma separated cities"
                      value={editingItem.locationsText || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, locationsText: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                {/* Qualification Classification Checkboxes + Eligibility Details */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#12345A] uppercase tracking-wider text-[11px]">
                      Official Qualifications &amp; Eligibility Criteria
                    </span>
                    <span className="text-[10px] text-slate-500">Select all eligible qualifications</span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {QUALIFICATION_CATEGORIES.map((qc) => {
                      const checked = (editingItem.qualifications || []).includes(qc.id);
                      return (
                        <label
                          key={qc.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[#12345A] text-white border-[#12345A]'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const prev = Array.isArray(editingItem.qualifications) ? editingItem.qualifications : [];
                              const next = e.target.checked
                                ? [...new Set([...prev, qc.id])]
                                : prev.filter((id) => id !== qc.id);
                              setEditingItem({ ...editingItem, qualifications: next });
                            }}
                            className="sr-only"
                          />
                          <span>{qc.shortLabel}</span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="min-w-0">
                      <label className="block font-semibold text-slate-700 mb-1">Minimum Qualification</label>
                      <select
                        value={editingItem.minimumQualification || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, minimumQualification: e.target.value })}
                        className="w-full min-w-0 p-2 bg-white border rounded-lg"
                      >
                        <option value="">Auto-detect from eligibility</option>
                        {QUALIFICATION_CATEGORIES.map((qc) => (
                          <option key={qc.id} value={qc.id}>{qc.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label className="block font-semibold text-slate-700 mb-1">Required Streams / Subjects</label>
                      <input
                        type="text"
                        placeholder="e.g. CS, ECE, Any Discipline"
                        value={editingItem.streamsText || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, streamsText: e.target.value })}
                        className="w-full min-w-0 p-2 bg-white border rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block font-semibold text-slate-700 mb-1">Specialization</label>
                      <input
                        type="text"
                        placeholder="e.g. Computer Science"
                        value={editingItem.specialization || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, specialization: e.target.value })}
                        className="w-full min-w-0 p-2 bg-white border rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <label className="block font-semibold text-slate-700 mb-1">Qualification Summary (English)</label>
                      <input
                        type="text"
                        placeholder="e.g. Bachelor's Degree from a recognized university"
                        value={editingItem.qualification?.en || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, qualification: { ...editingItem.qualification, en: e.target.value } })}
                        className="w-full min-w-0 p-2 bg-white border rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block font-semibold text-slate-700 mb-1">Experience &amp; Certifications</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={editingItem.experienceLevel || 'Freshers'}
                          onChange={(e) => setEditingItem({ ...editingItem, experienceLevel: e.target.value })}
                          className="w-full min-w-0 p-2 bg-white border rounded-lg"
                        >
                          <option value="Freshers">Freshers Eligible</option>
                          <option value="Experienced">Experienced</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Skills / Certs (comma separated)"
                          value={editingItem.skillsText || ''}
                          onChange={(e) => setEditingItem({ ...editingItem, skillsText: e.target.value })}
                          className="w-full min-w-0 p-2 bg-white border rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section: Required Job Application Dates with Proper Date Pickers */}
                <div className="p-3.5 rounded-2xl bg-blue-50/50 border border-blue-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#12345A] uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#2468B4]" />
                      <span>Application &amp; Notification Dates (IST)</span>
                    </span>
                    <span className="text-[10px] text-blue-700 font-medium">Auto-Status Driver</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">1. Published Date *</label>
                      <input
                        type="date"
                        required
                        value={normalizeDateIST(editingItem.publishedAt) || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, publishedAt: e.target.value })}
                        className="w-full p-2 bg-white border border-slate-300 rounded-lg focus:border-[#2468B4]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#12345A] mb-1">2. Application Start Date *</label>
                      <input
                        type="date"
                        required
                        value={normalizeDateIST(editingItem.applicationStartDate || editingItem.openingDate) || ''}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            applicationStartDate: e.target.value,
                            openingDate: e.target.value
                          })
                        }
                        className="w-full p-2 bg-white border-2 border-[#2468B4]/60 rounded-lg focus:border-[#12345A]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-amber-900 mb-1">3. Application Last Date *</label>
                      <input
                        type="date"
                        required
                        value={normalizeDateIST(editingItem.applicationLastDate || editingItem.deadline) || ''}
                        onChange={(e) =>
                          setEditingItem({
                            ...editingItem,
                            applicationLastDate: e.target.value,
                            deadline: e.target.value
                          })
                        }
                        className="w-full p-2 bg-white border-2 border-amber-300 rounded-lg focus:border-amber-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Examination & Lifecycle Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Examination Date</label>
                    <input
                      type="text"
                      placeholder="YYYY-MM-DD or Tentatively Sep 2026"
                      value={editingItem.examDate || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, examDate: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Admit Card Date</label>
                    <input
                      type="date"
                      value={normalizeDateIST(editingItem.admitCardDate) || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, admitCardDate: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Result Date</label>
                    <input
                      type="date"
                      value={normalizeDateIST(editingItem.resultDate) || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, resultDate: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                {/* Vacancies, Category-wise Breakdown, Notification No & Year */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Total Vacancies</label>
                    <input
                      type="text"
                      placeholder="e.g. 16,347"
                      value={editingItem.vacancies || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, vacancies: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Notification / Advt No.</label>
                    <input
                      type="text"
                      placeholder="e.g. CEN 06/2026"
                      value={editingItem.recruitmentNumber || editingItem.notificationNo || ''}
                      onChange={(e) =>
                        setEditingItem({
                          ...editingItem,
                          recruitmentNumber: e.target.value,
                          notificationNo: e.target.value
                        })
                      }
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Recruitment Year</label>
                    <input
                      type="text"
                      placeholder="2026"
                      value={editingItem.recruitmentYear || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, recruitmentYear: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Category Vacancies</label>
                    <input
                      type="text"
                      placeholder="UR:100, OBC:50, SC:25"
                      value={editingItem.categoryWiseVacanciesText || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, categoryWiseVacanciesText: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                {/* Salary & Age Limits */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Salary / Pay Scale (Display)</label>
                    <input
                      type="text"
                      placeholder="e.g. ₹35,400 – ₹1,12,400 (Level 6)"
                      value={editingItem.salary?.en || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, salary: { ...editingItem.salary, en: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Min Salary (₹/mo)</label>
                      <input
                        type="number"
                        placeholder="35400"
                        value={editingItem.salaryMin || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, salaryMin: e.target.value })}
                        className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Max Salary (₹/mo)</label>
                      <input
                        type="number"
                        placeholder="112400"
                        value={editingItem.salaryMax || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, salaryMax: e.target.value })}
                        className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Min Age</label>
                      <input
                        type="number"
                        placeholder="18"
                        value={editingItem.ageMin || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, ageMin: e.target.value })}
                        className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Max Age</label>
                      <input
                        type="number"
                        placeholder="30"
                        value={editingItem.ageMax || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, ageMax: e.target.value })}
                        className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Age Limit Details</label>
                    <input
                      type="text"
                      placeholder="e.g. 18 – 30 Years as on 01 Jan 2026"
                      value={editingItem.ageLimit?.en || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, ageLimit: { ...editingItem.ageLimit, en: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Age Relaxation</label>
                    <input
                      type="text"
                      placeholder="e.g. SC/ST +5 yrs, OBC +3 yrs"
                      value={editingItem.ageRelaxation || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, ageRelaxation: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Application Fee</label>
                    <input
                      type="text"
                      placeholder="e.g. General/OBC: ₹100; SC/ST/Women: Nil"
                      value={editingItem.applicationFee?.en || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, applicationFee: { ...editingItem.applicationFee, en: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                {/* Selection Process, Exam Pattern, Syllabus, Application Procedure */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Selection Process</label>
                    <input
                      type="text"
                      placeholder="e.g. CBT Tier-1, CBT Tier-2, Document Verification"
                      value={editingItem.selectionProcess?.en || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, selectionProcess: { ...editingItem.selectionProcess, en: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Linked Syllabus ID (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. ssc-cgl or rrb-ntpc"
                      value={editingItem.syllabusExamId || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, syllabusExamId: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Examination Pattern</label>
                    <textarea
                      rows={2}
                      placeholder="Stages, total marks, duration, negative marking..."
                      value={editingItem.examPattern || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, examPattern: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Syllabus Overview</label>
                    <textarea
                      rows={2}
                      placeholder="Key subjects & topics covered..."
                      value={editingItem.syllabus || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, syllabus: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Required Documents (one per line)</label>
                    <textarea
                      rows={2}
                      placeholder="10th / Degree Certificate&#10;Aadhaar Card&#10;Recent Photograph"
                      value={editingItem.requiredDocumentsText || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, requiredDocumentsText: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Application Procedure</label>
                    <textarea
                      rows={2}
                      placeholder="Step-by-step instructions to apply..."
                      value={editingItem.applicationProcedure || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, applicationProcedure: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                {/* Automatic Status Preview Card & Featured / Draft toggles */}
                {(() => {
                  const curStart = editingItem.applicationStartDate || editingItem.openingDate || '';
                  const curLast = editingItem.applicationLastDate || editingItem.deadline || '';
                  const previewStatus = calculateJobStatus(curStart, curLast);
                  return (
                    <div className="p-3.5 rounded-2xl bg-[#F6F8FC] border border-[#E3EAF2] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                          Automatic Status Preview (Derived from Dates in IST)
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Transitions UPCOMING &rarr; OPEN &rarr; CLOSED automatically without manual intervention.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <StatusBadge status={editingItem.isDraft ? 'Draft' : previewStatus} />
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!!editingItem.featured}
                            onChange={(e) => setEditingItem({ ...editingItem, featured: e.target.checked })}
                            className="rounded text-[#12345A]"
                          />
                          <span>Featured</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!!editingItem.isDraft}
                            onChange={(e) => setEditingItem({ ...editingItem, isDraft: e.target.checked })}
                            className="rounded text-[#12345A]"
                          />
                          <span>Save as Draft</span>
                        </label>
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Official Portal URL *</label>
                    <input
                      type="url"
                      required
                      placeholder="https://..."
                      value={editingItem.officialUrl || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, officialUrl: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Official Website</label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={editingItem.officialWebsite || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, officialWebsite: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Direct Apply URL</label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={editingItem.applyUrl || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, applyUrl: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Summary (English) *</label>
                    <textarea
                      rows={2}
                      required
                      value={editingItem.summary?.en || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, summary: { ...editingItem.summary, en: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Summary (Telugu)</label>
                    <textarea
                      rows={2}
                      value={editingItem.summary?.te || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, summary: { ...editingItem.summary, te: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Detailed Job Overview (Optional)</label>
                  <textarea
                    rows={2}
                    placeholder="Additional official details..."
                    value={editingItem.description?.en || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, description: { ...editingItem.description, en: e.target.value } })}
                    className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                  />
                </div>

                <DocumentFileUploader
                  value={editingItem.pdfUrl || ''}
                  onChange={(url) => setEditingItem({ ...editingItem, pdfUrl: url })}
                  currentFileSize={editingItem.pdfSize || ''}
                  onFileSizeChange={(size) => setEditingItem({ ...editingItem, pdfSize: size })}
                  label="Official Notification PDF (URL preferred)"
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t">
                  <button
                    type="button"
                    onClick={() => setPreviewJobModal(buildAdminUpdatePayload(editingItem))}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl border border-[#2468B4] text-[#12345A] hover:bg-[#EAF3FF] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview Before Publishing</span>
                  </button>

                  <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setIsFormOpen(false)}
                      className="px-4 py-2.5 sm:py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer text-center"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 sm:px-5 py-2.5 sm:py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white font-semibold shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                      <span className="truncate">{isSaving ? 'Saving to Firestore...' : editingItem.isDraft ? 'Save Draft' : 'Publish Notification'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* FORM FOR CURRENT AFFAIRS */}
            {editType === 'ca' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setFormError('');
                  setIsSaving(true);
                  try {
                    if (!editingItem.headline?.en?.trim()) {
                      throw new Error('Headline (English) is required.');
                    }
                    if (!editingItem.sourceUrl?.trim()) {
                      throw new Error('Source URL is required.');
                    }
                    if (!editingItem.summary?.en?.trim()) {
                      throw new Error('Summary (English) is required.');
                    }
                    const headlineKey = normalizeHeadlineKey(editingItem.headline.en);
                    const duplicateCa = currentAffairs.find(
                      (existing) =>
                        existing.id !== editingItem.id &&
                        normalizeHeadlineKey(existing.headline?.en) === headlineKey
                    );
                    if (duplicateCa) {
                      throw new Error(
                        `Duplicate blocked — "${duplicateCa.headline?.en}" is already published${
                          duplicateCa.eventDate ? ` (${duplicateCa.eventDate})` : ''
                        }. Edit that article instead of adding it again.`
                      );
                    }
                    await saveCurrentAffair(editingItem);
                    await refreshCurrentAffairsOnly();
                    setIsFormOpen(false);
                    triggerToast('Current affairs article saved and synced to News Reels.');
                  } catch (err) {
                    setFormError(err.message || 'Failed to save current affairs article.');
                  } finally {
                    setIsSaving(false);
                  }
                }}
                className="space-y-4 text-xs"
              >
                {formError && (
                  <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Headline (English) *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Union Cabinet Approves New Initiative"
                      value={editingItem.headline?.en || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, headline: { ...editingItem.headline, en: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Headline (Telugu)</label>
                    <input
                      type="text"
                      placeholder="తెలుగు శీర్షిక..."
                      value={editingItem.headline?.te || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, headline: { ...editingItem.headline, te: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Category / Topic *</label>
                    <select
                      value={editingItem.topic || 'National Affairs'}
                      onChange={(e) => setEditingItem({ ...editingItem, topic: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    >
                      {CURRENT_AFFAIR_TOPICS.map((topicName) => (
                        <option key={topicName} value={topicName}>{topicName}</option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Published Status *</label>
                    <select
                      value={editingItem.status || 'Published'}
                      onChange={(e) => setEditingItem({ ...editingItem, status: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    >
                      <option value="Published">Published (Live)</option>
                      <option value="Draft">Draft (Hidden)</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Important / Event Date *</label>
                    <input
                      type="date"
                      required
                      value={editingItem.eventDate || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, eventDate: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#F6F8FC] border border-[#E3EAF2] space-y-3">
                  <div className="font-bold text-[#12345A] text-[11px] uppercase tracking-wider">
                    Article Information &amp; Editorial Source (Separate from Image Rights)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Article Source Name *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Press Information Bureau / Ministry of Finance"
                        value={editingItem.sourceName || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, sourceName: e.target.value })}
                        className="w-full p-2 bg-white border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Article Source URL *</label>
                      <input
                        type="url"
                        required
                        placeholder="https://pib.gov.in/..."
                        value={editingItem.sourceUrl || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, sourceUrl: e.target.value })}
                        className="w-full p-2 bg-white border rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Description / Summary (English) *</label>
                    <textarea
                      rows={3}
                      required
                      placeholder="Concise exam-targeted summary..."
                      value={editingItem.summary?.en || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, summary: { ...editingItem.summary, en: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Description / Summary (Telugu)</label>
                    <textarea
                      rows={3}
                      placeholder="పరీక్షలకు ముఖ్యమైన సారాంశం..."
                      value={editingItem.summary?.te || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, summary: { ...editingItem.summary, te: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Detailed Explanation (English)</label>
                    <textarea
                      rows={3}
                      placeholder="In-depth factual points, key figures, and background context..."
                      value={editingItem.content?.en || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, content: { ...editingItem.content, en: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Detailed Explanation (Telugu)</label>
                    <textarea
                      rows={3}
                      placeholder="వివరణాత్మక పాయింట్లు మరియు విశ్లేషణ..."
                      value={editingItem.content?.te || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, content: { ...editingItem.content, te: e.target.value } })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                {/* IMAGE INFORMATION & COPYRIGHT ATTRIBUTION (SEPARATE FROM ARTICLE SOURCE) */}
                <div className="p-4 rounded-2xl border border-[#E3EAF2] bg-[#F8FAFC] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#12345A] text-[11px] uppercase tracking-wider">
                      Image Information &amp; Copyright Attribution
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Never copy article source into image source unless verified.
                    </span>
                  </div>

                  <ImagePasteUploader
                    value={editingItem.imageUrl || ''}
                    onChange={(url) =>
                      setEditingItem((prev) => ({
                        ...prev,
                        imageUrl: url,
                        imageType: !url ? 'No Image' : prev.imageType === 'No Image' ? 'Representational Image' : prev.imageType,
                        imageRightsVerified: isLocalFallbackIllustrationUrl(url) && prev.imageLicense === 'Original Content',
                        imageAuditStatus:
                          !url
                            ? 'No Image'
                            : isLocalFallbackIllustrationUrl(url) && prev.imageLicense === 'Original Content'
                              ? 'Verified'
                              : 'Unverified'
                      }))
                    }
                    onPresetSelect={(preset) =>
                      setEditingItem((prev) => ({
                        ...prev,
                        imageUrl: preset.url,
                        imageType: 'Original Graphic',
                        imageSourceName: 'ExamQuestHub Editorial',
                        imageSourceUrl: '',
                        imageAuthor: 'ExamQuestHub Design Team',
                        imageCopyrightOwner: 'ExamQuestHub',
                        imageLicense: 'Original Content',
                        imageLicenseUrl: '',
                        imageCredit: 'Graphic: ExamQuestHub',
                        imageRightsVerified: true,
                        imageAuditStatus: 'Verified'
                      }))
                    }
                    label="Article Media (Paste, URL, Upload, or ExamQuestHub Topic Graphic)"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <label className="block font-semibold text-slate-700 mb-1">Image Type</label>
                      <select
                        value={editingItem.imageType || 'No Image'}
                        onChange={(e) => setEditingItem({ ...editingItem, imageType: e.target.value })}
                        className="w-full min-w-0 p-2 bg-white border rounded-lg"
                      >
                        {IMAGE_TYPES.map((typeName) => (
                          <option key={typeName} value={typeName}>{typeName}</option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label className="block font-semibold text-slate-700 mb-1">Image Licence</label>
                      <select
                        value={editingItem.imageLicense || 'Unknown'}
                        onChange={(e) => {
                          const nextLic = e.target.value;
                          const defUrl = LICENCE_METADATA[nextLic]?.defaultUrl || '';
                          setEditingItem({
                            ...editingItem,
                            imageLicense: nextLic,
                            imageLicenseUrl: editingItem.imageLicenseUrl || defUrl
                          });
                        }}
                        className="w-full min-w-0 p-2 bg-white border rounded-lg"
                      >
                        {IMAGE_LICENSES.map((lic) => (
                          <option key={lic} value={lic}>{lic}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Image Source Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Wikimedia Commons, Pexels, PIB Photo"
                        value={editingItem.imageSourceName || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, imageSourceName: e.target.value })}
                        className="w-full p-2 bg-white border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Original Image Webpage URL</label>
                      <input
                        type="url"
                        placeholder="https://commons.wikimedia.org/wiki/File:..."
                        value={editingItem.imageSourceUrl || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, imageSourceUrl: e.target.value })}
                        className="w-full p-2 bg-white border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Photographer / Creator</label>
                      <input
                        type="text"
                        placeholder="Photographer name"
                        value={editingItem.imageAuthor || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, imageAuthor: e.target.value })}
                        className="w-full p-2 bg-white border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Copyright Owner</label>
                      <input
                        type="text"
                        placeholder="Rights owner or agency"
                        value={editingItem.imageCopyrightOwner || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, imageCopyrightOwner: e.target.value })}
                        className="w-full p-2 bg-white border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Licence URL</label>
                      <input
                        type="url"
                        placeholder="https://creativecommons.org/licenses/by/4.0/"
                        value={editingItem.imageLicenseUrl || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, imageLicenseUrl: e.target.value })}
                        className="w-full p-2 bg-white border rounded-lg"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-700">Attribution Text</label>
                        <button
                          type="button"
                          onClick={() => {
                            const formatted = formatImageCreditLabel(editingItem);
                            if (formatted) setEditingItem({ ...editingItem, imageCredit: formatted });
                          }}
                          className="text-[11px] font-bold text-[#2468B4] hover:underline cursor-pointer"
                        >
                          Auto-format
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="e.g. Photo: Creator / Wikimedia Commons"
                        value={editingItem.imageCredit || ''}
                        onChange={(e) => setEditingItem({ ...editingItem, imageCredit: e.target.value })}
                        className="w-full p-2 bg-white border rounded-lg"
                      />
                    </div>
                  </div>

                  {Boolean(editingItem.imageUrl) && !isLocalFallbackIllustrationUrl(editingItem.imageUrl) && !editingItem.imageRightsVerified && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                      Unverified external images stay hidden in public News Reels (a safe ExamQuestHub topic illustration displays instead) until verified via the 7-point checklist inside <strong>Current Affairs → Image Copyright Audit</strong>.
                    </div>
                  )}
                </div>

                {/* EXAM RELEVANCE TAGS */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Exam Relevance Tags
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {['UPSC', 'APPSC', 'TGPSC', 'SSC', 'BANK', 'RAILWAYS', 'CDS', 'DEFENCE'].map((exam) => {
                      const currentTags = editingItem.examRelevance || [];
                      const isSelected = currentTags.includes(exam);
                      return (
                        <button
                          key={exam}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              setEditingItem({
                                ...editingItem,
                                examRelevance: currentTags.filter(t => t !== exam)
                              });
                            } else {
                              setEditingItem({
                                ...editingItem,
                                examRelevance: [...currentTags, exam]
                              });
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-[#12345A] text-white border-[#12345A] shadow-xs'
                              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {isSelected ? `✓ ${exam}` : `+ ${exam}`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-2 border-t">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-4 py-2.5 sm:py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer text-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2.5 sm:py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white font-semibold shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                    <span>{isSaving ? 'Saving to Firestore...' : 'Save Article'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* FORM FOR GK QUESTIONS */}
            {editType === 'gk' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setIsSaving(true);
                  try {
                    if (!editingItem.question?.en?.trim()) {
                      throw new Error('Question (English) is required.');
                    }
                    await saveQuestion(editingItem);
                    await loadAllAdminData();
                    setIsFormOpen(false);
                    triggerToast('GK Question saved and synced to Firestore.');
                  } catch (err) {
                    triggerToast(`Question not saved: ${err.message}`, 'error');
                  } finally {
                    setIsSaving(false);
                  }
                }}
                className="space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Topic *</label>
                    <input
                      type="text"
                      required
                      value={editingItem.topic || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, topic: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Exam Source / Attribution</label>
                    <input
                      type="text"
                      placeholder="e.g. UPSC CSE 2024 or Original Practice"
                      value={editingItem.examSource || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, examSource: e.target.value })}
                      className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Question (English) *</label>
                  <textarea
                    rows={2}
                    required
                    value={editingItem.question?.en || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, question: { ...editingItem.question, en: e.target.value } })}
                    className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Question (Telugu)</label>
                  <textarea
                    rows={2}
                    value={editingItem.question?.te || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, question: { ...editingItem.question, te: e.target.value } })}
                    className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">4 Options (English) *</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[0, 1, 2, 3].map((idx) => (
                      <input
                        key={idx}
                        type="text"
                        required
                        placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                        value={editingItem.options?.en?.[idx] || ''}
                        onChange={(e) => {
                          const newOpts = [...(editingItem.options?.en || ['', '', '', ''])];
                          newOpts[idx] = e.target.value;
                          setEditingItem({
                            ...editingItem,
                            options: { ...editingItem.options, en: newOpts }
                          });
                        }}
                        className="p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Correct Answer *</label>
                  <select
                    value={editingItem.correctAnswer || 0}
                    onChange={(e) => setEditingItem({ ...editingItem, correctAnswer: parseInt(e.target.value, 10) })}
                    className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                  >
                    <option value={0}>Option A</option>
                    <option value={1}>Option B</option>
                    <option value={2}>Option C</option>
                    <option value={3}>Option D</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Explanation (English) *</label>
                  <textarea
                    rows={2}
                    required
                    value={editingItem.explanation?.en || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, explanation: { ...editingItem.explanation, en: e.target.value } })}
                    className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-2 border-t">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-4 py-2.5 sm:py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold text-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2.5 sm:py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white font-semibold disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                    <span>{isSaving ? 'Saving to Firestore...' : 'Save Question'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* FORM FOR STUDY RESOURCES */}
            {editType === 'resource' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setIsSaving(true);
                  try {
                    if (!editingItem.title?.en?.trim()) {
                      throw new Error('Title (English) is required.');
                    }
                    await saveResource(editingItem);
                    await loadAllAdminData();
                    setIsFormOpen(false);
                    triggerToast('Study resource saved and synced to Firestore.');
                  } catch (err) {
                    triggerToast(`Resource not saved: ${err.message}`, 'error');
                  } finally {
                    setIsSaving(false);
                  }
                }}
                className="space-y-4 text-xs"
              >
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Title (English) *</label>
                  <input
                    type="text"
                    required
                    value={editingItem.title?.en || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, title: { ...editingItem.title, en: e.target.value } })}
                    className="w-full p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Category *</label>
                    <select
                      value={editingItem.category || 'Previous-Year Papers'}
                      onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    >
                      <option value="Previous-Year Papers">Previous-Year Papers</option>
                      <option value="Syllabus & Exam Pattern">Syllabus & Exam Pattern</option>
                      <option value="General Knowledge notes">GK Notes / Capsules</option>
                      <option value="One Liners Questions">One Liners Questions</option>
                      <option value="Model Question Papers">Model Question Papers</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Exam Board *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. UPSC, SSC, APPSC, TGPSC"
                      value={editingItem.examBoard || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, examBoard: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Year / Edition</label>
                    <input
                      type="text"
                      placeholder="e.g. 2025"
                      value={editingItem.year || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, year: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                {/* OPTIONAL SUBJECT & PAGE COUNT FOR MATERIALS UI */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Subject Cover Theme</label>
                    <select
                      value={editingItem.subject || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, subject: e.target.value })}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    >
                      <option value="">Auto-detect from title</option>
                      <option value="Polity">Polity</option>
                      <option value="History">History</option>
                      <option value="Geography">Geography</option>
                      <option value="Science">Science</option>
                      <option value="Current Affairs">Current Affairs</option>
                      <option value="Previous Papers">Previous Papers</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1">Total Pages (Optional)</label>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      placeholder="e.g. 120"
                      value={editingItem.pages || ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setEditingItem({
                          ...editingItem,
                          pages: raw === '' ? '' : Math.max(1, Math.min(5000, Math.round(Number(raw) || 1)))
                        });
                      }}
                      className="w-full min-w-0 p-2 bg-[#F6F8FC] border rounded-lg focus:bg-white"
                    />
                  </div>
                </div>

                {/* MATERIALS PRICING CONTROLS */}
                <div className="space-y-2.5 p-3 rounded-xl bg-[#F6F8FC] border border-[#E3EAF2]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <label className="flex items-center gap-2.5 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={editingItem.isPaid !== false && Number(editingItem.price ?? 9) > 0}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEditingItem({
                            ...editingItem,
                            isPaid: checked,
                            price: checked ? (Number(editingItem.price) > 0 ? Number(editingItem.price) : 9) : 0
                          });
                        }}
                        className="w-4 h-4 accent-[#12345A]"
                      />
                      <span>Paid PDF (require purchase in Materials)</span>
                    </label>
                    <div className="min-w-0">
                      <label className="block font-semibold text-slate-700 mb-1">Fixed Cost (₹ INR)</label>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        disabled={editingItem.isPaid === false}
                        value={editingItem.isPaid === false ? 0 : (editingItem.price ?? 9)}
                        onChange={(e) => {
                          const val = e.target.value === '' ? '' : Math.max(0, Math.min(5000, Math.round(Number(e.target.value) || 0)));
                          setEditingItem({
                            ...editingItem,
                            price: val,
                            isPaid: Number(val) > 0
                          });
                        }}
                        className="w-full min-w-0 p-2 bg-white border rounded-lg disabled:opacity-50"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] text-slate-500 font-medium mr-1">Quick set:</span>
                    {[0, 9, 19, 29, 49, 99].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() =>
                          setEditingItem({
                            ...editingItem,
                            isPaid: amt > 0,
                            price: amt
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                          (amt === 0 && (editingItem.isPaid === false || Number(editingItem.price) === 0)) ||
                          (amt > 0 && editingItem.isPaid !== false && Number(editingItem.price ?? 9) === amt)
                            ? 'bg-[#0B4EDB] text-white border-[#0B4EDB]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {amt === 0 ? 'Free' : `₹${amt}`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* DOCUMENT UPLOADER COMPONENT */}
                <DocumentFileUploader
                  value={editingItem.downloadUrl || ''}
                  onChange={(url) => setEditingItem({ ...editingItem, downloadUrl: url })}
                  currentFileSize={editingItem.fileSize || ''}
                  onFileSizeChange={(size) => setEditingItem(prev => ({ ...prev, fileSize: size }))}
                  label="Document File (Upload PDF, DOC, or Select Official Compendium)"
                />

                {/* MATERIAL THUMBNAIL UPLOADER */}
                <ImagePasteUploader
                  value={editingItem.coverImageUrl || ''}
                  onChange={(url) => setEditingItem((prev) => ({ ...prev, coverImageUrl: url }))}
                  label="Material Thumbnail Image (Shown on Materials Card)"
                />
                <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-2 border-t">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-4 py-2.5 sm:py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold text-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2.5 sm:py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white font-semibold disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                    <span>{isSaving ? 'Saving to Firestore...' : 'Save Resource'}</span>
                  </button>
                </div>
              </form>
            )}

          </div>
        </div>
      )}

      {/* Bulk Import Modal — Notifications */}
      {importOpen && (
        <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-2xl w-full p-4 pb-6 sm:p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="sticky top-0 z-10 bg-white -mx-4 -mt-4 px-4 pt-4 pb-3 sm:static sm:m-0 sm:p-0 sm:pb-3 flex items-start justify-between gap-2 border-b border-slate-100">
              <div className="min-w-0">
                <h3 className="font-heading font-extrabold text-base text-[#182B45] flex items-center gap-1.5">
                  <Clipboard className="w-5 h-5 text-[#2468B4] shrink-0" />
                  <span>Bulk Import Notifications</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Paste a JSON array, load sample templates, or upload a .json file. Application status is automatically computed based on start and closing dates in Asia/Kolkata (IST).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="p-2 sm:p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Actions Toolbar */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setImportJson(SAMPLE_NOTIFICATIONS_JSON);
                  setImportSummary(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF3FF] hover:bg-[#D5E7FF] text-[#12345A] text-xs font-bold transition-colors cursor-pointer border border-[#BDD8FF]"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#2468B4]" />
                <span>Load Sample Jobs (4 Records)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportJson(SAMPLE_MINIMAL_TEMPLATE_JSON);
                  setImportSummary(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer border border-slate-200"
              >
                <FileText className="w-3.5 h-3.5 text-slate-500" />
                <span>Minimal Template</span>
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer border border-slate-200">
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                <span>Upload .json File</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFileSelect}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium transition-colors cursor-pointer border border-slate-200 sm:ml-auto"
                title="Download sample template as JSON"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Download Sample</span>
              </button>
              {importJson.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setImportJson('');
                    setImportSummary(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-medium transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {/* Field Specification & Automatic Status Guidelines */}
            <div className="rounded-2xl bg-[#F6F8FC] border border-[#E3EAF2] p-3.5 text-[11px] text-slate-600 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <p className="font-bold text-slate-800 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Required Fields:
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    <code>title</code> (or <code>title.en</code>), <code>organization</code> (or <code>organization.en</code>), <code>officialUrl</code>.
                  </p>
                </div>
                <div>
                  <p className="font-bold text-slate-800 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#2468B4]" />
                    Automatic Status Dates (YYYY-MM-DD):
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    <code>applicationStartDate</code> & <code>applicationLastDate</code>.
                  </p>
                </div>
              </div>
              <div className="pt-1 border-t border-slate-200/80 text-[10.5px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                <span><strong>Optional:</strong> <code>publishedAt</code>, <code>examDate</code>, <code>admitCardDate</code>, <code>resultDate</code>, <code>vacancies</code>, <code>category</code>, <code>region</code>, <code>applyUrl</code>, <code>pdfUrl</code>, <code>summary</code></span>
                <span className="text-[#12345A] font-semibold">⚡ Status is dynamically computed: Today &lt; Start = Upcoming | Start &le; Today &le; Last = Open | Today &gt; Last = Closed (IST)</span>
              </div>
            </div>

            {/* JSON Code Input Area */}
            <div>
              <textarea
                rows={10}
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                spellCheck={false}
                placeholder='[
  {
    "title": "AP DSC Teacher Recruitment 2026",
    "organization": "Department of School Education, AP",
    "applicationStartDate": "2026-11-10",
    "applicationLastDate": "2026-11-30",
    "publishedAt": "2026-11-08",
    "examDate": "2026-12-28",
    "officialUrl": "https://apdsc.apcfss.in",
    "vacancies": "16,347"
  }
]'
                className="w-full p-3 bg-[#F8FAFC] border border-slate-200 rounded-xl focus:bg-white font-mono text-[11px] leading-relaxed resize-y focus:outline-hidden focus:border-[#2468B4]"
              />

              {/* Live JSON Validator Status Bar */}
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                {importParseStatus ? (
                  importParseStatus.valid ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Valid JSON: {importParseStatus.count} notification{importParseStatus.count === 1 ? '' : 's'}
                      </span>
                      {importParseStatus.duplicateCount > 0 && (
                        <span className="text-amber-700 font-semibold tabular-nums">
                          ({importParseStatus.duplicateCount} duplicate{importParseStatus.duplicateCount === 1 ? '' : 's'} will be skipped)
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-medium text-[11px] truncate max-w-full sm:max-w-md">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      JSON syntax: {importParseStatus.message}
                    </span>
                  )
                ) : (
                  <span className="text-slate-400 text-[11px]">Paste JSON above or click a sample button</span>
                )}
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {importJson.trim().length ? `${importJson.trim().length} chars` : ''}
                </span>
              </div>
            </div>

            {/* Import Results with Status Details */}
            {importSummary && (
              <div
                className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
                  importSummary.ok > 0
                    ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
                    : importSummary.duplicates?.length > 0 && importSummary.errors.length === 0
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <p className="flex items-center gap-1.5">
                    {importSummary.ok > 0 ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className={`w-4 h-4 ${importSummary.duplicates?.length > 0 && importSummary.errors.length === 0 ? 'text-amber-600' : 'text-red-600'}`} />
                    )}
                    <span className="tabular-nums">
                      {importSummary.ok} notification{importSummary.ok === 1 ? '' : 's'} imported
                      {importSummary.duplicates?.length > 0
                        ? `, ${importSummary.duplicates.length} duplicate${importSummary.duplicates.length === 1 ? '' : 's'} skipped`
                        : ''}
                      {importSummary.failed > 0 ? `, ${importSummary.failed} failed` : ''}
                    </span>
                  </p>
                </div>

                {/* Display imported jobs with their computed status */}
                {Array.isArray(importSummary.items) && importSummary.items.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="font-semibold text-emerald-950 text-[11px]">Imported Items & Calculated Status:</p>
                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1 font-mono text-[11px]">
                      {importSummary.items.map((entry, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-white/70 border border-emerald-100">
                          <span className="truncate font-sans font-medium text-slate-800" title={entry.title}>
                            {entry.title}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {entry.applicationStartDate && entry.applicationLastDate && (
                              <span className="text-[10px] text-slate-500 font-sans">
                                {entry.applicationStartDate} to {entry.applicationLastDate}
                              </span>
                            )}
                            <StatusBadge status={entry.status} size="xs" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Display skipped duplicates */}
                {Array.isArray(importSummary.duplicates) && importSummary.duplicates.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-amber-200">
                    <p className="font-bold text-amber-900 text-[11px]">
                      Duplicates Blocked ({importSummary.duplicates.length}):
                    </p>
                    <ul className="space-y-0.5 max-h-32 overflow-y-auto font-mono text-[11px] text-amber-800">
                      {importSummary.duplicates.map((msg, i) => (
                        <li key={i} className="break-words">
                          • {msg}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Display any validation or Firestore errors */}
                {importSummary.errors.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-red-200">
                    <p className="font-bold text-red-800 text-[11px]">Issues Encountered:</p>
                    <ul className="space-y-0.5 max-h-32 overflow-y-auto font-mono text-[11px] text-red-700">
                      {importSummary.errors.map((msg, i) => (
                        <li key={i} className="break-words">
                          • {msg}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Modal Action Buttons */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer text-xs text-center"
              >
                Close
              </button>
              <button
                type="button"
                disabled={importBusy || !importJson.trim() || importParseStatus?.valid === false}
                onClick={handleBulkImport}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 sm:py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white font-bold text-xs text-center disabled:opacity-50 cursor-pointer shadow-xs transition-colors"
              >
                {importBusy && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>
                  {importBusy
                    ? 'Importing...'
                    : importParseStatus?.valid
                      ? importParseStatus.duplicateCount > 0
                        ? `Import ${importParseStatus.newCount} New (${importParseStatus.duplicateCount} Duplicate${importParseStatus.duplicateCount === 1 ? '' : 's'} Skipped)`
                        : `Import ${importParseStatus.count} Notification${importParseStatus.count === 1 ? '' : 's'}`
                      : 'Import Notifications'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Import Modal — Current Affairs (supports per-article images) */}
      {caImportOpen && (
        <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-2xl w-full p-4 pb-6 sm:p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="sticky top-0 z-10 bg-white -mx-4 -mt-4 px-4 pt-4 pb-3 sm:static sm:m-0 sm:p-0 sm:pb-3 flex items-start justify-between gap-2 border-b border-slate-100">
              <div className="min-w-0">
                <h3 className="font-heading font-extrabold text-base text-[#182B45] flex items-center gap-1.5">
                  <Clipboard className="w-4 h-4 text-[#2468B4] shrink-0" />
                  <span>Bulk Import Current Affairs</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Paste a JSON array below. Each article is written to Firestore and is editable here afterwards.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCaImportOpen(false)}
                className="p-2 sm:p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] p-3 text-[11px] text-slate-600 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-700">Required per article</p>
                <button
                  type="button"
                  onClick={handleDownloadCaTemplate}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#2468B4] text-[#12345A] font-bold cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Download Sample JSON Template</span>
                </button>
              </div>
              <p>
                <code>headline.en</code>, <code>sourceUrl</code>, <code>summary.en</code>
              </p>
              <p className="font-semibold text-slate-700 pt-1">Optional Article &amp; Copyright Fields</p>
              <p>
                <code>id</code>, <code>headline.te</code>, <code>summary.te</code>, <code>content.en</code> /{' '}
                <code>content.te</code>, <code>topic</code>, <code>sourceName</code>, <code>status</code> (
                <code>Published</code> / <code>Draft</code>), <code>eventDate</code> (YYYY-MM-DD),{' '}
                <code>examRelevance</code>, <code>imageUrl</code>, <code>imageSourceName</code>, <code>imageSourceUrl</code>,{' '}
                <code>imageAuthor</code>, <code>imageCopyrightOwner</code>, <code>imageLicense</code>, <code>imageLicenseUrl</code>,{' '}
                <code>imageType</code>, <code>imageCredit</code>
              </p>
              <p className="text-amber-700 pt-1">
                Omitted <code>imageUrl</code> safely displays a locally owned topic illustration. External image URLs are automatically imported as <strong>Unverified</strong> until verified by an admin inside Image Copyright Audit.
              </p>
              <p className="pt-1 text-slate-500">
                Topics: {CURRENT_AFFAIR_TOPICS.join(', ')}
              </p>
            </div>

            <textarea
              rows={12}
              value={caImportJson}
              onChange={(e) => {
                setCaImportJson(e.target.value);
                if (caImportSummary && e.target.value.trim()) {
                  setCaImportSummary(null);
                }
              }}
              spellCheck={false}
              placeholder='[ { "headline": { "en": "...", "te": "..." }, "summary": { "en": "..." }, "sourceUrl": "https://...", "topic": "National Affairs", "imageUrl": "https://..." } ]'
              className="w-full p-3 bg-[#F6F8FC] border border-slate-200 rounded-xl focus:bg-white font-mono text-[11px] leading-relaxed"
            />

            {caImportSummary && (
              <div
                className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                  caImportSummary.ok > 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <p className="font-bold">
                  {caImportSummary.ok} imported
                  {caImportSummary.failed > 0 ? `, ${caImportSummary.failed} failed` : ''}
                  {caImportSummary.duplicates?.length > 0
                    ? `, ${caImportSummary.duplicates.length} duplicate skipped`
                    : ''}
                </p>
                {caImportSummary.errors.length > 0 && (
                  <ul className="space-y-0.5 max-h-40 overflow-y-auto font-mono text-[11px]">
                    {caImportSummary.errors.map((msg, i) => (
                      <li key={i} className="break-words">
                        • {msg}
                      </li>
                    ))}
                  </ul>
                )}
                {caImportSummary.duplicates?.length > 0 && (
                  <ul className="space-y-0.5 max-h-40 overflow-y-auto font-mono text-[11px] text-amber-800">
                    {caImportSummary.duplicates.map((msg, i) => (
                      <li key={i} className="break-words">
                        ⧉ {msg}
                      </li>
                    ))}
                  </ul>
                )}
                {caImportSummary.warnings?.length > 0 && (
                  <ul className="space-y-0.5 max-h-32 overflow-y-auto font-mono text-[11px] text-amber-700">
                    {caImportSummary.warnings.map((msg, i) => (
                      <li key={i} className="break-words">
                        ⚠ {msg}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCaImportOpen(false)}
                className="px-4 py-2.5 sm:py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer text-center"
              >
                Close
              </button>
              <button
                type="button"
                disabled={caImportBusy || !caImportJson.trim()}
                onClick={handleCaBulkImport}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white font-bold disabled:opacity-50 cursor-pointer"
              >
                {caImportBusy && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>{caImportBusy ? 'Importing...' : 'Import'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Import Modal — GK Practice Questions */}
      {gkImportOpen && (
        <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-2xl w-full p-4 pb-6 sm:p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="sticky top-0 z-10 bg-white -mx-4 -mt-4 px-4 pt-4 pb-3 sm:static sm:m-0 sm:p-0 sm:pb-3 flex items-start justify-between gap-2 border-b border-slate-100">
              <div className="min-w-0">
                <h3 className="font-heading font-extrabold text-base text-[#182B45] flex items-center gap-1.5">
                  <Clipboard className="w-4 h-4 text-[#2468B4] shrink-0" />
                  <span>Bulk Import GK Questions</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Paste a JSON array below. Each question is written to Firestore and is editable here afterwards.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGkImportOpen(false)}
                className="p-2 sm:p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] p-3 text-[11px] text-slate-600 space-y-1">
              <p className="font-semibold text-slate-700">Required per question</p>
              <p>
                <code>question.en</code>, <code>options.en</code> (exactly 4 strings), <code>explanation.en</code>,{' '}
                <code>correctAnswer</code> (0-3 or "A"-"D")
              </p>
              <p className="font-semibold text-slate-700 pt-1">Optional</p>
              <p>
                <code>id</code>, <code>topic</code>, <code>question.te</code>, <code>options.te</code> (4),{' '}
                <code>explanation.te</code>, <code>examSource</code>, <code>isPyq</code>
              </p>
              <p className="pt-1 text-slate-500">
                If Telugu text is omitted, the English version is shown automatically.
              </p>
              <p className="text-amber-700 pt-1">
                Questions whose English text already exists in the database, or repeats within this payload, are
                skipped and listed separately.
              </p>
            </div>

            <textarea
              rows={12}
              value={gkImportJson}
              onChange={(e) => setGkImportJson(e.target.value)}
              spellCheck={false}
              placeholder='[ { "topic": "Polity", "question": { "en": "..." }, "options": { "en": ["A", "B", "C", "D"] }, "correctAnswer": 2, "explanation": { "en": "..." } } ]'
              className="w-full p-3 bg-[#F6F8FC] border border-slate-200 rounded-xl focus:bg-white font-mono text-[11px] leading-relaxed"
            />

            {gkImportSummary && (
              <div
                className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                  gkImportSummary.ok > 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <p className="font-bold">
                  {gkImportSummary.ok} imported
                  {gkImportSummary.failed > 0 ? `, ${gkImportSummary.failed} failed` : ''}
                  {gkImportSummary.duplicates?.length > 0 ? `, ${gkImportSummary.duplicates.length} duplicate skipped` : ''}
                </p>
                {gkImportSummary.errors.length > 0 && (
                  <ul className="space-y-0.5 max-h-40 overflow-y-auto font-mono text-[11px]">
                    {gkImportSummary.errors.map((msg, i) => (
                      <li key={i} className="break-words">
                        • {msg}
                      </li>
                    ))}
                  </ul>
                )}
                {gkImportSummary.duplicates?.length > 0 && (
                  <ul className="space-y-0.5 max-h-32 overflow-y-auto font-mono text-[11px] text-amber-700">
                    {gkImportSummary.duplicates.map((msg, i) => (
                      <li key={i} className="break-words">
                        ⚠ {msg}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setGkImportOpen(false)}
                className="px-4 py-2.5 sm:py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer text-center"
              >
                Close
              </button>
              <button
                type="button"
                disabled={gkImportBusy || !gkImportJson.trim()}
                onClick={handleGkBulkImport}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white font-bold disabled:opacity-50 cursor-pointer"
              >
                {gkImportBusy && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>{gkImportBusy ? 'Importing...' : 'Import'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Image Paste & Copyright Metadata Modal for Current Affairs */}
      {imageModalItem && (
        <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-xl w-full p-4 pb-6 sm:p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[92dvh] overflow-y-auto overflow-x-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="sticky top-0 z-10 bg-white -mx-4 -mt-4 px-4 pt-4 pb-3 sm:static sm:m-0 sm:p-0 sm:pb-3 flex items-start justify-between gap-2 border-b border-slate-100">
              <div className="min-w-0">
                <h3 className="font-heading font-extrabold text-base text-[#182B45] flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-[#2468B4] shrink-0" />
                  <span className="truncate">Update Current Affair Image &amp; Rights</span>
                </h3>
                <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                  {getLocalized(imageModalItem.headline)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImageModalItem(null)}
                className="p-2 sm:p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors shrink-0 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ImagePasteUploader
              value={quickImageUrl}
              onChange={(url) => {
                setQuickImageUrl(url);
                if (!url) {
                  setQuickImageMeta((prev) => ({ ...prev, imageType: 'No Image' }));
                }
              }}
              onPresetSelect={(preset) => {
                setQuickImageUrl(preset.url);
                setQuickImageMeta({
                  imageSourceName: 'ExamQuestHub Editorial',
                  imageSourceUrl: '',
                  imageAuthor: 'ExamQuestHub Design Team',
                  imageCopyrightOwner: 'ExamQuestHub',
                  imageLicense: 'Original Content',
                  imageLicenseUrl: '',
                  imageType: 'Original Graphic',
                  imageCredit: 'Graphic: ExamQuestHub'
                });
              }}
              label="Article Image (Paste, Upload, URL, or ExamQuestHub Topic Graphic)"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="min-w-0">
                <label className="block font-semibold text-slate-700 mb-1">Image Type</label>
                <select
                  value={quickImageMeta.imageType || 'Representational Image'}
                  onChange={(e) => setQuickImageMeta((p) => ({ ...p, imageType: e.target.value }))}
                  className="w-full min-w-0 p-2 rounded-lg border bg-[#F6F8FC]"
                >
                  {IMAGE_TYPES.map((tName) => (
                    <option key={tName} value={tName}>{tName}</option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label className="block font-semibold text-slate-700 mb-1">Image Licence</label>
                <select
                  value={quickImageMeta.imageLicense || 'Unknown'}
                  onChange={(e) => setQuickImageMeta((p) => ({ ...p, imageLicense: e.target.value }))}
                  className="w-full min-w-0 p-2 rounded-lg border bg-[#F6F8FC]"
                >
                  {IMAGE_LICENSES.map((lic) => (
                    <option key={lic} value={lic}>{lic}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Image Source Name</label>
                <input
                  type="text"
                  value={quickImageMeta.imageSourceName || ''}
                  onChange={(e) => setQuickImageMeta((p) => ({ ...p, imageSourceName: e.target.value }))}
                  placeholder="e.g. Wikimedia Commons, Pexels"
                  className="w-full p-2 rounded-lg border bg-[#F6F8FC]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Original Image Webpage URL</label>
                <input
                  type="url"
                  value={quickImageMeta.imageSourceUrl || ''}
                  onChange={(e) => setQuickImageMeta((p) => ({ ...p, imageSourceUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full p-2 rounded-lg border bg-[#F6F8FC]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Photographer / Copyright Owner</label>
                <input
                  type="text"
                  value={quickImageMeta.imageCopyrightOwner || quickImageMeta.imageAuthor || ''}
                  onChange={(e) => setQuickImageMeta((p) => ({ ...p, imageAuthor: e.target.value, imageCopyrightOwner: e.target.value }))}
                  placeholder="Creator or owner name"
                  className="w-full p-2 rounded-lg border bg-[#F6F8FC]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Attribution Credit</label>
                <input
                  type="text"
                  value={quickImageMeta.imageCredit || ''}
                  onChange={(e) => setQuickImageMeta((p) => ({ ...p, imageCredit: e.target.value }))}
                  placeholder="Photo: Creator / Source"
                  className="w-full p-2 rounded-lg border bg-[#F6F8FC]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setImageModalItem(null)}
                className="px-4 py-2.5 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors text-center"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={imageSaving}
                onClick={async () => {
                  setImageSaving(true);
                  const isLocalVerified =
                    isLocalFallbackIllustrationUrl(quickImageUrl) &&
                    quickImageMeta.imageLicense === 'Original Content';
                  try {
                    await saveCurrentAffair({
                      ...imageModalItem,
                      imageUrl: quickImageUrl,
                      ...quickImageMeta,
                      imageRightsVerified: isLocalVerified,
                      imageAuditStatus: !quickImageUrl
                        ? 'No Image'
                        : isLocalVerified
                          ? 'Verified'
                          : 'Unverified'
                    });
                    await refreshCurrentAffairsOnly();
                    setImageModalItem(null);
                    triggerToast(
                      isLocalVerified
                        ? 'ExamQuestHub topic graphic saved & verified!'
                        : 'Image updated. Verify full rights in Image Copyright Audit before public display.'
                    );
                  } catch (err) {
                    triggerToast(`Image not saved: ${err.message}`, 'error');
                  } finally {
                    setImageSaving(false);
                  }
                }}
                className="px-5 py-2.5 sm:py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold transition-all shadow-xs text-center"
              >
                {imageSaving ? 'Saving...' : 'Save Image'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Document Upload Modal for Study Materials & Previous Papers */}
      {documentModalItem && (
        <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-4 pb-6 sm:p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[92dvh] overflow-y-auto overflow-x-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="sticky top-0 z-10 bg-white -mx-4 -mt-4 px-4 pt-4 pb-3 sm:static sm:m-0 sm:p-0 sm:pb-3 flex items-start justify-between gap-2 border-b border-slate-100">
              <div className="min-w-0">
                <h3 className="font-heading font-extrabold text-base text-[#182B45] flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-purple-600 shrink-0" />
                  <span className="truncate">Upload Document / Previous Paper</span>
                </h3>
                <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                  {getLocalized(documentModalItem.title)} ({documentModalItem.examBoard} {documentModalItem.year})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDocumentModalItem(null)}
                className="p-2 sm:p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors shrink-0 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <DocumentFileUploader
              value={quickDocUrl}
              onChange={setQuickDocUrl}
              currentFileSize={quickDocSize}
              onFileSizeChange={setQuickDocSize}
              label="Document File (PDF, DOC, or Select Official Compendium)"
            />

            {/* Quick Thumbnail Image Uploader */}
            <ImagePasteUploader
              value={quickDocCoverUrl}
              onChange={setQuickDocCoverUrl}
              label="Material Thumbnail Image (Optional)"
            />

            {/* Quick Material Cost Editor */}
            <div className="space-y-2.5 p-3 rounded-xl bg-[#F6F8FC] border border-[#E3EAF2] text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={quickDocIsPaid && Number(quickDocPrice) > 0}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setQuickDocIsPaid(checked);
                      setQuickDocPrice(checked ? (Number(quickDocPrice) > 0 ? Number(quickDocPrice) : 9) : 0);
                    }}
                    className="w-4 h-4 accent-[#0B4EDB]"
                  />
                  <span>Paid Material</span>
                </label>
                <div className="min-w-0">
                  <label className="block font-semibold text-slate-700 mb-1">Material Cost (₹ INR)</label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    disabled={!quickDocIsPaid}
                    value={quickDocIsPaid ? quickDocPrice : 0}
                    onChange={(e) => {
                      const val = e.target.value === '' ? '' : Math.max(0, Math.min(5000, Math.round(Number(e.target.value) || 0)));
                      setQuickDocPrice(val);
                      setQuickDocIsPaid(Number(val) > 0);
                    }}
                    className="w-full min-w-0 p-2 bg-white border rounded-lg disabled:opacity-50"
                  />
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-slate-500 font-medium mr-1">Quick set:</span>
                {[0, 9, 19, 29, 49, 99].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setQuickDocIsPaid(amt > 0);
                      setQuickDocPrice(amt);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                      (amt === 0 && (!quickDocIsPaid || Number(quickDocPrice) === 0)) ||
                      (amt > 0 && quickDocIsPaid && Number(quickDocPrice) === amt)
                        ? 'bg-[#0B4EDB] text-white border-[#0B4EDB]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {amt === 0 ? 'Free' : `₹${amt}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDocumentModalItem(null)}
                className="px-4 py-2.5 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors text-center"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={docSaving}
                onClick={async () => {
                  setDocSaving(true);
                  try {
                    const finalPrice = quickDocIsPaid ? Math.max(0, Math.min(5000, Math.round(Number(quickDocPrice) || 0))) : 0;
                    await saveResource({
                      ...documentModalItem,
                      downloadUrl: quickDocUrl,
                      coverImageUrl: quickDocCoverUrl,
                      fileSize: quickDocSize || documentModalItem.fileSize || 'PDF Document',
                      isPaid: finalPrice > 0,
                      price: finalPrice
                    });
                    await loadAllAdminData();
                    setDocumentModalItem(null);
                    triggerToast(`Saved! Material cost set to ${finalPrice === 0 ? 'Free' : `₹${finalPrice}`}.`);
                  } catch (err) {
                    triggerToast(`Document not saved: ${err.message}`, 'error');
                  } finally {
                    setDocSaving(false);
                  }
                }}
                className="px-5 py-2.5 sm:py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold transition-all shadow-xs text-center"
              >
                {docSaving ? 'Saving...' : 'Save Document'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Job Preview Before Publishing Modal */}
      {previewJobModal && (
        <div className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-xl w-full p-4 pb-6 sm:p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="sticky top-0 z-10 bg-white -mx-4 -mt-4 px-4 pt-4 pb-3 sm:static sm:m-0 sm:p-0 sm:pb-3 flex items-center justify-between gap-2 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <Eye className="w-4 h-4 text-[#2468B4] shrink-0" />
                <h3 className="font-heading font-extrabold text-base text-[#182B45] truncate">
                  Portal Preview (Before Publishing)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewJobModal(null)}
                className="p-2 sm:p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <JobCard item={normalizeJobRecord(previewJobModal, 'en')} layout="card" />

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPreviewJobModal(null)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-[#12345A] text-white text-xs font-bold cursor-pointer text-center"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteConfirm.isOpen}
        title="Confirm Deletion"
        message={`Are you sure you want to delete "${deleteConfirm.title}"? This action will permanently remove the record from the database.`}
        confirmLabel="Delete Permanently"
        confirmVariant="danger"
        onConfirm={confirmDeleteAction}
        onCancel={() => setDeleteConfirm({ isOpen: false, id: null, type: null, title: '' })}
      />

    </div>
  );
}
