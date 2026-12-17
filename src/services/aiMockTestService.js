/**
 * Client-side persistence & adaptive weak-topic engine for AI-generated Mock Tests.
 *
 * Stores lightweight test summaries in localStorage, full question payloads in
 * IndexedDB (via idbCache) to handle 100-150 question full-length mocks without
 * hitting the 5 MB localStorage limit, and optionally syncs with Firestore when
 * signed in or published by Admins.
 */

import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  query,
  limit,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth, isFirebaseConfigured } from '../firebase/config.js';
import { isFirestoreQuotaPaused, notifyFirestoreQuotaError } from '../firebase/firestoreService.js';
import { EXAM_HIERARCHY_STORAGE_KEY } from '../constants/examHierarchy.js';
import { getIdbItem, setIdbItem } from '../utils/idbCache.js';
import { safeJsonParse, stripDangerousKeys } from '../utils/security.js';

const AI_MOCK_TESTS_SUMMARY_KEY = 'eqh_ai_mock_tests_v1';
const AI_MOCK_TEST_IDB_PREFIX = 'eqh_ai_mock_full_v1_';
const ATTEMPT_HISTORY_KEY = 'eqh_mock_attempt_history_v1';
const MAX_LOCAL_AI_TESTS = 25;
const MAX_ATTEMPT_HISTORY = 60;

function readLocalJson(key, fallback) {
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = safeJsonParse(raw, null);
    return parsed !== null ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const serialized = JSON.stringify(value);
    if (serialized.length > 1500000) return;
    window.localStorage.setItem(key, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export function getCustomExamHierarchyFromStorage() {
  const saved = readLocalJson(EXAM_HIERARCHY_STORAGE_KEY, []);
  return Array.isArray(saved) ? saved : [];
}

function buildCompactMockSummary(pkg) {
  if (!pkg || typeof pkg !== 'object') return null;
  return {
    id: pkg.id,
    title: pkg.title || `${pkg.examName || 'AI'} Mock Test`,
    examId: pkg.examId || 'general-competitive',
    examName: pkg.examName || 'Competitive Exam',
    examFullName: pkg.examFullName || pkg.examName || '',
    stageId: pkg.stageId || null,
    stageName: pkg.stageName || '',
    examLevel: pkg.examLevel || 'Graduate / General',
    verificationStatus: pkg.verificationStatus || 'verified',
    mockType: pkg.mockType || 'full_length',
    difficulty: pkg.difficulty || 'Moderate',
    language: pkg.language || 'en',
    questionsCount: Number(pkg.questionsCount || pkg.questions?.length || 0),
    totalMarks: Number(pkg.totalMarks || pkg.questionsCount || 0),
    marksPerQuestion: Number(pkg.marksPerQuestion ?? 1),
    negativeMarking: Number(pkg.negativeMarking ?? 0.25),
    timeMinutes: Number(pkg.timeMinutes || 30),
    sections: Array.isArray(pkg.sections) ? pkg.sections : [],
    sourceBreakdown: pkg.sourceBreakdown || {},
    difficultyBreakdown: pkg.difficultyBreakdown || {},
    qualitySummary: pkg.qualitySummary || {},
    createdAt: pkg.createdAt || new Date().toISOString(),
    reviewStatus: pkg.reviewStatus || 'Private',
    published: Boolean(pkg.published),
    modelUsed: pkg.modelUsed || 'gemini-4-hydrogen',
  };
}

/**
 * Persist a generated AI mock test locally (IndexedDB + summary index) and,
 * if authenticated, sync summary/questions when admin-published.
 */
export async function saveAIMockTest(mockTestPackage) {
  if (!mockTestPackage || !mockTestPackage.id) {
    throw new Error('Invalid AI mock test package.');
  }

  const normalizedPkg = {
    ...mockTestPackage,
    isAiGenerated: true,
    createdAt: mockTestPackage.createdAt || new Date().toISOString(),
  };

  try {
    await setIdbItem(`${AI_MOCK_TEST_IDB_PREFIX}${normalizedPkg.id}`, normalizedPkg);
  } catch {
    // Fallback if IDB unavailable
    writeLocalJson(`${AI_MOCK_TEST_IDB_PREFIX}${normalizedPkg.id}`, normalizedPkg);
  }

  const summary = buildCompactMockSummary(normalizedPkg);
  const existing = readLocalJson(AI_MOCK_TESTS_SUMMARY_KEY, []);
  const nextList = [summary, ...(Array.isArray(existing) ? existing : []).filter((m) => m?.id !== normalizedPkg.id)].slice(
    0,
    MAX_LOCAL_AI_TESTS
  );
  writeLocalJson(AI_MOCK_TESTS_SUMMARY_KEY, nextList);

  return normalizedPkg;
}

export function listSavedAIMockTests() {
  const list = readLocalJson(AI_MOCK_TESTS_SUMMARY_KEY, []);
  return Array.isArray(list) ? list : [];
}

/**
 * Retrieve an AI-generated mock test package by ID for launching in /mocks/:mockId
 * or reviewing in Admin Dashboard.
 */
export async function getAIMockTestById(mockId) {
  if (!mockId) return null;

  try {
    const fromIdb = await getIdbItem(`${AI_MOCK_TEST_IDB_PREFIX}${mockId}`);
    if (fromIdb && Array.isArray(fromIdb.questions) && fromIdb.questions.length > 0) {
      return fromIdb;
    }
  } catch {
    // try localStorage fallback
  }

  const fromLocal = readLocalJson(`${AI_MOCK_TEST_IDB_PREFIX}${mockId}`, null);
  if (fromLocal && Array.isArray(fromLocal.questions) && fromLocal.questions.length > 0) {
    return fromLocal;
  }

  if (isFirebaseConfigured && db && !isFirestoreQuotaPaused()) {
    try {
      const snap = await getDoc(doc(db, 'aiGeneratedMockTests', mockId));
      if (snap.exists()) {
        const data = { id: snap.id, ...snap.data() };
        await saveAIMockTest(data);
        return data;
      }
    } catch (err) {
      notifyFirestoreQuotaError(err);
    }
  }

  return null;
}

export async function deleteAIMockTest(mockId) {
  if (!mockId) return true;
  const existing = readLocalJson(AI_MOCK_TESTS_SUMMARY_KEY, []);
  writeLocalJson(
    AI_MOCK_TESTS_SUMMARY_KEY,
    (Array.isArray(existing) ? existing : []).filter((m) => m?.id !== mockId)
  );
  try {
    await setIdbItem(`${AI_MOCK_TEST_IDB_PREFIX}${mockId}`, null);
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(`${AI_MOCK_TEST_IDB_PREFIX}${mockId}`);
    } catch {
      // ignore
    }
  }
  if (isFirebaseConfigured && db && auth?.currentUser && !isFirestoreQuotaPaused()) {
    try {
      await deleteDoc(doc(db, 'aiGeneratedMockTests', mockId));
    } catch (err) {
      notifyFirestoreQuotaError(err);
    }
  }
  return true;
}

/**
 * Submit/update an AI Mock Test in Firestore (`aiGeneratedMockTests` + `aiReviewQuestions`)
 * for Admin moderation & publishing.
 */
export async function syncAIMockTestToFirestore(mockTestPackage, patch = {}) {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured.');
  }
  const merged = {
    ...mockTestPackage,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  // Strip massive arrays safely into compact storage fields if needed
  const payload = stripDangerousKeys({
    id: merged.id,
    title: String(merged.title || 'AI Mock Test').slice(0, 200),
    examId: String(merged.examId || 'general-competitive').slice(0, 80),
    examName: String(merged.examName || 'Competitive Exam').slice(0, 120),
    stageId: merged.stageId ? String(merged.stageId).slice(0, 80) : null,
    stageName: String(merged.stageName || '').slice(0, 120),
    mockType: String(merged.mockType || 'full_length').slice(0, 40),
    difficulty: String(merged.difficulty || 'Moderate').slice(0, 30),
    language: String(merged.language || 'en').slice(0, 20),
    questionsCount: Number(merged.questionsCount || merged.questions?.length || 0),
    totalMarks: Number(merged.totalMarks || 0),
    marksPerQuestion: Number(merged.marksPerQuestion ?? 1),
    negativeMarking: Number(merged.negativeMarking ?? 0.25),
    timeMinutes: Number(merged.timeMinutes || 30),
    sections: Array.isArray(merged.sections) ? merged.sections.slice(0, 12) : [],
    sourceBreakdown: merged.sourceBreakdown || {},
    difficultyBreakdown: merged.difficultyBreakdown || {},
    reviewStatus: String(merged.reviewStatus || 'Pending Review').slice(0, 40),
    published: Boolean(merged.published),
    createdBy: auth?.currentUser?.uid || 'guest',
    createdAt: merged.createdAt || new Date().toISOString(),
    updatedAt: merged.updatedAt,
    questions: Array.isArray(merged.questions) ? merged.questions.slice(0, 150) : [],
  });

  await setDoc(doc(db, 'aiGeneratedMockTests', merged.id), { ...payload, serverUpdatedAt: serverTimestamp() }, { merge: true });
  await saveAIMockTest(merged);
  return merged;
}

export async function fetchAllAIMockTestsForAdmin() {
  const localSummaries = listSavedAIMockTests();
  const fullLocal = await Promise.all(localSummaries.map((item) => getAIMockTestById(item.id)));
  const mergedMap = new Map();
  for (const pkg of fullLocal) {
    if (pkg?.id) mergedMap.set(pkg.id, pkg);
  }

  if (isFirebaseConfigured && db && !isFirestoreQuotaPaused()) {
    try {
      const snap = await getDocs(query(collection(db, 'aiGeneratedMockTests'), limit(60)));
      snap.docs.forEach((d) => {
        const data = { id: d.id, ...d.data() };
        mergedMap.set(d.id, data);
      });
    } catch (err) {
      notifyFirestoreQuotaError(err);
    }
  }

  return Array.from(mergedMap.values()).sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
}

/**
 * Record user attempt results locally and (if signed in) to Firestore `userMockAttempts`
 * so the AI Tutor can automatically identify weak topics for adaptive mock generation.
 */
export async function recordMockAttempt(attemptSummary) {
  if (!attemptSummary || typeof attemptSummary !== 'object') return null;

  const entry = {
    id: `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    mockId: String(attemptSummary.mockId || ''),
    examId: String(attemptSummary.examId || ''),
    examName: String(attemptSummary.examName || ''),
    title: String(attemptSummary.title || 'Mock Test'),
    accuracy: Number(attemptSummary.accuracy || 0),
    score: Number(attemptSummary.score || 0),
    maxMarks: Number(attemptSummary.maxMarks || 0),
    attempted: Number(attemptSummary.attempted || 0),
    totalQuestions: Number(attemptSummary.totalQuestions || 0),
    avgTimePerQuestion: Number(attemptSummary.avgTimePerQuestion || 0),
    topics: Array.isArray(attemptSummary.topics) ? attemptSummary.topics.slice(0, 60) : [],
    weakTopics: Array.isArray(attemptSummary.weakTopics) ? attemptSummary.weakTopics.slice(0, 20) : [],
    completedAt: new Date().toISOString(),
  };

  const history = readLocalJson(ATTEMPT_HISTORY_KEY, []);
  const filtered = (Array.isArray(history) ? history : []).filter((h) => h && h.mockId !== entry.mockId);
  const next = [entry, ...filtered].slice(0, MAX_ATTEMPT_HISTORY);
  writeLocalJson(ATTEMPT_HISTORY_KEY, next);

  const uid = auth?.currentUser?.uid;
  if (uid && isFirebaseConfigured && db && !isFirestoreQuotaPaused()) {
    try {
      await setDoc(
        doc(db, 'userMockAttempts', `${uid}_${entry.id}`),
        stripDangerousKeys({
          ...entry,
          userId: uid,
          serverCreatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
    } catch (err) {
      notifyFirestoreQuotaError(err);
    }
  }

  return entry;
}

export async function getMockAttemptHistory() {
  const local = readLocalJson(ATTEMPT_HISTORY_KEY, []);
  const uid = auth?.currentUser?.uid;
  if (!uid || !isFirebaseConfigured || !db || isFirestoreQuotaPaused()) {
    return Array.isArray(local) ? local : [];
  }

  try {
    const snap = await getDocs(
      query(collection(db, 'userMockAttempts'), where('userId', '==', uid), limit(40))
    );
    const map = new Map((Array.isArray(local) ? local : []).map((x) => [x.id, x]));
    snap.docs.forEach((d) => map.set(d.id, { id: d.id, ...d.data() }));
    return Array.from(map.values()).sort((a, b) =>
      String(b.completedAt || '').localeCompare(String(a.completedAt || ''))
    );
  } catch (err) {
    notifyFirestoreQuotaError(err);
    return Array.isArray(local) ? local : [];
  }
}

/**
 * Aggregate historical topic accuracy across past mock tests to surface the
 * user's top weak topics (< 65% accuracy or high negative marks / slow timing).
 */
export async function getWeakTopicProfile(examId = null) {
  const history = await getMockAttemptHistory();
  const topicAgg = new Map();

  for (const attempt of history) {
    if (examId && attempt.examId && attempt.examId !== examId && examId !== 'general-competitive') {
      continue;
    }
    const topics = Array.isArray(attempt.topics) ? attempt.topics : [];
    for (const t of topics) {
      const key = String(t.topicId || t.name || '').trim().toLowerCase();
      if (!key) continue;
      const cur = topicAgg.get(key) || {
        topicId: t.topicId || key,
        topic: t.name || t.topic || key,
        subjectId: t.subjectId || '',
        total: 0,
        attempted: 0,
        correct: 0,
        wrong: 0,
        totalTimeSec: 0,
      };
      cur.total += Number(t.total || 0);
      cur.attempted += Number(t.attempted || 0);
      cur.correct += Number(t.correct || 0);
      cur.wrong += Number(t.wrong || 0);
      cur.totalTimeSec += Number(t.totalTimeSec || 0);
      topicAgg.set(key, cur);
    }
  }

  return Array.from(topicAgg.values())
    .map((item) => {
      const denom = item.attempted > 0 ? item.attempted : item.total;
      const accuracy = denom > 0 ? Math.round((item.correct / denom) * 100) : 0;
      const avgTime = item.total > 0 ? Math.round((item.totalTimeSec / item.total) * 10) / 10 : 0;
      return { ...item, accuracy, avgTime };
    })
    .filter((item) => item.accuracy < 70 || item.wrong > item.correct)
    .sort((a, b) => a.accuracy - b.accuracy || b.wrong - a.wrong)
    .slice(0, 12);
}
