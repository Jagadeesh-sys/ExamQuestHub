import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  Send,
  Square,
  Loader2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  RotateCcw,
  GitCompare,
  Layers,
  CalendarDays,
  GraduationCap,
  Copy,
  Check,
  RotateCw,
  ArrowLeft,
  X,
  History,
  User,
  Plus,
  Mic,
  MicOff,
  BookOpen,
  MessageCircleQuestion,
  ClipboardCheck,
  FileText,
  Lightbulb,
  BarChart3,
  Target,
  MessageSquare,
  ArrowUpRight,
  Trash2,
  SlidersHorizontal,
  LogIn,
  LogOut,
  Newspaper,
  Award,
  Flame,
} from 'lucide-react';
import AIModelSelector, { useAIModelCatalog } from '../components/AIModelSelector.jsx';
import AISpeakButton from '../components/AISpeakButton.jsx';
import AIMarkdownMessage from '../components/AIMarkdownMessage.jsx';
import AIMockTestCard from '../components/AIMockTestCard.jsx';
import AIMockConfigModal from '../components/AIMockConfigModal.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import {
  isMockTestGenerationIntent,
  parseNaturalLanguageMockRequest,
} from '../../shared/mockTestNlu.js';
import {
  saveAIMockTest,
  getAIMockTestById,
  getWeakTopicProfile,
  getCustomExamHierarchyFromStorage,
} from '../services/aiMockTestService.js';
import {
  getSavedPreferredModel,
  savePreferredModel,
  streamStudyTutorChat,
  parseAIMockRequest,
  streamGenerateAIMockTest,
  requestTopicMicroQuiz,
  requestFlashcardDeck,
  requestSmartStudyPlan,
  compareModelsOnPrompt,
} from '../services/aiEducationService.js';

const EXAM_TRACKS = [
  'All Govt Exams (SSC, RRB, APPSC)',
  'SSC CGL / CHSL / MTS',
  'RRB NTPC & Group D',
  'RRB Station Master 2026',
  'APPSC Group 2',
];

const TRY_ASKING_PROMPTS = [
  'Create RRB NTPC CBT 1 mock test.',
  'Generate SSC CGL Tier 1 full-length mock test.',
  'Give me 30 important expected questions for SSC CHSL.',
  'Create a mock test based on my weak topics.',
];

const QUICK_TOPIC_HINTS = {
  pyq: ['RRB NTPC CBT 1', 'SSC CGL Tier 1', 'APPSC Group 2 Screening', 'RRB Group D'],
  expected: ['SSC CHSL', 'RRB NTPC CBT 2 Graduate', 'TGPSC Group 2', 'ISRO Computer Science'],
  explain: ['Fundamental Rights', 'Time & Work', 'Newton’s Laws', 'Syllogism'],
  solve: ['Train speed MCQ', 'Simple vs Compound Interest', 'Blood Relations puzzle'],
  summarize: ['Indian National Movement', 'Union Budget Highlights', 'Mensuration Formulas'],
  facts: ['Constitutional Amendments', 'Vitamins & Diseases', 'Important Passes in India'],
};

const COMPARE_STARTERS = [
  'Upstream vs Downstream boats shortcut',
  '42nd vs 44th Constitutional Amendments comparison',
  'Simple vs Compound Interest 2-year difference trick',
];

const CHAT_HISTORY_KEY = 'eqh_ai_tutor_history_v1';
const USER_NAME_KEY = 'eqh_ai_tutor_display_name';
const AI_TUTOR_ICON_URL = '/assets/aistudio/be5adc4b28823e5b74b7a7f5c219df21d8ed0d00b920db3391c4ae186c71fbea_f6553622.png';

function loadSavedChats() {
  try {
    const raw = window.localStorage.getItem(CHAT_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedChats(sessions) {
  try {
    window.localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(sessions.slice(0, 25)));
  } catch {
    // ignore storage quota failure
  }
}

export default function AITutorPage() {
  const { language: appLanguage } = useLanguage();
  const { currentUser, loginUserWithGoogle, logoutUser, isFirebaseConfigured, authError, setAuthError } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTopic = searchParams.get('topic') || '';
  const initialMockPrompt = searchParams.get('mockPrompt') || '';

  const modelCatalog = useAIModelCatalog();
  const [selectedModel, setSelectedModel] = useState(() => getSavedPreferredModel());
  const [activeTab, setActiveTab] = useState(initialTopic ? 'practice' : 'chat');
  const [examGoal, setExamGoal] = useState(EXAM_TRACKS[0]);
  const [lang, setLang] = useState(appLanguage === 'te' ? 'te' : 'en');

  // History / Profile drawers & popovers
  const [historyOpen, setHistoryOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [savedChats, setSavedChats] = useState(() => loadSavedChats());
  const [activeSessionId, setActiveSessionId] = useState(null);

  // AI Mock Configurator Modal & Staged Generation State
  const [mockConfigOpen, setMockConfigOpen] = useState(false);
  const [customizeBlueprint, setCustomizeBlueprint] = useState(null);
  const [mockGenerating, setMockGenerating] = useState(false);
  const mockAbortRef = useRef(null);
  const mockAutoTriggeredRef = useRef(false);

  // Study display name
  const [customName, setCustomName] = useState(() => {
    try {
      return window.localStorage.getItem(USER_NAME_KEY) || '';
    } catch {
      return '';
    }
  });
  const [nameDraft, setNameDraft] = useState(customName);

  // Chat state (SSE streaming)
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [activePromptKind, setActivePromptKind] = useState('');
  const [chatStreaming, setChatStreaming] = useState(false);
  const [chatError, setChatError] = useState('');
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [logoError, setLogoError] = useState(false);

  // Voice dictation
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const recognitionRef = useRef(null);

  const chatAbortRef = useRef(null);
  const chatEndRef = useRef(null);
  const textareaRef = useRef(null);

  // Compare state
  const [comparePrompt, setComparePrompt] = useState('');
  const [modelA, setModelA] = useState('gemini-3.5-flash-lite');
  const [modelB, setModelB] = useState('gemini-4-hydrogen');
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState('');
  const [compareResult, setCompareResult] = useState(null);

  // Practice (3-MCQ Drill & 5 Flashcards)
  const [practiceSubMode, setPracticeSubMode] = useState('mcq');
  const [quizTopic, setQuizTopic] = useState(initialTopic || 'Percentage & Profit Loss');
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState('');
  const [quizData, setQuizData] = useState(null);
  const [quizModelInfo, setQuizModelInfo] = useState('');
  const [quizAnswers, setQuizAnswers] = useState({});
  const [deckData, setDeckData] = useState(null);
  const [deckModelInfo, setDeckModelInfo] = useState('');
  const [flippedCards, setFlippedCards] = useState({});

  // Roadmap state
  const [planDays, setPlanDays] = useState(7);
  const [planHours, setPlanHours] = useState(3);
  const [weakAreas, setWeakAreas] = useState('Mensuration, Syllogism & Current Affairs');
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState('');
  const [planData, setPlanData] = useState(null);
  const [planModelInfo, setPlanModelInfo] = useState('');

  const greetingName =
    customName.trim() ||
    currentUser?.displayName?.trim()?.split(/\s+/)[0] ||
    'Aspirant';

  useEffect(() => {
    if (chatEndRef.current && messages.length > 0) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length, chatStreaming, mockGenerating]);

  useEffect(() => {
    return () => {
      if (chatAbortRef.current) chatAbortRef.current.abort();
      if (mockAbortRef.current) mockAbortRef.current.abort();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore cleanup failure
        }
      }
    };
  }, []);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  }, [input]);

  // Save completed conversations into local history (compact mock summary to protect quota)
  useEffect(() => {
    if (chatStreaming || mockGenerating || messages.length === 0) return;
    const hasCompletedReply = messages.some(
      (m) => m.role === 'model' && (m.text || m.mockTest) && !m.isStreaming && !m.isMockProgress
    );
    if (!hasCompletedReply) return;

    const firstUser = messages.find((m) => m.role === 'user')?.text || 'AI Study Session';
    const sessionId = activeSessionId || `chat-${Date.now()}`;
    if (!activeSessionId) {
      setActiveSessionId(sessionId);
    }

    const updatedRecord = {
      id: sessionId,
      title: firstUser.slice(0, 72),
      examGoal,
      updatedAt: new Date().toISOString(),
      messages: messages
        .filter((m) => m.text || m.mockTest || m.mockTestId)
        .map(({ role, text, modelLabel, latencyMs, mockTest, mockTestId, blueprint }) => ({
          role,
          text: text || '',
          modelLabel,
          latencyMs,
          mockTestId: mockTest?.id || mockTestId || undefined,
          blueprint: blueprint || undefined,
          mockTestSummary: mockTest
            ? {
                id: mockTest.id,
                title: mockTest.title,
                examId: mockTest.examId,
                examName: mockTest.examName,
                stageId: mockTest.stageId,
                stageName: mockTest.stageName,
                examLevel: mockTest.examLevel,
                verificationStatus: mockTest.verificationStatus,
                difficulty: mockTest.difficulty,
                language: mockTest.language,
                questionsCount: mockTest.questionsCount,
                totalMarks: mockTest.totalMarks,
                negativeMarking: mockTest.negativeMarking,
                timeMinutes: mockTest.timeMinutes,
                sections: mockTest.sections,
                sourceBreakdown: mockTest.sourceBreakdown,
              }
            : undefined,
        })),
    };

    setSavedChats((prev) => {
      const next = [updatedRecord, ...prev.filter((s) => s.id !== sessionId)].slice(0, 25);
      persistSavedChats(next);
      return next;
    });
  }, [messages, chatStreaming, mockGenerating, activeSessionId, examGoal]);

  const handleModelChange = (nextId) => {
    setSelectedModel(nextId);
    savePreferredModel(nextId);
  };

  const activeModelObj =
    modelCatalog.models.find((m) => m.id === selectedModel) || modelCatalog.models[0];

  const handleStopMockGeneration = () => {
    if (mockAbortRef.current) {
      mockAbortRef.current.abort();
      mockAbortRef.current = null;
    }
    setMockGenerating(false);
    setMessages((prev) =>
      prev.map((m) =>
        m.isMockProgress
          ? {
              ...m,
              isMockProgress: false,
              text: m.mockTest ? m.text : 'Mock test generation cancelled. You can adjust your settings or try again anytime.',
            }
          : m
      )
    );
  };

  const handleStopStream = () => {
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    if (mockAbortRef.current) {
      handleStopMockGeneration();
    }
    setChatStreaming(false);
    setMessages((prev) =>
      prev.map((m, idx) => (idx === prev.length - 1 ? { ...m, isStreaming: false } : m))
    );
  };

  const handleNewChat = () => {
    handleStopStream();
    setMessages([]);
    setChatError('');
    setActiveSessionId(null);
    setActivePromptKind('');
    setActiveTab('chat');
    setPlusMenuOpen(false);
  };

  const handleGoBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const startMockGeneration = async (blueprint, customMessagesHistory = null) => {
    if (mockGenerating || chatStreaming) return;
    setActiveTab('chat');
    setPlusMenuOpen(false);
    setMockConfigOpen(false);
    setChatError('');

    if (mockAbortRef.current) mockAbortRef.current.abort();
    const controller = new AbortController();
    mockAbortRef.current = controller;

    const userPromptLabel =
      blueprint?.originalPrompt ||
      `Generate ${blueprint?.questionCount || 25} questions for ${blueprint?.examName || 'Competitive Exam'} (${blueprint?.stageName || 'Mock Test'})`;

    const baseMessages = customMessagesHistory || [
      ...messages,
      { role: 'user', text: userPromptLabel },
    ];

    const progressPlaceholder = {
      role: 'model',
      text: '',
      isMockProgress: true,
      mockProgress: {
        stage: 'understanding',
        percent: 8,
        message: `Preparing ${blueprint?.examName || 'Competitive Exam'} pattern (${blueprint?.questionCount || 25} Qs)...`,
      },
      modelLabel: activeModelObj?.shortLabel || 'AI Exam Engine',
    };

    setMessages([...baseMessages, progressPlaceholder]);
    setMockGenerating(true);

    try {
      const customHierarchy = getCustomExamHierarchyFromStorage();
      const weakTopics = await getWeakTopicProfile(blueprint?.examId);

      const pkg = await streamGenerateAIMockTest({
        blueprint,
        examGoal,
        language: blueprint?.language || (lang === 'te' ? 'te' : 'en'),
        customHierarchy,
        weakTopics,
        model: selectedModel,
        signal: controller.signal,
        onProgress: (evt) => {
          setMessages((prev) =>
            prev.map((m, idx) =>
              idx === prev.length - 1 && m.isMockProgress
                ? {
                    ...m,
                    mockProgress: {
                      stage: evt.stage || 'generating_batch',
                      percent: Number(evt.percent || 15),
                      message: evt.message || 'Generating exam-grade questions...',
                      batch: evt.batch,
                      totalBatches: evt.totalBatches,
                    },
                  }
                : m
            )
          );
        },
      });

      await saveAIMockTest(pkg);

      const summaryNote =
        `Prepared **${pkg.title}** (${pkg.questionsCount} questions · ${pkg.totalMarks} marks · ${pkg.timeMinutes} min).` +
        (pkg.sourceBreakdown?.VERIFIED_PYQ
          ? ` Includes **${pkg.sourceBreakdown.VERIFIED_PYQ} Verified PYQs** from our official archive.`
          : '');

      setMessages((prev) =>
        prev.map((m, idx) =>
          idx === prev.length - 1
            ? {
                role: 'model',
                text: summaryNote,
                isMockProgress: false,
                mockTest: pkg,
                mockTestId: pkg.id,
                blueprint,
                modelLabel: pkg.modelUsed || activeModelObj?.shortLabel || 'AI Exam Engine',
                latencyMs: pkg.latencyMs,
              }
            : m
        )
      );
    } catch (err) {
      if (err?.name !== 'AbortError') {
        const message = err?.message || 'Unable to generate the mock test right now.';
        setChatError(message);
        setMessages((prev) =>
          prev.map((m, idx) =>
            idx === prev.length - 1 && m.isMockProgress
              ? {
                  role: 'model',
                  text: `Mock test generation paused: ${message}`,
                  isMockProgress: false,
                }
              : m
          )
        );
      }
    } finally {
      setMockGenerating(false);
      mockAbortRef.current = null;
    }
  };

  const handleSendMessage = async (promptOverride = '', historyOverride = null) => {
    const text = (promptOverride || input).trim();
    if (!text || chatStreaming || mockGenerating) return;

    setActiveTab('chat');
    setPlusMenuOpen(false);
    setActivePromptKind('');

    const priorMessages = historyOverride || messages;

    // 1. Check if prompt requests creating a Mock Test / Question Set / PYQ Mix
    if (isMockTestGenerationIntent(text)) {
      if (!promptOverride) setInput('');
      setChatError('');

      const analyzingHistory = [
        ...priorMessages,
        { role: 'user', text },
      ];
      setMessages([
        ...analyzingHistory,
        {
          role: 'model',
          text: '',
          isMockProgress: true,
          mockProgress: {
            stage: 'understanding',
            percent: 6,
            message: 'Identifying examination, stage, syllabus pattern & marking rules...',
          },
          modelLabel: 'AI Exam Engine',
        },
      ]);
      setMockGenerating(true);

      let parsedBlueprint = null;
      try {
        const customHierarchy = getCustomExamHierarchyFromStorage();
        const weakTopics = await getWeakTopicProfile();
        try {
          const resp = await parseAIMockRequest({
            prompt: text,
            examGoal,
            preferredLanguage: lang === 'te' ? 'te' : undefined,
            customHierarchy,
            weakTopics,
          });
          parsedBlueprint = resp?.parsed;
        } catch {
          parsedBlueprint = parseNaturalLanguageMockRequest(text, {
            examGoal,
            preferredLanguage: lang === 'te' ? 'te' : undefined,
            customHierarchy,
            weakTopics,
          });
        }

        if (parsedBlueprint?.needsClarification && parsedBlueprint.ambiguities?.length > 0) {
          setMockGenerating(false);
          setMessages([
            ...analyzingHistory,
            {
              role: 'model',
              text: 'Please choose an exact examination stage so I apply the verified official syllabus and marking scheme:',
              clarification: {
                parsedBlueprint,
                ambiguities: parsedBlueprint.ambiguities,
              },
              modelLabel: 'AI Exam Engine',
            },
          ]);
          return;
        }

        setMockGenerating(false);
        await startMockGeneration(parsedBlueprint, analyzingHistory);
        return;
      } catch (err) {
        setMockGenerating(false);
        setChatError(err?.message || 'Unable to understand mock request.');
        setMessages(analyzingHistory);
        return;
      }
    }

    // 2. Standard AI Tutor SSE Chat
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
    }
    const controller = new AbortController();
    chatAbortRef.current = controller;

    const nextHistory = [
      ...priorMessages,
      { role: 'user', text },
      { role: 'model', text: '', isStreaming: true, modelLabel: activeModelObj?.shortLabel || 'AI' },
    ];
    setMessages(nextHistory);
    if (!promptOverride) setInput('');
    setChatStreaming(true);
    setChatError('');

    try {
      await streamStudyTutorChat({
        messages: priorMessages.map(({ role, text: t }) => ({ role, text: t || '' })),
        prompt: text,
        examGoal,
        language: lang,
        model: selectedModel,
        signal: controller.signal,
        onMeta: (meta) => {
          setMessages((prev) =>
            prev.map((m, idx) =>
              idx === prev.length - 1
                ? { ...m, modelLabel: meta.modelLabel || meta.modelId || m.modelLabel }
                : m
            )
          );
        },
        onReset: () => {
          setMessages((prev) =>
            prev.map((m, idx) =>
              idx === prev.length - 1 ? { ...m, text: '', isStreaming: true } : m
            )
          );
        },
        onDelta: (_chunk, accumulated) => {
          setMessages((prev) =>
            prev.map((m, idx) =>
              idx === prev.length - 1 ? { ...m, text: accumulated, isStreaming: true } : m
            )
          );
        },
        onDone: (doneMeta, finalText) => {
          setMessages((prev) =>
            prev.map((m, idx) =>
              idx === prev.length - 1
                ? {
                    ...m,
                    text: finalText || m.text,
                    modelLabel: doneMeta.modelLabel || m.modelLabel,
                    latencyMs: doneMeta.latencyMs,
                    isStreaming: false,
                  }
                : m
            )
          );
        },
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setChatError(err?.message || 'Unable to reach AI right now.');
        setMessages((prev) =>
          prev.filter((m, idx) => !(idx === prev.length - 1 && m.role === 'model' && !m.text))
        );
      }
    } finally {
      setChatStreaming(false);
      setMessages((prev) =>
        prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m))
      );
      chatAbortRef.current = null;
    }
  };

  const handleResolveClarification = (msgIndex, ambiguity, option) => {
    if (mockGenerating || chatStreaming) return;
    const baseBlueprint = messages[msgIndex]?.clarification?.parsedBlueprint || {};
    const customHierarchy = getCustomExamHierarchyFromStorage();

    // Build prompt or merged blueprint from picked option
    const updatedPrompt = `${baseBlueprint.originalPrompt || ''} (${option.label})`.trim();
    const resolved = parseNaturalLanguageMockRequest(updatedPrompt, {
      examGoal: option.label,
      preferredLanguage: baseBlueprint.language || (lang === 'te' ? 'te' : undefined),
      customHierarchy,
      weakTopics: baseBlueprint.weakTopics || [],
    });

    const finalBlueprint = {
      ...resolved,
      examId: option.examId || resolved.examId,
      stageId: option.stageId || resolved.stageId,
      needsClarification: false,
      ambiguities: [],
      questionCount: baseBlueprint.questionCount || resolved.questionCount,
      difficulty: baseBlueprint.difficulty || resolved.difficulty,
      language: baseBlueprint.language || resolved.language,
      mockType: baseBlueprint.mockType || resolved.mockType,
      originalPrompt: updatedPrompt,
    };

    const historyUpToPrompt = messages.slice(0, msgIndex);
    startMockGeneration(finalBlueprint, historyUpToPrompt);
  };

  const handleRegenerateLast = () => {
    if (chatStreaming || messages.length < 2) return;
    const lastUserIdx = [...messages].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const targetIdx = messages.length - 1 - lastUserIdx;
    const lastPrompt = messages[targetIdx].text;
    const trimmedHistory = messages.slice(0, targetIdx);
    handleSendMessage(lastPrompt, trimmedHistory);
  };

  const handleCopyText = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(idx);
      setTimeout(() => setCopiedIndex(null), 1600);
    } catch {
      // clipboard blocked silently
    }
  };

  const handlePrefillPrompt = (prefix, kind) => {
    setActiveTab('chat');
    setActivePromptKind(kind);
    setInput(prefix);
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const len = prefix.length;
        textareaRef.current.setSelectionRange(len, len);
      }
    }, 30);
  };

  const handleToggleVoice = () => {
    setVoiceNote('');
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop failure
      }
      setListening(false);
      return;
    }

    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (!SpeechRecognition) {
      setVoiceNote('Voice dictation is not supported in this browser. Please type your doubt.');
      return;
    }

    try {
      const rec = new SpeechRecognition();
      rec.lang = lang === 'te' ? 'te-IN' : 'en-IN';
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInput(transcript.trim());
      };

      rec.onerror = () => {
        setListening(false);
        setVoiceNote('Could not capture microphone audio. Please check mic permissions.');
      };

      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setVoiceNote('Microphone unavailable.');
    }
  };

  const handleCompareSubmit = async (promptOverride = '') => {
    const text = (promptOverride || comparePrompt).trim();
    if (!text || compareLoading) return;
    if (promptOverride) setComparePrompt(promptOverride);

    setCompareLoading(true);
    setCompareError('');
    setCompareResult(null);

    try {
      const res = await compareModelsOnPrompt({
        prompt: text,
        modelA,
        modelB,
        examGoal,
        language: lang,
      });
      setCompareResult(res);
    } catch (err) {
      setCompareError(err?.message || 'Unable to compare models right now.');
    } finally {
      setCompareLoading(false);
    }
  };

  const handleGeneratePractice = async (topicOverride = '', modeOverride = practiceSubMode) => {
    const targetTopic = (topicOverride || quizTopic).trim();
    if (!targetTopic || quizLoading) return;

    setQuizLoading(true);
    setQuizError('');

    try {
      if (modeOverride === 'flashcards') {
        setFlippedCards({});
        const res = await requestFlashcardDeck({
          topic: targetTopic,
          examGoal,
          language: lang,
          model: selectedModel,
        });
        setDeckData(res.deck);
        setDeckModelInfo(res.modelLabel || res.model || '');
      } else {
        setQuizAnswers({});
        const res = await requestTopicMicroQuiz({
          topic: targetTopic,
          examGoal,
          language: lang,
          model: selectedModel,
        });
        setQuizData(res.quiz);
        setQuizModelInfo(res.modelLabel || res.model || '');
      }
    } catch (err) {
      setQuizError(err?.message || 'Unable to generate practice material right now.');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleGenerateStudyPlan = async () => {
    if (planLoading) return;
    setPlanLoading(true);
    setPlanError('');

    try {
      const res = await requestSmartStudyPlan({
        examGoal,
        days: planDays,
        hoursPerDay: planHours,
        weakAreas,
        language: lang,
        model: selectedModel,
      });
      setPlanData(res.plan);
      setPlanModelInfo(res.modelLabel || res.model || '');
    } catch (err) {
      setPlanError(err?.message || 'Unable to create your study roadmap right now.');
    } finally {
      setPlanLoading(false);
    }
  };

  useEffect(() => {
    if (initialTopic) {
      handleGeneratePractice(initialTopic, 'mcq');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTopic]);

  useEffect(() => {
    if (initialMockPrompt && !mockAutoTriggeredRef.current) {
      mockAutoTriggeredRef.current = true;
      handleSendMessage(initialMockPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMockPrompt]);

  const handleSaveName = (e) => {
    e.preventDefault();
    const cleaned = nameDraft.trim();
    setCustomName(cleaned);
    try {
      if (cleaned) window.localStorage.setItem(USER_NAME_KEY, cleaned);
      else window.localStorage.removeItem(USER_NAME_KEY);
    } catch {
      // ignore storage error
    }
  };

  const handleLoadChatSession = async (session) => {
    handleStopStream();
    const hydrated = await Promise.all(
      (session.messages || []).map(async (m) => {
        if (m.mockTestId) {
          const full = await getAIMockTestById(m.mockTestId);
          return { ...m, mockTest: full || m.mockTestSummary || null };
        }
        return m;
      })
    );
    setMessages(hydrated);
    setActiveSessionId(session.id);
    if (session.examGoal) setExamGoal(session.examGoal);
    setActiveTab('chat');
    setHistoryOpen(false);
  };

  const handleDeleteChatSession = (e, sessionId) => {
    e.stopPropagation();
    setSavedChats((prev) => {
      const next = prev.filter((s) => s.id !== sessionId);
      persistSavedChats(next);
      return next;
    });
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
    }
  };

  const quizScore = quizData?.questions
    ? quizData.questions.reduce((acc, q, idx) => (quizAnswers[idx] === q.correctIndex ? acc + 1 : acc), 0)
    : 0;

  const isWelcomeState = activeTab === 'chat' && messages.length === 0;

  return (
    <div className="flex-1 flex flex-col w-full relative bg-white text-[#0F172A] overflow-x-hidden">
      {/* Edge-to-edge AI Tutor Utility Bar */}
      <div className="w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-xs sticky top-0 z-20">
        <div className="flex items-center justify-between gap-2 w-full px-3 sm:px-6 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleGoBack}
              aria-label="Go back"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#D4E1F5] bg-white/90 hover:bg-white text-xs font-semibold text-[#1E3A8A] shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0 active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] px-2 whitespace-nowrap">
              <img
                src={AI_TUTOR_ICON_URL}
                alt="AI Tutor"
                className="w-5 h-5 object-contain shrink-0 rounded-md"
              />
              <span>AI Tutor</span>
            </span>
          </div>

          {/* Desktop mode switcher */}
          <nav className="hidden md:flex items-center gap-1 bg-white/85 border border-[#DCE6F5] p-1 rounded-full shadow-2xs">
            {[
              { id: 'chat', label: 'Chat' },
              { id: 'compare', label: 'Compare' },
              { id: 'practice', label: 'Practice' },
              { id: 'plan', label: 'Study Plan' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-[#2563EB] text-white shadow-2xs'
                    : 'text-[#334155] hover:text-[#2563EB]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            {(messages.length > 0 || activeTab !== 'chat') && (
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex items-center gap-1 px-3 h-9 rounded-full border border-[#D4E1F5] bg-white/90 hover:bg-white text-xs font-semibold text-[#1E3A8A] transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New Chat</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              aria-label="Open saved AI Tutor history"
              title="Chat History"
              className="w-9 h-9 rounded-full border border-[#D4E1F5] bg-white/90 hover:bg-white flex items-center justify-center text-[#1E293B] shadow-2xs transition-colors cursor-pointer"
            >
              <History className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setNameDraft(customName || currentUser?.displayName?.split(/\s+/)[0] || '');
                setProfileOpen(true);
              }}
              aria-label="Tutor preferences and account"
              title="Preferences & Account"
              className="w-9 h-9 rounded-full border border-[#D4E1F5] bg-white/90 hover:bg-white flex items-center justify-center text-[#2563EB] shadow-2xs transition-colors cursor-pointer overflow-hidden"
            >
              {currentUser?.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={greetingName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Full-Screen Main Content Area */}
      <main className={`relative z-10 flex-1 flex flex-col w-full px-3 sm:px-6 pt-3 sm:pt-4 ${activeTab === 'chat' ? 'pb-28' : 'pb-8'}`}>
        {/* Compact Mode Pill Strip when inside non-chat tabs on mobile */}
        {activeTab !== 'chat' && (
          <div className="md:hidden flex items-center justify-between gap-1.5 bg-[#F8FAFC] border border-[#DCE6F5] p-1 rounded-full mb-4 max-w-4xl w-full mx-auto overflow-x-auto">
            {[
              { id: 'chat', label: 'Chat', icon: GraduationCap },
              { id: 'compare', label: 'Compare', icon: GitCompare },
              { id: 'practice', label: 'Practice', icon: Layers },
              { id: 'plan', label: 'Plan', icon: CalendarDays },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:text-[#2563EB]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* TAB 1A: WELCOME SCREEN */}
        {isWelcomeState && (
          <div className="flex-1 flex flex-col justify-center w-full max-w-4xl mx-auto space-y-5 sm:space-y-6 py-2 sm:py-4">
            {/* Hero Emblem + Greeting */}
            <div className="flex flex-col items-center text-center space-y-2.5">
              <div className="relative flex items-center justify-center">
                {/* Left radiating rays */}
                <svg
                  width="32"
                  height="42"
                  viewBox="0 0 32 42"
                  fill="none"
                  className="text-[#60A5FA] mr-2"
                  aria-hidden="true"
                >
                  <path d="M26 10L12 4" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
                  <path d="M24 21L6 21" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
                  <path d="M26 32L12 38" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
                </svg>

                <div className="w-16 h-16 sm:w-[76px] sm:h-[76px] rounded-[20px] bg-white shadow-[0_12px_28px_rgba(37,99,235,0.16)] flex items-center justify-center p-1.5 border border-[#DCE6F5]">
                  {!logoError ? (
                    <img
                      src={AI_TUTOR_ICON_URL}
                      alt="ExamQuestHub AI Emblem"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoError(true)}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <GraduationCap className="w-9 h-9 text-[#2563EB]" />
                  )}
                </div>

                {/* Right radiating rays */}
                <svg
                  width="32"
                  height="42"
                  viewBox="0 0 32 42"
                  fill="none"
                  className="text-[#60A5FA] ml-2"
                  aria-hidden="true"
                >
                  <path d="M6 10L20 4" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
                  <path d="M8 21L26 21" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
                  <path d="M6 32L20 38" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
                </svg>
              </div>

              <div className="space-y-1">
                <h1 className="font-heading font-extrabold text-[26px] sm:text-4xl tracking-tight text-[#0F172A] leading-tight">
                  Hello, <span className="text-[#2563EB]">{greetingName}</span>{' '}
                  <span aria-hidden="true" className="inline-block">👋</span>
                </h1>
                <p className="text-sm sm:text-base font-medium text-[#475569]">
                  Your AI Tutor for Competitive Exams
                </p>
              </div>

              {/* Compact Segmented Quick-Mode Bar matching mockup */}
              <div className="w-full max-w-xl bg-white/85 backdrop-blur-xs border border-[#DCE6F5] rounded-full px-2 py-1.5 shadow-[0_4px_14px_rgba(37,99,235,0.05)] flex items-center justify-between overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => handlePrefillPrompt('', 'ask')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11.5px] sm:text-xs font-semibold text-[#1E293B] hover:text-[#2563EB] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Target className="w-3.5 h-3.5 text-[#EF4444]" />
                  <span>Ask Doubts</span>
                </button>
                <span className="h-4 w-px bg-[#DCE6F5] shrink-0" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => handlePrefillPrompt('Explain in detail: ', 'explain')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11.5px] sm:text-xs font-semibold text-[#1E293B] hover:text-[#2563EB] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Learn Concepts</span>
                </button>
                <span className="h-4 w-px bg-[#DCE6F5] shrink-0" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setActiveTab('practice')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11.5px] sm:text-xs font-semibold text-[#1E293B] hover:text-[#2563EB] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-[#4F46E5]" />
                  <span>Practice</span>
                </button>
                <span className="h-4 w-px bg-[#DCE6F5] shrink-0" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setActiveTab('plan')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11.5px] sm:text-xs font-semibold text-[#1E293B] hover:text-[#2563EB] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <CalendarDays className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Study Plan</span>
                </button>
              </div>
            </div>

            {/* 6 Quick Action Cards Grid (AI Mock Engine + Study Modes) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5 w-full max-w-3xl mx-auto">
              <button
                type="button"
                onClick={() => {
                  setCustomizeBlueprint(null);
                  setMockConfigOpen(true);
                }}
                className="group rounded-2xl bg-gradient-to-b from-white to-[#EDF3FF] border border-[#DCE6F6] hover:border-[#2563EB]/55 shadow-[0_6px_18px_rgba(37,99,235,0.08)] hover:shadow-[0_10px_24px_rgba(37,99,235,0.14)] px-3 py-4 flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer min-h-[96px]"
              >
                <Award className="w-6 h-6 text-[#2563EB] group-hover:scale-105 transition-transform" />
                <span className="text-[12.5px] sm:text-[13px] font-bold text-[#0F172A] leading-tight">
                  Generate Mock Test
                </span>
              </button>

              <button
                type="button"
                onClick={() => handlePrefillPrompt('Create a mock test using the last 5 years previous papers for ', 'pyq')}
                className="group rounded-2xl bg-gradient-to-b from-white to-[#EEF2FF] border border-[#DCE6F6] hover:border-[#7C3AED]/45 shadow-[0_6px_18px_rgba(37,99,235,0.06)] hover:shadow-[0_10px_24px_rgba(124,58,237,0.12)] px-3 py-4 flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer min-h-[96px]"
              >
                <FileText className="w-6 h-6 text-[#7C3AED] group-hover:scale-105 transition-transform" />
                <span className="text-[12.5px] sm:text-[13px] font-bold text-[#0F172A] leading-tight">
                  Previous Year Questions
                </span>
              </button>

              <button
                type="button"
                onClick={() => handlePrefillPrompt('Give me 30 important expected questions for ', 'expected')}
                className="group rounded-2xl bg-gradient-to-b from-white to-[#EEF2FF] border border-[#DCE6F6] hover:border-[#4F46E5]/45 shadow-[0_6px_18px_rgba(37,99,235,0.06)] hover:shadow-[0_10px_24px_rgba(79,70,229,0.12)] px-3 py-4 flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer min-h-[96px]"
              >
                <Flame className="w-6 h-6 text-[#4F46E5] group-hover:scale-105 transition-transform" />
                <span className="text-[12.5px] sm:text-[13px] font-bold text-[#0F172A] leading-tight">
                  Important Expected Questions
                </span>
              </button>

              <button
                type="button"
                onClick={() => handlePrefillPrompt('Explain in detail: ', 'explain')}
                className="group rounded-2xl bg-gradient-to-b from-white to-[#EDF3FF] border border-[#DCE6F6] hover:border-[#2563EB]/45 shadow-[0_6px_18px_rgba(37,99,235,0.06)] hover:shadow-[0_10px_24px_rgba(37,99,235,0.12)] px-3 py-4 flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer min-h-[96px]"
              >
                <BookOpen className="w-6 h-6 text-[#2563EB] group-hover:scale-105 transition-transform" />
                <span className="text-[12.5px] sm:text-[13px] font-bold text-[#0F172A] leading-tight">
                  Explain a Topic
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSendMessage('Create a 15-question Daily Current Affairs mock quiz.')}
                className="group rounded-2xl bg-gradient-to-b from-white to-[#EEF2FF] border border-[#DCE6F6] hover:border-[#0EA5E9]/45 shadow-[0_6px_18px_rgba(37,99,235,0.06)] hover:shadow-[0_10px_24px_rgba(14,165,233,0.12)] px-3 py-4 flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer min-h-[96px]"
              >
                <Newspaper className="w-6 h-6 text-[#0284C7] group-hover:scale-105 transition-transform" />
                <span className="text-[12.5px] sm:text-[13px] font-bold text-[#0F172A] leading-tight">
                  Daily Current Affairs Quiz
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSendMessage('Create a mock test based on my weak topics.')}
                className="group rounded-2xl bg-gradient-to-b from-white to-[#EEF2FF] border border-[#DCE6F6] hover:border-[#6D28D9]/45 shadow-[0_6px_18px_rgba(37,99,235,0.06)] hover:shadow-[0_10px_24px_rgba(109,40,217,0.12)] px-3 py-4 flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer min-h-[96px]"
              >
                <Target className="w-6 h-6 text-[#6D28D9] group-hover:scale-105 transition-transform" />
                <span className="text-[12.5px] sm:text-[13px] font-bold text-[#0F172A] leading-tight">
                  Practice Weak Topics
                </span>
              </button>
            </div>

            {/* Try asking list matching mockup */}
            <div className="w-full max-w-3xl mx-auto space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-2 px-1">
                <h2 className="font-heading font-bold text-base sm:text-lg text-[#0F172A] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#2563EB] fill-[#2563EB]/20" />
                  <span>Try asking</span>
                </h2>
                <span className="text-[11px] font-medium text-[#64748B]">
                  {activeModelObj?.shortLabel || 'Auto AI'} · {lang === 'te' ? 'తెలుగు' : 'EN'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {TRY_ASKING_PROMPTS.map((promptText, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSendMessage(promptText)}
                    className="w-full text-left rounded-full bg-white/95 hover:bg-[#F1F6FF] border border-[#DCE6F5] hover:border-[#2563EB]/45 shadow-[0_2px_10px_rgba(15,23,42,0.03)] px-4 py-3 flex items-center justify-between gap-3 transition-all cursor-pointer min-h-[46px]"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <MessageSquare className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                      <span className="text-[13px] sm:text-[13.5px] font-medium text-[#1E293B] truncate">
                        {promptText}
                      </span>
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-[#2563EB] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 1B: STREAMING CHAT CONVERSATION */}
        {activeTab === 'chat' && messages.length > 0 && (
          <div className="flex-1 w-full max-w-4xl mx-auto py-1 sm:py-2 space-y-6">
            {messages.map((msg, idx) => (
              <div key={idx}>
                {msg.role === 'user' ? (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white px-4 py-2.5 text-[13.5px] sm:text-sm leading-relaxed shadow-xs">
                      {msg.text}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-white border border-[#DCE6F5] flex items-center justify-center shrink-0 mt-0.5 p-0.5 shadow-2xs overflow-hidden">
                      {!logoError ? (
                        <img
                          src={AI_TUTOR_ICON_URL}
                          alt="AI"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Sparkles className="w-4 h-4 text-[#2563EB]" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-3">
                      {msg.isMockProgress ? (
                        <div className="rounded-2xl border border-[#C7DAFA] bg-[#F5F9FF] p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#12345A]">
                              <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                              <span>{msg.mockProgress?.message || 'Generating AI Mock Test...'}</span>
                            </div>
                            <span className="text-xs font-extrabold text-[#2563EB] tabular-nums">
                              {msg.mockProgress?.percent || 10}%
                            </span>
                          </div>

                          <div className="w-full h-2 rounded-full bg-[#DCE6F5] overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] transition-all duration-300"
                              style={{ width: `${Math.min(100, Math.max(5, msg.mockProgress?.percent || 10))}%` }}
                            />
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>
                              Validating PYQs, official section quotas & answer keys
                            </span>
                            <button
                              type="button"
                              onClick={handleStopMockGeneration}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer"
                            >
                              <Square className="w-3 h-3 fill-rose-600" />
                              <span>Cancel</span>
                            </button>
                          </div>
                        </div>
                      ) : msg.isStreaming && !msg.text ? (
                        <div className="flex items-center gap-2 py-1.5 text-xs text-slate-500">
                          <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                          <span>Preparing detailed explanation...</span>
                        </div>
                      ) : (
                        msg.text && (
                          <AIMarkdownMessage
                            text={msg.text}
                            isStreaming={Boolean(msg.isStreaming)}
                            className={lang === 'te' ? 'telugu-text' : ''}
                          />
                        )
                      )}

                      {/* Inline Clarification Selector when stage/exam is ambiguous */}
                      {msg.clarification && Array.isArray(msg.clarification.ambiguities) && (
                        <div className="space-y-3 rounded-2xl border border-[#DCE6F5] bg-[#F8FAFF] p-3.5">
                          {msg.clarification.ambiguities.map((amb, ambIdx) => (
                            <div key={ambIdx} className="space-y-2">
                              <p className="text-xs font-bold text-[#12345A]">{amb.question}</p>
                              <div className="flex flex-wrap gap-2">
                                {(amb.options || []).map((opt) => (
                                  <button
                                    key={opt.id || opt.label}
                                    type="button"
                                    disabled={mockGenerating}
                                    onClick={() => handleResolveClarification(idx, amb, opt)}
                                    className="px-3.5 py-2 rounded-xl border border-[#C7DAFA] bg-white hover:bg-[#EFF5FF] hover:border-[#2563EB] text-xs font-semibold text-[#12345A] transition-colors cursor-pointer min-h-[40px]"
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Embedded Interactive Mock Test Card */}
                      {msg.mockTest && (
                        <AIMockTestCard
                          mockTest={msg.mockTest}
                          disabled={mockGenerating || chatStreaming}
                          onStartTest={(testPkg) => navigate(`/mocks/${testPkg.id}`)}
                          onCustomizeTest={(testPkg) => {
                            setCustomizeBlueprint(
                              msg.blueprint || {
                                examId: testPkg.examId,
                                stageId: testPkg.stageId,
                                mockType: testPkg.mockType,
                                questionCount: testPkg.questionsCount,
                                difficulty: testPkg.difficulty,
                                language: testPkg.language,
                                durationMinutes: testPkg.timeMinutes,
                              }
                            );
                            setMockConfigOpen(true);
                          }}
                          onRegenerateTest={(testPkg) => {
                            const bp = msg.blueprint || {
                              examId: testPkg.examId,
                              examName: testPkg.examName,
                              stageId: testPkg.stageId,
                              stageName: testPkg.stageName,
                              mockType: testPkg.mockType,
                              questionCount: testPkg.questionsCount,
                              difficulty: testPkg.difficulty,
                              language: testPkg.language,
                              durationMinutes: testPkg.timeMinutes,
                            };
                            startMockGeneration(bp);
                          }}
                        />
                      )}

                      {!msg.isStreaming && !msg.isMockProgress && msg.text && !msg.clarification && (
                        <div className="space-y-2.5 pt-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                            <span>
                              {msg.modelLabel || 'AI Tutor'}
                              {msg.latencyMs ? ` · ${(msg.latencyMs / 1000).toFixed(1)}s` : ''}
                            </span>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopyText(msg.text, idx)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-[#F8FAFC] text-slate-600 text-[11px] font-medium cursor-pointer"
                              >
                                {copiedIndex === idx ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>

                              <AISpeakButton text={msg.text} language={lang} />

                              {idx === messages.length - 1 && !msg.mockTest && (
                                <button
                                  type="button"
                                  onClick={handleRegenerateLast}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-[#F8FAFC] text-slate-600 text-[11px] font-medium cursor-pointer"
                                >
                                  <RotateCw className="w-3 h-3" />
                                  <span>Retry</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {idx === messages.length - 1 && !chatStreaming && !mockGenerating && !msg.mockTest && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {[
                                {
                                  label: 'Explain deeper',
                                  prompt:
                                    'Explain this topic in much deeper detail with extra rules, edge cases, and exam notes.',
                                },
                                {
                                  label: 'More examples',
                                  prompt:
                                    'Give 3 more solved exam-level examples from easy to hard with full step-by-step calculations.',
                                },
                                {
                                  label: 'Practice MCQs',
                                  prompt:
                                    'Give me 10 competitive exam practice MCQs on this topic.',
                                },
                              ].map((chip) => (
                                <button
                                  key={chip.label}
                                  type="button"
                                  onClick={() => handleSendMessage(chip.prompt)}
                                  className="px-3 py-1.5 rounded-full bg-[#F1F6FF] hover:bg-[#E2EEFF] border border-[#DCE6F5] text-[11.5px] font-semibold text-[#1E3A8A] transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  {chip.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {chatError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-center gap-2 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{chatError}</span>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>
        )}

        {/* TAB 2: SIDE-BY-SIDE COMPARE */}
        {activeTab === 'compare' && (
          <div className="flex-1 w-full max-w-5xl mx-auto py-1 sm:py-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading font-bold text-base text-[#0F172A]">
                Compare Two AI Models
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <AIModelSelector
                  compact
                  value={modelA}
                  onChange={setModelA}
                  models={modelCatalog.models.filter((m) => m.id !== 'auto')}
                  label="Left Model"
                />
                <span className="text-xs text-slate-400">vs</span>
                <AIModelSelector
                  compact
                  value={modelB}
                  onChange={setModelB}
                  models={modelCatalog.models.filter((m) => m.id !== 'auto')}
                  label="Right Model"
                />
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCompareSubmit();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={comparePrompt}
                onChange={(e) => setComparePrompt(e.target.value)}
                placeholder="Ask a question to compare answers side by side..."
                className="flex-1 min-w-0 px-4 py-2.5 text-xs sm:text-sm bg-[#F8FAFC] border border-[#DCE6F5] rounded-2xl focus:bg-white focus:outline-hidden focus:border-[#2563EB] text-slate-800 min-h-[44px]"
              />
              <button
                type="submit"
                disabled={compareLoading || !comparePrompt.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
              >
                {compareLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitCompare className="w-4 h-4" />}
                <span>Compare</span>
              </button>
            </form>

            {!compareResult && !compareLoading && (
              <div className="flex flex-wrap gap-2">
                {COMPARE_STARTERS.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleCompareSubmit(s)}
                    className="px-3.5 py-2 rounded-full bg-[#F4F8FF] hover:bg-[#E7F0FF] border border-[#DCE6F5] text-xs font-medium text-[#1E293B] transition-colors cursor-pointer"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {compareLoading && (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                <span>Comparing models...</span>
              </div>
            )}

            {compareError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-center gap-2 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{compareError}</span>
              </div>
            )}

            {compareResult && !compareLoading && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[compareResult.left, compareResult.right].map((panel, idx) => (
                  <div key={idx} className="rounded-2xl border border-[#DCE6F5] bg-[#F8FAFC] p-4 space-y-3 flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80 text-xs">
                        <span className="font-heading font-bold text-[#0F172A] truncate">
                          {panel.modelLabel}
                        </span>
                        {panel.ok && (
                          <span className="font-mono tabular-nums text-[11px] text-[#2563EB]">
                            {(panel.latencyMs / 1000).toFixed(1)}s
                          </span>
                        )}
                      </div>

                      {panel.ok ? (
                        <AIMarkdownMessage
                          text={panel.text}
                          className={lang === 'te' ? 'telugu-text' : ''}
                        />
                      ) : (
                        <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                          {panel.error}
                        </p>
                      )}
                    </div>

                    {panel.ok && (
                      <div className="pt-2 border-t border-slate-200/70 flex justify-end">
                        <AISpeakButton text={panel.text} language={lang} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PRACTICE (3-MCQ & 5 FLASHCARDS) */}
        {activeTab === 'practice' && (
          <div className="flex-1 w-full max-w-4xl mx-auto py-1 sm:py-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-heading font-bold text-base text-[#0F172A]">
                Topic Drill &amp; Flashcards
              </h2>

              <div className="flex items-center gap-1 bg-[#EFF4FF] p-1 rounded-full">
                <button
                  type="button"
                  onClick={() => setPracticeSubMode('mcq')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    practiceSubMode === 'mcq' ? 'bg-[#2563EB] text-white' : 'text-slate-600'
                  }`}
                >
                  3 MCQs
                </button>
                <button
                  type="button"
                  onClick={() => setPracticeSubMode('flashcards')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    practiceSubMode === 'flashcards' ? 'bg-[#2563EB] text-white' : 'text-slate-600'
                  }`}
                >
                  5 Flashcards
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleGeneratePractice();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={quizTopic}
                onChange={(e) => setQuizTopic(e.target.value)}
                placeholder="Enter any syllabus topic (e.g., Simple Interest, Article 352)..."
                className="flex-1 min-w-0 px-4 py-2.5 text-xs sm:text-sm bg-[#F8FAFC] border border-[#DCE6F5] rounded-2xl focus:bg-white focus:outline-hidden focus:border-[#2563EB] text-slate-800 min-h-[44px]"
              />
              <button
                type="submit"
                disabled={quizLoading || !quizTopic.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
              >
                {quizLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{practiceSubMode === 'flashcards' ? 'Create Flashcards' : 'Create Quiz'}</span>
              </button>
            </form>

            {quizError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-center gap-2 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{quizError}</span>
              </div>
            )}

            {quizLoading && (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                <span>Generating {practiceSubMode === 'flashcards' ? 'flashcards' : 'MCQs'}...</span>
              </div>
            )}

            {practiceSubMode === 'mcq' && quizData?.questions && !quizLoading && (
              <div className={`space-y-3.5 ${lang === 'te' ? 'telugu-text' : ''}`}>
                <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                  <span>
                    <strong className="text-[#0F172A]">{quizData.topicTitle || quizTopic}</strong>
                    {quizModelInfo ? ` · ${quizModelInfo}` : ''}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-[#2563EB]">
                    Score: {quizScore}/{quizData.questions.length}
                  </span>
                </div>

                {quizData.questions.map((q, qIdx) => {
                  const chosen = quizAnswers[qIdx];
                  const answered = chosen !== undefined;
                  return (
                    <div key={qIdx} className="rounded-2xl border border-[#DCE6F5] p-4 space-y-3 bg-[#F8FAFF]">
                      <p className="text-xs sm:text-sm font-bold text-[#0F172A]">
                        Q{qIdx + 1}. {q.question}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(q.options || []).slice(0, 4).map((opt, oIdx) => {
                          const isRight = oIdx === q.correctIndex;
                          const isSelected = chosen === oIdx;
                          let cls = 'bg-white border-slate-200 hover:border-[#2563EB] text-slate-800';
                          if (answered) {
                            if (isRight) cls = 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold';
                            else if (isSelected) cls = 'bg-rose-50 border-rose-400 text-rose-900 font-semibold';
                            else cls = 'bg-white border-slate-200 text-slate-400';
                          }
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={answered}
                              onClick={() => setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                              className={`text-left px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer min-h-[42px] ${cls}`}
                            >
                              <span>
                                <strong className="mr-1.5">{String.fromCharCode(65 + oIdx)}.</strong>
                                {opt}
                              </span>
                              {answered && isRight && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                              {answered && isSelected && !isRight && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                      {answered && q.explanation && (
                        <div className="bg-white rounded-xl p-3 border border-slate-200 space-y-2">
                          <AIMarkdownMessage text={q.explanation} />
                          <div className="flex justify-end">
                            <AISpeakButton text={`${q.question} ${q.explanation}`} language={lang} />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {practiceSubMode === 'flashcards' && deckData?.cards && !quizLoading && (
              <div className={`space-y-3 ${lang === 'te' ? 'telugu-text' : ''}`}>
                <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                  <span>
                    <strong className="text-[#0F172A]">{deckData.deckTitle || quizTopic}</strong>
                    {deckModelInfo ? ` · ${deckModelInfo}` : ''}
                  </span>
                  <span>Tap Flip to reveal</span>
                </div>

                {deckData.cards.map((card, idx) => {
                  const isFlipped = Boolean(flippedCards[idx]);
                  return (
                    <div
                      key={idx}
                      className={`rounded-2xl border p-4 transition-colors ${
                        isFlipped ? 'bg-[#EFF5FF] border-[#2563EB]/40' : 'bg-[#F8FAFC] border-[#DCE6F5]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 flex-1">
                          <span className="text-[11px] font-semibold text-[#2563EB]">
                            Card {idx + 1} · {isFlipped ? 'Answer' : 'Prompt'}
                          </span>
                          <p className="text-xs sm:text-sm font-bold text-[#0F172A]">{card.front}</p>
                          {isFlipped && (
                            <div className="pt-2 border-t border-[#2563EB]/20 space-y-1.5">
                              <p className="text-xs sm:text-[13.5px] text-slate-800 leading-relaxed">{card.back}</p>
                              {card.memoryTip && (
                                <p className="text-xs text-slate-600">
                                  <strong className="text-[#0F172A]">Tip: </strong>
                                  {card.memoryTip}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setFlippedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#2563EB] text-xs font-semibold text-[#0F172A] cursor-pointer shrink-0"
                        >
                          <RotateCw className="w-3 h-3 text-[#2563EB]" />
                          <span>{isFlipped ? 'Hide' : 'Flip'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: STUDY PLAN */}
        {activeTab === 'plan' && (
          <div className="flex-1 w-full max-w-4xl mx-auto py-1 sm:py-2 space-y-4">
            <h2 className="font-heading font-bold text-base text-[#0F172A]">
              Study Roadmap
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-semibold text-[#0F172A]">
                <span>Duration</span>
                <select
                  value={planDays}
                  onChange={(e) => setPlanDays(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#DCE6F5] text-xs font-medium text-slate-800"
                >
                  <option value={7}>7-Day Sprint</option>
                  <option value={14}>14-Day Plan</option>
                  <option value={21}>21-Day Mastery</option>
                  <option value={30}>30-Day Full Syllabus</option>
                </select>
              </label>

              <label className="space-y-1 text-xs font-semibold text-[#0F172A]">
                <span>Daily Study Time</span>
                <select
                  value={planHours}
                  onChange={(e) => setPlanHours(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#DCE6F5] text-xs font-medium text-slate-800"
                >
                  <option value={2}>2 Hours / Day</option>
                  <option value={3}>3 Hours / Day</option>
                  <option value={5}>5 Hours / Day</option>
                  <option value={8}>8 Hours / Day</option>
                </select>
              </label>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={weakAreas}
                onChange={(e) => setWeakAreas(e.target.value)}
                placeholder="Weak areas (e.g., Trigonometry, Syllogism, Polity)"
                className="flex-1 min-w-0 px-4 py-2.5 text-xs sm:text-sm bg-[#F8FAFC] border border-[#DCE6F5] rounded-2xl focus:bg-white focus:outline-hidden focus:border-[#2563EB] text-slate-800 min-h-[44px]"
              />
              <button
                type="button"
                disabled={planLoading}
                onClick={handleGenerateStudyPlan}
                className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
              >
                {planLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>Build Plan</span>
              </button>
            </div>

            {planError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-center gap-2 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{planError}</span>
              </div>
            )}

            {planLoading && (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                <span>Building schedule...</span>
              </div>
            )}

            {planData?.schedule && !planLoading && (
              <div className={`space-y-3 ${lang === 'te' ? 'telugu-text' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div>
                    <h3 className="font-heading font-bold text-sm text-[#0F172A]">{planData.planTitle}</h3>
                    {planModelInfo && <span className="text-[11px] text-slate-500">{planModelInfo}</span>}
                  </div>
                  <AISpeakButton text={`${planData.planTitle}. ${planData.summary || ''}`} language={lang} />
                </div>

                {planData.summary && (
                  <p className="text-xs sm:text-[13px] text-slate-700 bg-[#F8FAFF] border border-[#DCE6F5] rounded-2xl p-3.5 leading-relaxed">
                    {planData.summary}
                  </p>
                )}

                <div className="space-y-2.5">
                  {planData.schedule.map((item, idx) => (
                    <div key={idx} className="rounded-2xl border border-[#DCE6F5] p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#2563EB]">{item.dayLabel}</span>
                        <span className="font-semibold text-[#0F172A]">{item.focusTopic}</span>
                      </div>
                      {Array.isArray(item.tasks) && (
                        <ul className="space-y-1 text-xs text-slate-700">
                          {item.tasks.map((t, tIdx) => (
                            <li key={tIdx} className="flex items-start gap-2">
                              <span className="text-[#2563EB] font-bold">•</span>
                              <span>{t}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {item.mockTarget && (
                        <p className="text-[11.5px] font-medium text-emerald-800 pt-1">
                          Target: {item.mockTarget}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* PINNED FLOATING CAPSULE COMPOSER BAR (Chat mode) */}
      {activeTab === 'chat' && (
        <div className="fixed bottom-0 inset-x-0 z-20 pointer-events-none bg-gradient-to-t from-white via-white/95 to-transparent pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4 px-3 sm:px-6">
          <div className="max-w-4xl mx-auto pointer-events-auto relative space-y-2">
            {/* Quick suggestions strip when user clicks a Prompt Card (Explain/Solve/Summarize/Facts) */}
            {activePromptKind && QUICK_TOPIC_HINTS[activePromptKind] && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {QUICK_TOPIC_HINTS[activePromptKind].map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => handleSendMessage(`${input.trim()} ${topic}`)}
                    className="px-3 py-1.5 rounded-full bg-white border border-[#DCE6F5] hover:border-[#2563EB] text-xs font-medium text-[#1E3A8A] shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
                  >
                    + {topic}
                  </button>
                ))}
              </div>
            )}

            {voiceNote && (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-3 py-1 text-center">
                {voiceNote}
              </div>
            )}

            {/* + Quick Tools Popover */}
            {plusMenuOpen && (
              <div className="absolute bottom-16 left-0 w-72 sm:w-80 bg-white rounded-2xl border border-[#DCE6F5] shadow-[0_16px_40px_rgba(15,23,42,0.14)] p-3.5 space-y-3 z-30">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Tutor Tools &amp; Model</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPlusMenuOpen(false)}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Close tools menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-500">
                    AI Model
                    <select
                      value={selectedModel}
                      onChange={(e) => handleModelChange(e.target.value)}
                      className="mt-1 w-full bg-[#F8FAFC] border border-[#DCE6F5] rounded-xl px-2.5 py-2 text-xs font-semibold text-[#0F172A] cursor-pointer"
                    >
                      {modelCatalog.models.map((m) => (
                        <option key={m.id} value={m.id} disabled={!m.available}>
                          {m.shortLabel}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-[11px] font-semibold text-slate-500">
                    Target Exam
                    <select
                      value={examGoal}
                      onChange={(e) => setExamGoal(e.target.value)}
                      className="mt-1 w-full bg-[#F8FAFC] border border-[#DCE6F5] rounded-xl px-2.5 py-2 text-xs font-semibold text-[#0F172A] cursor-pointer"
                    >
                      {EXAM_TRACKS.map((track) => (
                        <option key={track} value={track}>
                          {track}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <div className="flex items-center gap-1 bg-[#F1F5F9] p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setLang('en')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        lang === 'en' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => setLang('te')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer telugu-text ${
                        lang === 'te' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      తెలుగు
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setActiveTab('compare');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF5FF] text-[#2563EB] text-xs font-semibold cursor-pointer"
                  >
                    <GitCompare className="w-3.5 h-3.5" />
                    <span>Compare</span>
                  </button>
                </div>
              </div>
            )}

            {/* Rounded Capsule Composer matching mockup */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-1.5 sm:gap-2 bg-white border border-[#DCE6F5] focus-within:border-[#2563EB] rounded-full px-2 py-1.5 shadow-[0_8px_28px_rgba(37,99,235,0.12)] transition-colors"
            >
              <button
                type="button"
                onClick={() => setPlusMenuOpen((v) => !v)}
                aria-label="Toggle AI model and exam settings"
                className="w-10 h-10 rounded-full bg-[#EEF3FB] hover:bg-[#DCE7FA] text-[#1E3A8A] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <Plus className={`w-5 h-5 transition-transform ${plusMenuOpen ? 'rotate-45' : ''}`} />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={
                  lang === 'te'
                    ? 'మీ పరీక్ష గురించి ఏదైనా అడగండి...'
                    : 'Ask anything about your exam...'
                }
                className="flex-1 min-w-0 bg-transparent px-1.5 py-2 text-[14px] text-[#0F172A] placeholder-[#64748B] focus:outline-hidden resize-none max-h-24 leading-snug"
              />

              <button
                type="button"
                onClick={handleToggleVoice}
                aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
                title={listening ? 'Listening...' : 'Voice input'}
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  listening
                    ? 'bg-rose-100 text-rose-600'
                    : 'text-[#334155] hover:bg-[#F1F5F9]'
                }`}
              >
                {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {chatStreaming ? (
                <button
                  type="button"
                  onClick={handleStopStream}
                  aria-label="Stop generating"
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#0F172A] hover:bg-slate-800 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-sm"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white hover:bg-[#EFF6FF] border border-[#2563EB]/35 hover:border-[#2563EB] disabled:opacity-45 flex items-center justify-center shrink-0 cursor-pointer transition-all shadow-[0_4px_12px_rgba(37,99,235,0.2)] p-1 overflow-hidden active:scale-95"
                >
                  <img
                    src={AI_TUTOR_ICON_URL}
                    alt="Send"
                    className="w-full h-full object-contain"
                  />
                </button>
              )}
            </form>
          </div>
        </div>
      )}

      {/* HISTORY DRAWER (Right) */}
      {historyOpen && (
        <div className="fixed inset-0 z-[120] flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setHistoryOpen(false)}
          />
          <aside className="relative w-80 max-w-[90vw] bg-white h-full shadow-2xl border-l border-[#DCE6F5] flex flex-col p-4 z-10">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#2563EB]" />
                <h2 className="font-heading font-bold text-sm text-[#0F172A]">Saved Study Chats</h2>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                aria-label="Close chat history"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                handleNewChat();
                setHistoryOpen(false);
              }}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Start New Chat</span>
            </button>

            <div className="flex-1 overflow-y-auto mt-3 space-y-2">
              {savedChats.length === 0 ? (
                <div className="text-center py-10 px-3 space-y-1">
                  <p className="text-xs font-semibold text-slate-600">No saved chats yet</p>
                  <p className="text-[11px] text-slate-400">
                    Your recent AI Tutor conversations appear here automatically.
                  </p>
                </div>
              ) : (
                savedChats.map((session) => (
                  <div
                    key={session.id}
                    onClick={() => handleLoadChatSession(session)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') handleLoadChatSession(session);
                    }}
                    className={`group p-3 rounded-xl border cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                      activeSessionId === session.id
                        ? 'bg-[#EFF5FF] border-[#2563EB]/40'
                        : 'bg-[#F8FAFC] border-slate-200 hover:border-[#2563EB]/40'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-semibold text-[#0F172A] truncate">
                        {session.title}
                      </p>
                      <p className="text-[10.5px] text-slate-500 truncate">
                        {session.messages?.length || 0} messages · {session.examGoal}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteChatSession(e, session.id)}
                      aria-label="Delete saved chat"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}

      {/* PREFERENCES & ACCOUNT MODAL */}
      {profileOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setProfileOpen(false)}
          />
          <div className="relative w-full max-w-md bg-white rounded-3xl border border-[#DCE6F5] shadow-2xl p-5 space-y-4 z-10">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-bold text-base text-[#0F172A]">
                Tutor Preferences
              </h2>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                aria-label="Close preferences"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveName} className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Your Name (for greeting)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="Enter your name"
                  className="flex-1 px-3.5 py-2 rounded-xl border border-[#DCE6F5] bg-[#F8FAFC] text-xs font-medium text-[#0F172A]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>

            <div className="space-y-3 pt-1">
              <label className="block text-xs font-semibold text-slate-700">
                Default AI Model
                <select
                  value={selectedModel}
                  onChange={(e) => handleModelChange(e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-[#DCE6F5] bg-[#F8FAFC] text-xs font-semibold text-[#0F172A]"
                >
                  {modelCatalog.models.map((m) => (
                    <option key={m.id} value={m.id} disabled={!m.available}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Target Exam
                <select
                  value={examGoal}
                  onChange={(e) => setExamGoal(e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-[#DCE6F5] bg-[#F8FAFC] text-xs font-semibold text-[#0F172A]"
                >
                  {EXAM_TRACKS.map((track) => (
                    <option key={track} value={track}>
                      {track}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-semibold text-slate-700">Response Language</span>
                <div className="flex items-center gap-1 bg-[#F1F5F9] p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      lang === 'en' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('te')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer telugu-text ${
                      lang === 'te' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    తెలుగు
                  </button>
                </div>
              </div>
            </div>

            {isFirebaseConfigured && (
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                {currentUser ? (
                  <>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0F172A] truncate">
                        {currentUser.displayName || 'Signed in'}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{currentUser.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => logoutUser()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </>
                ) : (
                  <div className="w-full space-y-2">
                    <button
                      type="button"
                      onClick={() => loginUserWithGoogle()}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-[#DCE6F5] bg-[#F8FAFF] hover:bg-[#EFF5FF] text-xs font-semibold text-[#1E3A8A] cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Sign in with Google</span>
                    </button>
                    {authError && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start justify-between gap-2">
                        <div className="flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>{authError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAuthError?.(null)}
                          className="text-amber-700 hover:text-amber-950 shrink-0 cursor-pointer"
                          aria-label="Dismiss message"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <AIMockConfigModal
        open={mockConfigOpen}
        initialBlueprint={customizeBlueprint}
        defaultLanguage={lang}
        onClose={() => setMockConfigOpen(false)}
        onConfirmGenerate={(bp) => startMockGeneration(bp)}
      />
    </div>
  );
}
