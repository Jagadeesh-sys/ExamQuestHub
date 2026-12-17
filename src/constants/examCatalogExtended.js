/**
 * Extended Official Competitive Examination Pattern Catalog
 *
 * Covers Banking (IBPS, SBI, RBI), Railway (ALP, Technician, JE, RPF),
 * SSC (GD, CPO, JE, Selection Post, IMD), State PSC/Police (APPSC 1/3/4,
 * AP Sachivalayam, AP Police, TGPSC 1/2/3/4, TS Police), and National/Technical
 * exams (UPSC CSE, NDA, CDS, AFCAT, GATE, ISRO, DRDO, UGC NET, CTET).
 *
 * Merged into EXAM_HIERARCHY by src/constants/examHierarchy.js.
 * Pure JS (zero DOM/UI dependencies) for shared Node.js + Browser execution.
 */

export const EXTENDED_EXAM_CATALOG = [
  // ======================== ADDITIONAL RAILWAY EXAMS ========================
  {
    examId: 'rrb-alp',
    name: 'RRB ALP (Assistant Loco Pilot)',
    shortName: 'RRB ALP',
    agency: 'RRB',
    category: 'Railway',
    syllabusVersion: 'CEN 01/2024 Official Pattern',
    officialNotificationUrl: 'https://www.rrbapply.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'rrb-alp-cbt1',
        name: 'CBT-1 (Screening)',
        shortName: 'CBT-1',
        examLevel: '10th + ITI / Diploma / Engineering',
        qualifyingOnly: true,
        totalQuestions: 75,
        totalMarks: 75,
        durationMinutes: 60,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te', 'hi'],
        officialSyllabus: ['Mathematics', 'Mental Ability', 'General Science', 'General Awareness'],
        sections: [
          { id: 'quant', name: 'Mathematics', subjectIds: ['quantitative-aptitude'], count: 20, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'reasoning', name: 'Mental Ability', subjectIds: ['reasoning'], count: 25, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'science', name: 'General Science', subjectIds: ['general-science'], count: 20, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'ga', name: 'General Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 10, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['quantitative-aptitude', 'reasoning', 'general-science', 'general-knowledge', 'current-affairs']
      },
      {
        stageId: 'rrb-alp-cbt2-parta',
        name: 'CBT-2 Part A (Merit Stage)',
        shortName: 'CBT-2 Part A',
        examLevel: '10th + ITI / Diploma / Engineering',
        qualifyingOnly: false,
        totalQuestions: 100,
        totalMarks: 100,
        durationMinutes: 90,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te', 'hi'],
        officialSyllabus: ['Mathematics', 'General Intelligence & Reasoning', 'Basic Science & Engineering'],
        sections: [
          { id: 'quant', name: 'Mathematics', subjectIds: ['quantitative-aptitude'], count: 25, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'reasoning', name: 'General Intelligence & Reasoning', subjectIds: ['reasoning'], count: 25, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'science-eng', name: 'Basic Science & Engineering', subjectIds: ['general-science'], count: 40, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'ga', name: 'General Awareness & Current Affairs', subjectIds: ['general-knowledge', 'current-affairs'], count: 10, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['quantitative-aptitude', 'reasoning', 'general-science', 'general-knowledge', 'current-affairs']
      }
    ]
  },
  {
    examId: 'rrb-technician',
    name: 'RRB Technician (Grade I Signal & Grade III)',
    shortName: 'RRB Technician',
    agency: 'RRB',
    category: 'Railway',
    syllabusVersion: 'CEN 02/2024 Official Pattern',
    officialNotificationUrl: 'https://www.rrbapply.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'rrb-tech-gr3',
        name: 'Technician Grade III CBT',
        shortName: 'Grade III CBT',
        examLevel: '10th + ITI',
        qualifyingOnly: false,
        totalQuestions: 100,
        totalMarks: 100,
        durationMinutes: 90,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'quant', name: 'Mathematics', subjectIds: ['quantitative-aptitude'], count: 25, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'reasoning', name: 'General Intelligence & Reasoning', subjectIds: ['reasoning'], count: 25, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'science', name: 'General Science', subjectIds: ['general-science'], count: 40, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'ga', name: 'General Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 10, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['quantitative-aptitude', 'reasoning', 'general-science', 'general-knowledge', 'current-affairs']
      },
      {
        stageId: 'rrb-tech-gr1',
        name: 'Technician Grade I Signal CBT',
        shortName: 'Grade I Signal',
        examLevel: 'Graduate / Diploma / B.Sc Physics-Electronics',
        qualifyingOnly: false,
        totalQuestions: 100,
        totalMarks: 100,
        durationMinutes: 90,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'ga', name: 'General Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 10, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'reasoning', name: 'General Intelligence & Reasoning', subjectIds: ['reasoning'], count: 15, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'computer', name: 'Basics of Computers & Applications', subjectIds: ['computer-science'], count: 20, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'quant', name: 'Mathematics', subjectIds: ['quantitative-aptitude'], count: 20, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'science', name: 'Basic Science & Engineering', subjectIds: ['general-science'], count: 35, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['general-knowledge', 'current-affairs', 'reasoning', 'computer-science', 'quantitative-aptitude', 'general-science']
      }
    ]
  },
  {
    examId: 'rrb-je',
    name: 'RRB JE (Junior Engineer)',
    shortName: 'RRB JE',
    agency: 'RRB',
    category: 'Railway',
    syllabusVersion: 'CEN 03/2024 Official Pattern',
    officialNotificationUrl: 'https://www.rrbapply.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'rrb-je-cbt1',
        name: 'CBT-1 (Non-Technical Screening)',
        shortName: 'CBT-1',
        examLevel: 'Diploma / B.Tech / B.E.',
        qualifyingOnly: true,
        totalQuestions: 100,
        totalMarks: 100,
        durationMinutes: 90,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'quant', name: 'Mathematics', subjectIds: ['quantitative-aptitude'], count: 30, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'reasoning', name: 'General Intelligence & Reasoning', subjectIds: ['reasoning'], count: 25, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'ga', name: 'General Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 15, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'science', name: 'General Science', subjectIds: ['general-science'], count: 30, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['quantitative-aptitude', 'reasoning', 'general-knowledge', 'current-affairs', 'general-science']
      },
      {
        stageId: 'rrb-je-cbt2',
        name: 'CBT-2 (GA, Physics/Chemistry, Computer, Environment + Tech)',
        shortName: 'CBT-2',
        examLevel: 'Diploma / B.Tech / B.E.',
        qualifyingOnly: false,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 120,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'ga', name: 'General Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 15, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'science', name: 'Physics & Chemistry', subjectIds: ['general-science'], count: 15, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'computer', name: 'Basics of Computers & Applications', subjectIds: ['computer-science'], count: 10, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'environment', name: 'Environment & Pollution Control', subjectIds: ['general-knowledge'], topicIds: ['environment-ecology'], count: 10, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'technical', name: 'Technical Abilities (Core Engineering)', subjectIds: ['computer-science', 'general-science'], count: 100, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['general-knowledge', 'current-affairs', 'general-science', 'computer-science']
      }
    ]
  },
  {
    examId: 'rpf-si-constable',
    name: 'RPF SI & Constable (Railway Protection Force)',
    shortName: 'RPF SI / Constable',
    agency: 'RRB',
    category: 'Railway',
    syllabusVersion: 'RPF CEN 01/2024 & 02/2024',
    officialNotificationUrl: 'https://www.rrbapply.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'rpf-constable-cbt',
        name: 'RPF Constable CBT',
        shortName: 'Constable CBT',
        examLevel: '10th Pass',
        qualifyingOnly: false,
        totalQuestions: 120,
        totalMarks: 120,
        durationMinutes: 90,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'ga', name: 'General Awareness', subjectIds: ['general-knowledge', 'general-science', 'current-affairs'], count: 50, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'quant', name: 'Arithmetic', subjectIds: ['quantitative-aptitude'], count: 35, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'reasoning', name: 'General Intelligence & Reasoning', subjectIds: ['reasoning'], count: 35, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['general-knowledge', 'general-science', 'current-affairs', 'quantitative-aptitude', 'reasoning']
      },
      {
        stageId: 'rpf-si-cbt',
        name: 'RPF Sub-Inspector (SI) CBT',
        shortName: 'SI CBT',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 120,
        totalMarks: 120,
        durationMinutes: 90,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'ga', name: 'General Awareness', subjectIds: ['general-knowledge', 'general-science', 'current-affairs'], count: 50, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'quant', name: 'Arithmetic', subjectIds: ['quantitative-aptitude'], count: 35, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'reasoning', name: 'General Intelligence & Reasoning', subjectIds: ['reasoning'], count: 35, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['general-knowledge', 'general-science', 'current-affairs', 'quantitative-aptitude', 'reasoning']
      }
    ]
  },

  // ======================== ADDITIONAL SSC EXAMS ========================
  {
    examId: 'ssc-gd',
    name: 'SSC GD Constable',
    shortName: 'SSC GD',
    agency: 'SSC',
    category: 'SSC',
    syllabusVersion: 'SSC GD 2025-26 Revised 80-Q CBE',
    officialNotificationUrl: 'https://ssc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ssc-gd-cbe',
        name: 'Computer Based Examination (CBE)',
        shortName: 'CBE',
        examLevel: '10th Pass',
        qualifyingOnly: false,
        totalQuestions: 80,
        totalMarks: 160,
        durationMinutes: 60,
        marksPerQuestion: 2,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'reasoning', name: 'General Intelligence & Reasoning', subjectIds: ['reasoning'], count: 20, marksPerQuestion: 2, negativeMarking: 0.25 },
          { id: 'ga', name: 'General Knowledge & Awareness', subjectIds: ['general-knowledge', 'general-science', 'current-affairs'], count: 20, marksPerQuestion: 2, negativeMarking: 0.25 },
          { id: 'quant', name: 'Elementary Mathematics', subjectIds: ['quantitative-aptitude'], count: 20, marksPerQuestion: 2, negativeMarking: 0.25 },
          { id: 'english', name: 'English', subjectIds: ['english-language'], count: 20, marksPerQuestion: 2, negativeMarking: 0.25 }
        ],
        allowedSubjectIds: ['reasoning', 'general-knowledge', 'general-science', 'current-affairs', 'quantitative-aptitude', 'english-language']
      }
    ]
  },
  {
    examId: 'ssc-cpo',
    name: 'SSC CPO (SI in Delhi Police & CAPF)',
    shortName: 'SSC CPO',
    agency: 'SSC',
    category: 'SSC',
    syllabusVersion: 'SSC CPO Official Cycle',
    officialNotificationUrl: 'https://ssc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ssc-cpo-paper1',
        name: 'Paper-I CBE',
        shortName: 'Paper-I',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 200,
        totalMarks: 200,
        durationMinutes: 120,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'reasoning', name: 'General Intelligence & Reasoning', subjectIds: ['reasoning'], count: 50, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'ga', name: 'General Knowledge & Awareness', subjectIds: ['general-knowledge', 'general-science', 'current-affairs'], count: 50, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'quant', name: 'Quantitative Aptitude', subjectIds: ['quantitative-aptitude'], count: 50, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'english', name: 'English Comprehension', subjectIds: ['english-language'], count: 50, marksPerQuestion: 1, negativeMarking: 0.25 }
        ],
        allowedSubjectIds: ['reasoning', 'general-knowledge', 'general-science', 'current-affairs', 'quantitative-aptitude', 'english-language']
      },
      {
        stageId: 'ssc-cpo-paper2',
        name: 'Paper-II (English Language & Comprehension)',
        shortName: 'Paper-II',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 200,
        totalMarks: 200,
        durationMinutes: 120,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en'],
        sections: [
          { id: 'english', name: 'English Language & Comprehension', subjectIds: ['english-language'], count: 200, marksPerQuestion: 1, negativeMarking: 0.25 }
        ],
        allowedSubjectIds: ['english-language']
      }
    ]
  },
  {
    examId: 'ssc-je',
    name: 'SSC JE (Junior Engineer)',
    shortName: 'SSC JE',
    agency: 'SSC',
    category: 'SSC',
    syllabusVersion: 'SSC JE Paper-I + Paper-II CBT',
    officialNotificationUrl: 'https://ssc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ssc-je-paper1',
        name: 'Paper-I (Objective CBT)',
        shortName: 'Paper-I',
        examLevel: 'Diploma / B.Tech',
        qualifyingOnly: false,
        totalQuestions: 200,
        totalMarks: 200,
        durationMinutes: 120,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'reasoning', name: 'General Intelligence & Reasoning', subjectIds: ['reasoning'], count: 50, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'ga', name: 'General Awareness', subjectIds: ['general-knowledge', 'general-science', 'current-affairs'], count: 50, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'engineering', name: 'General Engineering (Civil/Electrical/Mechanical)', subjectIds: ['general-science', 'computer-science'], count: 100, marksPerQuestion: 1, negativeMarking: 0.25 }
        ],
        allowedSubjectIds: ['reasoning', 'general-knowledge', 'general-science', 'current-affairs', 'computer-science']
      }
    ]
  },
  {
    examId: 'ssc-selection-post',
    name: 'SSC Selection Post (Matriculation / HS / Graduate)',
    shortName: 'SSC Selection Post',
    agency: 'SSC',
    category: 'SSC',
    syllabusVersion: 'SSC Selection Post Phase XII/XIII',
    officialNotificationUrl: 'https://ssc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ssc-selection-post-cbe',
        name: 'Computer Based Examination (All Levels)',
        shortName: 'CBE',
        examLevel: '10th / 12th / Graduate',
        qualifyingOnly: false,
        totalQuestions: 100,
        totalMarks: 200,
        durationMinutes: 60,
        marksPerQuestion: 2,
        negativeMarking: 0.5,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'reasoning', name: 'General Intelligence', subjectIds: ['reasoning'], count: 25, marksPerQuestion: 2, negativeMarking: 0.5 },
          { id: 'ga', name: 'General Awareness', subjectIds: ['general-knowledge', 'general-science', 'current-affairs'], count: 25, marksPerQuestion: 2, negativeMarking: 0.5 },
          { id: 'quant', name: 'Quantitative Aptitude', subjectIds: ['quantitative-aptitude'], count: 25, marksPerQuestion: 2, negativeMarking: 0.5 },
          { id: 'english', name: 'English Language', subjectIds: ['english-language'], count: 25, marksPerQuestion: 2, negativeMarking: 0.5 }
        ],
        allowedSubjectIds: ['reasoning', 'general-knowledge', 'general-science', 'current-affairs', 'quantitative-aptitude', 'english-language']
      }
    ]
  },
  {
    examId: 'ssc-imd',
    name: 'SSC Scientific Assistant (IMD)',
    shortName: 'Scientific Assistant IMD',
    agency: 'SSC',
    category: 'SSC',
    syllabusVersion: 'SSC IMD Part I + Part II',
    officialNotificationUrl: 'https://ssc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ssc-imd-cbe',
        name: 'Part I (Non-Tech) + Part II (Physics / CS & IT / Electronics)',
        shortName: 'Part I + II',
        examLevel: 'B.Sc / Diploma / B.Tech',
        qualifyingOnly: false,
        totalQuestions: 200,
        totalMarks: 200,
        durationMinutes: 120,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'reasoning', name: 'Part I: General Intelligence & Reasoning', subjectIds: ['reasoning'], count: 25, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'quant', name: 'Part I: Quantitative Aptitude', subjectIds: ['quantitative-aptitude'], count: 25, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'english', name: 'Part I: English Language', subjectIds: ['english-language'], count: 25, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'ga', name: 'Part I: General Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 25, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'tech', name: 'Part II: Physics / Computer Science & IT', subjectIds: ['computer-science', 'general-science'], count: 100, marksPerQuestion: 1, negativeMarking: 0.25 }
        ],
        allowedSubjectIds: ['reasoning', 'quantitative-aptitude', 'english-language', 'general-knowledge', 'current-affairs', 'computer-science', 'general-science']
      }
    ]
  },

  // ======================== BANKING & RBI EXAMS ========================
  {
    examId: 'ibps-po',
    name: 'IBPS PO (Probationary Officer / MT)',
    shortName: 'IBPS PO',
    agency: 'IBPS',
    category: 'Banking',
    syllabusVersion: 'IBPS CRP PO/MT Official Pattern',
    officialNotificationUrl: 'https://www.ibps.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ibps-po-prelims',
        name: 'Preliminary Exam',
        shortName: 'Prelims',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 100,
        totalMarks: 100,
        durationMinutes: 60,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'english', name: 'English Language', subjectIds: ['english-language'], count: 30, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 },
          { id: 'quant', name: 'Quantitative Aptitude', subjectIds: ['quantitative-aptitude'], count: 35, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 },
          { id: 'reasoning', name: 'Reasoning Ability', subjectIds: ['reasoning'], count: 35, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 }
        ],
        allowedSubjectIds: ['english-language', 'quantitative-aptitude', 'reasoning']
      },
      {
        stageId: 'ibps-po-mains',
        name: 'Main Examination (Objective)',
        shortName: 'Mains',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 155,
        totalMarks: 200,
        durationMinutes: 180,
        marksPerQuestion: 1.29,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'reasoning', name: 'Reasoning & Computer Aptitude', subjectIds: ['reasoning', 'computer-science'], count: 45, marksPerQuestion: 1.33, negativeMarking: 0.33, sectionalTimingMinutes: 60 },
          { id: 'ga', name: 'General / Economy / Banking Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 35 },
          { id: 'english', name: 'English Language', subjectIds: ['english-language'], count: 35, marksPerQuestion: 1.14, negativeMarking: 0.28, sectionalTimingMinutes: 40 },
          { id: 'di', name: 'Data Analysis & Interpretation', subjectIds: ['quantitative-aptitude'], count: 35, marksPerQuestion: 1.71, negativeMarking: 0.43, sectionalTimingMinutes: 45 }
        ],
        allowedSubjectIds: ['reasoning', 'computer-science', 'general-knowledge', 'current-affairs', 'english-language', 'quantitative-aptitude']
      }
    ]
  },
  {
    examId: 'ibps-clerk',
    name: 'IBPS Clerk (Customer Service Associate)',
    shortName: 'IBPS Clerk',
    agency: 'IBPS',
    category: 'Banking',
    syllabusVersion: 'IBPS CRP CSA Official Pattern',
    officialNotificationUrl: 'https://www.ibps.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ibps-clerk-prelims',
        name: 'Preliminary Exam',
        shortName: 'Prelims',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 100,
        totalMarks: 100,
        durationMinutes: 60,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'english', name: 'English Language', subjectIds: ['english-language'], count: 30, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 },
          { id: 'quant', name: 'Numerical Ability', subjectIds: ['quantitative-aptitude'], count: 35, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 },
          { id: 'reasoning', name: 'Reasoning Ability', subjectIds: ['reasoning'], count: 35, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 }
        ],
        allowedSubjectIds: ['english-language', 'quantitative-aptitude', 'reasoning']
      },
      {
        stageId: 'ibps-clerk-mains',
        name: 'Main Examination',
        shortName: 'Mains',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 190,
        totalMarks: 200,
        durationMinutes: 160,
        marksPerQuestion: 1.05,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'ga', name: 'General / Financial Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 50, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 35 },
          { id: 'english', name: 'General English', subjectIds: ['english-language'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 35 },
          { id: 'reasoning', name: 'Reasoning Ability & Computer Aptitude', subjectIds: ['reasoning', 'computer-science'], count: 50, marksPerQuestion: 1.2, negativeMarking: 0.3, sectionalTimingMinutes: 45 },
          { id: 'quant', name: 'Quantitative Aptitude', subjectIds: ['quantitative-aptitude'], count: 50, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 45 }
        ],
        allowedSubjectIds: ['general-knowledge', 'current-affairs', 'english-language', 'reasoning', 'computer-science', 'quantitative-aptitude']
      }
    ]
  },
  {
    examId: 'ibps-rrb',
    name: 'IBPS RRB (Officer Scale I & Office Assistant)',
    shortName: 'IBPS RRB',
    agency: 'IBPS',
    category: 'Banking',
    syllabusVersion: 'IBPS CRP RRB Official Pattern',
    officialNotificationUrl: 'https://www.ibps.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ibps-rrb-prelims',
        name: 'Preliminary Exam (Scale I / Office Assistant)',
        shortName: 'Prelims',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 80,
        totalMarks: 80,
        durationMinutes: 45,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'reasoning', name: 'Reasoning', subjectIds: ['reasoning'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'quant', name: 'Quantitative Aptitude', subjectIds: ['quantitative-aptitude'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25 }
        ],
        allowedSubjectIds: ['reasoning', 'quantitative-aptitude']
      },
      {
        stageId: 'ibps-rrb-mains',
        name: 'Mains Exam (Scale I / Office Assistant)',
        shortName: 'Mains',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 200,
        totalMarks: 200,
        durationMinutes: 120,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'reasoning', name: 'Reasoning', subjectIds: ['reasoning'], count: 40, marksPerQuestion: 1.25, negativeMarking: 0.31 },
          { id: 'computer', name: 'Computer Knowledge', subjectIds: ['computer-science'], count: 40, marksPerQuestion: 0.5, negativeMarking: 0.12 },
          { id: 'ga', name: 'General Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'english', name: 'English Language', subjectIds: ['english-language'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'quant', name: 'Quantitative Aptitude', subjectIds: ['quantitative-aptitude'], count: 40, marksPerQuestion: 1.25, negativeMarking: 0.31 }
        ],
        allowedSubjectIds: ['reasoning', 'computer-science', 'general-knowledge', 'current-affairs', 'english-language', 'quantitative-aptitude']
      }
    ]
  },
  {
    examId: 'sbi-po',
    name: 'SBI PO (Probationary Officer)',
    shortName: 'SBI PO',
    agency: 'SBI',
    category: 'Banking',
    syllabusVersion: 'SBI PO Official Pattern',
    officialNotificationUrl: 'https://sbi.co.in/web/careers',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'sbi-po-prelims',
        name: 'Preliminary Exam',
        shortName: 'Prelims',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 100,
        totalMarks: 100,
        durationMinutes: 60,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'english', name: 'English Language', subjectIds: ['english-language'], count: 30, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 },
          { id: 'quant', name: 'Quantitative Aptitude', subjectIds: ['quantitative-aptitude'], count: 35, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 },
          { id: 'reasoning', name: 'Reasoning Ability', subjectIds: ['reasoning'], count: 35, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 }
        ],
        allowedSubjectIds: ['english-language', 'quantitative-aptitude', 'reasoning']
      },
      {
        stageId: 'sbi-po-mains',
        name: 'Mains Objective Test',
        shortName: 'Mains',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 155,
        totalMarks: 200,
        durationMinutes: 180,
        marksPerQuestion: 1.29,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'reasoning', name: 'Reasoning & Computer Aptitude', subjectIds: ['reasoning', 'computer-science'], count: 40, marksPerQuestion: 1.25, negativeMarking: 0.31, sectionalTimingMinutes: 50 },
          { id: 'di', name: 'Data Analysis & Interpretation', subjectIds: ['quantitative-aptitude'], count: 30, marksPerQuestion: 1.67, negativeMarking: 0.42, sectionalTimingMinutes: 45 },
          { id: 'ga', name: 'General / Economy / Banking Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 50, marksPerQuestion: 1.2, negativeMarking: 0.3, sectionalTimingMinutes: 45 },
          { id: 'english', name: 'English Language', subjectIds: ['english-language'], count: 35, marksPerQuestion: 1.14, negativeMarking: 0.28, sectionalTimingMinutes: 40 }
        ],
        allowedSubjectIds: ['reasoning', 'computer-science', 'quantitative-aptitude', 'general-knowledge', 'current-affairs', 'english-language']
      }
    ]
  },
  {
    examId: 'sbi-clerk',
    name: 'SBI Clerk (Junior Associate)',
    shortName: 'SBI Clerk',
    agency: 'SBI',
    category: 'Banking',
    syllabusVersion: 'SBI Junior Associates Pattern',
    officialNotificationUrl: 'https://sbi.co.in/web/careers',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'sbi-clerk-prelims',
        name: 'Preliminary Exam',
        shortName: 'Prelims',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 100,
        totalMarks: 100,
        durationMinutes: 60,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'english', name: 'English Language', subjectIds: ['english-language'], count: 30, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 },
          { id: 'quant', name: 'Numerical Ability', subjectIds: ['quantitative-aptitude'], count: 35, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 },
          { id: 'reasoning', name: 'Reasoning Ability', subjectIds: ['reasoning'], count: 35, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 }
        ],
        allowedSubjectIds: ['english-language', 'quantitative-aptitude', 'reasoning']
      },
      {
        stageId: 'sbi-clerk-mains',
        name: 'Main Examination',
        shortName: 'Mains',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 190,
        totalMarks: 200,
        durationMinutes: 160,
        marksPerQuestion: 1.05,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'te', 'hi'],
        sections: [
          { id: 'ga', name: 'General / Financial Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 50, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 35 },
          { id: 'english', name: 'General English', subjectIds: ['english-language'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 35 },
          { id: 'quant', name: 'Quantitative Aptitude', subjectIds: ['quantitative-aptitude'], count: 50, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 45 },
          { id: 'reasoning', name: 'Reasoning Ability & Computer Aptitude', subjectIds: ['reasoning', 'computer-science'], count: 50, marksPerQuestion: 1.2, negativeMarking: 0.3, sectionalTimingMinutes: 45 }
        ],
        allowedSubjectIds: ['general-knowledge', 'current-affairs', 'english-language', 'quantitative-aptitude', 'reasoning', 'computer-science']
      }
    ]
  },
  {
    examId: 'rbi-assistant',
    name: 'RBI Assistant',
    shortName: 'RBI Assistant',
    agency: 'RBI',
    category: 'Banking',
    syllabusVersion: 'RBI Assistant Official Pattern',
    officialNotificationUrl: 'https://opportunities.rbi.org.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'rbi-assistant-prelims',
        name: 'Preliminary Exam',
        shortName: 'Prelims',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 100,
        totalMarks: 100,
        durationMinutes: 60,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'english', name: 'English Language', subjectIds: ['english-language'], count: 30, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 },
          { id: 'quant', name: 'Numerical Ability', subjectIds: ['quantitative-aptitude'], count: 35, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 },
          { id: 'reasoning', name: 'Reasoning Ability', subjectIds: ['reasoning'], count: 35, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 }
        ],
        allowedSubjectIds: ['english-language', 'quantitative-aptitude', 'reasoning']
      },
      {
        stageId: 'rbi-assistant-mains',
        name: 'Main Examination',
        shortName: 'Mains',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 200,
        totalMarks: 200,
        durationMinutes: 135,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'reasoning', name: 'Test of Reasoning', subjectIds: ['reasoning'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 30 },
          { id: 'english', name: 'Test of English Language', subjectIds: ['english-language'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 30 },
          { id: 'quant', name: 'Test of Numerical Ability', subjectIds: ['quantitative-aptitude'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 30 },
          { id: 'ga', name: 'Test of General Awareness', subjectIds: ['general-knowledge', 'current-affairs'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 25 },
          { id: 'computer', name: 'Test of Computer Knowledge', subjectIds: ['computer-science'], count: 40, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 20 }
        ],
        allowedSubjectIds: ['reasoning', 'english-language', 'quantitative-aptitude', 'general-knowledge', 'current-affairs', 'computer-science']
      }
    ]
  },
  {
    examId: 'rbi-grade-b',
    name: 'RBI Grade B Officer (DR General)',
    shortName: 'RBI Grade B',
    agency: 'RBI',
    category: 'Banking',
    syllabusVersion: 'RBI Grade B Phase-I Official Pattern',
    officialNotificationUrl: 'https://opportunities.rbi.org.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'rbi-grade-b-phase1',
        name: 'Phase-I Preliminary Exam',
        shortName: 'Phase-I',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 200,
        totalMarks: 200,
        durationMinutes: 120,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'ga', name: 'General Awareness (Economy, Banking & CA)', subjectIds: ['general-knowledge', 'current-affairs'], count: 80, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 25 },
          { id: 'english', name: 'English Language', subjectIds: ['english-language'], count: 30, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 25 },
          { id: 'quant', name: 'Quantitative Aptitude', subjectIds: ['quantitative-aptitude'], count: 30, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 25 },
          { id: 'reasoning', name: 'Reasoning', subjectIds: ['reasoning'], count: 60, marksPerQuestion: 1, negativeMarking: 0.25, sectionalTimingMinutes: 45 }
        ],
        allowedSubjectIds: ['general-knowledge', 'current-affairs', 'english-language', 'quantitative-aptitude', 'reasoning']
      }
    ]
  },

  // ======================== STATE PSC & POLICE (AP & TELANGANA) ========================
  {
    examId: 'appsc-group-1',
    name: 'APPSC Group 1 Services',
    shortName: 'APPSC Group 1',
    agency: 'APPSC',
    category: 'State Govt',
    syllabusVersion: 'APPSC Group-I Screening Pattern',
    officialNotificationUrl: 'https://psc.ap.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'appsc-group1-prelims-p1',
        name: 'Prelims Paper-I (General Studies)',
        shortName: 'Prelims Paper-I',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 120,
        totalMarks: 120,
        durationMinutes: 120,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'history-polity', name: 'History & Indian Polity', subjectIds: ['general-knowledge'], topicIds: ['indian-history', 'indian-polity'], count: 60, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'economy-geo', name: 'Economy, Geography & AP Bifurcation', subjectIds: ['general-knowledge'], topicIds: ['indian-economy', 'geography'], count: 60, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['general-knowledge', 'current-affairs']
      },
      {
        stageId: 'appsc-group1-prelims-p2',
        name: 'Prelims Paper-II (General Aptitude & Science/Tech)',
        shortName: 'Prelims Paper-II',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 120,
        totalMarks: 120,
        durationMinutes: 120,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'mental-ability', name: 'General Mental Ability & Data Interpretation', subjectIds: ['reasoning', 'quantitative-aptitude'], count: 60, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'sci-tech-ca', name: 'Science & Tech and Current Events', subjectIds: ['general-science', 'current-affairs'], count: 60, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['reasoning', 'quantitative-aptitude', 'general-science', 'current-affairs']
      }
    ]
  },
  {
    examId: 'appsc-group-3',
    name: 'APPSC Group 3 (Panchayat Secretary)',
    shortName: 'APPSC Group 3',
    agency: 'APPSC',
    category: 'State Govt',
    syllabusVersion: 'APPSC Group-III Screening Pattern',
    officialNotificationUrl: 'https://psc.ap.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'appsc-group3-screening',
        name: 'Screening / Main Objective Paper',
        shortName: 'Screening Test',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'gs-ma', name: 'General Studies & Mental Ability', subjectIds: ['general-knowledge', 'reasoning', 'current-affairs'], count: 75, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'rural-dev', name: 'Rural Development & AP Panchayat Raj', subjectIds: ['general-knowledge'], topicIds: ['government-schemes', 'indian-polity', 'indian-economy'], count: 75, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['general-knowledge', 'reasoning', 'current-affairs', 'general-science']
      }
    ]
  },
  {
    examId: 'appsc-group-4',
    name: 'APPSC Group 4 (Junior Assistant cum Computer Assistant)',
    shortName: 'APPSC Group 4',
    agency: 'APPSC',
    category: 'State Govt',
    syllabusVersion: 'APPSC Group-IV Screening + Mains',
    officialNotificationUrl: 'https://psc.ap.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'appsc-group4-screening',
        name: 'Screening Test (GS + General English & Telugu)',
        shortName: 'Screening Test',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'te'],
        sections: [
          { id: 'gs-ma', name: 'General Studies & Mental Ability', subjectIds: ['general-knowledge', 'reasoning', 'current-affairs', 'general-science'], count: 100, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'english', name: 'General English', subjectIds: ['english-language'], count: 50, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['general-knowledge', 'reasoning', 'current-affairs', 'general-science', 'english-language']
      }
    ]
  },
  {
    examId: 'ap-sachivalayam',
    name: 'AP Grama / Ward Sachivalayam',
    shortName: 'AP Sachivalayam',
    agency: 'AP Govt',
    category: 'State Govt',
    syllabusVersion: 'AP Grama/Ward Sachivalayam Part A + Part B',
    officialNotificationUrl: 'https://gramasachivalayam.ap.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ap-sachivalayam-cbt',
        name: 'Category-I Written Exam (Part A + Part B)',
        shortName: 'Written Exam',
        examLevel: 'Graduate / 12th',
        qualifyingOnly: false,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0.25,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'part-a', name: 'Part A: General Studies & Mental Ability', subjectIds: ['general-knowledge', 'reasoning', 'current-affairs', 'general-science'], count: 75, marksPerQuestion: 1, negativeMarking: 0.25 },
          { id: 'part-b', name: 'Part B: History, Economy, Polity & Welfare Schemes', subjectIds: ['general-knowledge'], topicIds: ['indian-history', 'indian-polity', 'indian-economy', 'government-schemes'], count: 75, marksPerQuestion: 1, negativeMarking: 0.25 }
        ],
        allowedSubjectIds: ['general-knowledge', 'reasoning', 'current-affairs', 'general-science', 'quantitative-aptitude']
      }
    ]
  },
  {
    examId: 'ap-police',
    name: 'AP Police SI & Constable (SLPRB)',
    shortName: 'AP Police',
    agency: 'APSLPRB',
    category: 'State Govt',
    syllabusVersion: 'APSLPRB Official Prelims Pattern',
    officialNotificationUrl: 'https://slprb.ap.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ap-police-constable',
        name: 'Police Constable Preliminary Written Test',
        shortName: 'Constable Prelims',
        examLevel: '12th Pass',
        qualifyingOnly: true,
        totalQuestions: 200,
        totalMarks: 200,
        durationMinutes: 180,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'english', name: 'English', subjectIds: ['english-language'], count: 30, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'quant', name: 'Arithmetic & Test of Reasoning', subjectIds: ['quantitative-aptitude', 'reasoning'], count: 70, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'gs', name: 'General Science, History, Polity, Economy & CA', subjectIds: ['general-knowledge', 'general-science', 'current-affairs'], count: 100, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['english-language', 'quantitative-aptitude', 'reasoning', 'general-knowledge', 'general-science', 'current-affairs']
      },
      {
        stageId: 'ap-police-si',
        name: 'Sub-Inspector (SI) Preliminary Paper-I (Arithmetic & Reasoning)',
        shortName: 'SI Prelims Paper-I',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 100,
        totalMarks: 100,
        durationMinutes: 180,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'quant', name: 'Arithmetic Ability', subjectIds: ['quantitative-aptitude'], count: 50, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'reasoning', name: 'Test of Reasoning / Mental Ability', subjectIds: ['reasoning'], count: 50, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['quantitative-aptitude', 'reasoning']
      }
    ]
  },
  {
    examId: 'tgpsc-group-1',
    name: 'TGPSC Group 1 Services (Telangana)',
    shortName: 'TGPSC Group 1',
    agency: 'TGPSC',
    category: 'State Govt',
    syllabusVersion: 'TGPSC Group-I Prelims Pattern',
    officialNotificationUrl: 'https://www.tspsc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'tgpsc-group1-prelims',
        name: 'Preliminary Test (General Studies & Mental Ability)',
        shortName: 'Prelims',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'gs', name: 'General Studies, Polity, Economy & Telangana Movement', subjectIds: ['general-knowledge', 'current-affairs', 'general-science'], count: 120, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'reasoning', name: 'Logical Reasoning & Data Interpretation', subjectIds: ['reasoning', 'quantitative-aptitude'], count: 30, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['general-knowledge', 'current-affairs', 'general-science', 'reasoning', 'quantitative-aptitude']
      }
    ]
  },
  {
    examId: 'tgpsc-group-2',
    name: 'TGPSC Group 2 Services (Telangana)',
    shortName: 'TGPSC Group 2',
    agency: 'TGPSC',
    category: 'State Govt',
    syllabusVersion: 'TGPSC Group-II 4-Paper Pattern',
    officialNotificationUrl: 'https://www.tspsc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'tgpsc-group2-p1',
        name: 'Paper-I: General Studies & General Abilities',
        shortName: 'Paper-I (GS)',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'gs-ca', name: 'Current Affairs, History, Geography & Science', subjectIds: ['general-knowledge', 'current-affairs', 'general-science'], count: 110, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'ability', name: 'Logical Reasoning, Analytical Ability & Data Interpretation', subjectIds: ['reasoning', 'quantitative-aptitude'], count: 40, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['general-knowledge', 'current-affairs', 'general-science', 'reasoning', 'quantitative-aptitude']
      },
      {
        stageId: 'tgpsc-group2-p2',
        name: 'Paper-II: History, Polity & Society',
        shortName: 'Paper-II',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'history', name: 'Socio-Cultural History of India & Telangana', subjectIds: ['general-knowledge'], topicIds: ['indian-history'], count: 50, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'polity', name: 'Overview of Indian Constitution & Politics', subjectIds: ['general-knowledge'], topicIds: ['indian-polity'], count: 50, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'society', name: 'Social Structure, Issues & Public Policies', subjectIds: ['general-knowledge'], topicIds: ['government-schemes'], count: 50, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['general-knowledge']
      },
      {
        stageId: 'tgpsc-group2-p3',
        name: 'Paper-III: Economy & Development',
        shortName: 'Paper-III',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'economy', name: 'Indian Economy, Telangana Economy & Development Issues', subjectIds: ['general-knowledge'], topicIds: ['indian-economy', 'government-schemes'], count: 150, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['general-knowledge']
      }
    ]
  },
  {
    examId: 'tgpsc-group-3',
    name: 'TGPSC Group 3 Services (Telangana)',
    shortName: 'TGPSC Group 3',
    agency: 'TGPSC',
    category: 'State Govt',
    syllabusVersion: 'TGPSC Group-III 3-Paper Pattern',
    officialNotificationUrl: 'https://www.tspsc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'tgpsc-group3-p1',
        name: 'Paper-I: General Studies & General Abilities',
        shortName: 'Paper-I (GS)',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'gs', name: 'General Studies, Telangana Heritage & Current Affairs', subjectIds: ['general-knowledge', 'current-affairs', 'general-science'], count: 110, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'mental-ability', name: 'Mental Ability & Reasoning', subjectIds: ['reasoning', 'quantitative-aptitude'], count: 40, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['general-knowledge', 'current-affairs', 'general-science', 'reasoning', 'quantitative-aptitude']
      }
    ]
  },
  {
    examId: 'tgpsc-group-4',
    name: 'TGPSC Group 4 Services (Telangana)',
    shortName: 'TGPSC Group 4',
    agency: 'TGPSC',
    category: 'State Govt',
    syllabusVersion: 'TGPSC Group-IV Official Pattern',
    officialNotificationUrl: 'https://www.tspsc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'tgpsc-group4-p1',
        name: 'Paper-I: General Knowledge',
        shortName: 'Paper-I (GK)',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'gk', name: 'Current Affairs, International Relations, Science & History/Polity', subjectIds: ['general-knowledge', 'current-affairs', 'general-science'], count: 150, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['general-knowledge', 'current-affairs', 'general-science']
      },
      {
        stageId: 'tgpsc-group4-p2',
        name: 'Paper-II: Secretarial Abilities',
        shortName: 'Paper-II',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'te'],
        sections: [
          { id: 'mental-ability', name: 'Mental Ability & Numerical Ability', subjectIds: ['reasoning', 'quantitative-aptitude'], count: 100, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'comprehension', name: 'Comprehension & Rearrangement of Sentences', subjectIds: ['english-language'], count: 50, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['reasoning', 'quantitative-aptitude', 'english-language']
      }
    ]
  },
  {
    examId: 'ts-police',
    name: 'Telangana Police SI & Constable (TGLPRB)',
    shortName: 'Telangana Police',
    agency: 'TGLPRB',
    category: 'State Govt',
    syllabusVersion: 'TGLPRB Official Prelims Pattern',
    officialNotificationUrl: 'https://www.tslprb.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ts-police-prelims',
        name: 'Preliminary Written Test (SI / Constable)',
        shortName: 'Prelims',
        examLevel: '12th / Graduate',
        qualifyingOnly: true,
        totalQuestions: 200,
        totalMarks: 200,
        durationMinutes: 180,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'te'],
        sections: [
          { id: 'arithmetic', name: 'Arithmetic & Test of Reasoning / Mental Ability', subjectIds: ['quantitative-aptitude', 'reasoning'], count: 100, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'gs', name: 'General Studies (History, Polity, Economy, Science, Telangana)', subjectIds: ['general-knowledge', 'general-science', 'current-affairs'], count: 100, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['quantitative-aptitude', 'reasoning', 'general-knowledge', 'general-science', 'current-affairs']
      }
    ]
  },

  // ======================== UPSC, DEFENCE, TECHNICAL & TEACHING ========================
  {
    examId: 'upsc-cse',
    name: 'UPSC Civil Services (IAS / IPS / IFS)',
    shortName: 'UPSC CSE',
    agency: 'UPSC',
    category: 'UPSC & Defence',
    syllabusVersion: 'UPSC CSE Preliminary Pattern',
    officialNotificationUrl: 'https://upsc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'upsc-cse-gs1',
        name: 'Prelims Paper-I (General Studies)',
        shortName: 'Prelims GS-I',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 100,
        totalMarks: 200,
        durationMinutes: 120,
        marksPerQuestion: 2,
        negativeMarking: 0.66,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'gs-history-polity', name: 'History, Culture & Indian Polity', subjectIds: ['general-knowledge'], topicIds: ['indian-history', 'indian-polity', 'static-gk'], count: 40, marksPerQuestion: 2, negativeMarking: 0.66 },
          { id: 'gs-geo-eco-env', name: 'Geography, Economy & Environment', subjectIds: ['general-knowledge'], topicIds: ['geography', 'indian-economy', 'environment-ecology', 'government-schemes'], count: 40, marksPerQuestion: 2, negativeMarking: 0.66 },
          { id: 'gs-sci-ca', name: 'Science & Tech and Current Affairs', subjectIds: ['general-science', 'current-affairs'], count: 20, marksPerQuestion: 2, negativeMarking: 0.66 }
        ],
        allowedSubjectIds: ['general-knowledge', 'general-science', 'current-affairs']
      },
      {
        stageId: 'upsc-cse-csat',
        name: 'Prelims Paper-II (CSAT — Qualifying 33%)',
        shortName: 'CSAT',
        examLevel: 'Graduate',
        qualifyingOnly: true,
        totalQuestions: 80,
        totalMarks: 200,
        durationMinutes: 120,
        marksPerQuestion: 2.5,
        negativeMarking: 0.83,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'comprehension', name: 'Reading Comprehension', subjectIds: ['english-language'], count: 27, marksPerQuestion: 2.5, negativeMarking: 0.83 },
          { id: 'reasoning', name: 'Logical Reasoning & Analytical Ability', subjectIds: ['reasoning'], count: 27, marksPerQuestion: 2.5, negativeMarking: 0.83 },
          { id: 'numeracy', name: 'Basic Numeracy & Data Interpretation', subjectIds: ['quantitative-aptitude'], count: 26, marksPerQuestion: 2.5, negativeMarking: 0.83 }
        ],
        allowedSubjectIds: ['english-language', 'reasoning', 'quantitative-aptitude']
      }
    ]
  },
  {
    examId: 'upsc-nda',
    name: 'UPSC NDA & NA Examination',
    shortName: 'NDA',
    agency: 'UPSC',
    category: 'UPSC & Defence',
    syllabusVersion: 'UPSC NDA Official Pattern',
    officialNotificationUrl: 'https://upsc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'nda-maths',
        name: 'Paper-I: Mathematics',
        shortName: 'Mathematics',
        examLevel: '12th Pass',
        qualifyingOnly: false,
        totalQuestions: 120,
        totalMarks: 300,
        durationMinutes: 150,
        marksPerQuestion: 2.5,
        negativeMarking: 0.83,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'maths', name: 'NDA Mathematics (Algebra, Calculus, Trig, Matrices, Probability)', subjectIds: ['quantitative-aptitude'], count: 120, marksPerQuestion: 2.5, negativeMarking: 0.83 }
        ],
        allowedSubjectIds: ['quantitative-aptitude']
      },
      {
        stageId: 'nda-gat',
        name: 'Paper-II: General Ability Test (GAT)',
        shortName: 'GAT',
        examLevel: '12th Pass',
        qualifyingOnly: false,
        totalQuestions: 150,
        totalMarks: 600,
        durationMinutes: 150,
        marksPerQuestion: 4,
        negativeMarking: 1.33,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'english', name: 'Part A: English', subjectIds: ['english-language'], count: 50, marksPerQuestion: 4, negativeMarking: 1.33 },
          { id: 'science', name: 'Part B: Physics, Chemistry & General Science', subjectIds: ['general-science'], count: 50, marksPerQuestion: 4, negativeMarking: 1.33 },
          { id: 'gk', name: 'Part B: History, Geography & Current Events', subjectIds: ['general-knowledge', 'current-affairs'], count: 50, marksPerQuestion: 4, negativeMarking: 1.33 }
        ],
        allowedSubjectIds: ['english-language', 'general-science', 'general-knowledge', 'current-affairs']
      }
    ]
  },
  {
    examId: 'upsc-cds',
    name: 'UPSC CDS (Combined Defence Services)',
    shortName: 'CDS',
    agency: 'UPSC',
    category: 'UPSC & Defence',
    syllabusVersion: 'UPSC CDS Official Pattern',
    officialNotificationUrl: 'https://upsc.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'cds-gk',
        name: 'General Knowledge Paper',
        shortName: 'General Knowledge',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 120,
        totalMarks: 100,
        durationMinutes: 120,
        marksPerQuestion: 0.83,
        negativeMarking: 0.27,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'gk', name: 'History, Polity, Economy, Geography, Science & CA', subjectIds: ['general-knowledge', 'general-science', 'current-affairs'], count: 120, marksPerQuestion: 0.83, negativeMarking: 0.27 }
        ],
        allowedSubjectIds: ['general-knowledge', 'general-science', 'current-affairs']
      },
      {
        stageId: 'cds-english',
        name: 'English Paper',
        shortName: 'English',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 120,
        totalMarks: 100,
        durationMinutes: 120,
        marksPerQuestion: 0.83,
        negativeMarking: 0.27,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en'],
        sections: [
          { id: 'english', name: 'English Comprehension & Grammar', subjectIds: ['english-language'], count: 120, marksPerQuestion: 0.83, negativeMarking: 0.27 }
        ],
        allowedSubjectIds: ['english-language']
      },
      {
        stageId: 'cds-maths',
        name: 'Elementary Mathematics Paper',
        shortName: 'Mathematics',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 100,
        totalMarks: 100,
        durationMinutes: 120,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'maths', name: 'Elementary Mathematics', subjectIds: ['quantitative-aptitude'], count: 100, marksPerQuestion: 1, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['quantitative-aptitude']
      }
    ]
  },
  {
    examId: 'afcat',
    name: 'AFCAT (Air Force Common Admission Test)',
    shortName: 'AFCAT',
    agency: 'IAF',
    category: 'UPSC & Defence',
    syllabusVersion: 'AFCAT Official 100-Q CBT',
    officialNotificationUrl: 'https://afcat.cdac.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'afcat-cbt',
        name: 'AFCAT Online CBT',
        shortName: 'Online CBT',
        examLevel: 'Graduate',
        qualifyingOnly: false,
        totalQuestions: 100,
        totalMarks: 300,
        durationMinutes: 120,
        marksPerQuestion: 3,
        negativeMarking: 1,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en'],
        sections: [
          { id: 'english', name: 'Verbal Ability in English', subjectIds: ['english-language'], count: 30, marksPerQuestion: 3, negativeMarking: 1 },
          { id: 'ga', name: 'General Awareness (Defence, Sports, History, Science)', subjectIds: ['general-knowledge', 'general-science', 'current-affairs'], count: 25, marksPerQuestion: 3, negativeMarking: 1 },
          { id: 'quant', name: 'Numerical Ability', subjectIds: ['quantitative-aptitude'], count: 20, marksPerQuestion: 3, negativeMarking: 1 },
          { id: 'reasoning', name: 'Reasoning & Military Aptitude Test', subjectIds: ['reasoning'], count: 25, marksPerQuestion: 3, negativeMarking: 1 }
        ],
        allowedSubjectIds: ['english-language', 'general-knowledge', 'general-science', 'current-affairs', 'quantitative-aptitude', 'reasoning']
      }
    ]
  },
  {
    examId: 'gate-cs',
    name: 'GATE (Computer Science & IT / General Aptitude)',
    shortName: 'GATE CS',
    agency: 'IIT/IISc',
    category: 'Technical & Engineering',
    syllabusVersion: 'GATE Official 65-Question CBT',
    officialNotificationUrl: 'https://gate2026.iitg.ac.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'gate-cs-cbt',
        name: 'GATE CS CBT (GA + Core Computer Science)',
        shortName: 'GATE CS',
        examLevel: 'B.Tech / Engineering',
        qualifyingOnly: false,
        totalQuestions: 65,
        totalMarks: 100,
        durationMinutes: 180,
        marksPerQuestion: 1.54,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ', 'MSQ', 'NAT'],
        languages: ['en'],
        note: 'Contains 1-mark & 2-mark MCQ, MSQ, and NAT questions. Negative marking applies to MCQs only (1/3rd for 1-mark, 2/3rd for 2-mark).',
        sections: [
          { id: 'ga', name: 'General Aptitude (Verbal + Quantitative)', subjectIds: ['english-language', 'quantitative-aptitude', 'reasoning'], count: 10, marksPerQuestion: 1.5, negativeMarking: 0.5 },
          { id: 'cs-core', name: 'Core CS (DS, Algo, OS, DBMS, CN, TOC, Compiler, Digital Logic)', subjectIds: ['computer-science'], count: 55, marksPerQuestion: 1.55, negativeMarking: 0.33 }
        ],
        allowedSubjectIds: ['english-language', 'quantitative-aptitude', 'reasoning', 'computer-science']
      }
    ]
  },
  {
    examId: 'isro-icrb',
    name: 'ISRO ICRB Scientist / Engineer (Computer Science & Technical)',
    shortName: 'ISRO CS / Scientist',
    agency: 'ISRO',
    category: 'Technical & Engineering',
    syllabusVersion: 'ISRO ICRB Revised Part A + Part B Pattern',
    officialNotificationUrl: 'https://www.isro.gov.in/Careers.html',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'isro-icrb-cs',
        name: 'Scientist/Engineer SC (Computer Science) Written Test',
        shortName: 'Scientist/Engineer CS',
        examLevel: 'B.Tech / B.E.',
        qualifyingOnly: false,
        totalQuestions: 95,
        totalMarks: 100,
        durationMinutes: 120,
        marksPerQuestion: 1,
        negativeMarking: 0.33,
        supportedQuestionTypes: ['MCQ', 'NAT'],
        languages: ['en'],
        sections: [
          { id: 'cs-tech', name: 'Part A: Core Computer Science & Engineering', subjectIds: ['computer-science'], count: 80, marksPerQuestion: 1, negativeMarking: 0.33 },
          { id: 'aptitude', name: 'Part B: Aptitude & Ability Test', subjectIds: ['quantitative-aptitude', 'reasoning'], count: 15, marksPerQuestion: 1.33, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['computer-science', 'quantitative-aptitude', 'reasoning']
      }
    ]
  },
  {
    examId: 'drdo-ceptam',
    name: 'DRDO CEPTAM (STA-B & Technician-A)',
    shortName: 'DRDO CEPTAM',
    agency: 'DRDO',
    category: 'Technical & Engineering',
    syllabusVersion: 'DRDO CEPTAM Tier-I Pattern',
    officialNotificationUrl: 'https://www.drdo.gov.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'drdo-ceptam-tier1',
        name: 'Tier-I Screening CBT (Non-Technical)',
        shortName: 'Tier-I CBT',
        examLevel: 'Diploma / B.Sc / ITI',
        qualifyingOnly: true,
        totalQuestions: 120,
        totalMarks: 120,
        durationMinutes: 90,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'quant', name: 'Quantitative Ability / Aptitude', subjectIds: ['quantitative-aptitude'], count: 30, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'reasoning', name: 'General Intelligence & Reasoning', subjectIds: ['reasoning'], count: 30, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'ga-science', name: 'General Awareness & General Science', subjectIds: ['general-knowledge', 'general-science', 'current-affairs'], count: 35, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'english', name: 'English Language', subjectIds: ['english-language'], count: 25, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['quantitative-aptitude', 'reasoning', 'general-knowledge', 'general-science', 'current-affairs', 'english-language']
      }
    ]
  },
  {
    examId: 'ugc-net',
    name: 'UGC NET (Paper-I General Paper)',
    shortName: 'UGC NET',
    agency: 'NTA',
    category: 'Teaching & Research',
    syllabusVersion: 'NTA UGC NET Paper-I Pattern',
    officialNotificationUrl: 'https://ugcnet.nta.ac.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ugc-net-paper1',
        name: 'Paper-I: Teaching & Research Aptitude',
        shortName: 'Paper-I',
        examLevel: 'Postgraduate',
        qualifyingOnly: false,
        totalQuestions: 50,
        totalMarks: 100,
        durationMinutes: 60,
        marksPerQuestion: 2,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi'],
        sections: [
          { id: 'aptitude-reasoning', name: 'Teaching/Research Aptitude, Reasoning & DI', subjectIds: ['reasoning', 'quantitative-aptitude'], count: 25, marksPerQuestion: 2, negativeMarking: 0 },
          { id: 'ict-env-rc', name: 'ICT, Higher Education, Environment & Comprehension', subjectIds: ['computer-science', 'general-knowledge', 'english-language'], count: 25, marksPerQuestion: 2, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['reasoning', 'quantitative-aptitude', 'computer-science', 'general-knowledge', 'english-language']
      }
    ]
  },
  {
    examId: 'ctet',
    name: 'CTET (Central Teacher Eligibility Test)',
    shortName: 'CTET',
    agency: 'CBSE',
    category: 'Teaching & Research',
    syllabusVersion: 'CBSE CTET Paper-I & II Pattern',
    officialNotificationUrl: 'https://ctet.nic.in/',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    stages: [
      {
        stageId: 'ctet-paper1',
        name: 'Paper-I (Classes I–V Primary Stage)',
        shortName: 'Paper-I',
        examLevel: '12th + D.El.Ed / B.Ed',
        qualifyingOnly: true,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi', 'te'],
        sections: [
          { id: 'cdp', name: 'Child Development & Pedagogy', subjectIds: ['general-knowledge', 'reasoning'], count: 30, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'lang1', name: 'Language I (Comprehension & Pedagogy)', subjectIds: ['english-language'], count: 30, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'lang2', name: 'Language II (English)', subjectIds: ['english-language'], count: 30, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'maths', name: 'Mathematics', subjectIds: ['quantitative-aptitude'], count: 30, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'evs', name: 'Environmental Studies', subjectIds: ['general-science', 'general-knowledge'], topicIds: ['environment-ecology'], count: 30, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['general-knowledge', 'reasoning', 'english-language', 'quantitative-aptitude', 'general-science']
      },
      {
        stageId: 'ctet-paper2',
        name: 'Paper-II (Classes VI–VIII Elementary Stage)',
        shortName: 'Paper-II',
        examLevel: 'Graduate + B.Ed',
        qualifyingOnly: true,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerQuestion: 1,
        negativeMarking: 0,
        supportedQuestionTypes: ['MCQ', 'COMPREHENSION'],
        languages: ['en', 'hi', 'te'],
        sections: [
          { id: 'cdp', name: 'Child Development & Pedagogy', subjectIds: ['general-knowledge', 'reasoning'], count: 30, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'lang1', name: 'Language I & II (English)', subjectIds: ['english-language'], count: 60, marksPerQuestion: 1, negativeMarking: 0 },
          { id: 'math-sci', name: 'Mathematics & Science / Social Studies', subjectIds: ['quantitative-aptitude', 'general-science', 'general-knowledge'], count: 60, marksPerQuestion: 1, negativeMarking: 0 }
        ],
        allowedSubjectIds: ['general-knowledge', 'reasoning', 'english-language', 'quantitative-aptitude', 'general-science']
      }
    ]
  }
];
