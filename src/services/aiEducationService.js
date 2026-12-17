/**
 * Client-side service communicating exclusively with server-side AI router endpoints (/api/ai/*).
 * Never imports @google/genai or handles API keys in browser bundles.
 */

const PREFERRED_MODEL_STORAGE_KEY = 'eqh_preferred_ai_model';

export const DEFAULT_AI_MODELS = [
  {
    id: 'auto',
    label: 'Auto (Smart Exam Router)',
    shortLabel: 'Auto Router',
    provider: 'auto',
    providerLabel: 'Multi-Model Router',
    tier: 'free',
    speedBadge: 'Adaptive',
    specialty: 'Picks the best free model per task (Flash Lite for drills, Hydrogen Deep Think for maths/logic)',
    available: true,
    requiredSecret: 'GEMINI_API_KEY',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Balanced Tutor)',
    shortLabel: 'Hydrogen Balanced',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    tier: 'free',
    speedBadge: 'Fast',
    specialty: 'All-round bilingual English & Telugu teaching, Current Affairs, GK & PYQ coaching',
    available: true,
    requiredSecret: 'GEMINI_API_KEY',
  },
  {
    id: 'gemini-4-hydrogen-deep',
    label: 'Gemini 4 Hydrogen (Deep Think)',
    shortLabel: 'Hydrogen Deep Think',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    tier: 'free',
    speedBadge: 'Deep Reasoning',
    specialty: 'Multi-step Maths derivations, Data Interpretation, Syllogisms & tricky Mains doubts',
    available: true,
    requiredSecret: 'GEMINI_API_KEY',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Instant)',
    shortLabel: 'Flash Lite',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    tier: 'free',
    speedBadge: 'Instant',
    specialty: 'Ultra-fast flashcards, quick 3-MCQ topic drills, mnemonics & instant revision',
    available: true,
    requiredSecret: 'GEMINI_API_KEY',
  },
];

export function getSavedPreferredModel() {
  if (typeof window === 'undefined') return 'auto';
  try {
    return localStorage.getItem(PREFERRED_MODEL_STORAGE_KEY) || 'auto';
  } catch {
    return 'auto';
  }
}

export function savePreferredModel(modelId) {
  if (typeof window === 'undefined' || !modelId) return;
  try {
    localStorage.setItem(PREFERRED_MODEL_STORAGE_KEY, modelId);
  } catch {
    // ignore storage quota errors
  }
}

async function postJson(url, payload, signal) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = data?.error || `Request failed with status ${response.status}. Please try again.`;
    throw new Error(message);
  }

  return data;
}

export async function fetchAvailableAIModels(signal) {
  try {
    const response = await fetch('/api/ai/models', { signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (Array.isArray(data?.models) && data.models.length > 0) {
      return data;
    }
  } catch {
    // fall back to built-in free Gemini definitions if endpoint hasn't warmed up
  }
  return {
    models: DEFAULT_AI_MODELS,
    activeCount: 3,
    ttsAvailable: true,
    ttsModel: 'gemini-3.8-flash-lite-tts',
  };
}

async function consumeSseStream(url, payload, { signal, onMeta, onReset, onDelta, onDone } = {}) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok || !response.body) {
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    throw new Error(data?.error || `Request failed with status ${response.status}.`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let finalMeta = {};

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIdx;
    while ((sepIdx = buffer.indexOf('\n\n')) !== -1) {
      const rawEvent = buffer.slice(0, sepIdx);
      buffer = buffer.slice(sepIdx + 2);

      for (const line of rawEvent.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;

        let evt;
        try {
          evt = JSON.parse(jsonStr);
        } catch {
          continue;
        }

        if (evt.type === 'meta') {
          finalMeta = { ...finalMeta, ...evt };
          onMeta?.(evt);
        } else if (evt.type === 'reset') {
          fullText = '';
          onReset?.();
        } else if (evt.type === 'delta' && typeof evt.text === 'string') {
          fullText += evt.text;
          onDelta?.(evt.text, fullText);
        } else if (evt.type === 'done') {
          finalMeta = { ...finalMeta, ...evt };
          onDone?.(evt, fullText);
        } else if (evt.type === 'error') {
          throw new Error(evt.error || 'AI streaming interrupted. Please try again.');
        }
      }
    }
  }

  return { text: fullText, ...finalMeta };
}

export async function requestQuestionExplanation({
  questionText,
  options,
  correctAnswer,
  userAnswer,
  subject,
  topic,
  examName,
  existingExplanation,
  language = 'en',
  followUpPrompt = '',
  model = getSavedPreferredModel(),
  signal,
}) {
  return postJson(
    '/api/ai/explain-question',
    {
      questionText,
      options,
      correctAnswer,
      userAnswer,
      subject,
      topic,
      examName,
      existingExplanation,
      language,
      followUpPrompt,
      model,
    },
    signal
  );
}

export async function streamQuestionExplanation({
  questionText,
  options,
  correctAnswer,
  userAnswer,
  subject,
  topic,
  examName,
  existingExplanation,
  language = 'en',
  followUpPrompt = '',
  model = getSavedPreferredModel(),
  signal,
  onMeta,
  onReset,
  onDelta,
  onDone,
}) {
  return consumeSseStream(
    '/api/ai/explain-question-stream',
    {
      questionText,
      options,
      correctAnswer,
      userAnswer,
      subject,
      topic,
      examName,
      existingExplanation,
      language,
      followUpPrompt,
      model,
    },
    { signal, onMeta, onReset, onDelta, onDone }
  );
}

export async function sendStudyTutorChat({
  messages,
  prompt,
  examGoal = 'SSC, RRB & APPSC Competitive Exams',
  language = 'en',
  model = getSavedPreferredModel(),
  signal,
}) {
  return postJson(
    '/api/ai/study-coach',
    {
      mode: 'chat',
      messages,
      prompt,
      examGoal,
      language,
      model,
    },
    signal
  );
}

export async function streamStudyTutorChat({
  messages,
  prompt,
  examGoal = 'SSC, RRB & APPSC Competitive Exams',
  language = 'en',
  model = getSavedPreferredModel(),
  signal,
  onMeta,
  onReset,
  onDelta,
  onDone,
}) {
  return consumeSseStream(
    '/api/ai/study-coach-stream',
    {
      messages,
      prompt,
      examGoal,
      language,
      model,
    },
    { signal, onMeta, onReset, onDelta, onDone }
  );
}

export async function requestMockPerformanceAnalysis({
  testTitle,
  stats,
  subjects,
  topics,
  language = 'en',
  model = getSavedPreferredModel(),
  signal,
}) {
  return postJson(
    '/api/ai/study-coach',
    {
      mode: 'analyze-mock',
      testTitle,
      stats,
      subjects,
      topics,
      language,
      model,
    },
    signal
  );
}

export async function requestCurrentAffairsBrief({
  headline,
  content,
  topic,
  language = 'en',
  model = getSavedPreferredModel(),
  signal,
}) {
  return postJson(
    '/api/ai/study-coach',
    {
      mode: 'current-affairs-brief',
      headline,
      content,
      topic,
      language,
      model,
    },
    signal
  );
}

export async function requestTopicMicroQuiz({
  topic,
  examGoal = 'SSC, RRB & APPSC Competitive Exams',
  language = 'en',
  model = getSavedPreferredModel(),
  signal,
}) {
  return postJson(
    '/api/ai/study-coach',
    {
      mode: 'topic-quiz',
      topic,
      examGoal,
      language,
      model,
    },
    signal
  );
}

export async function requestFlashcardDeck({
  topic,
  examGoal = 'SSC, RRB & APPSC Competitive Exams',
  language = 'en',
  model = getSavedPreferredModel(),
  signal,
}) {
  return postJson(
    '/api/ai/study-coach',
    {
      mode: 'flashcards',
      topic,
      examGoal,
      language,
      model,
    },
    signal
  );
}

export async function requestSmartStudyPlan({
  examGoal = 'SSC, RRB & APPSC Competitive Exams',
  days = 7,
  hoursPerDay = 3,
  weakAreas = '',
  language = 'en',
  model = getSavedPreferredModel(),
  signal,
}) {
  return postJson(
    '/api/ai/study-coach',
    {
      mode: 'study-plan',
      examGoal,
      days,
      hoursPerDay,
      weakAreas,
      language,
      model,
    },
    signal
  );
}

export async function compareModelsOnPrompt({
  prompt,
  modelA = 'gemini-4-hydrogen-deep',
  modelB = 'gemini-3.5-flash-lite',
  examGoal = 'SSC, RRB & APPSC Competitive Exams',
  language = 'en',
  signal,
}) {
  return postJson(
    '/api/ai/compare-models',
    {
      prompt,
      modelA,
      modelB,
      examGoal,
      language,
    },
    signal
  );
}

export async function requestAudioExplanation({
  text,
  language = 'en',
  signal,
}) {
  return postJson(
    '/api/ai/speak',
    {
      text,
      language,
    },
    signal
  );
}

export async function parseAIMockRequest({
  prompt,
  examGoal = '',
  preferredLanguage,
  customHierarchy = [],
  weakTopics = [],
  signal,
}) {
  return postJson(
    '/api/ai/mock-test/parse',
    {
      prompt,
      examGoal,
      preferredLanguage,
      customHierarchy,
      weakTopics,
    },
    signal
  );
}

/**
 * Consume the multi-stage SSE AI mock test generation stream with cancel support.
 */
export async function streamGenerateAIMockTest({
  prompt,
  blueprint,
  examGoal = '',
  language,
  customHierarchy = [],
  weakTopics = [],
  model = getSavedPreferredModel(),
  signal,
  onProgress,
  onDone,
}) {
  const response = await fetch('/api/ai/mock-test/generate-stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt,
      blueprint,
      examGoal,
      language,
      customHierarchy,
      weakTopics,
      model,
    }),
    signal,
  });

  if (!response.ok || !response.body) {
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    throw new Error(data?.error || `Mock test generation failed with status ${response.status}.`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let generatedMockTest = null;

  const processRawEvent = (rawEvent) => {
    for (const line of rawEvent.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;

      let evt;
      try {
        evt = JSON.parse(jsonStr);
      } catch {
        continue;
      }

      if (evt.type === 'progress') {
        onProgress?.(evt);
      } else if (evt.type === 'done') {
        generatedMockTest = evt.mockTest;
        onDone?.(evt.mockTest, evt);
      } else if (evt.type === 'error') {
        throw new Error(evt.error || 'Mock test generation interrupted. Please try again.');
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      break;
    }
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

    let sepIdx;
    while ((sepIdx = buffer.indexOf('\n\n')) !== -1) {
      const rawEvent = buffer.slice(0, sepIdx);
      buffer = buffer.slice(sepIdx + 2);
      if (rawEvent.trim()) {
        processRawEvent(rawEvent);
      }
    }
  }

  if (buffer.trim()) {
    processRawEvent(buffer);
  }

  if (!generatedMockTest) {
    throw new Error('Mock test generation completed without returning a test package. Please retry.');
  }

  return generatedMockTest;
}

export async function fetchPyqWeightageReport(examId = '', signal) {
  const qs = examId ? `?examId=${encodeURIComponent(examId)}` : '';
  const response = await fetch(`/api/ai/mock-test/weightage${qs}`, { signal });
  if (!response.ok) {
    throw new Error(`Failed to load PYQ weightage analytics (${response.status}).`);
  }
  return response.json();
}

export async function fetchAIMockAdminMetrics(signal) {
  const response = await fetch('/api/ai/admin/metrics', { signal });
  if (!response.ok) {
    throw new Error(`Failed to load AI mock engine metrics (${response.status}).`);
  }
  return response.json();
}

export async function updateAIMockAdminSettings(settingsPatch, signal) {
  return postJson('/api/ai/admin/settings', settingsPatch, signal);
}

