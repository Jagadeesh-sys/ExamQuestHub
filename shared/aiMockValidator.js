/**
 * Deterministic Quality Validator, Duplicate Detector & Unified Scoring Engine
 * for AI-Generated & PYQ Competitive Exam Mock Tests.
 *
 * Pure JS (zero DOM dependencies) shared across Express server, React CBT Engine, and tests.
 */

const VALID_OPTION_IDS = ['A', 'B', 'C', 'D'];
const TELUGU_SCRIPT_REGEX = /[\u0C00-\u0C7F]/;

function resolveExpectedOptionLetter(q) {
  if (!q) return '';
  if (typeof q.correctOptionId === 'string' && VALID_OPTION_IDS.includes(q.correctOptionId.trim().toUpperCase())) {
    return q.correctOptionId.trim().toUpperCase();
  }
  if (typeof q.correctAnswer === 'number' && Number.isInteger(q.correctAnswer) && q.correctAnswer >= 0 && q.correctAnswer <= 3) {
    return VALID_OPTION_IDS[q.correctAnswer];
  }
  const raw = String(q.correctAnswer ?? '').trim().toUpperCase();
  if (/^[0-3]$/.test(raw)) return VALID_OPTION_IDS[Number(raw)];
  return raw;
}

export function normalizeTextForSignature(value = '') {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0C00-\u0C7F\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeStem(value = '') {
  const norm = normalizeTextForSignature(value);
  if (!norm) return new Set();
  return new Set(
    norm
      .split(' ')
      .filter((tok) => tok.length >= 2)
  );
}

/**
 * Compute Jaccard token similarity (0..1) between two question stems.
 */
export function computeStemSimilarity(textA = '', textB = '') {
  const normA = normalizeTextForSignature(textA);
  const normB = normalizeTextForSignature(textB);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const setA = tokenizeStem(normA);
  const setB = tokenizeStem(normB);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const tok of setA) {
    if (setB.has(tok)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function extractQuestionStemEn(q) {
  if (!q) return '';
  if (typeof q.question === 'string') return q.question.trim();
  return String(q.question?.en || q.question?.te || '').trim();
}

export function extractQuestionStemTe(q) {
  if (!q) return '';
  if (typeof q.questionTe === 'string' && q.questionTe.trim()) return q.questionTe.trim();
  if (q.question && typeof q.question === 'object') return String(q.question.te || '').trim();
  return '';
}

export function extractOptionsMapEn(q) {
  if (!q || !q.options) return { A: '', B: '', C: '', D: '' };
  if (typeof q.options === 'object' && !Array.isArray(q.options)) {
    if (typeof q.options.A === 'string' || typeof q.options.B === 'string') {
      return {
        A: String(q.options.A || '').trim(),
        B: String(q.options.B || '').trim(),
        C: String(q.options.C || '').trim(),
        D: String(q.options.D || '').trim()
      };
    }
    if (Array.isArray(q.options.en)) {
      return {
        A: String(q.options.en[0] || '').trim(),
        B: String(q.options.en[1] || '').trim(),
        C: String(q.options.en[2] || '').trim(),
        D: String(q.options.en[3] || '').trim()
      };
    }
  }
  if (Array.isArray(q.options)) {
    return {
      A: String(q.options[0] || '').trim(),
      B: String(q.options[1] || '').trim(),
      C: String(q.options[2] || '').trim(),
      D: String(q.options[3] || '').trim()
    };
  }
  return { A: '', B: '', C: '', D: '' };
}

export function extractOptionsMapTe(q) {
  if (!q) return { A: '', B: '', C: '', D: '' };
  if (q.optionsTe && typeof q.optionsTe === 'object') {
    return {
      A: String(q.optionsTe.A || '').trim(),
      B: String(q.optionsTe.B || '').trim(),
      C: String(q.optionsTe.C || '').trim(),
      D: String(q.optionsTe.D || '').trim()
    };
  }
  if (q.options && Array.isArray(q.options.te)) {
    return {
      A: String(q.options.te[0] || '').trim(),
      B: String(q.options.te[1] || '').trim(),
      C: String(q.options.te[2] || '').trim(),
      D: String(q.options.te[3] || '').trim()
    };
  }
  return { A: '', B: '', C: '', D: '' };
}

/**
 * Check if explanation ends with an explicit unambiguous final number that contradicts
 * the marked option (catches AI answer-key drift on quant/reasoning problems).
 */
function hasNumericExplanationMismatch(q, optionsEn, correctOptionId) {
  const explanation = String(q.explanation?.en || q.explanation || '').trim();
  if (!explanation || !optionsEn[correctOptionId]) return false;

  const chosenText = String(optionsEn[correctOptionId] || '').trim();
  const conclusionMatch = explanation.match(
    /(?:therefore|hence|so|thus|final\s*answer|correct\s*(?:option|answer))\s*(?:is|=|:)?\s*(?:option\s*)?\(?([A-D])\)?\b/i
  );
  if (conclusionMatch && conclusionMatch[1]) {
    const statedLetter = conclusionMatch[1].toUpperCase();
    if (statedLetter !== correctOptionId) {
      return `Explanation states option (${statedLetter}) while correctOptionId is (${correctOptionId})`;
    }
  }

  // Only perform numeric mismatch check when all 4 options are clean pure numbers
  const optionNums = VALID_OPTION_IDS.map((id) => {
    const stripped = String(optionsEn[id] || '').replace(/[₹,%]/g, '').trim();
    return /^-?\d+(?:\.\d+)?$/.test(stripped) ? Number(stripped) : null;
  });
  if (optionNums.every((n) => n !== null)) {
    const finalNumMatch = explanation.match(/(?:answer|value|result)\s*(?:is|=)\s*[₹]?\s*(-?\d+(?:\.\d+)?)\s*%?\.?$/i);
    if (finalNumMatch) {
      const statedVal = Number(finalNumMatch[1]);
      const chosenVal = optionNums[VALID_OPTION_IDS.indexOf(correctOptionId)];
      const matchesAnotherOption = optionNums.some((n, idx) => idx !== VALID_OPTION_IDS.indexOf(correctOptionId) && Math.abs(n - statedVal) < 0.001);
      if (chosenVal !== null && Math.abs(chosenVal - statedVal) > 0.01 && matchesAnotherOption) {
        return `Explanation computed ${statedVal}, which matches another option instead of ${chosenText}`;
      }
    }
  }
  return false;
}

/**
 * Deterministic validation of a single AI-generated or bank question.
 */
export function validateGeneratedQuestion(q, options = {}) {
  const errors = [];
  const requireBilingual = options.language === 'bilingual';
  const requireTelugu = options.language === 'te' || options.language === 'bilingual';
  const isAiGenerated = options.isAiGenerated !== false;

  const qType = String(q?.questionType || 'MCQ').toUpperCase();
  const stemEn = extractQuestionStemEn(q);
  const stemTe = extractQuestionStemTe(q);

  if (!stemEn || stemEn.length < 10) {
    errors.push('Question stem is empty or too short (<10 chars).');
  }

  if (qType === 'COMPREHENSION') {
    const passageEn = String(q?.passage?.en || q?.passage || '').trim();
    if (!passageEn || passageEn.length < 25) {
      errors.push('Comprehension question is missing a valid reading passage.');
    }
  }

  if (qType === 'MCQ' || qType === 'MSQ' || qType === 'COMPREHENSION') {
    const optEn = extractOptionsMapEn(q);
    const values = VALID_OPTION_IDS.map((k) => optEn[k]);
    if (values.some((v) => !v)) {
      errors.push('One or more options (A, B, C, D) are empty.');
    }
    const normalizedSet = new Set(values.map((v) => normalizeTextForSignature(v)).filter(Boolean));
    if (normalizedSet.size < 4) {
      errors.push('Duplicate or indistinguishable options detected.');
    }

    if (qType === 'MSQ') {
      const correctIds = Array.isArray(q?.correctOptionIds)
        ? q.correctOptionIds.map((c) => String(c).toUpperCase()).filter((c) => VALID_OPTION_IDS.includes(c))
        : [];
      if (correctIds.length === 0) {
        errors.push('MSQ must specify at least one valid option in correctOptionIds.');
      }
    } else {
      const corr = resolveExpectedOptionLetter(q);
      if (!VALID_OPTION_IDS.includes(corr)) {
        errors.push(`Invalid correctOptionId "${corr}". Must be A, B, C, or D.`);
      } else {
        const mismatchReason = hasNumericExplanationMismatch(q, optEn, corr);
        if (mismatchReason) errors.push(mismatchReason);
      }
    }

    if (requireTelugu) {
      const optTe = extractOptionsMapTe(q);
      const missingTeOpts = VALID_OPTION_IDS.some((k) => !optTe[k]);
      if (missingTeOpts) {
        errors.push('Telugu option translations are incomplete.');
      }
      if (!stemTe || !TELUGU_SCRIPT_REGEX.test(stemTe)) {
        errors.push('Telugu question translation is missing or lacks Telugu script.');
      }
      if (requireBilingual && stemEn === stemTe) {
        errors.push('Bilingual question must provide distinct English and Telugu text.');
      }
    }
  } else if (qType === 'NAT') {
    const numVal = Number(q?.numericAnswer);
    if (!Number.isFinite(numVal)) {
      errors.push('NAT question requires a finite numericAnswer.');
    }
    if (requireTelugu && (!stemTe || !TELUGU_SCRIPT_REGEX.test(stemTe))) {
      errors.push('Telugu translation missing for NAT question.');
    }
  } else if (qType === 'DESCRIPTIVE') {
    const modelAns = String(q?.modelAnswer?.en || q?.modelAnswer || q?.explanation?.en || q?.explanation || '').trim();
    if (modelAns.length < 20) {
      errors.push('Descriptive question requires a detailed model answer / evaluation rubric.');
    }
  } else {
    errors.push(`Unsupported questionType "${qType}".`);
  }

  // Source integrity guard
  if (isAiGenerated) {
    if (String(q?.sourceType || '').toUpperCase() === 'VERIFIED_PYQ') {
      errors.push('AI-generated question cannot be tagged as VERIFIED_PYQ.');
    }
    if (q?.shiftNumber || /\bofficial\s+paper\s+held\s+on\b/i.test(stemEn)) {
      errors.push('AI-generated question must not fabricate official exam shift citations.');
    }
  }

  const explEn = String(q?.explanation?.en || q?.explanation || '').trim();
  if (explEn.length < 12) {
    errors.push('Explanation is missing or too short.');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Filter a batch of candidate questions against existing pool, returning valid unique items + rejections.
 */
export function filterAndDeduplicateBatch(candidates, existingQuestions = [], options = {}) {
  const accepted = [];
  const rejected = [];
  const seenStems = existingQuestions.map((q) => extractQuestionStemEn(q)).filter(Boolean);

  for (const cand of candidates || []) {
    const check = validateGeneratedQuestion(cand, options);
    if (!check.valid) {
      rejected.push({ question: cand, reasons: check.errors });
      continue;
    }

    const stem = extractQuestionStemEn(cand);
    const isDuplicate = seenStems.some((prev) => computeStemSimilarity(stem, prev) >= 0.84);
    if (isDuplicate) {
      rejected.push({ question: cand, reasons: ['Duplicate or highly similar question stem detected.'] });
      continue;
    }

    seenStems.push(stem);
    accepted.push(cand);
  }

  return { accepted, rejected };
}

/**
 * Evaluate any question response across MCQ, MSQ, NAT, COMPREHENSION, and DESCRIPTIVE.
 */
export function evaluateQuestionResponse(question, userResponse) {
  const qType = String(question?.questionType || 'MCQ').toUpperCase();

  if (
    userResponse === undefined ||
    userResponse === null ||
    userResponse === '' ||
    (Array.isArray(userResponse) && userResponse.length === 0)
  ) {
    return { attempted: false, correct: false, scoreMultiplier: 0 };
  }

  if (qType === 'MSQ') {
    const expected = new Set(
      (Array.isArray(question.correctOptionIds) ? question.correctOptionIds : [question.correctAnswer])
        .map((c) => String(c || '').toUpperCase())
        .filter((c) => VALID_OPTION_IDS.includes(c))
    );
    const picked = new Set(
      (Array.isArray(userResponse) ? userResponse : [userResponse])
        .map((c) => String(c || '').toUpperCase())
        .filter((c) => VALID_OPTION_IDS.includes(c))
    );
    if (picked.size === 0) return { attempted: false, correct: false, scoreMultiplier: 0 };
    const exactMatch = expected.size === picked.size && [...expected].every((id) => picked.has(id));
    return { attempted: true, correct: exactMatch, scoreMultiplier: exactMatch ? 1 : 0 };
  }

  if (qType === 'NAT') {
    const parsed = Number(String(userResponse).trim());
    const target = Number(question.numericAnswer);
    const tolerance = Math.max(0, Number(question.tolerance ?? 0.01));
    if (!Number.isFinite(parsed) || !Number.isFinite(target)) {
      return { attempted: true, correct: false, scoreMultiplier: 0 };
    }
    const isMatch = Math.abs(parsed - target) <= tolerance;
    return { attempted: true, correct: isMatch, scoreMultiplier: isMatch ? 1 : 0 };
  }

  if (qType === 'DESCRIPTIVE') {
    // Self-assessed or completion-checked descriptive item (never negative marked)
    const text = String(userResponse || '').trim();
    if (!text) return { attempted: false, correct: false, scoreMultiplier: 0 };
    return { attempted: true, correct: text.length >= 15, scoreMultiplier: text.length >= 15 ? 1 : 0.5, noNegative: true };
  }

  // Standard MCQ / COMPREHENSION single-choice
  const chosen = String(userResponse).trim().toUpperCase();
  const expected = resolveExpectedOptionLetter(question);
  return {
    attempted: true,
    correct: chosen === expected,
    scoreMultiplier: chosen === expected ? 1 : 0
  };
}

/**
 * Normalize difficulty labels into Easy / Moderate / Difficult buckets.
 */
export function normalizeDifficultyBucket(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('easy') || s.includes('basic')) return 'Easy';
  if (s.includes('hard') || s.includes('difficult') || s.includes('tough') || s.includes('high')) return 'Difficult';
  return 'Moderate';
}

/**
 * Compute full post-test CBT scorecard + subject, topic, difficulty, and source breakdowns.
 */
export function computeTestResultAnalytics(questions = [], selectedAnswers = {}, questionTimeSpent = {}, meta = {}, fallbackTimeSpentSeconds = 0) {
  const defaultMarksPerQ = meta?.marksPerQuestion ?? 1;
  const defaultNegRate = meta?.negativeMarking ?? 0.33;

  let correct = 0;
  let incorrect = 0;
  let unattempted = 0;
  let earnedMarks = 0;
  let totalDeduction = 0;
  let maxMarks = 0;
  const distinctPositive = new Set();
  const distinctNegative = new Set();

  const subjectMap = {};
  const topicMap = {};
  const difficultyMap = {
    Easy: { difficulty: 'Easy', total: 0, attempted: 0, correct: 0, incorrect: 0 },
    Moderate: { difficulty: 'Moderate', total: 0, attempted: 0, correct: 0, incorrect: 0 },
    Difficult: { difficulty: 'Difficult', total: 0, attempted: 0, correct: 0, incorrect: 0 }
  };
  const sourceMap = {};

  for (const q of questions) {
    const qPos = q.marksPerQuestion ?? defaultMarksPerQ;
    const qNeg = q.negativeMarkingPerQuestion ?? defaultNegRate;
    maxMarks += qPos;
    distinctPositive.add(qPos);
    distinctNegative.add(qNeg);

    const evalRes = evaluateQuestionResponse(q, selectedAnswers[q.id]);
    if (!evalRes.attempted) {
      unattempted++;
    } else if (evalRes.correct) {
      correct++;
      earnedMarks += qPos * evalRes.scoreMultiplier;
    } else {
      incorrect++;
      if (!evalRes.noNegative && q.questionType !== 'NAT' && q.questionType !== 'MSQ') {
        totalDeduction += qNeg;
      } else if (!evalRes.noNegative && (q.questionType === 'NAT' || q.questionType === 'MSQ') && qNeg > 0 && meta?.negativeOnAllTypes) {
        totalDeduction += qNeg;
      }
    }

    const sub = q.sectionName || q.subject || q.targetSubject || meta?.subjectLabel || 'General Knowledge';
    const top = q.topic || q.subtopic || 'General Practice';
    const diffBucket = normalizeDifficultyBucket(q.difficulty);
    const srcTag = q.sourceType || (q.isVerified || q.verificationStatus === 'Verified' ? 'VERIFIED_PYQ' : 'PYQ_PATTERN');

    if (!subjectMap[sub]) {
      subjectMap[sub] = {
        subject: sub,
        subjectId: q.subjectId || '',
        total: 0,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
        earnedMarks: 0,
        deductedMarks: 0,
        timeSpentSeconds: 0
      };
    }
    subjectMap[sub].total++;
    subjectMap[sub].timeSpentSeconds += Number(questionTimeSpent[q.id] || 0);
    if (!evalRes.attempted) subjectMap[sub].unattempted++;
    else {
      subjectMap[sub].attempted++;
      if (evalRes.correct) {
        subjectMap[sub].correct++;
        subjectMap[sub].earnedMarks += qPos * evalRes.scoreMultiplier;
      } else {
        subjectMap[sub].incorrect++;
        if (!evalRes.noNegative) subjectMap[sub].deductedMarks += qNeg;
      }
    }

    if (!topicMap[top]) {
      topicMap[top] = {
        topic: top,
        topicId: q.topicId || '',
        subject: sub,
        subjectId: q.subjectId || '',
        total: 0,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
        timeSpentSeconds: 0
      };
    }
    topicMap[top].total++;
    topicMap[top].timeSpentSeconds += Number(questionTimeSpent[q.id] || 0);
    if (!evalRes.attempted) topicMap[top].unattempted++;
    else {
      topicMap[top].attempted++;
      if (evalRes.correct) topicMap[top].correct++;
      else topicMap[top].incorrect++;
    }

    difficultyMap[diffBucket].total++;
    if (evalRes.attempted) {
      difficultyMap[diffBucket].attempted++;
      if (evalRes.correct) difficultyMap[diffBucket].correct++;
      else difficultyMap[diffBucket].incorrect++;
    }

    if (!sourceMap[srcTag]) {
      sourceMap[srcTag] = { sourceType: srcTag, total: 0, attempted: 0, correct: 0 };
    }
    sourceMap[srcTag].total++;
    if (evalRes.attempted) {
      sourceMap[srcTag].attempted++;
      if (evalRes.correct) sourceMap[srcTag].correct++;
    }
  }

  const attempted = correct + incorrect;
  const rawScore = earnedMarks - totalDeduction;
  const score = Math.max(0, Number(rawScore.toFixed(2)));
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

  const summedQuestionTime = Object.values(questionTimeSpent || {}).reduce((acc, s) => acc + (Number(s) || 0), 0);
  const timeSpent = Math.max(fallbackTimeSpentSeconds || 0, summedQuestionTime);
  const avgTimePerQuestion = questions.length > 0 ? Math.round(timeSpent / questions.length) : 0;

  const subjects = Object.values(subjectMap).map((s) => ({
    ...s,
    marks: Number(Math.max(0, s.earnedMarks - s.deductedMarks).toFixed(2)),
    accuracy: s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : 0
  }));

  const topics = Object.values(topicMap).map((t) => {
    const acc = t.attempted > 0 ? Math.round((t.correct / t.attempted) * 100) : 0;
    let status = 'Moderate';
    if (t.attempted === 0) status = 'Unattempted';
    else if (acc >= 70) status = 'Strong';
    else if (acc < 50 || t.incorrect >= 2) status = 'Needs Focus';
    return { ...t, accuracy: acc, status };
  });

  const difficulties = Object.values(difficultyMap)
    .filter((d) => d.total > 0)
    .map((d) => ({
      ...d,
      accuracy: d.attempted > 0 ? Math.round((d.correct / d.attempted) * 100) : 0
    }));

  const sources = Object.values(sourceMap).map((s) => ({
    ...s,
    accuracy: s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : 0
  }));

  const strongTopics = topics.filter((t) => t.status === 'Strong').sort((a, b) => b.accuracy - a.accuracy);
  const weakTopics = topics
    .filter((t) => t.status === 'Needs Focus' || (t.attempted > 0 && t.accuracy < 60))
    .sort((a, b) => a.accuracy - b.accuracy || b.incorrect - a.incorrect);

  return {
    stats: {
      total: questions.length,
      attempted,
      unattempted,
      correct,
      incorrect,
      marksPerQuestion: defaultMarksPerQ,
      negativeMarking: defaultNegRate,
      hasVariableMarking: distinctPositive.size > 1 || distinctNegative.size > 1,
      maxMarks: Number(maxMarks.toFixed(2)),
      negativeDeduction: Number(totalDeduction.toFixed(2)),
      score,
      accuracy,
      timeSpent,
      avgTimePerQuestion
    },
    subjects,
    topics,
    difficulties,
    sources,
    strongTopics,
    weakTopics
  };
}
