/**
 * Firestore persistence layer for Admin-uploaded Full-Length Mock Tests.
 *
 * Efficiency strategy:
 * - Compact metadata document lives at `fullLengthMockTests/{testId}` so the
 *   user-side Mock Tests Hub fetches all published tests in 1 tiny read query.
 * - Full question payload is automatically chunked into
 *   `fullLengthMockTests/{testId}/chunks/part_000` (<= 550 KB JSON per doc) so
 *   even massive 250+ question bilingual papers never hit Firestore's 1 MiB cap.
 * - IndexedDB caches loaded test payloads client-side to avoid repeated chunk reads.
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp
} from 'firebase/firestore';
import { db, auth, isFirebaseConfigured, resolvedConfig } from '../firebase/config.js';
import { getIdbItem, setIdbItem } from '../utils/idbCache.js';
import { stripDangerousKeys } from '../utils/security.js';
import { generateFullMockId, detectExamCategory } from '../utils/fullMockJsonParser.js';

const COLLECTION = 'fullLengthMockTests';
const IDB_PREFIX = 'eqh_flm_v1_';
const CHUNK_BYTE_LIMIT = 280000; // Safely under 1 MiB Firestore document cap even for 3-byte UTF-8 Telugu/Hindi
const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

const memoryMetaCache = { data: null, fetchedAt: 0 };
const CACHE_TTL_MS = 60 * 1000;

function formatRuleError(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  if (code === 'permission-denied' || msg.toLowerCase().includes('permission')) {
    const wrapped = new Error(
      `FIRESTORE_RULES_MISSING: Publish the updated firestore.rules in Firebase Console (${resolvedConfig?.projectId || 'examquesthub'} → Firestore Database → Rules → Publish) to enable full-length mock test uploads.`
    );
    wrapped.code = 'firestore-rules-missing';
    return wrapped;
  }
  return err;
}

function buildMetadataPayload(test, { status, chunkCount, uid, existingCreatedAt }) {
  const cat = detectExamCategory(test.examName || test.title, test.examCategory || test.agency);
  const isPublished = status ? status === 'published' : Boolean(test.published);
  const nowIso = new Date().toISOString();

  return stripDangerousKeys({
    id: String(test.id).slice(0, 128),
    title: String(test.title || 'Full-Length Mock Test').slice(0, 220),
    examName: String(test.examName || cat.label).slice(0, 160),
    examCategory: cat.id,
    examCategoryLabel: cat.label,
    agency: cat.agency,
    notification: String(test.notification || '').slice(0, 200),
    examYear: String(test.examYear || '').slice(0, 20),
    description: String(test.description || '').slice(0, 1200),
    difficulty: String(test.difficulty || 'Moderate').slice(0, 30),
    language: String(test.language || 'en').slice(0, 20),
    timeMinutes: Math.max(1, Math.min(600, Math.round(Number(test.timeMinutes) || 60))),
    totalQuestions: Number(test.totalQuestions || test.questions?.length || 0),
    questionsCount: Number(test.questionsCount || test.questions?.length || 0),
    totalMarks: Number(test.totalMarks || 0),
    marks: Number(test.marks || test.totalMarks || 0),
    marksPerQuestion: Number(test.marksPerQuestion ?? test.markingScheme?.correctMarks ?? 1),
    negativeMarking: Number(test.negativeMarking ?? test.markingScheme?.negativeMarks ?? 0),
    markingScheme: {
      correctMarks: Number(test.markingScheme?.correctMarks ?? test.marksPerQuestion ?? 1),
      negativeMarks: Number(test.markingScheme?.negativeMarks ?? test.negativeMarking ?? 0),
      unattemptedMarks: Number(test.markingScheme?.unattemptedMarks ?? 0)
    },
    pattern: String(test.pattern || '').slice(0, 260),
    sections: (Array.isArray(test.sections) ? test.sections : []).slice(0, 25).map((s) => ({
      name: String(s.name || 'Section').slice(0, 120),
      questionCount: Number(s.questionCount || 0),
      marks: Number(s.marks || 0),
      marksPerQuestion: Number(s.marksPerQuestion ?? test.marksPerQuestion ?? 1),
      negativeMarking: Number(s.negativeMarking ?? test.negativeMarking ?? 0)
    })),
    chunkCount: Math.max(1, Number(chunkCount) || 1),
    published: isPublished,
    status: isPublished ? 'published' : 'draft',
    source: 'admin_json_upload',
    createdBy: String(uid || test.createdBy || 'admin').slice(0, 128),
    createdAt: existingCreatedAt || test.createdAt || nowIso,
    updatedAt: nowIso
  });
}

function splitJsonIntoChunks(jsonString) {
  if (!jsonString) return ['[]'];
  const chunks = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of jsonString) {
    const chBytes = utf8Encoder ? utf8Encoder.encode(ch).length : (ch.charCodeAt(0) > 0x7f ? 3 : 1);
    if (currentBytes + chBytes > CHUNK_BYTE_LIMIT && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.length > 0 ? chunks : ['[]'];
}

export async function saveFullLengthMockTest(testInput, { status = 'draft', onProgress } = {}) {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  const uid = auth?.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with your admin Google account before uploading mock tests.');
  }

  const questions = Array.isArray(testInput?.questions) ? testInput.questions : [];
  if (questions.length === 0) {
    throw new Error('Mock test must include at least one question.');
  }

  const testId =
    testInput.id && /^flm-[a-zA-Z0-9_-]{3,100}$/.test(String(testInput.id))
      ? String(testInput.id)
      : generateFullMockId(testInput.title || testInput.examName || 'mock');

  const serializedQuestions = JSON.stringify(stripDangerousKeys(questions));
  const chunks = splitJsonIntoChunks(serializedQuestions);

  const meta = buildMetadataPayload(
    { ...testInput, id: testId, questions },
    {
      status,
      chunkCount: chunks.length,
      uid,
      existingCreatedAt: testInput.createdAt
    }
  );

  try {
    if (onProgress) onProgress(`Saving test details (${meta.title})...`);

    // 1. Write parent metadata doc first so chunk subcollection rules' exists() check passes
    await setDoc(doc(db, COLLECTION, testId), {
      ...meta,
      serverUpdatedAt: serverTimestamp()
    });

    // 2. Clean up any stale chunks from previous larger revision
    try {
      const existingChunks = await getDocs(collection(db, COLLECTION, testId, 'chunks'));
      const deletions = [];
      existingChunks.forEach((snap) => {
        const match = snap.id.match(/^part_(\d+)$/);
        if (match && Number(match[1]) >= chunks.length) {
          deletions.push(deleteDoc(snap.ref));
        }
      });
      if (deletions.length > 0) await Promise.all(deletions);
    } catch {
      // Non-fatal if doc is brand new
    }

    // 3. Write question payload chunks
    for (let i = 0; i < chunks.length; i++) {
      if (onProgress && chunks.length > 1) {
        onProgress(`Uploading question data (${i + 1}/${chunks.length})...`);
      }
      await setDoc(doc(db, COLLECTION, testId, 'chunks', `part_${String(i).padStart(3, '0')}`), {
        index: i,
        data: chunks[i]
      });
    }

    const fullRecord = { ...meta, questions };
    try {
      await setIdbItem(`${IDB_PREFIX}${testId}`, { updatedAt: meta.updatedAt, data: fullRecord });
    } catch {
      // ignore IDB errors
    }

    memoryMetaCache.fetchedAt = 0;
    return fullRecord;
  } catch (err) {
    throw formatRuleError(err);
  }
}

export async function bulkSaveFullLengthMockTests(tests, { status = 'draft', onProgress } = {}) {
  const saved = [];
  const failed = [];
  for (let i = 0; i < tests.length; i++) {
    const t = tests[i];
    try {
      if (onProgress) {
        onProgress(`Uploading test ${i + 1} of ${tests.length}: ${t.title}`);
      }
      const res = await saveFullLengthMockTest(t, { status });
      saved.push(res);
    } catch (err) {
      failed.push({ title: t.title || `Test #${i + 1}`, error: err?.message || 'Upload failed', code: err?.code });
      if (err?.code === 'firestore-rules-missing') {
        break;
      }
    }
  }
  return { saved, failed };
}

export async function toggleFullLengthMockPublish(testId, published) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase Firestore is not configured.');
  try {
    const nowIso = new Date().toISOString();
    await updateDoc(doc(db, COLLECTION, testId), {
      published: Boolean(published),
      status: published ? 'published' : 'draft',
      updatedAt: nowIso,
      serverUpdatedAt: serverTimestamp()
    });
    memoryMetaCache.fetchedAt = 0;
    try {
      const cached = await getIdbItem(`${IDB_PREFIX}${testId}`);
      if (cached?.data) {
        await setIdbItem(`${IDB_PREFIX}${testId}`, {
          updatedAt: nowIso,
          data: { ...cached.data, published: Boolean(published), status: published ? 'published' : 'draft', updatedAt: nowIso }
        });
      }
    } catch {
      // ignore
    }
    return true;
  } catch (err) {
    throw formatRuleError(err);
  }
}

export async function deleteFullLengthMockTest(testId) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase Firestore is not configured.');
  try {
    // Delete chunks first
    const chunkSnap = await getDocs(collection(db, COLLECTION, testId, 'chunks'));
    await Promise.all(chunkSnap.docs.map((d) => deleteDoc(d.ref)));
    await deleteDoc(doc(db, COLLECTION, testId));
    memoryMetaCache.fetchedAt = 0;
    try {
      await setIdbItem(`${IDB_PREFIX}${testId}`, null);
    } catch {
      // ignore
    }
    return true;
  } catch (err) {
    throw formatRuleError(err);
  }
}

/**
 * Lightweight list query for user-side Mock Tests page (metadata only, published only).
 */
export async function getPublishedFullLengthMockTests({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && memoryMetaCache.data && now - memoryMetaCache.fetchedAt < CACHE_TTL_MS) {
    return memoryMetaCache.data;
  }
  if (!isFirebaseConfigured || !db) return [];

  try {
    const q = query(
      collection(db, COLLECTION),
      where('published', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
    memoryMetaCache.data = items;
    memoryMetaCache.fetchedAt = now;
    return items;
  } catch {
    // Silently return [] if live rules haven't been published yet so existing Mock Hub isn't disrupted
    return [];
  }
}

/**
 * Admin query returning all full-length mock tests (drafts + published).
 */
export async function getAllFullLengthMockTestsForAdmin() {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const q = query(collection(db, COLLECTION), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  } catch (err) {
    throw formatRuleError(err);
  }
}

/**
 * Fetches full test (metadata + reassembled question chunks) for CBT launch, preview, or editing.
 */
export async function getFullLengthMockTestById(testId, { bypassCache = false } = {}) {
  if (!testId || !isFirebaseConfigured || !db) return null;
  try {
    const metaSnap = await getDoc(doc(db, COLLECTION, testId));
    if (!metaSnap.exists()) return null;
    const meta = { id: metaSnap.id, ...metaSnap.data() };

    if (!bypassCache) {
      try {
        const cached = await getIdbItem(`${IDB_PREFIX}${testId}`);
        if (cached?.data && cached.updatedAt === meta.updatedAt && Array.isArray(cached.data.questions)) {
          return cached.data;
        }
      } catch {
        // continue to Firestore read
      }
    }

    const chunkSnap = await getDocs(collection(db, COLLECTION, testId, 'chunks'));
    const sortedDocs = chunkSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (Number(a.index) || 0) - (Number(b.index) || 0));
    const joined = sortedDocs.map((d) => String(d.data || '')).join('');
    let questions = [];
    if (joined) {
      const parsed = JSON.parse(joined);
      questions = Array.isArray(parsed) ? stripDangerousKeys(parsed) : [];
    }

    const fullRecord = { ...meta, questions };
    try {
      await setIdbItem(`${IDB_PREFIX}${testId}`, { updatedAt: meta.updatedAt, data: fullRecord });
    } catch {
      // ignore
    }
    return fullRecord;
  } catch (err) {
    throw formatRuleError(err);
  }
}
