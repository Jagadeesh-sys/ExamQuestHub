import { GoogleGenAI } from '@google/genai';

export type ModelProvider = 'auto' | 'gemini' | 'groq' | 'openrouter' | 'huggingface';

export type EducationalTaskType =
  | 'explain'
  | 'chat'
  | 'analyze-mock'
  | 'ca-brief'
  | 'topic-quiz'
  | 'flashcards'
  | 'study-plan'
  | 'compare';

export interface AIModelDefinition {
  id: string;
  label: string;
  shortLabel: string;
  provider: ModelProvider;
  providerLabel: string;
  apiModel: string;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  tier: 'free' | 'open-free';
  speedBadge: string;
  specialty: string;
  envVar: string | null;
  supportsJsonSchema: boolean;
}

export const AI_MODEL_CATALOG: AIModelDefinition[] = [
  {
    id: 'auto',
    label: 'Auto (Smart Exam Router)',
    shortLabel: 'Auto Router',
    provider: 'auto',
    providerLabel: 'Multi-Model Router',
    apiModel: 'auto',
    tier: 'free',
    speedBadge: 'Adaptive',
    specialty: 'Picks the best free model per task (Flash Lite for drills, Hydrogen Deep Think for maths/logic)',
    envVar: 'GEMINI_API_KEY',
    supportsJsonSchema: true,
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Balanced Tutor)',
    shortLabel: 'Hydrogen Balanced',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    apiModel: 'gemini-4-hydrogen',
    thinkingLevel: 'medium',
    tier: 'free',
    speedBadge: 'Fast',
    specialty: 'All-round bilingual English & Telugu teaching, Current Affairs, GK & PYQ coaching',
    envVar: 'GEMINI_API_KEY',
    supportsJsonSchema: true,
  },
  {
    id: 'gemini-4-hydrogen-deep',
    label: 'Gemini 4 Hydrogen (Deep Think)',
    shortLabel: 'Hydrogen Deep Think',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    apiModel: 'gemini-4-hydrogen',
    thinkingLevel: 'high',
    tier: 'free',
    speedBadge: 'Deep Reasoning',
    specialty: 'Multi-step Maths derivations, Data Interpretation, Syllogisms & tricky Mains doubts',
    envVar: 'GEMINI_API_KEY',
    supportsJsonSchema: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Fast & Detailed)',
    shortLabel: 'Flash Lite',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    apiModel: 'gemini-3.5-flash-lite',
    thinkingLevel: 'low',
    tier: 'free',
    speedBadge: 'Fast',
    specialty: 'Fast, detailed step-by-step teaching, tables, examples, flashcards & 3-MCQ drills',
    envVar: 'GEMINI_API_KEY',
    supportsJsonSchema: true,
  },
  {
    id: 'groq-llama-3.3-70b',
    label: 'Llama 3.3 70B Versatile (Groq)',
    shortLabel: 'Llama 3.3 70B',
    provider: 'groq',
    providerLabel: 'Groq Free Cloud',
    apiModel: 'llama-3.3-70b-versatile',
    tier: 'open-free',
    speedBadge: 'Ultra Fast',
    specialty: 'Open-weight 70B model great for rapid explanations & cross-verifying reasoning',
    envVar: 'GROQ_API_KEY',
    supportsJsonSchema: false,
  },
  {
    id: 'openrouter-deepseek-r1',
    label: 'DeepSeek R1 Free (OpenRouter)',
    shortLabel: 'DeepSeek R1 Free',
    provider: 'openrouter',
    providerLabel: 'OpenRouter Free',
    apiModel: 'deepseek/deepseek-r1:free',
    tier: 'open-free',
    speedBadge: 'Deep Open',
    specialty: 'Open reasoning model suited for quantitative proofs and structured breakdowns',
    envVar: 'OPENROUTER_API_KEY',
    supportsJsonSchema: false,
  },
  {
    id: 'openrouter-qwen-free',
    label: 'Qwen 3 32B Free (OpenRouter)',
    shortLabel: 'Qwen 3 32B Free',
    provider: 'openrouter',
    providerLabel: 'OpenRouter Free',
    apiModel: 'qwen/qwen3-32b:free',
    tier: 'open-free',
    speedBadge: 'Balanced Open',
    specialty: 'Crisp multi-topic academic explanations, study plans & comparative summaries',
    envVar: 'OPENROUTER_API_KEY',
    supportsJsonSchema: false,
  },
  {
    id: 'hf-qwen-72b',
    label: 'Qwen 2.5 72B Instruct (Hugging Face)',
    shortLabel: 'Qwen 2.5 72B',
    provider: 'huggingface',
    providerLabel: 'Hugging Face',
    apiModel: 'Qwen/Qwen2.5-72B-Instruct',
    tier: 'open-free',
    speedBadge: 'Open Weight',
    specialty: 'Large open-weight academic instruction model for detailed study notes',
    envVar: 'HF_API_KEY',
    supportsJsonSchema: false,
  },
];

const EXTERNAL_ENDPOINTS: Record<'groq' | 'openrouter' | 'huggingface', string> = {
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  huggingface: 'https://router.huggingface.co/v1/chat/completions',
};

let sharedGeminiClient: GoogleGenAI | null = null;
let sharedGeminiKey = '';
let sharedAudioClient: GoogleGenAI | null = null;
let sharedAudioKey = '';

function hasEnvSecret(envVar: string | null): boolean {
  if (!envVar) return true;
  const val = process.env[envVar];
  return Boolean(val && val.trim().length > 0);
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    const err = new Error('Gemini API key is not configured. Check Settings > Secrets.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  if (!sharedGeminiClient || sharedGeminiKey !== apiKey) {
    sharedGeminiKey = apiKey;
    sharedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 18000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return sharedGeminiClient;
}

function getAudioGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    const err = new Error('Gemini API key is not configured. Check Settings > Secrets.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  if (!sharedAudioClient || sharedAudioKey !== apiKey) {
    sharedAudioKey = apiKey;
    sharedAudioClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return sharedAudioClient;
}

export function getModelCatalogStatus() {
  const models = AI_MODEL_CATALOG.map((m) => ({
    id: m.id,
    label: m.label,
    shortLabel: m.shortLabel,
    provider: m.provider,
    providerLabel: m.providerLabel,
    tier: m.tier,
    speedBadge: m.speedBadge,
    specialty: m.specialty,
    available: hasEnvSecret(m.envVar),
    requiredSecret: m.envVar,
  }));

  return {
    models,
    activeCount: models.filter((m) => m.available && m.id !== 'auto').length,
    ttsAvailable: hasEnvSecret('GEMINI_API_KEY'),
    ttsModel: 'gemini-3.8-flash-lite-tts',
  };
}

export function resolveModelForTask(
  requestedModelId: unknown,
  task: EducationalTaskType,
  _contextHint = ''
): AIModelDefinition {
  const rawId = String(requestedModelId || 'auto').trim();
  const explicit = AI_MODEL_CATALOG.find((m) => m.id === rawId);

  if (explicit && explicit.id !== 'auto') {
    if (!hasEnvSecret(explicit.envVar)) {
      const err = new Error(
        `${explicit.label} requires ${explicit.envVar} to be configured in Settings > Secrets. Please select an active free model or add the secret.`
      );
      (err as Error & { statusCode?: number }).statusCode = 503;
      throw err;
    }
    return explicit;
  }

  // Smart Auto Router prioritizes fast, high-quota free models first so search results appear rapidly
  if (hasEnvSecret('GROQ_API_KEY') && (task === 'chat' || task === 'explain' || task === 'compare')) {
    return AI_MODEL_CATALOG.find((m) => m.id === 'groq-llama-3.3-70b')!;
  }
  if (hasEnvSecret('GEMINI_API_KEY')) {
    return AI_MODEL_CATALOG.find((m) => m.id === 'gemini-3.5-flash-lite')!;
  }

  const fallbackAvailable = AI_MODEL_CATALOG.find(
    (m) => m.id !== 'auto' && hasEnvSecret(m.envVar)
  );
  if (fallbackAvailable) {
    return fallbackAvailable;
  }

  const err = new Error(
    'No AI provider key is currently configured. Add GEMINI_API_KEY in Settings > Secrets to enable the Free AI Tutor.'
  );
  (err as Error & { statusCode?: number }).statusCode = 503;
  throw err;
}

export function extractErrorDetails(error: unknown): { status: number; message: string } {
  const errObj = error as { status?: number; statusCode?: number; message?: string } | undefined;
  const rawMessage = String(errObj?.message || 'Unable to reach AI service.');
  const statusCandidate = Number(errObj?.status || errObj?.statusCode || 0);

  if (statusCandidate === 400 || /API_KEY_INVALID|INVALID_ARGUMENT/i.test(rawMessage)) {
    return {
      status: 400,
      message: 'AI request failed or API key is invalid. Please check your key in Settings > Secrets.',
    };
  }
  if (statusCandidate === 401 || statusCandidate === 403 || /PERMISSION_DENIED|Unauthorized/i.test(rawMessage)) {
    return {
      status: 403,
      message: 'API key permission denied. Please verify your secret in Settings > Secrets.',
    };
  }
  if (statusCandidate === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return {
      status: 404,
      message: 'Requested AI model could not be found.',
    };
  }
  if (statusCandidate === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage)) {
    return {
      status: 429,
      message: 'Free AI rate limit reached. Please wait a few seconds or switch to another active model.',
    };
  }
  if (statusCandidate === 503) {
    return { status: 503, message: rawMessage };
  }
  return {
    status: statusCandidate >= 400 && statusCandidate < 600 ? statusCandidate : 500,
    message: rawMessage,
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry<T>(operation: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const errMsg = String((error as { message?: string })?.message || '');
      const { status } = extractErrorDetails(error);
      const isDailyQuota = /requests per day|daily limit/i.test(errMsg);
      const isTimeoutErr = /timeout|timed out|aborted|ETIMEDOUT/i.test(errMsg);
      const retryable = !isDailyQuota && !isTimeoutErr && (status === 429 || status === 500 || status === 502 || status === 503 || status === 504);
      if (!retryable || attempt === maxAttempts) {
        throw error;
      }
      await sleep(350 * Math.pow(2, attempt - 1));
    }
  }
  throw lastError;
}

function extractInteractionText(interaction: {
  output_text?: string;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  if (typeof interaction?.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction?.steps)) {
    let combined = '';
    for (const step of interaction.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === 'text' && typeof block.text === 'string') {
            combined += block.text;
          }
        }
      }
    }
    if (combined.trim()) return combined.trim();
  }
  return '';
}

function stripDeepSeekThoughtTags(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function extractJsonSafely(raw: string): Record<string, unknown> {
  const cleaned = stripDeepSeekThoughtTags(raw);
  const fenced = cleaned.match(/```json\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : (cleaned.match(/(\{[\s\S]*\})/)?.[1] || cleaned);
  try {
    return JSON.parse(candidate.trim());
  } catch {
    const err = new Error('AI returned malformed structured output. Please try again.');
    (err as Error & { statusCode?: number }).statusCode = 502;
    throw err;
  }
}

async function callOpenAICompatibleProvider(
  modelDef: AIModelDefinition,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  expectJson = false
): Promise<string> {
  if (
    modelDef.provider !== 'groq' &&
    modelDef.provider !== 'openrouter' &&
    modelDef.provider !== 'huggingface'
  ) {
    throw new Error(`Unsupported external provider: ${modelDef.provider}`);
  }

  const endpoint = EXTERNAL_ENDPOINTS[modelDef.provider];
  const apiKey = (modelDef.envVar ? process.env[modelDef.envVar] : '')?.trim();
  if (!apiKey) {
    const err = new Error(`${modelDef.label} requires ${modelDef.envVar} in Settings > Secrets.`);
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (modelDef.provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.SITE_URL || 'https://examquesthub.vercel.app';
    headers['X-Title'] = 'ExamQuestHub AI Tutor';
  }

  const payload: Record<string, unknown> = {
    model: modelDef.apiModel,
    messages,
    max_tokens: 3500,
    temperature: 0.35,
  };
  if (expectJson && modelDef.provider === 'groq') {
    payload.response_format = { type: 'json_object' };
  }

  const response = await withRetry(async () => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(28000),
    });
    if (!res.ok) {
      let detail = `Provider returned HTTP ${res.status}`;
      try {
        const errJson = (await res.json()) as { error?: { message?: string }; message?: string };
        detail = errJson?.error?.message || errJson?.message || detail;
      } catch {
        // ignore JSON parse failure
      }
      const err = new Error(`${modelDef.shortLabel}: ${detail}`);
      (err as Error & { statusCode?: number }).statusCode = res.status;
      throw err;
    }
    return res.json() as Promise<{
      choices?: Array<{ message?: { content?: string } }>;
    }>;
  });

  const text = stripDeepSeekThoughtTags(response?.choices?.[0]?.message?.content || '');
  if (!text) {
    throw new Error(`${modelDef.shortLabel} returned an empty response. Please try again.`);
  }
  return text;
}

function getAutoFallbackCandidates(primaryId: string): AIModelDefinition[] {
  const priorityOrder = [
    'gemini-3.5-flash-lite',
    'gemini-4-hydrogen',
    'groq-llama-3.3-70b',
    'openrouter-qwen-free',
    'openrouter-deepseek-r1',
    'hf-qwen-72b',
  ];
  return priorityOrder
    .filter((id) => id !== primaryId)
    .map((id) => AI_MODEL_CATALOG.find((m) => m.id === id))
    .filter((m): m is AIModelDefinition => Boolean(m && hasEnvSecret(m.envVar)));
}

function isTransientLoadError(error: unknown): boolean {
  const { status, message } = extractErrorDetails(error);
  return (
    status === 429 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /timeout|timed out|aborted|ECONNRESET|ETIMEDOUT/i.test(message)
  );
}

export async function generateTextWithModel(params: {
  modelDef: AIModelDefinition;
  prompt: string;
  systemInstruction: string;
  allowAutoFallback?: boolean;
}): Promise<{ text: string; modelId: string; modelLabel: string; providerLabel: string; latencyMs: number }> {
  const { modelDef, prompt, systemInstruction, allowAutoFallback = false } = params;
  const start = Date.now();

  const runSingle = async (target: AIModelDefinition, retries: number) => {
    if (target.provider === 'gemini') {
      const ai = getGeminiClient();
      const interaction = await withRetry(
        () =>
          ai.interactions.create({
            model: target.apiModel,
            input: prompt,
            system_instruction: systemInstruction,
            ...(target.thinkingLevel
              ? { generation_config: { thinking_level: target.thinkingLevel } }
              : {}),
            store: false,
          }),
        retries
      );
      const text = extractInteractionText(interaction as never);
      if (!text) {
        const err = new Error('The AI tutor returned an empty response. Please try again.');
        (err as Error & { statusCode?: number }).statusCode = 502;
        throw err;
      }
      return {
        text,
        modelId: target.id,
        modelLabel: target.label,
        providerLabel: target.providerLabel,
        latencyMs: Date.now() - start,
      };
    }

    const text = await callOpenAICompatibleProvider(target, [
      { role: 'system', content: systemInstruction },
      { role: 'user', content: prompt },
    ]);
    return {
      text,
      modelId: target.id,
      modelLabel: target.label,
      providerLabel: target.providerLabel,
      latencyMs: Date.now() - start,
    };
  };

  try {
    return await runSingle(modelDef, allowAutoFallback ? 2 : 3);
  } catch (primaryErr) {
    if (allowAutoFallback && isTransientLoadError(primaryErr)) {
      for (const fallback of getAutoFallbackCandidates(modelDef.id)) {
        try {
          return await runSingle(fallback, 2);
        } catch {
          // continue to next active model
        }
      }
    }
    throw primaryErr;
  }
}

function resolveEffectiveThinkingLevel(
  apiModel: string,
  level?: 'minimal' | 'low' | 'medium' | 'high'
): 'minimal' | 'low' | 'medium' | 'high' | undefined {
  if (!level) return undefined;
  if (apiModel === 'gemini-4-hydrogen' && level === 'minimal') {
    return 'low';
  }
  return level;
}

export async function generateJsonWithModel<T = Record<string, unknown>>(params: {
  modelDef: AIModelDefinition;
  prompt: string;
  systemInstruction: string;
  schema: Record<string, unknown>;
  allowAutoFallback?: boolean;
  thinkingLevelOverride?: 'minimal' | 'low' | 'medium' | 'high';
  maxRetries?: number;
  skipFallbackIds?: string[];
}): Promise<{ data: T; modelId: string; modelLabel: string; providerLabel: string; latencyMs: number }> {
  const {
    modelDef,
    prompt,
    systemInstruction,
    schema,
    allowAutoFallback = false,
    thinkingLevelOverride,
    maxRetries,
    skipFallbackIds = [],
  } = params;
  const start = Date.now();

  const runSingle = async (target: AIModelDefinition, retries: number) => {
    if (target.provider === 'gemini') {
      const ai = getGeminiClient();
      const effectiveLevel = resolveEffectiveThinkingLevel(
        target.apiModel,
        thinkingLevelOverride ?? target.thinkingLevel
      );
      const interaction = await withRetry(
        () =>
          ai.interactions.create({
            model: target.apiModel,
            input: prompt,
            system_instruction: systemInstruction,
            ...(effectiveLevel
              ? { generation_config: { thinking_level: effectiveLevel } }
              : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema,
            },
            store: false,
          }),
        retries
      );
      const rawText = extractInteractionText(interaction as never);
      const data = extractJsonSafely(rawText) as T;
      return {
        data,
        modelId: target.id,
        modelLabel: target.label,
        providerLabel: target.providerLabel,
        latencyMs: Date.now() - start,
      };
    }

    const jsonContractInstruction =
      `${systemInstruction}\n\nRespond ONLY with valid JSON matching this JSON Schema (no markdown prose outside JSON):\n${JSON.stringify(schema)}`;
    const rawText = await callOpenAICompatibleProvider(
      target,
      [
        { role: 'system', content: jsonContractInstruction },
        { role: 'user', content: prompt },
      ],
      true
    );
    const data = extractJsonSafely(rawText) as T;
    return {
      data,
      modelId: target.id,
      modelLabel: target.label,
      providerLabel: target.providerLabel,
      latencyMs: Date.now() - start,
    };
  };

  const primaryRetries = maxRetries ?? (allowAutoFallback ? 2 : 3);
  try {
    return await runSingle(modelDef, primaryRetries);
  } catch (primaryErr) {
    if (allowAutoFallback && isTransientLoadError(primaryErr)) {
      const candidates = getAutoFallbackCandidates(modelDef.id).filter(
        (c) => !skipFallbackIds.includes(c.id)
      );
      for (const fallback of candidates) {
        try {
          return await runSingle(fallback, 1);
        } catch {
          // continue to next active model
        }
      }
    }
    throw primaryErr;
  }
}

export async function chatWithModel(params: {
  modelDef: AIModelDefinition;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  latestMessage: string;
  systemInstruction: string;
  allowAutoFallback?: boolean;
}): Promise<{ reply: string; modelId: string; modelLabel: string; providerLabel: string; latencyMs: number }> {
  const { modelDef, history, latestMessage, systemInstruction, allowAutoFallback = false } = params;
  const start = Date.now();

  const runSingle = async (target: AIModelDefinition, retries: number) => {
    if (target.provider === 'gemini') {
      const ai = getGeminiClient();
      const interactionInput =
        history.length > 0
          ? [
              ...history.map((turn) => ({
                type: turn.role === 'user' ? ('user_input' as const) : ('model_output' as const),
                content: [{ type: 'text' as const, text: turn.text }],
              })),
              {
                type: 'user_input' as const,
                content: [{ type: 'text' as const, text: latestMessage }],
              },
            ]
          : latestMessage;

      const interaction = await withRetry(
        () =>
          ai.interactions.create({
            model: target.apiModel,
            input: interactionInput as never,
            system_instruction: systemInstruction,
            ...(target.thinkingLevel
              ? { generation_config: { thinking_level: target.thinkingLevel } }
              : {}),
            store: false,
          }),
        retries
      );
      const reply = extractInteractionText(interaction as never);
      if (!reply) {
        const err = new Error('No response generated. Please try again.');
        (err as Error & { statusCode?: number }).statusCode = 502;
        throw err;
      }
      return {
        reply,
        modelId: target.id,
        modelLabel: target.label,
        providerLabel: target.providerLabel,
        latencyMs: Date.now() - start,
      };
    }

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemInstruction },
      ...history.map((h) => ({
        role: (h.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        content: h.text,
      })),
      { role: 'user', content: latestMessage },
    ];
    const reply = await callOpenAICompatibleProvider(target, messages);
    return {
      reply,
      modelId: target.id,
      modelLabel: target.label,
      providerLabel: target.providerLabel,
      latencyMs: Date.now() - start,
    };
  };

  try {
    return await runSingle(modelDef, allowAutoFallback ? 2 : 3);
  } catch (primaryErr) {
    if (allowAutoFallback && isTransientLoadError(primaryErr)) {
      for (const fallback of getAutoFallbackCandidates(modelDef.id)) {
        try {
          return await runSingle(fallback, 2);
        } catch {
          // continue to next active model
        }
      }
    }
    throw primaryErr;
  }
}

export async function streamChatWithModel(params: {
  modelDef: AIModelDefinition;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  latestMessage: string;
  systemInstruction: string;
  allowAutoFallback?: boolean;
  onMeta?: (meta: { modelId: string; modelLabel: string; providerLabel: string }) => void;
  onReset?: () => void;
  onDelta: (chunk: string) => void;
}): Promise<{ reply: string; modelId: string; modelLabel: string; providerLabel: string; latencyMs: number }> {
  const {
    modelDef,
    history,
    latestMessage,
    systemInstruction,
    allowAutoFallback = false,
    onMeta,
    onReset,
    onDelta,
  } = params;
  const start = Date.now();
  let hasEmittedAnyDelta = false;

  const tryStreamOnce = async (target: AIModelDefinition) => {
    if (hasEmittedAnyDelta) {
      onReset?.();
      hasEmittedAnyDelta = false;
    }

    let accumulated = '';
    let sentMeta = false;
    const ensureMeta = () => {
      if (!sentMeta) {
        sentMeta = true;
        onMeta?.({
          modelId: target.id,
          modelLabel: target.label,
          providerLabel: target.providerLabel,
        });
      }
    };

    if (target.provider === 'gemini') {
      const ai = getGeminiClient();
      const interactionInput =
        history.length > 0
          ? [
              ...history.map((turn) => ({
                type: turn.role === 'user' ? ('user_input' as const) : ('model_output' as const),
                content: [{ type: 'text' as const, text: turn.text }],
              })),
              {
                type: 'user_input' as const,
                content: [{ type: 'text' as const, text: latestMessage }],
              },
            ]
          : latestMessage;

      const stream = await ai.interactions.create({
        model: target.apiModel,
        input: interactionInput as never,
        system_instruction: systemInstruction,
        ...(target.thinkingLevel
          ? { generation_config: { thinking_level: target.thinkingLevel } }
          : {}),
        stream: true,
        store: false,
      });

      let completed = false;
      for await (const event of stream as AsyncIterable<{
        event_type?: string;
        delta?: { type?: string; text?: string };
        error?: { message?: string; code?: string };
      }>) {
        if (event?.event_type === 'error') {
          const errMsg = event?.error?.message || 'AI stream interrupted due to high demand.';
          const err = new Error(errMsg);
          (err as Error & { statusCode?: number }).statusCode =
            event?.error?.code === 'service_unavailable' ? 503 : 502;
          throw err;
        }
        if (event?.event_type === 'interaction.completed') {
          completed = true;
        }
        if (event?.event_type === 'step.delta' && event?.delta?.type === 'text' && event.delta.text) {
          ensureMeta();
          hasEmittedAnyDelta = true;
          accumulated += event.delta.text;
          onDelta(event.delta.text);
        }
      }

      if (!completed || !accumulated.trim()) {
        const err = new Error('AI response ended before completion. Please try again.');
        (err as Error & { statusCode?: number }).statusCode = 503;
        throw err;
      }

      return {
        reply: accumulated.trim(),
        modelId: target.id,
        modelLabel: target.label,
        providerLabel: target.providerLabel,
        latencyMs: Date.now() - start,
      };
    }

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemInstruction },
      ...history.map((h) => ({
        role: (h.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        content: h.text,
      })),
      { role: 'user', content: latestMessage },
    ];
    const reply = await callOpenAICompatibleProvider(target, messages);
    ensureMeta();
    hasEmittedAnyDelta = true;
    onDelta(reply);
    return {
      reply,
      modelId: target.id,
      modelLabel: target.label,
      providerLabel: target.providerLabel,
      latencyMs: Date.now() - start,
    };
  };

  const tryStreamWithRetry = async (target: AIModelDefinition) => {
    try {
      return await tryStreamOnce(target);
    } catch (firstErr) {
      if (isTransientLoadError(firstErr) && !/requests per day|daily limit/i.test(String((firstErr as Error)?.message || ''))) {
        await sleep(350);
        return await tryStreamOnce(target);
      }
      throw firstErr;
    }
  };

  try {
    return await tryStreamWithRetry(modelDef);
  } catch (primaryErr) {
    if (allowAutoFallback && isTransientLoadError(primaryErr)) {
      for (const fallback of getAutoFallbackCandidates(modelDef.id)) {
        try {
          return await tryStreamWithRetry(fallback);
        } catch {
          // try next active free model
        }
      }
    }
    throw primaryErr;
  }
}

export async function generateSpeechAudio(params: {
  text: string;
  language: 'en' | 'te';
}): Promise<{ audioBase64: string; mimeType: string; model: string }> {
  const cleaned = params.text
    .replace(/[#*`>_~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 900);

  if (!cleaned) {
    const err = new Error('Text for audio narration is required.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const audioAi = getAudioGeminiClient();
  const ttsModel = 'gemini-3.8-flash-lite-tts';
  const interaction = await withRetry(() =>
    audioAi.interactions.create({
      model: ttsModel,
      input: [
        {
          type: 'text',
          text: cleaned,
          annotations: [
            {
              type: 'speech_metadata',
              style:
                params.language === 'te'
                  ? 'Clear, calm bilingual Telugu and English teacher explaining an exam solution'
                  : 'Clear, calm, encouraging Indian competitive exam teacher reading study notes',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            voice: 'Kore',
          },
        ],
      },
      store: false,
    })
  );

  const audio = interaction.output_audio;
  if (!audio?.data) {
    const err = new Error('Audio tutor did not return playable audio. Please try again.');
    (err as Error & { statusCode?: number }).statusCode = 502;
    throw err;
  }

  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
    model: ttsModel,
  };
}
