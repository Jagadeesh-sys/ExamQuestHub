import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Search,
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  History,
  Eye,
  Sparkles,
  Scale,
  Camera,
  FileCheck2,
  Loader2,
  Globe2
} from 'lucide-react';
import ImagePasteUploader from '../ImagePasteUploader.jsx';
import {
  IMAGE_TYPES,
  IMAGE_LICENSES,
  LICENCE_METADATA,
  COPYRIGHT_FRIENDLY_SOURCES,
  REVERSE_IMAGE_SEARCH_ENGINES,
  VERIFICATION_CHECKLIST_ITEMS,
  EMPTY_VERIFICATION_CHECKS,
  getVerificationBlockers,
  formatImageCreditLabel,
  generateImageSearchKeywords,
  resolvePublicArticleImage,
  getFallbackTopicIllustration
} from '../../constants/imageCopyright.js';
import {
  saveReplacedImageMetadata,
  fetchAuditHistoryForArticle
} from '../../services/imageCopyrightAuditService.js';
import { sanitizeExternalUrl, sanitizeMediaUrl } from '../../utils/security.js';
import { useLanguage } from '../../context/LanguageContext.jsx';

export default function ImageReplaceVerifyModal({
  article,
  auditRecord = {},
  initialTab = 'editor', // 'editor' | 'source' | 'verify' | 'history' | 'preview'
  isOpen,
  onClose,
  onSaved
}) {
  const { getLocalized } = useLanguage();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [form, setForm] = useState({});
  const [privateNotes, setPrivateNotes] = useState('');
  const [permissionEvidence, setPermissionEvidence] = useState('');
  const [checks, setChecks] = useState({ ...EMPTY_VERIFICATION_CHECKS });
  const [searchTerm, setSearchTerm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const keywords = useMemo(() => generateImageSearchKeywords(article), [article]);

  useEffect(() => {
    if (!isOpen || !article) return;
    setActiveTab(initialTab || 'editor');
    setError('');
    setForm({
      imageUrl: article.imageUrl || '',
      imageSourceName: article.imageSourceName || '',
      imageSourceUrl: article.imageSourceUrl || '',
      imageAuthor: article.imageAuthor || '',
      imageCopyrightOwner: article.imageCopyrightOwner || '',
      imageLicense: article.imageLicense || 'Unknown',
      imageLicenseUrl: article.imageLicenseUrl || '',
      imageCredit: article.imageCredit || '',
      imageType: article.imageType || (article.imageUrl ? 'Representational Image' : 'No Image'),
      imageAuditStatus: article.imageAuditStatus || 'Unverified',
      imageModificationDetails: article.imageModificationDetails || ''
    });
    setPrivateNotes(auditRecord?.imageAuditNotes || '');
    setPermissionEvidence(auditRecord?.imagePermissionEvidence || '');
    setChecks(
      auditRecord?.verificationChecklist
        ? { ...EMPTY_VERIFICATION_CHECKS, ...auditRecord.verificationChecklist }
        : { ...EMPTY_VERIFICATION_CHECKS }
    );
    setSearchTerm(keywords[0] || '');
  }, [isOpen, article, auditRecord, initialTab, keywords]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'history' || !article?.id) return;
    let cancelled = false;
    setHistoryLoading(true);
    fetchAuditHistoryForArticle(article.id)
      .then((rows) => {
        if (!cancelled) setHistoryItems(rows);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, article?.id]);

  if (!isOpen || !article) return null;

  const headline = getLocalized(article.headline);
  const existingUrl = sanitizeMediaUrl(
    article.imageUrl || auditRecord?.legacyUnverifiedImageUrl || '',
    ''
  );
  const nextSafeUrl = sanitizeMediaUrl(form.imageUrl || '', '');
  const licenceMeta = LICENCE_METADATA[form.imageLicense || 'Unknown'] || LICENCE_METADATA.Unknown;
  const candidateArticle = { ...article, ...form };
  const candidateAudit = {
    ...auditRecord,
    imagePermissionEvidence: permissionEvidence,
    imageAuditNotes: privateNotes
  };
  const verificationBlockers = getVerificationBlockers(candidateArticle, candidateAudit, checks);
  const reverseTargetUrl = nextSafeUrl || existingUrl || '';
  const allChecksDone = VERIFICATION_CHECKLIST_ITEMS.every((item) => Boolean(checks[item.key]));

  const handleCopyTargetUrl = async (target) => {
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleAutoFormatCredit = () => {
    const formatted = formatImageCreditLabel(candidateArticle);
    if (formatted) {
      setForm((prev) => ({ ...prev, imageCredit: formatted }));
    }
  };

  const handleSave = async (markVerified) => {
    setError('');
    setSaving(true);
    try {
      const result = await saveReplacedImageMetadata({
        article,
        formFields: form,
        auditRecord: {
          ...auditRecord,
          legacyUnverifiedImageUrl: auditRecord?.legacyUnverifiedImageUrl || '',
          imagePermissionEvidence: permissionEvidence,
          imageAuditNotes: privateNotes
        },
        verificationChecks: checks,
        markVerified,
        actionType: markVerified ? 'VERIFY' : 'REPLACE'
      });
      onSaved?.(result);
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Unable to save image audit update.');
    } finally {
      setSaving(false);
    }
  };

  const previewMedia = resolvePublicArticleImage({
    ...candidateArticle,
    imageRightsVerified: allChecksDone && verificationBlockers.length === 0,
    imageAuditStatus: allChecksDone && verificationBlockers.length === 0 ? 'Verified' : form.imageAuditStatus
  });

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="replace-verify-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-4xl w-full shadow-2xl border border-[#E3EAF2] max-h-[94dvh] flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-[#0B1F3A] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 id="replace-verify-modal-title" className="font-heading font-extrabold text-sm sm:text-base flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#F2BE4F] shrink-0" />
              <span className="truncate">Image Copyright Editor &amp; Verification</span>
            </h3>
            <p className="text-[11px] text-slate-300 truncate mt-0.5">{headline}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-3 sm:px-5 py-2.5 bg-[#F6F8FC] border-b border-[#E3EAF2] flex flex-nowrap sm:flex-wrap items-center gap-1.5 text-xs shrink-0 overflow-x-auto no-scrollbar">
          {[
            { id: 'editor', label: 'Metadata & Replace', icon: Camera },
            { id: 'source', label: 'Find Source & Alternatives', icon: Search },
            { id: 'verify', label: `Verify Rights (${VERIFICATION_CHECKLIST_ITEMS.filter((i) => checks[i.key]).length}/${VERIFICATION_CHECKLIST_ITEMS.length})`, icon: FileCheck2 },
            { id: 'preview', label: 'Public Preview', icon: Eye },
            { id: 'history', label: 'Audit History', icon: History }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#12345A] text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-5 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Preserved Editorial Context Notice */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <div>
              <span className="font-bold text-[#12345A]">Article Reference (Preserved Unchanged): </span>
              <span>{article.sourceName || 'Not Set'}</span>
              {article.sourceUrl && (
                <a
                  href={sanitizeExternalUrl(article.sourceUrl, '#')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-2 text-[#2468B4] hover:underline inline-flex items-center gap-0.5"
                >
                  <span>Article Link</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <span className="text-slate-400">Topic: {article.topic} • Date: {article.eventDate}</span>
          </div>

          {/* TAB 1: METADATA & REPLACE */}
          {activeTab === 'editor' && (
            <div className="space-y-5">
              {/* Side-by-side Existing vs New Preview */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 text-[11px] uppercase tracking-wider">
                      Existing / Legacy Image
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-slate-600">
                      {article.imageAuditStatus || 'Unverified'}
                    </span>
                  </div>
                  <div className="aspect-[1.8/1] rounded-xl overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                    {existingUrl ? (
                      <img
                        src={existingUrl}
                        alt="Existing"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <span className="text-slate-400 text-[11px]">No prior image URL recorded</span>
                    )}
                  </div>
                  {auditRecord?.legacyUnverifiedImageUrl && !article.imageUrl && (
                    <p className="text-[10px] text-amber-700 break-all">
                      Quarantined legacy URL (admin-only): {auditRecord.legacyUnverifiedImageUrl}
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-[#2468B4]/30 bg-blue-50/30 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#12345A] text-[11px] uppercase tracking-wider">
                      New / Updated Preview
                    </span>
                    <span className="text-[10px] font-semibold text-[#2468B4]">
                      {form.imageType || 'Representational Image'}
                    </span>
                  </div>
                  <div className="aspect-[1.8/1] rounded-xl overflow-hidden bg-white border border-slate-200 flex items-center justify-center relative">
                    {nextSafeUrl ? (
                      <img
                        src={nextSafeUrl}
                        alt="Preview"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.src = getFallbackTopicIllustration(article.topic);
                        }}
                      />
                    ) : (
                      <span className="text-slate-400 text-[11px]">Topic SVG fallback will display publicly</span>
                    )}
                    {form.imageCredit && (
                      <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px]">
                        {form.imageCredit}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Paste / Upload / URL / Local Topic Graphic Presets */}
              <div className="rounded-2xl border border-[#E3EAF2] p-4 bg-white">
                <ImagePasteUploader
                  value={form.imageUrl || ''}
                  onChange={(url) =>
                    setForm((prev) => ({
                      ...prev,
                      imageUrl: url,
                      imageType: prev.imageType === 'No Image' && url ? 'Representational Image' : prev.imageType
                    }))
                  }
                  onPresetSelect={(preset) =>
                    setForm((prev) => ({
                      ...prev,
                      imageUrl: preset.url,
                      imageType: 'Original Graphic',
                      imageSourceName: 'ExamQuestHub Editorial',
                      imageSourceUrl: '',
                      imageAuthor: 'ExamQuestHub Design Team',
                      imageCopyrightOwner: 'ExamQuestHub',
                      imageLicense: 'Original Content',
                      imageLicenseUrl: '',
                      imageCredit: 'Graphic: ExamQuestHub'
                    }))
                  }
                  label="New Image URL, Upload, Paste, or ExamQuestHub Topic Graphic"
                />
              </div>

              {/* Copyright Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Image Type *</label>
                  <select
                    value={form.imageType || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, imageType: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                  >
                    <option value="">Select Image Type</option>
                    {IMAGE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Image Licence *</label>
                  <select
                    value={form.imageLicense || 'Unknown'}
                    onChange={(e) => {
                      const nextLic = e.target.value;
                      const defaultLicUrl = LICENCE_METADATA[nextLic]?.defaultUrl || '';
                      setForm((prev) => ({
                        ...prev,
                        imageLicense: nextLic,
                        imageLicenseUrl: prev.imageLicenseUrl || defaultLicUrl
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                  >
                    {IMAGE_LICENSES.map((lic) => (
                      <option key={lic} value={lic}>
                        {lic}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Image Source Website Name
                  </label>
                  <input
                    type="text"
                    value={form.imageSourceName || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, imageSourceName: e.target.value }))}
                    placeholder="e.g. Wikimedia Commons, Pexels, PIB Photo Archive"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Original Image Webpage URL
                  </label>
                  <input
                    type="url"
                    value={form.imageSourceUrl || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, imageSourceUrl: e.target.value }))}
                    placeholder="https://commons.wikimedia.org/wiki/File:..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Photographer / Creator</label>
                  <input
                    type="text"
                    value={form.imageAuthor || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, imageAuthor: e.target.value }))}
                    placeholder="Actual photographer or creator name"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Copyright Owner</label>
                  <input
                    type="text"
                    value={form.imageCopyrightOwner || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, imageCopyrightOwner: e.target.value }))}
                    placeholder="Creator, agency, or public-domain holder"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Licence URL</label>
                  <input
                    type="url"
                    value={form.imageLicenseUrl || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, imageLicenseUrl: e.target.value }))}
                    placeholder="https://creativecommons.org/licenses/by-sa/4.0/"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-700">Attribution Text (Public Caption)</label>
                    <button
                      type="button"
                      onClick={handleAutoFormatCredit}
                      className="text-[11px] font-bold text-[#2468B4] hover:underline cursor-pointer"
                    >
                      Auto-format from fields
                    </button>
                  </div>
                  <input
                    type="text"
                    value={form.imageCredit || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, imageCredit: e.target.value }))}
                    placeholder="e.g. Photo: Jane Doe / Wikimedia Commons (CC BY 4.0)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                  />
                </div>
              </div>

              {/* Licence Restrictions Advisory Banner */}
              {licenceMeta && (
                <div
                  className={`p-3 rounded-xl border text-[11px] flex items-start gap-2 ${
                    licenceMeta.requiresExtraReview
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-sky-50 border-sky-200 text-[#12345A]'
                  }`}
                >
                  <Scale className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block">{form.imageLicense || 'Unknown'} Restrictions</strong>
                    <span>{licenceMeta.summary}</span>
                  </div>
                </div>
              )}

              {/* Modification Details & Private Admin Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Modification Details</label>
                  <input
                    type="text"
                    value={form.imageModificationDetails || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, imageModificationDetails: e.target.value }))}
                    placeholder="e.g. None (Original unmodified) or Cropped 16:9"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Permission Evidence <span className="font-normal text-slate-400">(Admin-only private record)</span>
                  </label>
                  <input
                    type="text"
                    value={permissionEvidence}
                    onChange={(e) => setPermissionEvidence(e.target.value)}
                    placeholder="Licence page URL, invoice ref, or email confirmation ID"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Admin Audit Notes <span className="font-normal text-slate-400">(Admin-only private record)</span>
                </label>
                <textarea
                  rows={2}
                  value={privateNotes}
                  onChange={(e) => setPrivateNotes(e.target.value)}
                  placeholder="Verification observations or replacement notes..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                />
              </div>
            </div>
          )}

          {/* TAB 2: FIND ORIGINAL SOURCE & COPYRIGHT-FRIENDLY SEARCH */}
          {activeTab === 'source' && (
            <div className="space-y-5">
              {/* Reverse Image Search */}
              <div className="rounded-2xl border border-[#E3EAF2] bg-[#F6F8FC] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-heading font-extrabold text-sm text-[#182B45]">
                      Reverse Image Search (Find Original Source)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Open manual reverse-image tools to trace where an existing photo originated. Results do not automatically prove legal reuse permission—inspect the original webpage licence before approving.
                    </p>
                  </div>
                </div>

                {reverseTargetUrl ? (
                  <div className="flex flex-wrap items-center gap-2 bg-white p-2.5 rounded-xl border border-slate-200 min-w-0">
                    <span className="text-[11px] font-mono text-slate-600 truncate flex-1 min-w-0">
                      {reverseTargetUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyTargetUrl(reverseTargetUrl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] cursor-pointer"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedUrl ? 'Copied' : 'Copy Image URL'}</span>
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    No direct image URL attached yet. Paste or upload an image in Metadata &amp; Replace, or open Google Lens / TinEye to upload from disk.
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {REVERSE_IMAGE_SEARCH_ENGINES.map((engine) => (
                    <a
                      key={engine.id}
                      href={engine.buildUrl(reverseTargetUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-[#2468B4] text-[#12345A] font-bold shadow-2xs transition-colors"
                    >
                      <Globe2 className="w-3.5 h-3.5 text-[#2468B4]" />
                      <span>Search on {engine.name}</span>
                      <ExternalLink className="w-3 h-3 text-slate-400" />
                    </a>
                  ))}
                </div>
              </div>

              {/* Copyright-Friendly Image Search */}
              <div className="rounded-2xl border border-[#E3EAF2] bg-white p-4 space-y-3">
                <div>
                  <h4 className="font-heading font-extrabold text-sm text-[#182B45]">
                    Find Copyright-Friendly Replacement Image
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Click a suggested keyword from this article or type your own, then open licensed platforms below. Avoid scraping Google Images, news outlets, or third-party exam blogs.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mr-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#F2BE4F]" />
                    Suggested Keywords:
                  </span>
                  {keywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => setSearchTerm(kw)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                        searchTerm === kw
                          ? 'bg-[#12345A] text-white border-[#12345A]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {kw}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Enter search keywords..."
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {COPYRIGHT_FRIENDLY_SOURCES.map((src) => (
                    <a
                      key={src.id}
                      href={src.buildSearchUrl(searchTerm || article.topic || 'India')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-xl border border-slate-200 hover:border-[#2468B4] hover:bg-[#F6F8FC] transition-colors flex flex-col justify-between gap-1"
                    >
                      <div className="flex items-center justify-between gap-2 font-bold text-[#12345A]">
                        <span>{src.name}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#2468B4]" />
                      </div>
                      <span className="text-[10.5px] text-slate-500">{src.licenceNote}</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MANDATORY 7-POINT VERIFICATION CHECKLIST */}
          {activeTab === 'verify' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#E3EAF2] bg-[#F6F8FC] p-4 space-y-3">
                <h4 className="font-heading font-extrabold text-sm text-[#182B45]">
                  Mandatory Copyright Verification Checklist
                </h4>
                <p className="text-[11px] text-slate-600">
                  Every requirement below must be genuinely confirmed alongside supporting source, owner, and licence metadata before an image can be marked <strong>Verified</strong>.
                </p>

                <div className="space-y-2">
                  {VERIFICATION_CHECKLIST_ITEMS.map((item) => (
                    <label
                      key={item.key}
                      className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-slate-200 cursor-pointer hover:border-[#2468B4]/50"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(checks[item.key])}
                        onChange={(e) =>
                          setChecks((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                        className="mt-0.5 rounded border-slate-300 text-[#12345A]"
                      />
                      <span className="text-slate-700 font-medium leading-snug">{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {verificationBlockers.length > 0 ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-1.5 text-amber-900">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Verification Blockers ({verificationBlockers.length})</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-[11px]">
                    {verificationBlockers.map((msg, idx) => (
                      <li key={idx}>{msg}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800 flex items-center gap-2 font-bold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>All copyright metadata and verification checks pass. Ready to approve &amp; verify!</span>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: PUBLIC PREVIEW */}
          {activeTab === 'preview' && (
            <div className="space-y-3">
              <p className="text-[11px] text-slate-500">
                Preview of how public News Reels and Article Detail will display media &amp; attribution based on current verification state:
              </p>
              <div className="max-w-md mx-auto rounded-2xl border border-[#E3EAF2] bg-white p-4 space-y-3 shadow-xs">
                <h4 className="font-heading font-extrabold text-sm text-[#182B45]">{headline}</h4>
                <div className="relative aspect-[1.85/1] rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                  <img
                    src={previewMedia.displayUrl}
                    alt={headline}
                    className="w-full h-full object-cover"
                  />
                  {previewMedia.badgeLabel && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#0B1F3A]/85 text-white text-[10px] font-bold">
                      {previewMedia.badgeLabel}
                    </span>
                  )}
                  {previewMedia.creditLabel && (
                    <span className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/70 text-white text-[10px]">
                      {previewMedia.creditLabel}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>{previewMedia.hasVerifiedImage ? 'Verified Photo/Asset Displayed' : 'Safe Topic Illustration Displayed'}</span>
                  <span>Licence: {form.imageLicense || 'Unknown'}</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: AUDIT HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-3">
              {historyLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading audit history…</span>
                </div>
              ) : historyItems.length === 0 ? (
                <div className="py-10 text-center text-slate-400">
                  No prior image audit history logged for this article yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {historyItems.map((entry) => (
                    <div key={entry.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#12345A] text-white text-[10px] font-bold">
                          {entry.action}
                        </span>
                        <span className="text-[10.5px] text-slate-500">
                          {entry.actorEmail} • {entry.timestamp ? new Date(entry.timestamp).toLocaleString() : ''}
                        </span>
                      </div>
                      {entry.notes && <p className="text-slate-700 font-medium">{entry.notes}</p>}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10.5px] pt-1">
                        <div className="bg-white rounded-lg p-2 border border-slate-200">
                          <strong className="text-slate-500 block">Before</strong>
                          <div className="truncate">Status: {entry.previousImage?.imageAuditStatus || 'N/A'}</div>
                          <div className="truncate">Source: {entry.previousImage?.imageSourceName || 'N/A'}</div>
                          <div className="truncate">Licence: {entry.previousImage?.imageLicense || 'N/A'}</div>
                        </div>
                        <div className="bg-white rounded-lg p-2 border border-slate-200">
                          <strong className="text-slate-500 block">After</strong>
                          <div className="truncate">Status: {entry.nextImage?.imageAuditStatus || 'N/A'}</div>
                          <div className="truncate">Source: {entry.nextImage?.imageSourceName || 'N/A'}</div>
                          <div className="truncate">Licence: {entry.nextImage?.imageLicense || 'N/A'}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs shrink-0">
          <div className="text-[11px] text-slate-500">
            {verificationBlockers.length > 0
              ? `${verificationBlockers.length} verification item${verificationBlockers.length === 1 ? '' : 's'} incomplete`
              : 'Ready for verified status'}
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="px-3 sm:px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold disabled:opacity-50 cursor-pointer text-center truncate"
            >
              {saving ? 'Saving…' : 'Save Draft'}
            </button>
            <button
              type="button"
              disabled={saving || verificationBlockers.length > 0}
              onClick={() => handleSave(true)}
              title={verificationBlockers[0] || 'Confirm all metadata & verification checks to verify'}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>Save &amp; Verify Image</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
