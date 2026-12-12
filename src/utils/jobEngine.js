/**
 * ExamQuestHub — Qualification Classification, Search, Filtering & Normalization Engine
 *
 * Pure JavaScript (browser + Node.js compatible) so UI pages, Admin validation,
 * Firestore normalization, and automated tests share identical business logic.
 *
 * Rules:
 * - Never fabricate missing job information; display 'Not specified' in UI when absent.
 * - Classify jobs primarily by official minimum qualification & eligibility criteria,
 *   not blindly by job title.
 * - Expired jobs (after last date in IST) must never appear as Application Open.
 */

import {
  getEffectiveStatus,
  getApplicationStartDate,
  getApplicationLastDate,
  normalizeDateIST,
  getTodayIST,
  isJobOpen,
  isJobUpcoming,
  isJobClosed,
  isClosingSoon
} from './notificationStatus.js';

export const NOT_SPECIFIED_LABEL = 'Not specified';

export const QUALIFICATION_CATEGORIES = [
  {
    id: '10th',
    code: '10TH',
    label: '10th Pass Jobs',
    shortLabel: '10th Pass',
    description: 'SSC-qualified, Railway Group D, MTS, Peon, Office Assistant & eligible Constable posts',
    examples: ['Railway Group D', 'SSC MTS', 'Peon / Attendant', 'Office Assistant', 'Constable']
  },
  {
    id: '12th',
    code: '12TH',
    label: '12th Pass Jobs',
    shortLabel: '12th Pass',
    description: 'SSC CHSL, Stenographer, Police Constable, RRB NTPC UG & Postal recruitment',
    examples: ['SSC CHSL', 'SSC Stenographer', 'Police Constable', 'RRB NTPC UG', 'Postal GDS/PA']
  },
  {
    id: 'diploma',
    code: 'DIPLOMA',
    label: 'Diploma Jobs',
    shortLabel: 'Diploma',
    description: 'Polytechnic, Junior Engineer (JE), Technical Assistant & Diploma Engineering posts',
    examples: ['Junior Engineer (JE)', 'Polytechnic', 'Technical Assistant', 'Technician']
  },
  {
    id: 'iti',
    code: 'ITI',
    label: 'ITI Jobs',
    shortLabel: 'ITI / Trade',
    description: 'Railway Technician, Apprentice, Electrician, Fitter & trade-based recruitment',
    examples: ['Railway Technician', 'Apprentice', 'Electrician', 'Fitter', 'Trade Posts']
  },
  {
    id: 'graduate',
    code: 'DEGREE',
    label: 'Degree / Graduate Jobs',
    shortLabel: 'Graduate',
    description: 'SSC CGL, Banking PO/Clerk, UPSC, State PSC, RRB NTPC Graduate & Insurance',
    examples: ['SSC CGL', 'Bank PO / Clerk', 'UPSC / State PSC', 'RRB NTPC Graduate', 'Insurance AO']
  },
  {
    id: 'btech',
    code: 'B.TECH',
    label: 'B.Tech / Engineering Jobs',
    shortLabel: 'B.Tech / B.E',
    description: 'GATE, PSU, ISRO, DRDO, BHEL, BEL, NIC, Software Engineer & Technical Officer',
    examples: ['GATE / PSU', 'ISRO / DRDO', 'BHEL / BEL / NIC', 'Software Engineer', 'Technical Officer']
  },
  {
    id: 'postgraduate',
    code: 'PG',
    label: 'Postgraduate Jobs',
    shortLabel: 'Postgraduate',
    description: 'M.Tech, M.Sc, MBA, MCA, MA, M.Com & Master-level specialist recruitment',
    examples: ['M.Tech / M.Sc', 'MBA / Finance', 'MCA / IT', 'MA / M.Com', 'Research Fellow']
  },
  {
    id: 'professional',
    code: 'PROF',
    label: 'Professional Qualification Jobs',
    shortLabel: 'Professional',
    description: 'B.Ed, D.Ed, Nursing, Pharmacy, Law (LLB), CA / CMA & specialist credentials',
    examples: ['B.Ed / D.Ed Teaching', 'Staff Nurse / GNM', 'Pharmacist', 'Law Officer / LLB', 'CA / ICWA']
  }
];

export const QUALIFICATION_MAP = Object.fromEntries(
  QUALIFICATION_CATEGORIES.map((c) => [c.id, c])
);

export const JOB_TYPES = ['Government', 'Private'];

export const JOB_SECTORS = [
  'Central Government',
  'State Government',
  'PSU',
  'Banking',
  'Railway',
  'Defence',
  'Teaching',
  'Private Sector'
];

export const EXPERIENCE_OPTIONS = [
  { id: 'All', label: 'All Experience Levels' },
  { id: 'Freshers', label: 'Freshers Eligible' },
  { id: 'Experienced', label: 'Experienced Required' }
];

export const INDIAN_STATES = [
  'All India',
  'Andhra Pradesh',
  'Telangana',
  'Karnataka',
  'Tamil Nadu',
  'Maharashtra',
  'Delhi NCR',
  'Uttar Pradesh',
  'Kerala',
  'Gujarat',
  'Rajasthan',
  'West Bengal',
  'Madhya Pradesh',
  'Bihar',
  'Odisha',
  'Punjab',
  'Haryana',
  'Assam',
  'Jharkhand',
  'Chhattisgarh',
  'Uttarakhand',
  'Himachal Pradesh',
  'Jammu & Kashmir'
];

function getText(val, lang = 'en') {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number') return String(val);
  if (typeof val === 'object') {
    const preferred = val[lang];
    if (typeof preferred === 'string' && preferred.trim()) return preferred.trim();
    if (typeof val.en === 'string' && val.en.trim()) return val.en.trim();
    if (typeof val.te === 'string' && val.te.trim()) return val.te.trim();
    const first = Object.values(val).find((v) => typeof v === 'string' && v.trim());
    return first ? first.trim() : '';
  }
  return String(val).trim();
}

export function normalizeCanonicalQualId(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (s === '10th' || s === '10' || s.includes('matric') || s === 'sslc') return '10th';
  if (s === '12th' || s === '12' || s === '10+2' || s.includes('inter') || s === 'hsc') return '12th';
  if (s.includes('iti') || s.includes('ncvt') || s.includes('scvt')) return 'iti';
  if (s.includes('diploma') || s.includes('polytechnic')) return 'diploma';
  if (s.includes('b.tech') || s === 'btech' || s === 'be' || s.includes('b.e') || s.includes('engineering')) return 'btech';
  if (s.includes('postgrad') || s === 'pg' || s.includes('master') || s === 'mtech' || s === 'mba' || s === 'mca' || s === 'msc') return 'postgraduate';
  if (s.includes('prof') || s.includes('b.ed') || s.includes('d.ed') || s.includes('nurs') || s.includes('pharm') || s.includes('law') || s === 'ca') return 'professional';
  if (s.includes('grad') || s.includes('degree') || s.includes('bachelor')) return 'graduate';
  return null;
}

/**
 * Classifies a job into one or more canonical qualification categories based on
 * official eligibility criteria (qualifications[], minimumQualification, qualification text,
 * streams, specialization, certifications) — NOT merely the job title.
 */
export function classifyJobQualifications(job) {
  if (!job || typeof job !== 'object') {
    return { categories: [], source: 'none' };
  }

  const matched = new Set();

  // 1. Explicit canonical qualifications array saved on the record
  if (Array.isArray(job.qualifications) && job.qualifications.length > 0) {
    job.qualifications.forEach((q) => {
      const id = normalizeCanonicalQualId(q);
      if (id) matched.add(id);
    });
  }

  // 2. Explicit minimumQualification field
  if (job.minimumQualification) {
    const minId = normalizeCanonicalQualId(job.minimumQualification);
    if (minId) matched.add(minId);
  }

  if (matched.size > 0) {
    return { categories: Array.from(matched), source: 'explicit' };
  }

  // 3. Official eligibility text analysis (qualification EN/TE + streams + specialization + certifications)
  const qualTextEn = getText(job.qualification, 'en');
  const qualTextTe = getText(job.qualification, 'te');
  const streamsText = Array.isArray(job.streams) ? job.streams.join(' ') : String(job.streams || '');
  const specText = getText(job.specialization, 'en');
  const certText = Array.isArray(job.certifications) ? job.certifications.join(' ') : String(job.certifications || '');

  const eligibilityBlob = [qualTextEn, qualTextTe, streamsText, specText, certText]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (eligibilityBlob.trim()) {
    // 10th Pass (distinguish "10th / SSC Pass / Matriculation" from "SSC CGL/CHSL")
    if (
      /(?:10th|tenth|class\s*10\b|matriculation|matric\b|sslc\b|high\s*school\b|\bssc\s*(?:pass|qualified|qualification|or\s*equivalent)\b|10వ\s*తరగతి|పదో\s*తరగతి)/i.test(
        eligibilityBlob
      )
    ) {
      matched.add('10th');
    }

    // 12th Pass
    if (
      /(?:12th|twelfth|10\s*\+\s*2|class\s*12\b|intermediate\b|higher\s*secondary|senior\s*secondary|\bhsc\b|ఇంటర్మీడియట్|12వ\s*తరగతి)/i.test(
        eligibilityBlob
      )
    ) {
      matched.add('12th');
    }

    // ITI
    if (
      /(?:\biti\b|\bncvt\b|\bscvt\b|industrial\s*training|trade\s*certificate|act\s*apprentice|electrician\s*trade|fitter\s*trade|welder\s*trade|machinist)/i.test(
        eligibilityBlob
      )
    ) {
      matched.add('iti');
    }

    // Diploma (avoid false-matching PG Diploma alone unless general Diploma is also specified)
    const strippedPgDiploma = eligibilityBlob.replace(/pg\s*diploma|post\s*graduate\s*diploma/gi, '');
    if (/(?:\bdiploma\b|polytechnic|\bd\.eng\b|డిప్లొమా)/i.test(strippedPgDiploma)) {
      matched.add('diploma');
    }

    // B.Tech / Engineering
    const requiresBtech =
      /(?:\bb\.?\s*tech\b|\bb\.?\s*e\.?\b|bachelor\s*of\s*(?:engineering|technology)|engineering\s*(?:degree|graduate)|gate\s*(?:score|qualified)|amie\b|బీటెక్|బి\.టెక్)/i.test(
        eligibilityBlob
      );
    if (requiresBtech) {
      matched.add('btech');
    }

    // Postgraduate
    if (
      /(?:post\s*-?\s*graduat|\bpg\s*degree\b|pg\s*diploma|post\s*graduate\s*diploma|\bm\.?\s*tech\b|\bm\.?\s*e\.?\b|\bm\.?\s*sc\b|\bmba\b|\bmca\b|\bm\.?\s*com\b|\bm\.?\s*a\.?\b|master'?s?\s*degree|పోస్ట్\s*గ్రాడ్యుయేట్)/i.test(
        eligibilityBlob
      )
    ) {
      matched.add('postgraduate');
    }

    // Professional Qualifications
    if (
      /(?:\bb\.?\s*ed\b|\bd\.?\s*ed\b|\bd\.?\s*el\.?\s*ed\b|\bb\.?\s*el\.?\s*ed\b|\bnursing\b|\bgnm\b|\banm\b|\bb\.?\s*sc\s*nursing\b|\bpharmac(?:y|ist)\b|\bb\.?\s*pharm\b|\bd\.?\s*pharm\b|\bllb\b|\bll\.?\s*m\b|\blaw\s*(?:degree|graduate)\b|\bchartered\s*accountant\b|\bicwa\b|\bcma\b|\bicai\b|\bmbbs\b|\bbds\b|\bbams\b|\bbhms\b|\bca\s*(?:inter|final|qualified)\b)/i.test(
        eligibilityBlob
      )
    ) {
      matched.add('professional');
    }

    // Graduate / Any Bachelor's Degree
    // Crucial: Only assign 'graduate' if general graduation/bachelor's degree is explicitly allowed,
    // OR if B.Sc/B.Com/BA/BBA/BCA is mentioned — NOT merely because B.Tech is mentioned!
    const explicitlyAnyGraduate =
      /(?:any\s*(?:bachelor|graduate|degree)|graduate\s*(?:in\s*any|from\s*recogni[sz]ed)|graduation\b|bachelor'?s?\s*degree\s*(?:in\s*any|from\s*recogni[sz]ed)|(?:\bdegree\b(?!.*engineering))|\bb\.?\s*sc\b|\bb\.?\s*com\b|\bb\.?\s*a\.?\b|\bbba\b|\bbca\b|డిగ్రీ|గ్రాడ్యుయేషన్)/i.test(
        eligibilityBlob
      );

    if (explicitlyAnyGraduate) {
      // Avoid adding 'graduate' if the ONLY degree phrase is "B.Sc Nursing" (handled by professional) unless "any degree" is also stated
      const onlyNursingBsc =
        /\bb\.?\s*sc\s*nursing\b/i.test(eligibilityBlob) &&
        !/(?:any\s*(?:bachelor|graduate|degree)|graduate\s*in\s*any|\bb\.?\s*com\b|\bbba\b|\bbca\b)/i.test(
          eligibilityBlob
        );
      if (!onlyNursingBsc) {
        matched.add('graduate');
      }
    }

    if (matched.size > 0) {
      return { categories: Array.from(matched), source: 'eligibility-text' };
    }
  }

  // 4. Fallback to well-defined official exam standards when qualification text is unavailable
  const examHint = [getText(job.examName), getText(job.title), job.category]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (/\b(?:group[\s-]*d|ssc\s*mts|peon|attendant|multi\s*tasking)\b/i.test(examHint)) {
    matched.add('10th');
  } else if (/\b(?:ssc\s*chsl|stenographer|ntpc\s*(?:ug|under\s*graduate)|10\+2)\b/i.test(examHint)) {
    matched.add('12th');
  } else if (/\b(?:isro|drdo|bhel|bel|gate|nic\s*scientist|engineering\s*trainee)\b/i.test(examHint)) {
    matched.add('btech');
  } else if (/\b(?:ssc\s*cgl|upsc|state\s*psc|appsc|tspsc|tgpsc|ibps|sbi\s*po|sbi\s*clerk|ntpc\s*graduate)\b/i.test(examHint)) {
    matched.add('graduate');
  } else if (/\b(?:tet|dsc|trt|ctet|nurse|pharmacist|law\s*officer)\b/i.test(examHint)) {
    matched.add('professional');
  }

  return {
    categories: Array.from(matched),
    source: matched.size > 0 ? 'exam-criteria' : 'unclassified'
  };
}

/**
 * Infers jobType ('Government' | 'Private') and sector from explicit fields or org/category metadata.
 */
export function inferJobTypeAndSector(job) {
  const rawType = String(job?.jobType || '').trim();
  const rawSector = String(job?.sector || '').trim();
  const cat = String(job?.category || '').toLowerCase();
  const region = String(job?.region || '').toLowerCase();
  const org = getText(job?.organization, 'en').toLowerCase();
  const title = getText(job?.title, 'en').toLowerCase();
  const combined = `${cat} ${org} ${title}`;

  let jobType = rawType;
  if (!jobType) {
    if (rawSector.toLowerCase().includes('private') || cat.includes('private')) {
      jobType = 'Private';
    } else {
      jobType = 'Government';
    }
  }

  let sector = rawSector;
  if (!sector) {
    if (jobType === 'Private') {
      sector = 'Private Sector';
    } else if (cat.includes('rail') || cat.includes('rrb') || /\brrb\b|railway/i.test(combined)) {
      sector = 'Railway';
    } else if (cat.includes('bank') || /\bibps\b|\bsbi\b|\brbi\b|\bnabard\b|bank/i.test(combined)) {
      sector = 'Banking';
    } else if (cat.includes('defen') || /\bcrpf\b|\bbsf\b|\bcisf\b|\bnia\b|\barmy\b|\bnavy\b|\bair\s*force\b|police|constable/i.test(combined)) {
      sector = 'Defence';
    } else if (cat.includes('teach') || /\btet\b|\bdsc\b|\bkvs\b|\bnvs\b|teacher|professor/i.test(combined)) {
      sector = 'Teaching';
    } else if (/\bpsu\b|\bbhel\b|\bbel\b|\bntpc\s*limited\b|\bongc\b|\biocl\b|\bgail\b|\bsail\b|\bhal\b|\bisro\b|\bdrdo\b/i.test(combined)) {
      sector = 'PSU';
    } else if (
      cat.includes('state') ||
      region === 'andhra pradesh' ||
      region === 'telangana' ||
      /\bappsc\b|\btspsc\b|\btgpsc\b/i.test(combined)
    ) {
      sector = 'State Government';
    } else {
      sector = 'Central Government';
    }
  }

  return { jobType, sector };
}

/**
 * Parses a numeric count out of a vacancies string or number.
 */
export function parseVacancyCount(job) {
  if (typeof job?.vacanciesCount === 'number' && Number.isFinite(job.vacanciesCount)) {
    return job.vacanciesCount;
  }
  const raw = String(job?.vacancies ?? '').replace(/,/g, '');
  const match = raw.match(/\d+/);
  return match ? parseInt(match[0], 10) : 0;
}

/**
 * Parses numeric monthly salary range [min, max] from explicit numbers or formatted salary string.
 */
export function parseSalaryRange(job) {
  const explicitMin = Number(job?.salaryMin);
  const explicitMax = Number(job?.salaryMax);
  if (Number.isFinite(explicitMin) && explicitMin > 0) {
    return {
      min: explicitMin,
      max: Number.isFinite(explicitMax) && explicitMax >= explicitMin ? explicitMax : explicitMin
    };
  }

  const salaryStr = getText(job?.salary, 'en');
  if (!salaryStr) return { min: 0, max: 0 };

  const nums = [];
  const cleaned = salaryStr.replace(/,/g, '');
  const regex = /(\d+(?:\.\d+)?)\s*(k|lakh|lakhs|lpa)?/gi;
  let m;
  while ((m = regex.exec(cleaned)) !== null) {
    let val = parseFloat(m[1]);
    const unit = (m[2] || '').toLowerCase();
    if (unit === 'k') val *= 1000;
    else if (unit === 'lakh' || unit === 'lakhs') val *= 100000;
    else if (unit === 'lpa') val = Math.round((val * 100000) / 12);
    // Ignore tiny pay-level numbers like "Level 7" or "7th CPC"
    if (val >= 5000) nums.push(Math.round(val));
  }

  if (nums.length === 0) return { min: 0, max: 0 };
  return {
    min: Math.min(...nums),
    max: Math.max(...nums)
  };
}

/**
 * Parses age range [min, max] from explicit numbers or formatted ageLimit text.
 */
export function parseAgeRange(job) {
  const explicitMin = Number(job?.ageMin);
  const explicitMax = Number(job?.ageMax);
  if (
    (Number.isFinite(explicitMin) && explicitMin > 0) ||
    (Number.isFinite(explicitMax) && explicitMax > 0)
  ) {
    return {
      min: Number.isFinite(explicitMin) && explicitMin > 0 ? explicitMin : null,
      max: Number.isFinite(explicitMax) && explicitMax > 0 ? explicitMax : null
    };
  }

  const ageStr = getText(job?.ageLimit, 'en');
  if (!ageStr) return { min: null, max: null };

  const rangeMatch = ageStr.match(/(\d{2})\s*(?:-|to|–)\s*(\d{2})/i);
  if (rangeMatch) {
    return {
      min: parseInt(rangeMatch[1], 10),
      max: parseInt(rangeMatch[2], 10)
    };
  }
  const maxMatch = ageStr.match(/(?:max(?:imum)?|up\s*to|below)\s*(\d{2})/i);
  if (maxMatch) {
    return { min: null, max: parseInt(maxMatch[1], 10) };
  }
  return { min: null, max: null };
}

/**
 * Computes days left until closing date in IST (negative if already closed).
 */
export function getDaysRemainingIST(job, now = new Date()) {
  const last = normalizeDateIST(getApplicationLastDate(job));
  const today = getTodayIST(now);
  if (!last || !today) return null;
  const [ty, tm, td] = today.split('-').map(Number);
  const [ly, lm, ld] = last.split('-').map(Number);
  return Math.round((Date.UTC(ly, lm - 1, ld) - Date.UTC(ty, tm - 1, td)) / 86400000);
}

/**
 * Extracts normalized locations list (state, city, region) from a job record.
 */
export function extractJobLocations(job) {
  const list = new Set();
  if (Array.isArray(job?.locations)) {
    job.locations.forEach((loc) => {
      const s = String(loc || '').trim();
      if (s) list.add(s);
    });
  }
  if (job?.state) list.add(String(job.state).trim());
  if (job?.city) list.add(String(job.city).trim());
  if (job?.region) list.add(String(job.region).trim());
  if (job?.location) {
    if (typeof job.location === 'string' && job.location.trim()) {
      list.add(job.location.trim());
    }
  }
  return Array.from(list).filter(Boolean);
}

/**
 * Normalizes a job record for consistent presentation without fabricating missing info.
 */
export function normalizeJobRecord(job, lang = 'en', now = new Date()) {
  if (!job || typeof job !== 'object') return null;

  const { categories: qualificationCategories, source: classificationSource } =
    classifyJobQualifications(job);
  const { jobType, sector } = inferJobTypeAndSector(job);
  const vacanciesCount = parseVacancyCount(job);
  const salaryRange = parseSalaryRange(job);
  const ageRange = parseAgeRange(job);
  const locations = extractJobLocations(job);
  const effectiveStatus = getEffectiveStatus(job, now);
  const open = isJobOpen(job, now);
  const upcoming = isJobUpcoming(job, now);
  const closed = isJobClosed(job, now);
  const closingSoon = isClosingSoon(job, 7, now);
  const daysRemaining = getDaysRemainingIST(job, now);

  const rawExp = String(job.experienceLevel || job.experience || '').trim();
  let experienceLevel = 'Freshers';
  if (rawExp) {
    if (/fresher|0\s*year|no\s*experience|any/i.test(rawExp)) {
      experienceLevel = 'Freshers';
    } else if (/\d+\s*\+?\s*year|experienced|mandatory/i.test(rawExp)) {
      experienceLevel = 'Experienced';
    }
  }

  return {
    ...job,
    titleText: getText(job.title, lang) || NOT_SPECIFIED_LABEL,
    organizationText: getText(job.organization, lang) || NOT_SPECIFIED_LABEL,
    departmentText: getText(job.department, lang) || '',
    qualificationText: getText(job.qualification, lang) || '',
    salaryText: getText(job.salary, lang) || '',
    ageLimitText: getText(job.ageLimit, lang) || '',
    ageRelaxationText: getText(job.ageRelaxation, lang) || '',
    applicationFeeText: getText(job.applicationFee, lang) || '',
    selectionProcessText: Array.isArray(job.selectionProcess)
      ? job.selectionProcess.join(' -> ')
      : getText(job.selectionProcess, lang) || '',
    summaryText: getText(job.summary, lang) || '',
    descriptionText: getText(job.description, lang) || '',
    recruitmentNumber: job.recruitmentNumber || job.notificationNo || '',
    jobType,
    sector,
    qualificationCategories,
    classificationSource,
    vacanciesCount,
    salaryMin: salaryRange.min,
    salaryMax: salaryRange.max,
    ageMin: ageRange.min,
    ageMax: ageRange.max,
    experienceLevel,
    locations,
    stateText: job.state || (job.region && job.region !== 'All India' ? job.region : '') || '',
    cityText: job.city || '',
    locationDisplay:
      [job.city, job.state].filter(Boolean).join(', ') ||
      job.region ||
      (locations[0] || NOT_SPECIFIED_LABEL),
    effectiveStatus,
    isOpen: open,
    isUpcoming: upcoming,
    isClosed: closed,
    isClosingSoon: closingSoon,
    daysRemaining,
    startDate: getApplicationStartDate(job),
    lastDate: getApplicationLastDate(job)
  };
}

/**
 * Generates instant categorized search suggestions from live DB job records.
 */
export function getSearchSuggestions(jobs, query, lang = 'en', limit = 8) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !Array.isArray(jobs) || jobs.length === 0) return [];

  const suggestions = [];
  const seen = new Set();

  const pushSuggestion = (type, label, value) => {
    if (!label) return;
    const key = `${type}:${label.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    suggestions.push({ type, label, value: value || label });
  };

  for (const raw of jobs) {
    const title = getText(raw.title, lang);
    const org = getText(raw.organization, lang);
    const dept = getText(raw.department, lang);
    const exam = getText(raw.examName, lang);
    const notifNo = String(raw.recruitmentNumber || raw.notificationNo || '').trim();
    const qual = getText(raw.qualification, lang);
    const locs = extractJobLocations(raw);
    const skills = Array.isArray(raw.skills) ? raw.skills : [];

    if (title.toLowerCase().includes(q)) pushSuggestion('Job Title', title, title);
    if (org.toLowerCase().includes(q)) pushSuggestion('Organization', org, org);
    if (dept && dept.toLowerCase().includes(q)) pushSuggestion('Department', dept, dept);
    if (exam && exam.toLowerCase().includes(q)) pushSuggestion('Exam', exam, exam);
    if (notifNo && notifNo.toLowerCase().includes(q)) pushSuggestion('Advt / Ref No.', notifNo, notifNo);
    if (qual && qual.toLowerCase().includes(q)) pushSuggestion('Qualification', qual, qual);
    for (const loc of locs) {
      if (loc.toLowerCase().includes(q)) pushSuggestion('Location', loc, loc);
    }
    for (const sk of skills) {
      if (String(sk).toLowerCase().includes(q)) pushSuggestion('Skill', String(sk), String(sk));
    }

    if (suggestions.length >= limit * 2) break;
  }

  // Match canonical qualification labels too
  for (const cat of QUALIFICATION_CATEGORIES) {
    if (cat.label.toLowerCase().includes(q) || cat.shortLabel.toLowerCase().includes(q)) {
      pushSuggestion('Qualification', cat.label, cat.shortLabel);
    }
  }

  return suggestions.slice(0, limit);
}

/**
 * Checks if a single job matches a multi-keyword search query across all relevant DB fields.
 */
export function matchesJobSearch(job, query, lang = 'en') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;

  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const norm = job.titleText ? job : normalizeJobRecord(job, lang);
  const qualLabels = (norm.qualificationCategories || [])
    .map((id) => {
      const cat = QUALIFICATION_MAP[id];
      return cat ? `${cat.id} ${cat.label} ${cat.shortLabel}` : id;
    })
    .join(' ');

  const searchable = [
    getText(norm.title, 'en'),
    getText(norm.title, 'te'),
    getText(norm.organization, 'en'),
    getText(norm.organization, 'te'),
    getText(norm.department, 'en'),
    getText(norm.qualification, 'en'),
    getText(norm.qualification, 'te'),
    norm.minimumQualification,
    qualLabels,
    Array.isArray(norm.streams) ? norm.streams.join(' ') : norm.streams,
    getText(norm.specialization, 'en'),
    norm.category,
    norm.sector,
    norm.jobType,
    norm.region,
    norm.state,
    norm.city,
    ...(norm.locations || []),
    getText(norm.examName, 'en'),
    norm.recruitmentNumber,
    norm.notificationNo,
    Array.isArray(norm.skills) ? norm.skills.join(' ') : norm.skills,
    getText(norm.summary, 'en')
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return tokens.every((token) => searchable.includes(token));
}

/**
 * Filters & sorts an array of jobs using combined search + advanced filter criteria.
 */
export function searchAndFilterJobs(jobs, filters = {}, lang = 'en', now = new Date()) {
  if (!Array.isArray(jobs)) return [];

  const {
    search = '',
    qualification = 'All',
    jobType = 'All',
    sector = 'All',
    category = 'All',
    region = 'All',
    state = 'All',
    city = '',
    board = 'All',
    status = 'All',
    salaryMin = '',
    salaryMax = '',
    age = '',
    experience = 'All',
    lastDateWindow = 'All',
    featuredOnly = false,
    onlyOpen = false,
    sortBy = 'newest'
  } = filters;

  const normalizedList = jobs
    .map((j) => normalizeJobRecord(j, lang, now))
    .filter(Boolean);

  const minSalNum = Number(salaryMin);
  const maxSalNum = Number(salaryMax);
  const userAgeNum = Number(age);
  const cleanCity = String(city || '').trim().toLowerCase();

  const filtered = normalizedList.filter((item) => {
    // 1. Multi-keyword Search
    if (search && !matchesJobSearch(item, search, lang)) return false;

    // 2. Qualification Category
    if (qualification && qualification !== 'All') {
      const selectedQuals = Array.isArray(qualification) ? qualification : [qualification];
      const activeQuals = selectedQuals.filter((q) => q && q !== 'All');
      if (activeQuals.length > 0) {
        const hasMatch = activeQuals.some((qId) => item.qualificationCategories.includes(qId));
        if (!hasMatch) return false;
      }
    }

    // 3. Job Type (Government / Private)
    if (jobType && jobType !== 'All') {
      if (item.jobType.toLowerCase() !== String(jobType).toLowerCase()) return false;
    }

    // 4. Sector (Central Govt, State Govt, PSU, Banking, Railway, Defence, Teaching, Private Sector)
    if (sector && sector !== 'All') {
      const targetSec = String(sector).toLowerCase();
      if (item.sector.toLowerCase() !== targetSec) return false;
    }

    // 5. Legacy Exam Board Category
    if (category && category !== 'All') {
      const cat = String(item.category || '').toLowerCase();
      const target = String(category).toLowerCase();
      if (target.includes('railway') || target.includes('rrb')) {
        if (!cat.includes('railway') && !cat.includes('rrb')) return false;
      } else if (target.includes('state') || target.includes('psc')) {
        if (!cat.includes('psc') && !cat.includes('state')) return false;
      } else if (!cat.includes(target)) {
        return false;
      }
    }

    // 6. Exam Board filter
    if (board && board !== 'All') {
      const b = String(board).toLowerCase();
      const orgLower = item.organizationText.toLowerCase();
      const catLower = String(item.category || '').toLowerCase();
      const titleLower = item.titleText.toLowerCase();
      if (!orgLower.includes(b) && !catLower.includes(b) && !titleLower.includes(b)) {
        return false;
      }
    }

    // 7. Region / State / City Location filters
    if (region && region !== 'All') {
      const targetReg = String(region).toLowerCase();
      const locMatch =
        String(item.region || '').toLowerCase() === targetReg ||
        String(item.stateText || '').toLowerCase() === targetReg ||
        item.locations.some((l) => l.toLowerCase() === targetReg);
      if (!locMatch) return false;
    }

    if (state && state !== 'All') {
      const targetState = String(state).toLowerCase();
      const matchState =
        String(item.stateText || '').toLowerCase() === targetState ||
        String(item.region || '').toLowerCase() === targetState ||
        item.locations.some((l) => l.toLowerCase().includes(targetState));
      if (!matchState) return false;
    }

    if (cleanCity) {
      const cityBlob = [item.cityText, ...item.locations, item.region].join(' ').toLowerCase();
      if (!cityBlob.includes(cleanCity)) return false;
    }

    // 8. Salary Range Filter
    if (Number.isFinite(minSalNum) && minSalNum > 0) {
      // Job's max (or min) salary must be >= requested min salary; skip jobs without salary data when filtering by salary
      const comparableMax = item.salaryMax || item.salaryMin;
      if (!comparableMax || comparableMax < minSalNum) return false;
    }
    if (Number.isFinite(maxSalNum) && maxSalNum > 0) {
      const comparableMin = item.salaryMin || item.salaryMax;
      if (!comparableMin || comparableMin > maxSalNum) return false;
    }

    // 9. Age Limit Eligibility Filter (is candidate of `age` eligible?)
    if (Number.isFinite(userAgeNum) && userAgeNum >= 14 && userAgeNum <= 80) {
      if (item.ageMin !== null && userAgeNum < item.ageMin) return false;
      if (item.ageMax !== null && userAgeNum > item.ageMax) return false;
      if (item.ageMin === null && item.ageMax === null) return false;
    }

    // 10. Experience Filter
    if (experience && experience !== 'All') {
      if (experience === 'Freshers' && item.experienceLevel !== 'Freshers') return false;
      if (experience === 'Experienced' && item.experienceLevel !== 'Experienced') return false;
    }

    // 11. Status Filter (strictly never return expired/closed jobs under OPEN or CLOSING_SOON)
    if (onlyOpen && !item.isOpen) return false;

    if (status && status !== 'All') {
      const targetSt = String(status).trim().toLowerCase();
      if (targetSt === 'open' || targetSt === 'application open') {
        if (!item.isOpen) return false;
      } else if (targetSt === 'closing_soon' || targetSt === 'closing soon') {
        if (!item.isClosingSoon) return false;
      } else if (targetSt === 'upcoming') {
        if (!item.isUpcoming) return false;
      } else if (targetSt === 'closed' || targetSt === 'application closed') {
        if (!item.isClosed) return false;
      } else {
        const effLower = String(item.effectiveStatus || '').toLowerCase();
        if (effLower !== targetSt && !effLower.includes(targetSt)) return false;
      }
    }

    // 12. Last Date Window ('7d', '15d', '30d')
    if (lastDateWindow && lastDateWindow !== 'All') {
      const daysLimit = parseInt(String(lastDateWindow).replace(/\D/g, ''), 10);
      if (Number.isFinite(daysLimit) && daysLimit > 0) {
        if (!item.isOpen || item.daysRemaining === null || item.daysRemaining < 0 || item.daysRemaining > daysLimit) {
          return false;
        }
      }
    }

    // 13. Featured Only
    if (featuredOnly && !item.featured) return false;

    return true;
  });

  // Sort results
  return filtered.sort((a, b) => {
    if (sortBy === 'deadline') {
      // Open jobs with nearest deadline first, then others
      if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
      const lastA = normalizeDateIST(a.lastDate);
      const lastB = normalizeDateIST(b.lastDate);
      if (!lastA) return 1;
      if (!lastB) return -1;
      return lastA.localeCompare(lastB);
    }
    if (sortBy === 'vacancies') {
      if (b.vacanciesCount !== a.vacanciesCount) return b.vacanciesCount - a.vacanciesCount;
    }
    if (sortBy === 'salary') {
      const salB = b.salaryMax || b.salaryMin || 0;
      const salA = a.salaryMax || a.salaryMin || 0;
      if (salB !== salA) return salB - salA;
    }

    const dateA = normalizeDateIST(a.publishedAt) || a.publishedAt || '';
    const dateB = normalizeDateIST(b.publishedAt) || b.publishedAt || '';
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    return String(b.updatedAt || b.id || '').localeCompare(String(a.updatedAt || a.id || ''));
  });
}

/**
 * Computes per-qualification-category counts from a list of jobs.
 */
export function computeQualificationCounts(jobs, onlyActive = false, now = new Date()) {
  const counts = Object.fromEntries(QUALIFICATION_CATEGORIES.map((c) => [c.id, 0]));
  if (!Array.isArray(jobs)) return counts;

  jobs.forEach((job) => {
    if (onlyActive && isJobClosed(job, now)) return;
    const { categories } = classifyJobQualifications(job);
    categories.forEach((catId) => {
      if (counts[catId] !== undefined) counts[catId] += 1;
    });
  });

  return counts;
}

function normalizeComparableText(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\u0C00-\u0C7F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeNotifNo(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function extractParentheticalAcronyms(raw) {
  const matches = [];
  const str = String(raw || '');
  const regex = /\(([^()]{2,24})\)/g;
  let m;
  while ((m = regex.exec(str)) !== null) {
    const cleaned = normalizeComparableText(m[1]);
    if (cleaned) matches.push(cleaned);
  }
  return matches;
}

function normalizeDeepJobUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  try {
    const u = new URL(val);
    const path = u.pathname.replace(/\/+$/, '');
    if (!path || path === '/') return '';
    return `${u.hostname.toLowerCase()}${path.toLowerCase()}`;
  } catch {
    return '';
  }
}

function orgsMatch(rawOrgA, rawOrgB) {
  const a = normalizeComparableText(rawOrgA);
  const b = normalizeComparableText(rawOrgB);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.replace(/s\b/g, '') === b.replace(/s\b/g, '')) return true;

  const acronymsA = extractParentheticalAcronyms(rawOrgA);
  const acronymsB = extractParentheticalAcronyms(rawOrgB);
  if (acronymsA.includes(b) || acronymsB.includes(a)) return true;

  const minLen = Math.min(a.length, b.length);
  if (minLen >= 14 && (a.startsWith(`${b} `) || b.startsWith(`${a} `))) {
    return true;
  }

  return false;
}

/**
 * Duplicate detector: prevents duplicate jobs by matching:
 *  0. (id or slug) when uploading a new job (options.isNewUpload === true)
 *  1. (organization, recruitmentNumber / notificationNo, recruitmentYear)
 *  2. (title, organization) across formatting/punctuation/abbreviation variants
 *  3. (title + applicationLastDate) for identical notifications uploaded under alias org names
 */
export function findDuplicateJob(existingJobs, candidate, options = {}) {
  if (!Array.isArray(existingJobs) || !candidate) return null;

  const isNewUpload = Boolean(options?.isNewUpload);
  const candId = String(candidate.id || '').trim().toLowerCase();
  const candSlug = String(candidate.slug || '').trim().toLowerCase();
  const candTitleEnRaw = getText(candidate.title, 'en');
  const candTitleTeRaw = typeof candidate.title === 'object' ? getText(candidate.title?.te, 'te') : '';
  const candTitle = normalizeComparableText(candTitleEnRaw);
  const candTitleTe = normalizeComparableText(candTitleTeRaw);
  const candOrgRaw = getText(candidate.organization, 'en') || getText(candidate.organization, 'te');
  const candNotif = normalizeNotifNo(candidate.recruitmentNumber || candidate.notificationNo);
  const candYear = String(
    candidate.recruitmentYear ||
      (normalizeDateIST(candidate.publishedAt || getApplicationStartDate(candidate)) || '').slice(0, 4) ||
      ''
  ).trim();
  const candLastDate = normalizeDateIST(getApplicationLastDate(candidate));
  const candDeepUrl = normalizeDeepJobUrl(candidate.pdfUrl || candidate.applyUrl || candidate.officialUrl);

  return (
    existingJobs.find((existing) => {
      if (!existing) return false;

      const exId = String(existing.id || '').trim().toLowerCase();
      const exSlug = String(existing.slug || '').trim().toLowerCase();

      // When editing an existing item (not a new upload), allow saving changes to itself
      if (!isNewUpload && candId && exId === candId) return false;

      // Rule 0: On new uploads, exact ID or slug collisions are strictly duplicates
      if (isNewUpload) {
        if (candId && (exId === candId || exSlug === candId)) return true;
        if (candSlug && (exSlug === candSlug || exId === candSlug)) return true;
      }

      const exTitleEnRaw = getText(existing.title, 'en');
      const exTitleTeRaw = typeof existing.title === 'object' ? getText(existing.title?.te, 'te') : '';
      const exTitle = normalizeComparableText(exTitleEnRaw);
      const exTitleTe = normalizeComparableText(exTitleTeRaw);
      const exOrgRaw = getText(existing.organization, 'en') || getText(existing.organization, 'te');
      const exNotif = normalizeNotifNo(existing.recruitmentNumber || existing.notificationNo);
      const exYear = String(
        existing.recruitmentYear ||
          (normalizeDateIST(existing.publishedAt || getApplicationStartDate(existing)) || '').slice(0, 4) ||
          ''
      ).trim();
      const exLastDate = normalizeDateIST(getApplicationLastDate(existing));
      const exDeepUrl = normalizeDeepJobUrl(existing.pdfUrl || existing.applyUrl || existing.officialUrl);

      const sameOrg = orgsMatch(candOrgRaw, exOrgRaw);

      // Rule 1: Same (organization, recruitmentNumber/notificationNo, recruitmentYear)
      if (sameOrg && candNotif && exNotif && candNotif === exNotif) {
        if (!candYear || !exYear || candYear === exYear) {
          return true;
        }
      }

      // Rule 2: Same (title, organization) with punctuation/casing/abbreviation normalization
      const titleMatched =
        (candTitle && exTitle && candTitle === exTitle) ||
        (candTitleTe && exTitleTe && candTitleTe === exTitleTe);
      if (sameOrg && titleMatched) {
        const distinctAnnualCycle =
          candYear && exYear && candYear !== exYear && candNotif && exNotif && candNotif !== exNotif;
        if (!distinctAnnualCycle) {
          return true;
        }
      }

      // Rule 3: Identical specific title + exact same deadline or deep notification link
      if (candTitle && exTitle && candTitle === exTitle) {
        if (candLastDate && exLastDate && candLastDate === exLastDate && candTitle.length >= 16) {
          return true;
        }
        if (candDeepUrl && exDeepUrl && candDeepUrl === exDeepUrl) {
          return true;
        }
      }

      return false;
    }) || null
  );
}

/**
 * Removes duplicate job notifications from an array, keeping the first occurrence.
 */
export function deduplicateJobs(jobs) {
  if (!Array.isArray(jobs)) return [];
  const unique = [];
  for (const job of jobs) {
    if (!job || typeof job !== 'object') continue;
    if (!findDuplicateJob(unique, job, { isNewUpload: true })) {
      unique.push(job);
    }
  }
  return unique;
}

/**
 * Generates similar jobs based on overlapping qualification categories, sector, board category, or region.
 */
export function getSimilarJobs(targetJob, allJobs, limit = 3, lang = 'en', now = new Date()) {
  if (!targetJob || !Array.isArray(allJobs)) return [];
  const targetNorm = normalizeJobRecord(targetJob, lang, now);
  const targetQuals = new Set(targetNorm.qualificationCategories || []);

  const scored = allJobs
    .filter((other) => other && other.id !== targetJob.id && (!other.type || other.type === 'job'))
    .map((other) => {
      const otherNorm = normalizeJobRecord(other, lang, now);
      let score = 0;
      if (otherNorm.isOpen) score += 3;
      if (otherNorm.sector === targetNorm.sector) score += 3;
      if (otherNorm.category === targetNorm.category) score += 2;
      if (otherNorm.region === targetNorm.region) score += 1;
      for (const q of otherNorm.qualificationCategories || []) {
        if (targetQuals.has(q)) score += 3;
      }
      return { item: other, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((e) => e.item);
}
