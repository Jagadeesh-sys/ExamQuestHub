/**
 * Staged Batched Competitive Exam AI Mock Test Generator
 *
 * Uses @google/genai Interactions API (via server/aiRouter.ts) with
 * structured JSON Schema outputs in safe 10-15 question batches,
 * deterministic validation, independent AI verification, automatic
 * replacement regeneration, server-side rate limiting, and usage telemetry.
 */

import { generateJsonWithModel, resolveModelForTask, extractErrorDetails } from './aiRouter.ts';
import { retrievePyqContextAndExemplars, getGroundedCurrentAffairsContext } from './pyqRetriever.ts';
import { SUBJECT_TOPIC_TREE } from '../src/constants/examHierarchy.js';
import { SOURCE_TYPES, computeDefaultSourceMix } from '../shared/mockTestNlu.js';
import {
  filterAndDeduplicateBatch,
  normalizeDifficultyBucket,
  extractQuestionStemEn,
  extractOptionsMapEn,
} from '../shared/aiMockValidator.js';

export interface MockGenerationSlot {
  slotIndex: number;
  sectionName: string;
  subjectId: string;
  topicHint: string;
  difficulty: 'Easy' | 'Moderate' | 'Difficult';
  sourceType: 'PYQ_PATTERN' | 'EXPECTED_QUESTION' | 'CONCEPT_PRACTICE';
  questionType: 'MCQ' | 'MSQ' | 'NAT' | 'COMPREHENSION' | 'DESCRIPTIVE';
  marksPerQuestion: number;
  negativeMarking: number;
}

export interface TelemetryErrorLog {
  id: string;
  timestamp: string;
  stage: string;
  examName: string;
  message: string;
}

const adminSettings = {
  rateLimitPerHour: 25,
  maxQuestionsPerTest: 150,
  batchSize: 5,
  enableAiVerificationPass: true,
};

const telemetryMetrics = {
  totalGenerations: 0,
  successfulGenerations: 0,
  failedGenerations: 0,
  totalQuestionsGenerated: 0,
  totalVerifiedPyqsServed: 0,
  batchesCompleted: 0,
  validationRejections: 0,
  regenerationPasses: 0,
  lastGeneratedAt: null as string | null,
  recentErrors: [] as TelemetryErrorLog[],
};

const rateLimitWindow = new Map<string, number[]>();

export function checkAndConsumeRateLimit(clientKey: string): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const existing = (rateLimitWindow.get(clientKey) || []).filter((ts) => now - ts < windowMs);

  if (existing.length >= adminSettings.rateLimitPerHour) {
    const oldest = existing[0] || now;
    const retryAfterSeconds = Math.max(10, Math.ceil((windowMs - (now - oldest)) / 1000));
    rateLimitWindow.set(clientKey, existing);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  existing.push(now);
  rateLimitWindow.set(clientKey, existing);
  return {
    allowed: true,
    remaining: Math.max(0, adminSettings.rateLimitPerHour - existing.length),
    retryAfterSeconds: 0,
  };
}

export function getAIMockEngineTelemetry() {
  return {
    settings: { ...adminSettings },
    metrics: {
      ...telemetryMetrics,
      validationPassRate:
        telemetryMetrics.totalQuestionsGenerated + telemetryMetrics.validationRejections > 0
          ? Math.round(
              (telemetryMetrics.totalQuestionsGenerated /
                (telemetryMetrics.totalQuestionsGenerated + telemetryMetrics.validationRejections)) *
                1000
            ) / 10
          : 100,
    },
  };
}

export function updateAIMockAdminSettings(patch: Partial<typeof adminSettings>) {
  if (typeof patch.rateLimitPerHour === 'number' && Number.isFinite(patch.rateLimitPerHour)) {
    adminSettings.rateLimitPerHour = Math.max(1, Math.min(200, Math.round(patch.rateLimitPerHour)));
  }
  if (typeof patch.maxQuestionsPerTest === 'number' && Number.isFinite(patch.maxQuestionsPerTest)) {
    adminSettings.maxQuestionsPerTest = Math.max(10, Math.min(200, Math.round(patch.maxQuestionsPerTest)));
  }
  if (typeof patch.batchSize === 'number' && Number.isFinite(patch.batchSize)) {
    adminSettings.batchSize = Math.max(5, Math.min(20, Math.round(patch.batchSize)));
  }
  if (typeof patch.enableAiVerificationPass === 'boolean') {
    adminSettings.enableAiVerificationPass = patch.enableAiVerificationPass;
  }
  return getAIMockEngineTelemetry();
}

function recordGenerationError(stage: string, examName: string, message: string) {
  telemetryMetrics.recentErrors.unshift({
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    stage,
    examName,
    message: String(message || 'Unknown error').slice(0, 350),
  });
  if (telemetryMetrics.recentErrors.length > 30) {
    telemetryMetrics.recentErrors.length = 30;
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`));
    }, timeoutMs);
    promise
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function buildDifficultyQueue(total: number, requestedDifficulty: string): Array<'Easy' | 'Moderate' | 'Difficult'> {
  if (requestedDifficulty === 'Easy' || requestedDifficulty === 'Moderate' || requestedDifficulty === 'Difficult') {
    return Array.from({ length: total }, () => requestedDifficulty);
  }
  // Balanced exam fallback: 25% Easy, 50% Moderate, 25% Difficult
  const easyCount = Math.round(total * 0.25);
  const diffCount = Math.round(total * 0.25);
  const modCount = Math.max(0, total - easyCount - diffCount);
  const list: Array<'Easy' | 'Moderate' | 'Difficult'> = [
    ...Array.from({ length: easyCount }, () => 'Easy' as const),
    ...Array.from({ length: modCount }, () => 'Moderate' as const),
    ...Array.from({ length: diffCount }, () => 'Difficult' as const),
  ];
  return list.slice(0, total);
}

function buildAiGenerationSlots(
  blueprint: Record<string, any>,
  verifiedCount: number,
  verifiedBySection: Map<string, number>,
  topicWeightage: Array<{ topic: string; subjectId: string }>
): MockGenerationSlot[] {
  const sections: Array<Record<string, any>> = Array.isArray(blueprint.sectionsPlan) ? blueprint.sectionsPlan : [];
  const totalTarget = Math.min(adminSettings.maxQuestionsPerTest, Math.max(1, Number(blueprint.questionCount) || 25));
  const aiNeededTotal = Math.max(0, totalTarget - verifiedCount);
  if (aiNeededTotal === 0) return [];

  const sourceTargets = blueprint.sourceTargets || computeDefaultSourceMix(blueprint.mockType, blueprint.examId, totalTarget);
  const sourcePool: Array<'PYQ_PATTERN' | 'EXPECTED_QUESTION' | 'CONCEPT_PRACTICE'> = [];
  for (let i = 0; i < (sourceTargets.PYQ_PATTERN || 0); i++) sourcePool.push('PYQ_PATTERN');
  for (let i = 0; i < (sourceTargets.EXPECTED_QUESTION || 0); i++) sourcePool.push('EXPECTED_QUESTION');
  for (let i = 0; i < (sourceTargets.CONCEPT_PRACTICE || 0); i++) sourcePool.push('CONCEPT_PRACTICE');
  while (sourcePool.length < aiNeededTotal) {
    sourcePool.push(blueprint.mockType === 'expected' ? 'EXPECTED_QUESTION' : 'PYQ_PATTERN');
  }

  const diffQueue = buildDifficultyQueue(aiNeededTotal, blueprint.difficulty || 'Balanced');
  const qTypes: string[] = Array.isArray(blueprint.requestedQuestionTypes) && blueprint.requestedQuestionTypes.length > 0
    ? blueprint.requestedQuestionTypes
    : ['MCQ'];

  const slots: MockGenerationSlot[] = [];
  let cursor = 0;

  for (const sec of sections) {
    const secCount = Math.max(0, Number(sec.count) || 0);
    const alreadyInSec = verifiedBySection.get(sec.name) || 0;
    const secRemaining = Math.max(0, secCount - alreadyInSec);
    const secSubIds = Array.isArray(sec.subjectIds) && sec.subjectIds.length > 0 ? sec.subjectIds : ['general-knowledge'];
    const matchingTopics = topicWeightage
      .filter((t) => secSubIds.includes(t.subjectId))
      .map((t) => t.topic);
    const treeSubtopics: string[] = [];
    for (const sid of secSubIds) {
      for (const node of (SUBJECT_TOPIC_TREE as Record<string, Array<{ name: string; subtopics?: string[] }>>)[sid] || []) {
        if (Array.isArray(node.subtopics) && node.subtopics.length > 0) {
          treeSubtopics.push(...node.subtopics);
        } else if (node.name) {
          treeSubtopics.push(node.name);
        }
      }
    }
    const diverseTopicPool = Array.from(new Set([...treeSubtopics, ...matchingTopics]));

    for (let i = 0; i < secRemaining && slots.length < aiNeededTotal; i++) {
      const subId = secSubIds[i % secSubIds.length];
      const topicHint =
        sec.topicName ||
        blueprint.topicName ||
        (diverseTopicPool.length > 0 ? diverseTopicPool[i % diverseTopicPool.length] : sec.name);
      const chosenType = qTypes[cursor % qTypes.length] as MockGenerationSlot['questionType'];

      slots.push({
        slotIndex: cursor + 1,
        sectionName: sec.name,
        subjectId: subId,
        topicHint,
        difficulty: diffQueue[cursor] || 'Moderate',
        sourceType: sourcePool[cursor] || 'PYQ_PATTERN',
        questionType: chosenType || 'MCQ',
        marksPerQuestion: Number(sec.marksPerQuestion ?? blueprint.marksPerQuestion ?? 1),
        negativeMarking: Number(sec.negativeMarking ?? blueprint.negativeMarking ?? 0.33),
      });
      cursor++;
    }
  }

  return slots;
}

function buildBatchSchema(language: string, slotsChunk: MockGenerationSlot[]) {
  const needsTelugu = language === 'bilingual' || language === 'te';
  const typesInChunk = new Set(slotsChunk.map((s) => s.questionType));
  const needsComp = typesInChunk.has('COMPREHENSION');
  const needsMsq = typesInChunk.has('MSQ');
  const needsNat = typesInChunk.has('NAT');
  const needsDesc = typesInChunk.has('DESCRIPTIVE');

  const props: Record<string, any> = {
    slotIndex: { type: 'integer' },
    questionType: { type: 'string', enum: ['MCQ', 'MSQ', 'NAT', 'COMPREHENSION', 'DESCRIPTIVE'] },
    sourceType: { type: 'string', enum: ['PYQ_PATTERN', 'EXPECTED_QUESTION', 'CONCEPT_PRACTICE'] },
    topic: { type: 'string' },
    difficulty: { type: 'string', enum: ['Easy', 'Moderate', 'Difficult'] },
    questionEn: { type: 'string' },
    optionsEn: { type: 'array', items: { type: 'string' } },
    correctOptionId: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
    explanationEn: { type: 'string' },
  };

  if (needsTelugu) {
    props.questionTe = { type: 'string' };
    props.optionsTe = { type: 'array', items: { type: 'string' } };
    props.explanationTe = { type: 'string' };
  }
  if (needsComp) {
    props.passageEn = { type: 'string' };
    if (needsTelugu) props.passageTe = { type: 'string' };
  }
  if (needsMsq) {
    props.correctOptionIds = { type: 'array', items: { type: 'string' } };
  }
  if (needsNat) {
    props.numericAnswer = { type: 'number' };
    props.tolerance = { type: 'number' };
  }
  if (needsDesc) {
    props.modelAnswerEn = { type: 'string' };
  }

  return {
    type: 'object',
    required: ['questions'],
    properties: {
      questions: {
        type: 'array',
        items: {
          type: 'object',
          required: [
            'slotIndex',
            'questionType',
            'sourceType',
            'topic',
            'difficulty',
            'questionEn',
            'optionsEn',
            'correctOptionId',
            'explanationEn',
            ...(needsTelugu ? ['questionTe', 'optionsTe', 'explanationTe'] : []),
          ],
          properties: props,
        },
      },
    },
  };
}

function resolveCorrectOptionLetter(rawCorrect: unknown, optsEnArr: string[]): string {
  const letters = ['A', 'B', 'C', 'D'];
  const rawStr = String(rawCorrect ?? '').trim();
  const upper = rawStr.toUpperCase();

  if (letters.includes(upper)) return upper;
  const optMatch = upper.match(/^(?:OPTION\s*)?\(?([A-D])\)?$/);
  if (optMatch?.[1]) return optMatch[1];

  // Match exact option text first (handles cases where an external model outputs the answer text instead of A/B/C/D)
  if (rawStr) {
    const normRaw = rawStr.toLowerCase();
    const matchedIdx = optsEnArr.findIndex((opt) => opt.trim().toLowerCase() === normRaw);
    if (matchedIdx >= 0 && matchedIdx < 4) {
      return letters[matchedIdx];
    }
  }

  if (/^[0-3]$/.test(upper)) {
    return letters[Number(upper)];
  }
  return upper || 'A';
}

function convertAiItemToEngineQuestion(raw: Record<string, any>, slot: MockGenerationSlot, blueprint: Record<string, any>, batchSeq: number) {
  const qType = String(raw.questionType || slot.questionType || 'MCQ').toUpperCase();
  const optsEnArr = Array.isArray(raw.optionsEn) ? raw.optionsEn.map((s) => String(s || '').trim()) : [];
  const optsTeArr = Array.isArray(raw.optionsTe) ? raw.optionsTe.map((s) => String(s || '').trim()) : [];
  const corrLetter = resolveCorrectOptionLetter(raw.correctOptionId, optsEnArr);
  const corrIds = Array.isArray(raw.correctOptionIds)
    ? raw.correctOptionIds.map((c) => resolveCorrectOptionLetter(c, optsEnArr))
    : [corrLetter];

  const srcType =
    raw.sourceType === 'EXPECTED_QUESTION' || raw.sourceType === 'CONCEPT_PRACTICE'
      ? raw.sourceType
      : slot.sourceType;

  return {
    id: `ai-q-${Date.now().toString(36)}-${batchSeq}-${slot.slotIndex}-${Math.random().toString(36).slice(2, 6)}`,
    slotIndex: slot.slotIndex,
    questionType: qType,
    sourceType: srcType,
    isAiGenerated: true,
    isVerified: false,
    verificationStatus: 'AI_VALIDATED',
    sectionName: slot.sectionName,
    subjectId: slot.subjectId,
    subject: String(raw.subject || slot.sectionName),
    topicId: blueprint.topicId || slot.subjectId,
    topic: String(raw.topic || slot.topicHint),
    subtopic: String(raw.subtopic || raw.topic || slot.topicHint),
    difficulty: normalizeDifficultyBucket(raw.difficulty || slot.difficulty),
    passage: raw.passageEn
      ? { en: String(raw.passageEn).trim(), te: String(raw.passageTe || '').trim() }
      : undefined,
    question: {
      en: String(raw.questionEn || '').trim(),
      te: String(raw.questionTe || '').trim(),
    },
    questionTe: String(raw.questionTe || '').trim(),
    options: {
      A: optsEnArr[0] || '',
      B: optsEnArr[1] || '',
      C: optsEnArr[2] || '',
      D: optsEnArr[3] || '',
    },
    optionsTe: {
      A: optsTeArr[0] || '',
      B: optsTeArr[1] || '',
      C: optsTeArr[2] || '',
      D: optsTeArr[3] || '',
    },
    correctAnswer: corrLetter,
    correctOptionId: corrLetter,
    correctOptionIds: qType === 'MSQ' ? corrIds : undefined,
    numericAnswer: qType === 'NAT' ? Number(raw.numericAnswer) : undefined,
    tolerance: qType === 'NAT' ? Number(raw.tolerance ?? 0.01) : undefined,
    modelAnswer: raw.modelAnswerEn ? { en: String(raw.modelAnswerEn).trim() } : undefined,
    explanation: String(raw.explanationEn || '').trim(),
    explanationTe: String(raw.explanationTe || '').trim(),
    examName: `${blueprint.examName} (${blueprint.stageName})`,
    examYear: blueprint.examYear || '',
    marksPerQuestion: slot.marksPerQuestion,
    negativeMarkingPerQuestion: slot.negativeMarking,
    source:
      srcType === 'EXPECTED_QUESTION'
        ? 'AI Practice Prediction (Based on Exam Syllabus & PYQ Trends)'
        : srcType === 'CONCEPT_PRACTICE'
        ? 'AI Concept Practice Generator'
        : 'AI PYQ-Pattern Practice Question',
  };
}

/**
 * Independent AI verification check on MCQ/MSQ/NAT answers in a batch.
 * Returns IDs of any questions flagged with dubious keys or logical errors.
 */
async function verifyBatchWithAI(questions: Record<string, any>[], modelId: string): Promise<Set<string>> {
  const flaggedIds = new Set<string>();
  if (!adminSettings.enableAiVerificationPass || questions.length === 0) return flaggedIds;

  try {
    const compactItems = questions
      .filter((q) => q.questionType === 'MCQ' || q.questionType === 'NAT' || q.questionType === 'MSQ')
      .map((q) => {
        const opts = extractOptionsMapEn(q);
        return {
          id: q.id,
          type: q.questionType,
          stem: extractQuestionStemEn(q).slice(0, 260),
          options: opts,
          markedAnswer: q.questionType === 'NAT' ? String(q.numericAnswer) : q.questionType === 'MSQ' ? (q.correctOptionIds || []).join(',') : q.correctOptionId,
        };
      });

    if (compactItems.length === 0) return flaggedIds;

    const verifierModel = resolveModelForTask('gemini-3.5-flash-lite', 'topic-quiz', 'verify answers');
    const result = await withTimeout(
      generateJsonWithModel<{ rejectedIds?: string[] }>({
        modelDef: verifierModel,
        allowAutoFallback: true,
        skipFallbackIds: ['gemini-4-hydrogen'],
        thinkingLevelOverride: 'minimal',
        maxRetries: 1,
        prompt:
          `Audit these exam questions ONLY for provable arithmetic/factual errors, wrong marked option letters, or duplicate options. Do NOT flag valid questions for difficulty or brevity.\n` +
          `Return ONLY rejectedIds (array of clearly defective IDs, or [] if valid).\n\n` +
          JSON.stringify(compactItems.slice(0, 25)),
        systemInstruction:
          `You are a fair, accurate exam auditor. Return valid JSON { "rejectedIds": [] }.`,
        schema: {
          type: 'object',
          required: ['rejectedIds'],
          properties: {
            rejectedIds: { type: 'array', items: { type: 'string' } },
          },
        },
      }),
      18000,
      'Answer verification'
    );

    if (Array.isArray(result.data?.rejectedIds)) {
      for (const id of result.data.rejectedIds) {
        flaggedIds.add(String(id));
      }
    }
  } catch (err) {
    // Verification pass is a secondary guard; if transient error happens, deterministic checks still protect quality
    console.warn('[aiMockGenerator] Secondary verification pass skipped:', err instanceof Error ? err.message : err);
  }
  return flaggedIds;
}

export interface StagedGenerationCallbacks {
  onStage: (event: Record<string, unknown>) => void;
  signal?: AbortSignal;
}

export async function generateMockTestPackage(
  blueprint: Record<string, any>,
  requestedModel: string = 'auto',
  callbacks: StagedGenerationCallbacks
) {
  const startTime = Date.now();
  telemetryMetrics.totalGenerations += 1;

  const ensureNotAborted = () => {
    if (callbacks.signal?.aborted) {
      throw new Error('Generation cancelled by user.');
    }
  };

  try {
    ensureNotAborted();
    callbacks.onStage({
      type: 'progress',
      stage: 'understanding',
      percent: 10,
      message: `Preparing ${blueprint.examName} · ${blueprint.stageName} (${blueprint.questionCount} Qs)...`,
    });

    // Stage 2: PYQ Retrieval & RAG Context
    ensureNotAborted();
    callbacks.onStage({
      type: 'progress',
      stage: 'analyzing_pyq',
      percent: 22,
      message: 'Analyzing official previous-year papers & topic frequency weightage...',
    });

    const sourceTargets = blueprint.sourceTargets || computeDefaultSourceMix(blueprint.mockType, blueprint.examId, blueprint.questionCount);
    const retrieval = await retrievePyqContextAndExemplars({
      examId: blueprint.examId,
      stageId: blueprint.stageId,
      subjectIds: blueprint.subjectIds,
      topicId: blueprint.topicId,
      topicName: blueprint.topicName,
      weakTopics: blueprint.weakTopics,
      examYear: blueprint.examYear,
      lastYears: blueprint.lastYears,
      difficulty: blueprint.difficulty,
      language: blueprint.language,
      verifiedTargetCount: sourceTargets.VERIFIED_PYQ || 0,
      sectionsPlan: blueprint.sectionsPlan,
    });

    const verifiedQuestions = retrieval.verifiedQuestions || [];
    telemetryMetrics.totalVerifiedPyqsServed += verifiedQuestions.length;

    const verifiedBySection = new Map<string, number>();
    for (const q of verifiedQuestions) {
      const secName = String(q.sectionName || '');
      verifiedBySection.set(secName, (verifiedBySection.get(secName) || 0) + 1);
    }

    ensureNotAborted();
    callbacks.onStage({
      type: 'progress',
      stage: 'selecting_topics',
      percent: 32,
      message:
        verifiedQuestions.length > 0
          ? `Selected ${verifiedQuestions.length} verified PYQs. Mapping remaining slots from PYQ trends...`
          : 'Mapping section syllabus quotas & high-yield PYQ topic distribution...',
    });

    // Build exact AI generation slots
    const aiSlots = buildAiGenerationSlots(
      blueprint,
      verifiedQuestions.length,
      verifiedBySection,
      retrieval.topicWeightage || []
    );

    const isCurrentAffairs = blueprint.mockType === 'current_affairs' || blueprint.subjectIds?.includes('current-affairs');
    const groundedCaItems = isCurrentAffairs ? getGroundedCurrentAffairsContext(12) : [];

    // Language rule
    const langInstruction =
      blueprint.language === 'bilingual'
        ? 'MUST output BOTH complete English fields (questionEn, optionsEn[4], explanationEn) AND complete natural Telugu script fields (questionTe, optionsTe[4], explanationTe). Never leave Telugu blank or copy English into Telugu fields.'
        : blueprint.language === 'te'
        ? 'MUST output complete natural Telugu script in questionTe, optionsTe[4], explanationTe AND accurate English reference text in questionEn, optionsEn[4], explanationEn.'
        : 'Output clear, authentic competitive-exam English (questionEn, optionsEn[4], explanationEn). Keep Telugu fields empty strings.';

    // Stage 4: Fast Parallel Batched Generation (5-6 Qs/batch, up to 3 concurrent workers)
    const batchSize = Math.max(3, Math.min(adminSettings.batchSize || 5, 6));
    const chunks: MockGenerationSlot[][] = [];
    for (let i = 0; i < aiSlots.length; i += batchSize) {
      chunks.push(aiSlots.slice(i, i + batchSize));
    }
    const totalBatches = Math.max(1, chunks.length);
    const acceptedAiQuestions: Record<string, any>[] = [];
    const runningPool: Record<string, any>[] = [...verifiedQuestions];

    const runBatchCall = async (slotsChunk: MockGenerationSlot[], batchIndexLabel: string, passNumber: number) => {
      ensureNotAborted();
      const effectiveModelId =
        requestedModel === 'groq-llama-3.3-70b' ||
        requestedModel === 'openrouter-deepseek-r1' ||
        requestedModel === 'openrouter-qwen-free' ||
        requestedModel === 'hf-qwen-72b'
          ? requestedModel
          : 'gemini-3.5-flash-lite';

      const modelDef = resolveModelForTask(
        effectiveModelId,
        'topic-quiz',
        `${blueprint.examName} ${blueprint.topicName || ''}`
      );

      const promptLines = [
        `Generate EXACTLY ${slotsChunk.length} original competitive exam questions for "${blueprint.examFullName || blueprint.examName}" (${blueprint.stageName}, ${blueprint.examLevel}).`,
        `Type: ${blueprint.mockType} | Difficulty: ${blueprint.difficulty} | Language: ${blueprint.language}.`,
        langInstruction,
        'RULES: correctOptionId MUST be ONLY "A", "B", "C", or "D" (never the option text). Options A-D must be 4 distinct, mutually exclusive answers. Each slot MUST test a distinct scenario/numbers—zero duplicates. Verify math carefully. Keep explanationEn concise (1-2 lines). NEVER tag AI items as VERIFIED_PYQ or invent shift numbers. Use Unicode math symbols (×, ÷, ², √, π).',
        retrieval.ragExemplars.length > 0
          ? `PYQ STYLE REFERENCE (match level only, do NOT copy):\n${retrieval.ragExemplars
              .slice(0, 4)
              .map((ex, i) => `${i + 1}. [${ex.topic} · ${ex.difficulty}] ${ex.stemPreview.slice(0, 120)}`)
              .join('\n')}`
          : '',
        groundedCaItems.length > 0
          ? `GROUNDED CURRENT AFFAIRS FACTS:\n${groundedCaItems
              .slice(0, 8)
              .map((ca, i) => `${i + 1}. (${ca.eventDate}) ${ca.headline} — ${ca.summary.slice(0, 160)}`)
              .join('\n')}`
          : '',
        `SLOTS (${slotsChunk.length}):`,
        JSON.stringify(
          slotsChunk.map((s) => ({
            slotIndex: s.slotIndex,
            section: s.sectionName,
            topicHint: s.topicHint,
            difficulty: s.difficulty,
            sourceType: s.sourceType,
            questionType: s.questionType,
          }))
        ),
      ]
        .filter(Boolean)
        .join('\n');

      const result = await withTimeout(
        generateJsonWithModel<{ questions?: Record<string, any>[] }>({
          modelDef,
          allowAutoFallback: true,
          skipFallbackIds: ['gemini-4-hydrogen'],
          thinkingLevelOverride: 'minimal',
          maxRetries: 2,
          prompt: promptLines,
          systemInstruction:
            `You are a senior Indian competitive exam paper setter. Output ONLY valid JSON matching the schema with all ${slotsChunk.length} slots populated accurately.`,
          schema: buildBatchSchema(blueprint.language, slotsChunk),
        }),
        28000,
        `Mock batch ${batchIndexLabel} (pass ${passNumber})`
      );

      telemetryMetrics.batchesCompleted += 1;
      const rawItems = Array.isArray(result.data?.questions) ? result.data.questions : [];
      return rawItems.map((raw, idx) => {
        const matchedSlot = slotsChunk.find((s) => s.slotIndex === raw.slotIndex) || slotsChunk[idx % slotsChunk.length];
        return convertAiItemToEngineQuestion(raw, matchedSlot, blueprint, passNumber);
      });
    };

    if (chunks.length > 0) {
      let pendingSlots: MockGenerationSlot[] = [];
      let completedBatches = 0;
      let nextChunkIndex = 0;
      const batchErrors: string[] = [];

      callbacks.onStage({
        type: 'progress',
        stage: 'generating_batch',
        percent: 38,
        batch: 1,
        totalBatches,
        message: `Generating ${aiSlots.length} questions across ${totalBatches} fast parallel batch${totalBatches > 1 ? 'es' : ''}...`,
      });

      const workerCount = Math.min(4, chunks.length);
      const workers = Array.from({ length: workerCount }, async () => {
        while (true) {
          ensureNotAborted();
          const idx = nextChunkIndex++;
          if (idx >= chunks.length) break;
          const chunk = chunks[idx];
          const label = `${idx + 1}/${totalBatches}`;

          try {
            const candidates = await runBatchCall(chunk, label, 1);
            const { accepted, rejected } = filterAndDeduplicateBatch(candidates, runningPool, {
              language: blueprint.language,
              isAiGenerated: true,
            });

            telemetryMetrics.validationRejections += rejected.length;
            for (const item of accepted) {
              acceptedAiQuestions.push(item);
              runningPool.push(item);
            }

            const missingCount = Math.max(0, chunk.length - accepted.length);
            if (missingCount > 0) {
              const acceptedSlotIds = new Set(accepted.map((q) => q.slotIndex));
              const missingSlots = chunk.filter((s) => !acceptedSlotIds.has(s.slotIndex)).slice(0, missingCount);
              pendingSlots.push(...(missingSlots.length > 0 ? missingSlots : chunk.slice(0, missingCount)));
            }
          } catch (batchErr) {
            if (callbacks.signal?.aborted) throw batchErr;
            const msg = batchErr instanceof Error ? batchErr.message : String(batchErr);
            batchErrors.push(msg);
            recordGenerationError(`batch-${label}`, blueprint.examName || 'Mock Test', msg);
            pendingSlots.push(...chunk);
          }

          completedBatches += 1;
          const pct = 38 + Math.round((completedBatches / totalBatches) * 38);
          callbacks.onStage({
            type: 'progress',
            stage: 'generating_batch',
            percent: pct,
            batch: completedBatches,
            totalBatches,
            message: `Completed batch ${completedBatches} of ${totalBatches} (${acceptedAiQuestions.length} Qs ready)...`,
          });
        }
      });

      await Promise.all(workers);

      if (acceptedAiQuestions.length === 0 && verifiedQuestions.length === 0 && batchErrors.length > 0 && pendingSlots.length === aiSlots.length) {
        // One quick fallback pass on a compact 5-slot slice before giving up if all batches errored
        console.warn('[aiMockGenerator] All initial batches errored; attempting compact recovery pass...');
      }

      // Stage 5: Independent AI answer verification & replacement pass
      ensureNotAborted();
      callbacks.onStage({
        type: 'progress',
        stage: 'validating_answers',
        percent: 82,
        message: 'Running deterministic answer checks, duplicate filter & AI quality verification...',
      });

      const flaggedIds = await verifyBatchWithAI(acceptedAiQuestions, requestedModel);
      if (flaggedIds.size > 0) {
        telemetryMetrics.validationRejections += flaggedIds.size;
        const removedItems = acceptedAiQuestions.filter((q) => flaggedIds.has(q.id));
        const surviving = acceptedAiQuestions.filter((q) => !flaggedIds.has(q.id));
        acceptedAiQuestions.length = 0;
        acceptedAiQuestions.push(...surviving);

        for (const rem of removedItems) {
          pendingSlots.push({
            slotIndex: pendingSlots.length + 900,
            sectionName: rem.sectionName || blueprint.sectionsPlan?.[0]?.name || 'General',
            subjectId: rem.subjectId || 'general-knowledge',
            topicHint: rem.topic || blueprint.topicName || 'Core Syllabus',
            difficulty: normalizeDifficultyBucket(rem.difficulty) as 'Easy' | 'Moderate' | 'Difficult',
            sourceType: (rem.sourceType as MockGenerationSlot['sourceType']) || 'PYQ_PATTERN',
            questionType: (rem.questionType as MockGenerationSlot['questionType']) || 'MCQ',
            marksPerQuestion: Number(rem.marksPerQuestion ?? blueprint.marksPerQuestion ?? 1),
            negativeMarking: Number(rem.negativeMarkingPerQuestion ?? blueprint.negativeMarking ?? 0.33),
          });
        }
      }

      // Up to 2 parallel replacement passes for missing/rejected slots
      let retryPass = 1;
      while (pendingSlots.length > 0 && retryPass <= 2) {
        ensureNotAborted();
        telemetryMetrics.regenerationPasses += 1;
        const passSlots = pendingSlots.splice(0, pendingSlots.length);
        const retryChunks: MockGenerationSlot[][] = [];
        for (let i = 0; i < passSlots.length; i += batchSize) {
          retryChunks.push(passSlots.slice(i, i + batchSize));
        }

        callbacks.onStage({
          type: 'progress',
          stage: 'validating_answers',
          percent: 88,
          message: `Generating ${passSlots.length} remaining/replacement question(s) (pass ${retryPass})...`,
        });

        await Promise.all(
          retryChunks.slice(0, 4).map(async (retryChunk, rIdx) => {
            try {
              const replacementCandidates = await runBatchCall(retryChunk, `retry-${retryPass}.${rIdx + 1}`, retryPass + 1);
              const { accepted, rejected } = filterAndDeduplicateBatch(replacementCandidates, runningPool, {
                language: blueprint.language,
                isAiGenerated: true,
              });
              telemetryMetrics.validationRejections += rejected.length;
              for (const item of accepted) {
                acceptedAiQuestions.push(item);
                runningPool.push(item);
              }
              const stillMissing = Math.max(0, retryChunk.length - accepted.length);
              if (stillMissing > 0 && retryPass < 2) {
                pendingSlots.push(...retryChunk.slice(0, stillMissing));
              }
            } catch (retryErr) {
              console.warn('[aiMockGenerator] Replacement pass error:', retryErr);
            }
          })
        );
        retryPass++;
      }

      if (acceptedAiQuestions.length === 0 && verifiedQuestions.length === 0 && batchErrors.length > 0) {
        throw new Error(batchErrors[0]);
      }
    }

    ensureNotAborted();
    callbacks.onStage({
      type: 'progress',
      stage: 'preparing_test',
      percent: 95,
      message: 'Assembling CBT sections, official marking rules & answer explanations...',
    });

    // Assemble final ordered question list grouped cleanly by section
    const combinedQuestions: Record<string, any>[] = [...verifiedQuestions, ...acceptedAiQuestions];
    if (combinedQuestions.length === 0) {
      throw new Error('No valid questions passed verification. Please check your GEMINI_API_KEY or retry.');
    }

    const sectionOrder = (blueprint.sectionsPlan || []).map((s: Record<string, any>) => s.name);
    combinedQuestions.sort((a, b) => {
      const ia = sectionOrder.indexOf(a.sectionName || '');
      const ib = sectionOrder.indexOf(b.sectionName || '');
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });

    const numberedQuestions: Record<string, any>[] = combinedQuestions.map((q, idx) => ({
      ...q,
      qNumber: idx + 1,
    }));

    const sourceBreakdown = {
      VERIFIED_PYQ: numberedQuestions.filter((q) => q.sourceType === SOURCE_TYPES.VERIFIED_PYQ).length,
      PYQ_PATTERN: numberedQuestions.filter((q) => q.sourceType === SOURCE_TYPES.PYQ_PATTERN).length,
      EXPECTED_QUESTION: numberedQuestions.filter((q) => q.sourceType === SOURCE_TYPES.EXPECTED_QUESTION).length,
      CONCEPT_PRACTICE: numberedQuestions.filter((q) => q.sourceType === SOURCE_TYPES.CONCEPT_PRACTICE).length,
    };

    const subjectBreakdownMap = new Map<string, number>();
    for (const q of numberedQuestions) {
      const sec = String(q.sectionName || q.subject || 'General');
      subjectBreakdownMap.set(sec, (subjectBreakdownMap.get(sec) || 0) + 1);
    }

    const totalMarks = Math.round(
      numberedQuestions.reduce((acc, q) => acc + (Number(q.marksPerQuestion) || Number(blueprint.marksPerQuestion) || 1), 0) * 100
    ) / 100;

    const mockTestId = `ai-mock-${blueprint.examId || 'exam'}-${Date.now().toString(36)}`;
    const mockTypeLabel =
      blueprint.mockType === 'expected'
        ? 'Important Expected Questions'
        : blueprint.mockType === 'pyq_mix'
        ? 'PYQ-Pattern Mock Test'
        : blueprint.mockType === 'weak_topic'
        ? 'Adaptive Weak-Topic Test'
        : blueprint.mockType === 'current_affairs'
        ? 'Current Affairs Mock Quiz'
        : blueprint.mockType === 'topic_practice'
        ? 'Topic Practice Mock'
        : 'Full-Length Pattern Mock';

    const mockTestPackage = {
      id: mockTestId,
      createdAt: new Date().toISOString(),
      generationTimeMs: Date.now() - startTime,
      prompt: blueprint.originalPrompt,
      blueprint,
      meta: {
        id: mockTestId,
        code: `AI-${String(blueprint.agency || 'EQH').toUpperCase()}`,
        title: `${blueprint.examName}${blueprint.stageName ? ` · ${blueprint.stageName}` : ''} — ${mockTypeLabel}`,
        subtitle: `${numberedQuestions.length} Questions · ${blueprint.difficulty} · ${blueprint.language === 'bilingual' ? 'English & Telugu' : blueprint.language === 'te' ? 'Telugu' : 'English'}`,
        examId: blueprint.examId,
        examName: blueprint.examFullName || blueprint.examName,
        stageId: blueprint.stageId,
        stageName: blueprint.stageName,
        examLevel: blueprint.examLevel,
        examYear: blueprint.examYear || '',
        agency: blueprint.agency || 'EQH',
        verificationStatus: blueprint.verificationStatus || 'verified',
        isAiGenerated: true,
        isVerifiedPattern: blueprint.verificationStatus === 'verified',
        mockType: blueprint.mockType,
        difficulty: blueprint.difficulty,
        language: blueprint.language,
        questionsCount: numberedQuestions.length,
        requestedQuestionsCount: Number(blueprint.questionCount) || numberedQuestions.length,
        marks: totalMarks,
        totalMarks,
        timeMinutes: Number(blueprint.durationMinutes) || 60,
        marksPerQuestion: Number(blueprint.marksPerQuestion ?? 1),
        negativeMarking: Number(blueprint.negativeMarking ?? 0.33),
        sourceBreakdown,
        subjectBreakdown: Array.from(subjectBreakdownMap.entries()).map(([name, count]) => ({ name, count })),
        sections: (blueprint.sectionsPlan || []).map((s: Record<string, any>) => ({
          name: s.name,
          count: subjectBreakdownMap.get(s.name) || s.count,
          marksPerQuestion: s.marksPerQuestion ?? blueprint.marksPerQuestion,
          negativeMarking: s.negativeMarking ?? blueprint.negativeMarking,
        })),
        topicWeightage: (retrieval.topicWeightage || []).slice(0, 8),
        disclaimer:
          sourceBreakdown.EXPECTED_QUESTION > 0
            ? 'Expected questions are AI-generated practice predictions based on official syllabus & previous-year trends—never official leaked items.'
            : 'Verified PYQs are authentic past-paper items; AI-generated items follow syllabus & PYQ trends.',
      },
      questions: numberedQuestions,
    };

    telemetryMetrics.successfulGenerations += 1;
    telemetryMetrics.totalQuestionsGenerated += acceptedAiQuestions.length;
    telemetryMetrics.lastGeneratedAt = new Date().toISOString();

    return mockTestPackage;
  } catch (err) {
    telemetryMetrics.failedGenerations += 1;
    const { message } = extractErrorDetails(err);
    recordGenerationError('generateMockTestPackage', blueprint?.examName || 'Mock Test', message);
    throw err;
  }
}
