/**
 * Single source of truth for the static (non-dynamic) routes.
 *
 * Consumed by:
 *   - `RouteSeo` for runtime <head> updates, and
 *   - `scripts/generate-seo.mjs` for build-time prerendering and the sitemap,
 *     so the crawler-facing HTML and the rendered SPA can never drift apart.
 */

import { DEFAULT_DESCRIPTION, buildNotFoundSeo } from './seo.js';

export const STATIC_PAGES = [
  {
    path: '/',
    title: '',
    h1: 'ExamQuestHub — Your Exam. Your Next Step.',
    description: DEFAULT_DESCRIPTION,
    changefreq: 'daily',
    priority: '1.0'
  },
  {
    path: '/jobs',
    title: 'Latest Government Job Notifications',
    h1: 'Latest Government Job Notifications',
    description:
      'Browse verified government job notifications for UPSC, SSC, Railways, Banking, APPSC and TSPSC — with vacancies, eligibility, application fees and last dates.',
    changefreq: 'daily',
    priority: '0.9'
  },
  {
    path: '/jobs/saved',
    title: 'Saved Jobs, Reminders & Alert Preferences',
    h1: 'Saved Jobs & Personalized Job Alerts',
    description:
      'Track saved job notifications, closing date reminders, recently viewed posts, and qualification or state-based job alerts.',
    noindex: true
  },
  {
    path: '/current-affairs',
    title: 'Daily Current Affairs for Competitive Exams',
    h1: 'Daily Current Affairs',
    description:
      'Daily current affairs and exam-oriented news analysis for UPSC, APPSC, TSPSC, SSC and Banking, verified against official government sources.',
    changefreq: 'daily',
    priority: '0.9'
  },
  {
    path: '/admit-cards',
    title: 'Government Exam Admit Cards',
    h1: 'Admit Cards',
    description:
      'Download the latest admit cards and hall tickets for UPSC, SSC, Railway, Banking, APPSC and TSPSC examinations as soon as they are released.',
    changefreq: 'daily',
    priority: '0.8'
  },
  {
    path: '/results',
    title: 'Government Exam Results',
    h1: 'Exam Results',
    description:
      'Check the latest government exam results, scorecards, cut-offs and merit lists for UPSC, SSC, Railways, Banking and State Public Service Commissions.',
    changefreq: 'daily',
    priority: '0.8'
  },
  {
    path: '/mocks',
    title: 'Free Online Mock Tests',
    h1: 'Free Online Mock Tests',
    description:
      'Attempt free full-length and sectional mock tests with a real exam interface, timer, negative marking and detailed performance analysis.',
    changefreq: 'weekly',
    priority: '0.8'
  },
  {
    path: '/gk-practice',
    title: 'GK Practice Questions',
    h1: 'GK Practice Questions',
    description:
      'Practise topic-wise general knowledge questions with instant answers and explanations for competitive and government examinations.',
    changefreq: 'weekly',
    priority: '0.7'
  },
  {
    path: '/previous-papers',
    title: 'Previous Year Question Papers',
    h1: 'Previous Year Question Papers',
    description:
      'Download previous year question papers with answer keys for UPSC, SSC, Railways, Banking, APPSC and TSPSC examinations.',
    changefreq: 'weekly',
    priority: '0.7'
  },
  {
    path: '/study-material',
    title: 'Exam Study Material',
    h1: 'Exam Study Material',
    description:
      'Free study material, syllabus breakdowns and preparation resources for government and competitive examinations.',
    changefreq: 'weekly',
    priority: '0.6'
  },
  {
    path: '/pdfs',
    title: 'Materials — Exam Papers & Study PDFs at ₹9',
    h1: 'Materials',
    description:
      'Buy and download uploaded previous year question papers, current affairs MCQ compendiums, and exam study PDFs at just ₹9 each.',
    changefreq: 'weekly',
    priority: '0.8'
  },
  {
    path: '/syllabus',
    title: 'Government Competitive Exams Syllabus Library (2026)',
    h1: 'Government Competitive Exams Syllabus Library (2026)',
    description:
      'Complete, searchable 2026 exam syllabus library for RRB, SSC, APPSC, TGPSC, UPSC, Banking, Defence, Police, Engineering and Teaching exams with exam patterns, chapters, and official PDF links.',
    changefreq: 'weekly',
    priority: '0.9'
  },
  {
    path: '/ai-tutor',
    title: 'Free AI Study Tutor & Topic Micro-Quiz',
    h1: 'AI Concept Tutor & Quick Recall Studio',
    description:
      'Free bilingual (English and Telugu) AI study tutor and active-recall micro-quiz generator for UPSC, SSC, RRB, APPSC, TSPSC and Banking examinations.',
    changefreq: 'weekly',
    priority: '0.8'
  },
  {
    path: '/copyright-policy',
    title: 'Image Copyright, Attribution & Takedown Policy',
    h1: 'Image Copyright, Attribution & Takedown Policy',
    description:
      'ExamQuestHub editorial standards for image copyright verification, attribution credits, representational illustrations, and takedown reporting.',
    changefreq: 'monthly',
    priority: '0.5'
  },
  {
    // Never prerendered as a public page: it is disallowed in robots.txt and
    // carries a noindex directive whenever the SPA renders it.
    path: '/admin',
    title: 'Admin Console',
    h1: 'Admin Console',
    description: 'Restricted administration area.',
    noindex: true
  }
];

const PAGE_BY_PATH = new Map(STATIC_PAGES.map((page) => [page.path, page]));

/** Pages that belong in sitemap.xml (everything except noindex routes). */
export function getSitemapStaticPages() {
  return STATIC_PAGES.filter((page) => !page.noindex);
}

/**
 * Resolves the SEO descriptor for a pathname.
 * Returns `null` for dynamic routes that own their metadata.
 */
export function resolveRouteMeta(pathname) {
  const staticPage = PAGE_BY_PATH.get(pathname);
  if (staticPage) return { ...staticPage };

  // Detail routes set their own metadata once their record has loaded.
  if (/^\/(jobs|current-affairs|syllabus)\/[^/]+$/.test(pathname)) return null;

  // Subject-wise browse routes: /mocks/category/:categoryId[/:subjectId]
  if (/^\/mocks\/category\/[^/]+(\/[^/]+)?$/.test(pathname)) {
    return {
      path: pathname,
      title: 'Mock Test Subjects',
      description:
        'Choose a subject and attempt Previous Year Questions, Most Important Questions and Practice Questions with a real exam interface and detailed explanations.'
    };
  }

  if (/^\/mocks\/[^/]+$/.test(pathname)) {
    return {
      path: pathname,
      title: 'Online Mock Test',
      description:
        'Attempt this free mock test with a real exam interface, timer, question palette and detailed result analysis.'
    };
  }

  return buildNotFoundSeo(pathname);
}
