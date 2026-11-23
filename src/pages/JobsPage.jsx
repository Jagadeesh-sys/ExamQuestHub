import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Filter,
  RefreshCcw,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Briefcase,
  List,
  LayoutGrid,
  MapPin,
  GraduationCap,
  Calendar,
  Users,
  FileText,
  Landmark,
  Zap,
  BarChart3,
  Mic,
  Clock,
  Home,
  Bookmark,
  Bell,
  X,
  Sparkles,
  Loader2,
  Building2,
  IndianRupee
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import {
  subscribeToUpdates,
  subscribeToUserJobProfile,
  toggleSavedJob,
  toggleJobReminder
} from '../firebase/firestoreService.js';
import { INITIAL_UPDATES } from '../data/initialData.js';
import JobCard from '../components/JobCard.jsx';
import SkeletonLoader from '../components/SkeletonLoader.jsx';
import EmptyState from '../components/EmptyState.jsx';
import jobBannerImg from '../assets/images/job_banner_8d9279ad.webp';
import { isClosingSoon } from '../utils/notificationStatus.js';
import useAutoStatusRefresh from '../hooks/useAutoStatusRefresh.js';
import {
  QUALIFICATION_CATEGORIES,
  QUALIFICATION_MAP,
  JOB_TYPES,
  JOB_SECTORS,
  INDIAN_STATES,
  EXPERIENCE_OPTIONS,
  normalizeJobRecord,
  searchAndFilterJobs,
  getSearchSuggestions,
  computeQualificationCounts
} from '../utils/jobEngine.js';

const ITEMS_PER_PAGE = 12;

const EMPTY_FILTERS = {
  qualification: 'All',
  jobType: 'All',
  sector: 'All',
  category: 'All',
  region: 'All',
  state: 'All',
  city: '',
  board: 'All',
  status: 'All',
  salaryMin: '',
  salaryMax: '',
  age: '',
  experience: 'All',
  lastDateWindow: 'All',
  featuredOnly: false
};

export default function JobsPage() {
  const { language } = useLanguage();
  const { currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  useAutoStatusRefresh();

  const [updates, setUpdates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'row'
  const [expandedIds, setExpandedIds] = useState({});
  const [copiedId, setCopiedId] = useState(null);

  // Search state + instant suggestions + subtle search debounce indicator
  const urlSearch = searchParams.get('search') || '';
  const [searchInput, setSearchInput] = useState(urlSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(urlSearch);
  const [searchBusy, setSearchBusy] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState('');
  const searchInputRef = useRef(null);
  const searchBoxRef = useRef(null);

  // Dashboard spotlight tab
  const [spotlightTab, setSpotlightTab] = useState('all'); // 'all' | 'govt' | 'private' | 'recent' | 'closing' | 'featured'

  // Mobile filter drawer
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // User job profile (saved bookmarks, reminders, recently viewed)
  const [userProfile, setUserProfile] = useState({
    savedJobIds: [],
    recentlyViewed: [],
    reminders: []
  });

  // Read filters from URL
  const activeFilters = useMemo(
    () => ({
      qualification: searchParams.get('qual') || 'All',
      jobType: searchParams.get('jobType') || 'All',
      sector: searchParams.get('sector') || 'All',
      category: searchParams.get('category') || 'All',
      region: searchParams.get('region') || 'All',
      state: searchParams.get('state') || 'All',
      city: searchParams.get('city') || '',
      board: searchParams.get('board') || 'All',
      status: searchParams.get('status') || 'All',
      salaryMin: searchParams.get('salaryMin') || '',
      salaryMax: searchParams.get('salaryMax') || '',
      age: searchParams.get('age') || '',
      experience: searchParams.get('experience') || 'All',
      lastDateWindow: searchParams.get('lastDateWindow') || 'All',
      featuredOnly: searchParams.get('featured') === '1'
    }),
    [searchParams]
  );

  const sortBy = searchParams.get('sort') || 'newest';
  const [draftFilters, setDraftFilters] = useState(activeFilters);

  useEffect(() => {
    setDraftFilters(activeFilters);
  }, [activeFilters]);

  useEffect(() => {
    setSearchInput(urlSearch);
    setDebouncedSearch(urlSearch);
  }, [urlSearch]);

  // Debounce search input cleanly with visual loading indicator
  useEffect(() => {
    if (searchInput === debouncedSearch) {
      setSearchBusy(false);
      return undefined;
    }
    setSearchBusy(true);
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      const next = new URLSearchParams(searchParams);
      if (searchInput.trim()) next.set('search', searchInput.trim());
      else next.delete('search');
      setSearchParams(next, { replace: true });
      setCurrentPage(1);
      setSearchBusy(false);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedSearch, searchParams, setSearchParams]);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Lock body scroll when mobile filter drawer is open
  useEffect(() => {
    if (mobileFilterOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prev;
      };
    }
    return undefined;
  }, [mobileFilterOpen]);

  // Live updates subscription
  useEffect(() => {
    setLoading(true);
    const unsub = subscribeToUpdates((data) => {
      const list = data && data.length > 0 ? data : INITIAL_UPDATES;
      setUpdates(list);
      setLoading(false);
    }, false);
    return () => unsub();
  }, []);

  // User job profile subscription (saved, recent, reminders)
  useEffect(() => {
    const unsub = subscribeToUserJobProfile((prof) => {
      if (prof) setUserProfile(prof);
    }, currentUser?.uid || null);
    return () => unsub();
  }, [currentUser?.uid]);

  // Only include job notifications (not pure admit-card/result unless searched explicitly — keep type empty or 'job')
  const jobPool = useMemo(() => {
    const source = updates.length > 0 ? updates : INITIAL_UPDATES;
    return source
      .filter((item) => !item.type || item.type === 'job')
      .map((item) => normalizeJobRecord(item, language))
      .filter(Boolean);
  }, [updates, language]);

  // Qualification category counts
  const qualificationCounts = useMemo(
    () => computeQualificationCounts(jobPool, false),
    [jobPool]
  );

  // Dashboard stats
  const stats = useMemo(() => {
    let totalVacancies = 0;
    const distinctOrgs = new Set();
    let closingSoonCount = 0;
    let openJobsCount = 0;
    let govtCount = 0;
    let privateCount = 0;

    jobPool.forEach((job) => {
      if (job.organizationText && job.organizationText !== 'Not specified') {
        distinctOrgs.add(job.organizationText.toLowerCase());
      }
      if (job.isOpen) openJobsCount += 1;
      if (isClosingSoon(job, 7)) closingSoonCount += 1;
      if (job.vacanciesCount > 0) totalVacancies += job.vacanciesCount;
      if (job.jobType === 'Private') privateCount += 1;
      else govtCount += 1;
    });

    return {
      totalAvailable: jobPool.length,
      openJobsCount,
      totalVacanciesFormatted: totalVacancies > 0 ? totalVacancies.toLocaleString('en-IN') : '0',
      totalBoards: distinctOrgs.size,
      closingSoon: closingSoonCount,
      govtCount,
      privateCount
    };
  }, [jobPool]);

  // Popular categories & recently viewed items
  const popularCategories = useMemo(() => {
    const map = new Map();
    jobPool.forEach((j) => {
      const cat = j.category || 'Other';
      map.set(cat, (map.get(cat) || 0) + 1);
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [jobPool]);

  const recentlyViewedJobs = useMemo(() => {
    if (!Array.isArray(userProfile.recentlyViewed) || userProfile.recentlyViewed.length === 0) {
      return [];
    }
    const byId = new Map();
    jobPool.forEach((j) => {
      byId.set(j.id, j);
      if (j.slug) byId.set(j.slug, j);
    });
    return userProfile.recentlyViewed
      .map((entry) => byId.get(entry.id || entry.slug))
      .filter(Boolean)
      .slice(0, 4);
  }, [jobPool, userProfile.recentlyViewed]);

  // Instant search suggestions
  const searchSuggestions = useMemo(
    () => getSearchSuggestions(jobPool, searchInput, language, 8),
    [jobPool, searchInput, language]
  );

  // Sync URL helpers
  const writeFilterParams = (nextFilters, nextSort = sortBy, nextSearch = debouncedSearch) => {
    const params = new URLSearchParams();
    if (nextSearch && nextSearch.trim()) params.set('search', nextSearch.trim());
    if (nextFilters.qualification !== 'All') params.set('qual', nextFilters.qualification);
    if (nextFilters.jobType !== 'All') params.set('jobType', nextFilters.jobType);
    if (nextFilters.sector !== 'All') params.set('sector', nextFilters.sector);
    if (nextFilters.category !== 'All') params.set('category', nextFilters.category);
    if (nextFilters.region !== 'All') params.set('region', nextFilters.region);
    if (nextFilters.state !== 'All') params.set('state', nextFilters.state);
    if (nextFilters.city && nextFilters.city.trim()) params.set('city', nextFilters.city.trim());
    if (nextFilters.board !== 'All') params.set('board', nextFilters.board);
    if (nextFilters.status !== 'All') params.set('status', nextFilters.status);
    if (nextFilters.salaryMin) params.set('salaryMin', nextFilters.salaryMin);
    if (nextFilters.salaryMax) params.set('salaryMax', nextFilters.salaryMax);
    if (nextFilters.age) params.set('age', nextFilters.age);
    if (nextFilters.experience !== 'All') params.set('experience', nextFilters.experience);
    if (nextFilters.lastDateWindow !== 'All') params.set('lastDateWindow', nextFilters.lastDateWindow);
    if (nextFilters.featuredOnly) params.set('featured', '1');
    if (nextSort && nextSort !== 'newest') params.set('sort', nextSort);
    setSearchParams(params);
    setCurrentPage(1);
  };

  const handleApplyFilters = () => {
    writeFilterParams(draftFilters, sortBy, debouncedSearch);
    setMobileFilterOpen(false);
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setDraftFilters(EMPTY_FILTERS);
    setSpotlightTab('all');
    setSearchParams({});
    setCurrentPage(1);
  };

  const handleQuickQualificationClick = (qualId) => {
    const nextQual = activeFilters.qualification === qualId ? 'All' : qualId;
    const updated = { ...activeFilters, qualification: nextQual };
    setDraftFilters(updated);
    writeFilterParams(updated, sortBy, debouncedSearch);
  };

  const handleSpotlightChange = (tabId) => {
    setSpotlightTab(tabId);
    setCurrentPage(1);
  };

  const handleSortChange = (nextSort) => {
    writeFilterParams(activeFilters, nextSort, debouncedSearch);
  };

  // Voice Search
  const handleVoiceSearch = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.lang = 'en-IN';
        recognition.onstart = () => {
          setIsListening(true);
          setVoiceHint('');
        };
        recognition.onend = () => setIsListening(false);
        recognition.onresult = (event) => {
          const transcript = event.results[0][0].transcript;
          setSearchInput(transcript);
        };
        recognition.start();
      } catch {
        setVoiceHint('Voice search could not start — type keywords above.');
        searchInputRef.current?.focus();
        setTimeout(() => setVoiceHint(''), 3500);
      }
    } else {
      setVoiceHint('Voice search is unavailable in this browser — type keywords above.');
      searchInputRef.current?.focus();
      setTimeout(() => setVoiceHint(''), 3500);
    }
  };

  // Filtered jobs list combining Search + Sidebar Filters + Dashboard Spotlight tab
  const effectiveCombinedFilters = useMemo(() => {
    const base = {
      ...activeFilters,
      search: debouncedSearch,
      sortBy
    };
    if (spotlightTab === 'govt') base.jobType = 'Government';
    else if (spotlightTab === 'private') base.jobType = 'Private';
    else if (spotlightTab === 'closing') base.status = 'CLOSING_SOON';
    else if (spotlightTab === 'featured') base.featuredOnly = true;
    else if (spotlightTab === 'recent') base.sortBy = 'newest';
    return base;
  }, [activeFilters, debouncedSearch, sortBy, spotlightTab]);

  const filteredList = useMemo(
    () => searchAndFilterJobs(jobPool, effectiveCombinedFilters, language),
    [jobPool, effectiveCombinedFilters, language]
  );

  const totalPages = Math.max(1, Math.ceil(filteredList.length / ITEMS_PER_PAGE));
  const paginatedItems = filteredList.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    Object.entries(activeFilters).forEach(([k, v]) => {
      if (k === 'featuredOnly') {
        if (v) count += 1;
      } else if (v && v !== 'All') {
        count += 1;
      }
    });
    if (debouncedSearch.trim()) count += 1;
    if (spotlightTab !== 'all') count += 1;
    return count;
  }, [activeFilters, debouncedSearch, spotlightTab]);

  const handleShareJob = (job) => {
    const slug = job.slug || job.id;
    const shareUrl = `${window.location.origin}/jobs/${slug}`;
    if (navigator.share) {
      navigator.share({ title: job.titleText, url: shareUrl }).catch(() => {});
    } else if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(shareUrl)
        .then(() => {
          setCopiedId(job.id);
          setTimeout(() => setCopiedId((cur) => (cur === job.id ? null : cur)), 2000);
        })
        .catch(() => {});
    }
  };

  const savedSet = useMemo(() => new Set(userProfile.savedJobIds || []), [userProfile.savedJobIds]);
  const reminderSet = useMemo(
    () => new Set((userProfile.reminders || []).map((r) => r.jobId)),
    [userProfile.reminders]
  );

  // Reusable Filter Controls Body (rendered inside desktop sidebar and mobile drawer)
  const renderFilterControls = () => (
    <div className="space-y-4 text-xs">
      {/* Qualification */}
      <div>
        <label className="block font-bold text-slate-700 mb-1.5">Educational Qualification</label>
        <select
          value={draftFilters.qualification}
          onChange={(e) => setDraftFilters({ ...draftFilters, qualification: e.target.value })}
          className="w-full px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
        >
          <option value="All">All Qualifications</option>
          {QUALIFICATION_CATEGORIES.map((q) => (
            <option key={q.id} value={q.id}>
              {q.label} ({qualificationCounts[q.id] || 0})
            </option>
          ))}
        </select>
      </div>

      {/* Job Type & Sector */}
      <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
        <div>
          <label className="block font-bold text-slate-700 mb-1.5">Job Type</label>
          <select
            value={draftFilters.jobType}
            onChange={(e) => setDraftFilters({ ...draftFilters, jobType: e.target.value })}
            className="w-full px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
          >
            <option value="All">All Types (Govt &amp; Private)</option>
            {JOB_TYPES.map((jt) => (
              <option key={jt} value={jt}>
                {jt} Jobs
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1.5">Job Sector</label>
          <select
            value={draftFilters.sector}
            onChange={(e) => setDraftFilters({ ...draftFilters, sector: e.target.value })}
            className="w-full px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
          >
            <option value="All">All Sectors</option>
            {JOB_SECTORS.map((sec) => (
              <option key={sec} value={sec}>
                {sec}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Location: State & City */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <label className="block font-bold text-slate-700">Location (All India / State / City)</label>
        <select
          value={draftFilters.state}
          onChange={(e) => setDraftFilters({ ...draftFilters, state: e.target.value })}
          className="w-full px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
        >
          <option value="All">All India / All States</option>
          {INDIAN_STATES.filter((s) => s !== 'All India').map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={draftFilters.city}
          onChange={(e) => setDraftFilters({ ...draftFilters, city: e.target.value })}
          placeholder="Filter by city (e.g. Hyderabad, Delhi)..."
          className="w-full px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
        />
      </div>

      {/* Salary Range (Monthly INR) */}
      <div className="space-y-1.5 pt-2 border-t border-slate-100">
        <label className="block font-bold text-slate-700">Monthly Salary Range (₹)</label>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            placeholder="Min ₹"
            value={draftFilters.salaryMin}
            onChange={(e) => setDraftFilters({ ...draftFilters, salaryMin: e.target.value })}
            className="w-full px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
          />
          <input
            type="number"
            min="0"
            placeholder="Max ₹"
            value={draftFilters.salaryMax}
            onChange={(e) => setDraftFilters({ ...draftFilters, salaryMax: e.target.value })}
            className="w-full px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
          />
        </div>
      </div>

      {/* Age & Experience */}
      <div className="grid grid-cols-2 lg:grid-cols-1 gap-3 pt-2 border-t border-slate-100">
        <div>
          <label className="block font-bold text-slate-700 mb-1.5">Your Age (Eligibility Check)</label>
          <input
            type="number"
            min="14"
            max="75"
            placeholder="e.g. 24"
            value={draftFilters.age}
            onChange={(e) => setDraftFilters({ ...draftFilters, age: e.target.value })}
            className="w-full px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1.5">Experience</label>
          <select
            value={draftFilters.experience}
            onChange={(e) => setDraftFilters({ ...draftFilters, experience: e.target.value })}
            className="w-full px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
          >
            {EXPERIENCE_OPTIONS.map((exp) => (
              <option key={exp.id} value={exp.id}>
                {exp.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Application Status & Deadline Window */}
      <div className="grid grid-cols-2 lg:grid-cols-1 gap-3 pt-2 border-t border-slate-100">
        <div>
          <label className="block font-bold text-slate-700 mb-1.5">Application Status</label>
          <select
            value={draftFilters.status}
            onChange={(e) => setDraftFilters({ ...draftFilters, status: e.target.value })}
            className="w-full px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
          >
            <option value="All">All Statuses</option>
            <option value="OPEN">Application Open</option>
            <option value="CLOSING_SOON">Closing Soon (≤ 7 days)</option>
            <option value="UPCOMING">Upcoming</option>
            <option value="CLOSED">Closed</option>
            <option value="Admit Card Released">Admit Card Released</option>
            <option value="Result Released">Result Released</option>
          </select>
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1.5">Last Date Window</label>
          <select
            value={draftFilters.lastDateWindow}
            onChange={(e) => setDraftFilters({ ...draftFilters, lastDateWindow: e.target.value })}
            className="w-full px-3 py-2 bg-[#F6F8FC] border border-slate-200 rounded-xl text-slate-800 font-medium focus:bg-white focus:outline-hidden focus:border-[#2468B4]"
          >
            <option value="All">Any Deadline</option>
            <option value="7d">Closing in 7 days</option>
            <option value="15d">Closing in 15 days</option>
            <option value="30d">Closing in 30 days</option>
          </select>
        </div>
      </div>

      {/* Apply & Reset Buttons */}
      <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
        <button
          type="button"
          onClick={handleApplyFilters}
          className="flex-1 py-2.5 px-3 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white font-bold text-xs shadow-2xs cursor-pointer transition-colors"
        >
          Apply Filters
        </button>
        <button
          type="button"
          onClick={() => {
            handleResetFilters();
            setMobileFilterOpen(false);
          }}
          className="py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs cursor-pointer transition-colors"
        >
          Reset
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F7FC] pb-24 lg:pb-16">
      {/* Top Hero Band */}
      <div className="bg-gradient-to-b from-[#1F224D] via-[#273E73] to-[#F4F7FC] pt-3 sm:pt-4 pb-6">
        <div className="max-w-[1240px] mx-auto px-3.5 sm:px-6 space-y-4 sm:space-y-5">
          {/* Hero Banner */}
          <section
            aria-label="Job Notifications Portal"
            className="relative w-full aspect-[2.5/1] sm:aspect-[3.2/1] min-h-[155px] sm:min-h-[190px] rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl shadow-[#081F44]/25 border border-white/10 select-none bg-[#092B7A]"
          >
            <img
              src={jobBannerImg}
              alt="ExamQuestHub Jobs Portal"
              className="absolute inset-0 w-full h-full object-cover object-right block pointer-events-none select-none"
              loading="eager"
              decoding="async"
              fetchPriority="high"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.style.display = 'none';
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#092B7A]/95 via-[#092B7A]/70 to-transparent pointer-events-none" />

            <div className="relative z-10 flex flex-col justify-center h-full px-4 sm:px-8 md:px-12 py-4 max-w-[78%] sm:max-w-[65%]">
              <div className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-bold tracking-wider uppercase mb-1">
                <Briefcase className="w-3.5 h-3.5 text-[#F2BE4F]" />
                <span className="text-white">Verified Recruitment Portal</span>
              </div>
              <h1 className="font-heading font-black text-white text-xl sm:text-3xl md:text-4xl leading-tight tracking-tight">
                Find Your Next <span className="text-[#F2BE4F]">Job Opportunity</span>
              </h1>
              <p className="text-white/90 text-[11px] sm:text-sm font-medium mt-1.5 line-clamp-2 max-w-lg">
                Browse Central &amp; State Government, PSU, Banking, Railway, Defence, Teaching, and Private jobs filtered by your exact qualification.
              </p>
            </div>
          </section>

          {/* Breadcrumb + Saved Jobs Quick Action */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2 text-xs text-white/90 font-medium">
              <Link to="/" className="inline-flex items-center gap-1 hover:text-white font-semibold">
                <Home className="w-3.5 h-3.5" />
                <span>Home</span>
              </Link>
              <span aria-hidden="true">›</span>
              <span className="font-bold text-white">Jobs Dashboard</span>
            </div>

            <Link
              to="/jobs/saved"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/95 hover:bg-white text-[#12345A] text-xs font-bold shadow-xs transition-colors"
            >
              <Bookmark className="w-3.5 h-3.5 text-[#2468B4]" />
              <span>Saved Jobs &amp; Alerts</span>
              {savedSet.size > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#F2BE4F] text-[#0B1F3A] text-[10px] font-black tabular-nums">
                  {savedSet.size}
                </span>
              )}
            </Link>
          </div>

          {/* 4 Summary Metrics Card (Single Horizontal Line) */}
          <section
            aria-label="Available jobs summary"
            className="bg-white rounded-2xl sm:rounded-3xl py-3 px-1.5 sm:p-5 shadow-xs border border-slate-200/80 grid grid-cols-4 divide-x divide-slate-100 text-center tabular-nums"
          >
            <div className="flex flex-col items-center justify-center px-1 sm:px-2 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-blue-50 text-[#2468B4] flex items-center justify-center mb-1">
                <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="font-heading font-black text-sm sm:text-2xl text-[#12345A] leading-tight whitespace-nowrap">
                {stats.totalAvailable}
              </div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 font-semibold leading-tight mt-0.5 whitespace-nowrap">
                <span className="sm:hidden">Available</span>
                <span className="hidden sm:inline">Total Available Jobs</span>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center px-1 sm:px-2 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-1">
                <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="font-heading font-black text-sm sm:text-2xl text-[#12345A] leading-tight whitespace-nowrap">
                {stats.totalVacanciesFormatted}
              </div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 font-semibold leading-tight mt-0.5 whitespace-nowrap">
                <span className="sm:hidden">Vacancies</span>
                <span className="hidden sm:inline">Total Vacancies</span>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center px-1 sm:px-2 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mb-1">
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="font-heading font-black text-sm sm:text-2xl text-[#12345A] leading-tight whitespace-nowrap">
                {stats.closingSoon}
              </div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 font-semibold leading-tight mt-0.5 whitespace-nowrap">
                Closing Soon
              </div>
            </div>

            <div className="flex flex-col items-center justify-center px-1 sm:px-2 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-slate-100 text-[#12345A] flex items-center justify-center mb-1">
                <Landmark className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="font-heading font-black text-sm sm:text-2xl text-[#12345A] leading-tight whitespace-nowrap">
                {stats.totalBoards}
              </div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 font-semibold leading-tight mt-0.5 whitespace-nowrap">
                <span className="sm:hidden">Hiring Orgs</span>
                <span className="hidden sm:inline">Hiring Organizations</span>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="max-w-[1240px] mx-auto px-3.5 sm:px-6 space-y-6">
        {/* 1. QUALIFICATION-BASED JOB CATEGORIES */}
        <section className="space-y-3" aria-label="Jobs by Educational Qualification">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading font-extrabold text-base sm:text-xl text-[#12345A] flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[#2468B4]" />
                <span>Explore Jobs by Qualification</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Automatically classified from official minimum required qualification &amp; eligibility criteria.
              </p>
            </div>
            {activeFilters.qualification !== 'All' && (
              <button
                type="button"
                onClick={() => handleQuickQualificationClick(activeFilters.qualification)}
                className="text-xs font-bold text-[#2468B4] hover:text-[#12345A] cursor-pointer"
              >
                Show All Qualifications
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {QUALIFICATION_CATEGORIES.map((qCat) => {
              const isSelected = activeFilters.qualification === qCat.id;
              const count = qualificationCounts[qCat.id] || 0;
              return (
                <button
                  key={qCat.id}
                  type="button"
                  onClick={() => handleQuickQualificationClick(qCat.id)}
                  title={qCat.description}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[86px] ${
                    isSelected
                      ? 'bg-[#12345A] text-white border-[#12345A] shadow-sm'
                      : 'bg-white text-[#182B45] border-slate-200 hover:border-[#2468B4]/60 hover:shadow-2xs'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[10px] font-black tracking-wider uppercase ${
                        isSelected ? 'text-[#F2BE4F]' : 'text-[#2468B4]'
                      }`}
                    >
                      {qCat.code}
                    </span>
                    <span
                      className={`text-xs font-extrabold tabular-nums ${
                        isSelected ? 'text-white' : 'text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="font-heading font-bold text-xs leading-tight">
                      {qCat.shortLabel}
                    </div>
                    <div
                      className={`text-[10px] mt-0.5 line-clamp-1 ${
                        isSelected ? 'text-white/75' : 'text-slate-400'
                      }`}
                    >
                      {qCat.examples[0]}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. ADVANCED SEARCH BAR WITH INSTANT SUGGESTIONS */}
        <section className="space-y-2.5" ref={searchBoxRef}>
          <div className="relative">
            <Search className="w-4 h-4 sm:w-5 sm:h-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchInput}
              onFocus={() => setSuggestionsOpen(true)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setSuggestionsOpen(true);
              }}
              placeholder="Search by job title, organization, qualification, department, state, city, skills, or notification no..."
              aria-label="Search jobs"
              className="w-full pl-11 pr-24 py-3.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-2xl focus:outline-hidden focus:border-[#2468B4] focus:ring-2 focus:ring-[#2468B4]/10 text-slate-800 placeholder:text-slate-400 shadow-2xs"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {searchBusy && (
                <Loader2 className="w-4 h-4 text-[#2468B4] animate-spin" aria-label="Searching" />
              )}
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedSearch('');
                    const next = new URLSearchParams(searchParams);
                    next.delete('search');
                    setSearchParams(next);
                  }}
                  aria-label="Clear search"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleVoiceSearch}
                title="Voice search"
                aria-label="Voice search"
                className="p-1.5 rounded-lg text-slate-400 hover:text-[#12345A] hover:bg-slate-100 cursor-pointer"
              >
                <Mic className={`w-4 h-4 ${isListening ? 'text-red-500 animate-pulse' : ''}`} />
              </button>
            </div>

            {/* Instant Search Suggestions Dropdown */}
            {suggestionsOpen && searchInput.trim() && searchSuggestions.length > 0 && (
              <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Instant Suggestions
                </div>
                <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {searchSuggestions.map((sug, idx) => (
                    <li key={`${sug.type}-${sug.label}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInput(sug.value);
                          setDebouncedSearch(sug.value);
                          const next = new URLSearchParams(searchParams);
                          next.set('search', sug.value);
                          setSearchParams(next);
                          setSuggestionsOpen(false);
                          setCurrentPage(1);
                        }}
                        className="w-full px-4 py-2.5 text-left hover:bg-[#EAF3FF]/60 flex items-center justify-between gap-3 text-xs cursor-pointer"
                      >
                        <span className="font-semibold text-[#182B45] truncate">{sug.label}</span>
                        <span className="text-[10.5px] font-bold text-[#2468B4] shrink-0">
                          {sug.type}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {voiceHint && <p className="text-[11px] text-slate-500 px-1 font-medium">{voiceHint}</p>}
        </section>

        {/* 3. DASHBOARD SPOTLIGHT TABS + POPULAR CATEGORIES */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: 'all', label: `All Jobs (${jobPool.length})` },
              { id: 'govt', label: `Latest Govt Jobs (${stats.govtCount})` },
              { id: 'private', label: `Latest Private Jobs (${stats.privateCount})` },
              { id: 'recent', label: 'Recently Added' },
              { id: 'closing', label: `Closing Soon (${stats.closingSoon})` },
              { id: 'featured', label: 'Featured Notifications' }
            ].map((tab) => {
              const active = spotlightTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSpotlightChange(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#12345A] text-[#F2BE4F] shadow-2xs'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Mobile Filter Trigger */}
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-[#12345A] shadow-2xs cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#2468B4]" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-[#12345A] text-white text-[10px] tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>
        </section>

        {/* Popular Categories & Recently Viewed Quick Strip */}
        {(popularCategories.length > 0 || recentlyViewedJobs.length > 0) && (
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {popularCategories.length > 0 && (
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#2468B4]" />
                    <span>Popular Job Categories</span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {popularCategories.map(([catName, count]) => {
                    const active = activeFilters.category === catName;
                    return (
                      <button
                        key={catName}
                        type="button"
                        onClick={() => {
                          const next = {
                            ...activeFilters,
                            category: active ? 'All' : catName
                          };
                          setDraftFilters(next);
                          writeFilterParams(next, sortBy, debouncedSearch);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer tabular-nums ${
                          active
                            ? 'bg-[#12345A] text-white border-[#12345A]'
                            : 'bg-[#F6F8FC] text-slate-700 border-slate-200 hover:border-[#2468B4]'
                        }`}
                      >
                        {catName} · {count}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {recentlyViewedJobs.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#2468B4]" />
                    <span>Recently Viewed</span>
                  </span>
                  <Link
                    to="/jobs/saved"
                    className="text-[11px] font-bold text-[#2468B4] hover:underline"
                  >
                    View All
                  </Link>
                </div>
                <ul className="space-y-1.5">
                  {recentlyViewedJobs.slice(0, 3).map((rj) => (
                    <li key={rj.id}>
                      <Link
                        to={`/jobs/${rj.slug || rj.id}`}
                        className="block text-xs font-semibold text-[#182B45] hover:text-[#2468B4] truncate"
                      >
                        {rj.titleText}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* 4. MAIN WORKSPACE: LEFT FILTER SIDEBAR (DESKTOP) + LISTINGS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Desktop Sidebar Filters */}
          <aside className="hidden lg:block lg:col-span-3 bg-white rounded-2xl border border-slate-200/90 p-5 sticky top-20 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 font-heading font-extrabold text-sm text-[#12345A]">
                <Filter className="w-4 h-4 text-[#2468B4]" />
                <span>Advanced Filters</span>
              </div>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[11px] font-bold text-red-600 hover:underline cursor-pointer"
                >
                  Reset ({activeFilterCount})
                </button>
              )}
            </div>

            {renderFilterControls()}
          </aside>

          {/* Main Job Results Column */}
          <div className="lg:col-span-9 space-y-4">
            {/* Result Count + Sort + View Mode Bar */}
            <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-extrabold text-[#12345A] tabular-nums">
                  {filteredList.length} {filteredList.length === 1 ? 'Job' : 'Jobs'} Found
                </span>
                {activeFilters.qualification !== 'All' && (
                  <span className="text-slate-500">
                    · Qualification: <strong className="text-[#12345A]">{QUALIFICATION_MAP[activeFilters.qualification]?.shortLabel}</strong>
                  </span>
                )}
                {debouncedSearch && (
                  <span className="text-slate-500">
                    · Matching &ldquo;<strong className="text-[#12345A]">{debouncedSearch}</strong>&rdquo;
                  </span>
                )}
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1 text-red-600 font-semibold hover:underline ml-1 cursor-pointer"
                  >
                    <RefreshCcw className="w-3 h-3" />
                    <span>Clear All</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Sort Selector */}
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-500 font-semibold hidden sm:inline">Sort:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => handleSortChange(e.target.value)}
                    aria-label="Sort jobs"
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-[#F6F8FC] text-xs font-bold text-slate-700 cursor-pointer focus:outline-hidden focus:border-[#2468B4]"
                  >
                    <option value="newest">Newest First</option>
                    <option value="deadline">Closing Soonest</option>
                    <option value="vacancies">Most Vacancies</option>
                    <option value="salary">Highest Salary</option>
                  </select>
                </div>

                {/* View Mode Toggle */}
                <div className="flex items-center rounded-xl border border-slate-200 bg-[#F6F8FC] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      viewMode === 'grid'
                        ? 'bg-[#12345A] text-white'
                        : 'text-slate-600 hover:text-[#12345A]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Cards</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('row')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      viewMode === 'row'
                        ? 'bg-[#12345A] text-white'
                        : 'text-slate-600 hover:text-[#12345A]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Compact List</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Expand All / Collapse All strip for Row mode */}
            {viewMode === 'row' && paginatedItems.length > 0 && !loading && (
              <div className="flex items-center justify-between text-xs text-slate-600 px-1">
                <span>Tap any row to preview eligibility, salary, and important dates.</span>
                <button
                  type="button"
                  onClick={() => {
                    const allExp = paginatedItems.every((u) => expandedIds[u.id]);
                    if (allExp) setExpandedIds({});
                    else {
                      const next = {};
                      paginatedItems.forEach((u) => {
                        next[u.id] = true;
                      });
                      setExpandedIds(next);
                    }
                  }}
                  className="font-bold text-[#2468B4] hover:text-[#12345A] cursor-pointer"
                >
                  {paginatedItems.every((u) => expandedIds[u.id]) ? 'Collapse All' : 'Expand All'}
                </button>
              </div>
            )}

            {/* Listings Output */}
            {loading ? (
              <SkeletonLoader count={6} />
            ) : paginatedItems.length > 0 ? (
              <div className="space-y-5">
                {viewMode === 'grid' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {paginatedItems.map((job) => (
                      <JobCard
                        key={job.id}
                        item={job}
                        layout="card"
                        isSaved={savedSet.has(job.id)}
                        onToggleSave={(id) => toggleSavedJob(id, currentUser?.uid || null)}
                        hasReminder={reminderSet.has(job.id)}
                        onToggleReminder={(j) => toggleJobReminder(j, currentUser?.uid || null)}
                        copied={copiedId === job.id}
                        onShare={handleShareJob}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {paginatedItems.map((job) => (
                      <JobCard
                        key={job.id}
                        item={job}
                        layout="row"
                        expanded={!!expandedIds[job.id]}
                        onToggleExpand={(id) =>
                          setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
                        }
                        isSaved={savedSet.has(job.id)}
                        onToggleSave={(id) => toggleSavedJob(id, currentUser?.uid || null)}
                        hasReminder={reminderSet.has(job.id)}
                        onToggleReminder={(j) => toggleJobReminder(j, currentUser?.uid || null)}
                        copied={copiedId === job.id}
                        onShare={handleShareJob}
                      />
                    ))}
                  </div>
                )}

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-4">
                    <button
                      type="button"
                      disabled={currentPage === 1}
                      onClick={() => {
                        setCurrentPage((p) => p - 1);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="p-2.5 rounded-xl border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="w-4 h-4 text-[#12345A]" />
                    </button>

                    <div className="flex items-center gap-1.5 tabular-nums">
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => {
                            setCurrentPage(pageNum);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className={`w-9 h-9 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            currentPage === pageNum
                              ? 'bg-[#12345A] text-white shadow-xs'
                              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={currentPage === totalPages}
                      onClick={() => {
                        setCurrentPage((p) => p + 1);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="p-2.5 rounded-xl border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                      aria-label="Next page"
                    >
                      <ChevronRight className="w-4 h-4 text-[#12345A]" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <EmptyState
                title={
                  jobPool.length === 0
                    ? 'No job notifications published yet'
                    : 'No matching jobs found'
                }
                description={
                  jobPool.length === 0
                    ? 'Verified recruitment notifications added in Admin Portal will appear here automatically.'
                    : 'Try clearing some filters or adjusting your qualification, state, salary, or search keywords.'
                }
                actionLabel={jobPool.length > 0 ? 'Reset All Filters' : undefined}
                onAction={jobPool.length > 0 ? handleResetFilters : undefined}
              />
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer via Portal (renders cleanly above MobileBottomNav) */}
      {mobileFilterOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[90] lg:hidden flex justify-end bg-slate-900/50 backdrop-blur-xs">
            <div className="w-full max-w-sm bg-white h-[100dvh] flex flex-col shadow-2xl">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2 font-heading font-extrabold text-sm text-[#12345A]">
                  <SlidersHorizontal className="w-4 h-4 text-[#2468B4]" />
                  <span>Filter Jobs</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  aria-label="Close filters"
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 pb-10">
                {renderFilterControls()}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
