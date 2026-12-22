/**
 * Full-Length Mock Test JSON Parser, Normalizer & Validator.
 * Supports single test objects, arrays of tests (bulk upload), and wrapped
 * { mockTests: [...] } / { tests: [...] } payloads across all competitive exams.
 */

import { sanitizeMediaUrl, stripDangerousKeys } from './security.js';

export const EXAM_CATEGORIES = [
  { id: 'rrb', label: 'RRB / Railways', short: 'RRB', agency: 'RRB', keywords: ['rrb', 'railway', 'ntpc', 'group d', 'alp', 'rpf', 'je'] },
  { id: 'ssc', label: 'SSC', short: 'SSC', agency: 'SSC', keywords: ['ssc', 'cgl', 'chsl', 'mts', 'gd', 'cpo', 'stenographer'] },
  { id: 'appsc', label: 'APPSC', short: 'APPSC', agency: 'APPSC', keywords: ['appsc', 'andhra pradesh', 'appsc group'] },
  { id: 'tgpsc', label: 'TGPSC / TSPSC', short: 'TGPSC', agency: 'TGPSC', keywords: ['tgpsc', 'tspsc', 'telangana'] },
  { id: 'upsc', label: 'UPSC', short: 'UPSC', agency: 'UPSC', keywords: ['upsc', 'ias', 'civil services', 'cds', 'nda', 'capf', 'epfo'] },
  { id: 'banking', label: 'Banking (IBPS / SBI / RBI)', short: 'Banking', agency: 'BANK', keywords: ['ibps', 'sbi', 'rbi', 'nabard', 'banking', 'po', 'clerk'] },
  { id: 'police', label: 'Police / Constable / SI', short: 'Police', agency: 'POLICE', keywords: ['police', 'constable', 'sub inspector', 'si ', 'appolice', 'tspolice'] },
  { id: 'defence', label: 'Defence', short: 'Defence', agency: 'DEF', keywords: ['defence', 'army', 'navy', 'airforce', 'afcat', 'agniveer'] },
  { id: 'teaching', label: 'Teaching (TET / DSC / CTET)', short: 'Teaching', agency: 'EDU', keywords: ['tet', 'ctet', 'dsc', 'trt', 'kvs', 'nvs', 'teaching'] },
  { id: 'state-psc', label: 'Other State PSC', short: 'State PSC', agency: 'PSC', keywords: ['psc', 'bpsc', 'uppsc', 'mppsc', 'tnpsc', 'kpsc', 'wbpsc'] },
  { id: 'other', label: 'Other Competitive Exams', short: 'Other', agency: 'EXAM', keywords: [] }
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const MAX_JSON_QUESTIONS = 400;

export function detectExamCategory(examName = '', explicitCategory = '') {
  const explicitClean = String(explicitCategory || '').trim().toLowerCase();
  if (explicitClean) {
    const exact = EXAM_CATEGORIES.find(
      (c) =>
        c.id === explicitClean ||
        c.short.toLowerCase() === explicitClean ||
        c.label.toLowerCase() === explicitClean
    );
    if (exact) return exact;
  }

  const hay = `${examName} ${explicitCategory}`.toLowerCase();
  for (const cat of EXAM_CATEGORIES) {
    if (
      cat.keywords.some((kw) => {
        const cleanKw = kw.trim();
        if (!cleanKw) return false;
        const escaped = cleanKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(hay);
      })
    ) {
      return cat;
    }
  }
  return EXAM_CATEGORIES[EXAM_CATEGORIES.length - 1];
}

export function getExamCategoryById(id) {
  return EXAM_CATEGORIES.find((c) => c.id === String(id || '').toLowerCase()) || EXAM_CATEGORIES[EXAM_CATEGORIES.length - 1];
}

export function parseMarkingNumber(val, fallback = 0) {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.abs(val);
  }
  const str = String(val ?? '').trim();
  if (!str) return fallback;
  const fractionMatch = str.match(/(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (fractionMatch) {
    const num = Number(fractionMatch[1]);
    const den = Number(fractionMatch[2]);
    if (den > 0 && Number.isFinite(num / den)) {
      return Number(Math.abs(num / den).toFixed(4));
    }
  }
  const numMatch = str.match(/-?\d+(?:\.\d+)?/);
  if (numMatch) {
    return Math.abs(Number(numMatch[0]));
  }
  return fallback;
}

function normalizeText(value) {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (value && typeof value === 'object') {
    if (typeof value.en === 'string') return value.en.trim();
    if (typeof value.text === 'string') return value.text.trim();
    if (typeof value.te === 'string') return value.te.trim();
  }
  return '';
}

function normalizeTeluguText(value) {
  if (value && typeof value === 'object' && typeof value.te === 'string') {
    return value.te.trim();
  }
  return '';
}

function normalizeQuestionSignature(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractOptions(rawOptions) {
  const en = { A: '', B: '', C: '', D: '' };
  const te = { A: '', B: '', C: '', D: '' };

  if (Array.isArray(rawOptions)) {
    OPTION_LETTERS.forEach((letter, idx) => {
      const item = rawOptions[idx];
      if (item !== undefined && item !== null) {
        en[letter] = normalizeText(item);
        te[letter] = normalizeTeluguText(item);
      }
    });
  } else if (rawOptions && typeof rawOptions === 'object') {
    if (Array.isArray(rawOptions.en)) {
      OPTION_LETTERS.forEach((letter, idx) => {
        en[letter] = normalizeText(rawOptions.en[idx]);
      });
    }
    if (Array.isArray(rawOptions.te)) {
      OPTION_LETTERS.forEach((letter, idx) => {
        te[letter] = normalizeText(rawOptions.te[idx]);
      });
    }
    OPTION_LETTERS.forEach((letter, idx) => {
      const lower = letter.toLowerCase();
      const numKey = String(idx + 1);
      if (!en[letter]) {
        const val =
          rawOptions[letter] ??
          rawOptions[lower] ??
          rawOptions[`option${letter}`] ??
          rawOptions[`option_${lower}`] ??
          rawOptions[`opt${letter}`] ??
          rawOptions[numKey];
        if (val !== undefined) {
          en[letter] = normalizeText(val);
          if (!te[letter]) te[letter] = normalizeTeluguText(val);
        }
      }
      if (!en[letter] && rawOptions.en && typeof rawOptions.en === 'object') {
        en[letter] = normalizeText(rawOptions.en[letter] ?? rawOptions.en[lower]);
      }
      if (!te[letter] && rawOptions.te && typeof rawOptions.te === 'object') {
        te[letter] = normalizeText(rawOptions.te[letter] ?? rawOptions.te[lower]);
      }
    });
  }

  return { en, te };
}

function resolveCorrectLetter(rawQ, optionsEn, optionsTe = {}) {
  const candidates = [
    rawQ?.correctOptionId,
    rawQ?.correctAnswer,
    rawQ?.correct_answer,
    rawQ?.correctOption,
    rawQ?.correct_option,
    rawQ?.answer,
    rawQ?.ans
  ];

  for (const raw of candidates) {
    if (raw === undefined || raw === null || raw === '') continue;

    if (typeof raw === 'number' && Number.isInteger(raw)) {
      if (raw >= 0 && raw <= 3) return OPTION_LETTERS[raw];
      if (raw === 4) return OPTION_LETTERS[3];
    }

    const str = String(raw).trim();
    const upper = str.toUpperCase().replace(/^[(\[]?([A-D])[)\].]?$/, '$1');
    if (OPTION_LETTERS.includes(upper)) return upper;

    const optionPrefix = str.match(/^(?:(?:correct\s+)?(?:option|answer|ans)\s*[:.\-]?\s*)?[(\[]?([A-D])[)\]]?(?:\s*[:.)\-]|$)/i);
    if (optionPrefix && OPTION_LETTERS.includes(optionPrefix[1].toUpperCase())) {
      return optionPrefix[1].toUpperCase();
    }

    // Numeric string 0-3 or 4
    if (/^[0-3]$/.test(str)) {
      return OPTION_LETTERS[Number(str)];
    }
    if (str === '4') {
      return OPTION_LETTERS[3];
    }

    // Exact match against English or Telugu option text
    const normAns = normalizeQuestionSignature(str);
    if (normAns) {
      const matched = OPTION_LETTERS.find(
        (letter) =>
          normalizeQuestionSignature(optionsEn[letter]) === normAns ||
          normalizeQuestionSignature(optionsTe[letter]) === normAns
      );
      if (matched) return matched;
    }
  }

  return '';
}

function makeSlug(str, maxLen = 40) {
  return String(str || 'mock')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen) || 'mock';
}

/**
 * Generates a unique, Firestore-safe full-length mock test ID prefixed with "flm-".
 */
export function generateFullMockId(title = 'mock') {
  const slug = makeSlug(title, 28);
  const rand = Math.random().toString(36).slice(2, 7);
  return `flm-${slug}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Normalizes and thoroughly validates a single mock test object.
 */
export function normalizeAndValidateMockTest(rawInput, index = 0) {
  const errors = [];
  const warnings = [];

  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {
      index,
      isValid: false,
      errors: ['Entry must be a JSON object representing a mock test.'],
      warnings: [],
      normalizedTest: null,
      sectionsSummary: [],
      duplicateQuestionNumbers: []
    };
  }

  const raw = stripDangerousKeys(rawInput);

  const examName = normalizeText(raw.examName || raw.exam_name || raw.exam || raw.examBoard || '');
  const notification = normalizeText(
    raw.notification || raw.notificationNo || raw.notification_no || raw.advtNo || raw.stage || raw.examStage || ''
  );
  const title = normalizeText(raw.title || raw.testTitle || raw.test_title || raw.paperTitle || raw.name || '');
  const description = normalizeText(raw.description || raw.instructions || raw.overview || '');
  const year = normalizeText(raw.examYear || raw.year || '');
  const difficultyRaw = normalizeText(raw.difficulty || 'Moderate');
  const difficulty = /easy/i.test(difficultyRaw)
    ? 'Easy'
    : /hard|difficult|tough/i.test(difficultyRaw)
    ? 'Hard'
    : 'Moderate';
  const languageRaw = normalizeText(raw.language || 'en').toLowerCase();
  const language = ['en', 'te', 'hi', 'bilingual'].includes(languageRaw) ? languageRaw : 'en';

  const cat = detectExamCategory(examName || title, raw.examCategory || raw.categoryId || raw.agency || raw.category || '');

  // Duration
  const rawDuration = raw.durationMinutes ?? raw.duration_minutes ?? raw.duration ?? raw.timeMinutes ?? raw.time_minutes;
  const durationMinutes = Number(
    typeof rawDuration === 'string' ? (rawDuration.match(/\d+/) || [0])[0] : rawDuration
  );

  // Marking scheme
  const schemeObj = raw.markingScheme || raw.marking_scheme || {};
  const positiveMarks = parseMarkingNumber(
    schemeObj.correctMarks ??
      schemeObj.positive ??
      schemeObj.marksPerQuestion ??
      schemeObj.right ??
      raw.marksPerQuestion ??
      raw.marks_per_question ??
      raw.positiveMarks,
    1
  );
  const negativeMarks = parseMarkingNumber(
    schemeObj.negativeMarks ??
      schemeObj.negative ??
      schemeObj.negativeMarking ??
      schemeObj.wrong ??
      raw.negativeMarking ??
      raw.negative_marking ??
      raw.negativeMarks,
    0
  );
  const unattemptedMarks = parseMarkingNumber(
    schemeObj.unattempted ?? schemeObj.skipped ?? 0,
    0
  );

  // Declared totals
  const declaredTotalQuestions =
    raw.totalQuestions !== undefined || raw.total_questions !== undefined || raw.questionsCount !== undefined
      ? Number(raw.totalQuestions ?? raw.total_questions ?? raw.questionsCount)
      : null;
  const declaredTotalMarks =
    raw.totalMarks !== undefined || raw.total_marks !== undefined || raw.marks !== undefined
      ? Number(raw.totalMarks ?? raw.total_marks ?? raw.marks)
      : null;

  // Validate required metadata
  if (!examName) errors.push('Missing required field: "examName".');
  if (!title) errors.push('Missing required field: "title".');
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0 || durationMinutes > 600) {
    errors.push('Invalid "durationMinutes" (must be a number between 1 and 600).');
  }
  if (!Number.isFinite(positiveMarks) || positiveMarks <= 0 || positiveMarks > 100) {
    errors.push('Positive marks per question must be greater than 0.');
  }
  if (!Number.isFinite(negativeMarks) || negativeMarks < 0 || negativeMarks > positiveMarks * 2) {
    errors.push('Negative marking value is out of valid range.');
  }

  // Extract sections + questions (supports nested sections[].questions[] AND flat questions[])
  const normalizedQuestions = [];
  const sectionsMetaMap = new Map();
  let qCounter = 0;

  const pushQuestion = (rawQ, secName, secPos, secNeg, secDeclaredCount, secDeclaredMarks) => {
    if (!rawQ || typeof rawQ !== 'object') {
      errors.push(`Question #${qCounter + 1} is not a valid object.`);
      return;
    }
    qCounter += 1;
    const qNumber = qCounter;
    const sectionLabel = String(secName || rawQ.sectionName || rawQ.section || rawQ.subject || 'General').trim() || 'General';
    const sectionKey = sectionLabel.toLowerCase();

    if (!sectionsMetaMap.has(sectionKey)) {
      sectionsMetaMap.set(sectionKey, {
        name: sectionLabel,
        declaredQuestions: secDeclaredCount ?? null,
        declaredMarks: secDeclaredMarks ?? null,
        marksPerQuestion: secPos,
        negativeMarking: secNeg,
        actualQuestions: 0,
        computedMarks: 0
      });
    }

    const canonicalSecName = sectionsMetaMap.get(sectionKey).name;

    const qPos = parseMarkingNumber(
      rawQ.marksPerQuestion ?? rawQ.marks ?? rawQ.positiveMarks ?? secPos,
      secPos
    );
    const qNeg = parseMarkingNumber(
      rawQ.negativeMarkingPerQuestion ?? rawQ.negativeMarks ?? rawQ.negativeMarking ?? secNeg,
      secNeg
    );

    const rawStemEn = normalizeText(rawQ.question ?? rawQ.questionText ?? rawQ.stem ?? '');
    const stemTe = normalizeTeluguText(rawQ.question) || normalizeText(rawQ.questionTe ?? rawQ.question_te ?? '');
    const stemEn = rawStemEn || stemTe;
    const { en: optEn, te: optTe } = extractOptions(rawQ.options ?? rawQ.choices);
    const correctLetter = resolveCorrectLetter(rawQ, optEn, optTe);
    const explEn = normalizeText(rawQ.explanation ?? rawQ.solution ?? rawQ.rationale ?? '');
    const explTe = normalizeTeluguText(rawQ.explanation) || normalizeText(rawQ.explanationTe ?? rawQ.explanation_te ?? '');
    const topic = normalizeText(rawQ.topic ?? rawQ.subtopic ?? '') || canonicalSecName;
    const qDiffRaw = normalizeText(rawQ.difficulty || difficulty);
    const qDiff = /easy/i.test(qDiffRaw) ? 'Easy' : /hard|difficult/i.test(qDiffRaw) ? 'Hard' : 'Moderate';
    const imageUrl = rawQ.imageUrl ? sanitizeMediaUrl(String(rawQ.imageUrl), '') : '';

    // Per-question validations
    if (!stemEn || stemEn.length < 4) {
      errors.push(`Q${qNumber} (${canonicalSecName}): Question text is missing or too short.`);
    }

    const emptyOpts = OPTION_LETTERS.filter((l) => !optEn[l] && !optTe[l]);
    if (emptyOpts.length > 0) {
      errors.push(`Q${qNumber} (${canonicalSecName}): Missing option(s) ${emptyOpts.join(', ')}.`);
    } else {
      const normalizedOptList = OPTION_LETTERS.map((l) => normalizeQuestionSignature(optEn[l] || optTe[l]));
      if (new Set(normalizedOptList).size < 4) {
        warnings.push(`Q${qNumber} (${canonicalSecName}): Duplicate option text detected.`);
      }
    }

    if (!OPTION_LETTERS.includes(correctLetter)) {
      errors.push(`Q${qNumber} (${canonicalSecName}): Invalid or missing correct answer (must map to A, B, C, or D).`);
    } else if (!optEn[correctLetter] && !optTe[correctLetter]) {
      errors.push(`Q${qNumber} (${canonicalSecName}): Correct answer "${correctLetter}" points to an empty option.`);
    }

    if (!explEn && !explTe) {
      warnings.push(`Q${qNumber} (${canonicalSecName}): Missing explanation.`);
    }

    const secEntry = sectionsMetaMap.get(sectionKey);
    secEntry.actualQuestions += 1;
    secEntry.computedMarks = Number((secEntry.computedMarks + qPos).toFixed(2));

    const filledOptionsEn = OPTION_LETTERS.reduce((acc, l) => {
      acc[l] = optEn[l] || optTe[l] || '';
      return acc;
    }, {});

    normalizedQuestions.push({
      id: rawQ.id && /^[a-zA-Z0-9_-]{1,80}$/.test(String(rawQ.id))
        ? String(rawQ.id)
        : `q_${qNumber}`,
      questionNumber: qNumber,
      sectionName: canonicalSecName,
      subject: canonicalSecName,
      topic,
      difficulty: qDiff,
      question: stemEn,
      ...(stemTe ? { questionTe: stemTe } : {}),
      options: filledOptionsEn,
      ...(Object.values(optTe).some(Boolean) ? { optionsTe: optTe } : {}),
      correctAnswer: correctLetter,
      correctOptionId: correctLetter,
      explanation: explEn || explTe,
      ...(explTe ? { explanationTe: explTe } : {}),
      marksPerQuestion: qPos,
      negativeMarkingPerQuestion: qNeg,
      ...(imageUrl ? { imageUrl } : {}),
      sourceType: 'ADMIN_FULL_MOCK',
      isVerified: true,
      verificationStatus: 'Verified'
    });
  };

  if (Array.isArray(raw.sections) && raw.sections.length > 0) {
    raw.sections.forEach((sec, sIdx) => {
      if (!sec || typeof sec !== 'object') {
        errors.push(`Section #${sIdx + 1} is not a valid object.`);
        return;
      }
      const secName = normalizeText(sec.name || sec.title || sec.sectionName || sec.subject || `Section ${sIdx + 1}`);
      const secKey = secName.toLowerCase();
      const secPos = parseMarkingNumber(
        sec.marksPerQuestion ?? sec.positiveMarks ?? sec.markingScheme?.correctMarks,
        positiveMarks
      );
      const secNeg = parseMarkingNumber(
        sec.negativeMarking ?? sec.negativeMarks ?? sec.markingScheme?.negativeMarks,
        negativeMarks
      );
      const secDeclaredQ =
        sec.totalQuestions !== undefined || sec.questionsCount !== undefined || sec.questionCount !== undefined
          ? Number(sec.totalQuestions ?? sec.questionsCount ?? sec.questionCount)
          : null;
      const secDeclaredMarks =
        sec.marks !== undefined || sec.totalMarks !== undefined
          ? Number(sec.marks ?? sec.totalMarks)
          : null;

      if (Array.isArray(sec.questions) && sec.questions.length > 0) {
        sec.questions.forEach((q) =>
          pushQuestion(q, secName, secPos, secNeg, secDeclaredQ, secDeclaredMarks)
        );
      } else if (!sectionsMetaMap.has(secKey)) {
        // Section metadata without nested questions; record declared targets for later flat merge
        sectionsMetaMap.set(secKey, {
          name: secName,
          declaredQuestions: secDeclaredQ,
          declaredMarks: secDeclaredMarks,
          marksPerQuestion: secPos,
          negativeMarking: secNeg,
          actualQuestions: 0,
          computedMarks: 0
        });
      }
    });
  }

  // Also read flat questions[] if present (matches section names case-insensitively)
  if (Array.isArray(raw.questions) && raw.questions.length > 0) {
    raw.questions.forEach((q) => {
      const targetSec = normalizeText(q?.sectionName || q?.section || q?.subject || 'General') || 'General';
      const existingMeta = sectionsMetaMap.get(targetSec.toLowerCase());
      pushQuestion(
        q,
        existingMeta?.name || targetSec,
        existingMeta?.marksPerQuestion ?? positiveMarks,
        existingMeta?.negativeMarking ?? negativeMarks,
        existingMeta?.declaredQuestions ?? null,
        existingMeta?.declaredMarks ?? null
      );
    });
  }

  if (normalizedQuestions.length === 0) {
    errors.push('No questions found. Provide questions inside "sections[].questions[]" or a flat "questions[]" array.');
  }
  if (normalizedQuestions.length > MAX_JSON_QUESTIONS) {
    errors.push(`Maximum ${MAX_JSON_QUESTIONS} questions supported per mock test (found ${normalizedQuestions.length}).`);
  }

  // Duplicate question detection
  const seenSignatures = new Map();
  const duplicateQuestionNumbers = [];
  normalizedQuestions.forEach((q) => {
    const sig = normalizeQuestionSignature(q.question);
    if (!sig || sig.length < 8) return;
    if (seenSignatures.has(sig)) {
      const firstQ = seenSignatures.get(sig);
      duplicateQuestionNumbers.push({ duplicate: q.questionNumber, original: firstQ, section: q.sectionName });
      warnings.push(`Duplicate question detected: Q${q.questionNumber} matches Q${firstQ}.`);
    } else {
      seenSignatures.set(sig, q.questionNumber);
    }
  });

  // Check declared vs actual total question count
  if (declaredTotalQuestions !== null && Number.isFinite(declaredTotalQuestions)) {
    if (declaredTotalQuestions !== normalizedQuestions.length) {
      errors.push(
        `Question count mismatch: JSON declares totalQuestions=${declaredTotalQuestions}, but ${normalizedQuestions.length} questions were extracted.`
      );
    }
  }

  // Validate section-wise counts and marks
  const sectionsSummary = Array.from(sectionsMetaMap.values()).map((sec) => {
    if (sec.declaredQuestions !== null && Number.isFinite(sec.declaredQuestions) && sec.declaredQuestions !== sec.actualQuestions) {
      errors.push(
        `Section "${sec.name}" count mismatch: declares ${sec.declaredQuestions} questions, found ${sec.actualQuestions}.`
      );
    }
    const expectedSecMarks =
      sec.declaredMarks !== null && Number.isFinite(sec.declaredMarks)
        ? sec.declaredMarks
        : sec.computedMarks;
    if (
      sec.declaredMarks !== null &&
      Number.isFinite(sec.declaredMarks) &&
      Math.abs(sec.declaredMarks - sec.computedMarks) > 0.05
    ) {
      errors.push(
        `Section "${sec.name}" marks mismatch: declares ${sec.declaredMarks} marks, but question marks sum to ${sec.computedMarks}.`
      );
    }
    return {
      name: sec.name,
      questionCount: sec.actualQuestions,
      declaredQuestions: sec.declaredQuestions,
      marks: Number(expectedSecMarks.toFixed(2)),
      computedMarks: sec.computedMarks,
      marksPerQuestion: sec.marksPerQuestion,
      negativeMarking: sec.negativeMarking
    };
  });

  const computedTotalMarks = Number(
    normalizedQuestions.reduce((acc, q) => acc + (Number(q.marksPerQuestion) || 0), 0).toFixed(2)
  );
  if (declaredTotalMarks !== null && Number.isFinite(declaredTotalMarks)) {
    if (Math.abs(declaredTotalMarks - computedTotalMarks) > 0.05) {
      errors.push(
        `Total marks mismatch: JSON declares totalMarks=${declaredTotalMarks}, but sum of question marks is ${computedTotalMarks}.`
      );
    }
  }

  const finalTotalMarks =
    declaredTotalMarks !== null && Number.isFinite(declaredTotalMarks)
      ? declaredTotalMarks
      : computedTotalMarks;

  const finalId =
    raw.id && /^flm-[a-zA-Z0-9_-]{3,100}$/.test(String(raw.id))
      ? String(raw.id)
      : generateFullMockId(title || examName || 'mock');

  const patternSummary = sectionsSummary
    .map((s) => `${s.questionCount} ${s.name}`)
    .join(' · ');

  const normalizedTest = {
    id: finalId,
    title: title || `${examName} Full-Length Mock Test`,
    examName: examName || cat.label,
    examCategory: cat.id,
    examCategoryLabel: cat.label,
    agency: cat.agency,
    notification: notification || '',
    examYear: year || '',
    description,
    difficulty,
    language,
    timeMinutes: Number.isFinite(durationMinutes) && durationMinutes > 0 ? Math.round(durationMinutes) : 60,
    totalQuestions: normalizedQuestions.length,
    questionsCount: normalizedQuestions.length,
    totalMarks: finalTotalMarks,
    marks: finalTotalMarks,
    marksPerQuestion: positiveMarks,
    negativeMarking: negativeMarks,
    markingScheme: {
      correctMarks: positiveMarks,
      negativeMarks,
      unattemptedMarks
    },
    pattern: patternSummary.slice(0, 260),
    sections: sectionsSummary.map(({ name, questionCount, marks, marksPerQuestion, negativeMarking }) => ({
      name,
      questionCount,
      marks,
      marksPerQuestion,
      negativeMarking
    })),
    questions: normalizedQuestions,
    published: raw.published === true || raw.status === 'published',
    status: raw.published === true || raw.status === 'published' ? 'published' : 'draft',
    source: 'admin_json_upload'
  };

  return {
    index,
    isValid: errors.length === 0,
    errors,
    warnings,
    normalizedTest,
    sectionsSummary,
    duplicateQuestionNumbers
  };
}

/**
 * Parses raw JSON text (single mock object, array of mock objects, or { mockTests / tests: [...] })
 * and returns validation reports for every extracted mock test.
 */
export function parseBulkMockTestsJson(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return {
      parseError: 'Paste JSON text or choose a .json file first.',
      results: []
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      parseError: `Invalid JSON format: ${err?.message || 'Syntax error'}`,
      results: []
    };
  }

  let items = [];
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object') {
    if (Array.isArray(parsed.mockTests)) items = parsed.mockTests;
    else if (Array.isArray(parsed.tests)) items = parsed.tests;
    else if (Array.isArray(parsed.papers)) items = parsed.papers;
    else items = [parsed];
  } else {
    return {
      parseError: 'JSON root must be an object or an array of mock test objects.',
      results: []
    };
  }

  if (items.length === 0) {
    return {
      parseError: 'JSON array is empty. Include at least one mock test.',
      results: []
    };
  }

  const results = items.map((item, idx) => normalizeAndValidateMockTest(item, idx));
  return { parseError: '', results };
}

export const SAMPLE_FULL_LENGTH_MOCK_JSON = {
  examName: 'SSC CGL Tier-1',
  examCategory: 'ssc',
  notification: 'SSC CGL 2026 Advt. No. 01/2026',
  title: 'SSC CGL Tier-1 Full-Length Mock Test #1',
  description: 'Complete full-length CBT simulation following the latest exam blueprint.',
  examYear: '2026',
  difficulty: 'Moderate',
  language: 'en',
  durationMinutes: 60,
  totalQuestions: 4,
  totalMarks: 8,
  markingScheme: {
    correctMarks: 2,
    negativeMarks: 0.5,
    unattemptedMarks: 0
  },
  sections: [
    {
      name: 'General Intelligence & Reasoning',
      totalQuestions: 2,
      marks: 4,
      marksPerQuestion: 2,
      negativeMarking: 0.5,
      questions: [
        {
          question: 'Find the missing number in the series: 3, 6, 11, 18, 27, ?',
          options: { A: '36', B: '38', C: '40', D: '42' },
          correctAnswer: 'B',
          explanation: 'Differences increase by 2 each step: +3, +5, +7, +9, +11. So 27 + 11 = 38.',
          topic: 'Number Series',
          difficulty: 'Easy'
        },
        {
          question: 'If BOOK is coded as 2-15-15-11, how is PEN coded?',
          options: { A: '16-5-14', B: '15-5-14', C: '16-6-13', D: '14-5-16' },
          correctAnswer: 'A',
          explanation: 'Each letter is replaced by its alphabetical position: P=16, E=5, N=14.',
          topic: 'Coding-Decoding',
          difficulty: 'Easy'
        }
      ]
    },
    {
      name: 'General Awareness',
      totalQuestions: 2,
      marks: 4,
      marksPerQuestion: 2,
      negativeMarking: 0.5,
      questions: [
        {
          question: 'Which Article of the Indian Constitution deals with the Right to Equality?',
          options: { A: 'Article 12', B: 'Article 14', C: 'Article 19', D: 'Article 21' },
          correctAnswer: 'B',
          explanation: 'Article 14 guarantees equality before the law and equal protection of the laws.',
          topic: 'Indian Polity',
          difficulty: 'Moderate'
        },
        {
          question: 'The SI unit of electrical resistance is:',
          options: { A: 'Watt', B: 'Volt', C: 'Ohm', D: 'Ampere' },
          correctAnswer: 'C',
          explanation: 'Electrical resistance is measured in Ohms (Ω), named after Georg Simon Ohm.',
          topic: 'General Science',
          difficulty: 'Easy'
        }
      ]
    }
  ]
};
