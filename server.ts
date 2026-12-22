import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INITIAL_RESOURCES } from './src/data/initialData.js';
import {
  getModelCatalogStatus,
  resolveModelForTask,
  extractErrorDetails,
  generateTextWithModel,
  generateJsonWithModel,
  chatWithModel,
  streamChatWithModel,
  generateSpeechAudio,
} from './server/aiRouter.ts';
import { parseNaturalLanguageMockRequest } from './shared/mockTestNlu.js';
import { getPyqWeightageReport } from './server/pyqRetriever.ts';
import {
  checkAndConsumeRateLimit,
  generateMockTestPackage,
  getAIMockEngineTelemetry,
  updateAIMockAdminSettings,
} from './server/aiMockGenerator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function cleanText(val: unknown, maxLen = 4000): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const catalog = getModelCatalogStatus();
    res.json({
      ok: true,
      model: 'gemini-4-hydrogen',
      activeModels: catalog.activeCount,
      configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    });
  });

  // Model Discovery Catalog (exposes availability booleans only, never keys)
  app.get('/api/ai/models', (_req: Request, res: Response) => {
    return res.json(getModelCatalogStatus());
  });

  // 1. Question Step-by-Step AI Explainer & Follow-up Doubt Solver
  app.post('/api/ai/explain-question', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const questionText = cleanText(body.questionText, 2500);
      if (!questionText) {
        return res.status(400).json({ error: 'Question text is required.' });
      }

      const options = Array.isArray(body.options)
        ? body.options.map((o: unknown) => cleanText(o, 500)).slice(0, 6)
        : [];
      const correctAnswer = cleanText(body.correctAnswer, 200);
      const userAnswer = cleanText(body.userAnswer, 200);
      const subject = cleanText(body.subject, 120) || 'General Competitive Exams';
      const topic = cleanText(body.topic, 120) || 'General';
      const examName = cleanText(body.examName, 160) || 'SSC / RRB / APPSC';
      const existingExplanation = cleanText(body.existingExplanation, 1500);
      const followUpPrompt = cleanText(body.followUpPrompt, 800);
      const language = body.language === 'te' ? 'te' : 'en';

      const modelDef = resolveModelForTask(body.model, 'explain', `${subject} ${topic} ${questionText}`);

      const langRule =
        language === 'te'
          ? 'Respond primarily in clear, simple Telugu script (with standard English formulas/numbers/exam terms in parentheses where helpful).'
          : 'Respond in clear, encouraging, student-friendly English.';

      const optionsBlock = options
        .map((opt: string, idx: number) => `${String.fromCharCode(65 + idx)}. ${opt}`)
        .join('\n');

      const userContent = [
        `Exam Context: ${examName} | Subject: ${subject} | Topic: ${topic}`,
        `Question: ${questionText}`,
        optionsBlock ? `Options:\n${optionsBlock}` : '',
        correctAnswer ? `Official Correct Answer: ${correctAnswer}` : '',
        userAnswer ? `Student's Selected Answer: ${userAnswer}` : '',
        existingExplanation ? `Reference Explanation: ${existingExplanation}` : '',
        followUpPrompt
          ? `Student Follow-up Doubt: ${followUpPrompt}`
          : 'Teach this question step-by-step so a student preparing for government competitive exams truly understands the concept.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const allowAutoFallback = !body.model || body.model === 'auto';
      const systemInstruction =
        `You are a senior Indian competitive exam professor & mentor (SSC, RRB, APPSC, UPSC). ${langRule}\n` +
        `Provide a comprehensive, textbook-and-coaching-grade explanation in rich Markdown like ChatGPT/Gemini (do not give short or surface-level answers):\n` +
        `### 1. Core Concept & Background\nExplain the underlying rule, theorem, or syllabus context thoroughly.\n\n` +
        `### 2. Detailed Step-by-Step Solution\nShow every intermediate step, formula in backticks (e.g. \`Profit% = (Profit / CP) × 100\`), and clear logic.\n\n` +
        `### 3. Option-by-Option Breakdown\nExplain specifically why the correct option fits and why each remaining option is wrong or a trap.\n\n` +
        `### 4. Related High-Yield Facts / Formulas\nInclude 2–3 connected rules or previous-year exam twists often tested on this topic.\n\n` +
        `### 5. Fast Exam Shortcut & Memory Tip\nGive the quickest 15-second method.\n\n` +
        `Use clean unicode symbols (×, ÷, ², √) and backticks for formulas—never raw LaTeX ($...$ or \\text{}).`;

      const result = await generateTextWithModel({
        modelDef,
        prompt: userContent,
        allowAutoFallback,
        systemInstruction,
      });

      return res.json({
        explanation: result.text,
        model: result.modelId,
        modelLabel: result.modelLabel,
        providerLabel: result.providerLabel,
        latencyMs: result.latencyMs,
      });
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      return res.status(status).json({ error: message });
    }
  });

  // 1B. Streaming Question Explainer (SSE for instant first words)
  app.post('/api/ai/explain-question-stream', async (req: Request, res: Response) => {
    const body = req.body || {};
    const questionText = cleanText(body.questionText, 2500);
    if (!questionText) {
      return res.status(400).json({ error: 'Question text is required.' });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const options = Array.isArray(body.options)
        ? body.options.map((o: unknown) => cleanText(o, 500)).slice(0, 6)
        : [];
      const correctAnswer = cleanText(body.correctAnswer, 200);
      const userAnswer = cleanText(body.userAnswer, 200);
      const subject = cleanText(body.subject, 120) || 'General Competitive Exams';
      const topic = cleanText(body.topic, 120) || 'General';
      const examName = cleanText(body.examName, 160) || 'SSC / RRB / APPSC';
      const existingExplanation = cleanText(body.existingExplanation, 1500);
      const followUpPrompt = cleanText(body.followUpPrompt, 800);
      const language = body.language === 'te' ? 'te' : 'en';

      const modelDef = resolveModelForTask(body.model, 'explain', `${subject} ${topic} ${questionText}`);
      const langRule =
        language === 'te'
          ? 'Respond primarily in clear, simple Telugu script (with standard English formulas/numbers/exam terms in parentheses where helpful).'
          : 'Respond in clear, structured, encouraging English.';

      const optionsBlock = options
        .map((opt: string, idx: number) => `${String.fromCharCode(65 + idx)}. ${opt}`)
        .join('\n');

      const userContent = [
        `Exam Context: ${examName} | Subject: ${subject} | Topic: ${topic}`,
        `Question: ${questionText}`,
        optionsBlock ? `Options:\n${optionsBlock}` : '',
        correctAnswer ? `Official Correct Answer: ${correctAnswer}` : '',
        userAnswer ? `Student's Selected Answer: ${userAnswer}` : '',
        existingExplanation ? `Reference Explanation: ${existingExplanation}` : '',
        followUpPrompt
          ? `Student Follow-up Doubt: ${followUpPrompt}`
          : 'Teach this question in full clarity so the student understands both the concept and fastest exam method.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const result = await streamChatWithModel({
        modelDef,
        history: [],
        latestMessage: userContent,
        allowAutoFallback: !body.model || body.model === 'auto',
        systemInstruction:
          `You are a senior Indian competitive exam professor & mentor (SSC, RRB, APPSC, UPSC). ${langRule}\n` +
          `Deliver a thorough, detailed, high-value explanation formatted in rich Markdown like ChatGPT/Gemini (never give overly short answers):\n` +
          `### 1. Core Concept & Background\nExplain the underlying concept, formula origin, or historical/constitutional context clearly.\n\n` +
          `### 2. Detailed Step-by-Step Solution\nShow every single step and calculation clearly using numbered steps and backtick formulas.\n\n` +
          `### 3. Option-by-Option Analysis\nExamine each option (A, B, C, D) to show why the right one works and why distractors fail.\n\n` +
          `### 4. Connected Exam Notes (Bonus Revision)\nList 2–3 related formulas, exceptions, or frequently asked follow-up facts.\n\n` +
          `### 5. Fast Exam Shortcut & Memory Cue\nFastest exam-hall method.\n\n` +
          `Wrap important exam facts, key dates/articles, formulas, and final answers in **bold** so they highlight clearly. Use clean unicode symbols (×, ÷, ², √) and backticks for formulas—never output raw LaTeX ($...$ or \\text{}).`,
        onMeta: (meta) => writeEvent({ type: 'meta', ...meta }),
        onReset: () => writeEvent({ type: 'reset' }),
        onDelta: (chunk) => writeEvent({ type: 'delta', text: chunk }),
      });

      writeEvent({
        type: 'done',
        model: result.modelId,
        modelLabel: result.modelLabel,
        providerLabel: result.providerLabel,
        latencyMs: result.latencyMs,
      });
      res.end();
    } catch (error) {
      const { message } = extractErrorDetails(error);
      writeEvent({ type: 'error', error: message });
      res.end();
    }
  });

  // 2. Multi-mode Multi-model Study Coach: Concept Chat, Mock Coach, CA Notes, Micro-Quiz, Flashcards & Study Plan
  app.post('/api/ai/study-coach', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const mode = cleanText(body.mode, 40) || 'chat';
      const language = body.language === 'te' ? 'te' : 'en';
      const examGoal = cleanText(body.examGoal, 140) || 'SSC, RRB & APPSC Competitive Exams';

      const langInstruction =
        language === 'te'
          ? 'Reply in clear, natural Telugu (keeping technical keywords/formulas/acronyms in English in parentheses where helpful).'
          : 'Reply in clear, concise, practical English.';

      // Mode A: Post-Mock Performance Analyzer (JSON structured coaching)
      if (mode === 'analyze-mock') {
        const testTitle = cleanText(body.testTitle, 200) || 'Mock Test';
        const stats = body.stats || {};
        const subjects = Array.isArray(body.subjects) ? body.subjects.slice(0, 10) : [];
        const topics = Array.isArray(body.topics) ? body.topics.slice(0, 15) : [];

        const modelDef = resolveModelForTask(body.model, 'analyze-mock', testTitle);

        const prompt = [
          `Analyze this student's completed mock test and give realistic, encouraging study coaching.`,
          `Test: ${testTitle}`,
          `Score: ${stats.totalScore ?? 0}/${stats.maxMarks ?? 0} | Accuracy: ${stats.accuracy ?? 0}% | Correct: ${stats.correct ?? 0}, Incorrect: ${stats.incorrect ?? 0}, Unattempted: ${stats.unattempted ?? 0}`,
          subjects.length > 0
            ? `Subject Breakdown: ${subjects
                .map((s: Record<string, unknown>) => `${s.subject} (${s.correct}/${s.total}, ${s.accuracy}% acc)`)
                .join('; ')}`
            : '',
          topics.length > 0
            ? `Topic Breakdown: ${topics
                .map((t: Record<string, unknown>) => `${t.topic} (${t.correct}/${t.total}, ${t.accuracy}% acc, status: ${t.status})`)
                .join('; ')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n');

        const allowAutoFallback = !body.model || body.model === 'auto';
        const result = await generateJsonWithModel({
          modelDef,
          prompt,
          allowAutoFallback,
          systemInstruction:
            `You are an analytical competitive-exam performance mentor. ${langInstruction} ` +
            `Base every observation strictly on the student's supplied scores and topic accuracies. Be concise, specific, and encouraging.`,
          schema: {
            type: 'object',
            required: ['summary', 'strengths', 'priorityFocus', 'nextSteps'],
            properties: {
              summary: {
                type: 'string',
                description: '2-sentence diagnosis of overall score, accuracy vs negative marking impact.',
              },
              strengths: {
                type: 'array',
                items: { type: 'string' },
                description: 'Up to 2 specific subjects or topics where the student performed well.',
              },
              priorityFocus: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['topic', 'reason', 'drillTip'],
                  properties: {
                    topic: { type: 'string' },
                    reason: { type: 'string' },
                    drillTip: { type: 'string' },
                  },
                },
                description: 'Up to 3 weakest topics needing immediate practice with specific drill tips.',
              },
              nextSteps: {
                type: 'array',
                items: { type: 'string' },
                description: '3 concrete study actions for the next 48 hours.',
              },
            },
          },
        });

        return res.json({
          analysis: result.data,
          model: result.modelId,
          modelLabel: result.modelLabel,
          providerLabel: result.providerLabel,
          latencyMs: result.latencyMs,
        });
      }

      // Mode B: Current Affairs Exam Pointers + 2 Practice MCQs (JSON structured)
      if (mode === 'current-affairs-brief') {
        const headline = cleanText(body.headline, 300);
        const content = cleanText(body.content, 3000);
        const topic = cleanText(body.topic, 100) || 'Current Affairs';
        if (!headline && !content) {
          return res.status(400).json({ error: 'Article headline or content is required.' });
        }

        const modelDef = resolveModelForTask(body.model, 'ca-brief', topic);
        const prompt = `Topic: ${topic}\nHeadline: ${headline}\nDetails: ${content}\n\nExtract high-yield exam revision points and 2 factual MCQs grounded strictly in this article.`;

        const allowAutoFallback = !body.model || body.model === 'auto';
        const result = await generateJsonWithModel({
          modelDef,
          prompt,
          allowAutoFallback,
          systemInstruction:
            `You are a Current Affairs educator for UPSC, SSC, RRB, and State PSC exams. ${langInstruction} ` +
            `Never invent dates, figures, or facts not supported by the article text or verified general context.`,
          schema: {
            type: 'object',
            required: ['examTakeaways', 'staticLink', 'practiceMcqs'],
            properties: {
              examTakeaways: {
                type: 'array',
                items: { type: 'string' },
                description: '3 to 4 crisp bullet facts likely to be asked in Prelims/CBT.',
              },
              staticLink: {
                type: 'string',
                description: '1 brief connection to static syllabus (e.g., Constitutional Article, Ministry, HQ, or Act).',
              },
              practiceMcqs: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['question', 'options', 'correctIndex', 'explanation'],
                  properties: {
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctIndex: { type: 'integer' },
                    explanation: { type: 'string' },
                  },
                },
                description: 'Exactly 2 practice multiple choice questions with 4 options each and 0-based correctIndex.',
              },
            },
          },
        });

        return res.json({
          brief: result.data,
          model: result.modelId,
          modelLabel: result.modelLabel,
          providerLabel: result.providerLabel,
          latencyMs: result.latencyMs,
        });
      }

      // Mode C: Generate Topic Micro-Quiz (3 MCQs for active recall on AI Tutor page)
      if (mode === 'topic-quiz') {
        const topicQuery = cleanText(body.topic, 300);
        if (!topicQuery) {
          return res.status(400).json({ error: 'Please enter a topic to generate a practice quiz.' });
        }

        const modelDef = resolveModelForTask(body.model, 'topic-quiz', topicQuery);
        const allowAutoFallback = !body.model || body.model === 'auto';
        const result = await generateJsonWithModel<{ topicTitle?: string; questions?: unknown[] }>({
          modelDef,
          allowAutoFallback,
          prompt: `Generate exactly 3 distinct exam-level multiple-choice questions for ${examGoal} on: "${topicQuery}". Keep topicTitle short (under 6 words). Each question needs 4 options, 0-based correctIndex, and a concise 2-line explanation.`,
          systemInstruction:
            `You are a competitive exam question setter for Indian govt exams. ${langInstruction} ` +
            `Always output a short topicTitle (3-6 words) and 3 complete MCQ objects in the questions array.`,
          schema: {
            type: 'object',
            required: ['topicTitle', 'questions'],
            properties: {
              topicTitle: {
                type: 'string',
                description: 'Short 3 to 6 word quiz title without repetition.',
              },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['question', 'options', 'correctIndex', 'explanation'],
                  properties: {
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctIndex: { type: 'integer' },
                    explanation: { type: 'string' },
                  },
                },
              },
            },
          },
        });

        if (!Array.isArray(result.data?.questions) || result.data.questions.length === 0) {
          return res.status(502).json({ error: 'AI did not return complete quiz questions. Please try again.' });
        }
        return res.json({
          quiz: result.data,
          model: result.modelId,
          modelLabel: result.modelLabel,
          providerLabel: result.providerLabel,
          latencyMs: result.latencyMs,
        });
      }

      // Mode E: Active-Recall Flashcard Deck (5 targeted revision cards)
      if (mode === 'flashcards') {
        const topicQuery = cleanText(body.topic, 300);
        if (!topicQuery) {
          return res.status(400).json({ error: 'Please enter a chapter or topic for flashcards.' });
        }

        const modelDef = resolveModelForTask(body.model, 'flashcards', topicQuery);
        const allowAutoFallback = !body.model || body.model === 'auto';
        const result = await generateJsonWithModel<{ deckTitle?: string; cards?: unknown[] }>({
          modelDef,
          allowAutoFallback,
          prompt: `Create a high-yield 5-card active-recall flashcard deck for ${examGoal} on "${topicQuery}". Focus on formulas, constitutional articles, exceptions, dates, or recurring exam traps.`,
          systemInstruction:
            `You are a competitive exam mentor creating flashcard decks. ${langInstruction} ` +
            `Keep each front side concise (a direct recall cue or question under 18 words) and each back side crisp with an exam memory trick.`,
          schema: {
            type: 'object',
            required: ['deckTitle', 'cards'],
            properties: {
              deckTitle: { type: 'string' },
              cards: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['front', 'back', 'memoryTip'],
                  properties: {
                    front: { type: 'string' },
                    back: { type: 'string' },
                    memoryTip: { type: 'string' },
                  },
                },
              },
            },
          },
        });

        if (!Array.isArray(result.data?.cards) || result.data.cards.length === 0) {
          return res.status(502).json({ error: 'AI did not return flashcards. Please try again.' });
        }

        return res.json({
          deck: result.data,
          model: result.modelId,
          modelLabel: result.modelLabel,
          providerLabel: result.providerLabel,
          latencyMs: result.latencyMs,
        });
      }

      // Mode F: Structured Day-by-Day Smart Study Roadmap
      if (mode === 'study-plan') {
        const days = Math.min(30, Math.max(3, Number(body.days) || 7));
        const hoursPerDay = Math.min(12, Math.max(1, Number(body.hoursPerDay) || 3));
        const weakAreas = cleanText(body.weakAreas, 400) || 'Quantitative Aptitude & Current Affairs';
        const modelDef = resolveModelForTask(body.model, 'study-plan', `${examGoal} ${weakAreas}`);

        const allowAutoFallback = !body.model || body.model === 'auto';
        const result = await generateJsonWithModel<{ planTitle?: string; summary?: string; schedule?: unknown[] }>({
          modelDef,
          allowAutoFallback,
          prompt: `Design a realistic ${days}-day revision roadmap for ${examGoal} with ${hoursPerDay} hours/day available. Priority weak areas: ${weakAreas}. Include mock test practice and active recall checkpoints.`,
          systemInstruction:
            `You are an experienced government exam coach. ${langInstruction} ` +
            `Produce an actionable, balanced schedule (grouping days cleanly into up to 7 milestones/phases if days > 7, or day-by-day up to 7 entries).`,
          schema: {
            type: 'object',
            required: ['planTitle', 'summary', 'schedule'],
            properties: {
              planTitle: { type: 'string' },
              summary: { type: 'string' },
              schedule: {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['dayLabel', 'focusTopic', 'tasks', 'mockTarget'],
                  properties: {
                    dayLabel: { type: 'string' },
                    focusTopic: { type: 'string' },
                    tasks: { type: 'array', items: { type: 'string' } },
                    mockTarget: { type: 'string' },
                  },
                },
              },
            },
          },
        });

        if (!Array.isArray(result.data?.schedule) || result.data.schedule.length === 0) {
          return res.status(502).json({ error: 'AI did not return a complete study roadmap. Please try again.' });
        }

        return res.json({
          plan: result.data,
          model: result.modelId,
          modelLabel: result.modelLabel,
          providerLabel: result.providerLabel,
          latencyMs: result.latencyMs,
        });
      }

      // Mode D: Multi-turn Interactive AI Study Tutor Chat
      const incomingMessages = Array.isArray(body.messages) ? body.messages : [];
      const userPrompt = cleanText(body.prompt, 2500);
      const validHistory = incomingMessages
        .filter((m: Record<string, unknown>) => (m.role === 'user' || m.role === 'model') && typeof m.text === 'string' && m.text.trim())
        .slice(-10)
        .map((m: Record<string, unknown>) => ({
          role: m.role as 'user' | 'model',
          text: cleanText(m.text, 2500),
        }));

      const latestMessage = userPrompt || (validHistory.length > 0 ? validHistory[validHistory.length - 1].text : '');
      if (!latestMessage) {
        return res.status(400).json({ error: 'Please enter a question or study topic.' });
      }

      const historyForChat = userPrompt ? validHistory : validHistory.slice(0, -1);
      const modelDef = resolveModelForTask(body.model, 'chat', latestMessage);

      const allowAutoFallback = !body.model || body.model === 'auto';
      const result = await chatWithModel({
        modelDef,
        history: historyForChat,
        latestMessage,
        allowAutoFallback,
        systemInstruction:
          `You are a senior Indian competitive exam educator helping aspirants master ${examGoal}. ${langInstruction}\n` +
          `Provide a comprehensive, richly detailed, textbook-and-coaching-class explanation in clean Markdown just like ChatGPT and Gemini (do NOT give brief or skimpy summaries):\n` +
          `- **1. Overview & Exam Significance**: Clear definition, background, and why this topic matters in SSC/RRB/APPSC.\n` +
          `- **2. Complete Concept Breakdown**: Explain every rule, sub-type, constitutional article, formula, and exception thoroughly with **bold** key terms.\n` +
          `- **3. Quick-Reference Comparison / Formula Table**: Include a Markdown table summarizing distinctions, formulas, or cases.\n` +
          `- **4. 2–3 Solved Examples (Basic → Exam-Trap Level)**: Walk through complete step-by-step solutions.\n` +
          `- **5. Common Mistakes, Exam Traps & Shortcuts**: Highlight typical pitfalls and fast tricks/mnemonics.\n` +
          `- **6. Practice Check**: End with 2 quick self-test MCQs (with answers & 1-line solutions at the bottom).\n` +
          `Wrap critical exam facts, key articles/dates, formulas, warnings, and final answers in **bold**. Use clean unicode math symbols (×, ÷, ², √) and backticks for formulas—never raw LaTeX ($...$ or \\text{}).`,
      });

      return res.json({
        reply: result.reply,
        model: result.modelId,
        modelLabel: result.modelLabel,
        providerLabel: result.providerLabel,
        latencyMs: result.latencyMs,
      });
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      return res.status(status).json({ error: message });
    }
  });

  // 2B. Streaming AI Tutor Chat (SSE for instant ChatGPT/Gemini feel)
  app.post('/api/ai/study-coach-stream', async (req: Request, res: Response) => {
    const body = req.body || {};
    const incomingMessages = Array.isArray(body.messages) ? body.messages : [];
    const userPrompt = cleanText(body.prompt, 2500);
    const validHistory = incomingMessages
      .filter((m: Record<string, unknown>) => (m.role === 'user' || m.role === 'model') && typeof m.text === 'string' && m.text.trim())
      .slice(-10)
      .map((m: Record<string, unknown>) => ({
        role: m.role as 'user' | 'model',
        text: cleanText(m.text, 2500),
      }));

    const latestMessage = userPrompt || (validHistory.length > 0 ? validHistory[validHistory.length - 1].text : '');
    if (!latestMessage) {
      return res.status(400).json({ error: 'Please enter a question or study topic.' });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const language = body.language === 'te' ? 'te' : 'en';
      const examGoal = cleanText(body.examGoal, 140) || 'SSC, RRB & APPSC Competitive Exams';
      const langInstruction =
        language === 'te'
          ? 'Reply in clear, natural Telugu (keeping technical keywords/formulas/acronyms in English in parentheses where helpful).'
          : 'Reply in clear, well-structured, comprehensive English.';

      const historyForChat = userPrompt ? validHistory : validHistory.slice(0, -1);
      const modelDef = resolveModelForTask(body.model, 'chat', latestMessage);

      const result = await streamChatWithModel({
        modelDef,
        history: historyForChat,
        latestMessage,
        allowAutoFallback: !body.model || body.model === 'auto',
        systemInstruction:
          `You are a senior Indian competitive exam educator for ${examGoal}. ${langInstruction}\n` +
          `Provide a comprehensive, richly detailed explanation formatted cleanly in Markdown just like ChatGPT and Gemini (never truncate or give brief 1-paragraph answers when teaching a topic):\n` +
          `- **1. Overview & Exam Significance**: Clear core definition, background, and exam weightage.\n` +
          `- **2. Complete Concept Breakdown**: Explain all key rules, articles, formulas, sub-cases, and exceptions thoroughly using \`###\` headings and **bold** terms.\n` +
          `- **3. Quick-Reference Table**: Include a clean Markdown table comparing key types, formulas, or articles.\n` +
          `- **4. 2–3 Solved Worked Examples (Basic → Exam-Trap Level)**: Full step-by-step walkthroughs.\n` +
          `- **5. Common Mistakes, Exam Traps & Shortcuts**: Typical traps to avoid plus fast shortcuts/mnemonics.\n` +
          `- **6. Quick Practice Check**: 2 exam-style MCQs with answers and brief solutions.\n` +
          `Wrap critical exam facts, key articles/dates, formulas, warnings, and final answers in **bold**. Use clean unicode math symbols (×, ÷, ², √) and backticks for formulas—never raw LaTeX ($...$ or \\text{}).`,
        onMeta: (meta) => writeEvent({ type: 'meta', ...meta }),
        onReset: () => writeEvent({ type: 'reset' }),
        onDelta: (chunk) => writeEvent({ type: 'delta', text: chunk }),
      });

      writeEvent({
        type: 'done',
        model: result.modelId,
        modelLabel: result.modelLabel,
        providerLabel: result.providerLabel,
        latencyMs: result.latencyMs,
      });
      res.end();
    } catch (error) {
      const { message } = extractErrorDetails(error);
      writeEvent({ type: 'error', error: message });
      res.end();
    }
  });

  // 3. Side-by-Side Multi-Model Comparator for Educational Clarity
  app.post('/api/ai/compare-models', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const prompt = cleanText(body.prompt, 2500);
      if (!prompt) {
        return res.status(400).json({ error: 'Please enter a question or concept to compare.' });
      }

      const language = body.language === 'te' ? 'te' : 'en';
      const examGoal = cleanText(body.examGoal, 140) || 'SSC, RRB & APPSC Competitive Exams';
      const modelAId = cleanText(body.modelA, 80) || 'gemini-4-hydrogen-deep';
      const modelBId = cleanText(body.modelB, 80) || 'gemini-3.5-flash-lite';

      const langInstruction =
        language === 'te'
          ? 'Reply in clear, natural Telugu (keeping formulas/exam keywords in English in parentheses where helpful).'
          : 'Reply in clear, structured, exam-oriented English.';

      const systemInstruction =
        `You are a senior competitive exam educator for ${examGoal}. ${langInstruction}\n` +
        `Provide a detailed, well-structured explanation in Markdown:\n` +
        `- **Core Concept & Rules**\n` +
        `- **Step-by-Step Worked Examples (at least 2)**\n` +
        `- **Quick Reference / Comparison & Exam Shortcut**\n` +
        `Wrap critical exam facts, formulas, warnings, and final answers in **bold**. Use clean unicode math symbols (×, ÷, ², √) and backticks for formulas—never raw LaTeX ($...$ or \\text{}).`;

      const runOne = async (requestedId: string) => {
        try {
          const def = resolveModelForTask(requestedId, 'compare', prompt);
          const out = await generateTextWithModel({ modelDef: def, prompt, systemInstruction });
          return { ok: true, ...out };
        } catch (err) {
          const { message } = extractErrorDetails(err);
          return {
            ok: false,
            modelId: requestedId,
            modelLabel: requestedId,
            providerLabel: 'Unavailable',
            error: message,
            text: '',
            latencyMs: 0,
          };
        }
      };

      const [left, right] = await Promise.all([runOne(modelAId), runOne(modelBId)]);
      return res.json({ left, right });
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      return res.status(status).json({ error: message });
    }
  });

  // 4. Free Audio Narration Tutor (Gemini 3.8 Flash Lite TTS via v1beta Interactions API)
  app.post('/api/ai/speak', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const text = cleanText(body.text, 1200);
      const language = body.language === 'te' ? 'te' : 'en';
      if (!text) {
        return res.status(400).json({ error: 'Text to narrate is required.' });
      }

      const audio = await generateSpeechAudio({ text, language });
      return res.json(audio);
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      return res.status(status).json({ error: message });
    }
  });

  // 5. Competitive Exam NLU Intent Parser for AI Mock Tests
  app.post('/api/ai/mock-test/parse', (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const prompt = cleanText(body.prompt, 2000);
      if (!prompt) {
        return res.status(400).json({ error: 'Prompt text is required to parse mock test intent.' });
      }
      const parsed = parseNaturalLanguageMockRequest(prompt, {
        examGoal: cleanText(body.examGoal, 160),
        preferredLanguage: body.preferredLanguage === 'te' || body.preferredLanguage === 'bilingual' ? body.preferredLanguage : undefined,
        customHierarchy: Array.isArray(body.customHierarchy) ? body.customHierarchy.slice(0, 60) : [],
        weakTopics: Array.isArray(body.weakTopics) ? body.weakTopics.slice(0, 20) : [],
      });
      return res.json({ parsed });
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      return res.status(status).json({ error: message });
    }
  });

  // 6. Staged Batched AI Mock Test Generator (SSE with AbortController cancellation & Rate Limiting)
  app.post('/api/ai/mock-test/generate-stream', async (req: Request, res: Response) => {
    const clientKey = cleanText(req.ip || req.headers['x-forwarded-for'] || 'local-client', 120);
    const rate = checkAndConsumeRateLimit(clientKey);
    if (!rate.allowed) {
      return res.status(429).json({
        error: `Generation rate limit reached. Please try again in ${Math.ceil(rate.retryAfterSeconds / 60)} minute(s).`,
        retryAfterSeconds: rate.retryAfterSeconds,
      });
    }

    const body = req.body || {};
    const prompt = cleanText(body.prompt, 2000);
    const customBlueprint = body.blueprint && typeof body.blueprint === 'object' ? body.blueprint : null;
    if (!prompt && !customBlueprint) {
      return res.status(400).json({ error: 'A mock test prompt or structured blueprint is required.' });
    }

    const blueprint = customBlueprint
      ? {
          ...parseNaturalLanguageMockRequest(customBlueprint.originalPrompt || customBlueprint.title || 'Mock Test', {
            examGoal: cleanText(body.examGoal, 160),
            preferredLanguage: customBlueprint.language,
            customHierarchy: Array.isArray(body.customHierarchy) ? body.customHierarchy.slice(0, 60) : [],
            weakTopics: Array.isArray(body.weakTopics) ? body.weakTopics.slice(0, 20) : [],
          }),
          ...customBlueprint,
        }
      : parseNaturalLanguageMockRequest(prompt, {
          examGoal: cleanText(body.examGoal, 160),
          preferredLanguage: body.language === 'te' || body.language === 'bilingual' ? body.language : undefined,
          customHierarchy: Array.isArray(body.customHierarchy) ? body.customHierarchy.slice(0, 60) : [],
          weakTopics: Array.isArray(body.weakTopics) ? body.weakTopics.slice(0, 20) : [],
        });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    let streamClosed = false;

    res.on('close', () => {
      if (!res.writableEnded) {
        streamClosed = true;
        abortController.abort();
      }
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (streamClosed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const mockTest = await generateMockTestPackage(blueprint, cleanText(body.model, 80) || 'auto', {
        signal: abortController.signal,
        onStage: (evt) => writeEvent(evt),
      });
      writeEvent({ type: 'done', mockTest, rateRemaining: rate.remaining });
      if (!res.writableEnded) res.end();
    } catch (error) {
      const { message } = extractErrorDetails(error);
      writeEvent({ type: 'error', error: message || 'Mock test generation failed. Please try again.' });
      if (!res.writableEnded) res.end();
    }
  });

  // 7. Previous-Year Paper Topic Weightage & Trend Explorer
  app.get('/api/ai/mock-test/weightage', async (req: Request, res: Response) => {
    try {
      const examId = cleanText(req.query?.examId, 80) || undefined;
      const report = await getPyqWeightageReport(examId);
      return res.json(report);
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      return res.status(status).json({ error: message });
    }
  });

  // 8. Admin AI Mock Engine Telemetry, Rate Limits & Error Logs
  app.get('/api/ai/admin/metrics', (_req: Request, res: Response) => {
    return res.json(getAIMockEngineTelemetry());
  });

  app.post('/api/ai/admin/settings', (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const updated = updateAIMockAdminSettings({
        rateLimitPerHour: body.rateLimitPerHour !== undefined ? Number(body.rateLimitPerHour) : undefined,
        maxQuestionsPerTest: body.maxQuestionsPerTest !== undefined ? Number(body.maxQuestionsPerTest) : undefined,
        batchSize: body.batchSize !== undefined ? Number(body.batchSize) : undefined,
        enableAiVerificationPass:
          typeof body.enableAiVerificationPass === 'boolean' ? body.enableAiVerificationPass : undefined,
      });
      return res.json(updated);
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      return res.status(status).json({ error: message });
    }
  });

  // ------------------------------------------------------------------
  // PDF Store Payment Routes (Server-Side Price Enforcement & HMAC)
  // ------------------------------------------------------------------
  const DEFAULT_PDF_PRICE_INR = 9;
  const SAFE_RESOURCE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

  let firebasePublicProjectConfig: { projectId?: string; firestoreDatabaseId?: string } = {};
  try {
    const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (parsed && typeof parsed.projectId === 'string') {
        firebasePublicProjectConfig = {
          projectId: parsed.projectId,
          firestoreDatabaseId:
            typeof parsed.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
              ? parsed.firestoreDatabaseId.trim()
              : '(default)',
        };
      }
    }
  } catch {
    firebasePublicProjectConfig = {};
  }

  function getPdfStoreEnvConfig() {
    const razorpayKeyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
    const razorpayKeySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
    const upiId = String(process.env.STORE_UPI_ID || '').trim();
    const merchantName = String(process.env.STORE_MERCHANT_NAME || 'ExamQuestHub').trim().slice(0, 80);
    return {
      razorpayKeyId,
      razorpayKeySecret,
      razorpayEnabled: Boolean(razorpayKeyId && razorpayKeySecret),
      upiId,
      upiEnabled: Boolean(upiId && /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(upiId)),
      merchantName,
    };
  }

  function timingSafeEqualHex(a: string, b: string): boolean {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length || bufA.length === 0) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  function signPdfReceiptToken(payload: {
    resourceId: string;
    userId: string;
    orderId: string;
    paymentId: string;
    issuedAt: number;
  }, secret: string): string {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(body).digest('hex');
    return `${body}.${sig}`;
  }

  function verifyPdfReceiptToken(token: string, secret: string): {
    resourceId: string;
    userId: string;
    orderId: string;
    paymentId: string;
    issuedAt: number;
  } | null {
    if (!token || !secret || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expected = crypto.createHmac('sha256', secret).update(body).digest('hex');
    if (!timingSafeEqualHex(sig, expected)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      if (!parsed || typeof parsed.resourceId !== 'string' || typeof parsed.paymentId !== 'string') return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async function resolveServerPdfPriceInr(resourceId: string): Promise<{ priceInr: number; title: string }> {
    const fallbackItem = INITIAL_RESOURCES.find((r) => r && r.id === resourceId);
    const fallbackTitle =
      typeof fallbackItem?.title === 'string'
        ? fallbackItem.title
        : fallbackItem?.title?.en || 'ExamQuestHub PDF';

    // Prefer live Firestore document price so Admin price edits apply immediately
    if (firebasePublicProjectConfig.projectId) {
      const dbId = encodeURIComponent(firebasePublicProjectConfig.firestoreDatabaseId || '(default)');
      const projId = encodeURIComponent(firebasePublicProjectConfig.projectId);
      const docUrl = `https://firestore.googleapis.com/v1/projects/${projId}/databases/${dbId}/documents/resources/${encodeURIComponent(resourceId)}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      try {
        const resp = await fetch(docUrl, { signal: controller.signal });
        if (resp.ok) {
          const docJson = (await resp.json()) as {
            fields?: Record<string, { booleanValue?: boolean; integerValue?: string; doubleValue?: number; mapValue?: { fields?: Record<string, { stringValue?: string }> }; stringValue?: string }>;
          };
          const fields = docJson?.fields || {};
          const titleEn = fields.title?.mapValue?.fields?.en?.stringValue || fields.title?.stringValue || fallbackTitle;
          const isPaidField = fields.isPaid?.booleanValue;
          const rawPriceStr = fields.price?.integerValue;
          const rawPriceNum =
            rawPriceStr !== undefined ? Number(rawPriceStr) : fields.price?.doubleValue;
          if (isPaidField === false || (Number.isFinite(rawPriceNum) && Number(rawPriceNum) === 0)) {
            return { priceInr: 0, title: String(titleEn).slice(0, 200) };
          }
          if (Number.isFinite(rawPriceNum) && Number(rawPriceNum) > 0) {
            const bounded = Math.max(1, Math.min(5000, Math.round(Number(rawPriceNum))));
            return { priceInr: bounded, title: String(titleEn).slice(0, 200) };
          }
          return { priceInr: DEFAULT_PDF_PRICE_INR, title: String(titleEn).slice(0, 200) };
        }
      } catch {
        // Fall through to bundled resource lookup or flat ₹9 default
      } finally {
        clearTimeout(timeout);
      }
    }

    if (fallbackItem) {
      if (fallbackItem.isPaid === false || Number(fallbackItem.price) === 0) {
        return { priceInr: 0, title: String(fallbackTitle).slice(0, 200) };
      }
      const fallbackPrice = Number(fallbackItem.price);
      if (Number.isFinite(fallbackPrice) && fallbackPrice > 0) {
        return { priceInr: Math.max(1, Math.min(5000, Math.round(fallbackPrice))), title: String(fallbackTitle).slice(0, 200) };
      }
    }

    return { priceInr: DEFAULT_PDF_PRICE_INR, title: String(fallbackTitle).slice(0, 200) };
  }

  app.get('/api/pdf-store/config', (_req: Request, res: Response) => {
    const cfg = getPdfStoreEnvConfig();
    return res.json({
      defaultPriceInr: DEFAULT_PDF_PRICE_INR,
      razorpayEnabled: cfg.razorpayEnabled,
      razorpayKeyId: cfg.razorpayEnabled ? cfg.razorpayKeyId : '',
      upiEnabled: cfg.upiEnabled,
      upiId: cfg.upiEnabled ? cfg.upiId : '',
      merchantName: cfg.merchantName,
    });
  });

  app.post('/api/pdf-store/create-order', async (req: Request, res: Response) => {
    const cfg = getPdfStoreEnvConfig();
    if (!cfg.razorpayEnabled) {
      return res.status(503).json({
        error: 'Online card/UPI checkout is not configured yet. Please add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings → Secrets.',
      });
    }

    const resourceId = cleanText(req.body?.resourceId, 128);
    const userId = cleanText(req.body?.userId, 128);
    if (!SAFE_RESOURCE_ID_RE.test(resourceId)) {
      return res.status(400).json({ error: 'Invalid PDF resource identifier.' });
    }
    if (!userId) {
      return res.status(401).json({ error: 'Please sign in before starting checkout.' });
    }

    const { priceInr, title } = await resolveServerPdfPriceInr(resourceId);
    if (priceInr <= 0) {
      return res.status(400).json({ error: 'This PDF is free and does not require payment.' });
    }

    const amountPaise = priceInr * 100;
    const receipt = `pdf_${resourceId.slice(0, 18)}_${Date.now().toString(36)}`.slice(0, 40);
    const authHeader = Buffer.from(`${cfg.razorpayKeyId}:${cfg.razorpayKeySecret}`).toString('base64');

    try {
      const rpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            resourceId,
            userId,
            title: title.slice(0, 120),
          },
        }),
      });
      const rpData = (await rpRes.json().catch(() => ({}))) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string };
      };
      if (!rpRes.ok || !rpData.id) {
        return res.status(502).json({
          error: rpData?.error?.description || 'Failed to create payment order. Please try again.',
        });
      }
      return res.json({
        orderId: rpData.id,
        amount: rpData.amount ?? amountPaise,
        amountInr: priceInr,
        currency: rpData.currency || 'INR',
        keyId: cfg.razorpayKeyId,
        title,
      });
    } catch {
      return res.status(502).json({ error: 'Unable to reach payment gateway. Please try again shortly.' });
    }
  });

  app.post('/api/pdf-store/verify-payment', (req: Request, res: Response) => {
    const cfg = getPdfStoreEnvConfig();
    if (!cfg.razorpayEnabled) {
      return res.status(503).json({ error: 'Payment gateway is not configured on this server.' });
    }

    const orderId = cleanText(req.body?.orderId, 128);
    const paymentId = cleanText(req.body?.paymentId, 128);
    const signature = cleanText(req.body?.signature, 256);
    const resourceId = cleanText(req.body?.resourceId, 128);
    const userId = cleanText(req.body?.userId, 128);

    if (!orderId || !paymentId || !signature || !SAFE_RESOURCE_ID_RE.test(resourceId) || !userId) {
      return res.status(400).json({ error: 'Missing required payment verification fields.' });
    }

    const expectedSignature = crypto
      .createHmac('sha256', cfg.razorpayKeySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    if (!timingSafeEqualHex(signature, expectedSignature)) {
      return res.status(400).json({ error: 'Payment signature verification failed.' });
    }

    const receiptToken = signPdfReceiptToken(
      { resourceId, userId, orderId, paymentId, issuedAt: Date.now() },
      cfg.razorpayKeySecret
    );

    return res.json({
      verified: true,
      orderId,
      paymentId,
      resourceId,
      receiptToken,
    });
  });

  app.post('/api/pdf-store/verify-receipt', (req: Request, res: Response) => {
    const cfg = getPdfStoreEnvConfig();
    if (!cfg.razorpayEnabled) {
      return res.json({ valid: false });
    }
    const receiptToken = cleanText(req.body?.receiptToken, 2000);
    const resourceId = cleanText(req.body?.resourceId, 128);
    const userId = cleanText(req.body?.userId, 128);
    const verified = verifyPdfReceiptToken(receiptToken, cfg.razorpayKeySecret);
    if (!verified || verified.resourceId !== resourceId || verified.userId !== userId) {
      return res.json({ valid: false });
    }
    return res.json({ valid: true, orderId: verified.orderId, paymentId: verified.paymentId });
  });

  // Mount Vite middleware in development, or serve built dist static files in production
  if (process.env.NODE_ENV !== 'production') {
    if (process.env.DISABLE_HMR === undefined) {
      process.env.DISABLE_HMR = 'true';
    }
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : undefined,
        watch: hmrDisabled ? null : undefined,
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', async (_req: Request, res: Response, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed?.code) return next();
          const safeCode = transformed.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR disabled in preview: WebSocket connect skipped */'
            )
            .replace(
              /throw new SendBeforeConnectError\([^)]*\);/g,
              'return;'
            );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          return res.send(safeCode);
        } catch (err) {
          return next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('version.json') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('index.html')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          }
        }
      })
    );
    app.use((_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ExamQuestHub server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
