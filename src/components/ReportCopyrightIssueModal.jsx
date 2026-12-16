import React, { useState, useEffect } from 'react';
import { X, Flag, CheckCircle2, AlertCircle, Send, Mail } from 'lucide-react';
import { submitCopyrightComplaint } from '../services/imageCopyrightAuditService.js';
import { resolvePublicArticleImage } from '../constants/imageCopyright.js';
import { useLanguage } from '../context/LanguageContext.jsx';

const REPORT_REASONS = [
  'Copyright Infringement / Takedown Request',
  'Missing or Incorrect Attribution',
  'Unclear or Incompatible Licence',
  'Misleading Representational / Event Label',
  'Broken or Wrong Image'
];

const CLAIMANT_ROLES = [
  'Copyright Owner / Photographer',
  'Authorized Representative / Agency',
  'Reader / Aspirant'
];

export default function ReportCopyrightIssueModal({ article, isOpen, onClose }) {
  const { getLocalized } = useLanguage();
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [claimantRole, setClaimantRole] = useState(CLAIMANT_ROLES[0]);
  const [reporterName, setReporterName] = useState('');
  const [reporterEmail, setReporterEmail] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [details, setDetails] = useState('');
  const [websiteTrap, setWebsiteTrap] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setSubmittedRecord(null);
    setReason(REPORT_REASONS[0]);
    setClaimantRole(CLAIMANT_ROLES[0]);
    setDetails('');
    setProofUrl('');
  }, [isOpen, article?.id]);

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
  const publicMedia = resolvePublicArticleImage(article);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const saved = await submitCopyrightComplaint({
        articleId: article.id,
        articleHeadline: headline,
        reportedImageUrl: publicMedia.displayUrl,
        reporterName,
        reporterEmail,
        claimantRole,
        reason,
        details,
        proofUrl,
        websiteTrap
      });
      setSubmittedRecord(saved);
    } catch (err) {
      setError(err?.message || 'Unable to submit notice right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-[#0B1F3A]/65 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-copyright-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E3EAF2] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0B1F3A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-[#F2BE4F] flex items-center justify-center shrink-0">
              <Flag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="report-copyright-title" className="font-heading font-extrabold text-sm">
                Report Image Copyright Issue
              </h3>
              <p className="text-[11px] text-slate-300 truncate">{headline}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {submittedRecord ? (
            <div className="py-4 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="font-heading font-extrabold text-base text-[#182B45]">
                Copyright Notice Received
              </h4>
              <p className="text-slate-600 leading-relaxed max-w-sm mx-auto">
                Thank you. Our editorial compliance team has logged reference{' '}
                <strong className="text-slate-900">{submittedRecord.id}</strong> and will review, update attribution, or remove the image promptly.
              </p>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                Urgent takedown inquiries can also be sent to{' '}
                <a href="mailto:contact@examquesthub.com" className="font-bold text-[#2468B4] hover:underline">
                  contact@examquesthub.com
                </a>
                .
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Honeypot field hidden from human users */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="eqh-trap-website">Website</label>
                <input
                  id="eqh-trap-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={websiteTrap}
                  onChange={(e) => setWebsiteTrap(e.target.value)}
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Issue Category *</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-hidden focus:border-[#2468B4]"
                >
                  {REPORT_REASONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Your Role</label>
                  <select
                    value={claimantRole}
                    onChange={(e) => setClaimantRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-hidden focus:border-[#2468B4]"
                  >
                    {CLAIMANT_ROLES.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Your Name</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={reporterName}
                    onChange={(e) => setReporterName(e.target.value)}
                    placeholder="Optional name"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-hidden focus:border-[#2468B4]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Contact Email</label>
                  <input
                    type="email"
                    maxLength={150}
                    value={reporterEmail}
                    onChange={(e) => setReporterEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-hidden focus:border-[#2468B4]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Original Source / Proof URL</label>
                  <input
                    type="url"
                    maxLength={500}
                    value={proofUrl}
                    onChange={(e) => setProofUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-hidden focus:border-[#2468B4]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Details of Copyright or Attribution Issue *</label>
                <textarea
                  rows={4}
                  required
                  minLength={10}
                  maxLength={2000}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Describe the copyright ownership, required credit format, or takedown request..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-hidden focus:border-[#2468B4]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <a
                  href="mailto:contact@examquesthub.com?subject=Image%20Copyright%20Notice"
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-[#2468B4]"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Or email contact@examquesthub.com</span>
                </a>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] disabled:opacity-60 text-white font-bold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submitting ? 'Submitting…' : 'Submit Report'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
