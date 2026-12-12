import test from 'node:test';
import assert from 'node:assert/strict';

import {
  QUALIFICATION_CATEGORIES,
  NOT_SPECIFIED_LABEL,
  classifyJobQualifications,
  inferJobTypeAndSector,
  parseVacancyCount,
  parseSalaryRange,
  parseAgeRange,
  getDaysRemainingIST,
  normalizeJobRecord,
  getSearchSuggestions,
  matchesJobSearch,
  searchAndFilterJobs,
  computeQualificationCounts,
  findDuplicateJob,
  deduplicateJobs,
  getSimilarJobs
} from '../src/utils/jobEngine.js';

const FIXED_NOW = new Date('2026-06-10T06:00:00.000Z'); // 2026-06-10 11:30:00 IST

const SAMPLE_JOBS = [
  {
    id: 'job-10th-mts',
    type: 'job',
    title: { en: 'Multi Tasking Staff (Non-Technical) & Havaldar' },
    organization: { en: 'Staff Selection Commission (SSC)' },
    department: { en: 'Central Ministries & CBIC' },
    examName: 'SSC MTS',
    recruitmentNumber: 'ADVT/SSC/MTS/2026-01',
    recruitmentYear: '2026',
    qualification: { en: '10th Pass / Matriculation (SSC Pass) from recognized Board' },
    category: 'SSC',
    jobType: 'Government',
    sector: 'Central Government',
    region: 'All India',
    state: 'All India',
    vacancies: '8,326',
    salary: '₹18,000 - ₹56,900 (Level-1)',
    ageLimit: '18-25 Years',
    experience: 'Freshers',
    applicationStartDate: '2026-06-01',
    applicationLastDate: '2026-06-15', // Closing soon (5 days)
    publishedAt: '2026-06-01',
    featured: true,
    skills: ['Office Assistance', 'Record Keeping']
  },
  {
    id: 'job-12th-chsl',
    type: 'job',
    title: { en: 'Combined Higher Secondary Level (CHSL 10+2)' },
    organization: { en: 'Staff Selection Commission (SSC)' },
    examName: 'SSC CHSL',
    recruitmentNumber: 'ADVT/SSC/CHSL/2026',
    recruitmentYear: '2026',
    qualification: { en: '12th Standard / Intermediate (10+2) Pass' },
    category: 'SSC',
    region: 'All India',
    vacancies: '3,712',
    salary: '₹19,900 - ₹81,100',
    ageLimit: '18-27 Years',
    experience: 'Freshers',
    applicationStartDate: '2026-06-05',
    applicationLastDate: '2026-07-05',
    publishedAt: '2026-06-05'
  },
  {
    id: 'job-iti-alp',
    type: 'job',
    title: { en: 'Technician Grade III (Signal & Electrician)' },
    organization: { en: 'Railway Recruitment Board (RRB)' },
    department: { en: 'Indian Railways' },
    examName: 'RRB Technician',
    recruitmentNumber: 'CEN 02/2026',
    recruitmentYear: '2026',
    qualification: { en: '10th Pass with ITI (NCVT/SCVT) in Electrician or Fitter trade' },
    category: 'Railway',
    region: 'Telangana',
    state: 'Telangana',
    city: 'Secunderabad',
    vacancies: '4,200',
    salary: '₹19,900 - ₹63,200',
    ageLimit: '18-30 Years',
    experience: 'Freshers',
    applicationStartDate: '2026-06-01',
    applicationLastDate: '2026-06-25',
    publishedAt: '2026-06-02',
    skills: ['Electrician', 'Fitter', 'Signalling']
  },
  {
    id: 'job-diploma-je',
    type: 'job',
    title: { en: 'Junior Engineer (Civil & Mechanical)' },
    organization: { en: 'APPSC' },
    department: { en: 'Public Works & Irrigation' },
    recruitmentNumber: 'NO. 08/2026',
    recruitmentYear: '2026',
    qualification: { en: '3-Year Diploma in Civil or Mechanical Engineering or B.Tech' },
    category: 'State PSC',
    region: 'Andhra Pradesh',
    state: 'Andhra Pradesh',
    city: 'Vijayawada',
    vacancies: '540',
    salary: '₹35,400 - ₹1,12,400',
    ageLimit: '18-42 Years',
    experience: 'Freshers',
    applicationStartDate: '2026-06-01',
    applicationLastDate: '2026-06-20',
    publishedAt: '2026-06-04'
  },
  {
    id: 'job-grad-cgl',
    type: 'job',
    title: { en: 'Assistant Section Officer & Income Tax Inspector' },
    organization: { en: 'Staff Selection Commission (SSC)' },
    examName: 'SSC CGL',
    recruitmentNumber: 'ADVT/SSC/CGL/2026',
    recruitmentYear: '2026',
    qualification: { en: "Bachelor's Degree in any discipline from a recognized University" },
    category: 'SSC',
    region: 'All India',
    vacancies: '14,580',
    salary: '₹44,900 - ₹1,42,400',
    ageLimit: '18-30 Years',
    experience: 'Freshers',
    applicationStartDate: '2026-06-08',
    applicationLastDate: '2026-07-10',
    publishedAt: '2026-06-08',
    featured: true
  },
  {
    id: 'job-btech-isro',
    type: 'job',
    title: { en: 'Scientist / Engineer SC (Computer Science)' },
    organization: { en: 'ISRO' },
    department: { en: 'Department of Space' },
    recruitmentNumber: 'ISRO:ICRB:03(EMC):2026',
    recruitmentYear: '2026',
    qualification: { en: 'B.Tech / B.E. in Computer Science Engineering with minimum 65% marks' },
    streams: ['Computer Science'],
    specialization: 'Computer Science Engineering',
    category: 'Central Govt',
    sector: 'PSU',
    region: 'Karnataka',
    state: 'Karnataka',
    city: 'Bengaluru',
    vacancies: '120',
    salary: '₹56,100 - ₹1,77,500',
    ageLimit: '18-28 Years',
    experience: 'Freshers',
    applicationStartDate: '2026-06-01',
    applicationLastDate: '2026-06-14', // Closing soon
    publishedAt: '2026-06-09',
    skills: ['C++', 'Distributed Systems', 'Python']
  },
  {
    id: 'job-pg-mba',
    type: 'job',
    title: { en: 'Management Trainee (Finance & HR)' },
    organization: { en: 'BHEL' },
    recruitmentNumber: 'BHEL/HR/2026-04',
    recruitmentYear: '2026',
    qualification: { en: 'MBA / PG Diploma in Finance or Human Resource Management' },
    jobType: 'Government',
    sector: 'PSU',
    region: 'Delhi NCR',
    state: 'Delhi NCR',
    city: 'New Delhi',
    vacancies: '65',
    salary: '₹60,000 - ₹1,80,000',
    ageLimit: '21-29 Years',
    experience: '2+ Years Experience',
    applicationStartDate: '2026-06-20', // Upcoming
    applicationLastDate: '2026-07-15',
    publishedAt: '2026-06-07'
  },
  {
    id: 'job-prof-nurse',
    type: 'job',
    title: { en: 'Nursing Officer (NORCET)' },
    organization: { en: 'AIIMS' },
    recruitmentNumber: 'AIIMS/NORCET/2026',
    recruitmentYear: '2026',
    qualification: { en: 'B.Sc Nursing or GNM Diploma with State Nursing Council Registration' },
    certifications: ['RNRM Registration'],
    category: 'Central Govt',
    region: 'All India',
    vacancies: '2,100',
    salary: '₹44,900 - ₹1,42,400',
    ageLimit: '18-30 Years',
    experience: 'Freshers',
    applicationStartDate: '2026-05-01',
    applicationLastDate: '2026-05-25', // Closed / Expired
    publishedAt: '2026-05-01'
  },
  {
    id: 'job-private-swe',
    type: 'job',
    title: { en: 'Backend Software Engineer (Node.js & Cloud)' },
    organization: { en: 'Acme FinTech Labs Pvt Ltd' },
    department: { en: 'Platform Engineering' },
    recruitmentNumber: 'ACME-ENG-2026-09',
    recruitmentYear: '2026',
    jobType: 'Private',
    sector: 'Private Sector',
    qualification: { en: 'B.Tech / B.E. in Computer Science or IT' },
    state: 'Telangana',
    city: 'Hyderabad',
    vacancies: '15',
    salary: '12 LPA',
    salaryMin: 100000,
    salaryMax: 100000,
    ageLimit: '21-35 Years',
    experience: '2 Years Required',
    experienceLevel: 'Experienced',
    applicationStartDate: '2026-06-01',
    applicationLastDate: '2026-06-30',
    publishedAt: '2026-06-10',
    skills: ['Node.js', 'PostgreSQL', 'TypeScript']
  }
];

test('Defines all 8 required canonical qualification categories', () => {
  const ids = QUALIFICATION_CATEGORIES.map((c) => c.id);
  assert.deepEqual(ids, [
    '10th',
    '12th',
    'diploma',
    'iti',
    'graduate',
    'btech',
    'postgraduate',
    'professional'
  ]);
});

test('Qualification classification separates B.Tech vs Any Graduate and handles SSC Pass vs SSC CGL accurately', () => {
  // 10th pass ("SSC Pass" / Matriculation)
  const mtsCls = classifyJobQualifications(SAMPLE_JOBS[0]);
  assert.ok(mtsCls.categories.includes('10th'));
  assert.ok(!mtsCls.categories.includes('graduate'));

  // 12th pass
  const chslCls = classifyJobQualifications(SAMPLE_JOBS[1]);
  assert.ok(chslCls.categories.includes('12th'));

  // Multi-qualification: 10th + ITI
  const itiCls = classifyJobQualifications(SAMPLE_JOBS[2]);
  assert.ok(itiCls.categories.includes('10th'));
  assert.ok(itiCls.categories.includes('iti'));

  // Multi-qualification: Diploma OR B.Tech
  const diplomaCls = classifyJobQualifications(SAMPLE_JOBS[3]);
  assert.ok(diplomaCls.categories.includes('diploma'));
  assert.ok(diplomaCls.categories.includes('btech'));

  // Any Bachelor's Degree -> Graduate ONLY, NOT B.Tech and NOT 10th (even though org is SSC & exam is SSC CGL!)
  const cglCls = classifyJobQualifications(SAMPLE_JOBS[4]);
  assert.ok(cglCls.categories.includes('graduate'));
  assert.ok(!cglCls.categories.includes('btech'));
  assert.ok(!cglCls.categories.includes('10th'));

  // B.Tech Computer Science -> B.Tech ONLY, NOT general Graduate
  const isroCls = classifyJobQualifications(SAMPLE_JOBS[5]);
  assert.ok(isroCls.categories.includes('btech'));
  assert.ok(!isroCls.categories.includes('graduate'));

  // MBA / PG Diploma -> Postgraduate ONLY, NOT generic polytechnic Diploma
  const pgCls = classifyJobQualifications(SAMPLE_JOBS[6]);
  assert.ok(pgCls.categories.includes('postgraduate'));
  assert.ok(!pgCls.categories.includes('diploma'));

  // B.Sc Nursing / GNM -> Professional (+ Diploma if GNM Diploma mentioned), NOT generic Any Graduate
  const nurseCls = classifyJobQualifications(SAMPLE_JOBS[7]);
  assert.ok(nurseCls.categories.includes('professional'));
  assert.ok(!nurseCls.categories.includes('graduate'));

  // Explicit qualifications override text heuristics
  const explicitOverride = classifyJobQualifications({
    title: { en: 'Custom Officer' },
    qualifications: ['professional'],
    minimumQualification: 'professional',
    qualification: { en: 'LLB Law Degree' }
  });
  assert.equal(explicitOverride.source, 'explicit');
  assert.deepEqual(explicitOverride.categories, ['professional']);
});

test('Advanced search supports multi-keyword, case-insensitive, partial matching and live suggestions', () => {
  // Multi-keyword partial search across city + skill + jobType
  assert.equal(matchesJobSearch(SAMPLE_JOBS[8], 'hyderabad node.js private'), true);
  assert.equal(matchesJobSearch(SAMPLE_JOBS[8], 'hyderabad python'), false);

  // Search by recruitment notification number
  assert.equal(matchesJobSearch(SAMPLE_JOBS[5], 'isro:icrb:03'), true);

  // Search by department
  assert.equal(matchesJobSearch(SAMPLE_JOBS[3], 'irrigation vijayawada'), true);

  // Instant suggestions across fields
  const suggestions = getSearchSuggestions(SAMPLE_JOBS, 'secunderabad');
  assert.ok(suggestions.some((s) => s.type === 'Location' && s.value === 'Secunderabad'));

  const advtSuggestions = getSearchSuggestions(SAMPLE_JOBS, 'CEN 02');
  assert.ok(advtSuggestions.some((s) => s.type === 'Advt / Ref No.' && s.value === 'CEN 02/2026'));
});

test('Combined filters respect qualification, sector, location, salary, age, experience & expired exclusion', () => {
  // 1. Expired jobs must NEVER appear under Open or Closing Soon or lastDateWindow
  const openJobs = searchAndFilterJobs(SAMPLE_JOBS, { status: 'OPEN' }, 'en', FIXED_NOW);
  assert.ok(!openJobs.some((j) => j.id === 'job-prof-nurse'));
  assert.ok(!openJobs.some((j) => j.id === 'job-pg-mba')); // upcoming

  const closingSoon = searchAndFilterJobs(SAMPLE_JOBS, { status: 'CLOSING_SOON' }, 'en', FIXED_NOW);
  assert.ok(closingSoon.some((j) => j.id === 'job-10th-mts'));
  assert.ok(closingSoon.some((j) => j.id === 'job-btech-isro'));
  assert.ok(!closingSoon.some((j) => j.id === 'job-prof-nurse'));

  const closedJobs = searchAndFilterJobs(SAMPLE_JOBS, { status: 'CLOSED' }, 'en', FIXED_NOW);
  assert.equal(closedJobs.length, 1);
  assert.equal(closedJobs[0].id, 'job-prof-nurse');

  const upcomingJobs = searchAndFilterJobs(SAMPLE_JOBS, { status: 'UPCOMING' }, 'en', FIXED_NOW);
  assert.equal(upcomingJobs.length, 1);
  assert.equal(upcomingJobs[0].id, 'job-pg-mba');

  // 2. Combined filter: Private Sector + B.Tech + Hyderabad + Experienced + Min Salary 80k
  const privateMatches = searchAndFilterJobs(
    SAMPLE_JOBS,
    {
      qualification: 'btech',
      jobType: 'Private',
      sector: 'Private Sector',
      state: 'Telangana',
      city: 'Hyderabad',
      experience: 'Experienced',
      salaryMin: '80000'
    },
    'en',
    FIXED_NOW
  );
  assert.equal(privateMatches.length, 1);
  assert.equal(privateMatches[0].id, 'job-private-swe');

  // 3. Age filter: 32-year-old fresher eligible for APPSC JE (18-42) in Andhra Pradesh
  const ageMatches = searchAndFilterJobs(
    SAMPLE_JOBS,
    {
      age: '32',
      state: 'Andhra Pradesh',
      experience: 'Freshers',
      status: 'OPEN'
    },
    'en',
    FIXED_NOW
  );
  assert.equal(ageMatches.length, 1);
  assert.equal(ageMatches[0].id, 'job-diploma-je');

  // 4. Last date window (within 7 days) excludes jobs closing in > 7 days & closed jobs
  const dueIn7Days = searchAndFilterJobs(SAMPLE_JOBS, { lastDateWindow: '7d' }, 'en', FIXED_NOW);
  assert.deepEqual(
    dueIn7Days.map((j) => j.id).sort(),
    ['job-10th-mts', 'job-btech-isro']
  );

  // 5. Sort by vacancies descending & deadline ascending
  const byVacancies = searchAndFilterJobs(SAMPLE_JOBS, { sortBy: 'vacancies' }, 'en', FIXED_NOW);
  assert.equal(byVacancies[0].id, 'job-grad-cgl'); // 14,580 vacancies

  const byDeadline = searchAndFilterJobs(SAMPLE_JOBS, { status: 'OPEN', sortBy: 'deadline' }, 'en', FIXED_NOW);
  assert.equal(byDeadline[0].id, 'job-btech-isro'); // 2026-06-14 earliest open deadline
});

test('IST boundary handling, normalization with zero fabrication, counts & similar jobs', () => {
  // On 2026-06-15 at 23:30 IST (18:00 UTC), job-10th-mts lastDate=2026-06-15 must STILL be Open (0 days left)
  const stillLastDayUTC = new Date('2026-06-15T18:00:00.000Z');
  assert.equal(getDaysRemainingIST(SAMPLE_JOBS[0], stillLastDayUTC), 0);
  const normOnLastDay = normalizeJobRecord(SAMPLE_JOBS[0], 'en', stillLastDayUTC);
  assert.equal(normOnLastDay.isOpen, true);
  assert.equal(normOnLastDay.isClosed, false);

  // Just 1 hour later at 2026-06-15T19:00:00Z = 2026-06-16 00:30 IST -> must be CLOSED (-1 days left)
  const nextDayISTUTC = new Date('2026-06-15T19:00:00.000Z');
  assert.equal(getDaysRemainingIST(SAMPLE_JOBS[0], nextDayISTUTC), -1);
  const normAfterClose = normalizeJobRecord(SAMPLE_JOBS[0], 'en', nextDayISTUTC);
  assert.equal(normAfterClose.isOpen, false);
  assert.equal(normAfterClose.isClosed, true);

  // Missing details never fabricate fake data
  const minimalJob = normalizeJobRecord({ id: 'min-1', title: { en: 'Minimal Notice' } }, 'en', FIXED_NOW);
  assert.equal(minimalJob.organizationText, NOT_SPECIFIED_LABEL);
  assert.equal(minimalJob.vacanciesCount, 0);
  assert.equal(minimalJob.salaryMin, 0);
  assert.equal(minimalJob.ageMin, null);
  assert.equal(minimalJob.ageMax, null);

  // Parsers handle formatted salaries, ages, vacancies
  assert.equal(parseVacancyCount({ vacancies: '14,580 Posts' }), 14580);
  assert.deepEqual(parseSalaryRange({ salary: '₹19,900 - ₹81,100' }), { min: 19900, max: 81100 });
  assert.deepEqual(parseAgeRange({ ageLimit: '18-27 Years' }), { min: 18, max: 27 });

  // Active qualification counts exclude closed job ('job-prof-nurse')
  const activeCounts = computeQualificationCounts(SAMPLE_JOBS, true, FIXED_NOW);
  assert.equal(activeCounts.professional, 0);
  assert.equal(activeCounts.btech, 3); // diploma-je + isro + private-swe

  // Similar jobs ranks B.Tech jobs together
  const similarToIsro = getSimilarJobs(SAMPLE_JOBS[5], SAMPLE_JOBS, 3, 'en', FIXED_NOW);
  assert.ok(similarToIsro.length > 0);
  assert.ok(!similarToIsro.some((j) => j.id === 'job-btech-isro'));

  // Infer type & sector accurately
  const rrbInf = inferJobTypeAndSector(SAMPLE_JOBS[2]);
  assert.equal(rrbInf.jobType, 'Government');
  assert.equal(rrbInf.sector, 'Railway');
});

test('Duplicate job detector catches matching org+notificationNo+year and title+org cleanly', () => {
  // Duplicate by (organization, recruitmentNumber, recruitmentYear) even if title wording changed
  const dupByNotif = findDuplicateJob(SAMPLE_JOBS, {
    title: { en: 'ISRO Scientist Revised Title' },
    organization: { en: 'ISRO' },
    recruitmentNumber: 'ISRO:ICRB:03(EMC):2026',
    recruitmentYear: '2026'
  });
  assert.equal(dupByNotif?.id, 'job-btech-isro');

  // Duplicate by (title, organization)
  const dupByTitleOrg = findDuplicateJob(SAMPLE_JOBS, {
    title: { en: 'Nursing Officer (NORCET)' },
    organization: { en: 'AIIMS' },
    recruitmentNumber: 'AIIMS/NEW/2026',
    recruitmentYear: '2026'
  });
  assert.equal(dupByTitleOrg?.id, 'job-prof-nurse');

  // Updating an existing record with the same ID must NOT trigger self-duplicate
  const selfEdit = findDuplicateJob(SAMPLE_JOBS, { ...SAMPLE_JOBS[5] });
  assert.equal(selfEdit, null);

  // Distinct year is allowed
  const nextYear = findDuplicateJob(SAMPLE_JOBS, {
    title: { en: 'ISRO Scientist / Engineer SC 2027' },
    organization: { en: 'ISRO' },
    recruitmentNumber: 'ISRO:ICRB:03(EMC):2026',
    recruitmentYear: '2027'
  });
  assert.equal(nextYear, null);

  // Punctuation / spacing / org abbreviation variant must still be blocked
  const dupByAbbrevAndPunct = findDuplicateJob(SAMPLE_JOBS, {
    title: { en: 'Multi Tasking Staff Non-Technical and Havaldar!' },
    organization: { en: 'SSC' },
    recruitmentYear: '2026'
  });
  assert.equal(dupByAbbrevAndPunct?.id, 'job-10th-mts');

  // New upload (isNewUpload: true) with colliding ID must be rejected even if title/org differ
  const dupByIdOnUpload = findDuplicateJob(
    SAMPLE_JOBS,
    {
      id: 'job-btech-isro',
      title: { en: 'Completely Different Title 2026' },
      organization: { en: 'ISRO' }
    },
    { isNewUpload: true }
  );
  assert.equal(dupByIdOnUpload?.id, 'job-btech-isro');

  // Intra-batch upload simulation must drop duplicate entries inside the same batch
  const batchUpload = [
    ...SAMPLE_JOBS.slice(0, 2),
    {
      title: 'Multi Tasking Staff (Non-Technical) & Havaldar',
      organization: 'Staff Selection Commission (SSC)',
      recruitmentYear: '2026'
    },
    {
      title: 'Combined Higher Secondary Level — CHSL (10+2)',
      organization: 'SSC',
      notificationNo: 'ADVT/SSC/CHSL/2026',
      recruitmentYear: '2026'
    }
  ];
  assert.equal(deduplicateJobs(batchUpload).length, 2);
});
