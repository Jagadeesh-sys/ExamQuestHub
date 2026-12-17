/**
 * Intelligent Natural Language Understanding (NLU) & Intent Parser
 * for Competitive Examination Mock Test Generation.
 *
 * Pure JS (zero DOM dependencies) shared across Express server, React UI, and tests.
 */

import {
  CANONICAL_SUBJECTS,
  SUBJECT_TOPIC_TREE,
  EXAM_HIERARCHY,
  mergeHierarchyWithCustom
} from '../src/constants/examHierarchy.js';

export const SOURCE_TYPES = {
  VERIFIED_PYQ: 'VERIFIED_PYQ',
  PYQ_PATTERN: 'PYQ_PATTERN',
  EXPECTED_QUESTION: 'EXPECTED_QUESTION',
  CONCEPT_PRACTICE: 'CONCEPT_PRACTICE'
};

export const QUESTION_TYPES = {
  MCQ: 'MCQ',
  MSQ: 'MSQ',
  NAT: 'NAT',
  COMPREHENSION: 'COMPREHENSION',
  DESCRIPTIVE: 'DESCRIPTIVE'
};

const EXAM_ALIASES = [
  { examId: 'rrb-ntpc', patterns: [/\brrb\s*ntpc\b/i, /\bntpc\b/i, /\bstation\s*master\b/i] },
  { examId: 'rrb-group-d', patterns: [/\brrb\s*group[\s-]*d\b/i, /\bgroup[\s-]*d\b/i, /\blevel[\s-]*1\b/i] },
  { examId: 'rrb-alp', patterns: [/\brrb\s*alp\b/i, /\bassistant\s*loco\s*pilot\b/i, /\balp\b/i] },
  { examId: 'rrb-technician', patterns: [/\brrb\s*technician\b/i, /\btechnician\s*grade\b/i] },
  { examId: 'rrb-je', patterns: [/\brrb\s*je\b/i, /\brailway\s*junior\s*engineer\b/i] },
  { examId: 'rpf-si-constable', patterns: [/\brpf\b/i, /\brailway\s*protection\s*force\b/i] },
  { examId: 'ssc-cgl', patterns: [/\bssc\s*cgl\b/i, /\bcgl\b/i] },
  { examId: 'ssc-chsl', patterns: [/\bssc\s*chsl\b/i, /\bchsl\b/i] },
  { examId: 'ssc-mts', patterns: [/\bssc\s*mts\b/i, /\bhavaldar\b/i] },
  { examId: 'ssc-gd', patterns: [/\bssc\s*gd\b/i, /\bgd\s*constable\b/i] },
  { examId: 'ssc-cpo', patterns: [/\bssc\s*cpo\b/i, /\bdelhi\s*police\s*si\b/i] },
  { examId: 'ssc-je', patterns: [/\bssc\s*je\b/i] },
  { examId: 'ssc-selection-post', patterns: [/\bselection\s*post\b/i, /\bssc\s*phase\b/i] },
  { examId: 'ssc-imd', patterns: [/\bscientific\s*assistant\b/i, /\bimd\b/i] },
  { examId: 'ibps-po', patterns: [/\bibps\s*po\b/i] },
  { examId: 'ibps-clerk', patterns: [/\bibps\s*clerk\b/i, /\bibps\s*csa\b/i] },
  { examId: 'ibps-rrb', patterns: [/\bibps\s*rrb\b/i, /\bofficer\s*scale\b/i, /\boffice\s*assistant\b/i] },
  { examId: 'sbi-po', patterns: [/\bsbi\s*po\b/i] },
  { examId: 'sbi-clerk', patterns: [/\bsbi\s*clerk\b/i, /\bjunior\s*associate\b/i] },
  { examId: 'rbi-assistant', patterns: [/\brbi\s*assistant\b/i] },
  { examId: 'rbi-grade-b', patterns: [/\brbi\s*grade[\s-]*b\b/i] },
  { examId: 'appsc-group-1', patterns: [/\bappsc\s*group[\s-]*(1|i)\b/i, /\bandhra\s*(pradesh\s*)?group[\s-]*(1|i)\b/i] },
  { examId: 'appsc-group-2', patterns: [/\bappsc\s*group[\s-]*(2|ii)\b/i, /\bandhra\s*(pradesh\s*)?group[\s-]*(2|ii)\b/i, /\bappsc\b/i] },
  { examId: 'appsc-group-3', patterns: [/\bappsc\s*group[\s-]*(3|iii)\b/i, /\bpanchayat\s*secretary\b/i] },
  { examId: 'appsc-group-4', patterns: [/\bappsc\s*group[\s-]*(4|iv)\b/i] },
  { examId: 'ap-sachivalayam', patterns: [/\bsachivalayam\b/i, /\bgrama\s*sachivalayam\b/i, /\bward\s*sachivalayam\b/i] },
  { examId: 'ap-police', patterns: [/\bap\s*police\b/i, /\bapslprb\b/i] },
  { examId: 'tgpsc-group-1', patterns: [/\b(tgpsc|tspsc|telangana)\s*group[\s-]*(1|i)\b/i] },
  { examId: 'tgpsc-group-2', patterns: [/\b(tgpsc|tspsc|telangana)\s*group[\s-]*(2|ii)\b/i] },
  { examId: 'tgpsc-group-3', patterns: [/\b(tgpsc|tspsc|telangana)\s*group[\s-]*(3|iii)\b/i] },
  { examId: 'tgpsc-group-4', patterns: [/\b(tgpsc|tspsc|telangana)\s*group[\s-]*(4|iv)\b/i] },
  { examId: 'ts-police', patterns: [/\b(telangana|ts|tg)\s*police\b/i, /\btglprb\b/i, /\btslprb\b/i] },
  { examId: 'upsc-cse', patterns: [/\bupsc\s*(cse|civil\s*services|prelims|ias|csat)\b/i, /\bcivil\s*services\b/i, /\bias\s*prelims\b/i] },
  { examId: 'upsc-nda', patterns: [/\bnda\b/i] },
  { examId: 'upsc-cds', patterns: [/\bcds\b/i] },
  { examId: 'afcat', patterns: [/\bafcat\b/i] },
  { examId: 'gate-cs', patterns: [/\bgate\b/i] },
  { examId: 'isro-icrb', patterns: [/\bisro\b/i] },
  { examId: 'drdo-ceptam', patterns: [/\bdrdo\b/i, /\bceptam\b/i] },
  { examId: 'ugc-net', patterns: [/\bugc\s*net\b/i, /\bnta\s*net\b/i] },
  { examId: 'ctet', patterns: [/\bctet\b/i, /\bteacher\s*eligibility\b/i] }
];

const SUBJECT_PATTERNS = [
  { id: 'quantitative-aptitude', patterns: [/\b(mathematics|maths|math|quantitative\s*aptitude|quant|arithmetic|numerical\s*ability|data\s*interpretation)\b/i] },
  { id: 'reasoning', patterns: [/\b(reasoning|mental\s*ability|general\s*intelligence|logical\s*reasoning|puzzles?|syllogism)\b/i] },
  { id: 'general-science', patterns: [/\b(general\s*science|science\s*&?\s*tech|physics|chemistry|biology)\b/i] },
  { id: 'current-affairs', patterns: [/\b(current\s*affairs|daily\s*ca|current\s*events|news\s*quiz)\b/i] },
  { id: 'english-language', patterns: [/\b(english|comprehension|grammar|vocabulary)\b/i] },
  { id: 'computer-science', patterns: [/\b(computer\s*science|computer\s*knowledge|computer\s*awareness|computers?|technical\s*cs|cse|os|dbms|data\s*structures|algorithms|networking)\b/i] },
  { id: 'general-knowledge', patterns: [/\b(general\s*knowledge|general\s*awareness|general\s*studies|gk|gs|history|polity|constitution|geography|economy|economics|ecology|environment|static\s*gk)\b/i] }
];

const TOPIC_KEYWORDS = [
  { subjectId: 'general-knowledge', topicId: 'indian-history', words: ['history', 'freedom struggle', 'mughal', 'maurya', 'harappa', 'indus valley', 'buddhism'] },
  { subjectId: 'general-knowledge', topicId: 'indian-polity', words: ['polity', 'constitution', 'parliament', 'fundamental rights', 'amendments', 'judiciary', 'panchayati raj', 'governor'] },
  { subjectId: 'general-knowledge', topicId: 'geography', words: ['geography', 'rivers', 'monsoon', 'mountains', 'passes', 'soils', 'national parks'] },
  { subjectId: 'general-knowledge', topicId: 'indian-economy', words: ['economy', 'economics', 'rbi', 'monetary policy', 'budget', 'gst', 'gdp', 'inflation'] },
  { subjectId: 'general-knowledge', topicId: 'environment-ecology', words: ['environment', 'ecology', 'biodiversity', 'ramsar', 'climate change'] },
  { subjectId: 'general-knowledge', topicId: 'government-schemes', words: ['schemes', 'welfare', 'yojana', 'society'] },
  { subjectId: 'quantitative-aptitude', topicId: 'number-system', words: ['number system', 'simplification', 'hcf', 'lcm', 'surds', 'divisibility'] },
  { subjectId: 'quantitative-aptitude', topicId: 'percentage-profit-loss', words: ['percentage', 'profit', 'loss', 'discount', 'simple interest', 'compound interest'] },
  { subjectId: 'quantitative-aptitude', topicId: 'ratio-proportion-mixtures', words: ['ratio', 'proportion', 'average', 'averages', 'mixture', 'alligation', 'partnership', 'ages'] },
  { subjectId: 'quantitative-aptitude', topicId: 'time-speed-distance-work', words: ['time and work', 'time & work', 'pipes', 'cisterns', 'time speed distance', 'trains', 'boats'] },
  { subjectId: 'quantitative-aptitude', topicId: 'algebra-trigonometry', words: ['algebra', 'trigonometry', 'quadratic', 'heights and distances'] },
  { subjectId: 'quantitative-aptitude', topicId: 'mensuration-geometry', words: ['geometry', 'mensuration', 'triangle', 'circle', 'volume', 'surface area'] },
  { subjectId: 'quantitative-aptitude', topicId: 'data-interpretation', words: ['data interpretation', 'pie chart', 'bar graph', 'statistics', 'probability', 'permutation'] },
  { subjectId: 'reasoning', topicId: 'analogies-classification', words: ['analogy', 'analogies', 'odd one out', 'classification'] },
  { subjectId: 'reasoning', topicId: 'series-coding-decoding', words: ['number series', 'coding decoding', 'coding-decoding', 'alphabet series'] },
  { subjectId: 'reasoning', topicId: 'blood-relations-directions', words: ['blood relation', 'direction sense', 'clock', 'calendar', 'ranking'] },
  { subjectId: 'reasoning', topicId: 'syllogism-conclusions', words: ['syllogism', 'venn diagram', 'statement conclusion', 'data sufficiency'] },
  { subjectId: 'reasoning', topicId: 'puzzles-seating', words: ['seating arrangement', 'puzzle', 'puzzles'] },
  { subjectId: 'reasoning', topicId: 'non-verbal-reasoning', words: ['mirror image', 'water image', 'paper folding', 'dice', 'counting figures'] },
  { subjectId: 'general-science', topicId: 'physics', words: ['physics', 'optics', 'electricity', 'thermodynamics', 'mechanics', 'sound waves'] },
  { subjectId: 'general-science', topicId: 'chemistry', words: ['chemistry', 'periodic table', 'acids', 'bases', 'metals', 'polymers'] },
  { subjectId: 'general-science', topicId: 'biology', words: ['biology', 'vitamins', 'diseases', 'human physiology', 'cell', 'photosynthesis'] },
  { subjectId: 'english-language', topicId: 'grammar-error-spotting', words: ['error spotting', 'grammar', 'active passive', 'narration', 'fill in the blanks'] },
  { subjectId: 'english-language', topicId: 'vocabulary', words: ['synonyms', 'antonyms', 'vocabulary'] },
  { subjectId: 'english-language', topicId: 'idioms-phrases', words: ['idioms', 'phrases'] },
  { subjectId: 'english-language', topicId: 'reading-comprehension', words: ['reading comprehension', 'cloze test', 'passage'] },
  { subjectId: 'computer-science', topicId: 'operating-systems', words: ['operating system', 'operating systems', 'deadlock', 'scheduling', 'virtual memory'] },
  { subjectId: 'computer-science', topicId: 'computer-networks', words: ['computer networks', 'osi', 'tcp/ip', 'protocols', 'ip addressing'] },
  { subjectId: 'computer-science', topicId: 'dbms', words: ['dbms', 'sql', 'normalization', 'acid', 'relational database'] },
  { subjectId: 'computer-science', topicId: 'data-structures-algorithms', words: ['data structures', 'algorithms', 'trees', 'graphs', 'sorting', 'complexity', 'linked list'] },
  { subjectId: 'computer-science', topicId: 'digital-logic', words: ['digital logic', 'boolean algebra', 'logic gates', 'binary'] }
];

/**
 * Determine whether a user message in AI Tutor asks to generate/create a mock test,
 * question set, PYQ paper, expected questions, or practice quiz.
 */
export function isMockTestGenerationIntent(prompt = '') {
  const text = String(prompt || '').trim();
  if (!text) return false;
  if (/^explain\s+in\s+detail:/i.test(text)) return false;
  if (/^solve\s+step-by-step:/i.test(text)) return false;
  if (/^summarize\s+crisp\s+exam\s+notes/i.test(text)) return false;
  if (/^give\s+high-yield\s+important\s+exam\s+facts/i.test(text)) return false;

  // Explicit mock test or test paper request
  if (/\b(mock\s*test|full[\s-]*length\s*test|screening\s*test|model\s*paper|practice\s*test|weak\s*topics?\s*test|improvement\s*test|daily\s*current\s*affairs\s*quiz|current\s*affairs\s*(mock|quiz))\b/i.test(text)) {
    return true;
  }

  // Quantitative question generation verbs + exam/topic/PYQ cues
  const hasGenerateVerb = /\b(create|generate|give\s+me|make|build|prepare|start|design|conduct)\b/i.test(text);
  const hasQuestionTarget = /\b(questions?|mcqs?|msqs?|pyqs?|pyq[\s-]*pattern|expected\s+questions?|technical\s+questions?|previous\s*(year|papers?))\b/i.test(text);
  if (hasGenerateVerb && hasQuestionTarget) return true;

  // "Previous year questions for SSC CGL" / "50 expected questions for SSC CHSL"
  if (/\b\d{1,3}\s+(important|expected|pyq|previous\s+year|difficult|hard|moderate|easy|reasoning|math|maths|quant|gk|gs|science|technical|english|computer)?\s*(questions?|mcqs?)\b/i.test(text)) {
    return true;
  }
  if (/\b(previous[\s-]*year[\s-]*pattern|last\s+(five|5|3|three|ten|10)\s+years?)\b/i.test(text)) {
    return true;
  }

  return false;
}

function selectStageForExam(exam, lowerPrompt) {
  const stages = Array.isArray(exam?.stages) ? exam.stages : [];
  if (stages.length === 0) return { stage: null, stageExplicit: false };
  if (stages.length === 1) return { stage: stages[0], stageExplicit: true };

  // Check RRB NTPC explicit combinations
  if (exam.examId === 'rrb-ntpc') {
    const isGrad = /\b(graduate|grad|station\s*master)\b/i.test(lowerPrompt) && !/\bunder\s*graduate\b/i.test(lowerPrompt);
    const isUg = /\b(under\s*graduate|undergraduate|\bug\b|12th)\b/i.test(lowerPrompt);
    const isCbt2 = /\bcbt[\s-]*(2|ii)\b/i.test(lowerPrompt);
    const isCbt1 = /\bcbt[\s-]*(1|i)\b/i.test(lowerPrompt);

    if (isGrad && isCbt2) return { stage: stages.find((s) => s.stageId === 'rrb-ntpc-grad-cbt2') || stages[3], stageExplicit: true };
    if (isGrad && isCbt1) return { stage: stages.find((s) => s.stageId === 'rrb-ntpc-grad-cbt1') || stages[2], stageExplicit: true };
    if (isGrad) return { stage: stages.find((s) => s.stageId === 'rrb-ntpc-grad-cbt1') || stages[2], stageExplicit: true };
    if (isCbt2) return { stage: stages.find((s) => s.stageId === 'rrb-ntpc-ug-cbt2') || stages[1], stageExplicit: true };
    if (isCbt1) return { stage: stages.find((s) => s.stageId === 'rrb-ntpc-ug-cbt1') || stages[0], stageExplicit: true };
    return { stage: stages[0], stageExplicit: false };
  }

  // Generic stage matching
  if (/\b(tier[\s-]*(2|ii)|mains|main\s*exam|paper[\s-]*(2|ii)|cbt[\s-]*(2|ii)|part[\s-]*a|grade\s*i\b|\bsi\b|sub[\s-]*inspector)\b/i.test(lowerPrompt)) {
    const found = stages.find((s) =>
      /(tier2|cbt2|mains|p2|paper2|gr1|si)/i.test(s.stageId) ||
      /(tier\s*2|cbt[\s-]*2|mains|paper[\s-]*ii|grade\s*i|\bsi\b)/i.test(s.name)
    );
    if (found) return { stage: found, stageExplicit: true };
  }

  if (/\b(paper[\s-]*(3|iii))\b/i.test(lowerPrompt)) {
    const found = stages.find((s) => /(p3|paper3)/i.test(s.stageId) || /paper[\s-]*iii/i.test(s.name));
    if (found) return { stage: found, stageExplicit: true };
  }

  if (/\b(csat)\b/i.test(lowerPrompt)) {
    const found = stages.find((s) => /csat/i.test(s.stageId) || /csat/i.test(s.name));
    if (found) return { stage: found, stageExplicit: true };
  }

  if (/\b(gat)\b/i.test(lowerPrompt)) {
    const found = stages.find((s) => /gat/i.test(s.stageId) || /gat/i.test(s.name));
    if (found) return { stage: found, stageExplicit: true };
  }

  if (/\b(constable)\b/i.test(lowerPrompt)) {
    const found = stages.find((s) => /constable/i.test(s.stageId) || /constable/i.test(s.name));
    if (found) return { stage: found, stageExplicit: true };
  }

  if (/\b(tier[\s-]*(1|i)|prelims|preliminary|screening|cbt[\s-]*(1|i)|paper[\s-]*(1|i)|gs[\s-]*1)\b/i.test(lowerPrompt)) {
    const found = stages.find((s) =>
      /(tier1|cbt1|prelims|screening|p1|gs1|constable|gr3)/i.test(s.stageId) ||
      /(tier\s*1|cbt[\s-]*1|prelim|screening|paper[\s-]*i)/i.test(s.name)
    );
    if (found) return { stage: found, stageExplicit: true };
  }

  return { stage: stages[0], stageExplicit: false };
}

/**
 * Parse natural language prompt + UI hints into a verified structured mock blueprint.
 */
export function parseNaturalLanguageMockRequest(prompt, options = {}) {
  const rawPrompt = String(prompt || '').trim();
  const lower = rawPrompt.toLowerCase();
  const catalog = mergeHierarchyWithCustom(EXAM_HIERARCHY, options.customHierarchy || []);
  const examGoalHint = String(options.examGoal || '').trim();
  const weakTopicsInput = Array.isArray(options.weakTopics) ? options.weakTopics : [];

  // 1. Identify Exam from prompt, then custom exams, then optional fallback from examGoal UI selector
  let matchedExam = null;
  let examMentionedInPrompt = false;

  for (const entry of EXAM_ALIASES) {
    if (entry.patterns.some((re) => re.test(rawPrompt))) {
      matchedExam = catalog.find((e) => e.examId === entry.examId) || null;
      if (matchedExam) {
        examMentionedInPrompt = true;
        break;
      }
    }
  }

  // Match any dynamically added admin exams by name / shortName / examId
  if (!matchedExam) {
    for (const exam of catalog) {
      const idToken = String(exam.examId || '').replace(/-/g, '\\s*');
      const shortToken = String(exam.shortName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (
        (idToken && new RegExp(`\\b${idToken}\\b`, 'i').test(rawPrompt)) ||
        (shortToken && new RegExp(`\\b${shortToken}\\b`, 'i').test(rawPrompt))
      ) {
        matchedExam = exam;
        examMentionedInPrompt = true;
        break;
      }
    }
  }

  // Fallback to UI examGoal only if it identifies a concrete exam and prompt doesn't specify one
  if (!matchedExam && examGoalHint && !/^all\s+govt/i.test(examGoalHint)) {
    for (const entry of EXAM_ALIASES) {
      if (entry.patterns.some((re) => re.test(examGoalHint))) {
        matchedExam = catalog.find((e) => e.examId === entry.examId) || null;
        if (matchedExam) break;
      }
    }
  }

  // 2. Identify Stage / Level
  let matchedStage = null;
  let stageExplicit = false;
  if (matchedExam) {
    const resolved = selectStageForExam(matchedExam, lower);
    matchedStage = resolved.stage;
    stageExplicit = resolved.stageExplicit;
  }

  // Explicit level overrides
  let detectedLevel = matchedStage?.examLevel || 'Graduate';
  if (/\bgraduate\b/i.test(lower) && !/\bunder\s*graduate\b/i.test(lower)) detectedLevel = 'Graduate';
  else if (/\b(under\s*graduate|undergraduate|12th|intermediate)\b/i.test(lower)) detectedLevel = 'Under Graduate';
  else if (/\b(10th|matric)\b/i.test(lower)) detectedLevel = '10th Pass';

  // 3. Identify Subject & Topic
  const matchedSubjectIds = [];
  for (const s of SUBJECT_PATTERNS) {
    if (s.patterns.some((re) => re.test(rawPrompt))) {
      matchedSubjectIds.push(s.id);
    }
  }

  let matchedTopicId = null;
  let matchedTopicName = '';
  let matchedSubtopic = '';
  for (const t of TOPIC_KEYWORDS) {
    if (t.words.some((w) => lower.includes(w))) {
      matchedTopicId = t.topicId;
      if (!matchedSubjectIds.includes(t.subjectId)) matchedSubjectIds.push(t.subjectId);
      const treeEntry = (SUBJECT_TOPIC_TREE[t.subjectId] || []).find((node) => node.id === t.topicId);
      matchedTopicName = treeEntry?.name || t.topicId;
      const subHit = (treeEntry?.subtopics || []).find((st) => lower.includes(st.toLowerCase()));
      if (subHit) matchedSubtopic = subHit;
      break;
    }
  }

  // 4. Year / PYQ Window
  let examYear = null;
  const yearMatch = rawPrompt.match(/\b(201\d|202\d)\b/);
  if (yearMatch) examYear = yearMatch[1];
  let lastYears = null;
  const lastYearsMatch = lower.match(/\blast\s+(5|five|3|three|4|four|10|ten)\s+years?\b/);
  if (lastYearsMatch) {
    const mapWord = { three: 3, four: 4, five: 5, ten: 10 };
    lastYears = mapWord[lastYearsMatch[1]] || Number(lastYearsMatch[1]) || 5;
  }

  // 5. Mock Test Type
  let mockType = 'full_length';
  if (/\b(weak\s*topics?|weak\s*areas?|improvement\s*test|mistake)\b/i.test(lower)) {
    mockType = 'weak_topic';
  } else if (/\b(current\s*affairs|daily\s*ca|news\s*quiz)\b/i.test(lower)) {
    mockType = 'current_affairs';
  } else if (/\b(expected|most\s*likely|important\s*expected|high[\s-]*yield)\b/i.test(lower)) {
    mockType = 'expected';
  } else if (lastYears || /\b(pyq|previous[\s-]*year(?:[\s-]*pattern)?|previous[\s-]*papers?|last\s+(?:\d+|five|three|four|ten)\s+years?)\b/i.test(lower)) {
    mockType = 'pyq_mix';
  } else if (matchedTopicId || (matchedSubjectIds.length > 0 && !/\bfull[\s-]*length\b/i.test(lower))) {
    mockType = matchedSubjectIds.length === 1 && !matchedTopicId ? 'sectional' : 'topic_practice';
  }

  // If ISRO Computer Science technical questions asked, keep CS focus
  if (matchedExam?.examId === 'isro-icrb' && matchedSubjectIds.includes('computer-science')) {
    mockType = /\bfull[\s-]*length\b/i.test(lower) ? 'full_length' : 'topic_practice';
  }

  // 6. Question Count
  let explicitCount = null;
  const countMatch =
    rawPrompt.match(/\b(\d{1,3})(?:\s+(?:important|expected|most|likely|high[\s-]*yield|difficult|hard|moderate|easy|pyq|previous[\s-]*year|technical|reasoning|math|maths|quant|gk|gs|science|english|computer|ca))*\s+(?:questions?|mcqs?|msqs?|qs|q)\b/i) ||
    rawPrompt.match(/\bof\s+(\d{1,3})\s*(?:questions?|mcqs?|qs)\b/i);
  if (countMatch) {
    explicitCount = Math.max(5, Math.min(150, parseInt(countMatch[1], 10)));
  }

  let questionCount = explicitCount;
  if (!questionCount) {
    if (mockType === 'full_length' && matchedStage) {
      questionCount = matchedStage.totalQuestions || 100;
    } else if (mockType === 'current_affairs') {
      questionCount = 15;
    } else if (mockType === 'weak_topic') {
      questionCount = 25;
    } else if (mockType === 'expected' || mockType === 'pyq_mix' || mockType === 'topic_practice' || mockType === 'sectional') {
      questionCount = 25;
    } else {
      questionCount = 25;
    }
  }

  // 7. Difficulty
  let difficulty = 'Balanced';
  if (/\b(difficult|hard|tough|advanced|tricky|mains\s*level)\b/i.test(lower)) difficulty = 'Difficult';
  else if (/\b(easy|basic|beginner|foundation)\b/i.test(lower)) difficulty = 'Easy';
  else if (/\b(moderate|medium|standard)\b/i.test(lower)) difficulty = 'Moderate';

  // 8. Language
  let language = options.preferredLanguage === 'te' ? 'te' : 'en';
  if (/\b(bilingual|both\s*(english\s*(and|&)\s*telugu|languages)|en\s*\+\s*te|english\s*and\s*telugu)\b/i.test(lower)) {
    language = 'bilingual';
  } else if (/\btelugu\b/i.test(lower)) {
    language = 'te';
  } else if (/\benglish\b/i.test(lower)) {
    language = 'en';
  }

  // 9. Supported Question Types
  const requestedQuestionTypes = [];
  if (/\bmsq\b/i.test(lower) || /\bmulti[\s-]*select\b/i.test(lower)) requestedQuestionTypes.push(QUESTION_TYPES.MSQ);
  if (/\bnat\b/i.test(lower) || /\bnumerical\s*answer\b/i.test(lower)) requestedQuestionTypes.push(QUESTION_TYPES.NAT);
  if (/\bcomprehension\b/i.test(lower) || /\bpassage\b/i.test(lower)) requestedQuestionTypes.push(QUESTION_TYPES.COMPREHENSION);
  if (/\bdescriptive\b/i.test(lower)) requestedQuestionTypes.push(QUESTION_TYPES.DESCRIPTIVE);
  if (requestedQuestionTypes.length === 0) {
    requestedQuestionTypes.push(QUESTION_TYPES.MCQ);
  }

  // 10. Duration & Marking overrides
  let durationMinutes = matchedStage?.durationMinutes || 60;
  const durMatch = lower.match(/\b(\d{1,3})\s*(?:min|mins|minutes)\b/);
  if (durMatch) {
    durationMinutes = Math.max(5, Math.min(240, parseInt(durMatch[1], 10)));
  } else if (questionCount !== (matchedStage?.totalQuestions || 0)) {
    const perQMin = matchedExam?.examId === 'gate-cs' ? 2.5 : (matchedExam?.agency === 'UPSC' ? 1.2 : 0.9);
    durationMinutes = Math.max(10, Math.min(180, Math.round(questionCount * perQMin)));
  }

  let marksPerQuestion = matchedStage?.marksPerQuestion ?? 1;
  let negativeMarking = matchedStage?.negativeMarking ?? 0.33;
  if (/\bno\s*negative(\s*marking)?\b/i.test(lower)) {
    negativeMarking = 0;
  } else {
    const negMatch = lower.match(/negative\s*(?:marking)?\s*(?:of\s*)?([0-9]+(?:\.[0-9]+)?)/);
    if (negMatch) {
      negativeMarking = Math.max(0, Math.min(5, parseFloat(negMatch[1])));
    }
  }

  // 11. Build Subject Distribution Blueprint
  const subjectObjects = CANONICAL_SUBJECTS.filter((s) => matchedSubjectIds.includes(s.id));
  let sectionsPlan = [];

  if (mockType === 'full_length' && matchedStage && Array.isArray(matchedStage.sections) && matchedStage.sections.length > 0) {
    const officialTotal = matchedStage.sections.reduce((acc, s) => acc + (Number(s.count) || 0), 0) || questionCount;
    const scale = questionCount / officialTotal;
    let remaining = questionCount;
    sectionsPlan = matchedStage.sections.map((sec, idx) => {
      const scaledCount = idx === matchedStage.sections.length - 1
        ? Math.max(1, remaining)
        : Math.max(1, Math.round((Number(sec.count) || 0) * scale));
      remaining = Math.max(0, remaining - scaledCount);
      return {
        id: sec.id,
        name: sec.name,
        subjectIds: sec.subjectIds || ['general-knowledge'],
        topicIds: sec.topicIds || [],
        count: scaledCount,
        marksPerQuestion: sec.marksPerQuestion ?? marksPerQuestion,
        negativeMarking: sec.negativeMarking ?? negativeMarking
      };
    });
  } else if (mockType === 'weak_topic' && weakTopicsInput.length > 0) {
    const topWeak = weakTopicsInput.slice(0, 4);
    const perTopic = Math.max(2, Math.floor(questionCount / topWeak.length));
    let rem = questionCount;
    sectionsPlan = topWeak.map((wt, idx) => {
      const cnt = idx === topWeak.length - 1 ? rem : Math.min(rem, perTopic);
      rem -= cnt;
      return {
        id: `weak-${idx + 1}`,
        name: wt.topic || wt.subject || 'Weak Topic Drill',
        subjectIds: [wt.subjectId || 'general-knowledge'],
        topicIds: wt.topicId ? [wt.topicId] : [],
        topicName: wt.topic,
        count: cnt,
        marksPerQuestion,
        negativeMarking
      };
    });
  } else if (subjectObjects.length > 0) {
    const perSub = Math.max(1, Math.floor(questionCount / subjectObjects.length));
    let rem = questionCount;
    sectionsPlan = subjectObjects.map((sub, idx) => {
      const cnt = idx === subjectObjects.length - 1 ? rem : Math.min(rem, perSub);
      rem -= cnt;
      return {
        id: sub.id,
        name: matchedTopicName && subjectObjects.length === 1 ? `${sub.shortName}: ${matchedTopicName}` : sub.name,
        subjectIds: [sub.id],
        topicIds: matchedTopicId && subjectObjects[0].id === sub.id ? [matchedTopicId] : [],
        topicName: matchedTopicName,
        count: cnt,
        marksPerQuestion,
        negativeMarking
      };
    });
  } else if (matchedStage && Array.isArray(matchedStage.sections) && matchedStage.sections.length > 0) {
    const officialTotal = matchedStage.sections.reduce((acc, s) => acc + (Number(s.count) || 0), 0) || questionCount;
    const scale = questionCount / officialTotal;
    let remaining = questionCount;
    sectionsPlan = matchedStage.sections.map((sec, idx) => {
      const scaledCount = idx === matchedStage.sections.length - 1
        ? Math.max(1, remaining)
        : Math.max(1, Math.round((Number(sec.count) || 0) * scale));
      remaining = Math.max(0, remaining - scaledCount);
      return {
        id: sec.id,
        name: sec.name,
        subjectIds: sec.subjectIds || ['general-knowledge'],
        topicIds: sec.topicIds || [],
        count: scaledCount,
        marksPerQuestion: sec.marksPerQuestion ?? marksPerQuestion,
        negativeMarking: sec.negativeMarking ?? negativeMarking
      };
    });
  } else {
    const fallbackSub = mockType === 'current_affairs' ? 'current-affairs' : 'general-knowledge';
    sectionsPlan = [
      {
        id: fallbackSub,
        name: mockType === 'current_affairs' ? 'Current Affairs & Static Links' : 'Mixed Competitive Exam Practice',
        subjectIds: [fallbackSub],
        topicIds: [],
        count: questionCount,
        marksPerQuestion,
        negativeMarking
      }
    ];
  }

  // 12. Source Mix Targets
  const sourceTargets = computeDefaultSourceMix(mockType, matchedExam?.examId, questionCount);

  // 13. Ambiguity Detection (Clarify ONLY when genuinely ambiguous)
  const ambiguities = [];

  // Broad exam prompt with multi-level ambiguity (e.g. "Create RRB NTPC mock test" without CBT-1/CBT-2 or UG/Grad)
  if (
    examMentionedInPrompt &&
    matchedExam?.examId === 'rrb-ntpc' &&
    !stageExplicit &&
    mockType === 'full_length'
  ) {
    ambiguities.push({
      field: 'stageId',
      question: 'Which RRB NTPC exam level and CBT stage would you like?',
      options: (matchedExam.stages || []).map((st) => ({
        label: st.shortName || st.name,
        value: st.stageId,
        patch: {
          stageId: st.stageId,
          questionCount: st.totalQuestions,
          durationMinutes: st.durationMinutes
        }
      }))
    });
  } else if (!matchedExam && !matchedSubjectIds.length && mockType === 'full_length') {
    ambiguities.push({
      field: 'examId',
      question: 'Which competitive exam pattern should this mock test follow?',
      options: [
        { label: 'SSC CGL Tier-1', value: 'ssc-cgl-tier1', patch: { examId: 'ssc-cgl', stageId: 'ssc-cgl-tier1' } },
        { label: 'RRB NTPC UG CBT-1', value: 'rrb-ntpc-ug-cbt1', patch: { examId: 'rrb-ntpc', stageId: 'rrb-ntpc-ug-cbt1' } },
        { label: 'APPSC Group 2 Prelims', value: 'appsc-group2-prelims', patch: { examId: 'appsc-group-2', stageId: 'appsc-group2-prelims' } },
        { label: 'IBPS PO Prelims', value: 'ibps-po-prelims', patch: { examId: 'ibps-po', stageId: 'ibps-po-prelims' } }
      ]
    });
  } else if (/\b(banking|bank\s*exam)\b/i.test(lower) && !matchedExam) {
    ambiguities.push({
      field: 'examId',
      question: 'Which Banking exam pattern do you prefer?',
      options: [
        { label: 'IBPS PO Prelims', value: 'ibps-po-prelims', patch: { examId: 'ibps-po', stageId: 'ibps-po-prelims' } },
        { label: 'IBPS Clerk Prelims', value: 'ibps-clerk-prelims', patch: { examId: 'ibps-clerk', stageId: 'ibps-clerk-prelims' } },
        { label: 'SBI PO Prelims', value: 'sbi-po-prelims', patch: { examId: 'sbi-po', stageId: 'sbi-po-prelims' } },
        { label: 'IBPS RRB Scale-I', value: 'ibps-rrb-prelims', patch: { examId: 'ibps-rrb', stageId: 'ibps-rrb-prelims' } }
      ]
    });
  }

  const totalMarks = Math.round(
    sectionsPlan.reduce((sum, sec) => sum + (sec.count || 0) * (sec.marksPerQuestion ?? marksPerQuestion), 0) * 100
  ) / 100;

  return {
    originalPrompt: rawPrompt,
    isMockIntent: true,
    needsClarification: ambiguities.length > 0,
    ambiguities,
    examId: matchedExam?.examId || 'general-competitive',
    examName: matchedExam?.shortName || matchedExam?.name || (matchedSubjectIds.length ? `${subjectObjects.map((s) => s.shortName).join(' & ')} Practice` : 'Competitive Exam Practice'),
    examFullName: matchedExam?.name || 'General Competitive Examinations',
    agency: matchedExam?.agency || 'EQH',
    stageId: matchedStage?.stageId || null,
    stageName: matchedStage?.shortName || matchedStage?.name || (mockType === 'topic_practice' ? 'Targeted Practice' : 'Standard Mock'),
    examLevel: detectedLevel,
    verificationStatus: matchedExam ? (matchedStage?.verificationStatus || matchedExam.verificationStatus || 'verified') : 'unverified',
    examYear,
    lastYears,
    subjectIds: matchedSubjectIds.length > 0 ? matchedSubjectIds : sectionsPlan.flatMap((s) => s.subjectIds || []),
    topicId: matchedTopicId,
    topicName: matchedTopicName,
    subtopic: matchedSubtopic,
    weakTopics: weakTopicsInput,
    questionCount,
    totalMarks,
    durationMinutes,
    marksPerQuestion,
    negativeMarking,
    difficulty,
    language,
    mockType,
    requestedQuestionTypes,
    sectionsPlan,
    sourceTargets
  };
}

export function computeDefaultSourceMix(mockType, examId, totalCount) {
  const hasInternalPyqArchive = ['rrb-ntpc', 'rrb-group-d', 'ssc-cgl', 'appsc-group-2'].includes(String(examId || ''));
  if (mockType === 'current_affairs') {
    return {
      VERIFIED_PYQ: 0,
      PYQ_PATTERN: 0,
      EXPECTED_QUESTION: Math.ceil(totalCount * 0.6),
      CONCEPT_PRACTICE: Math.floor(totalCount * 0.4)
    };
  }
  if (mockType === 'expected') {
    const pyqPat = Math.round(totalCount * 0.35);
    return {
      VERIFIED_PYQ: 0,
      PYQ_PATTERN: pyqPat,
      EXPECTED_QUESTION: Math.max(0, totalCount - pyqPat),
      CONCEPT_PRACTICE: 0
    };
  }
  if (mockType === 'pyq_mix') {
    const verified = hasInternalPyqArchive ? Math.round(totalCount * 0.65) : 0;
    const pattern = totalCount - verified;
    return {
      VERIFIED_PYQ: verified,
      PYQ_PATTERN: pattern,
      EXPECTED_QUESTION: 0,
      CONCEPT_PRACTICE: 0
    };
  }
  if (mockType === 'weak_topic' || mockType === 'topic_practice') {
    const verified = hasInternalPyqArchive ? Math.round(totalCount * 0.25) : 0;
    const concept = Math.round(totalCount * 0.35);
    return {
      VERIFIED_PYQ: verified,
      PYQ_PATTERN: Math.max(0, totalCount - verified - concept),
      EXPECTED_QUESTION: 0,
      CONCEPT_PRACTICE: concept
    };
  }

  // Standard full-length / default mix: 30% VERIFIED_PYQ, 40% PYQ_PATTERN, 30% EXPECTED_QUESTION
  const verified = hasInternalPyqArchive ? Math.round(totalCount * 0.3) : 0;
  const pattern = hasInternalPyqArchive ? Math.round(totalCount * 0.4) : Math.round(totalCount * 0.6);
  const expected = Math.max(0, totalCount - verified - pattern);
  return {
    VERIFIED_PYQ: verified,
    PYQ_PATTERN: pattern,
    EXPECTED_QUESTION: expected,
    CONCEPT_PRACTICE: 0
  };
}
