/**
 * Image Copyright Audit, Verification, Migration, Duplicate Detection,
 * Bulk Operations, and Copyright Complaints Service for Current Affairs.
 *
 * Quota-conscious design:
 *  - Paginated queries (`limit(25)`) + cursor (`startAfter`)
 *  - LocalStorage cache for image probe results & dashboard scan summary
 *  - Admin-only private storage for permission evidence, internal notes,
 *    legacy unverified URLs, audit history, and copyright complaints.
 */

import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  serverTimestamp
} from 'firebase/firestore';
import { db, auth, isFirebaseConfigured } from '../firebase/config.js';
import { applyCurrentAffairUpdatesToCache, handleFirestoreError, OperationType } from '../firebase/firestoreService.js';
import {
  IMAGE_TYPES,
  IMAGE_LICENSES,
  COMPLAINT_STATUSES,
  evaluateImageAuditMetadata,
  getFallbackTopicIllustration,
  getVerificationBlockers,
  isLocalFallbackIllustrationUrl,
  normalizeCurrentAffairCopyrightFields,
  computeAuditStatistics,
  findDuplicateImages,
  inspectMigrationDryRun
} from '../constants/imageCopyright.js';
export { computeAuditStatistics, findDuplicateImages, inspectMigrationDryRun };
import { sanitizeExternalUrl, sanitizeMediaUrl, stripDangerousKeys } from '../utils/security.js';

const PROBE_CACHE_KEY = 'eqh_image_probe_cache_v1';
const AUDIT_META_CACHE_KEY = 'eqh_image_audit_summary_v1';
const MIGRATION_CHECKPOINT_KEY = 'eqh_image_migration_checkpoint_v1';
const COMPLAINT_RATE_LIMIT_KEY = 'eqh_copyright_complaint_last_ts';

const PROBE_TTL_MS = 24 * 60 * 60 * 1000;
const COMPLAINT_COOLDOWN_MS = 60 * 1000;

function readStorageJson(key, fallback) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorageJson(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota failure
  }
}

function safeDocId(raw, prefix = 'id') {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 110);
  return cleaned || `${prefix}-${Date.now()}`;
}

function getAdminActor() {
  return {
    uid: auth?.currentUser?.uid || 'admin',
    email: auth?.currentUser?.email || auth?.currentUser?.uid || 'admin'
  };
}

function compactPreviousSnapshot(article = {}, auditRecord = {}) {
  return {
    imageUrl: String(article.imageUrl || ''),
    imageSourceName: String(article.imageSourceName || ''),
    imageSourceUrl: String(article.imageSourceUrl || ''),
    imageAuthor: String(article.imageAuthor || ''),
    imageCopyrightOwner: String(article.imageCopyrightOwner || ''),
    imageLicense: String(article.imageLicense || ''),
    imageLicenseUrl: String(article.imageLicenseUrl || ''),
    imageCredit: String(article.imageCredit || ''),
    imageType: String(article.imageType || ''),
    imageRightsVerified: article.imageRightsVerified === true,
    imageAuditStatus: String(article.imageAuditStatus || ''),
    legacyUnverifiedImageUrl: String(auditRecord?.legacyUnverifiedImageUrl || '')
  };
}


/**
 * Lightweight browser-safe image load probe + optional perceptual pixel hash when CORS permits.
 * Caches outcomes for 24h to minimize repeated network traffic.
 */
export async function probeImageUrl(url, { force = false } = {}) {
  const cleaned = sanitizeMediaUrl(url, '');
  if (!cleaned) {
    return { ok: false, reason: 'Invalid URL', hash: '' };
  }
  if (isLocalFallbackIllustrationUrl(cleaned)) {
    return { ok: true, reason: 'Local Asset', hash: '' };
  }

  const cache = readStorageJson(PROBE_CACHE_KEY, {});
  const cached = cache[cleaned];
  if (!force && cached && Date.now() - cached.ts < PROBE_TTL_MS) {
    return { ok: cached.ok, reason: cached.reason || '', hash: cached.hash || '' };
  }

  if (typeof window === 'undefined' || typeof window.Image === 'undefined') {
    return { ok: true, reason: 'Non-browser skip', hash: '' };
  }

  const result = await new Promise((resolve) => {
    const img = new window.Image();
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, reason: 'Timed out loading image', hash: '' });
    }, 6000);

    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      let hash = '';
      try {
        // Optional tiny 8x8 luminance fingerprint when CORS allows pixel access
        if (cleaned.startsWith('data:image/')) {
          const canvas = document.createElement('canvas');
          canvas.width = 8;
          canvas.height = 8;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, 8, 8);
            const pixels = ctx.getImageData(0, 0, 8, 8).data;
            let acc = '';
            for (let i = 0; i < pixels.length; i += 16) {
              acc += ((pixels[i] + pixels[i + 1] + pixels[i + 2]) >> 4).toString(16);
            }
            hash = `px-${acc}`;
          }
        }
      } catch {
        hash = '';
      }
      resolve({ ok: true, reason: 'Loaded', hash });
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: false, reason: 'Image failed to load (404 or blocked)', hash: '' });
    };

    img.src = cleaned;
  });

  const nextCache = { ...cache, [cleaned]: { ...result, ts: Date.now() } };
  // Keep cache bounded at 400 URLs
  const keys = Object.keys(nextCache);
  if (keys.length > 400) {
    keys.slice(0, keys.length - 400).forEach((k) => delete nextCache[k]);
  }
  writeStorageJson(PROBE_CACHE_KEY, nextCache);
  return result;
}

/**
 * Fetches admin-only private audit records (permission evidence, notes, legacy URLs).
 */
export async function fetchAdminAuditRecords() {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return new Map();
  try {
    const snap = await getDocs(query(collection(db, 'currentAffairsAuditRecords'), limit(5000)));
    const map = new Map();
    snap.docs.forEach((d) => map.set(d.id, d.data()));
    return map;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'currentAffairsAuditRecords');
    return new Map();
  }
}

export async function fetchAuditHistoryForArticle(articleId) {
  if (!isFirebaseConfigured || !db || !auth?.currentUser || !articleId) return [];
  try {
    const q = query(
      collection(db, 'currentAffairsAuditHistory'),
      where('articleId', '==', articleId),
      orderBy('timestamp', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    // Fallback without orderBy index if composite index is still building
    try {
      const qFallback = query(
        collection(db, 'currentAffairsAuditHistory'),
        where('articleId', '==', articleId),
        limit(30)
      );
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
    } catch {
      handleFirestoreError(err, OperationType.LIST, 'currentAffairsAuditHistory');
      return [];
    }
  }
}

export async function loadCachedAuditSummary() {
  const local = readStorageJson(AUDIT_META_CACHE_KEY, null);
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return local;
  try {
    const snap = await getDoc(doc(db, 'currentAffairsAuditMeta', 'auditSummary'));
    if (snap.exists()) {
      const data = snap.data();
      writeStorageJson(AUDIT_META_CACHE_KEY, data);
      return data;
    }
  } catch {
    // non-fatal cache fallback
  }
  return local;
}

/**
 * Paginated batch audit scan with Pause, Resume, Cancel & Retry support.
 * Never auto-approves images by domain and never deletes any article.
 */
export async function runPaginatedImageAudit({
  articles = [],
  existingAuditMap = new Map(),
  startAfterIndex = 0,
  batchSize = 15,
  probeUrls = true,
  pauseRef = { current: false },
  cancelRef = { current: false },
  onProgress
} = {}) {
  const nowIso = new Date().toISOString();
  const urlCounts = new Map();
  for (const a of articles) {
    const u = String(a.imageUrl || '').trim();
    if (u && !isLocalFallbackIllustrationUrl(u)) {
      urlCounts.set(u, (urlCounts.get(u) || 0) + 1);
    }
  }
  const duplicateUrlSet = new Set(
    Array.from(urlCounts.entries())
      .filter(([, count]) => count > 1)
      .map(([u]) => u)
  );

  const updatedArticles = [...articles];
  const updatedAuditMap = new Map(existingAuditMap);
  let processed = Math.max(0, startAfterIndex);

  for (let i = startAfterIndex; i < articles.length; i += batchSize) {
    if (cancelRef.current) {
      return {
        status: 'cancelled',
        processed,
        total: articles.length,
        articles: updatedArticles,
        auditMap: updatedAuditMap
      };
    }

    while (pauseRef.current) {
      if (cancelRef.current) {
        return {
          status: 'cancelled',
          processed,
          total: articles.length,
          articles: updatedArticles,
          auditMap: updatedAuditMap
        };
      }
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 250));
    }

    const chunk = articles.slice(i, i + batchSize);
    const brokenUrlSet = new Set();
    const hashes = new Map();

    if (probeUrls) {
      for (const art of chunk) {
        const candidate = String(art.imageUrl || '').trim();
        if (candidate && art.imageType !== 'No Image') {
          // eslint-disable-next-line no-await-in-loop
          const res = await probeImageUrl(candidate);
          if (!res.ok) brokenUrlSet.add(candidate);
          if (res.hash) hashes.set(art.id, res.hash);
        }
      }
    }

    const batch = isFirebaseConfigured && db ? writeBatch(db) : null;
    const changedPublic = [];

    for (let j = 0; j < chunk.length; j += 1) {
      const art = chunk[j];
      const existingRec = updatedAuditMap.get(art.id) || {};
      const evaluation = evaluateImageAuditMetadata(art, { duplicateUrlSet, brokenUrlSet });

      const nextArticle = {
        ...art,
        imageAuditStatus: evaluation.status,
        imageRightsVerified: evaluation.status === 'Verified' && art.imageRightsVerified === true,
        imageLastReviewedAt: nowIso
      };
      updatedArticles[i + j] = nextArticle;
      changedPublic.push(nextArticle);

      const nextRecord = {
        ...existingRec,
        articleId: art.id,
        auditIssues: evaluation.issues,
        imageContentHash: hashes.get(art.id) || existingRec.imageContentHash || '',
        updatedAt: nowIso,
        updatedBy: getAdminActor().email
      };
      updatedAuditMap.set(art.id, nextRecord);

      if (batch) {
        batch.set(
          doc(db, 'currentAffairs', art.id),
          {
            imageAuditStatus: nextArticle.imageAuditStatus,
            imageRightsVerified: nextArticle.imageRightsVerified,
            imageLastReviewedAt: nowIso
          },
          { merge: true }
        );
        batch.set(doc(db, 'currentAffairsAuditRecords', art.id), nextRecord, { merge: true });
      }
    }

    if (batch) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'currentAffairsAuditScan');
        throw err;
      }
    }

    applyCurrentAffairUpdatesToCache(changedPublic);
    processed = Math.min(articles.length, i + chunk.length);

    if (onProgress) {
      onProgress({
        processed,
        total: articles.length,
        percent: articles.length ? Math.round((processed / articles.length) * 100) : 100,
        lastIndex: processed
      });
    }
  }

  const stats = computeAuditStatistics(updatedArticles, updatedAuditMap);
  const summaryDoc = {
    metaId: 'auditSummary',
    status: 'completed',
    processedCount: processed,
    totalCount: articles.length,
    stats,
    updatedAt: nowIso
  };
  writeStorageJson(AUDIT_META_CACHE_KEY, summaryDoc);
  if (isFirebaseConfigured && db && auth?.currentUser) {
    await setDoc(doc(db, 'currentAffairsAuditMeta', 'auditSummary'), summaryDoc, { merge: true }).catch(() => {});
  }

  return {
    status: 'completed',
    processed,
    total: articles.length,
    articles: updatedArticles,
    auditMap: updatedAuditMap,
    stats
  };
}

/**
 * Replaces and/or verifies an article's image metadata while preserving
 * headline, summary, content, topic, eventDate, article source, and examRelevance.
 * Records previous metadata into admin-only currentAffairsAuditHistory.
 */
export async function saveReplacedImageMetadata({
  article,
  formFields,
  auditRecord = {},
  verificationChecks = {},
  markVerified = false,
  actionType = 'REPLACE'
}) {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase Firestore is required to save image audit updates.');
  }
  if (!article?.id) {
    throw new Error('Article ID is missing.');
  }

  const actor = getAdminActor();
  const nowIso = new Date().toISOString();

  const mergedCandidate = {
    ...article,
    ...normalizeCurrentAffairCopyrightFields(formFields)
  };

  if (markVerified) {
    const blockers = getVerificationBlockers(mergedCandidate, auditRecord, verificationChecks);
    if (blockers.length > 0) {
      throw new Error(blockers[0]);
    }
    mergedCandidate.imageRightsVerified = true;
    mergedCandidate.imageAuditStatus = 'Verified';
    mergedCandidate.imageVerifiedAt = nowIso;
    mergedCandidate.imageVerifiedBy = actor.email;
  } else {
    mergedCandidate.imageRightsVerified = false;
    const evalRes = evaluateImageAuditMetadata(mergedCandidate);
    mergedCandidate.imageAuditStatus =
      formFields.imageAuditStatus && formFields.imageAuditStatus !== 'Verified'
        ? formFields.imageAuditStatus
        : evalRes.status === 'Verified'
          ? 'Unverified'
          : evalRes.status;
    mergedCandidate.imageVerifiedAt = null;
    mergedCandidate.imageVerifiedBy = '';
  }

  mergedCandidate.imageLastReviewedAt = nowIso;

  const publicUpdate = stripDangerousKeys({
    imageUrl: mergedCandidate.imageUrl,
    imageSourceName: mergedCandidate.imageSourceName,
    imageSourceUrl: mergedCandidate.imageSourceUrl,
    imageAuthor: mergedCandidate.imageAuthor,
    imageCopyrightOwner: mergedCandidate.imageCopyrightOwner,
    imageLicense: mergedCandidate.imageLicense,
    imageLicenseUrl: mergedCandidate.imageLicenseUrl,
    imageCredit: mergedCandidate.imageCredit,
    imageType: mergedCandidate.imageType,
    imageRightsVerified: mergedCandidate.imageRightsVerified,
    imageAuditStatus: mergedCandidate.imageAuditStatus,
    imageVerifiedAt: mergedCandidate.imageVerifiedAt,
    imageVerifiedBy: mergedCandidate.imageVerifiedBy,
    imageModificationDetails: mergedCandidate.imageModificationDetails,
    imageLastReviewedAt: nowIso,
    updatedAt: nowIso
  });

  const privateRecord = stripDangerousKeys({
    articleId: article.id,
    imagePermissionEvidence: String(auditRecord.imagePermissionEvidence || '').trim().slice(0, 2000),
    imageAuditNotes: String(auditRecord.imageAuditNotes || '').trim().slice(0, 2000),
    legacyUnverifiedImageUrl: String(auditRecord.legacyUnverifiedImageUrl || ''),
    verificationChecklist: verificationChecks,
    auditIssues: markVerified ? [] : evaluateImageAuditMetadata(mergedCandidate).issues,
    updatedAt: nowIso,
    updatedBy: actor.email
  });

  const historyId = safeDocId(`hist-${article.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const historyEntry = {
    id: historyId,
    articleId: article.id,
    action: markVerified ? 'VERIFY' : actionType,
    actorUid: actor.uid,
    actorEmail: actor.email,
    previousImage: compactPreviousSnapshot(article, auditRecord),
    nextImage: compactPreviousSnapshot(mergedCandidate, privateRecord),
    notes: privateRecord.imageAuditNotes || (markVerified ? 'Admin verified image copyright & attribution' : 'Updated image metadata'),
    timestamp: nowIso
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'currentAffairs', article.id), { ...publicUpdate, serverUpdatedAt: serverTimestamp() }, { merge: true });
    batch.set(doc(db, 'currentAffairsAuditRecords', article.id), privateRecord, { merge: true });
    batch.set(doc(db, 'currentAffairsAuditHistory', historyId), historyEntry);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `currentAffairs/${article.id}`);
    throw err;
  }

  const finalArticle = { ...article, ...publicUpdate };
  applyCurrentAffairUpdatesToCache([finalArticle]);
  return { article: finalArticle, auditRecord: privateRecord, historyEntry };
}

export async function removeArticleImageWithAudit(article, auditRecord = {}, notes = 'Removed public image') {
  return saveReplacedImageMetadata({
    article,
    formFields: {
      imageUrl: '',
      imageSourceName: '',
      imageSourceUrl: '',
      imageAuthor: '',
      imageCopyrightOwner: '',
      imageLicense: '',
      imageLicenseUrl: '',
      imageCredit: '',
      imageType: 'No Image',
      imageAuditStatus: 'No Image',
      imageModificationDetails: ''
    },
    auditRecord: {
      ...auditRecord,
      legacyUnverifiedImageUrl:
        auditRecord?.legacyUnverifiedImageUrl ||
        (!isLocalFallbackIllustrationUrl(article?.imageUrl) ? String(article?.imageUrl || '') : ''),
      imageAuditNotes: notes
    },
    markVerified: false,
    actionType: 'REMOVE'
  });
}

export async function markArticleImageStatus(article, status, auditRecord = {}, notes = '') {
  return saveReplacedImageMetadata({
    article,
    formFields: {
      ...article,
      imageAuditStatus: status
    },
    auditRecord: {
      ...auditRecord,
      imageAuditNotes: notes || auditRecord.imageAuditNotes || `Marked as ${status}`
    },
    markVerified: false,
    actionType: 'MARK_REVIEW'
  });
}

/**
 * Bulk image operations with mandatory dry-run & zero unrestricted bulk verification.
 */
export async function executeBulkImageAction({
  action,
  targetArticles = [],
  auditMap = new Map(),
  dryRun = true
}) {
  const allowedActions = new Set([
    'mark-needs-review',
    'mark-unverified',
    'apply-fallback',
    'remove-public-images',
    'recheck-broken-urls',
    'export-metadata'
  ]);
  if (!allowedActions.has(action)) {
    throw new Error(`Unsupported bulk action: ${action}`);
  }

  if (action === 'export-metadata') {
    const rows = targetArticles.map((a) => ({
      id: a.id,
      headline: typeof a.headline === 'object' ? a.headline?.en : a.headline,
      topic: a.topic,
      eventDate: a.eventDate,
      articleSourceName: a.sourceName || '',
      articleSourceUrl: a.sourceUrl || '',
      imageUrl: a.imageUrl || '',
      imageSourceName: a.imageSourceName || '',
      imageSourceUrl: a.imageSourceUrl || '',
      imageAuthor: a.imageAuthor || '',
      imageCopyrightOwner: a.imageCopyrightOwner || '',
      imageLicense: a.imageLicense || '',
      imageType: a.imageType || '',
      imageCredit: a.imageCredit || '',
      imageRightsVerified: Boolean(a.imageRightsVerified),
      imageAuditStatus: a.imageAuditStatus || 'Unverified'
    }));
    return {
      dryRun: true,
      count: rows.length,
      exportJson: JSON.stringify(rows, null, 2)
    };
  }

  if (dryRun) {
    return {
      dryRun: true,
      action,
      affectedCount: targetArticles.length,
      estimatedReads: 0,
      estimatedWrites: targetArticles.length * 3,
      sampleHeadlines: targetArticles.slice(0, 5).map((a) => a.headline?.en || a.id)
    };
  }

  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase Firestore is required for bulk updates.');
  }

  const actor = getAdminActor();
  const nowIso = new Date().toISOString();
  const updatedList = [];
  const nextAuditMap = new Map(auditMap);

  const CHUNK_SIZE = 20;
  for (let i = 0; i < targetArticles.length; i += CHUNK_SIZE) {
    const chunk = targetArticles.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const art of chunk) {
      const prevRec = nextAuditMap.get(art.id) || {};
      let publicPatch = {};
      let recordPatch = { ...prevRec, articleId: art.id, updatedAt: nowIso, updatedBy: actor.email };

      if (action === 'mark-needs-review') {
        publicPatch = {
          imageRightsVerified: false,
          imageAuditStatus: 'Needs Review',
          imageLastReviewedAt: nowIso
        };
      } else if (action === 'mark-unverified') {
        publicPatch = {
          imageRightsVerified: false,
          imageAuditStatus: 'Unverified',
          imageVerifiedAt: null,
          imageVerifiedBy: '',
          imageLastReviewedAt: nowIso
        };
      } else if (action === 'apply-fallback') {
        const fallbackUrl = getFallbackTopicIllustration(art.topic);
        if (art.imageUrl && !isLocalFallbackIllustrationUrl(art.imageUrl)) {
          recordPatch.legacyUnverifiedImageUrl = art.imageUrl;
        }
        publicPatch = {
          imageUrl: fallbackUrl,
          imageType: 'Original Graphic',
          imageSourceName: 'ExamQuestHub Editorial',
          imageSourceUrl: '',
          imageAuthor: 'ExamQuestHub Design Team',
          imageCopyrightOwner: 'ExamQuestHub',
          imageLicense: 'Original Content',
          imageLicenseUrl: '',
          imageCredit: 'Graphic: ExamQuestHub',
          imageRightsVerified: true,
          imageAuditStatus: 'Verified',
          imageVerifiedAt: nowIso,
          imageVerifiedBy: actor.email,
          imageLastReviewedAt: nowIso
        };
      } else if (action === 'remove-public-images') {
        if (art.imageUrl && !isLocalFallbackIllustrationUrl(art.imageUrl)) {
          recordPatch.legacyUnverifiedImageUrl = art.imageUrl;
        }
        publicPatch = {
          imageUrl: '',
          imageType: 'No Image',
          imageRightsVerified: false,
          imageAuditStatus: 'No Image',
          imageVerifiedAt: null,
          imageVerifiedBy: '',
          imageLastReviewedAt: nowIso
        };
      } else if (action === 'recheck-broken-urls') {
        // eslint-disable-next-line no-await-in-loop
        const probe = art.imageUrl ? await probeImageUrl(art.imageUrl, { force: true }) : { ok: false };
        publicPatch = {
          imageAuditStatus: !art.imageUrl ? 'No Image' : probe.ok ? (art.imageRightsVerified ? 'Verified' : 'Unverified') : 'Broken Image',
          imageRightsVerified: probe.ok && art.imageRightsVerified === true,
          imageLastReviewedAt: nowIso
        };
      }

      const historyId = safeDocId(`bulk-${art.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
      const nextArt = { ...art, ...publicPatch, updatedAt: nowIso };
      updatedList.push(nextArt);
      nextAuditMap.set(art.id, recordPatch);

      batch.set(doc(db, 'currentAffairs', art.id), { ...publicPatch, updatedAt: nowIso }, { merge: true });
      batch.set(doc(db, 'currentAffairsAuditRecords', art.id), recordPatch, { merge: true });
      batch.set(doc(db, 'currentAffairsAuditHistory', historyId), {
        id: historyId,
        articleId: art.id,
        action: 'BULK_ACTION',
        actorUid: actor.uid,
        actorEmail: actor.email,
        previousImage: compactPreviousSnapshot(art, prevRec),
        nextImage: compactPreviousSnapshot(nextArt, recordPatch),
        notes: `Bulk action: ${action}`,
        timestamp: nowIso
      });
    }

    // eslint-disable-next-line no-await-in-loop
    await batch.commit();
  }

  applyCurrentAffairUpdatesToCache(updatedList);
  return {
    dryRun: false,
    affectedCount: updatedList.length,
    updatedArticles: updatedList,
    auditMap: nextAuditMap
  };
}


/**
 * Resumable, idempotent batch migration:
 * - Preserves existing headlines, summaries, dates, article sources & examRelevance untouched.
 * - Moves legacy unverified external imageUrl values into admin-only currentAffairsAuditRecords.
 * - Sets public imageUrl='' so public views show safe local topic illustrations until verified.
 * - Supports checkpoint resume & cancel.
 */
export async function runResumableMigration({
  articles = [],
  existingAuditMap = new Map(),
  resumeFromIndex = 0,
  batchSize = 15,
  cancelRef = { current: false },
  onProgress
}) {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase Firestore is required to run migration.');
  }

  const actor = getAdminActor();
  const nowIso = new Date().toISOString();
  const updatedArticles = [...articles];
  const updatedAuditMap = new Map(existingAuditMap);
  let migratedCount = 0;
  let skippedCount = 0;

  for (let i = resumeFromIndex; i < articles.length; i += batchSize) {
    if (cancelRef.current) {
      writeStorageJson(MIGRATION_CHECKPOINT_KEY, { lastIndex: i, ts: nowIso });
      return {
        status: 'paused',
        resumeIndex: i,
        migratedCount,
        skippedCount,
        articles: updatedArticles,
        auditMap: updatedAuditMap
      };
    }

    const chunk = articles.slice(i, i + batchSize);
    const batch = writeBatch(db);
    const changed = [];

    for (let j = 0; j < chunk.length; j += 1) {
      const art = chunk[j];
      const rec = updatedAuditMap.get(art.id) || {};
      const img = String(art.imageUrl || '').trim();
      const isVerified = art.imageRightsVerified === true && art.imageAuditStatus === 'Verified';
      const hasSchemaFields =
        typeof art.imageAuditStatus === 'string' &&
        typeof art.imageRightsVerified === 'boolean' &&
        typeof art.imageLicense === 'string';
      const isLegacyUnverified = Boolean(img) && !isLocalFallbackIllustrationUrl(img) && !isVerified;

      if (!isLegacyUnverified && hasSchemaFields) {
        skippedCount += 1;
        continue;
      }

      const preservedLegacyUrl = isLegacyUnverified
        ? img
        : String(rec.legacyUnverifiedImageUrl || '');

      const publicPatch = {
        imageUrl: isVerified ? img : (isLocalFallbackIllustrationUrl(img) ? img : ''),
        imageSourceName: String(art.imageSourceName || ''),
        imageSourceUrl: sanitizeExternalUrl(art.imageSourceUrl || '', ''),
        imageAuthor: String(art.imageAuthor || ''),
        imageCopyrightOwner: String(art.imageCopyrightOwner || ''),
        imageLicense: IMAGE_LICENSES.includes(art.imageLicense) ? art.imageLicense : (isVerified ? 'Original Content' : 'Unknown'),
        imageLicenseUrl: sanitizeExternalUrl(art.imageLicenseUrl || '', ''),
        imageCredit: String(art.imageCredit || ''),
        imageType: IMAGE_TYPES.includes(art.imageType) ? art.imageType : (isLegacyUnverified ? 'Representational Image' : 'No Image'),
        imageRightsVerified: isVerified,
        imageAuditStatus: isVerified ? 'Verified' : (isLegacyUnverified ? 'Unverified' : 'No Image'),
        imageVerifiedAt: isVerified ? (art.imageVerifiedAt || nowIso) : null,
        imageVerifiedBy: isVerified ? (art.imageVerifiedBy || '') : '',
        imageModificationDetails: String(art.imageModificationDetails || ''),
        imageLastReviewedAt: nowIso
      };

      const recordPatch = {
        ...rec,
        articleId: art.id,
        legacyUnverifiedImageUrl: preservedLegacyUrl,
        imageAuditNotes:
          rec.imageAuditNotes ||
          (isLegacyUnverified
            ? 'Legacy unverified image quarantined during copyright migration pending admin review.'
            : ''),
        auditIssues: isLegacyUnverified
          ? ['Legacy unverified URL quarantined from public view pending source & licence verification']
          : [],
        updatedAt: nowIso,
        updatedBy: actor.email
      };

      const historyId = safeDocId(`mig-${art.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`);
      const nextArt = { ...art, ...publicPatch };
      updatedArticles[i + j] = nextArt;
      updatedAuditMap.set(art.id, recordPatch);
      changed.push(nextArt);
      migratedCount += 1;

      batch.set(doc(db, 'currentAffairs', art.id), publicPatch, { merge: true });
      batch.set(doc(db, 'currentAffairsAuditRecords', art.id), recordPatch, { merge: true });
      batch.set(doc(db, 'currentAffairsAuditHistory', historyId), {
        id: historyId,
        articleId: art.id,
        action: 'MIGRATE_LEGACY',
        actorUid: actor.uid,
        actorEmail: actor.email,
        previousImage: compactPreviousSnapshot(art, rec),
        nextImage: compactPreviousSnapshot(nextArt, recordPatch),
        notes: isLegacyUnverified ? 'Legacy unverified external image hidden publicly & quarantined in audit record' : 'Initialized missing copyright schema fields',
        timestamp: nowIso
      });
    }

    if (changed.length > 0) {
      // eslint-disable-next-line no-await-in-loop
      await batch.commit();
      applyCurrentAffairUpdatesToCache(changed);
    }

    const nextIdx = Math.min(articles.length, i + chunk.length);
    writeStorageJson(MIGRATION_CHECKPOINT_KEY, { lastIndex: nextIdx, ts: nowIso });
    if (onProgress) {
      onProgress({
        processed: nextIdx,
        total: articles.length,
        migratedCount,
        skippedCount,
        percent: articles.length ? Math.round((nextIdx / articles.length) * 100) : 100
      });
    }
  }

  writeStorageJson(MIGRATION_CHECKPOINT_KEY, null);
  return {
    status: 'completed',
    resumeIndex: articles.length,
    migratedCount,
    skippedCount,
    articles: updatedArticles,
    auditMap: updatedAuditMap
  };
}

export function getSavedMigrationCheckpoint() {
  return readStorageJson(MIGRATION_CHECKPOINT_KEY, null);
}

/**
 * Public "Report Image Copyright Issue" submission with validation & anti-spam cooldown.
 */
export async function submitCopyrightComplaint(input) {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Service is currently offline. Please email contact@examquesthub.com directly.');
  }

  // Honeypot trap
  if (input?.websiteTrap && String(input.websiteTrap).trim()) {
    throw new Error('Submission rejected.');
  }

  // Client rate-limit cooldown (1 submission per minute)
  const lastTs = Number(readStorageJson(COMPLAINT_RATE_LIMIT_KEY, 0) || 0);
  if (Date.now() - lastTs < COMPLAINT_COOLDOWN_MS) {
    const secs = Math.ceil((COMPLAINT_COOLDOWN_MS - (Date.now() - lastTs)) / 1000);
    throw new Error(`Please wait ${secs}s before submitting another copyright notice.`);
  }

  const articleId = safeDocId(input.articleId, 'ca');
  const reason = String(input.reason || '').trim().slice(0, 120);
  const details = String(input.details || '').trim().slice(0, 2000);
  if (reason.length < 3) throw new Error('Please choose a reason for the copyright report.');
  if (details.length < 10) throw new Error('Please provide at least 10 characters explaining the copyright or attribution issue.');

  const reporterEmail = String(input.reporterEmail || '').trim().slice(0, 150);
  if (reporterEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterEmail)) {
    throw new Error('Please enter a valid contact email address.');
  }

  const proofUrl = input.proofUrl ? sanitizeExternalUrl(input.proofUrl, '') : '';
  if (input.proofUrl && !proofUrl) {
    throw new Error('Proof URL must be a valid https:// or http:// link.');
  }

  const nowIso = new Date().toISOString();
  const id = safeDocId(`cmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, 'cmp');
  const payload = stripDangerousKeys({
    id,
    articleId,
    articleHeadline: String(input.articleHeadline || '').trim().slice(0, 300),
    reportedImageUrl: sanitizeMediaUrl(input.reportedImageUrl || '', ''),
    reporterName: String(input.reporterName || '').trim().slice(0, 120),
    reporterEmail,
    claimantRole: String(input.claimantRole || 'Rights Holder / Reader').trim().slice(0, 80),
    reason,
    details,
    proofUrl,
    status: 'Pending',
    createdAt: nowIso,
    updatedAt: nowIso
  });

  try {
    await setDoc(doc(db, 'copyrightComplaints', id), payload);
    writeStorageJson(COMPLAINT_RATE_LIMIT_KEY, Date.now());
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `copyrightComplaints/${id}`);
    throw new Error('Could not submit report right now. Please email contact@examquesthub.com.');
  }
}

export async function fetchCopyrightComplaints() {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return [];
  try {
    const q = query(collection(db, 'copyrightComplaints'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    try {
      const snap = await getDocs(query(collection(db, 'copyrightComplaints'), limit(100)));
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'copyrightComplaints');
      return [];
    }
  }
}

export async function updateCopyrightComplaintStatus({
  complaint,
  status,
  adminNotes = '',
  resolutionAction = '',
  article = null,
  hideArticleImage = false
}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firestore unavailable.');
  if (!COMPLAINT_STATUSES.includes(status)) throw new Error('Invalid complaint status.');

  const actor = getAdminActor();
  const nowIso = new Date().toISOString();

  const patch = {
    status,
    adminNotes: String(adminNotes || '').trim().slice(0, 1500),
    resolutionAction: String(resolutionAction || status).trim().slice(0, 120),
    reviewedBy: actor.email,
    reviewedAt: nowIso,
    updatedAt: nowIso
  };

  try {
    await updateDoc(doc(db, 'copyrightComplaints', complaint.id), patch);
    if (hideArticleImage && article?.id) {
      await removeArticleImageWithAudit(
        article,
        { imageAuditNotes: `Hidden following copyright complaint ${complaint.id}: ${patch.adminNotes}` },
        `Hidden due to complaint ${complaint.id}`
      );
    }
    return { ...complaint, ...patch };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `copyrightComplaints/${complaint.id}`);
    throw err;
  }
}
