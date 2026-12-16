import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  Camera,
  Scale,
  Image as ImageIcon,
  Flag,
  Newspaper,
  Info
} from 'lucide-react';
import {
  LICENCE_METADATA,
  formatImageCreditLabel,
  resolvePublicArticleImage
} from '../constants/imageCopyright.js';
import { sanitizeExternalUrl } from '../utils/security.js';
import { useLanguage } from '../context/LanguageContext.jsx';

/**
 * Responsive Image Credits & Licence Bottom Sheet (mobile) / Modal (desktop).
 * Clearly separates Editorial Article Source from Image Provenance & Licence.
 */
export default function ImageCreditsSheet({
  article,
  isOpen,
  onClose,
  onReportIssue
}) {
  const { getLocalized } = useLanguage();

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !article) return null;

  const headline = getLocalized(article.headline);
  const media = resolvePublicArticleImage(article);
  const licenceName = article.imageLicense || (media.isFallback ? 'Original Content' : 'Unknown');
  const licenceMeta = LICENCE_METADATA[licenceName] || null;
  const safeImagePageUrl = sanitizeExternalUrl(article.imageSourceUrl || '', '');
  const safeLicenceUrl = sanitizeExternalUrl(
    article.imageLicenseUrl || licenceMeta?.defaultUrl || '',
    ''
  );
  const safeArticleSourceUrl = sanitizeExternalUrl(article.sourceUrl || '', '');
  const attributionText = media.isFallback && !media.hasVerifiedImage
    ? 'Topic Illustration: ExamQuestHub'
    : (formatImageCreditLabel(article) || 'Unattributed / Pending Review');

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-[#0B1F3A]/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-credits-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E3EAF2] shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-[#F6F8FC]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#12345A] text-[#F2BE4F] flex items-center justify-center shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="image-credits-title" className="font-heading font-extrabold text-sm text-[#182B45]">
                Image Credits &amp; Licence
              </h3>
              <p className="text-[11px] text-slate-500 truncate">{headline}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close image credits"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Displayed Visual Preview + Verification Pill */}
          <div className="flex items-start gap-3.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <img
              src={media.displayUrl}
              alt={headline}
              className="w-24 h-16 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
            />
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    media.hasVerifiedImage
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-sky-50 text-[#12345A] border-sky-200'
                  }`}
                >
                  {media.hasVerifiedImage ? (
                    <ShieldCheck className="w-3 h-3" />
                  ) : (
                    <Info className="w-3 h-3" />
                  )}
                  <span>
                    {media.hasVerifiedImage ? 'Verified Image Rights' : 'ExamQuestHub Topic Illustration'}
                  </span>
                </span>
                {media.badgeLabel && (
                  <span className="px-2 py-0.5 rounded-full bg-white text-slate-700 border border-slate-200 text-[10px] font-semibold">
                    {media.badgeLabel}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 leading-snug">
                {media.isFallback && !media.hasVerifiedImage
                  ? 'A locally created ExamQuestHub topic illustration is displayed safely while external photography rights are unverified or under editorial review.'
                  : attributionText}
              </p>
            </div>
          </div>

          {/* Image Information & Copyright Details */}
          <div className="rounded-xl border border-[#E3EAF2] bg-white divide-y divide-slate-100">
            <div className="px-3.5 py-2.5 bg-slate-50/70 flex items-center gap-1.5 font-bold text-[#12345A] text-[11px] uppercase tracking-wider">
              <Camera className="w-3.5 h-3.5 text-[#2468B4]" />
              <span>Image Copyright &amp; Provenance</span>
            </div>

            {media.isFallback && !media.hasVerifiedImage ? (
              <div className="p-3.5 space-y-2 text-slate-600">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Illustration Source</span>
                  <span className="font-semibold text-slate-900 text-right">ExamQuestHub Editorial</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Licence</span>
                  <span className="font-semibold text-slate-900 text-right">Original Content</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Copyright Owner</span>
                  <span className="font-semibold text-slate-900 text-right">ExamQuestHub</span>
                </div>
              </div>
            ) : (
              <div className="p-3.5 space-y-2.5 text-slate-600">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 shrink-0">Image Source</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {article.imageSourceName || 'Not Specified'}
                  </span>
                </div>
                {safeImagePageUrl && (
                  <div className="flex justify-between items-center gap-3">
                    <span className="text-slate-500 shrink-0">Original Image Page</span>
                    <a
                      href={safeImagePageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#2468B4] hover:underline truncate max-w-[230px]"
                    >
                      <span className="truncate">{safeImagePageUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 shrink-0">Photographer / Creator</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {article.imageAuthor || 'Not Listed'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 shrink-0">Copyright Owner</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {article.imageCopyrightOwner || article.imageAuthor || 'Not Listed'}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-3">
                  <span className="text-slate-500 shrink-0">Licence</span>
                  <div className="text-right">
                    {safeLicenceUrl ? (
                      <a
                        href={safeLicenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#2468B4] hover:underline"
                      >
                        <Scale className="w-3 h-3" />
                        <span>{licenceName}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="font-semibold text-slate-900">{licenceName}</span>
                    )}
                  </div>
                </div>
                {licenceMeta?.summary && (
                  <p className="text-[11px] text-slate-500 bg-slate-50 rounded-lg px-2.5 py-2 border border-slate-100">
                    {licenceMeta.summary}
                  </p>
                )}
                {article.imageModificationDetails && (
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500 shrink-0">Modifications</span>
                    <span className="font-medium text-slate-800 text-right">
                      {article.imageModificationDetails}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 shrink-0">Attribution</span>
                  <span className="font-semibold text-slate-900 text-right">{attributionText}</span>
                </div>
              </div>
            )}
          </div>

          {/* Separate Article Reference Block */}
          <div className="rounded-xl border border-[#E3EAF2] bg-[#F6F8FC] p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-[#12345A] text-[11px] uppercase tracking-wider">
              <Newspaper className="w-3.5 h-3.5 text-[#2468B4]" />
              <span>Article Editorial Source (Separate from Image)</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-600">
              <span>{article.sourceName || 'Official Press Release'}</span>
              {safeArticleSourceUrl && (
                <a
                  href={safeArticleSourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#2468B4] hover:underline shrink-0"
                >
                  <span>Article Source</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <Link
            to="/copyright-policy"
            onClick={onClose}
            className="text-slate-600 hover:text-[#12345A] font-semibold hover:underline"
          >
            Copyright &amp; Attribution Policy
          </Link>

          <button
            type="button"
            onClick={() => {
              onClose?.();
              onReportIssue?.(article);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold transition-colors cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Report Image Copyright Issue</span>
          </button>
        </div>
      </div>
    </div>
  );
}
