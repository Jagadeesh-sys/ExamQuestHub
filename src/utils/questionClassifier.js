/**
 * Conceptual Multi-Signal Question Classifier, Provenance Separator & Quality Validator
 *
 * Strictly separates:
 *   1. Original Paper Provenance (originExamId, stage, year, shift, paperId, originalOrder)
 *   2. Conceptual Classification (subjectId, topicId, subtopic, confidence, tier, secondaryTags)
 *   3. Exam Eligibility Mapping (eligibleExams[] for full-length & sectional mocks)
 *   4. Non-Destructive Quality Flags (never auto-deletes or mutates correctAnswer/id)
 *
 * Pure JS module (no React/browser-only APIs) shared between Node audit scripts and Vite SPA.
 */

import { CANONICAL_SUBJECTS, SUBJECT_TOPIC_TREE } from '../constants/examHierarchy.js';

const SUBJECT_NAME_BY_ID = Object.fromEntries(CANONICAL_SUBJECTS.map((s) => [s.id, s.name]));

const LEGACY_CATEGORY_BY_SUBJECT_ID = {
  'general-knowledge': 'gk',
  'current-affairs': 'gk',
  'quantitative-aptitude': 'quant',
  reasoning: 'reasoning',
  'general-science': 'gk',
  'english-language': 'english',
  'computer-science': 'cse'
};

const TOPIC_NAME_BY_ID = {};
for (const topics of Object.values(SUBJECT_TOPIC_TREE)) {
  for (const t of topics) {
    TOPIC_NAME_BY_ID[t.id] = t.name;
  }
}

export function getQuestionText(q) {
  if (!q) return '';
  if (typeof q.question === 'string') return q.question.trim();
  if (typeof q.question?.en === 'string' && q.question.en.trim()) return q.question.en.trim();
  if (typeof q.question?.te === 'string' && q.question.te.trim()) return q.question.te.trim();
  if (typeof q.questionText === 'string') return q.questionText.trim();
  return '';
}

export function getOptionTexts(q) {
  if (!q || !q.options) return [];
  if (Array.isArray(q.options?.en)) return q.options.en.map((o) => String(o ?? '').trim());
  if (Array.isArray(q.options)) return q.options.map((o) => String(o ?? '').trim());
  if (typeof q.options === 'object') {
    const letters = ['A', 'B', 'C', 'D'];
    const byLetter = letters.map((l) => q.options[l]).filter((v) => v !== undefined);
    if (byLetter.length > 0) return byLetter.map((o) => String(o ?? '').trim());
    return Object.values(q.options).filter((v) => typeof v === 'string').map((o) => o.trim());
  }
  return [];
}

function getExplanationText(q) {
  if (!q) return '';
  if (typeof q.explanation === 'string') return q.explanation.trim();
  if (typeof q.explanation?.en === 'string') return q.explanation.en.trim();
  return '';
}

function normalizeSectionPrior(sectionName, q = null) {
  const s = String(sectionName || '').toLowerCase().trim();
  if (!s || s === 'none') {
    // RRB NTPC UG 2024 papers strictly follow Q1-30 Math, Q31-60 Reasoning, Q61-100 GA
    const id = String(q?.id || '').toLowerCase();
    const num = Number(q?.questionNumber || 0);
    if (id.startsWith('rrb-ntpc-ug-2024') && num >= 1 && num <= 100) {
      if (num <= 30) return { subjectId: 'quantitative-aptitude', strict: true };
      if (num <= 60) return { subjectId: 'reasoning', strict: true };
      return { subjectId: 'general-knowledge', strict: false, isMixedGA: true };
    }
    return null;
  }

  if (s.includes('english')) return { subjectId: 'english-language', strict: true };
  if (s.includes('mathematics') || s.includes('quantitative') || s.includes('numerical ability')) {
    return { subjectId: 'quantitative-aptitude', strict: true };
  }
  if (s.includes('intelligence') || s.includes('reasoning')) {
    return { subjectId: 'reasoning', strict: true };
  }
  if (s === 'mental ability') {
    // APPSC Prelims Mental Ability mixes Reasoning & Basic Numeracy
    return { subjectId: 'reasoning', strict: false, allowQuantOverride: true };
  }
  if (s === 'general science') {
    return { subjectId: 'general-science', strict: true };
  }
  if (s.includes('science and technology') || s.includes('science & technology')) {
    return { subjectId: 'general-science', strict: false };
  }
  if (s.includes('history')) return { subjectId: 'general-knowledge', topicId: 'indian-history', strict: true };
  if (s.includes('constitution') || s.includes('polity')) return { subjectId: 'general-knowledge', topicId: 'indian-polity', strict: true };
  if (s.includes('geography')) return { subjectId: 'general-knowledge', topicId: 'geography', strict: true };
  if (s.includes('economy')) return { subjectId: 'general-knowledge', topicId: 'indian-economy', strict: true };
  if (s.includes('indian society')) return { subjectId: 'general-knowledge', topicId: 'government-schemes', strict: true };
  if (s === 'current affairs') return { subjectId: 'current-affairs', strict: false };
  if (s.includes('general awareness')) return { subjectId: 'general-knowledge', strict: false, isMixedGA: true };
  return null;
}

/**
 * Extract immutable original paper provenance from any question record.
 */
export function extractProvenance(q) {
  const id = String(q?.id || '');
  const examType = String(q?.examType || '');
  const examLevel = String(q?.examLevel || '');
  const examName = String(q?.examName || '');
  const shiftNum = Number(q?.shiftNumber || q?.setNumber || 1) || 1;
  let originExamId = 'custom';
  let originStage = 'practice';
  let examYear = String(q?.examYear || '');

  if (examType === 'APPSC Group II' || id.includes('appsc')) {
    originExamId = 'appsc-group-2';
    if (q?.paperNumber === 0 || examYear === '2024' || id.includes('2024-prelims') || examName.toLowerCase().includes('prelims')) {
      originStage = 'appsc-group2-prelims';
      examYear = '2024';
    } else if (q?.paperNumber === 1 || id.includes('-p1-') || id.includes('paper1')) {
      originStage = 'appsc-group2-mains-p1';
      examYear = examYear || '2025';
    } else {
      originStage = 'appsc-group2-mains-p2';
      examYear = examYear || '2025';
    }
  } else if (examType === 'RRB Group D' || id.includes('rrb-group-d')) {
    originExamId = 'rrb-group-d';
    originStage = 'rrb-group-d-cbt';
    examYear = examYear || '2025';
  } else if (examType === 'SSC CGL' || id.startsWith('ssc-cgl')) {
    originExamId = 'ssc-cgl';
    originStage = 'ssc-cgl-tier1';
    examYear = examYear || (id.includes('2026') ? '2026' : '2020');
  } else if (examLevel === 'Graduate' || id.includes('rrb-ntpc-grad')) {
    originExamId = 'rrb-ntpc';
    originStage = 'rrb-ntpc-grad-cbt1';
    const is2026 =
      examYear === '2026' ||
      id.includes('grad-2026') ||
      String(q?.examDate || '').includes('2026') ||
      String(q?.examDate || '').includes('Mar');
    examYear = is2026 ? '2026' : '2024';
  } else if (examLevel === 'Under Graduate' || id.includes('rrb-ntpc-ug')) {
    originExamId = 'rrb-ntpc';
    originStage = 'rrb-ntpc-ug-cbt1';
    examYear = examYear || '2024';
  } else if (q?._sourceOrigin === 'current-affairs' || id.startsWith('oct25-') || id.startsWith('nov25-') || id.startsWith('dec25-') || id.startsWith('jan26-')) {
    originExamId = 'current-affairs-compendium';
    originStage = 'current-affairs';
    examYear = id.startsWith('jan26-') ? '2026' : '2025';
  }

  const paperId = q?.shiftId || `${originStage}-${examYear || 'bank'}-shift-${shiftNum}`;
  const originalOrder = Number(q?.originalOrder || q?.questionNumber || 0) || null;

  return {
    originExamId,
    originExamName: examName || examType || 'Custom Question Bank',
    originStage,
    examYear: examYear || null,
    examDate: q?.examDate || null,
    shiftNumber: q?.shiftNumber || q?.setNumber || null,
    paperId,
    sectionName: q?.sectionName || null,
    paperUrl: q?.paperUrl || null,
    paperFileName: q?.paperFileName || null,
    originalOrder
  };
}

function normalizeTextForMatching(rawText) {
  if (!rawText) return '';
  return String(rawText)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/(\d)([a-zA-Z]{3,})/g, '$1 $2')
    .replace(
      /\b(the|of|in|to|on|at|by|for|from|with|and|what|which|following|during|congruent|quadratic|isosceles|loss|profit|simple|compound|living|money|closely|folder)(constitution|constitutional|parliament|parliamentary|photosynthesis|computers?|triangles?|percentage|equations?|alphabetical|relationship|probability|trigonometry|electricity|temperature|circulation|respiration|digestion|average|velocity|acceleration|things|laundering|related|on)\b/gi,
      '$1 $2'
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Identify unplayable PDF extraction stubs, question-number-only records,
 * truncated empty-equation stems, garbled mojibake, and diagram placeholders lacking an image.
 */
export function isStubOrPlaceholderQuestion(q) {
  const text = getQuestionText(q);
  const opts = getOptionTexts(q).filter(Boolean);

  if (!text || text.length < 5) {
    return { isStub: true, reason: 'EMPTY_QUESTION_TEXT' };
  }

  // Official Question ID / Reference Shift stubs (e.g. SSC CGL 2020 unextracted PDF placeholders)
  if (/\bOfficial Question ID:\s*\d+/i.test(text) || /\bReference Shift\s*\d+,\s*Q\.?\s*\d+/i.test(text)) {
    return { isStub: true, reason: 'PLACEHOLDER_OR_STUB_TEXT' };
  }

  // Unextracted Diagram / Equation placeholder text or dummy options without image asset
  if (
    ((/^\[(diagram|equation)\b/i.test(text) || /refer to the official question paper pdf/i.test(text)) && !q?.imageUrl) ||
    opts.some((o) => /^Option [A-D] \(Diagram\/Equation/i.test(o))
  ) {
    return { isStub: true, reason: 'PLACEHOLDER_OR_STUB_TEXT' };
  }

  // Question-number-only or punctuation-only stubs (e.g. "Q. 4", "Question 12:", ".", ":2997")
  if (/^(q(uestion)?\.?\s*(no\.?)?\s*\d+[:.)\-\s]*|\d+[:.)\-\s]*)$/i.test(text)) {
    return { isStub: true, reason: 'PLACEHOLDER_OR_STUB_TEXT' };
  }

  // Punctuation / digits / stray math symbols with no actual word or equation
  if (!/[a-zA-Z]{2,}/.test(text)) {
    const nonAscii = (text.match(/[^\x00-\x7F]/g) || []).length;
    if (nonAscii > 3 || text.length < 8 || /^[,:;.?\d\s\-+=/*()]+$/.test(text)) {
      return { isStub: true, reason: 'PLACEHOLDER_OR_STUB_TEXT' };
    }
  }

  // Truncated equation/formula stems where the expression itself dropped out during PDF parsing
  if (
    /^(simplify|evaluate|expand|solve|factorize|factorise|calculate|compute|find\s+(the\s+)?value\s+of|what\s+is\s+the\s+value\s+of)\s*[:.,=?]*$/i.test(text) ||
    /^(simplify|evaluate|expand|find)\s+the\s+following\s*[:.,=?]*$/i.test(text) ||
    /^(the\s+value\s+of|if\s*,?\s*then|when\s*,?\s*then)\s*[:.,=?]*$/i.test(text) ||
    /^(if|when|let)\s*[,;:.?\s]*(then|find|what|the value)?[\s.:=?]*$/i.test(text)
  ) {
    return { isStub: true, reason: 'PLACEHOLDER_OR_STUB_TEXT' };
  }

  // Corrupted non-English mojibake fragments in English banks (fewer than 4 ASCII letters & heavy non-ASCII)
  const asciiLetters = (text.match(/[a-zA-Z]/g) || []).length;
  const nonAsciiCount = (text.match(/[^\x00-\x7F]/g) || []).length;
  if (nonAsciiCount >= 5 && asciiLetters < 4) {
    return { isStub: true, reason: 'PLACEHOLDER_OR_STUB_TEXT' };
  }

  // Broken Option-A question text bleed where stem got truncated mid-clause before "A."
  if (
    text.length < 24 &&
    !/[?!.:]$/.test(text) &&
    opts.some((o) => /\?\s*[A-D1-4]\./.test(o) || /^\s*D\.\)/i.test(o))
  ) {
    return { isStub: true, reason: 'PLACEHOLDER_OR_STUB_TEXT' };
  }

  return { isStub: false, reason: null };
}

function classifyReasoningDetail(t, rawText = '') {
  // 1. Non-verbal & visual reasoning
  if (/\b(mirror image|water image|paper is folded|unfolded|dice|opposite face|cube|embedded figure|next figure|rotates? clockwise|counting figures?|how many triangles)\b/i.test(t)) {
    return { topicId: 'non-verbal-reasoning', subtopic: 'Mirror Image, Dice & Visual Reasoning', confidence: 96 };
  }

  // 2. Puzzles, Floor/Box/Scheduling & Linear/Circular Seating (must run BEFORE direction sense & calendar!)
  const isOrderRankingRow = /\b(students? in a row|rank from|from the (left|right|top|bottom) end|position is \d+)\b/i.test(t) && !/\b(immediate left|immediate right|sits? between|sitting around|circular table)\b/i.test(t);
  if (
    !isOrderRankingRow &&
    (/\b(sitting around|circular table|facing the centre|facing outward|sitting in a row|sit in a row|straight line|parallel rows?|immediate left|immediate right|sits? to (the )?(left|right)|sits? between|different floors|same\s*building|lowermost floor|topmost floor|lives? (above|below)|kept one over the other|kept above|kept below|(five|six|seven|eight|nine)\s+(boxes|floors|people|persons|friends)\b)\b/i.test(t) ||
      /\b(different day of (a |the )?(same )?week|starting from monday|monday (and ending on|to) sunday)\b/i.test(t))
  ) {
    return { topicId: 'puzzles-seating', subtopic: 'Seating Arrangement & Puzzles', confidence: 97 };
  }

  // 3. Syllogism, Venn Diagrams & Logical Conclusions
  if (/\b(syllogism|statements?(?:\s*\(s\))?\s*and\s*conclusions?|statements?\s+and\s+assumptions?|courses?\s+of\s+action|read\s+the\s+given\s+statements?|some\s+.*\s+are\s+.*|all\s+.*\s+are\s+.*|no\s+.*\s+is\s+.*|conclusion\s*\(?(i|1)\)?\b|conclusions?\s*(follow|follows))\b/i.test(t)) {
    return { topicId: 'syllogism-conclusions', subtopic: 'Syllogism & Logical Conclusions', confidence: 97 };
  }
  if (/\b(venn diagram|represents? .* best|best illustrates the relationship)\b/i.test(t)) {
    return { topicId: 'syllogism-conclusions', subtopic: 'Venn Diagrams', confidence: 96 };
  }

  // 4. Analogies & Classification (check BEFORE series-coding-decoding so odd-one-out letter clusters & number-set analogies land here!)
  if (
    /\b(same relationship|related to the third|related in the same way|related to [a-z]{2,} in a certain way|following a certain logic|pattern and relationship followed between|replace\s*#\s*and\s*%|odd one out|three of the following four|alike in (some|a certain) manner|one is different|(letter[-\s]?cluster|word|number|pair|triad)s?\s+(that\s+)?is different|different from the rest|different in some manner|pair of words|word[- ]pairs?|number[- ]?pairs?|operations should be performed on the whole numbers|numbers of the following sets)\b/i.test(t)
  ) {
    return { topicId: 'analogies-classification', subtopic: 'Analogy & Classification', confidence: 96 };
  }

  // 5. Blood Relations, Direction Sense, Order/Ranking & Calendar/Clock
  const hasCodedBlood = /[#@&$%*₹÷×+\-/]\s*means\s*[‘'"']?[a-z]\s+is\s+the\s+(father|mother|son|daughter|brother|sister|husband|wife|uncle|aunt)/i.test(t);
  const hasUpperPairBlood = /\b[A-Z]\s+is\s+the\s+(father|mother|son|daughter|brother|sister|husband|wife|paternal|maternal)\b/.test(rawText);
  const hasChainedBlood = /\b(blood relation|how is [a-z0-9]+ related to [a-z0-9]+|pointing to a photograph|introducing a (man|woman|boy|girl)|paternal grandfather|maternal grandfather|son-in-law|daughter-in-law)\b/i.test(t);
  if (hasCodedBlood || hasUpperPairBlood || hasChainedBlood) {
    return { topicId: 'blood-relations-directions', subtopic: 'Blood Relations', confidence: 96 };
  }
  if (/\b(drives?\s+\d+|walks?\s+\d+|runs?\s+\d+|turns? left|turns? right|takes? a (left|right) turn|towards (north|south|east|west)|shortest distance from .* starting point|clockwise|anticlockwise)\b/i.test(t) || (/\bfacing (north|south|east|west)\b/i.test(t) && !/\b(sitting|sit|people|persons|friends)\b/i.test(t))) {
    return { topicId: 'blood-relations-directions', subtopic: 'Direction & Distance', confidence: 96 };
  }
  if (/\b(rank from (the )?(left|right|top|bottom)|from the (left|right) end|tallest|shortest|heavier than|lighter than|older than|younger than|students in a row)\b/i.test(t)) {
    return { topicId: 'blood-relations-directions', subtopic: 'Order & Ranking', confidence: 95 };
  }
  if (/\b(calendar|day of the week on \d+|leap year|angle between .* hands of a clock|hands of a clock)\b/i.test(t)) {
    return { topicId: 'blood-relations-directions', subtopic: 'Calendar & Clock', confidence: 94 };
  }

  // 6. Coding-Decoding & Series / Math Operations
  if (/\b(code language|certain code|coded as|decoded as|is written as\s*['"‘]?[A-Z0-9$#@]{2,})\b/i.test(t)) {
    return { topicId: 'series-coding-decoding', subtopic: 'Coding-Decoding', confidence: 97 };
  }
  if (/\b(interchang(ed|ing)|comes? in (the )?place of|replace the question mark|question mark|\?\s*$|missing number|letter[- ]?number clusters?|letter[- ]?clusters?|alphabetical order|english alphabetical|english dictionary|meaningful order|number and symbol series|counting to be done from left to right|(added|subtracted) (to|from) each (odd|even) digit|denotes\s*['"‘]?[+\-×÷*/]|stands for\s*['"‘]?[+\-×÷*/])\b/i.test(t)) {
    return { topicId: 'series-coding-decoding', subtopic: 'Series & Mathematical Operations', confidence: 96 };
  }
  return { topicId: 'series-coding-decoding', subtopic: 'General Reasoning & Series', confidence: 86 };
}

function classifyQuantDetail(t, optsText = '') {
  const combined = `${t} ${optsText}`;
  if (/\b(sin|cos|tan|cot|sec|cosec)(?:\s*\(|\s+(?:[θαβφ0-9]|[abcxyz]\b))|\b(trigonometr|angle of elevation|angle of depression)\b/i.test(combined)) {
    return { topicId: 'algebra-trigonometry', subtopic: 'Trigonometry & Heights/Distances', confidence: 97 };
  }
  if (/\b(polynomial|quadratic|root of the equation|x\s*\+\s*1\/x|x\^2|algebraic|linear equation|simplify.*x|value of k|when\s+[xy]\s*=|x\s*-\s*y\s*=|a\s*\+\s*b\s*=)\b/i.test(t) || /\d+[xy]\s*[23]/.test(t)) {
    return { topicId: 'algebra-trigonometry', subtopic: 'Algebra & Equations', confidence: 95 };
  }
  if (/\b(pie chart|bar graph|histogram|line graph|given table|following table|standard deviation|variance|median|mode of|mode and median|modal|arithmetic mean|mean of|class interval|cumulative frequency|empirical formula|probability|dice is thrown|card is drawn|at random)\b/i.test(t)) {
    return { topicId: 'data-interpretation', subtopic: 'Data Interpretation, Statistics & Probability', confidence: 96 };
  }
  if (/\b(triangle|polygon|interior angles?|exterior angles?|chord|tangent|secant|congruent|similar triangles|isosceles|equilateral|parallelogram|rhombus|trapezium|cyclic quadrilateral|incentre|circumcentre|orthocentre|centroid|supplementary angles?|complementary angles?|transversal|vertically opposite|sector|angle\s+[a-z]{3})\b/i.test(t) || /[△∠⟂]/.test(t)) {
    return { topicId: 'mensuration-geometry', subtopic: 'Geometry (Triangles, Circles & Angles)', confidence: 96 };
  }
  if (/\b(area of|perimeter of|circumference|volume|surface area|curved surface|total surface|cylinder|cone|sphere|hemisphere|cuboid|cube|prism|pyramid|radii|radius|diameter|diagonal|mensuration)\b/i.test(t)) {
    return { topicId: 'mensuration-geometry', subtopic: 'Mensuration (2D & 3D)', confidence: 96 };
  }
  if (/\b(simple interest|compound interest|compounded annually|compounded half-yearly|sum of money|rate of interest|per annum|principal)\b/i.test(t)) {
    return { topicId: 'percentage-profit-loss', subtopic: 'Simple & Compound Interest', confidence: 97 };
  }
  if (/\b(cost price|selling price|marked price|profit|loss|gain percent|discount|successive discount|shopkeeper|article for ₹|sold an article)\b/i.test(t)) {
    return { topicId: 'percentage-profit-loss', subtopic: 'Profit, Loss & Discount', confidence: 97 };
  }
  if (/\b(percentage|percent)\b|%\s*(of|more|less|increase|decrease|population|salary|income|expenditure|votes|election)\b|(increase|decrease|reduce|raise)(?:d|s)?\s+by\s+\d+(?:\.\d+)?%/i.test(t)) {
    return { topicId: 'percentage-profit-loss', subtopic: 'Percentage', confidence: 96 };
  }
  if (/\b(pipe|cistern|fill a tank|empty the tank|working alone|can do a piece of work|complete the work|efficiency|men and \d+ women|days to complete|wages|typist takes|minutes to type)\b/i.test(t)) {
    return { topicId: 'time-speed-distance-work', subtopic: 'Time & Work / Pipes & Cisterns', confidence: 97 };
  }
  if (/\b(speed of|speeds? of|doubles? (his|her|its) speed|covering a distance|km\/hr?|kmph|m\/s|m\/sec|trains?|platform|crosses a pole|upstream|downstream|boat|stream|average speed|relative speed|time taken to cover|distance between|total time)\b/i.test(t)) {
    return { topicId: 'time-speed-distance-work', subtopic: 'Time, Speed, Distance, Trains & Boats', confidence: 97 };
  }
  if (/\b(ratio|proportion|mean proportional|third proportional|fourth proportional|times of [a-z]\s*=|share of|mixture|alligation|milk and water|alloy|partnership|invested|present age|years ago|years hence|average (of|weight|marks|height|age|speed|score|salary|price|runs|income|expenditure|monthly|daily|yearly|weekly|boys|girls|students))\b/i.test(t)) {
    return { topicId: 'ratio-proportion-mixtures', subtopic: 'Ratio, Proportion, Averages & Mixtures', confidence: 96 };
  }
  if (/\b(hcf|lcm|greatest common|least common|divisible by|remainder|unit digit|prime number|co-prime|composite|natural numbers|whole numbers|simplify|evaluate|value of|bodmas|fraction|surds|indices|square root|cube root|decimal)\b/i.test(t)) {
    return { topicId: 'number-system', subtopic: 'Number System, HCF/LCM & Simplification', confidence: 95 };
  }
  return { topicId: 'number-system', subtopic: 'Arithmetic & Quantitative Aptitude', confidence: 88 };
}

function classifyEnglishDetail(t) {
  if (/\b(meaning of (the )?(given )?idiom|idiom|phrase|proverb)\b/i.test(t)) {
    return { topicId: 'idioms-phrases', subtopic: 'Idioms & Phrases', confidence: 97 };
  }
  if (/\b(one[-\s]?word substitut|group of words|correctly spelt|incorrectly spelt|wrongly spelt|misspelt|misspelled|correct spelling|incorrect spelling)\b/i.test(t)) {
    return { topicId: 'one-word-substitution', subtopic: 'One-Word Substitution & Spelling', confidence: 97 };
  }
  if (/\b(synonym|antonym|nearest in meaning|opposite in meaning)\b/i.test(t)) {
    return { topicId: 'vocabulary', subtopic: 'Synonyms & Antonyms', confidence: 97 };
  }
  if (/\b(passage|comprehension|cloze test|blank no\.)\b/i.test(t)) {
    return { topicId: 'reading-comprehension', subtopic: 'Reading Comprehension & Cloze Test', confidence: 97 };
  }
  if (/\b(jumbled order|rearrange|para[-\s]?jumble|meaningful and coherent paragraph)\b/i.test(t)) {
    return { topicId: 'sentence-rearrangement', subtopic: 'Sentence Rearrangement (Para Jumbles)', confidence: 96 };
  }
  if (/\b(grammatical error|segment that contains|no substitution|passive voice|active voice|which voice|active to passive|passive to active|indirect speech|direct speech|reported speech|fill in the blank|appropriate option to substitute|improve the underlined|parts? of speech)\b/i.test(t)) {
    return { topicId: 'grammar-error-spotting', subtopic: 'Grammar, Error Spotting & Voice/Narration', confidence: 97 };
  }
  return { topicId: 'grammar-error-spotting', subtopic: 'English Usage & Grammar', confidence: 88 };
}

function classifyComputerDetail(t) {
  if (/\b(sql|rdbms|dbms|database|primary key|foreign key|candidate key|normalization|er diagram|relational algebra|tuple|acid properties)\b/i.test(t)) {
    return { topicId: 'dbms', subtopic: 'DBMS & SQL', confidence: 96 };
  }
  if (/\b(operating system|windows\s+(xp|7|10|11|os|nt)|linux|unix|ms[-\s]?dos|kernel|deadlock|paging|page fault|virtual memory|scheduling algorithm|booting|warm booting|cold booting|restarting a computer|hibernation mode|sleep mode|file systems?|device drivers?|control panel|taskbar|powershell|\.msi\b|command prompt)\b/i.test(t)) {
    return { topicId: 'operating-systems', subtopic: 'Operating Systems', confidence: 96 };
  }
  if (/\b(osi model|tcp\/ip|http|https|ftp|smtp|dns|dhcp|ip address|mac address|lan|wan|man|router|switch|modem|firewall|topology|ethernet|bandwidth|web browser|hypertext|url|e[-\s]?mail)\b/i.test(t)) {
    return { topicId: 'computer-networks', subtopic: 'Computer Networks & Internet', confidence: 96 };
  }
  if (/\b(logic gate|nand|nor|xor|truth table|flip[-\s]?flop|hexadecimal|octal|binary number|2'?s complement|ascii|unicode|ebcdic|boolean algebra|alu|register|microprocessor)\b/i.test(t)) {
    return { topicId: 'digital-logic', subtopic: 'Digital Logic & Number Systems', confidence: 96 };
  }
  if (/\b(data structure|linked list|binary tree|stack|queue|lifo|fifo|time complexity|big[-\s]?o|sorting algorithm|traversal|recursion|directory acyclic graph)\b/i.test(t)) {
    return { topicId: 'data-structures-algorithms', subtopic: 'Data Structures & Algorithms', confidence: 95 };
  }
  if (/\b(compiler|assembler|interpreter|object[-\s]?oriented|polymorphism|encapsulation|inheritance|python|java\b|javascript|c\+\+|html|css|xml|machine language|assembly language|fortran|cobol)\b/i.test(t)) {
    return { topicId: 'programming-oop', subtopic: 'Programming Languages & OOP', confidence: 95 };
  }
  if (/\b(malware|ransomware|phishing|trojan|spyware|adware|worm|antivirus|cyber security|cryptography|encryption|sdlc|waterfall model|agile|software testing)\b/i.test(t)) {
    return { topicId: 'software-engineering', subtopic: 'Cyber Security & Software Engineering', confidence: 95 };
  }
  return { topicId: 'computer-fundamentals', subtopic: 'Computer Fundamentals & MS Office', confidence: 93 };
}

function classifyScienceDetail(t) {
  const cleanForBioPlant = t.replace(/\b(power|solar|nuclear|thermal|industrial|manufacturing)\s+plants?\b/gi, 'facility');
  const phy = /\b(newton|ohm|volt|ampere|watt|joule|hertz|pascal|tesla|dioptre|si unit|velocity|acceleration|displacement|path length|speed-time|momentum|inertia|gravitation|friction|concave|convex|lens|mirror|refraction|reflection|scattering|tyndall|diffraction|dispersion|prism|wavelength|frequency|decibel|ultrasound|infrasound|reverberation|echo|sound wave|magnetic|electromagnet|solenoid|thermodynamics|latent heat|specific heat|nuclear|fission|fusion|kinetic energy|potential energy|pressure|buoyancy|archimedes|barometer|ammeter|voltmeter|galvanometer|resistor|rheostat|resistance|capacitance|semiconductor|diode|electrical transmission|transformer|solar constant|myopia|hypermetropia|presbyopia|focal length|refractive index)\b/i.test(t);
  const chem = /\b(chemical|chemistry|atomic number|atomic mass|atomic model|thomson['’ʼ]?s model|rutherford['’ʼ]?s|bohr['’ʼ]?s model|dalton['’ʼ]?s|mass number|molar mass|formula unit mass|isotope|isobar|valency|periodic table|representative elements|mendeleev|ph value|ph scale|acids?|bases?|alkali|neutralization|salts?|oxidation|reduction|redox|oxidiz(ed|ing)|reduc(ed|ing)|catalyst|polymer|vulcanization|alloys?|brass|bronze|steel|amalgam|hydrocarbons?|saturated carbon|alkanes?|alkenes?|alkynes?|homologues?|functional group|ethanol|methane|bleaching powder|baking soda|washing soda|plaster of paris|gypsum|noble gas|halogens?|electrolysis|electrolyte|ionic bond|covalent|avogadro|mole concept|chemical formula|chemical reaction|combination reaction|substitution reaction|decomposition reaction|displacement reaction|solutions?|solute|solvent|colloid|suspension|combustion|reactivity series|roasting|calcination|smelting|precipitate|lime water|litmus|phenolphthalein|zinc|zno|na2o|sodium|potassium|calcium|magnesium|chlorine|hydrogen|oxygen|oxides?|hydroxides?|carbonates?|chlorides?|sulphate|sulfate|sulphuric|hydrochloric|nitric|acetic|ester|alcohol|alkoxide|alkyl|sn2|sn1|ores?|metals? (when heated|and a non[-\s]?metal|react with)|freon|sour taste|electrons?|protons?|neutrons?)\b/i.test(t);
  const bio = /\b(cells?|mitochondria|ribosome|chloroplast|lysosome|nucleus|prokaryot|eukaryot|mitosis|meiosis|dna|rna|chromosome|genes?|genetics?|genome|mendel|vitamins?|deficiency|scurvy|beriberi|rickets|pellagra|haemoglobin|blood group|human blood|human eye|pupil|iris|cornea|retina|ciliary muscles?|nitrogenous waste|organ|platelet|rbc|wbc|heart|kidney|nephron|neuron|endocrine|hormones?|insulin|thyroid|pituitary|photosynthesis|chlorophyll|xylem|phloem|stomata|transpiration|bryophyte|pteridophyte|angiosperm|bacteria|fungi|protozoa|malaria|tuberculosis|cholera|typhoid|vaccine|enzymes?|amylase|pepsin|digestion|respiration|inhalation|alveoli|respiratory|pathogen|retrovirus|hiv|aids|lymphocytes?|antibod(y|ies)|antigens?|viral|pollination|fertilis(ed|ation)|fertiliz(ed|ation)|ivf|uterus|implanted|seed|root hair|meristematic|connective tissue|tissue|botanist|zoologist|wildlife reserve|forest cover|organic farming|mosquito|vector|plants?|embryo|germination|reproduction|reproduce|living things?|living organisms?|biodegradable|non[-\s]?biodegradable|ecosystem|food chain|food web|trophic level)\b/i.test(cleanForBioPlant) || (/\bvirus\b/i.test(t) && !/\b(malware|trojan|antivirus|computer|software|worm|ransomware|phishing|cyber)\b/i.test(t));

  if (bio && !phy && !chem) return { topicId: 'biology', subtopic: 'Biology & Life Sciences', confidence: 96 };
  if (chem && !phy && !bio) return { topicId: 'chemistry', subtopic: 'Chemistry', confidence: 96 };
  if (phy && !chem && !bio) return { topicId: 'physics', subtopic: 'Physics', confidence: 96 };
  if (bio && /\b(human blood|human eye|iris|pupil|cornea|retina|nitrogenous waste|fertilis|uterus|ivf|haemoglobin|respiration|photosynthesis|biodegradable|ecosystem)\b/i.test(t)) {
    return { topicId: 'biology', subtopic: 'Biology & Life Sciences', confidence: 93 };
  }
  if (chem && phy && /\b(atom|atomic|thomson|rutherford|bohr|electron|proton|neutron|ion|bond|reaction|metal|ore|acid|oxide|solution|carbon|sodium|calcium|hydrocarbon|combustion)\b/i.test(t)) {
    return { topicId: 'chemistry', subtopic: 'Chemistry', confidence: 92 };
  }
  if (bio) return { topicId: 'biology', subtopic: 'Biology & Life Sciences', confidence: 91 };
  if (chem) return { topicId: 'chemistry', subtopic: 'Chemistry', confidence: 91 };
  if (phy) return { topicId: 'physics', subtopic: 'Physics', confidence: 91 };
  return { topicId: 'physics', subtopic: 'General Science & Technology', confidence: 82 };
}

function classifyGkDetail(t, sectionTopicId = null) {
  if (sectionTopicId) {
    return {
      topicId: sectionTopicId,
      subtopic: TOPIC_NAME_BY_ID[sectionTopicId] || 'General Knowledge',
      confidence: 96
    };
  }
  if (/\b(constitution|constitutional|article\s+\d+|amendment|preamble|fundamental rights?|fundamental duties|directive principles?|dpsp|parliament|parliamentary|lok sabha|rajya sabha|president of india|vice[-\s]?president|prime minister|supreme court|high court|chief justice|governor|chief minister|election commission|cag|attorney general|advocate general|finance commission|upsc|niti aayog|panchayati raj|gram sabha|gram panchayat|municipality|municipal corporation|schedule\s+(of|i+|v|x|\d+)|writ|habeas corpus|mandamus|citizenship|constituent assembly|money bill|ordinance|speaker of lok sabha|official languages?|tribunal|public servants?|nalsa|ipc\b|bns\b|bnss\b|bsa\b|anti-defection|lokpal)\b/i.test(t)) {
    return { topicId: 'indian-polity', subtopic: 'Indian Polity & Constitution', confidence: 96 };
  }
  if (/\b(indus valley|harappa|mohenjo|vedic|rigved|upanishad|arthashastra|megasthenes|milindapanho|buddha|buddhism|jainism|mahavira|mauryan?|ashoka|gupta|chandragupta|harshavardhana|kshatrapas|sudarshana lake|chola|pandya|pallava|chalukya|rashtrakuta|hoysala|satavahana|vijayanagara|krishnadevaraya|kakatiya|delhi sultanate|qutub|iltutmish|alauddin|mughal|babur|akbar|jahangir|shah jahan|aurangzeb|maratha|shivaji|battle of|revolt of 1857|santhal|munda|birsa|east india company|gandhiji?|satyagraha|rowlatt|subhas chandra bose|nehru|tilak|bhagat singh|swadeshi|quit india|non-cooperation|civil disobedience|dandi|indian national congress|viceroy|governor[-\s]?general|partition of bengal|diwani|arms act|vernacular press|dyarchy|ilbert bill|charter act|regulating act|government of india act|simon commission|cabinet mission|cripps mission|brahmo samaj|arya samaj|satyashodhak|ramakrishna mission|raja ram mohan|jyotiba phule|dayanand saraswati|bhakti|sufi|cornwallis|permanent settlement|ryotwari|mahalwari|doctrine of lapse|subsidiary alliance|plassey|buxar|warren hastings|dalhousie|curzon|bentinck|wellesley|mountbatten|mansabdari)\b/i.test(t)) {
    return { topicId: 'indian-history', subtopic: 'Indian History', confidence: 96 };
  }
  if (/\b(capital(\s+city)?\s+of|currency of|rivers?|tributar(y|ies)|ganga|brahmaputra|godavari|krishna|kaveri|mahanadi|narmada|tapi|indus|mountains?|himalayas?|peaks?|plateaus?|deccan|deserts?|thar|sahara|soils?|alluvial|black soil|laterite|monsoons?|climate|cyclones?|anticyclone|el nino|latitude|longitude|equator|tropic of cancer|tropic of capricorn|oceans?|straits?|islands?|islets?|peninsula|archipelago|isthmus|passes?|nathu la|khyber|dams?|bhakra|hirakud|continents?|volcan(o|oes)|earthquakes?|endogenic|exogenic|weathering|slump|tectonic|granite|igneous|sedimentary|metamorphic|glaciers?|deltas?|estuar(y|ies)|coastlines?|ports?|iron ore|coal|bauxite|solar system|nebular|planets?|boundar(y|ies)|borders?|landlocked|census|sex ratio|density of population|season.*temperature.*humidity|shifting agriculture|shifting cultivation|jhum|kharif|rabi|zaid|andaman\s*&?\s*nicobar|lakshadweep|western ghats|eastern ghats|aravalli)\b/i.test(t)) {
    return { topicId: 'geography', subtopic: 'Geography', confidence: 95 };
  }
  if (/\b(gdp|gnp|nnp|national income|reserve bank|rbi|repo rate|reverse repo|crr|slr|inflation|deflation|fiscal deficit|revenue deficit|primary deficit|monetary policy|gst|cgst|sgst|igst|goods and services tax|budget|five[-\s]?year plan|mahalanobis|hindu rate of growth|poverty|unemployment|sebi|stock exchange|world bank|imf|wto|minimum support price|msp|industrial policy|balance of payments|fdi|disinvestment|systemically important banks|economies of scale|saving in costs|marginal utility|law of demand|elasticity|monopoly|oligopoly|nabard|sidbi|nbfc|lpg reforms|liberalisation|rural development programmes?|food security|money laundering|prevention of money|redistributing land|land reforms?|zamindari abolition|green revolution|per capita income)\b/i.test(t)) {
    return { topicId: 'indian-economy', subtopic: 'Indian Economy', confidence: 95 };
  }
  if (/\b(national park|wildlife sanctuary|biosphere reserve|tiger reserve|ramsar|wetland|biodiversity|ecosystem|food chain|ozone layer|greenhouse|black carbon|global warming|emissions?|pollution|cites\b|unep|unfccc|cop\d+|kyoto|montreal protocol|paris agreement|chipko|endangered|iucn|red data book|endemic|invasive species|eutrophication|biomagnification|acid rain|biogeochemical|forest cover|mangrove|sundarbans|kaziranga|jim corbett|water bird census|biodegradable)\b/i.test(t)) {
    return { topicId: 'environment-ecology', subtopic: 'Environment & Ecology', confidence: 95 };
  }
  if (/\b(yojana|abhiyan|pradhan mantri|vb-g ram g|scheme|mission|jan dhan|ayushman bharat|mgnrega|nrega|swachh bharat|make in india|skill india|atal pension|mudra|pm-?kisan|beti bachao|pm poshan|ujjwala|rural development schemes?|welfare scheme|public distribution system)\b/i.test(t)) {
    return { topicId: 'government-schemes', subtopic: 'Government Schemes & Welfare', confidence: 93 };
  }
  return { topicId: 'static-gk', subtopic: 'Static GK & Culture', confidence: 87 };
}

function classifyCurrentAffairsDetail(t) {
  if (/\b(military exercise|naval exercise|air exercise|joint exercise|tri-services|circumnavigation|drdo|missile|mpatgm|ins\s+[a-z]+|tejas|rafale|fighter jets?|submarine|defence|agni|brahmos|akash|s-400|indian navy|indian air force)\b/i.test(t)) {
    return { topicId: 'defence-summits-ca', subtopic: 'Defence & Joint Exercises CA', confidence: 94 };
  }
  if (/\b(olympic|winter games|asian games|commonwealth|world cup|ipl|wimbledon|australian open|french open|us open|grand slam|chess|squash|badminton|tennis|national games|khelo india|medal|tournament|championship|arjun award|khel ratna|padma|bharat ratna|nobel prize|oscar|grammy|iifa|sahitya akademi|jnanpith|dada saheb|pulitzer|booker|best director|award)\b/i.test(t)) {
    return { topicId: 'sports-awards-ca', subtopic: 'Sports & Awards CA', confidence: 94 };
  }
  if (/\b(isro|gaganyaan|chandrayaan|aditya-l1|nasa|axiom|iss\b|space|satellite|cms-03|vyommitra|\bai\b|ai[-\s]?based|ai tool|artificial intelligence|bharatgen|quantum|crispr|biotech|gene therapy|launch vehicle|pslv|gslv|lvm3|cyber security|supercomputer|h5 bird flu)\b/i.test(t)) {
    return { topicId: 'science-tech-ca', subtopic: 'Science, Space & Tech CA', confidence: 94 };
  }
  if (/\b(rbi|reserve bank|budget|appropriation bill|economic survey|gdp|imf|world bank|wto|trade agreement|cepa|mou|repo rate|fintech|fiscal deficit|gst day|fao food price|mckinsey)\b/i.test(t)) {
    return { topicId: 'economy-banking-ca', subtopic: 'Economy & Banking CA', confidence: 92 };
  }
  if (/\b(g20|g7|brics|sco|asean|quad|nato|unesco|\bun\b|united nations|interpol|world trade organization|ministerial conference|summit|bilateral|diplomatic|board of peace|chairship|prime minister of|president of|visited|global gender gap|global index|world report|international|which country)\b/i.test(t)) {
    return { topicId: 'international-affairs', subtopic: 'International Current Affairs', confidence: 92 };
  }
  return { topicId: 'national-affairs', subtopic: 'National Current Affairs', confidence: 90 };
}

function isStrongComputerQuestion(t, rawText = '') {
  // Block reasoning / economy / polity / scheme / literature false positives cleanly
  if (/\b(sitting around|circular table|facing the centre|statements? and conclusions?|syllogism|hindu rate of growth|industrial policy|mughal|emperor|diwan of|minimum support price|letter[-\s]?number|code language|vb[:-\s]?g[\s-]?ram[\s-]?g|g[-\s]?ram[\s-]?g|rozgar|ajeevika|interpreter of maladies|author of the book|novel\b|fiction\b)\b/i.test(t)) {
    return false;
  }
  // Dated 2025/2026 government cyber launches belong to Current Affairs
  if (/\b(in\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+202[4-7]|launched by c-dac|cyber security awareness training programme)\b/i.test(t)) {
    return false;
  }
  // Biological virus vs software virus disambiguation
  if (/\bvirus\b/i.test(t) && !/\b(malware|trojan|antivirus|computer|software|worm|ransomware|phishing|cyber)\b/i.test(t)) {
    return false;
  }
  // Case-sensitive uppercase acronym guard prevents matching person name "Ram" or letter cluster "MAN"
  const upperAcronyms = /\b(CPU|RAM|ROM|EPROM|EEPROM|BIOS|USB|SSD|HDD|HTTP|HTTPS|FTP|SMTP|DNS|SQL|DBMS|RDBMS|OSI|LAN|WAN|URL|HTML|CSS|XML|ASCII|EBCDIC|FIFO|LIFO|GIGO)\b/.test(rawText);
  const strongComputerRegex = /\b(central processing unit|random access memory|read only memory|cache memory|motherboard|microprocessor|input device|output device|ms[-\s]?word|ms[-\s]?excel|ms[-\s]?power\s*point|ms[-\s]?office|excel 365|power\s*point|word processing software|spreadsheet|print preview|cell address|shortcut key|ctrl\s*\+|alt\s*\+|operating systems?|ms[-\s]?dos|linux|unix|windows\s+(os|xp|7|10|11|explorer|shortcut)|kernel|booting|warm booting|cold booting|restarting a computer|hibernation mode|sleep mode|file systems?|file explorer|recycle bin|taskbar|create a new folder|garbage in garbage out|computer characteristic|page fault|device drivers?|powershell|\.msi\b|directory acyclic graph|primary key|foreign key|normalization|relational database|osi model|tcp\/ip|ip address|mac address|metropolitan area network|router|switch|modem|firewall|web browser|hypertext|compiler|interpreter|assembler|programming language|java\b|javascript|java script|python|c\+\+|binary number|hexadecimal|octal|logic gate|nand gate|nor gate|xor gate|flip[-\s]?flop|data structure|linked list|binary tree|malware|ransomware|phishing|trojan|spyware|antivirus|cyber security|supercomputer|param\s*\d+|pratyush|mihir|kilobyte|megabyte|gigabyte|terabyte)\b/i;
  return upperAcronyms || strongComputerRegex.test(t);
}

function isStrongEnglishQuestion(t) {
  return /\b(grammatical error|segment that contains|no substitution|synonym|antonym|meaning of (the )?(given )?idiom|one[-\s]?word substitut|correctly spelt|incorrectly spelt|wrongly spelt|misspelt|misspelled|correct spelling|incorrect spelling|passive voice|active voice|which voice|active to passive|passive to active|indirect speech|direct speech|reported speech|para[-\s]?jumble|jumbled order|meaningful and coherent paragraph|fill in the blank|most appropriate word to fill|most appropriate option to substitute|cloze test|nearest in meaning|opposite in meaning|in the following passage.*blanks)\b/i.test(t);
}

function isStrongScienceQuestion(t) {
  if (/\b(pathogen|retrovirus|hiv|aids|lymphocytes?|bacteria|fungi|protozoa|malaria|tuberculosis|cholera|typhoid|vaccine)\b/i.test(t) || (/\bvirus\b/i.test(t) && !/\b(malware|trojan|antivirus|computer|software|worm|ransomware|phishing|cyber)\b/i.test(t))) {
    return true;
  }
  return /\b(si unit|international system of units|newton['’ʼ]?s|ohm['’ʼ]?s|boyle['’ʼ]?s|charles['’ʼ]?|archimedes|avogadro|atomic number|atomic mass|atomic model|thomson['’ʼ]?s model|rutherford['’ʼ]?s|bohr['’ʼ]?s model|dalton['’ʼ]?s|formula unit mass|molar mass|periodic table|representative elements|actinoid|lanthanoid|noble gas|halogens?|alkali metal|alkaline earth|metalloid|chemical element|chemical equation|chemical formula|chemical reaction|combination reaction|substitution reaction|decomposition reaction|displacement reaction|reactivity series|valence electron|isotope|isobar|valency|ph value|ph scale|acids?|alkali|photosynthesis|autotrophic|heterotrophic|mitochondria|chlorophyll|chromosome|dna\b|rna\b|genome|genetic|ribosome|enzymes?|vitamins?|haemoglobin|white blood cells?|red blood cells?|blood cells?|lymph|plasma|viscose|cellulose|xylem|phloem|nephron|alveoli|inhalation|respiratory|pollination|fertilisation|fertilization|root hair|meristematic|connective tissue|concave|convex|focal length|refractive index|refraction|scattering|reflection|wavelength|frequency|time period|magnetic field|kinetic energy|potential energy|bleaching powder|baking soda|washing soda|plaster of paris|alloys?|brass|bronze|hydrocarbons?|alkanes?|alkenes?|alkynes?|homologues?|alkoxide|alkyl|sn2|electrolyte|combustion of carbon|cell wall|prokaryotic|eukaryotic|blood group|deficiency disease|scurvy|beriberi|rickets|goitre|neuron|endocrine|pituitary|thyroid|insulin|cornea|retina|liver|kidney|digestion|respiration|reverberation|metal and a non[-\s]?metal|living\s*things?|living organisms?|characteristic of all living|human eye|ciliary muscles?|myopia|hypermetropia)\b/i.test(t);
}

function isStrongMathQuestion(t, opts) {
  // Never steal pure GK/CA/Polity/Economy/History questions into Quant unless unmistakable math calculation
  const isClearGkStem = /\b(five[-\s]?year plan|sex ratio|article\s+\d+|constitution|amendment|lok sabha|rajya sabha|parliament|rbi|reserve bank|repo rate|gdp|economic activity|oil palm|napcc|core missions|cancer centres|charter act|khelo india|dynasty|king|emperor|census|islands?|islets?|rocky outcrops?|andaman|nicobar)\b/i.test(t);
  const hasExplicitAlgebraOrArithmetic = /\b(hcf|lcm|simple interest|compound interest|cost price|selling price|marked price|sin\s*\(|cos\s*\(|tan\s*\(|quadratic|simplify|evaluate)\b/i.test(t) || /\d+\s*[÷×]\s*\d+|√\d+|\d+\/\d+\s*[+\-×÷]\s*\d+/.test(t);
  if (isClearGkStem && !hasExplicitAlgebraOrArithmetic) {
    return false;
  }

  const numericOptsCount = opts.filter((o) => o && /^[-+]?[\d.,/%₹Rs\s]+(\s*(cm|m|km|hrs?|mins?|sec|days?|years?|kg|g|l|ml|deg|°|sq\.?\s*(cm|m)|cu\.?\s*(cm|m)|km\/hr?|m\/s|%))?$/i.test(o)).length;
  const hasMathCue = /\b((evaluate|simplify)\s*[:.,]?\s*[-+(\d√xya-z]|(find|what is) the value of\s*[(\d√xya-zθ+\-*/^]|thevalue of|if\s+[a-z]\s*[+\-*/=^:]|hcf|lcm|simple interest|compound interest|compounded (annually|half)|per annum|cost price|selling price|marked price|list price|profit percent|loss percent|profit of \d+%|loss of \d+%|gain of \d+%|successive discount|discount of \d+%|ratio of [a-z0-9]+ (to|and) [a-z0-9]+|in the ratio|ratio is \d+:\d+|mean proportional|third proportional|fourth proportional|can complete a piece of work|working alone|(pipes?|taps?).*(fill|empty).*(cistern|tank)|pipes?\s+[a-z0-9]+\s+and\s+[a-z0-9]+|typist takes \d+|speed of (the )?(train|boat|car|bus)|speeds? of .* km\/hr?|trains? .* (moving|running|crossing)|km\/hr?|kmph|upstream|downstream|perimeter of|circumference|area of (a |the )?(triangle|circle|square|rectangle|rhombus|trapezium|parallelogram|quadrilateral|polygon|sector|ring|cylinder|cone|sphere|cube|cuboid|surface|curved surface|total surface|base|shaded)|volume of|volume \(in |surface area|curved surface|triangle|circle|radii|radius|diameter|chord|tangent|supplementary angles?|complementary angles?|transversal|rhombus|trapezium|parallelogram|cylinder|cone|sphere|hemisphere|cuboid|(?:sin|cos|tan|cot|sec|cosec)(?:\s*\(|\s+(?:[θαβφ0-9]|[abcxyz]\b))|average (of|weight|marks|height|age|speed|score|salary|price|income|runs)|arithmetic mean|median of|mode and median|class interval|remainder when|divisible by|quadratic equation|consecutive (even|odd|integers|numbers)|present age|years ago|years hence)\b|(increase|decrease|reduce|raise)(?:d|s)?\s+by\s+\d+(?:\.\d+)?%/i.test(t);
  const hasRatioOrExpr = /\d+\s*:\s*\d+\s*,|\d+\s*[÷×]\s*\d+|√\d+|\d+\/\d+\s*[+\-×÷]\s*\d+|\(\s*-?\d+\s*\)\s*[+\-×÷]|\d+(?:\.\d+)?%/.test(t);
  return hasMathCue || (hasRatioOrExpr && /\b(largest|smallest|fraction|ratio|percent|percentage|increase|decrease|more than|less than|price|value|discount|interest|sum|total|remaining|salary)\b/i.test(t)) || (numericOptsCount >= 3 && /\b(how many|find the|calculate|equal to|equals|what will be|sum of|product of)\b/i.test(t) && !/\b(article|year|born|died|established|founded|amendment|schedule|census|constituenc(y|ies)|election|assembly|parliament|lok sabha|rajya sabha|president|prime minister|states|districts|si unit|base quantities|population rank|schemes?|projects?|missions?|centres?|laws?|awards?|medals?|islands?|islets?|peaks?|mountains?|rivers?|lakes?|bones|teeth|chromosomes?|planets?|satellites?|elements?|languages?)\b/i.test(t));
}

function isStrongReasoningQuestion(t, rawText = '') {
  const hasCodedBlood = /[#@&$%*₹÷×+\-/]\s*means\s*[‘'"']?[a-z]\s+is\s+the\s+(father|mother|son|daughter|brother|sister|husband|wife|uncle|aunt)/i.test(t);
  const hasUpperPairBlood = /\b[A-Z]\s+is\s+the\s+(father|mother|son|daughter|brother|sister|husband|wife|paternal|maternal)\b/.test(rawText);
  const hasBloodCue = hasCodedBlood || hasUpperPairBlood || /\b(blood relation|how is [a-z0-9]+ related to [a-z0-9]+|pointing to a photograph|introducing a (man|woman|boy|girl)|paternal grandfather|maternal grandfather|son-in-law|daughter-in-law)\b/i.test(t);

  return hasBloodCue || /\b(sitting around|circular table|facing the centre|facing outward|sitting in a row|sit in a row|standing in a row|from the (left|right) end|rank from|immediate left|immediate right|different floors|lowermost floor|topmost floor|same ?building|lives? (above|below)|kept one over the other|(five|six|seven|eight|nine)\s+(boxes|floors|people|persons|friends)\b.*(different day|building|floor|row|table|above|below|left|right)|different day of (a |the )?(same )?week|starting from monday|read\s+the\s+given\s+statements?(?:\s*\(s\))?\s*and\s*conclusions?|statements?(?:\s*\(s\))?\s*and\s*conclusions?|syllogism|certain code language|coded as|is written as\s*['"‘]?[A-Z0-9$#@]{2,}|comes? in (the )?place of|in place of\s*[‘'"?]?\?|replace the question mark|letter[-\s]?number clusters?|letter[-\s]?clusters?|english ?alphabetical|number and symbol series|counting to be done from left to right|(added|subtracted) (to|from) each (odd|even) digit|digits in the number .* arranged in (ascending|descending)|related to [a-z]{2,} in a certain way|related in the same way|operations should be performed on the whole numbers|numbers of the following sets|same relationship|related to the third|odd one out|three of the following four|alike in (some|a certain) manner|one is different|different from the rest|drives?\s+\d+|walks?\s+\d+|turns? left|turns? right|takes? a (left|right) turn|towards (north|south|east|west)|mirror image|water image|paper is folded|opposite face|embedded figure|interchang(ed|ing).*['"‘]?[+\-×÷*/]|denotes\s*['"‘]?[+\-×÷*/]|stands for\s*['"‘]?[+\-×÷*/])\b/i.test(t);
}

function isCurrentAffairsQuestion(t, q) {
  if (String(q?._sourceOrigin || '') === 'current-affairs') return true;

  // Never steal explicit Indian Constitution Articles, Ancient/Medieval History, or pure textbook Science into Current Affairs
  const isClearStatic = /\b(constitution|article\s+\d+|fundamental rights?|preamble|maurya|mughal|indus valley|harappa|vedic|ashoka|akbar|revolt of 1857|delhi sultanate|photosynthesis|mitochondria|ohm|newton|si unit|atomic number|periodic table|acid|ph value|tropic of cancer|latitude|longitude)\b/i.test(t);
  if (isClearStatic) return false;

  const isRecentYear = /\b(202[3-7])\b/.test(t);
  const isCaSection = String(q?.sectionName || '').toLowerCase().includes('current affairs');
  const hasExplicitDatedCaCue = /\b(union budget\s+202[3-7]|economic survey\s+202[3-7]|padma awards?\s+202[3-7]|nobel prize\s+202[3-7]|republic day\s+202[3-7]|index\s+202[3-7]|iifa awards|global gender gap report|khelo india)\b/i.test(t);
  const hasDatedActionCue = /\b(appointed as|took oath|won the|host(ed|ing)|summit|ranking|launched\s+(in|by)|theme of|joint exercise|commemorate|first indigenous|awarded|released the memoir)\b/i.test(t);

  return hasExplicitDatedCaCue || (isRecentYear && (hasDatedActionCue || isCaSection || /\b(202[4-7])\b/.test(t)));
}

/**
 * Determine which official exam stages can legitimately include this question in mock tests.
 * Keeps AP regional questions strictly out of SSC/RRB mocks, English out of RRB mocks, etc.
 */
export function computeEligibleExams(q, classification, provenance) {
  const eligible = new Set();
  const subId = classification.subjectId;
  const topicId = classification.topicId;
  const text = getQuestionText(q).toLowerCase();

  // Always eligible for its own origin stage (unless corrupted/broken)
  if (provenance?.originStage && provenance.originStage !== 'practice' && provenance.originStage !== 'current-affairs') {
    eligible.add(provenance.originStage);
  }

  const isApSpecific =
    provenance?.originExamId === 'appsc-group-2' &&
    /\b(andhra pradesh|amaravati|visakhapatnam|vijayawada|tirupati|satavahana|ikshvaku|vishnukundina|kakatiya|reddi kingdom|eastern chalukyas|guntur|krishna district|godavari|rayalaseema|coastal andhra|telangana armed|ap bifurcation|ap state|polavaram|kurnool|kadapa|nellore|srikakulam|vizianagaram|prakasam|anantapur|chittoor)\b/i.test(text);

  if (isApSpecific) {
    // Keep AP regional questions strictly scoped to APPSC stages
    if (topicId === 'indian-history') eligible.add('appsc-group2-mains-p1');
    if (topicId === 'indian-economy') eligible.add('appsc-group2-mains-p2');
    eligible.add('appsc-group2-prelims');
    return Array.from(eligible);
  }

  if (subId === 'english-language') {
    eligible.add('ssc-cgl-tier1');
    eligible.add('ssc-cgl-tier2');
    eligible.add('ssc-chsl-tier1');
    eligible.add('ssc-chsl-tier2');
    eligible.add('ssc-mts-cbe');
    return Array.from(eligible);
  }

  if (subId === 'computer-science') {
    eligible.add('ssc-cgl-tier2');
    eligible.add('ssc-chsl-tier2');
    eligible.add('rrb-ntpc-ug-cbt1');
    eligible.add('rrb-ntpc-ug-cbt2');
    eligible.add('rrb-ntpc-grad-cbt1');
    eligible.add('rrb-ntpc-grad-cbt2');
    return Array.from(eligible);
  }

  if (subId === 'quantitative-aptitude' || subId === 'reasoning') {
    eligible.add('rrb-ntpc-ug-cbt1');
    eligible.add('rrb-ntpc-ug-cbt2');
    eligible.add('rrb-ntpc-grad-cbt1');
    eligible.add('rrb-ntpc-grad-cbt2');
    eligible.add('rrb-group-d-cbt');
    eligible.add('ssc-cgl-tier1');
    eligible.add('ssc-cgl-tier2');
    eligible.add('ssc-chsl-tier1');
    eligible.add('ssc-chsl-tier2');
    eligible.add('ssc-mts-cbe');
    if (provenance?.originExamId === 'appsc-group-2') {
      eligible.add('appsc-group2-prelims');
    }
    return Array.from(eligible);
  }

  if (subId === 'general-science') {
    eligible.add('rrb-group-d-cbt');
    eligible.add('rrb-ntpc-ug-cbt1');
    eligible.add('rrb-ntpc-ug-cbt2');
    eligible.add('rrb-ntpc-grad-cbt1');
    eligible.add('rrb-ntpc-grad-cbt2');
    eligible.add('ssc-cgl-tier1');
    eligible.add('ssc-cgl-tier2');
    eligible.add('ssc-chsl-tier1');
    eligible.add('ssc-mts-cbe');
    eligible.add('appsc-group2-mains-p2');
    return Array.from(eligible);
  }

  // General Knowledge & Current Affairs
  eligible.add('rrb-ntpc-ug-cbt1');
  eligible.add('rrb-ntpc-ug-cbt2');
  eligible.add('rrb-ntpc-grad-cbt1');
  eligible.add('rrb-ntpc-grad-cbt2');
  eligible.add('rrb-group-d-cbt');
  eligible.add('ssc-cgl-tier1');
  eligible.add('ssc-cgl-tier2');
  eligible.add('ssc-chsl-tier1');
  eligible.add('ssc-chsl-tier2');
  eligible.add('ssc-mts-cbe');
  if (subId === 'current-affairs' || ['indian-history', 'geography', 'government-schemes'].includes(topicId)) {
    eligible.add('appsc-group2-prelims');
  }
  if (topicId === 'indian-polity') {
    eligible.add('appsc-group2-mains-p1');
  }
  if (topicId === 'indian-economy') {
    eligible.add('appsc-group2-mains-p2');
  }

  return Array.from(eligible);
}

/**
 * Non-destructive quality validation flags. Never mutates or deletes records.
 */
export function validateQuestionQuality(q, classification = null) {
  const flags = [];
  const text = getQuestionText(q);
  const opts = getOptionTexts(q);
  const validOpts = opts.filter((o) => o.length > 0);
  const exp = getExplanationText(q);
  const ans = q?.correctAnswer;
  const stubCheck = isStubOrPlaceholderQuestion(q);

  if (!text || text.length < 5) flags.push('EMPTY_QUESTION_TEXT');
  if (stubCheck.isStub && stubCheck.reason === 'PLACEHOLDER_OR_STUB_TEXT') {
    flags.push('PLACEHOLDER_OR_STUB_TEXT');
  }
  if (validOpts.length < 4) flags.push('MISSING_OPTIONS');
  if (validOpts.length >= 2) {
    const uniqueOpts = new Set(validOpts.map((o) => o.toLowerCase()));
    if (uniqueOpts.size < validOpts.length) flags.push('DUPLICATE_OPTIONS');
  }
  if (typeof ans !== 'number' || !Number.isInteger(ans) || ans < 0 || ans > 3) {
    flags.push('INVALID_ANSWER_KEY');
  }
  if (/(\[image|diagram|given figure|shown below|following figure|missing graphic)/i.test(text) && !q?.imageUrl) {
    flags.push('MISSING_IMAGE_ASSET');
  }
  if (!exp || exp.length < 15 || /^verified from official/i.test(exp) || /official answer key\.?$/i.test(exp)) {
    flags.push('GENERIC_EXPLANATION');
  }
  if (classification && classification.confidence < 80) {
    flags.push('LOW_CONFIDENCE_CLASSIFICATION');
  }
  if (!q?.examName && !q?.examType && q?._sourceOrigin !== 'current-affairs') {
    flags.push('MISSING_EXAM_MAPPING');
  }

  return flags;
}

/**
 * Classify a single question conceptually using multi-signal structural analysis.
 * Respects explicit admin manual overrides (`q.manualClassificationOverride === true`).
 */
export function classifyQuestionConceptually(q) {
  const rawText = getQuestionText(q);
  const normalizedRaw = normalizeTextForMatching(rawText);
  const opts = getOptionTexts(q);
  const optsText = opts.join(' ');
  const t = `${normalizedRaw}`.toLowerCase();
  const sectionPrior = normalizeSectionPrior(q?.sectionName, q);

  // Honor explicit Admin manual override if saved on the record
  if (q?.manualClassificationOverride === true && q?.subjectId && q?.topicId) {
    const provenance = q.provenance || extractProvenance(q);
    const validOverrideTopic = (SUBJECT_TOPIC_TREE[q.subjectId] || []).find((top) => top.id === q.topicId);
    const resolvedOverrideTopicId = validOverrideTopic
      ? validOverrideTopic.id
      : SUBJECT_TOPIC_TREE[q.subjectId]?.[0]?.id || 'static-gk';
    const base = {
      subjectId: SUBJECT_TOPIC_TREE[q.subjectId] ? q.subjectId : 'general-knowledge',
      subjectName: SUBJECT_NAME_BY_ID[q.subjectId] || q.subject || 'General Knowledge',
      categoryId: LEGACY_CATEGORY_BY_SUBJECT_ID[q.subjectId] || 'gk',
      topicId: resolvedOverrideTopicId,
      topicName: TOPIC_NAME_BY_ID[resolvedOverrideTopicId] || q.topic || 'Static GK & Culture',
      subtopic: q.subtopic || TOPIC_NAME_BY_ID[resolvedOverrideTopicId] || 'Static GK & Culture',
      secondaryTags: Array.isArray(q.secondaryTags) ? q.secondaryTags : [],
      confidence: 100,
      confidenceTier: 'HIGH',
      classificationStatus: 'MANUAL_APPROVED',
      reasoning: 'Admin manual classification lock'
    };
    base.eligibleExams = Array.isArray(q.eligibleExams) && q.eligibleExams.length > 0
      ? q.eligibleExams
      : computeEligibleExams(q, base, provenance);
    base.qualityFlags = validateQuestionQuality(q, base);
    return base;
  }

  let subjectId = 'general-knowledge';
  let detail = { topicId: 'static-gk', subtopic: 'Static GK & Culture', confidence: 75 };
  let reasoning = '';
  const secondaryTags = [];

  // Guard 1: Empty, placeholder, question-number-only, or truncated formula stubs
  const validOpts = opts.filter((o) => o.length > 0);
  const stubCheck = isStubOrPlaceholderQuestion(q);
  if (stubCheck.isStub) {
    const numericCount = validOpts.filter((o) => /^[-+]?[\d.,/%₹\s]+$/.test(o)).length;
    if (sectionPrior?.subjectId) {
      subjectId = sectionPrior.subjectId;
      detail = {
        topicId:
          sectionPrior.topicId ||
          SUBJECT_TOPIC_TREE[subjectId]?.[0]?.id ||
          'static-gk',
        subtopic: 'Needs Extraction Review',
        confidence: 48
      };
    } else if (numericCount >= 2) {
      subjectId = 'quantitative-aptitude';
      detail = { topicId: 'number-system', subtopic: 'Incomplete Math Extraction', confidence: 45 };
    } else {
      subjectId = 'general-knowledge';
      detail = { topicId: 'static-gk', subtopic: 'Incomplete Question Extraction', confidence: 35 };
    }
    reasoning =
      stubCheck.reason === 'EMPTY_QUESTION_TEXT'
        ? 'Empty question text (possible diagram/fraction PDF extraction loss)'
        : 'Placeholder/truncated question stem (excluded from live mock tests until repaired)';
  }
  // Guard 1b: Authoritative Monthly Current Affairs Compendium stays strictly inside Current Affairs
  else if (String(q?._sourceOrigin || '') === 'current-affairs') {
    subjectId = 'current-affairs';
    detail = classifyCurrentAffairsDetail(t);
    detail.confidence = Math.max(detail.confidence, 95);
    reasoning = 'Monthly Current Affairs compendium record';
  }
  // Guard 2: Strict authoritative section priors (e.g., SSC Quant, SSC English, SSC Reasoning, APPSC History/Constitution/Economy, Group D Science/Maths/Reasoning)
  else if (sectionPrior?.strict) {
    subjectId = sectionPrior.subjectId;
    if (subjectId === 'english-language') {
      detail = classifyEnglishDetail(t);
      reasoning = 'Authoritative English section + conceptual stem match';
    } else if (subjectId === 'quantitative-aptitude') {
      detail = classifyQuantDetail(t, optsText);
      reasoning = 'Authoritative Quant/Math section + topic formula match';
    } else if (subjectId === 'reasoning') {
      detail = classifyReasoningDetail(t, normalizedRaw);
      reasoning = 'Authoritative Reasoning section + logical template match';
    } else if (subjectId === 'general-science') {
      detail = classifyScienceDetail(t);
      reasoning = 'Authoritative General Science section + discipline match';
    } else {
      detail = classifyGkDetail(t, sectionPrior.topicId);
      reasoning = `Authoritative GK section (${q.sectionName})`;
    }
    detail.confidence = Math.max(detail.confidence, 95);
  }
  // Guard 3: Explicit Reasoning templates FIRST (defeats "circular table" -> DBMS and "statements/conclusions" -> OS/Digital Logic)
  else if (isStrongReasoningQuestion(t, normalizedRaw)) {
    subjectId = 'reasoning';
    detail = classifyReasoningDetail(t, normalizedRaw);
    reasoning = 'Matched structural reasoning template';
  }
  // Guard 4: Explicit English Comprehension templates
  else if (isStrongEnglishQuestion(t)) {
    subjectId = 'english-language';
    detail = classifyEnglishDetail(t);
    reasoning = 'Matched English grammar/vocabulary template';
  }
  // Guard 5: Explicit Quantitative Aptitude expressions/problems (even if sectionPrior was APPSC Mental Ability or NONE)
  else if (isStrongMathQuestion(t, validOpts)) {
    subjectId = 'quantitative-aptitude';
    detail = classifyQuantDetail(t, optsText);
    reasoning = 'Matched quantitative problem/mathematical expression';
  }
  // Guard 6: Strict Computer Science (requires genuine IT/CS concepts, blocks seating/syllogism/economy false positives)
  else if (isStrongComputerQuestion(t, normalizedRaw)) {
    subjectId = 'computer-science';
    detail = classifyComputerDetail(t);
    reasoning = 'Matched verified Computer Science / IT concept';
  }
  // Guard 7: Explicit Current Affairs date+event without overriding pure Science/Constitution/History
  else if (isCurrentAffairsQuestion(t, q)) {
    subjectId = 'current-affairs';
    detail = classifyCurrentAffairsDetail(t);
    reasoning = 'Matched dated current affairs / recent policy event';
  }
  // Guard 8: General Science (Physics, Chemistry, Biology) — keep non-strict APPSC Env/Policy questions in GK Environment instead of Physics
  else if (
    isStrongScienceQuestion(t) ||
    (sectionPrior?.subjectId === 'general-science' &&
      !/\b(black carbon|global warming|greenhouse|cites\b|kyoto|montreal|paris agreement|ramsar|wetland|emissions?|pollution|waste management|e-?waste|digital arrest)\b/i.test(t))
  ) {
    subjectId = 'general-science';
    detail = classifyScienceDetail(t);
    reasoning = 'Matched Physics/Chemistry/Biology concept';
  }
  // Guard 9: General Knowledge sub-disciplines (Polity, History, Geography, Economy, Environment, Schemes, Static GK)
  else {
    subjectId = 'general-knowledge';
    detail = classifyGkDetail(t);
    if (detail.topicId !== 'static-gk') {
      reasoning = `Matched General Knowledge (${detail.topicId}) concept`;
    } else if (sectionPrior?.allowQuantOverride) {
      // APPSC Mental Ability fallback when no explicit math/reasoning cue matched
      subjectId = 'reasoning';
      detail = { topicId: 'series-coding-decoding', subtopic: 'Mental Ability & Logic', confidence: 76 };
      reasoning = 'APPSC Mental Ability section fallback (ambiguous stem)';
    } else if (sectionPrior?.isMixedGA) {
      detail = { topicId: 'static-gk', subtopic: 'Static GK & Awareness', confidence: 84 };
      reasoning = 'Mixed General Awareness section static GK';
    } else {
      // Fallback: if question lacks sectionName & didn't hit strong GK sub-discipline, mark REVIEW/MANUAL depending on text clarity
      detail = {
        topicId: 'static-gk',
        subtopic: 'Static GK & Culture',
        confidence: rawText.length >= 25 ? 82 : 70
      };
      reasoning = 'General awareness concept without explicit sub-discipline cue';
    }
  }

  // Track helpful secondary cross-tags
  if (subjectId === 'general-science' && /\b(202[3-7]|launched|isro|mission)\b/i.test(t)) {
    secondaryTags.push('current-affairs');
  }
  if (subjectId === 'current-affairs' && /\b(budget|rbi|gdp|economy|bank)\b/i.test(t)) {
    secondaryTags.push('indian-economy');
  }

  // Cap confidence below 80% when options are missing/corrupted so it enters Manual Review Queue
  if (validOpts.length < 4 && detail.confidence >= 80) {
    detail.confidence = validOpts.length < 2 ? 72 : 78;
    reasoning = `${reasoning} (missing options flagged for manual review)`;
  }

  const confidence = Math.max(0, Math.min(100, Math.round(detail.confidence)));
  const confidenceTier = confidence >= 95 ? 'HIGH' : confidence >= 80 ? 'REVIEW' : 'MANUAL_REVIEW';
  const classificationStatus =
    confidenceTier === 'HIGH'
      ? 'AUTO_VERIFIED'
      : confidenceTier === 'REVIEW'
      ? 'SUGGESTED_REVIEW'
      : 'MANUAL_REVIEW';

  const provenance = q?.provenance || extractProvenance(q);
  const result = {
    subjectId,
    subjectName: SUBJECT_NAME_BY_ID[subjectId] || 'General Knowledge',
    categoryId: LEGACY_CATEGORY_BY_SUBJECT_ID[subjectId] || 'gk',
    topicId: detail.topicId,
    topicName: TOPIC_NAME_BY_ID[detail.topicId] || detail.subtopic || 'Static GK & Culture',
    subtopic: detail.subtopic || TOPIC_NAME_BY_ID[detail.topicId] || 'Static GK & Culture',
    secondaryTags,
    confidence,
    confidenceTier,
    classificationStatus,
    reasoning
  };

  result.eligibleExams = computeEligibleExams(q, result, provenance);
  result.qualityFlags = validateQuestionQuality(q, result);
  return result;
}
