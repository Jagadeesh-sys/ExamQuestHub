/**
 * Server-Side Lazy PYQ Archive & Current Affairs RAG Retriever
 *
 * Reads ExamQuestHub's /public/data/*.json previous-year question archives
 * and grounded Current Affairs items into an in-memory index.
 *
 * Strictly enforces provenance separation:
 * - Only genuine items from official papers are tagged VERIFIED_PYQ.
 * - Never dumps the full question bank into LLM prompts; supplies only
 *   filtered topic frequency distributions and compact 8-12 item exemplars.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { INITIAL_CURRENT_AFFAIRS } from '../src/data/initialData.js';
import { SOURCE_TYPES } from '../shared/mockTestNlu.js';
import { normalizeDifficultyBucket } from '../shared/aiMockValidator.js';

interface PyqFileSpec {
  fileName: string;
  examIds: string[];
  stageIds: string[];
  defaultExamName: string;
}

const PYQ_ARCHIVE_FILES: PyqFileSpec[] = [
  {
    fileName: 'rrbNtpcUg2024Full.json',
    examIds: ['rrb-ntpc'],
    stageIds: ['rrb-ntpc-ug-cbt1', 'rrb-ntpc-ug-cbt2'],
    defaultExamName: 'RRB NTPC Under Graduate 2024',
  },
  {
    fileName: 'rrbNtpcGraduate2024Full.json',
    examIds: ['rrb-ntpc'],
    stageIds: ['rrb-ntpc-grad-cbt1', 'rrb-ntpc-grad-cbt2'],
    defaultExamName: 'RRB NTPC Graduate 2024',
  },
  {
    fileName: 'rrbNtpcGraduate2025Full.json',
    examIds: ['rrb-ntpc'],
    stageIds: ['rrb-ntpc-grad-cbt1', 'rrb-ntpc-grad-cbt2'],
    defaultExamName: 'RRB NTPC Graduate 2025',
  },
  {
    fileName: 'rrbGroupD2025Full.json',
    examIds: ['rrb-group-d'],
    stageIds: ['rrb-group-d-cbt'],
    defaultExamName: 'RRB Group D 2025',
  },
  {
    fileName: 'sscCgl2020Full.json',
    examIds: ['ssc-cgl', 'ssc-chsl', 'ssc-mts'],
    stageIds: ['ssc-cgl-tier1', 'ssc-cgl-tier2', 'ssc-chsl-tier1', 'ssc-mts-cbe'],
    defaultExamName: 'SSC CGL 2020 Tier-I',
  },
  {
    fileName: 'sscCgl2026Full.json',
    examIds: ['ssc-cgl', 'ssc-chsl'],
    stageIds: ['ssc-cgl-tier1', 'ssc-cgl-tier2', 'ssc-chsl-tier1'],
    defaultExamName: 'SSC CGL 2026',
  },
  {
    fileName: 'appscGroup2Prelims2024Full.json',
    examIds: ['appsc-group-2', 'appsc-group-1', 'tgpsc-group-2'],
    stageIds: ['appsc-group2-prelims'],
    defaultExamName: 'APPSC Group 2 Prelims 2024',
  },
  {
    fileName: 'appscGroup2Paper12025Full.json',
    examIds: ['appsc-group-2'],
    stageIds: ['appsc-group2-mains-p1'],
    defaultExamName: 'APPSC Group 2 Mains Paper-1 2025',
  },
  {
    fileName: 'appscGroup2Paper22025Full.json',
    examIds: ['appsc-group-2'],
    stageIds: ['appsc-group2-mains-p2'],
    defaultExamName: 'APPSC Group 2 Mains Paper-2 2025',
  },
];

export interface IndexedPyqRecord {
  id: string;
  archiveExamIds: string[];
  archiveStageIds: string[];
  eligibleExams: string[];
  subjectId: string;
  subject: string;
  topicId: string;
  topic: string;
  subtopic: string;
  difficulty: 'Easy' | 'Moderate' | 'Difficult';
  questionEn: string;
  questionTe: string;
  optionsEn: [string, string, string, string];
  optionsTe: [string, string, string, string];
  correctLetter: 'A' | 'B' | 'C' | 'D';
  explanationEn: string;
  explanationTe: string;
  examName: string;
  examYear: string;
  examDate: string;
  shift: string;
  shiftNumber?: number;
  source: string;
  paperUrl: string;
  paperFileName: string;
  imageUrl: string;
}

const BLOCKING_QUALITY_FLAGS = new Set([
  'EMPTY_QUESTION_TEXT',
  'MISSING_OPTIONS',
  'PLACEHOLDER_OR_STUB_TEXT',
  'MISSING_IMAGE_ASSET',
  'DUPLICATE_OPTIONS',
  'DUPLICATE_QUESTION',
]);

let cachedPyqIndex: IndexedPyqRecord[] | null = null;
let loadingPromise: Promise<IndexedPyqRecord[]> | null = null;

function inferSubjectId(rawSub: string = '', rawSubId: string = '', rawCat: string = ''): string {
  const known = new Set([
    'general-knowledge',
    'current-affairs',
    'quantitative-aptitude',
    'reasoning',
    'general-science',
    'english-language',
    'computer-science',
  ]);
  if (known.has(rawSubId)) return rawSubId;

  const s = `${rawSub} ${rawCat}`.toLowerCase();
  if (s.includes('affair') || s === 'ca') return 'current-affairs';
  if (s.includes('quant') || s.includes('math') || s.includes('arith')) return 'quantitative-aptitude';
  if (s.includes('reason') || s.includes('mental') || s.includes('intelligence')) return 'reasoning';
  if (s.includes('science') && !s.includes('computer')) return 'general-science';
  if (s.includes('english') || s.includes('comprehension')) return 'english-language';
  if (s.includes('computer') || s.includes('cse')) return 'computer-science';
  return 'general-knowledge';
}

function normalizeCorrectLetter(q: Record<string, unknown>): 'A' | 'B' | 'C' | 'D' | null {
  const letter = String(q.correctLetter || '').trim().toUpperCase();
  if (letter === 'A' || letter === 'B' || letter === 'C' || letter === 'D') return letter;
  const idx = Number(q.correctAnswer);
  if (idx >= 0 && idx <= 3) return ['A', 'B', 'C', 'D'][idx] as 'A' | 'B' | 'C' | 'D';
  const ansStr = String(q.correctAnswer || '').trim().toUpperCase();
  if (ansStr === 'A' || ansStr === 'B' || ansStr === 'C' || ansStr === 'D') return ansStr;
  return null;
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function getIndexedPyqBank(): Promise<IndexedPyqRecord[]> {
  if (cachedPyqIndex) return cachedPyqIndex;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const dataDir = path.resolve(process.cwd(), 'public', 'data');
    const records: IndexedPyqRecord[] = [];

    await Promise.all(
      PYQ_ARCHIVE_FILES.map(async (spec) => {
        try {
          const fullPath = path.join(dataDir, spec.fileName);
          const raw = await fs.readFile(fullPath, 'utf8');
          const parsed = JSON.parse(raw);
          const questions: Record<string, unknown>[] = Array.isArray(parsed?.questions) ? parsed.questions : [];
          const fileMeta = parsed?.metadata || {};

          for (const q of questions) {
            const flags: string[] = Array.isArray(q.qualityFlags) ? q.qualityFlags.map(String) : [];
            if (flags.some((f) => BLOCKING_QUALITY_FLAGS.has(f))) continue;

            const qObj = (typeof q.question === 'object' && q.question !== null ? q.question : {}) as Record<string, unknown>;
            const questionEn = (typeof q.question === 'string' ? q.question : String(qObj.en || '')).trim();
            const questionTe = String(q.questionTe || qObj.te || '').trim();
            if (!questionEn || questionEn.length < 12) continue;

            // Skip broken visual questions that reference a figure/diagram without an image asset
            if (!q.imageUrl && /\b(given\s+figure|following\s+figure|in\s+the\s+diagram|below\s+picture)\b/i.test(questionEn)) {
              continue;
            }

            const optsObj = (typeof q.options === 'object' && q.options !== null ? q.options : {}) as Record<string, unknown>;
            const rawOptsEn = Array.isArray(optsObj.en)
              ? optsObj.en
              : Array.isArray(q.options)
              ? q.options
              : [optsObj.A, optsObj.B, optsObj.C, optsObj.D];
            const optsEn = (Array.isArray(rawOptsEn) ? rawOptsEn : []).map((v) => String(v ?? '').trim());
            if (optsEn.length < 4 || optsEn.slice(0, 4).some((v) => !v)) continue;
            if (new Set(optsEn.slice(0, 4).map((o) => o.toLowerCase())).size < 4) continue;

            const rawOptsTe = Array.isArray(optsObj.te) ? optsObj.te : [];
            const optsTe = [0, 1, 2, 3].map((i) => String(rawOptsTe[i] || '').trim());

            const correctLetter = normalizeCorrectLetter(q);
            if (!correctLetter) continue;

            const expObj = (typeof q.explanation === 'object' && q.explanation !== null ? q.explanation : {}) as Record<string, unknown>;
            const explanationEn = (typeof q.explanation === 'string' ? q.explanation : String(expObj.en || '')).trim();
            const explanationTe = String(q.explanationTe || expObj.te || '').trim();

            const subjectId = inferSubjectId(
              String(q.subject || ''),
              String(q.subjectId || ''),
              String(q.categoryId || '')
            );
            const topicId = String(q.topicId || q.subtopic || 'general').trim();
            const topic = String(q.topic || q.subtopic || q.subject || 'General Practice').trim();
            const examYear = String(q.examYear || fileMeta.examYear || '').trim();

            records.push({
              id: String(q.id || `${spec.fileName}-${records.length}`),
              archiveExamIds: spec.examIds,
              archiveStageIds: spec.stageIds,
              eligibleExams: Array.isArray(q.eligibleExams) ? q.eligibleExams.map(String) : [],
              subjectId,
              subject: String(q.subject || subjectId),
              topicId,
              topic,
              subtopic: String(q.subtopic || topic),
              difficulty: normalizeDifficultyBucket(q.difficulty) as 'Easy' | 'Moderate' | 'Difficult',
              questionEn,
              questionTe,
              optionsEn: [optsEn[0], optsEn[1], optsEn[2], optsEn[3]],
              optionsTe: [optsTe[0], optsTe[1], optsTe[2], optsTe[3]],
              correctLetter,
              explanationEn:
                explanationEn ||
                `Official Answer: Option (${correctLetter}). Preserved from ${String(q.examName || spec.defaultExamName)}.`,
              explanationTe,
              examName: String(q.examName || spec.defaultExamName),
              examYear,
              examDate: String(q.examDate || ''),
              shift: q.shiftNumber ? `Shift ${q.shiftNumber}` : String(q.shift || ''),
              shiftNumber: typeof q.shiftNumber === 'number' ? q.shiftNumber : undefined,
              source: String(q.source || fileMeta.source || spec.defaultExamName),
              paperUrl: String(q.paperUrl || ''),
              paperFileName: String(q.paperFileName || ''),
              imageUrl: String(q.imageUrl || ''),
            });
          }
        } catch (err) {
          console.warn(`[pyqRetriever] Skipped ${spec.fileName}:`, err instanceof Error ? err.message : err);
        }
      })
    );

    cachedPyqIndex = records;
    return records;
  })();

  try {
    return await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

export interface PyqRetrievalBlueprint {
  examId?: string;
  stageId?: string | null;
  subjectIds?: string[];
  topicId?: string | null;
  topicName?: string;
  weakTopics?: Array<{ topic?: string; topicId?: string; subjectId?: string }>;
  examYear?: string | null;
  lastYears?: number | null;
  difficulty?: string;
  language?: string;
  verifiedTargetCount?: number;
  sectionsPlan?: Array<{
    id: string;
    name: string;
    subjectIds: string[];
    topicIds?: string[];
    topicName?: string;
    count: number;
    marksPerQuestion?: number;
    negativeMarking?: number;
  }>;
}

export function formatIndexedPyqToEngineQuestion(rec: IndexedPyqRecord, overrides: Record<string, unknown> = {}) {
  return {
    id: rec.id,
    questionType: 'MCQ',
    sourceType: SOURCE_TYPES.VERIFIED_PYQ,
    isVerified: true,
    verificationStatus: 'Verified',
    subjectId: rec.subjectId,
    subject: rec.subject,
    topicId: rec.topicId,
    topic: rec.topic,
    subtopic: rec.subtopic,
    difficulty: rec.difficulty,
    question: {
      en: rec.questionEn,
      te: rec.questionTe || '',
    },
    questionTe: rec.questionTe || '',
    options: {
      A: rec.optionsEn[0],
      B: rec.optionsEn[1],
      C: rec.optionsEn[2],
      D: rec.optionsEn[3],
    },
    optionsTe: {
      A: rec.optionsTe[0] || '',
      B: rec.optionsTe[1] || '',
      C: rec.optionsTe[2] || '',
      D: rec.optionsTe[3] || '',
    },
    correctAnswer: rec.correctLetter,
    correctOptionId: rec.correctLetter,
    explanation: rec.explanationEn,
    explanationTe: rec.explanationTe || '',
    examName: rec.examName,
    examYear: rec.examYear,
    examDate: rec.examDate,
    shift: rec.shift,
    shiftNumber: rec.shiftNumber,
    source: rec.source,
    paperUrl: rec.paperUrl,
    paperFileName: rec.paperFileName,
    imageUrl: rec.imageUrl,
    ...overrides,
  };
}

/**
 * Retrieve authentic VERIFIED_PYQ questions, computed topic weightages, and
 * compact RAG exemplars scoped tightly to the requested exam blueprint.
 */
export async function retrievePyqContextAndExemplars(bp: PyqRetrievalBlueprint) {
  const bank = await getIndexedPyqBank();
  const examId = String(bp.examId || '');
  const stageId = String(bp.stageId || '');
  const subjectSet = new Set(Array.isArray(bp.subjectIds) ? bp.subjectIds : []);
  const requestedYear = bp.examYear ? String(bp.examYear) : null;
  const minYear = bp.lastYears ? new Date().getFullYear() - bp.lastYears : null;

  // Step 1: Primary pool filtered by exam or stage eligibility
  let examPool = bank.filter((rec) => {
    if (!examId || examId === 'general-competitive') return true;
    const directMatch =
      rec.archiveExamIds.includes(examId) ||
      (stageId && (rec.archiveStageIds.includes(stageId) || rec.eligibleExams.includes(stageId))) ||
      rec.eligibleExams.includes(examId);
    return directMatch;
  });

  // Only draw VERIFIED_PYQ directly from native exam archives unless generic practice
  let strictNativePool = bank.filter((rec) => {
    if (!examId || examId === 'general-competitive') return true;
    return rec.archiveExamIds.includes(examId) || (stageId && rec.archiveStageIds.includes(stageId));
  });

  if (requestedYear) {
    const yearMatched = strictNativePool.filter((r) => r.examYear === requestedYear);
    if (yearMatched.length > 0) strictNativePool = yearMatched;
  } else if (minYear) {
    const windowMatched = strictNativePool.filter((r) => {
      const y = Number(r.examYear);
      return Number.isFinite(y) && y >= minYear;
    });
    if (windowMatched.length > 0) strictNativePool = windowMatched;
  }

  // Fallback for RAG pattern weightage if this specific exam has no local PYQ dump (e.g., IBPS PO / GATE / ISRO)
  if (examPool.length === 0) {
    examPool = subjectSet.size > 0 ? bank.filter((r) => subjectSet.has(r.subjectId)) : bank.slice(0, 1500);
  }

  // Step 2: Topic frequency & difficulty weightage
  const topicCounts = new Map<string, { topic: string; subjectId: string; count: number }>();
  const diffCounts = { Easy: 0, Moderate: 0, Difficult: 0 };

  for (const r of examPool) {
    if (subjectSet.size > 0 && !subjectSet.has(r.subjectId)) continue;
    const key = `${r.subjectId}::${r.topic}`;
    const prev = topicCounts.get(key);
    if (prev) prev.count += 1;
    else topicCounts.set(key, { topic: r.topic, subjectId: r.subjectId, count: 1 });
    diffCounts[r.difficulty] += 1;
  }

  const totalWeightCount = Array.from(topicCounts.values()).reduce((a, b) => a + b.count, 0) || 1;
  const topicWeightage = Array.from(topicCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 18)
    .map((item) => ({
      ...item,
      percentage: Math.round((item.count / totalWeightCount) * 1000) / 10,
    }));

  // Step 3: Pick authentic VERIFIED_PYQ items respecting sectionsPlan quotas
  const targetVerified = Math.max(0, Number(bp.verifiedTargetCount) || 0);
  const selectedVerified: Record<string, unknown>[] = [];
  const usedIds = new Set<string>();

  if (targetVerified > 0 && strictNativePool.length > 0) {
    const sections = Array.isArray(bp.sectionsPlan) && bp.sectionsPlan.length > 0 ? bp.sectionsPlan : [];
    const totalRequestedQs = sections.reduce((sum, s) => sum + (s.count || 0), 0) || targetVerified;

    for (const sec of sections) {
      if (selectedVerified.length >= targetVerified) break;
      const secShare = Math.max(1, Math.round((sec.count / totalRequestedQs) * targetVerified));
      const secSubjects = new Set(sec.subjectIds || []);
      const secTopics = new Set((sec.topicIds || []).map((t) => String(t).toLowerCase()));

      let candidates = strictNativePool.filter((r) => {
        if (usedIds.has(r.id)) return false;
        if (secSubjects.size > 0 && !secSubjects.has(r.subjectId)) return false;
        if (secTopics.size > 0) {
          const rTopicLower = `${r.topicId} ${r.topic}`.toLowerCase();
          return [...secTopics].some((t) => rTopicLower.includes(t) || t.includes(r.topicId.toLowerCase()));
        }
        return true;
      });

      if (bp.topicId) {
        const topicTargeted = candidates.filter(
          (r) =>
            r.topicId.toLowerCase().includes(bp.topicId!.toLowerCase()) ||
            r.topic.toLowerCase().includes((bp.topicName || bp.topicId!).toLowerCase())
        );
        if (topicTargeted.length > 0) candidates = topicTargeted;
      }

      if (bp.difficulty && bp.difficulty !== 'Balanced') {
        const diffTarget = normalizeDifficultyBucket(bp.difficulty);
        const diffFiltered = candidates.filter((r) => r.difficulty === diffTarget);
        if (diffFiltered.length >= 2) candidates = diffFiltered;
      }

      if (bp.language === 'te' || bp.language === 'bilingual') {
        const withTe = candidates.filter((r) => Boolean(r.questionTe));
        const withoutTe = candidates.filter((r) => !r.questionTe);
        shuffleInPlace(withTe);
        shuffleInPlace(withoutTe);
        candidates = [...withTe, ...withoutTe];
      } else {
        shuffleInPlace(candidates);
      }

      for (const cand of candidates.slice(0, secShare)) {
        if (selectedVerified.length >= targetVerified) break;
        usedIds.add(cand.id);
        selectedVerified.push(
          formatIndexedPyqToEngineQuestion(cand, {
            sectionName: sec.name,
            marksPerQuestion: sec.marksPerQuestion,
            negativeMarkingPerQuestion: sec.negativeMarking,
          })
        );
      }
    }
  }

  // Step 4: Build compact RAG exemplars (8-12 concise stem/style references, never full DB dump)
  const exemplarCandidates = shuffleInPlace(
    examPool.filter((r) => (subjectSet.size > 0 ? subjectSet.has(r.subjectId) : true))
  ).slice(0, 10);

  const ragExemplars = exemplarCandidates.map((r) => ({
    subject: r.subject,
    topic: r.topic,
    difficulty: r.difficulty,
    stemPreview: r.questionEn.slice(0, 160),
    examStyle: `${r.examName}${r.examYear ? ` (${r.examYear})` : ''}`,
  }));

  return {
    verifiedQuestions: selectedVerified,
    verifiedCount: selectedVerified.length,
    totalArchiveMatched: strictNativePool.length,
    topicWeightage,
    difficultyDistribution: diffCounts,
    ragExemplars,
  };
}

/**
 * Returns topic & subject frequency analytics across our PYQ archive for Admin analytics.
 */
export async function getPyqWeightageReport(examId: string = 'all') {
  const bank = await getIndexedPyqBank();
  const filtered =
    !examId || examId === 'all'
      ? bank
      : bank.filter((r) => r.archiveExamIds.includes(examId) || r.eligibleExams.includes(examId));

  const bySubject: Record<string, number> = {};
  const byTopic: Record<string, { topic: string; subjectId: string; count: number }> = {};
  const byYear: Record<string, number> = {};
  const byDifficulty = { Easy: 0, Moderate: 0, Difficult: 0 };

  for (const r of filtered) {
    bySubject[r.subjectId] = (bySubject[r.subjectId] || 0) + 1;
    const tKey = `${r.subjectId}::${r.topic}`;
    if (!byTopic[tKey]) byTopic[tKey] = { topic: r.topic, subjectId: r.subjectId, count: 0 };
    byTopic[tKey].count += 1;
    if (r.examYear) byYear[r.examYear] = (byYear[r.examYear] || 0) + 1;
    byDifficulty[r.difficulty] += 1;
  }

  const total = filtered.length || 1;
  const topTopics = Object.values(byTopic)
    .sort((a, b) => b.count - a.count)
    .slice(0, 25)
    .map((item) => ({
      ...item,
      percentage: Math.round((item.count / total) * 1000) / 10,
    }));

  return {
    examId,
    totalQuestionsIndexed: filtered.length,
    bySubject,
    byYear,
    byDifficulty,
    topTopics,
  };
}

/**
 * Provides grounded dated Current Affairs context items for AI CA quiz generation
 * so dates, events, and facts never drift or hallucinate.
 */
export function getGroundedCurrentAffairsContext(limit = 12) {
  const list = Array.isArray(INITIAL_CURRENT_AFFAIRS) ? INITIAL_CURRENT_AFFAIRS : [];
  return list.slice(0, limit).map((item: Record<string, unknown>) => {
    const headline =
      typeof item.headline === 'object' && item.headline !== null
        ? (item.headline as Record<string, string>).en
        : String(item.headline || '');
    const summary =
      typeof item.summary === 'object' && item.summary !== null
        ? (item.summary as Record<string, string>).en
        : String(item.summary || '');
    return {
      topic: String(item.topic || 'Current Affairs'),
      eventDate: String(item.eventDate || ''),
      headline: String(headline || '').slice(0, 180),
      summary: String(summary || '').slice(0, 320),
      sourceName: String(item.sourceName || 'Verified Current Affairs'),
    };
  });
}
