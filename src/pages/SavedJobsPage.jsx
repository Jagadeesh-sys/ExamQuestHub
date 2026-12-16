import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  Bell,
  Clock,
  SlidersHorizontal,
  ArrowLeft,
  CheckCircle2,
  LogIn,
  LogOut,
  Trash2,
  Sparkles,
  ExternalLink,
  AlertTriangle,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import {
  subscribeToUpdates,
  subscribeToUserJobProfile,
  getUserJobProfile,
  saveUserJobProfile,
  toggleSavedJob,
  toggleJobReminder
} from '../firebase/firestoreService.js';
import {
  QUALIFICATION_CATEGORIES,
  JOB_SECTORS,
  INDIAN_STATES,
  normalizeJobRecord
} from '../utils/jobEngine.js';
import { formatDisplayDate } from '../utils/notificationStatus.js';
import JobCard from '../components/JobCard.jsx';
import Breadcrumbs from '../components/Breadcrumbs.jsx';
import SkeletonLoader from '../components/SkeletonLoader.jsx';
import useAutoStatusRefresh from '../hooks/useAutoStatusRefresh.js';

export default function SavedJobsPage() {
  const { currentUser, loginUserWithGoogle, logoutUser, isFirebaseConfigured, authError, setAuthError } = useAuth();
  const { language } = useLanguage();
  useAutoStatusRefresh();

  const [updates, setUpdates] = useState([]);
  const [profile, setProfile] = useState({
    savedJobIds: [],
    recentlyViewed: [],
    reminders: [],
    preferredQualifications: [],
    preferredStates: [],
    preferredSectors: [],
    alertsEnabled: false
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('saved'); // 'saved' | 'reminders' | 'recent' | 'alerts'
  const [authBusy, setAuthBusy] = useState(false);
  const [saveToast, setSaveToast] = useState('');

  useEffect(() => {
    setLoading(true);
    const unsubUpdates = subscribeToUpdates((list) => {
      setUpdates(Array.isArray(list) ? list : []);
      setLoading(false);
    }, false);
    return () => unsubUpdates();
  }, []);

  useEffect(() => {
    const uid = currentUser?.uid || null;
    if (uid) {
      getUserJobProfile(uid).then((p) => p && setProfile(p)).catch(() => {});
    }
    const unsubProfile = subscribeToUserJobProfile((p) => {
      if (p) setProfile(p);
    }, uid);
    return () => unsubProfile();
  }, [currentUser?.uid]);

  const normalizedById = useMemo(() => {
    const map = new Map();
    updates.forEach((u) => {
      const norm = normalizeJobRecord(u, language);
      if (norm) {
        map.set(norm.id, norm);
        if (norm.slug) map.set(norm.slug, norm);
      }
    });
    return map;
  }, [updates, language]);

  const savedJobs = useMemo(
    () => (profile.savedJobIds || []).map((id) => normalizedById.get(id)).filter(Boolean),
    [profile.savedJobIds, normalizedById]
  );

  const recentJobs = useMemo(
    () => (profile.recentlyViewed || []).map((entry) => normalizedById.get(entry.id || entry.slug)).filter(Boolean),
    [profile.recentlyViewed, normalizedById]
  );

  const matchedAlertJobs = useMemo(() => {
    const quals = profile.preferredQualifications || [];
    const states = profile.preferredStates || [];
    const sectors = profile.preferredSectors || [];
    if (quals.length === 0 && states.length === 0 && sectors.length === 0) return [];

    return updates
      .map((u) => normalizeJobRecord(u, language))
      .filter((job) => {
        if (!job || job.isClosed) return false;
        const qualOk = quals.length === 0 || quals.some((q) => job.qualificationCategories.includes(q));
        const stateOk =
          states.length === 0 ||
          states.some(
            (st) =>
              st === 'All India' ||
              String(job.stateText || job.region || '').toLowerCase() === st.toLowerCase()
          );
        const sectorOk = sectors.length === 0 || sectors.includes(job.sector);
        return qualOk && stateOk && sectorOk;
      })
      .slice(0, 6);
  }, [updates, profile, language]);

  const togglePrefItem = async (field, value) => {
    const currentArr = Array.isArray(profile[field]) ? profile[field] : [];
    const exists = currentArr.includes(value);
    const nextArr = exists ? currentArr.filter((v) => v !== value) : [...currentArr, value];
    await saveUserJobProfile({ [field]: nextArr }, currentUser?.uid || null);
    setSaveToast('Job alert preferences updated.');
    setTimeout(() => setSaveToast(''), 2500);
  };

  const handleToggleAlerts = async () => {
    await saveUserJobProfile({ alertsEnabled: !profile.alertsEnabled }, currentUser?.uid || null);
    setSaveToast(!profile.alertsEnabled ? 'Job alerts enabled for your preferences.' : 'Job alerts paused.');
    setTimeout(() => setSaveToast(''), 2500);
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    await loginUserWithGoogle();
    setAuthBusy(false);
  };

  return (
    <div className="max-w-[1240px] mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-6 pb-28 lg:pb-12">
      <Breadcrumbs
        items={[
          { label: 'Latest Jobs', to: '/jobs' },
          { label: 'Saved Jobs & Alerts' }
        ]}
      />

      {/* Top Account & Sync Header */}
      <div className="bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-6 border border-[#E3EAF2] shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#2468B4] uppercase tracking-wider">
            <Bookmark className="w-3.5 h-3.5" />
            <span>Personalized Job Tracker</span>
          </div>
          <h1 className="font-heading font-extrabold text-xl sm:text-2xl text-[#12345A]">
            Saved Jobs, Reminders &amp; Job Alerts
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            {currentUser
              ? `Synced to ${currentUser.email || currentUser.displayName || 'your account'} across devices.`
              : 'Saved locally on this browser. Sign in with Google to sync bookmarks and alert preferences across devices.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/jobs"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Jobs</span>
          </Link>

          {isFirebaseConfigured && (
            currentUser ? (
              <button
                type="button"
                onClick={logoutUser}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-500" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#12345A] hover:bg-[#0B1F3A] text-white text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authBusy ? 'Signing in...' : 'Sign in to Sync'}</span>
              </button>
            )
          )}
        </div>
      </div>

      {authError && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
          <button
            type="button"
            onClick={() => setAuthError?.(null)}
            className="p-0.5 text-amber-700 hover:text-amber-950 shrink-0 cursor-pointer"
            aria-label="Dismiss auth message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {saveToast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'saved', label: `Saved Jobs (${savedJobs.length})`, icon: Bookmark },
          { id: 'reminders', label: `Reminders (${profile.reminders?.length || 0})`, icon: Bell },
          { id: 'recent', label: `Recently Viewed (${recentJobs.length})`, icon: Clock },
          { id: 'alerts', label: 'Job Alert Preferences', icon: SlidersHorizontal }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#12345A] text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <SkeletonLoader count={3} />
      ) : (
        <>
          {/* SAVED JOBS TAB */}
          {activeTab === 'saved' && (
            <section className="space-y-4">
              {savedJobs.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {savedJobs.map((job) => (
                    <JobCard
                      key={job.id}
                      item={job}
                      layout="card"
                      isSaved
                      onToggleSave={(id) => toggleSavedJob(id, currentUser?.uid || null)}
                    />
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
                  <Bookmark className="w-8 h-8 text-slate-400 mx-auto" />
                  <h2 className="font-heading font-bold text-base text-[#12345A]">
                    No saved jobs yet
                  </h2>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Tap the bookmark icon on any job notification to save it here for quick application tracking.
                  </p>
                  <Link
                    to="/jobs"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#12345A] text-white text-xs font-bold rounded-xl"
                  >
                    Explore Latest Jobs
                  </Link>
                </div>
              )}
            </section>
          )}

          {/* REMINDERS TAB */}
          {activeTab === 'reminders' && (
            <section className="space-y-3">
              {profile.reminders && profile.reminders.length > 0 ? (
                profile.reminders.map((rem) => {
                  const matched = normalizedById.get(rem.jobId) || normalizedById.get(rem.slug);
                  return (
                    <div
                      key={rem.jobId}
                      className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <Link
                          to={`/jobs/${rem.slug || rem.jobId}`}
                          className="font-heading font-bold text-sm text-[#12345A] hover:text-[#2468B4] line-clamp-1"
                        >
                          {matched?.titleText || rem.title || 'Saved Job Reminder'}
                        </Link>
                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 tabular-nums">
                          <span>
                            Last Date:{' '}
                            <strong className="text-amber-900">
                              {rem.lastDate ? formatDisplayDate(rem.lastDate) : 'Not specified'}
                            </strong>
                          </span>
                          {matched?.daysRemaining !== null && matched?.daysRemaining !== undefined && (
                            <span>
                              ·{' '}
                              {matched.daysRemaining < 0
                                ? 'Application Closed'
                                : matched.daysRemaining === 0
                                  ? 'Closes Today'
                                  : `${matched.daysRemaining} days left`}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          to={`/jobs/${rem.slug || rem.jobId}`}
                          className="px-3 py-1.5 rounded-lg bg-[#12345A] text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <span>View</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => toggleJobReminder({ id: rem.jobId }, currentUser?.uid || null)}
                          className="p-2 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                          title="Remove reminder"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
                  <Bell className="w-8 h-8 text-slate-400 mx-auto" />
                  <h2 className="font-heading font-bold text-base text-[#12345A]">
                    No active application reminders
                  </h2>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Use the Remind Me button on any job detail page or expanded card to track closing deadlines.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* RECENTLY VIEWED TAB */}
          {activeTab === 'recent' && (
            <section className="space-y-4">
              {recentJobs.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {recentJobs.map((job) => (
                    <JobCard
                      key={job.id}
                      item={job}
                      layout="card"
                      isSaved={(profile.savedJobIds || []).includes(job.id)}
                      onToggleSave={(id) => toggleSavedJob(id, currentUser?.uid || null)}
                    />
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
                  <Clock className="w-8 h-8 text-slate-400 mx-auto" />
                  <h2 className="font-heading font-bold text-base text-[#12345A]">
                    No recently viewed jobs yet
                  </h2>
                  <p className="text-xs text-slate-500">
                    Jobs you open will appear here automatically for quick access.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* JOB ALERT PREFERENCES TAB */}
          {activeTab === 'alerts' && (
            <section className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#E3EAF2] p-5 sm:p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="font-heading font-bold text-base text-[#12345A]">
                      Personalized Job Alert Filters
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Select your qualification, preferred states, and target sectors to filter matching alerts automatically.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleAlerts}
                    className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
                      profile.alertsEnabled
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {profile.alertsEnabled ? 'Alerts Active' : 'Enable Job Alerts'}
                  </button>
                </div>

                {/* Preferred Qualifications */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Preferred Qualifications
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {QUALIFICATION_CATEGORIES.map((q) => {
                      const active = (profile.preferredQualifications || []).includes(q.id);
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => togglePrefItem('preferredQualifications', q.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#12345A] text-white border-[#12345A]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {q.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Preferred Job Sectors */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Preferred Job Sectors
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {JOB_SECTORS.map((sec) => {
                      const active = (profile.preferredSectors || []).includes(sec);
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => togglePrefItem('preferredSectors', sec)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#12345A] text-white border-[#12345A]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {sec}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Preferred States */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Preferred States / Locations
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {INDIAN_STATES.slice(0, 14).map((st) => {
                      const active = (profile.preferredStates || []).includes(st);
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => togglePrefItem('preferredStates', st)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#12345A] text-white border-[#12345A]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Matching Active Jobs Preview */}
              {matchedAlertJobs.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-heading font-bold text-base text-[#12345A] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#2468B4]" />
                    <span>Jobs Matching Your Preferences ({matchedAlertJobs.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {matchedAlertJobs.map((job) => (
                      <JobCard
                        key={job.id}
                        item={job}
                        layout="card"
                        isSaved={(profile.savedJobIds || []).includes(job.id)}
                        onToggleSave={(id) => toggleSavedJob(id, currentUser?.uid || null)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
