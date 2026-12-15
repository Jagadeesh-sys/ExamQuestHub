import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

import {
  CANONICAL_SUBJECTS,
  SUBJECT_TOPIC_TREE,
  EXAM_HIERARCHY,
  getExamStageConfig
} from '../src/constants/examHierarchy.js';
import {
  classifyQuestionConceptually,
  extractProvenance
} from '../src/utils/questionClassifier.js';
import {
  isPlayableQuestion,
  generateOfficialFullMock,
  generateCustomOrPracticeMock
} from '../src/services/questionSelectionEngine.js';

const DATA_DIR = path.resolve(process.cwd(), 'public/data');

async function loadJsonBank(fileName) {
  const raw = await fs.readFile(path.join(DATA_DIR, fileName), 'utf8');
  return JSON.parse(raw);
}

test('Exam Hierarchy has 7 canonical subjects and 43 canonical topics', () => {
  assert.equal(CANONICAL_SUBJECTS.length, 7);
  const totalTopics = Object.values(SUBJECT_TOPIC_TREE).reduce(
    (sum, list) => sum + list.length,
    0
  );
  assert.equal(totalTopics, 43);

  assert.ok(EXAM_HIERARCHY.some((e) => e.examId === 'ssc-cgl'));
  assert.ok(EXAM_HIERARCHY.some((e) => e.examId === 'ssc-chsl'));
  assert.ok(EXAM_HIERARCHY.some((e) => e.examId === 'ssc-mts'));
  assert.ok(EXAM_HIERARCHY.some((e) => e.examId === 'rrb-ntpc'));
  assert.ok(EXAM_HIERARCHY.some((e) => e.examId === 'rrb-group-d'));
  assert.ok(EXAM_HIERARCHY.some((e) => e.examId === 'appsc-group-2'));
});

test('Conceptual classifier separates confusing terms (RAM vs Ram seating, circular table, biological vs computer virus)', () => {
  const ramComputer = classifyQuestionConceptually({
    id: 'test-cs-ram',
    question: { en: 'Which type of memory is RAM (Random Access Memory) in a computer CPU?' },
    options: { en: ['Volatile Primary Memory', 'Optical Disk', 'Hard Drive', 'Printer Buffer'] }
  });
  assert.equal(ramComputer.subjectId, 'computer-science');

  const ramSeating = classifyQuestionConceptually({
    id: 'test-reas-ram',
    question: { en: 'Ram sits third to the left of Shyam around a circular table facing the centre.' },
    options: { en: ['Mohan', 'Sita', 'Gita', 'Ravi'] }
  });
  assert.equal(ramSeating.subjectId, 'reasoning');
  assert.equal(ramSeating.topicId, 'puzzles-seating');

  const bioVirus = classifyQuestionConceptually({
    id: 'test-bio-virus',
    question: { en: 'AIDS is caused by which type of pathogen/virus attacking T-lymphocytes?' },
    options: { en: ['Retrovirus (HIV)', 'Bacteria', 'Protozoa', 'Fungus'] }
  });
  assert.equal(bioVirus.subjectId, 'general-science');
  assert.equal(bioVirus.topicId, 'biology');

  const csVirus = classifyQuestionConceptually({
    id: 'test-cs-virus',
    question: { en: 'Which software protects a network against trojan malware and computer virus attacks?' },
    options: { en: ['Antivirus & Firewall', 'Compiler', 'Spreadsheet', 'Assembler'] }
  });
  assert.equal(csVirus.subjectId, 'computer-science');

  const mathPct = classifyQuestionConceptually({
    id: 'test-math-pct',
    question: { en: 'If the population of a town increases by 20% in the first year and 10% in the second year, find the net percentage increase.' },
    options: { en: ['32%', '30%', '28%', '35%'] }
  });
  assert.equal(mathPct.subjectId, 'quantitative-aptitude');
  assert.equal(mathPct.topicId, 'percentage-profit-loss');
  assert.equal(mathPct.subtopic, 'Percentage');

  const polityArt21 = classifyQuestionConceptually({
    id: 'test-polity-art21',
    question: { en: 'Article 21 of the Indian Constitution guarantees which Fundamental Right?' },
    options: { en: ['Protection of Life and Personal Liberty', 'Right to Equality', 'Right to Property', 'Uniform Civil Code'] }
  });
  assert.equal(polityArt21.subjectId, 'general-knowledge');
  assert.equal(polityArt21.topicId, 'indian-polity');

  const capitalGeo = classifyQuestionConceptually({
    id: 'test-geo-capital',
    question: { en: 'What is the capital city of Australia?' },
    options: { en: ['Canberra', 'Sydney', 'Melbourne', 'Perth'] }
  });
  assert.equal(capitalGeo.subjectId, 'general-knowledge');
  assert.equal(capitalGeo.topicId, 'geography');
});

test('Provenance vs Exam Eligibility isolates regional APPSC & English questions accurately', () => {
  const apRegional = {
    id: 'appsc-2025-p1-q1',
    examType: 'APPSC Group II',
    examName: 'APPSC Group-2 Paper-1 (2025)',
    question: { en: 'Under the Andhra Pradesh Reorganisation Act 2014, Polavaram Irrigation Project was declared a National Project.' },
    options: { en: ['Section 90', 'Section 45', 'Section 12', 'Section 5'] }
  };
  const apCls = classifyQuestionConceptually(apRegional);
  assert.ok(apCls.eligibleExams.includes('appsc-group2-mains-p1'));
  assert.ok(!apCls.eligibleExams.includes('ssc-cgl-tier1'));
  assert.ok(!apCls.eligibleExams.includes('rrb-ntpc-ug-cbt1'));

  const englishQ = {
    id: 'ssc-cgl-2020-eng-1',
    examType: 'SSC CGL',
    sectionName: 'English Comprehension',
    question: { en: 'Select the most appropriate synonym of the word ABUNDANT.' },
    options: { en: ['Plentiful', 'Scarce', 'Meager', 'Rare'] }
  };
  const engCls = classifyQuestionConceptually(englishQ);
  assert.equal(engCls.subjectId, 'english-language');
  assert.ok(engCls.eligibleExams.includes('ssc-cgl-tier1'));
  assert.ok(!engCls.eligibleExams.includes('rrb-ntpc-ug-cbt1'));
  assert.ok(!engCls.eligibleExams.includes('rrb-group-d-cbt'));

  const prov = extractProvenance(apRegional);
  assert.equal(prov.originExamId, 'appsc-group-2');
});

test('bankManifest.json integrity and non-destructive normalized JSON files across disk', async () => {
  const manifest = await loadJsonBank('bankManifest.json');
  assert.equal(manifest.version, 2);
  assert.equal(manifest.stats.totalQuestions, 18900);
  assert.equal(manifest.stats.totalShifts, 214);
  assert.equal(manifest.stats.totalSubtopics, 43);
  assert.ok(manifest.confidenceTiers.HIGH > 10000);
  assert.ok(manifest.confidenceTiers.REVIEW > 0);
  assert.ok(manifest.confidenceTiers.MANUAL_REVIEW > 0);
  assert.ok(Array.isArray(manifest.shifts) && manifest.shifts.length === 214);

  const validTopicsBySub = Object.fromEntries(
    Object.entries(SUBJECT_TOPIC_TREE).map(([sub, list]) => [sub, new Set(list.map((t) => t.id))])
  );

  const bankFiles = [
    'rrbNtpcUg2024Full.json',
    'rrbNtpcGraduate2024Full.json',
    'rrbNtpcGraduate2025Full.json',
    'sscCgl2020Full.json',
    'sscCgl2026Full.json',
    'rrbGroupD2025Full.json',
    'appscGroup2Prelims2024Full.json',
    'appscGroup2Paper12025Full.json',
    'appscGroup2Paper22025Full.json'
  ];

  for (const fileName of bankFiles) {
    const bank = await loadJsonBank(fileName);
    assert.ok(Array.isArray(bank.questions) && bank.questions.length > 0);
    for (const q of bank.questions) {
      assert.ok(q.id, `${fileName} missing id`);
      assert.ok(q.subjectId && validTopicsBySub[q.subjectId], `${fileName} ${q.id} invalid subjectId=${q.subjectId}`);
      assert.ok(
        q.topicId && q.topicId !== 'NONE' && validTopicsBySub[q.subjectId].has(q.topicId),
        `${fileName} ${q.id} uncanonical or mismatched topicId=${q.topicId} for subjectId=${q.subjectId}`
      );
      assert.ok(Array.isArray(q.eligibleExams));
      assert.ok(q.provenance && q.provenance.originExamId);
    }
  }
});

test('Official Full-Length Mock Generation matches stage patterns & marking rules across SSC, RRB, APPSC', async () => {
  const [ugBank, gradBank, groupDBank, ssc20Bank, ssc26Bank, appscPrelims, appscP1, appscP2] =
    await Promise.all([
      loadJsonBank('rrbNtpcUg2024Full.json'),
      loadJsonBank('rrbNtpcGraduate2025Full.json'),
      loadJsonBank('rrbGroupD2025Full.json'),
      loadJsonBank('sscCgl2020Full.json'),
      loadJsonBank('sscCgl2026Full.json'),
      loadJsonBank('appscGroup2Prelims2024Full.json'),
      loadJsonBank('appscGroup2Paper12025Full.json'),
      loadJsonBank('appscGroup2Paper22025Full.json')
    ]);

  const pool = [
    ...ugBank.questions,
    ...gradBank.questions,
    ...groupDBank.questions,
    ...ssc20Bank.questions,
    ...ssc26Bank.questions,
    ...appscPrelims.questions,
    ...appscP1.questions,
    ...appscP2.questions
  ];

  // SSC CGL Tier-1: 100 Qs, +2 / -0.5, 200 Marks
  const sscT1 = generateOfficialFullMock(pool, 'ssc-cgl-tier1');
  assert.equal(sscT1.questions.length, 100);
  assert.equal(sscT1.meta.totalMarks, 200);
  assert.equal(sscT1.meta.timeMinutes, 60);
  assert.ok(sscT1.questions.every((q) => q.marksPerQuestion === 2 && q.negativeMarkingPerQuestion === 0.5));
  assert.ok(sscT1.questions.every(isPlayableQuestion));

  // SSC CGL Tier-2: 150 Qs (30+30+45+25+20), +3 / -1, 450 Marks
  const sscT2 = generateOfficialFullMock(pool, 'ssc-cgl-tier2');
  assert.equal(sscT2.questions.length, 150);
  assert.equal(sscT2.meta.totalMarks, 450);
  assert.ok(sscT2.questions.every((q) => q.marksPerQuestion === 3 && q.negativeMarkingPerQuestion === 1));

  // SSC MTS: 90 Qs, Session 1 (+3 / 0) vs Session 2 (+3 / -1)
  const sscMts = generateOfficialFullMock(pool, 'ssc-mts-cbe');
  assert.equal(sscMts.questions.length, 90);
  assert.equal(sscMts.meta.totalMarks, 270);
  const session1Qs = sscMts.questions.filter((q) => String(q.sectionName || '').includes('Session 1:'));
  const session2Qs = sscMts.questions.filter((q) => String(q.sectionName || '').includes('Session 2:'));
  assert.equal(session1Qs.length, 40);
  assert.equal(session2Qs.length, 50);
  assert.ok(session1Qs.every((q) => q.negativeMarkingPerQuestion === 0));
  assert.ok(session2Qs.every((q) => q.negativeMarkingPerQuestion === 1));

  // RRB NTPC UG CBT-1: 100 Qs (30 Quant + 30 Reas + 40 GA), NO English questions!
  const ntpcUg = generateOfficialFullMock(pool, 'rrb-ntpc-ug-cbt1');
  assert.equal(ntpcUg.questions.length, 100);
  assert.equal(ntpcUg.meta.totalMarks, 100);
  assert.ok(ntpcUg.questions.every((q) => q.subjectId !== 'english-language'));

  // RRB Group D CBT: 100 Qs (25 Sci + 25 Math + 30 Reas + 20 GA/CA)
  const groupD = generateOfficialFullMock(pool, 'rrb-group-d-cbt');
  assert.equal(groupD.questions.length, 100);
  assert.equal(groupD.meta.totalMarks, 100);
  assert.ok(groupD.questions.every((q) => q.subjectId !== 'english-language'));

  // APPSC Group 2 Prelims: 150 Qs (exact official exam stage config check)
  const appscConfig = getExamStageConfig('appsc-group2-prelims');
  assert.equal(appscConfig.stage.totalQuestions, 150);
  assert.equal(appscConfig.stage.durationMinutes, 150);
});

test('Custom Mock Filter & Playability Guard exclude corrupted/empty questions', () => {
  const broken = {
    id: 'broken-q-1',
    question: { en: '' },
    options: { en: ['A', '', '', ''] },
    qualityFlags: ['EMPTY_QUESTION_TEXT', 'MISSING_OPTIONS']
  };
  assert.equal(isPlayableQuestion(broken), false);

  const valid = {
    id: 'valid-q-1',
    subjectId: 'quantitative-aptitude',
    topicId: 'percentage',
    classificationConfidence: 96,
    eligibleExams: ['ssc-cgl-tier1'],
    question: { en: 'What is 25% of 400?' },
    options: { en: ['100', '80', '120', '90'] }
  };
  assert.equal(isPlayableQuestion(valid), true);

  const custom = generateCustomOrPracticeMock([broken, valid], {
    examStageId: 'ssc-cgl-tier1',
    subjectIds: ['quantitative-aptitude'],
    topicIds: ['percentage'],
    count: 10
  });
  assert.equal(custom.questions.length, 1);
  assert.equal(custom.questions[0].id, 'valid-q-1');
  assert.equal(custom.shortfall, 9);
});

test('Custom Mock Builder balances multi-subject quotas and handles sparse Hard/IMPORTANT filters cleanly', async () => {
  const [ugBank, gradBank, ssc20Bank, ssc26Bank] = await Promise.all([
    loadJsonBank('rrbNtpcUg2024Full.json'),
    loadJsonBank('rrbNtpcGraduate2025Full.json'),
    loadJsonBank('sscCgl2020Full.json'),
    loadJsonBank('sscCgl2026Full.json')
  ]);

  const synthWithoutProvenance = {
    id: 'ca-compendium-no-prov-1',
    subjectId: 'current-affairs',
    topicId: 'current-affairs-national',
    classificationConfidence: 95,
    questionType: 'PRACTICE',
    difficulty: 'Hard',
    year: 2026,
    examName: 'Current Affairs 2026',
    question: { en: 'Which country hosted the G20 Leaders Summit in 2025?' },
    options: { en: ['South Africa', 'Brazil', 'India', 'Italy'] }
  };

  const pool = [
    synthWithoutProvenance,
    ...ugBank.questions,
    ...gradBank.questions,
    ...ssc20Bank.questions,
    ...ssc26Bank.questions
  ];

  // 1. Balanced multi-subject quota (30 Qs across 3 subjects -> 10 each)
  const balanced = generateCustomOrPracticeMock(pool, {
    examStageId: 'all',
    subjectIds: ['quantitative-aptitude', 'reasoning', 'general-knowledge'],
    questionType: 'PYQ',
    difficulty: 'All',
    count: 30
  });
  assert.equal(balanced.questions.length, 30);
  const subCounts = {};
  for (const q of balanced.questions) {
    subCounts[q.subjectId] = (subCounts[q.subjectId] || 0) + 1;
  }
  assert.equal(subCounts['quantitative-aptitude'], 10);
  assert.equal(subCounts['reasoning'], 10);
  assert.equal(subCounts['general-knowledge'], 10);

  // 2. Sparse Hard + IMPORTANT filter with legacy topic alias should top-up cleanly from matching topic/subject
  const sparseHard = generateCustomOrPracticeMock(pool, {
    examStageId: 'ssc-cgl-tier1',
    subjectIds: ['quantitative-aptitude'],
    topicIds: ['percentage'],
    difficulty: 'Hard',
    questionType: 'IMPORTANT',
    count: 20
  });
  assert.equal(sparseHard.questions.length, 20);
  assert.ok(sparseHard.questions.every((q) => q.subjectId === 'quantitative-aptitude'));

  // 3. Question without .provenance should work safely with extractProvenance
  const prov = extractProvenance(synthWithoutProvenance);
  assert.ok(prov && typeof prov.originExamName === 'string');

  // 4. summarizeIncludedExams must never emit duplicate labels for mixed-year Current Affairs 2025-2026
  const { summarizeIncludedExams } = await import('../src/services/rrbMockService.js');
  const summary = summarizeIncludedExams([
    { id: 'dec25-1', examName: 'Current Affairs 2025-2026', examYear: '2025' },
    { id: 'jan26-1', examName: 'Current Affairs 2025-2026', examYear: '2026' }
  ]);
  const labels = summary.includedExams.map((e) => e.label);
  assert.equal(new Set(labels).size, labels.length);
  assert.equal(summary.includedExams.length, 1);
  assert.equal(summary.includedExams[0].label, 'Current Affairs 2025-2026');
  assert.equal(summary.includedExams[0].count, 2);
});

test('RRB Station Master 2026 syllabus matches exact CBT pattern, subject/topic counts, CBAT rules, merit weightage, and provisional verification safeguard', async () => {
  const { INITIAL_EXAM_SYLLABI, mergeSyllabiWithInitial } = await import('../src/data/syllabus/syllabusRegistry.js');

  const sm = INITIAL_EXAM_SYLLABI.find((e) => e.id === 'rrb-station-master');
  assert.ok(sm, 'rrb-station-master must exist in INITIAL_EXAM_SYLLABI');
  assert.equal(sm.name, 'RRB Station Master 2026');
  assert.equal(sm.authority, 'Railway Recruitment Board (RRB)');
  assert.equal(sm.examMode, 'Computer Based Test (CBT)');
  assert.equal(sm.questionType, 'Multiple Choice Questions (MCQs)');
  assert.equal(sm.duration, '120 Minutes');

  // CBT Exam Pattern: 60 + 20 + 20 = 100
  assert.equal(sm.examPattern.length, 1);
  const sections = sm.examPattern[0].sections;
  assert.equal(sections.length, 3);
  assert.equal(sections[0].questions, 60);
  assert.equal(sections[1].questions, 20);
  assert.equal(sections[2].questions, 20);
  assert.equal(sm.examPattern[0].total.questions, 100);
  assert.equal(sm.examPattern[0].total.marks, 100);

  // Subject 1, 2, 3 topic counts
  assert.equal(sm.subjects.length, 3);
  const s1Math = sm.subjects[0].chapters.find((c) => c.id === 'sm-mathematics');
  const s1Phys = sm.subjects[0].chapters.find((c) => c.id === 'sm-basic-science-physics');
  const s1Data = sm.subjects[0].chapters.find((c) => c.id === 'sm-data-analysis-interpretation');
  const s2Logic = sm.subjects[1].chapters.find((c) => c.id === 'sm-logical-reasoning');
  const s2Rc = sm.subjects[1].chapters.find((c) => c.id === 'sm-reading-comprehension');
  const s3Mental = sm.subjects[2].chapters.find((c) => c.id === 'sm-mental-reasoning-core');

  assert.equal(s1Math.subtopics.length, 17);
  assert.equal(s1Phys.subtopics.length, 10);
  assert.equal(s1Data.subtopics.length, 11);
  assert.equal(s2Logic.subtopics.length, 8);
  assert.equal(s2Rc.subtopics.length, 13);
  assert.equal(s3Mental.subtopics.length, 7);

  // Additional preparation chapters are clearly marked recommended (separate from provisional official list)
  assert.ok(sm.subjects.every((s) => s.chapters.some((c) => c.topicType === 'recommended')));

  // CBAT & Final Selection Weightage
  assert.ok(sm.cbatDetails && sm.cbatDetails.rules.length === 5);
  assert.equal(sm.medicalStandardBadge, 'A-2');
  assert.deepEqual(sm.meritWeightage, [
    { stage: 'Computer Based Test (CBT)', weightage: '70%' },
    { stage: 'Computer Based Aptitude Test (CBAT)', weightage: '30%' }
  ]);

  // Provisional / anti-fabrication safeguard
  assert.ok(sm.verificationStatus.toLowerCase().includes('provisional'));
  assert.ok(!sm.verificationStatus.toLowerCase().includes('verified 2026'));
  assert.equal(sm.officialSyllabusPdfUrl, null);
  assert.ok(sm.notificationNumber && sm.notificationPublicationDate);

  // Stale v2026.1 cache must not overwrite v2026.2 rrb-station-master
  const merged = mergeSyllabiWithInitial([
    { id: 'rrb-station-master', examCode: 'RRB-SM', syllabusVersion: 'v2026.1', verificationStatus: 'Verified 2026' }
  ]);
  const mergedSm = merged.find((e) => e.id === 'rrb-station-master');
  assert.equal(mergedSm.syllabusVersion, 'v2026.2');
  assert.equal(mergedSm.examPattern[0].total.questions, 100);
});

test('Stub/placeholder detection rejects all broken PDF stubs while preserving valid short questions', () => {
  const stubCases = [
    { id: 'stub-1', question: { en: 'Official Question ID: 81616112625 (Reference Shift 1, Q.4)' }, options: { en: ['A', 'B', 'C', 'D'] } },
    { id: 'stub-2', question: { en: '[Diagram / Equation Question — Refer to the official question paper PDF]' }, options: { en: ['A', 'B', 'C', 'D'] } },
    { id: 'stub-3', question: { en: 'Simplify:' }, options: { en: ['1', '2', '3', '4'] } },
    { id: 'stub-4', question: { en: 'The value of' }, options: { en: ['1', '2', '3', '4'] } },
    { id: 'stub-5', question: { en: ':2997' }, options: { en: ['1', '2', '3', '4'] } },
    { id: 'stub-6', question: { en: '.' }, options: { en: ['1', '2', '3', '4'] } },
    { id: 'stub-7', question: { en: 'Solve the equation below' }, options: { en: ['Option A (Diagram/Equation)', 'Option B', 'Option C', 'Option D'] } },
    { id: 'stub-8', question: { en: 'Valid stem with missing options' }, options: { en: ['Only 1', 'Only 2', '', ''] } }
  ];
  for (const s of stubCases) {
    assert.equal(isPlayableQuestion(s), false, `Expected unplayable for ${s.id}`);
  }

  const validShortQuestions = [
    { id: 'short-1', question: { en: 'Granite is a/an :' }, options: { en: ['Igneous rock', 'Sedimentary rock', 'Metamorphic rock', 'Mineral ore'] } },
    { id: 'short-2', question: { en: 'The Milindapanho is a:' }, options: { en: ['Buddhist text', 'Jain scripture', 'Vedic hymn', 'Epic poem'] } }
  ];
  for (const v of validShortQuestions) {
    assert.equal(isPlayableQuestion(v), true, `Expected playable for ${v.id}`);
  }
});

test('Edge-case topic disambiguation separates CS, Reasoning, Quant, Science, GK, and CA accurately', () => {
  // 1. VB-G RAM G scheme & Interpreter of Maladies novel must NOT leak into computer-science
  const vbg = classifyQuestionConceptually({
    id: 'edge-vbg',
    question: { en: 'Under the VB:G RAM G Act, 2025, how many days of guaranteed wage employment are provided?' },
    options: { en: ['100 days', '125 days', '150 days', '90 days'] }
  });
  assert.notEqual(vbg.subjectId, 'computer-science');

  const jhumpa = classifyQuestionConceptually({
    id: 'edge-novel',
    question: { en: 'Who is the author of the book Interpreter of Maladies?' },
    options: { en: ['Jhumpa Lahiri', 'Anita Desai', 'Arundhati Roy', 'Kiran Desai'] }
  });
  assert.notEqual(jhumpa.subjectId, 'computer-science');

  // 2. Genuine MS Excel / Computer questions
  const excel = classifyQuestionConceptually({
    id: 'edge-excel',
    question: { en: 'Which view in MS Excel 365 lets you adjust Page Break boundaries before printing?' },
    options: { en: ['Page Break Preview', 'Normal View', 'Reading View', 'Slide Sorter'] }
  });
  assert.equal(excel.subjectId, 'computer-science');

  // 3. Weekly Scheduling Puzzle vs Order/Ranking vs Odd-one-out Letter Cluster vs Syllogism
  const weeklyPuzzle = classifyQuestionConceptually({
    id: 'edge-weekly',
    question: { en: 'Seven friends A, B, C, D, E, F and G visit a library on a different day of the same week starting from Monday to Sunday.' },
    options: { en: ['Tuesday', 'Wednesday', 'Thursday', 'Friday'] }
  });
  assert.equal(weeklyPuzzle.subjectId, 'reasoning');
  assert.equal(weeklyPuzzle.topicId, 'puzzles-seating');

  const ranking = classifyQuestionConceptually({
    id: 'edge-ranking',
    question: { en: 'In a row of 79 students, Rahul is 37th from right end. Find his rank from the left end.' },
    options: { en: ['43rd', '42nd', '44th', '41st'] }
  });
  assert.equal(ranking.subjectId, 'reasoning');
  assert.equal(ranking.topicId, 'blood-relations-directions');

  const oddLetter = classifyQuestionConceptually({
    id: 'edge-odd-letter',
    question: { en: 'Four letter-clusters have been given, out of which three are alike in some manner and one is different. Select the letter-cluster that is different.' },
    options: { en: ['TVQX', 'NPKR', 'BDYF', 'XZTB'] }
  });
  assert.equal(oddLetter.subjectId, 'reasoning');
  assert.equal(oddLetter.topicId, 'analogies-classification');

  const syllo = classifyQuestionConceptually({
    id: 'edge-syllo',
    question: { en: 'Read the given statements and conclusions carefully. Statements: All sweater are jacket. Conclusions: Some coat are jacket.' },
    options: { en: ['Only I', 'Only II', 'Both', 'Neither'] }
  });
  assert.equal(syllo.subjectId, 'reasoning');
  assert.equal(syllo.topicId, 'syllogism-conclusions');

  // 4. Quant: Trains & Trigonometry vs Economic/Geography false positives
  const trains = classifyQuestionConceptually({
    id: 'edge-trains',
    question: { en: 'Two trains running at 110 km/hr and 120 km/hr in opposite directions cross each other in 12 seconds.' },
    options: { en: ['766.6 m', '650 m', '700 m', '800 m'] }
  });
  assert.equal(trains.subjectId, 'quantitative-aptitude');
  assert.equal(trains.topicId, 'time-speed-distance-work');

  const trig = classifyQuestionConceptually({
    id: 'edge-trig',
    question: { en: 'If sin(θ + 15°) = cos(θ - 15°), find the value of θ.' },
    options: { en: ['45°', '30°', '60°', '15°'] }
  });
  assert.equal(trig.subjectId, 'quantitative-aptitude');
  assert.equal(trig.topicId, 'algebra-trigonometry');

  const econArea = classifyQuestionConceptually({
    id: 'edge-econ-area',
    question: { en: 'Which area of economic activity contributes the largest share to India GDP?' },
    options: { en: ['Services Sector', 'Agriculture', 'Manufacturing', 'Mining'] }
  });
  assert.notEqual(econArea.subjectId, 'quantitative-aptitude');

  const islandsGeo = classifyQuestionConceptually({
    id: 'edge-islands',
    question: { en: 'How many total islands/islets/rocky outcrops are there in the Andaman & Nicobar Islands?' },
    options: { en: ['612', '836', '1002', '742'] }
  });
  assert.equal(islandsGeo.subjectId, 'general-knowledge');
  assert.equal(islandsGeo.topicId, 'geography');

  // 5. General Science: Power plant NOT Biology, Thomson model -> Chemistry, Ethanol oxidation -> Chemistry, IVF -> Biology, Glued tokens
  const solarPlant = classifyQuestionConceptually({
    id: 'edge-solar-plant',
    question: { en: 'Which Indian state hosts the Bhadla Solar Power Plant, one of the largest solar parks?' },
    options: { en: ['Rajasthan', 'Gujarat', 'Karnataka', 'Tamil Nadu'] }
  });
  assert.notEqual(solarPlant.topicId, 'biology');

  const thomson = classifyQuestionConceptually({
    id: 'edge-thomson',
    sectionName: 'General Science',
    question: { en: 'Thomsonʼs model could not explain:' },
    options: { en: ['Electron presence', 'Rutherfordʼs experiment results', 'Atomʼs neutrality', 'Atomʼs mass'] }
  });
  assert.equal(thomson.subjectId, 'general-science');
  assert.equal(thomson.topicId, 'chemistry');

  const ivf = classifyQuestionConceptually({
    id: 'edge-ivf',
    sectionName: 'General Science',
    question: { en: 'A woman undergoes IVF (in vitro fertilization). Where is the fertilised egg implanted?' },
    options: { en: ['Uterus', 'Fallopian tube', 'Ovary', 'Cervix'] }
  });
  assert.equal(ivf.subjectId, 'general-science');
  assert.equal(ivf.topicId, 'biology');

  const gluedPhoto = classifyQuestionConceptually({
    id: 'edge-glued',
    question: { en: 'During the process ofphotosynthesis, which gas is released?' },
    options: { en: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Hydrogen'] }
  });
  assert.equal(gluedPhoto.subjectId, 'general-science');
  assert.equal(gluedPhoto.topicId, 'biology');

  // 6. Current Affairs compendium isolation
  const caRecord = classifyQuestionConceptually({
    id: 'dec25-q18',
    _sourceOrigin: 'current-affairs',
    question: { en: 'In December 2025, which RBI committee reviewed priority sector lending percentage targets?' },
    options: { en: ['Option A', 'Option B', 'Option C', 'Option D'] }
  });
  assert.equal(caRecord.subjectId, 'current-affairs');
});

test('Topic-wise and Custom Mock queries strictly match chosen topics with zero cross-topic leakage or stubs', async () => {
  const [ugBank, ssc20Bank, groupDBank] = await Promise.all([
    loadJsonBank('rrbNtpcUg2024Full.json'),
    loadJsonBank('sscCgl2020Full.json'),
    loadJsonBank('rrbGroupD2025Full.json')
  ]);
  const pool = [...ugBank.questions, ...ssc20Bank.questions, ...groupDBank.questions];

  for (const [subjectId, topicId] of [
    ['quantitative-aptitude', 'percentage-profit-loss'],
    ['reasoning', 'puzzles-seating'],
    ['general-knowledge', 'indian-polity'],
    ['general-science', 'chemistry']
  ]) {
    const res = generateCustomOrPracticeMock(pool, {
      examStageId: 'all',
      subjectIds: [subjectId],
      topicIds: [topicId],
      count: 25
    });
    assert.ok(res.questions.length > 0, `Expected questions for ${subjectId}::${topicId}`);
    assert.ok(res.questions.every((q) => isPlayableQuestion(q)), `Found unplayable stub in ${topicId}`);
    assert.ok(res.questions.every((q) => q.subjectId === subjectId), `Cross-subject leak in ${topicId}`);
    assert.ok(res.questions.every((q) => q.topicId === topicId), `Cross-topic leak in ${topicId}`);
  }
});
