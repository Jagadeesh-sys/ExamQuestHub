import test from 'node:test';
import assert from 'node:assert/strict';

import {
  EXAM_HIERARCHY,
  getExamStageConfig,
  mergeHierarchyWithCustom
} from '../src/constants/examHierarchy.js';
import {
  isMockTestGenerationIntent,
  parseNaturalLanguageMockRequest,
  computeDefaultSourceMix,
  SOURCE_TYPES
} from '../shared/mockTestNlu.js';
import {
  validateGeneratedQuestion,
  filterAndDeduplicateBatch,
  computeStemSimilarity,
  evaluateQuestionResponse,
  computeTestResultAnalytics
} from '../shared/aiMockValidator.js';

test('1. NLU accurately parses all 11 competitive exam mock requests without unnecessary clarification', () => {
  const prompts = [
    {
      text: 'Create RRB NTPC CBT 1 mock test',
      check: (bp) => {
        assert.equal(bp.examId, 'rrb-ntpc');
        assert.match(bp.stageId, /rrb-ntpc-(ug|grad)-cbt1/);
        assert.equal(bp.needsClarification, false);
        assert.equal(bp.questionCount, 100);
      }
    },
    {
      text: 'Create RRB NTPC CBT 2 graduate-level mock test',
      check: (bp) => {
        assert.equal(bp.examId, 'rrb-ntpc');
        assert.equal(bp.stageId, 'rrb-ntpc-grad-cbt2');
        assert.equal(bp.examLevel, 'Graduate');
        assert.equal(bp.questionCount, 120);
        assert.equal(bp.needsClarification, false);
      }
    },
    {
      text: 'Generate SSC CGL Tier 1 full-length mock test',
      check: (bp) => {
        assert.equal(bp.examId, 'ssc-cgl');
        assert.equal(bp.stageId, 'ssc-cgl-tier1');
        assert.equal(bp.questionCount, 100);
        assert.equal(bp.marksPerQuestion, 2);
        assert.equal(bp.negativeMarking, 0.5);
      }
    },
    {
      text: 'Give me 50 important expected questions for SSC CHSL',
      check: (bp) => {
        assert.equal(bp.examId, 'ssc-chsl');
        assert.equal(bp.mockType, 'expected');
        assert.equal(bp.questionCount, 50);
        assert.equal(bp.sourceTargets.VERIFIED_PYQ, 0);
        assert.ok(bp.sourceTargets.EXPECTED_QUESTION > 0);
      }
    },
    {
      text: 'Generate APPSC Group 2 screening test',
      check: (bp) => {
        assert.equal(bp.examId, 'appsc-group-2');
        assert.equal(bp.stageId, 'appsc-group2-prelims');
        assert.equal(bp.questionCount, 150);
      }
    },
    {
      text: 'Create Telangana Group 2 mock test',
      check: (bp) => {
        assert.equal(bp.examId, 'tgpsc-group-2');
        assert.equal(bp.needsClarification, false);
      }
    },
    {
      text: 'Generate ISRO Computer Science technical questions',
      check: (bp) => {
        assert.equal(bp.examId, 'isro-icrb');
        assert.ok(bp.subjectIds.includes('computer-science'));
      }
    },
    {
      text: 'Give previous-year-pattern reasoning questions',
      check: (bp) => {
        assert.equal(bp.mockType, 'pyq_mix');
        assert.ok(bp.subjectIds.includes('reasoning'));
      }
    },
    {
      text: 'Generate difficult mathematics questions',
      check: (bp) => {
        assert.equal(bp.difficulty, 'Difficult');
        assert.ok(bp.subjectIds.includes('quantitative-aptitude'));
      }
    },
    {
      text: 'Create a mock test based on my weak topics',
      check: (bp) => {
        assert.equal(bp.mockType, 'weak_topic');
        assert.ok(bp.sectionsPlan.length >= 1);
      }
    },
    {
      text: 'Create a mock test using the last five years of previous papers',
      check: (bp) => {
        assert.equal(bp.mockType, 'pyq_mix');
        assert.equal(bp.lastYears, 5);
      }
    }
  ];

  for (const { text, check } of prompts) {
    assert.equal(isMockTestGenerationIntent(text), true, `Expected mock intent for: ${text}`);
    const parsed = parseNaturalLanguageMockRequest(text, {
      weakTopics: [
        { topic: 'Time & Work', topicId: 'time-speed-distance-work', subjectId: 'quantitative-aptitude' },
        { topic: 'Indian Polity', topicId: 'indian-polity', subjectId: 'general-knowledge' }
      ]
    });
    check(parsed);
  }
});

test('2. NLU triggers clarification only when essential exam detail is genuinely ambiguous', () => {
  const ambiguous = parseNaturalLanguageMockRequest('Create a mock test');
  assert.equal(ambiguous.needsClarification, true);
  assert.ok(ambiguous.ambiguities.length >= 1);

  const rrbBroad = parseNaturalLanguageMockRequest('Create RRB NTPC mock test');
  assert.equal(rrbBroad.needsClarification, true);
  assert.equal(rrbBroad.ambiguities[0].field, 'stageId');

  // Non-mock study question must not trigger mock generation
  assert.equal(isMockTestGenerationIntent('Explain Fundamental Rights under Article 14 to 18'), false);
});

test('3. Official Exam Pattern Engine consistency across all 36+ competitive exams', () => {
  assert.ok(EXAM_HIERARCHY.length >= 35, `Expected >= 35 exams, got ${EXAM_HIERARCHY.length}`);

  for (const exam of EXAM_HIERARCHY) {
    assert.ok(exam.examId && exam.name && exam.agency, `Missing metadata on ${exam.examId}`);
    assert.ok(Array.isArray(exam.stages) && exam.stages.length > 0, `No stages on ${exam.examId}`);
    for (const stage of exam.stages) {
      assert.ok(stage.durationMinutes > 0, `Invalid duration on ${stage.stageId}`);
      assert.ok(stage.totalQuestions > 0, `Invalid totalQuestions on ${stage.stageId}`);
      assert.ok(stage.marksPerQuestion > 0, `Invalid marksPerQuestion on ${stage.stageId}`);
      assert.ok(stage.negativeMarking >= 0, `Invalid negativeMarking on ${stage.stageId}`);
      if (Array.isArray(stage.sections) && stage.sections.length > 0) {
        const sum = stage.sections.reduce((acc, s) => acc + (Number(s.count) || 0), 0);
        assert.equal(sum, stage.totalQuestions, `Section sum (${sum}) != totalQuestions (${stage.totalQuestions}) on ${stage.stageId}`);
      }
    }
  }

  // Dynamic custom exam merge works without code edits
  const customExam = {
    examId: 'custom-ap-revenue-test',
    name: 'AP Revenue Special Test',
    shortName: 'AP Revenue',
    agency: 'APPSC',
    isCustom: true,
    stages: [
      {
        stageId: 'custom-ap-rev-p1',
        name: 'Paper 1',
        totalQuestions: 50,
        totalMarks: 50,
        durationMinutes: 60,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        sections: [{ id: 'gk', name: 'General Knowledge', subjectIds: ['general-knowledge'], count: 50 }]
      }
    ]
  };
  const merged = mergeHierarchyWithCustom(EXAM_HIERARCHY, [customExam]);
  const resolved = getExamStageConfig('custom-ap-rev-p1', merged);
  assert.equal(resolved?.exam?.examId, 'custom-ap-revenue-test');
});

test('4. Quality validation rejects duplicate stems, bad keys, fabricated PYQs & incomplete Telugu', () => {
  const validMcq = {
    id: 'q1',
    questionType: 'MCQ',
    sourceType: SOURCE_TYPES.PYQ_PATTERN,
    question: { en: 'If a train travels 180 km in 3 hours, what is its average speed?', te: '' },
    options: { A: '45 km/h', B: '50 km/h', C: '60 km/h', D: '75 km/h' },
    correctOptionId: 'C',
    explanation: { en: 'Speed = Distance / Time = 180 / 3 = 60 km/h.' }
  };
  assert.equal(validateGeneratedQuestion(validMcq, { language: 'en', isAiGenerated: true }).valid, true);

  // Near-duplicate stem (>= 0.72 similarity) rejected
  const duplicateMcq = {
    ...validMcq,
    id: 'q2',
    question: { en: 'If a train travels 180 km in 3 hours what is its average speed?' }
  };
  assert.ok(computeStemSimilarity(validMcq.question.en, duplicateMcq.question.en) >= 0.72);
  const deduped = filterAndDeduplicateBatch([validMcq, duplicateMcq], [], { language: 'en', isAiGenerated: true });
  assert.equal(deduped.accepted.length, 1);
  assert.equal(deduped.rejected.length, 1);

  // AI cannot tag itself as VERIFIED_PYQ
  const spoofedPyq = { ...validMcq, sourceType: SOURCE_TYPES.VERIFIED_PYQ };
  assert.equal(validateGeneratedQuestion(spoofedPyq, { language: 'en', isAiGenerated: true }).valid, false);

  // Bilingual requires genuine Telugu script
  const missingTe = { ...validMcq, questionTe: '' };
  assert.equal(validateGeneratedQuestion(missingTe, { language: 'bilingual', isAiGenerated: true }).valid, false);

  // Numeric correctAnswer (0..3) support works seamlessly
  const numericKeyMcq = {
    ...validMcq,
    correctOptionId: undefined,
    correctAnswer: 2
  };
  assert.equal(validateGeneratedQuestion(numericKeyMcq, { language: 'en', isAiGenerated: true }).valid, true);

  // MSQ & NAT checks
  const validMsq = {
    questionType: 'MSQ',
    sourceType: SOURCE_TYPES.CONCEPT_PRACTICE,
    question: { en: 'Which of the following protocols operate at the Transport Layer of OSI?' },
    options: { A: 'TCP', B: 'HTTP', C: 'UDP', D: 'ARP' },
    correctOptionIds: ['A', 'C'],
    explanation: { en: 'Both TCP and UDP operate at the Transport Layer (Layer 4).' }
  };
  assert.equal(validateGeneratedQuestion(validMsq, { language: 'en', isAiGenerated: true }).valid, true);

  const validNat = {
    questionType: 'NAT',
    sourceType: SOURCE_TYPES.CONCEPT_PRACTICE,
    question: { en: 'Find the sum of eigenvalues of a 2x2 matrix with trace 14.' },
    numericAnswer: 14,
    tolerance: 0.01,
    explanation: { en: 'The sum of eigenvalues of a square matrix equals its trace, which is 14.' }
  };
  assert.equal(validateGeneratedQuestion(validNat, { language: 'en', isAiGenerated: true }).valid, true);
});

test('5. Multi-type scoring & CBT analytics compute marks, negative deductions, difficulty & weak topics accurately', () => {
  const questions = [
    {
      id: 'q-mcq-1',
      questionType: 'MCQ',
      subjectId: 'quantitative-aptitude',
      sectionName: 'Mathematics',
      topic: 'Percentage',
      difficulty: 'Easy',
      sourceType: SOURCE_TYPES.VERIFIED_PYQ,
      correctAnswer: 'B',
      marksPerQuestion: 2,
      negativeMarkingPerQuestion: 0.5
    },
    {
      id: 'q-mcq-2',
      questionType: 'MCQ',
      subjectId: 'reasoning',
      sectionName: 'Reasoning',
      topic: 'Syllogism',
      difficulty: 'Difficult',
      sourceType: SOURCE_TYPES.EXPECTED_QUESTION,
      correctAnswer: 1, // numeric index 1 -> B
      marksPerQuestion: 2,
      negativeMarkingPerQuestion: 0.5
    },
    {
      id: 'q-msq-1',
      questionType: 'MSQ',
      subjectId: 'computer-science',
      sectionName: 'Computer Science',
      topic: 'Operating Systems',
      difficulty: 'Moderate',
      sourceType: SOURCE_TYPES.CONCEPT_PRACTICE,
      correctOptionIds: ['A', 'C'],
      marksPerQuestion: 2,
      negativeMarkingPerQuestion: 0
    },
    {
      id: 'q-nat-1',
      questionType: 'NAT',
      subjectId: 'quantitative-aptitude',
      sectionName: 'Mathematics',
      topic: 'Time & Work',
      difficulty: 'Moderate',
      sourceType: SOURCE_TYPES.PYQ_PATTERN,
      numericAnswer: 12.5,
      tolerance: 0.05,
      marksPerQuestion: 2,
      negativeMarkingPerQuestion: 0
    }
  ];

  // Check individual evaluation
  assert.equal(evaluateQuestionResponse(questions[1], 'B').correct, true);
  assert.equal(evaluateQuestionResponse(questions[2], ['C', 'A']).correct, true);
  assert.equal(evaluateQuestionResponse(questions[2], ['A']).correct, false);
  assert.equal(evaluateQuestionResponse(questions[3], '12.52').correct, true);

  const selectedAnswers = {
    'q-mcq-1': 'A', // wrong (-0.5)
    'q-mcq-2': 'B', // correct (+2)
    'q-msq-1': ['A', 'C'], // correct (+2)
    'q-nat-1': '12.50' // correct (+2)
  };
  const timeMap = { 'q-mcq-1': 30, 'q-mcq-2': 45, 'q-msq-1': 60, 'q-nat-1': 25 };

  const analytics = computeTestResultAnalytics(questions, selectedAnswers, timeMap, { marksPerQuestion: 2, negativeMarking: 0.5 }, 160);
  assert.equal(analytics.stats.correct, 3);
  assert.equal(analytics.stats.incorrect, 1);
  assert.equal(analytics.stats.score, 5.5); // 6 earned - 0.5 deducted
  assert.equal(analytics.stats.avgTimePerQuestion, 40); // 160 / 4
  assert.equal(analytics.weakTopics.some((t) => t.topic === 'Percentage'), true);
  assert.equal(analytics.strongTopics.some((t) => t.topic === 'Syllogism'), true);
  assert.equal(analytics.sources.length, 4);
  assert.equal(analytics.difficulties.length, 3);
});

test('6. Expected-only mix never requests VERIFIED_PYQ quota', () => {
  const mix = computeDefaultSourceMix('expected', 'ssc-cgl', 50);
  assert.equal(mix.VERIFIED_PYQ, 0);
  assert.equal(mix.PYQ_PATTERN + mix.EXPECTED_QUESTION, 50);
});
