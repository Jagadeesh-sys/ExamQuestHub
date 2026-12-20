import {
  collection,
  doc,
  getDocs,
  getDocsFromServer,
  getDoc,
  getDocFromServer,
  setDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  onSnapshot,
  query,
  where,
  limit
} from 'firebase/firestore';
import { db, auth, isFirebaseConfigured } from './config.js';
import {
  INITIAL_UPDATES,
  INITIAL_CURRENT_AFFAIRS,
  INITIAL_QUESTIONS,
  INITIAL_RESOURCES
} from '../data/initialData.js';
import { logAppError } from '../utils/errorLogger.js';
import { getIdbItem, setIdbItem } from '../utils/idbCache.js';
import {
  AUTO_CLOSED_FLAG,
  hasDeadlinePassed,
  withEffectiveStatus,
  withEffectiveStatusList,
  normalizeDateIST,
  getApplicationStartDate,
  getApplicationLastDate,
  calculateJobStatus,
  formatDateIST
} from '../utils/notificationStatus.js';
import { getDefaultImageForTopic as defaultImageForTopic, DEFAULT_TOPIC_IMAGES } from './topicImages.js';
import {
  normalizeCurrentAffairCopyrightFields,
  isLocalFallbackIllustrationUrl,
  evaluateImageAuditMetadata
} from '../constants/imageCopyright.js';
import { loadAllRRBQuestions, loadBankManifest, getVerifiedMockStats } from '../services/rrbMockService.js';
import { classifyQuestionConceptually, extractProvenance } from '../utils/questionClassifier.js';
import { SUBJECT_TOPIC_TREE } from '../constants/examHierarchy.js';
import { findDuplicateJob } from '../utils/jobEngine.js';
import {
  safeJsonParse,
  sanitizeExternalUrl,
  sanitizeMediaUrl,
  sanitizeDocumentUrl,
  stripDangerousKeys
} from '../utils/security.js';

export { DEFAULT_TOPIC_IMAGES };

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
};

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified || false
    },
    operationType,
    path
  };
  logAppError({
    category: 'Firestore',
    message: `${operationType} on ${path}: ${errInfo.error}`,
    component: 'firestoreService'
  });
  notifyFirestoreQuotaError(error);
  return errInfo;
}

export async function testConnection() {
  if (!isFirebaseConfigured || !db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    markSyncSuccess();
    return true;
  } catch (error) {
    if (isQuotaError(error)) {
      notifyFirestoreQuotaError(error);
    } else if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('[Firestore] Client is offline; operating with cached data.');
    }
    return false;
  }
}

const CANONICAL_TOPIC_UNITS_COUNT = Object.values(SUBJECT_TOPIC_TREE || {}).reduce(
  (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
  0
);

const STORAGE_KEYS = {
  UPDATES: 'eqh_db_updates_v1',
  CURRENT_AFFAIRS: 'eqh_db_current_affairs_v1',
  CURRENT_AFFAIRS_LITE: 'eqh_db_current_affairs_lite_v1',
  QUESTIONS: 'eqh_db_questions_v1',
  MOCK_QUESTIONS: 'eqh_db_mock_questions_v1',
  MOCK_STATS: 'eqh_db_mock_stats_v10',
  RESOURCES: 'eqh_db_resources_v1',
  ADMINS: 'eqh_db_admins_v1',
  USER_JOB_PROFILE: 'eqh_user_job_profile_v1'
};

const IDB_CURRENT_AFFAIRS_KEY = 'eqh_idb_current_affairs_v1';
const IDB_MOCK_QUESTIONS_KEY = 'eqh_idb_mock_questions_v1';
const STORAGE_MOCK_SYNC_TS_KEY = 'eqh_mock_stats_synced_at_v1';
const QUOTA_PAUSE_STORAGE_KEY = 'eqh_firestore_quota_paused_until_v1';
const QUOTA_COOLDOWN_MS = 5 * 60 * 1000;
const COLLECTION_TTL_MS = 2 * 60 * 1000;
const MOCK_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_INLINE_BYTES = 700000;

let lastFirestoreError = null;
let inMemoryCurrentAffairs = null;
let caIdbHydrated = false;
let caPersistentUnsubscribe = null;
let caPrefetchPromise = null;
let lastServerRefreshMs = 0;

let updatesPersistentUnsubscribe = null;
let inMemoryUpdates = null;
let updatesLastFetchedAt = 0;
let caLastFetchedAt = 0;
let inMemoryQuestions = null;
let questionsLastFetchedAt = 0;
let inMemoryResources = null;
let resourcesLastFetchedAt = 0;
let inMemoryMockQuestions = null;
let mockQuestionsLastFetchedAt = 0;
let quotaPausedUntil = 0;

try {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    const rawPause = Number(window.sessionStorage.getItem(QUOTA_PAUSE_STORAGE_KEY) || 0);
    if (Number.isFinite(rawPause) && rawPause > Date.now()) {
      quotaPausedUntil = rawPause;
    }
  }
} catch {
  // ignore sessionStorage failure
}

export function isQuotaError(err) {
  if (!err) return false;
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    code === 'resource-exhausted' ||
    code === 'firestore/resource-exhausted' ||
    msg.includes('quota exceeded') ||
    msg.includes('resource-exhausted')
  );
}

export function isFirestoreQuotaPaused() {
  if (quotaPausedUntil > Date.now()) return true;
  if (quotaPausedUntil !== 0) {
    quotaPausedUntil = 0;
  }
  return false;
}

export function clearFirestoreQuotaPause() {
  quotaPausedUntil = 0;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(QUOTA_PAUSE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function getLastFirestoreError() {
  return lastFirestoreError;
}

/**
 * Live sync state, updated only from real Firestore responses.
 * `live` stays false until a read genuinely succeeds, so the UI never claims
 * a healthy connection that has not been verified.
 */
const syncState = {
  configured: !!(isFirebaseConfigured && db),
  live: false,
  quotaExceeded: isFirestoreQuotaPaused(),
  lastError: isFirestoreQuotaPaused()
    ? 'Firestore daily free-tier quota exceeded (resets midnight Pacific). Using cached/local data.'
    : null,
  lastSyncAt: null
};
const syncSubscribers = new Set();

function updateSyncState(patch) {
  Object.assign(syncState, patch);
  const snapshot = { ...syncState };
  syncSubscribers.forEach((fn) => {
    try {
      fn(snapshot);
    } catch (e) {
      // A broken subscriber must never break data loading.
    }
  });
}

function detachActiveListenersOnQuotaExhausted() {
  if (caPersistentUnsubscribe) {
    try {
      caPersistentUnsubscribe();
    } catch {
      // ignore
    }
    caPersistentUnsubscribe = null;
  }
  if (updatesPersistentUnsubscribe) {
    try {
      updatesPersistentUnsubscribe();
    } catch {
      // ignore
    }
    updatesPersistentUnsubscribe = null;
  }
}

export function notifyFirestoreQuotaError(err) {
  if (!isQuotaError(err)) return false;
  quotaPausedUntil = Date.now() + QUOTA_COOLDOWN_MS;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(QUOTA_PAUSE_STORAGE_KEY, String(quotaPausedUntil));
    }
  } catch {
    // ignore
  }
  detachActiveListenersOnQuotaExhausted();
  const friendly =
    'Firestore daily free-tier quota exceeded (resets midnight Pacific). Operating safely on local/offline cache.';
  lastFirestoreError = friendly;
  updateSyncState({ live: false, quotaExceeded: true, lastError: friendly });
  return true;
}

function markSyncSuccess() {
  clearFirestoreQuotaPause();
  lastFirestoreError = null;
  updateSyncState({
    live: true,
    quotaExceeded: false,
    lastError: null,
    lastSyncAt: new Date().toISOString()
  });
}

function markSyncFailure(err) {
  if (notifyFirestoreQuotaError(err)) {
    return lastFirestoreError;
  }
  const msg = err instanceof Error ? err.message : String(err);
  updateSyncState({ live: false, quotaExceeded: false, lastError: msg });
  return msg;
}

export function getSyncState() {
  return { ...syncState };
}

export function subscribeToSyncState(callback) {
  syncSubscribers.add(callback);
  callback({ ...syncState });
  return () => {
    syncSubscribers.delete(callback);
  };
}

export const getDefaultImageForTopic = defaultImageForTopic;

function getLocalData(key, defaultData) {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem(key) : null;
    if (!raw) return defaultData;
    const parsed = safeJsonParse(raw, null);
    return parsed !== null ? parsed : defaultData;
  } catch (e) {
    console.warn('[Cache] Read error for key', key, e);
    return defaultData;
  }
}

function saveLocalData(key, data) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (key === STORAGE_KEYS.MOCK_QUESTIONS) {
        // Large question collections exceed the 5 MB localStorage quota and stall JSON serialization
        return;
      }
      const serialized = JSON.stringify(data);
      if (serialized.length > 1500000) {
        return;
      }
      window.localStorage.setItem(key, serialized);
    }
  } catch (e) {
    if (e?.name !== 'QuotaExceededError') {
      console.warn('[Cache] Save error for key', key, e);
    }
  }
}

function serializeValue(value) {
  if (value && typeof value.toDate === 'function') {
    try {
      return value.toDate().toISOString();
    } catch {
      return String(value);
    }
  }
  if (Array.isArray(value)) return value.map(serializeValue);
  if (value && typeof value === 'object' && value.constructor === Object) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = serializeValue(v);
    }
    return out;
  }
  return value;
}

function hydrateDoc(id, data) {
  return { id, ...serializeValue(data || {}) };
}

function stripUndefined(value) {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== 'object') return value;
  if (typeof value.toDate === 'function') return value;
  if (Array.isArray(value)) {
    return value.map(stripUndefined).filter((item) => item !== undefined);
  }
  const out = {};
  for (const [key, nested] of Object.entries(value)) {
    if (nested === undefined) continue;
    const cleaned = stripUndefined(nested);
    if (cleaned !== undefined) out[key] = cleaned;
  }
  return out;
}

function sortByDateDesc(items, field = 'publishedAt') {
  return [...items].sort((a, b) => {
    const av = String(a[field] || a.eventDate || a.updatedAt || '');
    const bv = String(b[field] || b.eventDate || b.updatedAt || '');
    if (bv !== av) return bv.localeCompare(av);
    const au = String(a.updatedAt || a.id || '');
    const bu = String(b.updatedAt || b.id || '');
    return bu.localeCompare(au);
  });
}

function isDraft(item) {
  const status = String(item?.status || '').toLowerCase();
  return status === 'draft' || status === 'unpublished' || item?.published === false;
}

function safeId(raw, prefix) {
  const source = String(raw || `${prefix}-${Date.now()}`);
  return source
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/(^-|-$)/g, '') || `${prefix}-${Date.now()}`;
}

function recordError(component, err) {
  const msg = err instanceof Error ? err.message : String(err);
  lastFirestoreError = msg;
  logAppError({
    category: 'Firestore',
    message: msg,
    component
  });
  notifyFirestoreQuotaError(err);
  return msg;
}

function assertInlineSize(payload) {
  const image = payload.imageUrl || payload.pdfUrl || payload.downloadUrl || '';
  if (typeof image === 'string' && image.startsWith('data:') && image.length > MAX_INLINE_BYTES) {
    throw new Error('File is too large for Firestore (1 MB document limit). Use an image/PDF URL instead of uploading a large file.');
  }
}

function requireFirebaseWrite() {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not connected. The change was not saved for other devices.');
  }
}

async function fetchCollection(name, maxDocs = 250) {
  const ref = collection(db, name);
  const q = maxDocs > 0 ? query(ref, limit(maxDocs)) : ref;
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => hydrateDoc(d.id, d.data()));
}

function cachedOrEmpty(key) {
  const cached = getLocalData(key, null);
  return Array.isArray(cached) ? cached : [];
}

const updatesSubscribers = new Set();

export function mergeUpdatesWithInitial(customItems) {
  const custom = Array.isArray(customItems) ? customItems : [];
  if (custom.length === 0) return INITIAL_UPDATES;

  const customIds = new Set(custom.map((c) => c.id).filter(Boolean));
  const customTitles = new Set(
    custom.map((c) => (c.title?.en || c.title || '').toLowerCase().trim()).filter(Boolean)
  );

  const nonOverlapping = INITIAL_UPDATES.filter((base) => {
    if (customIds.has(base.id)) return false;
    const titleKey = (base.title?.en || base.title || '').toLowerCase().trim();
    if (titleKey && customTitles.has(titleKey)) return false;
    return true;
  });

  return sortByDateDesc([...custom, ...nonOverlapping]);
}

function notifyUpdatesSubscribers(items) {
  const merged = mergeUpdatesWithInitial(items);
  updatesSubscribers.forEach((subscriber) => {
    try {
      subscriber(merged);
    } catch (err) {
      console.warn('[UpdatesSubscriber] Error in listener:', err);
    }
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEYS.UPDATES) {
      const next = safeJsonParse(e.newValue || '[]', []);
      if (Array.isArray(next)) {
        notifyUpdatesSubscribers(next);
      }
    }
  });
}

function ensureUpdatesLiveSync() {
  if (!isFirebaseConfigured || !db || updatesPersistentUnsubscribe || isFirestoreQuotaPaused()) return;
  try {
    updatesPersistentUnsubscribe = onSnapshot(
      query(collection(db, 'updates'), limit(150)),
      (snapshot) => {
        const items = sortByDateDesc(snapshot.docs.map((d) => hydrateDoc(d.id, d.data())));
        inMemoryUpdates = items;
        updatesLastFetchedAt = Date.now();
        saveLocalData(STORAGE_KEYS.UPDATES, items);
        markSyncSuccess();
        notifyUpdatesSubscribers(items);
      },
      (error) => {
        recordError('subscribeToUpdates', error);
        markSyncFailure(error);
        updatesPersistentUnsubscribe = null;
      }
    );
  } catch (err) {
    recordError('subscribeToUpdates', err);
    markSyncFailure(err);
    updatesPersistentUnsubscribe = null;
  }
}

export async function getUpdates(includeDrafts = false, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && Array.isArray(inMemoryUpdates) && now - updatesLastFetchedAt < COLLECTION_TTL_MS) {
    const merged = mergeUpdatesWithInitial(inMemoryUpdates);
    return withEffectiveStatusList(includeDrafts ? merged : merged.filter((item) => !isDraft(item)));
  }

  if (isFirebaseConfigured && db && (!isFirestoreQuotaPaused() || forceRefresh)) {
    try {
      const items = sortByDateDesc(await fetchCollection('updates', 150));
      inMemoryUpdates = items;
      updatesLastFetchedAt = Date.now();
      if (items.length > 0) {
        saveLocalData(STORAGE_KEYS.UPDATES, items);
      }
      markSyncSuccess();
      const merged = mergeUpdatesWithInitial(items);
      return withEffectiveStatusList(includeDrafts ? merged : merged.filter((item) => !isDraft(item)));
    } catch (err) {
      recordError('firestoreService.getUpdates', err);
      markSyncFailure(err);
      const cached = cachedOrEmpty(STORAGE_KEYS.UPDATES);
      const merged = mergeUpdatesWithInitial(cached);
      return withEffectiveStatusList(includeDrafts ? merged : merged.filter((item) => !isDraft(item)));
    }
  }

  const cached = getLocalData(STORAGE_KEYS.UPDATES, []);
  const merged = mergeUpdatesWithInitial(cached);
  return withEffectiveStatusList(includeDrafts ? merged : merged.filter((item) => !isDraft(item)));
}

export function subscribeToUpdates(callback, includeDrafts = false) {
  // 1. Immediately emit current cached/local updates so UI doesn't hang or delay
  const cached = Array.isArray(inMemoryUpdates) && inMemoryUpdates.length
    ? inMemoryUpdates
    : cachedOrEmpty(STORAGE_KEYS.UPDATES);
  const initialMerged = mergeUpdatesWithInitial(cached.length ? cached : INITIAL_UPDATES);
  callback(
    withEffectiveStatusList(includeDrafts ? initialMerged : initialMerged.filter((item) => !isDraft(item)))
  );

  // 2. Register in-memory reactive listener (shared across all pages)
  const memoryListener = (mergedItems) => {
    callback(
      withEffectiveStatusList(includeDrafts ? mergedItems : mergedItems.filter((item) => !isDraft(item)))
    );
  };
  updatesSubscribers.add(memoryListener);

  // 3. Attach single shared bounded Firestore listener when quota permits
  ensureUpdatesLiveSync();

  return () => {
    updatesSubscribers.delete(memoryListener);
  };
}

export async function getUpdateById(id) {
  if (!id) return null;

  if (isFirebaseConfigured && db && !isFirestoreQuotaPaused()) {
    try {
      const direct = await getDoc(doc(db, 'updates', id));
      if (direct.exists()) {
        markSyncSuccess();
        return withEffectiveStatus(hydrateDoc(direct.id, direct.data()));
      }
      const items = await fetchCollection('updates', 150);
      if (items.length > 0) {
        saveLocalData(STORAGE_KEYS.UPDATES, sortByDateDesc(items));
      }
      markSyncSuccess();
      const found = items.find((item) => item.id === id || item.slug === id);
      if (found) return withEffectiveStatus(found);
    } catch (err) {
      recordError('firestoreService.getUpdateById', err);
      markSyncFailure(err);
    }
  }

  // Offline / cache fallback
  const cached = getLocalData(STORAGE_KEYS.UPDATES, []);
  const list = mergeUpdatesWithInitial(cached);
  const foundLocal = list.find((item) => item.id === id || item.slug === id);
  return foundLocal ? withEffectiveStatus(foundLocal) : null;
}

export async function saveUpdate(item, options = {}) {
  const nowIso = new Date().toISOString();
  const hasExplicitId = Boolean(item && item.id);
  const isNewUpload = Boolean(options?.isNewUpload || !hasExplicitId);
  const id = safeId(item.id || `notif-${Date.now()}`, 'notif');
  const rawSlug = item.slug || (typeof item.title === 'string' ? item.title : item.title?.en || id);
  const slug = safeId(rawSlug, id);
  const publishedAt = item.publishedAt || formatDateIST(new Date());

  const { [AUTO_CLOSED_FLAG]: _unused, ...fields } = item;

  const startDate = normalizeDateIST(getApplicationStartDate(fields));
  const lastDate = normalizeDateIST(getApplicationLastDate(fields));

  let status = fields.status;
  if (!isDraft(fields)) {
    if (startDate || lastDate) {
      status = calculateJobStatus(startDate, lastDate);
    }
  }

  const payload = stripDangerousKeys(stripUndefined({
    ...fields,
    officialUrl: fields.officialUrl ? sanitizeExternalUrl(fields.officialUrl, '') : undefined,
    officialWebsite: fields.officialWebsite ? sanitizeExternalUrl(fields.officialWebsite, '') : undefined,
    applyUrl: fields.applyUrl ? sanitizeExternalUrl(fields.applyUrl, '') : undefined,
    pdfUrl: fields.pdfUrl ? sanitizeDocumentUrl(fields.pdfUrl, '') : undefined,
    recruitmentNumber: fields.recruitmentNumber || fields.notificationNo || undefined,
    notificationNo: fields.notificationNo || fields.recruitmentNumber || undefined,
    recruitmentYear:
      fields.recruitmentYear ||
      (normalizeDateIST(fields.publishedAt || publishedAt) || '').slice(0, 4) ||
      undefined,
    applicationStartDate: startDate || undefined,
    applicationLastDate: lastDate || undefined,
    openingDate: startDate || fields.openingDate || undefined,
    deadline: lastDate || fields.deadline || undefined,
    publishedAt: normalizeDateIST(fields.publishedAt) || fields.publishedAt || publishedAt,
    examDate: fields.examDate ? String(fields.examDate).trim() : undefined,
    admitCardDate: fields.admitCardDate ? (normalizeDateIST(fields.admitCardDate) || fields.admitCardDate) : undefined,
    resultDate: fields.resultDate ? (normalizeDateIST(fields.resultDate) || fields.resultDate) : undefined,
    status,
    id,
    slug,
    createdAt: fields.createdAt || nowIso,
    updatedAt: nowIso,
    verifiedAt: isDraft(fields) ? fields.verifiedAt || null : fields.verifiedAt || nowIso
  }));
  assertInlineSize(payload);

  // Enforce duplicate guard before saving to local cache or Firestore
  let existingPool = Array.isArray(options?.existingJobs)
    ? options.existingJobs
    : mergeUpdatesWithInitial(cachedOrEmpty(STORAGE_KEYS.UPDATES));

  if (!Array.isArray(options?.existingJobs) && !options?.skipRemoteCheck && isFirebaseConfigured && db && !isFirestoreQuotaPaused()) {
    try {
      const remoteItems = await fetchCollection('updates', 150);
      if (Array.isArray(remoteItems) && remoteItems.length > 0) {
        existingPool = mergeUpdatesWithInitial(remoteItems);
      }
    } catch (err) {
      notifyFirestoreQuotaError(err);
      // Offline/cache fallback already loaded above
    }
  }

  const duplicate = findDuplicateJob(
    existingPool,
    { ...payload, id: hasExplicitId ? id : '' },
    { isNewUpload }
  );
  if (duplicate) {
    const dupTitle = duplicate.title?.en || duplicate.title?.te || duplicate.title || duplicate.id;
    const dupOrg = duplicate.organization?.en || duplicate.organization?.te || duplicate.organization || '';
    throw new Error(
      `Duplicate job not allowed: matches existing "${dupTitle}"${dupOrg ? ` (${dupOrg})` : ''}.`
    );
  }

  // 1. Immediately store in local cache so this browser session and all public pages reflect it instantly
  const list = cachedOrEmpty(STORAGE_KEYS.UPDATES);
  const index = list.findIndex((entry) => entry.id === id);
  if (index >= 0) list[index] = payload;
  else list.unshift(payload);
  saveLocalData(STORAGE_KEYS.UPDATES, list);

  // 2. Notify all active in-memory subscribers across the app (JobsPage, HomePage, LiveAlerts)
  notifyUpdatesSubscribers(list);

  // 3. Attempt Firestore persist if configured
  let firestoreSynced = false;
  let syncError = null;
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, 'updates', id), { ...payload, serverUpdatedAt: serverTimestamp() }, { merge: true });
      markSyncSuccess();
      firestoreSynced = true;
    } catch (err) {
      const msg = recordError('firestoreService.saveUpdate', err);
      markSyncFailure(err);
      syncError = msg;
      console.warn('Firestore write warning (saved locally to this browser):', msg);
    }
  }

  return { ...payload, _firestoreSynced: firestoreSynced, _syncError: syncError };
}

export async function deleteUpdate(id) {
  const current = cachedOrEmpty(STORAGE_KEYS.UPDATES);
  const filtered = current.filter((item) => item.id !== id);
  saveLocalData(STORAGE_KEYS.UPDATES, filtered);
  notifyUpdatesSubscribers(filtered);

  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, 'updates', id));
      markSyncSuccess();
    } catch (err) {
      recordError('firestoreService.deleteUpdate', err);
      markSyncFailure(err);
    }
  }
  return true;
}

export async function deleteAllUpdates() {
  saveLocalData(STORAGE_KEYS.UPDATES, []);
  notifyUpdatesSubscribers([]);

  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(collection(db, 'updates'));
      const deletePromises = snap.docs.map((d) => deleteDoc(doc(db, 'updates', d.id)));
      await Promise.all(deletePromises);
      markSyncSuccess();
    } catch (err) {
      recordError('firestoreService.deleteAllUpdates', err);
      markSyncFailure(err);
      console.warn('Firestore deleteAllUpdates warning:', err);
    }
  }
  return true;
}

function sortCurrentAffairsDesc(items) {
  return [...items].sort((a, b) => {
    const aEvent = String(a?.eventDate || a?.publishedAt || '');
    const bEvent = String(b?.eventDate || b?.publishedAt || '');
    if (bEvent !== aEvent) return bEvent.localeCompare(aEvent);

    const aPub = String(a?.publishedAt || '');
    const bPub = String(b?.publishedAt || '');
    if (bPub !== aPub) return bPub.localeCompare(aPub);

    const aMod = String(a?.updatedAt || a?.serverUpdatedAt || a?.verifiedAt || a?.createdAt || a?.id || '');
    const bMod = String(b?.updatedAt || b?.serverUpdatedAt || b?.verifiedAt || b?.createdAt || b?.id || '');
    return bMod.localeCompare(aMod);
  });
}

function decorateCurrentAffair(item) {
  if (!item) return null;
  const rawImg = sanitizeMediaUrl(item.imageUrl, '');
  const copyrightFields = normalizeCurrentAffairCopyrightFields({
    ...item,
    imageUrl: rawImg,
    imageAuditStatus:
      item.imageAuditStatus ||
      (item.imageRightsVerified === true
        ? 'Verified'
        : rawImg
          ? 'Unverified'
          : 'No Image')
  });
  return {
    ...item,
    ...copyrightFields,
    imageUrl: rawImg,
    examRelevance: item.examRelevance?.length ? item.examRelevance : ['UPSC', 'APPSC', 'SSC']
  };
}

function decorateCurrentAffairsList(rawList) {
  const source = Array.isArray(rawList) && rawList.length > 0 ? rawList : INITIAL_CURRENT_AFFAIRS;
  return sortCurrentAffairsDesc(source).map(decorateCurrentAffair);
}

const currentAffairsSubscribers = new Set();

const caBroadcastChannel =
  typeof window !== 'undefined' && typeof window.BroadcastChannel !== 'undefined'
    ? new window.BroadcastChannel('eqh_ca_sync')
    : null;

function buildLiteCurrentAffairsSnapshot(sortedList) {
  return sortedList.map((item) => {
    const img = typeof item?.imageUrl === 'string' ? item.imageUrl : '';
    const isLargeInline = img.startsWith('data:') && img.length > 2048;
    if (!isLargeInline) return item;
    return {
      ...item,
      imageUrl: ''
    };
  });
}

function readCachedCurrentAffairsSync() {
  if (Array.isArray(inMemoryCurrentAffairs) && inMemoryCurrentAffairs.length > 0) {
    return inMemoryCurrentAffairs;
  }
  const lite = cachedOrEmpty(STORAGE_KEYS.CURRENT_AFFAIRS_LITE);
  if (lite.length > 0) {
    return lite;
  }
  return cachedOrEmpty(STORAGE_KEYS.CURRENT_AFFAIRS);
}

function persistCurrentAffairsCache(rawList, { broadcast = false } = {}) {
  const sorted = sortCurrentAffairsDesc(Array.isArray(rawList) ? rawList : []);
  inMemoryCurrentAffairs = sorted;
  caIdbHydrated = true;

  if (sorted.length > 0) {
    setIdbItem(IDB_CURRENT_AFFAIRS_KEY, sorted).catch(() => {});
    const lite = buildLiteCurrentAffairsSnapshot(sorted);
    // Keep localStorage cache fresh without failing the 1.5MB cap when 600+ articles are loaded
    if (JSON.stringify(lite).length <= 1400000) {
      saveLocalData(STORAGE_KEYS.CURRENT_AFFAIRS_LITE, lite);
    } else {
      saveLocalData(STORAGE_KEYS.CURRENT_AFFAIRS_LITE, lite.slice(0, 250));
    }
    if (JSON.stringify(sorted).length <= 1400000) {
      saveLocalData(STORAGE_KEYS.CURRENT_AFFAIRS, sorted);
    } else if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(STORAGE_KEYS.CURRENT_AFFAIRS);
      } catch {
        // ignore storage failure
      }
    }
  }

  if (broadcast && caBroadcastChannel) {
    try {
      caBroadcastChannel.postMessage({ type: 'CA_UPDATED', ts: Date.now() });
    } catch {
      // ignore broadcast errors in restricted contexts
    }
  }
  return sorted;
}

function notifyCurrentAffairsSubscribers(rawList) {
  const decorated = decorateCurrentAffairsList(rawList);
  currentAffairsSubscribers.forEach((entry) => {
    try {
      const filtered = entry.includeDrafts ? decorated : decorated.filter((item) => !isDraft(item));
      entry.callback(filtered);
    } catch (err) {
      console.warn('[CurrentAffairsSubscriber] Error in listener:', err);
    }
  });
}

async function hydrateCurrentAffairsFromIdb({ notify = true } = {}) {
  try {
    const idbList = await getIdbItem(IDB_CURRENT_AFFAIRS_KEY);
    if (Array.isArray(idbList) && idbList.length > 0) {
      const sorted = sortCurrentAffairsDesc(idbList);
      if (!caIdbHydrated || !inMemoryCurrentAffairs || inMemoryCurrentAffairs.length === 0) {
        inMemoryCurrentAffairs = sorted;
        caIdbHydrated = true;
        if (notify) {
          notifyCurrentAffairsSubscribers(sorted);
        }
      }
      return sorted;
    }
  } catch {
    // ignore IDB failures
  }
  return null;
}

function ensureCurrentAffairsLiveSync() {
  if (!isFirebaseConfigured || !db || caPersistentUnsubscribe || isFirestoreQuotaPaused()) return;

  try {
    caPersistentUnsubscribe = onSnapshot(
      query(collection(db, 'currentAffairs'), limit(5000)),
      (snapshot) => {
        const items = sortCurrentAffairsDesc(snapshot.docs.map((d) => hydrateDoc(d.id, d.data())));
        caLastFetchedAt = Date.now();
        if (items.length > 0) {
          persistCurrentAffairsCache(items);
        }
        markSyncSuccess();
        notifyCurrentAffairsSubscribers(items);
      },
      (error) => {
        recordError('subscribeToCurrentAffairs', error);
        markSyncFailure(error);
        caPersistentUnsubscribe = null;
      }
    );
  } catch (err) {
    recordError('subscribeToCurrentAffairs', err);
    markSyncFailure(err);
    caPersistentUnsubscribe = null;
  }
}

if (typeof window !== 'undefined') {
  if (caBroadcastChannel) {
    caBroadcastChannel.onmessage = (event) => {
      if (event?.data?.type === 'CA_UPDATED') {
        getIdbItem(IDB_CURRENT_AFFAIRS_KEY)
          .then((idbList) => {
            if (Array.isArray(idbList) && idbList.length > 0) {
              const sorted = sortCurrentAffairsDesc(idbList);
              inMemoryCurrentAffairs = sorted;
              caIdbHydrated = true;
              notifyCurrentAffairsSubscribers(sorted);
            }
          })
          .catch(() => {});
      }
    };
  }

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEYS.CURRENT_AFFAIRS_LITE || e.key === STORAGE_KEYS.CURRENT_AFFAIRS) {
      getIdbItem(IDB_CURRENT_AFFAIRS_KEY)
        .then((idbList) => {
          if (Array.isArray(idbList) && idbList.length > 0) {
            const sorted = sortCurrentAffairsDesc(idbList);
            inMemoryCurrentAffairs = sorted;
            caIdbHydrated = true;
            notifyCurrentAffairsSubscribers(sorted);
          } else if (e.newValue) {
            const parsed = safeJsonParse(e.newValue, null);
            if (Array.isArray(parsed) && parsed.length > 0) {
              notifyCurrentAffairsSubscribers(parsed);
            }
          }
        })
        .catch(() => {});
    }
  });

  const handleResumeResync = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (currentAffairsSubscribers.size === 0 || !isFirebaseConfigured || !db) return;
    if (isFirestoreQuotaPaused() || caPersistentUnsubscribe) return;
    const now = Date.now();
    if (now - lastServerRefreshMs < 5 * 60 * 1000) return;
    lastServerRefreshMs = now;
    getCurrentAffairs(false).catch(() => {});
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleResumeResync);
  }
  window.addEventListener('online', handleResumeResync);
}

/**
 * Synchronous zero-latency read of cached Current Affairs for instant initial UI state.
 * Returns null when no cached Admin articles exist yet so callers know live data is pending.
 */
export function getInstantCachedCurrentAffairs(includeDrafts = false) {
  const cached = readCachedCurrentAffairsSync();
  if (!cached || cached.length === 0) return null;
  const decorated = decorateCurrentAffairsList(cached);
  return includeDrafts ? decorated : decorated.filter((item) => !isDraft(item));
}

/**
 * Warm up IndexedDB + persistent Firestore listener in the background on app boot
 * so Reels News opens instantaneously with all Admin-uploaded articles.
 */
export function prefetchCurrentAffairs() {
  if (caPrefetchPromise) return caPrefetchPromise;
  caPrefetchPromise = (async () => {
    await hydrateCurrentAffairsFromIdb({ notify: true });
    if (!isFirestoreQuotaPaused()) {
      ensureCurrentAffairsLiveSync();
    }
  })();
  return caPrefetchPromise;
}

/**
 * Force-fetch the latest Current Affairs directly from the Firestore server,
 * bypassing stale client caches, and immediately push to all active Reels subscribers.
 */
export async function refreshCurrentAffairsFromServer(includeDrafts = false) {
  lastServerRefreshMs = Date.now();
  clearFirestoreQuotaPause();
  if (isFirebaseConfigured && db) {
    try {
      const snapshot = await getDocsFromServer(query(collection(db, 'currentAffairs'), limit(5000)));
      const items = sortCurrentAffairsDesc(snapshot.docs.map((d) => hydrateDoc(d.id, d.data())));
      caLastFetchedAt = Date.now();
      if (items.length > 0) {
        persistCurrentAffairsCache(items);
      }
      markSyncSuccess();
      notifyCurrentAffairsSubscribers(items);
      const decorated = decorateCurrentAffairsList(items);
      return includeDrafts ? decorated : decorated.filter((item) => !isDraft(item));
    } catch (err) {
      recordError('firestoreService.refreshCurrentAffairsFromServer', err);
      markSyncFailure(err);
    }
  }
  return getCurrentAffairs(includeDrafts);
}

export async function getCurrentAffairs(includeDrafts = false, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && Array.isArray(inMemoryCurrentAffairs) && inMemoryCurrentAffairs.length > 0 && now - caLastFetchedAt < COLLECTION_TTL_MS) {
    const decorated = decorateCurrentAffairsList(inMemoryCurrentAffairs);
    return includeDrafts ? decorated : decorated.filter((item) => !isDraft(item));
  }

  if (isFirebaseConfigured && db && (!isFirestoreQuotaPaused() || forceRefresh)) {
    try {
      const items = sortCurrentAffairsDesc(await fetchCollection('currentAffairs', 5000));
      caLastFetchedAt = Date.now();
      if (items.length > 0) {
        persistCurrentAffairsCache(items);
      }
      markSyncSuccess();
      notifyCurrentAffairsSubscribers(items);
      const decorated = decorateCurrentAffairsList(items);
      return includeDrafts ? decorated : decorated.filter((item) => !isDraft(item));
    } catch (err) {
      recordError('firestoreService.getCurrentAffairs', err);
      markSyncFailure(err);
      const idbFallback = await hydrateCurrentAffairsFromIdb({ notify: false });
      const cached = idbFallback || readCachedCurrentAffairsSync();
      const decorated = decorateCurrentAffairsList(cached);
      return includeDrafts ? decorated : decorated.filter((item) => !isDraft(item));
    }
  }

  const idbFallback = await hydrateCurrentAffairsFromIdb({ notify: false });
  const cached = idbFallback || readCachedCurrentAffairsSync();
  const decorated = decorateCurrentAffairsList(cached);
  return includeDrafts ? decorated : decorated.filter((item) => !isDraft(item));
}

export function subscribeToCurrentAffairs(callback, includeDrafts = false) {
  const subscriberEntry = { callback, includeDrafts };
  currentAffairsSubscribers.add(subscriberEntry);

  const emitImmediate = (rawItems) => {
    const decorated = decorateCurrentAffairsList(rawItems);
    callback(includeDrafts ? decorated : decorated.filter((item) => !isDraft(item)));
  };

  // 1. Immediately emit from in-memory or lite localStorage cache (0ms, no skeleton wait)
  const syncCached = readCachedCurrentAffairsSync();
  if (syncCached.length > 0) {
    emitImmediate(syncCached);
  } else if (!isFirebaseConfigured || !db) {
    emitImmediate(INITIAL_CURRENT_AFFAIRS);
  }

  // 2. Hydrate full images/data from IndexedDB right away
  if (!caIdbHydrated) {
    hydrateCurrentAffairsFromIdb({ notify: true });
  }

  // 3. Keep persistent Firestore onSnapshot active so Admin uploads sync live in real time
  ensureCurrentAffairsLiveSync();

  // Safety fallback if Firestore is completely unreachable on first cold boot
  let fallbackTimer = null;
  if (isFirebaseConfigured && db && syncCached.length === 0) {
    fallbackTimer = setTimeout(() => {
      const latestCached = readCachedCurrentAffairsSync();
      emitImmediate(latestCached.length ? latestCached : INITIAL_CURRENT_AFFAIRS);
    }, 3500);
  }

  return () => {
    if (fallbackTimer) clearTimeout(fallbackTimer);
    currentAffairsSubscribers.delete(subscriberEntry);
  };
}

export async function getCurrentAffairById(id) {
  if (!id) return null;

  // 1. Instant 0ms lookup from in-memory or lite cache
  const syncList = readCachedCurrentAffairsSync();
  const foundSync = syncList.find((item) => item.id === id || item.slug === id);
  if (foundSync && !(typeof foundSync.imageUrl === 'string' && !caIdbHydrated)) {
    return decorateCurrentAffair(foundSync);
  }

  // 2. Check IndexedDB full cache (has full pasted images)
  const idbList = await getIdbItem(IDB_CURRENT_AFFAIRS_KEY).catch(() => null);
  if (Array.isArray(idbList)) {
    const foundIdb = idbList.find((item) => item.id === id || item.slug === id);
    if (foundIdb) return decorateCurrentAffair(foundIdb);
  }

  if (foundSync) {
    return decorateCurrentAffair(foundSync);
  }

  if (isFirebaseConfigured && db) {
    try {
      const direct = await getDoc(doc(db, 'currentAffairs', id));
      if (direct.exists()) return decorateCurrentAffair(hydrateDoc(direct.id, direct.data()));
      const items = await fetchCollection('currentAffairs', 5000);
      if (items.length > 0) {
        persistCurrentAffairsCache(items);
      }
      return decorateCurrentAffair(items.find((item) => item.id === id || item.slug === id) || null);
    } catch (err) {
      recordError('firestoreService.getCurrentAffairById', err);
    }
  }

  const fallback = INITIAL_CURRENT_AFFAIRS.find((item) => item.id === id || item.slug === id) || null;
  return decorateCurrentAffair(fallback);
}

function sanitizePublicCurrentAffairDoc(article, id, slug, nowIso, { trustVerification = true } = {}) {
  const {
    imagePermissionEvidence: _ev,
    imageAuditNotes: _notes,
    legacyUnverifiedImageUrl: _legacy,
    verificationChecklist: _chk,
    imageSource: legacyImgSrc,
    serverUpdatedAt: _srv,
    ...rest
  } = article || {};

  const copyrightFields = normalizeCurrentAffairCopyrightFields({
    ...rest,
    imageSourceName: rest.imageSourceName || legacyImgSrc || '',
    imageUrl: sanitizeMediaUrl(rest.imageUrl, '')
  });

  if (!trustVerification) {
    const safeLocalPreset =
      copyrightFields.imageRightsVerified === true &&
      isLocalFallbackIllustrationUrl(copyrightFields.imageUrl) &&
      copyrightFields.imageLicense === 'Original Content';
    if (!safeLocalPreset) {
      copyrightFields.imageRightsVerified = false;
      const evaluated = evaluateImageAuditMetadata({ ...rest, ...copyrightFields });
      copyrightFields.imageAuditStatus = evaluated.status;
      copyrightFields.imageVerifiedAt = null;
      copyrightFields.imageVerifiedBy = '';
    }
  } else if (!copyrightFields.imageUrl) {
    copyrightFields.imageRightsVerified = false;
    copyrightFields.imageAuditStatus = 'No Image';
  }

  return stripDangerousKeys(
    stripUndefined({
      ...rest,
      ...copyrightFields,
      id,
      slug,
      status: rest.status || 'Published',
      sourceUrl: rest.sourceUrl ? sanitizeExternalUrl(rest.sourceUrl, '') : undefined,
      publishedAt: rest.publishedAt || nowIso.split('T')[0],
      createdAt: rest.createdAt || nowIso,
      updatedAt: nowIso,
      verifiedAt: rest.verifiedAt || nowIso
    })
  );
}

export function applyCurrentAffairUpdatesToCache(updatedArticles) {
  if (!Array.isArray(updatedArticles) || updatedArticles.length === 0) return;
  const map = new Map((readCachedCurrentAffairsSync() || []).map((item) => [item.id, item]));
  updatedArticles.forEach((art) => {
    if (art?.id) map.set(art.id, art);
  });
  const sorted = persistCurrentAffairsCache(Array.from(map.values()), { broadcast: true });
  notifyCurrentAffairsSubscribers(sorted);
}

export async function saveCurrentAffair(article) {
  requireFirebaseWrite();

  const nowIso = new Date().toISOString();
  const id = safeId(article.id || `ca-${Date.now()}`, 'ca');
  const rawSlug = article.slug || (typeof article.headline === 'string' ? article.headline : article.headline?.en || id);
  const slug = safeId(rawSlug, id);

  const hasPrivateAuditData =
    typeof article?.imagePermissionEvidence === 'string' ||
    typeof article?.imageAuditNotes === 'string' ||
    typeof article?.legacyUnverifiedImageUrl === 'string';

  const payload = sanitizePublicCurrentAffairDoc(article, id, slug, nowIso, { trustVerification: true });
  assertInlineSize(payload);

  try {
    await setDoc(doc(db, 'currentAffairs', id), { ...payload, serverUpdatedAt: serverTimestamp() }, { merge: true });
    if (hasPrivateAuditData) {
      const privatePayload = stripDangerousKeys(
        stripUndefined({
          articleId: id,
          imagePermissionEvidence: String(article.imagePermissionEvidence || '').trim().slice(0, 2000),
          imageAuditNotes: String(article.imageAuditNotes || '').trim().slice(0, 2000),
          legacyUnverifiedImageUrl: article.legacyUnverifiedImageUrl
            ? sanitizeMediaUrl(article.legacyUnverifiedImageUrl, '')
            : '',
          updatedAt: nowIso,
          updatedBy: String(auth?.currentUser?.email || auth?.currentUser?.uid || 'admin')
        })
      );
      await setDoc(doc(db, 'currentAffairsAuditRecords', id), privatePayload, { merge: true }).catch(() => {});
    }
  } catch (err) {
    const msg = recordError('firestoreService.saveCurrentAffair', err);
    markSyncFailure(err);
    throw new Error(`Firestore save failed: ${msg}`);
  }

  const baseList = [...(readCachedCurrentAffairsSync() || [])];
  const index = baseList.findIndex((entry) => entry.id === id);
  if (index >= 0) baseList[index] = payload;
  else baseList.unshift(payload);

  const sorted = persistCurrentAffairsCache(baseList, { broadcast: true });
  notifyCurrentAffairsSubscribers(sorted);
  markSyncSuccess();
  return payload;
}

/**
 * High-speed batched upload for bulk importing Current Affairs articles.
 * Writes in Firestore batch chunks and performs a single instant Reels cache & subscriber sync.
 * Never trusts imported imageRightsVerified=true on unverified external image URLs.
 */
export async function bulkSaveCurrentAffairs(articles) {
  requireFirebaseWrite();
  if (!Array.isArray(articles) || articles.length === 0) return [];

  const nowIso = new Date().toISOString();
  const today = nowIso.split('T')[0];
  const prepared = [];

  for (const article of articles) {
    const id = safeId(article.id || `ca-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, 'ca');
    const rawSlug = article.slug || (typeof article.headline === 'string' ? article.headline : article.headline?.en || id);
    const slug = safeId(rawSlug, id);

    const payload = sanitizePublicCurrentAffairDoc(
      {
        ...article,
        eventDate: article.eventDate || today,
        publishedAt: article.publishedAt || today,
        createdAt: article.createdAt || nowIso
      },
      id,
      slug,
      nowIso,
      { trustVerification: false }
    );
    assertInlineSize(payload);
    prepared.push(payload);
  }

  const BATCH_SIZE = 100;
  for (let i = 0; i < prepared.length; i += BATCH_SIZE) {
    const chunk = prepared.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((payload) => {
      batch.set(doc(db, 'currentAffairs', payload.id), { ...payload, serverUpdatedAt: serverTimestamp() }, { merge: true });
    });
    await batch.commit();
  }

  const map = new Map((readCachedCurrentAffairsSync() || []).map((item) => [item.id, item]));
  prepared.forEach((payload) => map.set(payload.id, payload));
  const sorted = persistCurrentAffairsCache(Array.from(map.values()), { broadcast: true });
  notifyCurrentAffairsSubscribers(sorted);
  markSyncSuccess();
  return prepared;
}

/**
 * Publishes all Current Affairs articles currently marked as Draft in one batch
 * so Admin uploads go live in News Reels immediately.
 */
export async function publishAllDraftCurrentAffairs() {
  requireFirebaseWrite();
  const snapshot = await getDocs(collection(db, 'currentAffairs'));
  const allDocs = snapshot.docs.map((d) => hydrateDoc(d.id, d.data()));
  const drafts = allDocs.filter((item) => isDraft(item));

  if (drafts.length === 0) {
    persistCurrentAffairsCache(allDocs, { broadcast: true });
    notifyCurrentAffairsSubscribers(allDocs);
    return { publishedCount: 0, total: allDocs.length };
  }

  const nowIso = new Date().toISOString();
  const BATCH_SIZE = 200;
  for (let i = 0; i < drafts.length; i += BATCH_SIZE) {
    const chunk = drafts.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((item) => {
      batch.set(
        doc(db, 'currentAffairs', item.id),
        { status: 'Published', published: true, updatedAt: nowIso, verifiedAt: nowIso, serverUpdatedAt: serverTimestamp() },
        { merge: true }
      );
    });
    await batch.commit();
  }

  const updatedDocs = allDocs.map((item) =>
    isDraft(item)
      ? { ...item, status: 'Published', published: true, updatedAt: nowIso, verifiedAt: nowIso }
      : item
  );
  const sorted = persistCurrentAffairsCache(updatedDocs, { broadcast: true });
  notifyCurrentAffairsSubscribers(sorted);
  markSyncSuccess();
  return { publishedCount: drafts.length, total: updatedDocs.length };
}

export async function deleteCurrentAffair(id) {
  requireFirebaseWrite();
  try {
    await deleteDoc(doc(db, 'currentAffairs', id));
  } catch (err) {
    const msg = recordError('firestoreService.deleteCurrentAffair', err);
    throw new Error(`Firestore delete failed: ${msg}`);
  }
  const filtered = (readCachedCurrentAffairsSync() || []).filter((item) => item.id !== id);
  const sorted = persistCurrentAffairsCache(filtered, { broadcast: true });
  notifyCurrentAffairsSubscribers(sorted);
  markSyncSuccess();
  return true;
}

export async function getQuestions(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && Array.isArray(inMemoryQuestions) && now - questionsLastFetchedAt < MOCK_CACHE_TTL_MS) {
    return inMemoryQuestions;
  }

  if (isFirebaseConfigured && db && (!isFirestoreQuotaPaused() || forceRefresh)) {
    try {
      const items = await fetchCollection('questions', 300);
      inMemoryQuestions = items;
      questionsLastFetchedAt = Date.now();
      saveLocalData(STORAGE_KEYS.QUESTIONS, items);
      markSyncSuccess();
      return items;
    } catch (err) {
      recordError('firestoreService.getQuestions', err);
      markSyncFailure(err);
      const cached = cachedOrEmpty(STORAGE_KEYS.QUESTIONS);
      return cached.length ? cached : INITIAL_QUESTIONS;
    }
  }
  return getLocalData(STORAGE_KEYS.QUESTIONS, INITIAL_QUESTIONS);
}

export async function saveQuestion(question) {
  requireFirebaseWrite();
  const id = safeId(question.id || `gk-${Date.now()}`, 'gk');
  const payload = stripDangerousKeys(stripUndefined({
    ...question,
    id,
    imageUrl: question.imageUrl ? sanitizeMediaUrl(question.imageUrl, '') : undefined,
    paperUrl: question.paperUrl ? sanitizeDocumentUrl(question.paperUrl, '') : undefined
  }));
  assertInlineSize(payload);
  try {
    await setDoc(doc(db, 'questions', id), { ...payload, serverUpdatedAt: serverTimestamp() }, { merge: true });
  } catch (err) {
    const msg = recordError('firestoreService.saveQuestion', err);
    throw new Error(`Firestore save failed: ${msg}`);
  }
  const list = cachedOrEmpty(STORAGE_KEYS.QUESTIONS);
  const index = list.findIndex((entry) => entry.id === id);
  if (index >= 0) list[index] = payload;
  else list.unshift(payload);
  saveLocalData(STORAGE_KEYS.QUESTIONS, list);
  return payload;
}

export async function deleteQuestion(id) {
  requireFirebaseWrite();
  try {
    await deleteDoc(doc(db, 'questions', id));
  } catch (err) {
    const msg = recordError('firestoreService.deleteQuestion', err);
    throw new Error(`Firestore delete failed: ${msg}`);
  }
  saveLocalData(STORAGE_KEYS.QUESTIONS, cachedOrEmpty(STORAGE_KEYS.QUESTIONS).filter((item) => item.id !== id));
  return true;
}

export function mapRrbToMockQuestion(q) {
  const provenance = q?.provenance || extractProvenance(q);
  const originalOrder = Number(q?.originalOrder || provenance?.originalOrder || q?.questionNumber || 0) || null;

  const hasManualOverride = Boolean(q?.manualClassificationOverride && q?.subjectId && q?.topicId);
  const conceptual = classifyQuestionConceptually(q);

  const subject = hasManualOverride ? (q.subject || conceptual.subjectName) : conceptual.subjectName;
  const subjectId = hasManualOverride ? q.subjectId : conceptual.subjectId;
  const categoryId = hasManualOverride
    ? (q.categoryId || conceptual.categoryId)
    : (subjectId === 'general-science' ? 'general-science' : conceptual.categoryId);
  const topicId = hasManualOverride ? q.topicId : conceptual.topicId;
  const topic = hasManualOverride ? (q.topic || conceptual.topicName) : conceptual.topicName;
  const subtopic = hasManualOverride ? (q.subtopic || q.topic || conceptual.subtopic) : conceptual.subtopic;

  const isAppsc =
    q.examType === 'APPSC Group II' ||
    String(q.id || '').includes('appsc');
  const isGroupD =
    !isAppsc && (
      q.examType === 'RRB Group D' ||
      String(q.id || '').includes('rrb-group-d') ||
      String(q.examLevel || '').toLowerCase().includes('group d') ||
      String(q.examLevel || '').toLowerCase().includes('level-1')
    );
  const isSsc = !isAppsc && !isGroupD && (q.examType === 'SSC CGL' || String(q.id || '').startsWith('ssc-cgl'));
  const isUnverified =
    q.status === 'Needs Review' ||
    q.status === 'Draft' ||
    q.verificationStatus === 'UNVERIFIED' ||
    q.isVerified === false;

  const verificationStatus = isUnverified ? 'UNVERIFIED' : (q.verificationStatus || 'VERIFIED');
  const status = isUnverified ? (q.status || 'Needs Review') : (q.status || 'Published');
  const questionType = isUnverified ? 'IMPORTANT' : (q.questionType || 'PYQ');

  const isAppscPrelims2024 = isAppsc && (
    q.paperNumber === 0 ||
    q.examYear === '2024' ||
    String(q.id || '').toLowerCase().includes('2024-prelims') ||
    String(q.examName || '').toLowerCase().includes('prelims')
  );
  const isAppscPaper1 = isAppsc && !isAppscPrelims2024 && (
    q.paperNumber === 1 ||
    String(q.id || '').toLowerCase().includes('-p1-') ||
    String(q.examName || '').toLowerCase().includes('paper-1')
  );

  // Graduate 2026 (March 16-27, 2026 CBT-1) vs Previous Graduate (05/06/2025 relabeled to 2024) vs Group D 2025 vs APPSC Group II
  let examLevel = q.examLevel || (isAppsc ? 'Group II' : (isGroupD ? 'Level-1 (Group D)' : (isSsc ? 'Graduate' : 'Under Graduate')));
  let examLevelLabel = q.examLevelLabel || (isAppscPrelims2024 ? 'APPSC Group-II Prelims (2024)' : isAppscPaper1 ? 'APPSC Group-II Paper-I (2025)' : isAppsc ? 'APPSC Group-II Paper-II (2025)' : (isGroupD ? 'Level-1 (Group D · CEN 09/2025)' : (isSsc ? 'SSC CGL' : 'Under Graduate')));
  let examYear = q.examYear || (isSsc ? '2020' : '2025');
  let examName = q.examName || (isAppscPrelims2024 ? 'APPSC Group-2 Prelims (2024)' : isAppscPaper1 ? 'APPSC Group-2 Paper-1 (2025)' : isAppsc ? 'APPSC Group-2 Paper-2 (2025)' : (isGroupD ? 'RRB Group D 2025 (CEN 09/2025)' : (isSsc ? 'SSC CGL 2020 Tier-I' : 'RRB NTPC Under Graduate 2025 (CEN 07/2025)')));
  let source = q.source;
  let paperUrl = q.paperUrl;
  let paperFileName = q.paperFileName;

  const isGrad = !isAppsc && !isGroupD && (q.examLevel === 'Graduate' || String(q.id || '').includes('rrb-ntpc-grad'));
  if (isAppsc) {
    examLevel = 'Group II';
    examLevelLabel = isAppscPrelims2024 ? 'APPSC Group-II Prelims (2024)' : isAppscPaper1 ? 'APPSC Group-II Paper-I (2025)' : 'APPSC Group-II Paper-II (2025)';
    examYear = q.examYear || (isAppscPrelims2024 ? '2024' : '2025');
    examName = q.examName || (isAppscPrelims2024 ? 'APPSC Group-2 Prelims (2024)' : isAppscPaper1 ? 'APPSC Group-2 Paper-1 (2025)' : 'APPSC Group-2 Paper-2 (2025)');
    source = q.source || (isAppscPrelims2024
      ? 'APPSC Group-2 Prelims (25 Feb 2024) Official Question Paper · Booklet Series (A)'
      : isAppscPaper1
      ? 'APPSC Group-2 Paper-1 (2025) Official Question Paper · Series (C)'
      : 'APPSC Group-2 Paper-2 (2025) Official Question Paper · Series (C)');
    paperUrl = q.paperUrl || (isAppscPrelims2024
      ? '/assets/aistudio/APPSC-Group-II-Preliminary-Exam-Official-Paper-Held-On_-25-Feb-2024_3a12a02d.pdf'
      : isAppscPaper1
      ? '/assets/aistudio/Group-2-_-Prelims-Exam-Question-Paper-1-2025_copy_0f4dabbf.pdf'
      : '/assets/aistudio/Group-2-_-Prelims-Exam-Question-Paper-2-2025_copy_f6e37955.pdf');
    paperFileName = q.paperFileName || (isAppscPrelims2024
      ? 'APPSC-Group-II-Preliminary-Exam-Official-Paper-Held-On_-25-Feb-2024.pdf'
      : isAppscPaper1
      ? 'Group-2-_-Prelims-Exam-Question-Paper-1-2025.pdf'
      : 'Group-2-_-Prelims-Exam-Question-Paper-2-2025.pdf');
  } else if (isGroupD) {
    examLevel = 'Level-1 (Group D)';
    examLevelLabel = 'Level-1 (Group D · CEN 09/2025)';
    examYear = q.examYear || '2025';
    examName = q.examName || 'RRB Group D 2025 (CEN 09/2025)';
    source = q.source || 'RRB Group D 2025 Official Answer Key (CEN 09/2025)';
    paperUrl = q.paperUrl || '/assets/aistudio/RRB-Group-D-2025-EN-All-Sections_dece0c81.pdf';
    paperFileName = q.paperFileName || 'RRB-Group-D-2025-EN-All-Sections.pdf';
  } else if (isGrad) {
    examLevel = 'Graduate';
    const is2026Exam =
      q.examYear === '2026' ||
      String(q.id || '').includes('grad-2026') ||
      String(q.examDate || '').includes('2026') ||
      String(q.examDate || '').includes('Mar') ||
      String(q.source || '').includes('2025-26') ||
      String(q.paperFileName || '').includes('Complete-Paper');

    if (is2026Exam) {
      examYear = '2026';
      examName = 'RRB NTPC Graduate 2025-26 (CEN 06/2025)';
      examLevelLabel = 'Graduate (March 2026 Exam)';
      source = q.source || 'RRB NTPC Graduate 2025-26 Official Answer Key (CEN 06/2025 · Sets 1-24)';
      paperUrl = '/assets/aistudio/RRB-NTPC-Graduate-2025-CBT1-EN-Official-Answer-Key.pdf';
      paperFileName = 'RRB-NTPC-Graduate-2025-CBT1-EN-Official-Answer-Key.pdf';
    } else {
      // User explicitly requested: "then change previous rrb ntpc graduate 2025 to 2024"
      examYear = '2024';
      examName = 'RRB NTPC Graduate 2024 (CBT-1)';
      examLevelLabel = 'Graduate 2024';
      source = q.source || 'RRB NTPC Graduate 2024 Official Answer Key (CEN 06/2024)';
      paperUrl = '/assets/aistudio/RRB-NTPC-Graduate-2025-CBT1-EN-Official-Answer-Key_887400b5.pdf';
      paperFileName = 'RRB-NTPC-Graduate-2024-CBT1-Official-Answer-Key.pdf';
    }
  } else if (isSsc) {
    source = q.source || 'SSC CGL Tier-I Official Question Paper (QMaths / SSC)';
    paperUrl = q.paperUrl || '/assets/aistudio/SSC_CGL_2020_All_21_Sets_English.pdf';
    paperFileName = q.paperFileName || 'SSC_CGL_2020_All_21_Sets_English.pdf';
  } else {
    source = q.source || 'RRB Official Answer Key (CEN 07/2025)';
    paperUrl = q.paperUrl || '/assets/aistudio/RRB-NTPC-UG-2025-EN-All-Papers_copy_f08e8b76.pdf';
    paperFileName = q.paperFileName || 'RRB-NTPC-UG-2025-EN-All-Papers.pdf';
  }

  return {
    ...q,
    examLevel,
    examLevelLabel,
    examYear,
    examName,
    subject,
    categoryId,
    subjectId,
    topicId,
    topic,
    subtopic,
    pdfSubtopic: q.pdfSubtopic,
    secondaryTags: q.secondaryTags || conceptual.secondaryTags,
    classificationConfidence: q.classificationConfidence ?? conceptual.confidence,
    classificationTier: q.classificationTier || conceptual.confidenceTier,
    classificationStatus: hasManualOverride
      ? (q.classificationStatus || 'ADMIN_VERIFIED')
      : (q.classificationStatus || conceptual.classificationStatus),
    suggestedClassification: q.suggestedClassification || {
      subjectId: conceptual.subjectId,
      subjectName: conceptual.subjectName,
      topicId: conceptual.topicId,
      topicName: conceptual.topicName,
      subtopic: conceptual.subtopic,
      confidence: conceptual.confidence,
      confidenceTier: conceptual.confidenceTier,
      reasoning: conceptual.reasoning
    },
    eligibleExams: Array.isArray(q.eligibleExams) && q.eligibleExams.length > 0
      ? q.eligibleExams
      : conceptual.eligibleExams,
    qualityFlags: Array.isArray(q.qualityFlags)
      ? q.qualityFlags
      : conceptual.qualityFlags,
    provenance,
    originalOrder,
    questionType,
    difficulty: q.difficulty || 'Medium',
    status,
    verificationStatus,
    source,
    paperUrl,
    paperFileName
  };
}

/**
 * Direct fast aggregation of Mock Test metrics.
 * Prefers precomputed `bankManifest.json` (<50ms) and local cache before hitting Firestore `_stats_`.
 */
export async function getDirectFirestoreMockStats() {
  // 1. Fast-path: load static precomputed bankManifest.json (<50ms)
  try {
    const manifest = await loadBankManifest();
    if (manifest && manifest.stats && manifest.stats.totalQuestions > 0) {
      const mStats = {
        ...manifest.stats,
        totalSubtopics: CANONICAL_TOPIC_UNITS_COUNT || manifest.stats.totalSubtopics || 43,
        source: `Verified Question Bank (${Number(manifest.stats.totalQuestions).toLocaleString()} Qs • ${manifest.stats.totalShifts || 214} CBT Shifts)`
      };
      saveLocalData(STORAGE_KEYS.MOCK_STATS, mStats);
      return mStats;
    }
  } catch {
    // fallback to localStorage / Firestore
  }

  // 2. Check cached stats in localStorage if already calculated
  try {
    const cached = getLocalData(STORAGE_KEYS.MOCK_STATS, null);
    if (cached && typeof cached.totalQuestions === 'number' && cached.totalQuestions > 0 && (cached.totalShifts || 0) >= 200) {
      return cached;
    }
  } catch {
    // ignore
  }

  // 3. Query Firestore server _stats_ document if connected
  if (isFirebaseConfigured && db) {
    try {
      const statsSnap = await getDoc(doc(db, 'mockQuestions', '_stats_'));
      if (statsSnap.exists()) {
        const serverStats = statsSnap.data();
        if (serverStats && serverStats.totalQuestions > 0) {
          const formatted = {
            totalQuestions: serverStats.totalQuestions,
            verifiedQuestions: serverStats.verifiedQuestions || serverStats.totalQuestions,
            unverifiedQuestions: serverStats.unverifiedQuestions || 0,
            totalShifts: serverStats.totalShifts || 214,
            totalSubtopics: CANONICAL_TOPIC_UNITS_COUNT || serverStats.totalSubtopics || 43,
            totalMockTests: serverStats.totalMockTests || 314,
            subjectCounts: serverStats.subjectCounts || {
              all: serverStats.totalQuestions,
              'general-knowledge': 5152,
              'quantitative-aptitude': 5571,
              reasoning: 5471,
              'general-science': 1978,
              'computer-science': 309,
              'english-language': 659,
              'current-affairs': 718
            },
            source: `Official Question Bank (${serverStats.totalQuestions.toLocaleString()} Qs • ${serverStats.totalShifts || 214} CBT Shifts)`
          };
          saveLocalData(STORAGE_KEYS.MOCK_STATS, formatted);
          return formatted;
        }
      }
    } catch {
      // quota or network error, fallback safely
    }
  }

  // 4. Fallback: synchronized bankManifest totals (19,858 unique / 214 shifts / 43 canonical topics)
  const fallbackStats = {
    totalQuestions: 19858,
    verifiedQuestions: 19858,
    unverifiedQuestions: 0,
    totalShifts: 214,
    totalSubtopics: CANONICAL_TOPIC_UNITS_COUNT || 43,
    totalMockTests: 314,
    subjectCounts: {
      all: 19858,
      'general-knowledge': 5152,
      'quantitative-aptitude': 5571,
      reasoning: 5471,
      'general-science': 1978,
      'computer-science': 309,
      'english-language': 659,
      'current-affairs': 718
    },
    source: 'Official Question Bank (19,858 Qs • 214 CBT Shifts)'
  };

  saveLocalData(STORAGE_KEYS.MOCK_STATS, fallbackStats);
  return fallbackStats;
}



/**
 * Subject-wise mock test questions (PYQ / IMPORTANT / PRACTICE).
 * Combines all questions extracted from the official examination shifts
 * with admin-authored and custom Firestore mock questions.
 */
export async function getMockQuestions(forceRefresh = false) {
  let firestoreOrCached = [];
  const now = Date.now();

  if (!forceRefresh && Array.isArray(inMemoryMockQuestions) && now - mockQuestionsLastFetchedAt < MOCK_CACHE_TTL_MS) {
    firestoreOrCached = inMemoryMockQuestions;
  } else {
    let idbCached = null;
    try {
      idbCached = await getIdbItem(IDB_MOCK_QUESTIONS_KEY);
    } catch {
      idbCached = null;
    }

    const storedSyncedAt = getLocalData(STORAGE_MOCK_SYNC_TS_KEY, '');

    if (!forceRefresh && Array.isArray(idbCached) && idbCached.length > 0 && now - mockQuestionsLastFetchedAt < MOCK_CACHE_TTL_MS) {
      firestoreOrCached = idbCached;
      inMemoryMockQuestions = idbCached;
      if (!mockQuestionsLastFetchedAt) mockQuestionsLastFetchedAt = now;
    } else if (isFirebaseConfigured && db && (!isFirestoreQuotaPaused() || forceRefresh)) {
      if (forceRefresh) clearFirestoreQuotaPause();
      try {
        // Check 1-doc _stats_ stamp first so unchanged question banks skip multi-thousand-doc collection scans
        let remoteStats = null;
        if (!forceRefresh) {
          try {
            const statsSnap = await getDoc(doc(db, 'mockQuestions', '_stats_'));
            if (statsSnap.exists()) remoteStats = statsSnap.data();
          } catch (statsErr) {
            if (isQuotaError(statsErr)) throw statsErr;
          }
        }

        if (
          !forceRefresh &&
          remoteStats?.syncedAt &&
          storedSyncedAt &&
          remoteStats.syncedAt === storedSyncedAt &&
          Array.isArray(idbCached)
        ) {
          firestoreOrCached = idbCached;
          inMemoryMockQuestions = idbCached;
          mockQuestionsLastFetchedAt = Date.now();
          markSyncSuccess();
        } else {
          // Bound read to 1000 custom/override docs; the 19,858 official shift questions load from /data/*.json
          firestoreOrCached = await fetchCollection('mockQuestions', 1000);
          inMemoryMockQuestions = firestoreOrCached;
          mockQuestionsLastFetchedAt = Date.now();
          setIdbItem(IDB_MOCK_QUESTIONS_KEY, firestoreOrCached).catch(() => {});
          if (remoteStats?.syncedAt) {
            saveLocalData(STORAGE_MOCK_SYNC_TS_KEY, remoteStats.syncedAt);
          }
          markSyncSuccess();
        }
      } catch (err) {
        recordError('firestoreService.getMockQuestions', err);
        markSyncFailure(err);
        firestoreOrCached = Array.isArray(idbCached) && idbCached.length > 0
          ? idbCached
          : cachedOrEmpty(STORAGE_KEYS.MOCK_QUESTIONS);
      }
    } else {
      firestoreOrCached = Array.isArray(idbCached) && idbCached.length > 0
        ? idbCached
        : cachedOrEmpty(STORAGE_KEYS.MOCK_QUESTIONS);
    }
  }

  // Combine with the extracted RRB & SSC examination banks
  let rrbQuestions = [];
  try {
    const rawRrb = await loadAllRRBQuestions(forceRefresh);
    rrbQuestions = (rawRrb || []).map(mapRrbToMockQuestion);
  } catch (err) {
    console.error('Failed to load examination questions for mock pool:', err);
  }

  const map = new Map();
  const seenSignatures = new Set();

  const getSignature = (q) => {
    if (!q) return null;
    const rawText = typeof q.question === 'object'
      ? (q.question?.en || q.question?.te || '')
      : (q.question || q.questionText || '');
    const cleanText = String(rawText || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 100);
    return cleanText.length > 15 ? cleanText : null;
  };

  // Add official CBT questions
  for (const q of rrbQuestions) {
    if (!q || !q.id) continue;
    map.set(q.id, q);
    const sig = getSignature(q);
    if (sig) seenSignatures.add(sig);
  }

  // Add/override with Firestore or previously uploaded questions (ignore metadata docs)
  for (const raw of firestoreOrCached) {
    if (!raw || raw.id === '_stats_' || raw.id === '_test_ping_') continue;
    if (map.has(raw.id)) {
      map.set(raw.id, { ...(map.get(raw.id) || {}), ...raw });
      continue;
    }
    const q = mapRrbToMockQuestion(raw);
    const sig = getSignature(q);

    // Strict deduplication: If exact question content is already present, skip duplicate
    if (sig && seenSignatures.has(sig)) {
      continue;
    }
    if (sig) seenSignatures.add(sig);
    map.set(q.id, q);
  }

  const merged = Array.from(map.values());

  // Dynamic subject counting across all deduplicated questions
  const dynamicSubjectCounts = {
    all: merged.length,
    'general-knowledge': 0,
    'quantitative-aptitude': 0,
    reasoning: 0,
    'general-science': 0,
    'computer-science': 0,
    'english-language': 0,
    'current-affairs': 0
  };

  for (const q of merged) {
    const s = String(q.subject || '').toLowerCase();
    const c = String(q.categoryId || '').toLowerCase();
    const sid = String(q.subjectId || '').toLowerCase();
    if (s.includes('affair') || sid === 'current-affairs' || c === 'ca') {
      dynamicSubjectCounts['current-affairs']++;
    } else if (s.includes('quant') || s.includes('math') || sid === 'quantitative-aptitude' || c === 'quant') {
      dynamicSubjectCounts['quantitative-aptitude']++;
    } else if (s.includes('reason') || sid === 'reasoning' || c === 'reasoning') {
      dynamicSubjectCounts['reasoning']++;
    } else if (s.includes('science') || sid === 'general-science' || c === 'general-science' || c === 'science') {
      dynamicSubjectCounts['general-science']++;
    } else if (s.includes('computer') || sid === 'computer-science' || c === 'cse') {
      dynamicSubjectCounts['computer-science']++;
    } else if (s.includes('english') || sid === 'english-language' || c === 'english') {
      dynamicSubjectCounts['english-language']++;
    } else if (s.includes('knowledge') || s.includes('awareness') || c === 'gk') {
      dynamicSubjectCounts['general-knowledge']++;
    } else {
      dynamicSubjectCounts['general-knowledge']++;
    }
  }

  // Keep fast cached stats synchronized with exact counts
  try {
    saveLocalData(STORAGE_KEYS.MOCK_STATS, {
      totalQuestions: merged.length,
      verifiedQuestions: merged.filter((m) => m.verificationStatus !== 'UNVERIFIED' && m.status !== 'Needs Review').length,
      unverifiedQuestions: merged.filter((m) => m.verificationStatus === 'UNVERIFIED' || m.status === 'Needs Review').length,
      totalShifts: 214,
      totalSubtopics: CANONICAL_TOPIC_UNITS_COUNT || 43,
      totalMockTests: 314,
      subjectCounts: dynamicSubjectCounts,
      source: `Official Question Bank (${merged.length.toLocaleString()} Qs • 214 CBT Shifts)`
    });
  } catch {
    // Ignore storage sync notice
  }

  return merged;
}

export async function saveMockQuestion(question) {
  requireFirebaseWrite();
  const nowIso = new Date().toISOString();
  const id = safeId(question.id || `mock-${Date.now()}`, 'mock');

  const sanitized = mapRrbToMockQuestion({
    ...question,
    id,
    imageUrl: question.imageUrl ? sanitizeMediaUrl(question.imageUrl, '') : undefined,
    paperUrl: question.paperUrl ? sanitizeDocumentUrl(question.paperUrl, '') : undefined,
    createdAt: question.createdAt || nowIso,
    updatedAt: nowIso
  });

  const payload = stripDangerousKeys(stripUndefined(sanitized));
  assertInlineSize(payload);

  try {
    await setDoc(doc(db, 'mockQuestions', id), { ...payload, serverUpdatedAt: serverTimestamp() }, { merge: true });
  } catch (err) {
    const msg = recordError('firestoreService.saveMockQuestion', err);
    markSyncFailure(err);
    throw new Error(`Firestore save failed: ${msg}`);
  }

  const list = cachedOrEmpty(STORAGE_KEYS.MOCK_QUESTIONS);
  const index = list.findIndex((entry) => entry.id === id);
  if (index >= 0) list[index] = payload;
  else list.unshift(payload);
  saveLocalData(STORAGE_KEYS.MOCK_QUESTIONS, list);
  markSyncSuccess();
  return payload;
}

/**
 * Bulk upsert mock questions into Firestore with batched writes (450 docs per
 * commit, under the 500-operation limit). Used by the admin action that stores
 * the entire RRB question bank on the server with separated topics.
 */
export async function bulkSaveMockQuestions(questions, onProgress) {
  requireFirebaseWrite();
  const rawList = Array.isArray(questions) ? questions : [];
  
  // Deduplicate strictly by question ID and content signature to prevent duplicate questions in Firestore
  const dedupMap = new Map();
  const seenSignatures = new Set();

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const safeItem = stripDangerousKeys(item);
    const clean = mapRrbToMockQuestion({
      ...safeItem,
      imageUrl: safeItem.imageUrl ? sanitizeMediaUrl(safeItem.imageUrl, '') : undefined,
      paperUrl: safeItem.paperUrl ? sanitizeDocumentUrl(safeItem.paperUrl, '') : undefined
    });
    const id = safeId(clean.id || `mock-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, 'mock');

    // Skip if document ID already processed in this batch
    if (dedupMap.has(id)) continue;

    // Check if identical question content already exists
    const cleanText = String(clean.question?.en || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const cleanOpts = (clean.options?.en || []).map((o) => String(o || '').toLowerCase().replace(/[^a-z0-9]/g, '')).join('|');
    const signature = cleanText.length > 20 ? `${cleanText}:::${cleanOpts}` : null;
    if (signature && seenSignatures.has(signature)) {
      continue; // Never allow duplicate questions
    }
    if (signature) seenSignatures.add(signature);

    dedupMap.set(id, stripDangerousKeys({ ...clean, id }));
  }
  const list = Array.from(dedupMap.values());
  const CHUNK_SIZE = 450;
  let saved = 0;

  try {
    for (let i = 0; i < list.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      const slice = list.slice(i, i + CHUNK_SIZE);
      for (const question of slice) {
        const id = question.id;
        batch.set(
          doc(db, 'mockQuestions', id),
          { ...stripUndefined({ ...question, id }), serverUpdatedAt: serverTimestamp() },
          { merge: true }
        );
      }
      await batch.commit();
      saved += slice.length;
      if (typeof onProgress === 'function') onProgress(saved, list.length);
    }

    // Save consolidated server stats document for instant sub-100ms retrieval
    try {
      const shiftsSet = new Set();
      const subtopicsSet = new Set();
      let gk = 0;
      let ca = 0;
      let quant = 0;
      let reasoning = 0;
      let science = 0;
      let cse = 0;
      let english = 0;
      let verified = 0;
      let graduate2026 = 0;
      let graduate2024 = 0;
      let underGraduate = 0;
      let groupD2025 = 0;
      let sscCgl = 0;
      let appscGroup2 = 0;

      list.forEach((q) => {
        if (q.shiftNumber) shiftsSet.add(q.shiftNumber);
        if (q.subtopic) subtopicsSet.add(q.subtopic);
        if (q.status === 'Published' || q.verificationStatus === 'VERIFIED') verified++;

        if (q.examType === 'APPSC Group II' || String(q.id || '').includes('appsc')) {
          appscGroup2++;
        } else if (q.examType === 'RRB Group D' || String(q.id || '').includes('rrb-group-d')) {
          groupD2025++;
        } else if (q.examType === 'SSC CGL' || (q.examLevel || '').includes('CGL') || String(q.id || '').startsWith('ssc-cgl')) {
          sscCgl++;
        } else if (q.examLevel === 'Graduate') {
          if (q.examYear === '2026' || String(q.id || '').includes('2026')) {
            graduate2026++;
          } else {
            graduate2024++;
          }
        } else {
          underGraduate++;
        }

        const s = (q.subject || '').toLowerCase();
        const sid = (q.subjectId || '').toLowerCase();
        const cat = (q.categoryId || '').toLowerCase();
        if (s.includes('affair') || sid === 'current-affairs' || cat === 'ca') ca++;
        else if (s.includes('english') || cat === 'english') english++;
        else if (cat === 'cse' || s.includes('computer')) cse++;
        else if (cat === 'general-science' || s.includes('science')) science++;
        else if (s.includes('quant') || s.includes('math')) quant++;
        else if (s.includes('reason') || cat === 'reasoning') reasoning++;
        else gk++;
      });

      const serverStats = {
        totalQuestions: list.length,
        verifiedQuestions: verified,
        unverifiedQuestions: list.length - verified,
        totalShifts: Math.max(shiftsSet.size, 214),
        totalSubtopics: CANONICAL_TOPIC_UNITS_COUNT || subtopicsSet.size || 43,
        totalMockTests: 314,
        graduate2026,
        graduate2024,
        underGraduate,
        groupD2025,
        sscCgl,
        appscGroup2,
        subjectCounts: {
          all: list.length,
          'general-knowledge': gk,
          'current-affairs': ca,
          'quantitative-aptitude': quant,
          'reasoning': reasoning,
          'general-science': science,
          'computer-science': cse,
          'english-language': english
        },
        source: 'Firestore Server (examquesthub • mockQuestions)',
        syncedAt: new Date().toISOString()
      };

      await setDoc(doc(db, 'mockQuestions', '_stats_'), serverStats, { merge: true });
      saveLocalData(STORAGE_KEYS.MOCK_STATS, serverStats);
    } catch (statsErr) {
      console.warn('Could not write server stats doc:', statsErr.message);
    }
  } catch (err) {
    const msg = recordError('firestoreService.bulkSaveMockQuestions', err);
    markSyncFailure(err);
    throw new Error(`Firestore bulk save failed after ${saved} of ${list.length}: ${msg}`);
  }

  saveLocalData(STORAGE_KEYS.MOCK_QUESTIONS, list);
  markSyncSuccess();
  return saved;
}

/**
 * Migrate existing older Graduate questions in Firestore (dates like 05/06/2025)
 * to RRB NTPC Graduate 2024 as requested by the user, while keeping new March 2026
 * questions under RRB NTPC Graduate 2025-26.
 */
export async function migrateOlderGraduateQuestionsTo2024(onProgress) {
  requireFirebaseWrite();
  if (!isFirebaseConfigured || !db) return 0;

  const snap = await getDocs(collection(db, 'mockQuestions'));
  const toUpdate = [];

  snap.forEach((d) => {
    if (d.id === '_stats_' || d.id === '_test_ping_') return;
    const data = d.data();
    const isGraduate = data.examLevel === 'Graduate' || String(d.id).includes('rrb-ntpc-grad');
    const isOlderExam =
      data.examYear === '2025' ||
      data.examDate === '05/06/2025' ||
      String(data.examName || '').includes('2025') ||
      String(d.id).includes('grad-2025');
    const isMarch2026Exam =
      data.examYear === '2026' ||
      String(d.id).includes('grad-2026') ||
      String(data.examDate || '').includes('2026') ||
      String(data.examDate || '').includes('Mar');

    if (isGraduate && isOlderExam && !isMarch2026Exam) {
      toUpdate.push({
        id: d.id,
        examYear: '2024',
        examName: 'RRB NTPC Graduate 2024 (CBT-1)',
        examLevel: 'Graduate',
        examLevelLabel: 'Graduate 2024',
        source: 'RRB NTPC Graduate 2024 Official Answer Key (CEN 06/2024)',
        paperFileName: 'RRB-NTPC-Graduate-2024-CBT1-Official-Answer-Key.pdf'
      });
    }
  });

  const CHUNK_SIZE = 450;
  let updatedCount = 0;
  for (let i = 0; i < toUpdate.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = toUpdate.slice(i, i + CHUNK_SIZE);
    for (const item of slice) {
      batch.set(
        doc(db, 'mockQuestions', item.id),
        {
          examYear: item.examYear,
          examName: item.examName,
          examLevelLabel: item.examLevelLabel,
          source: item.source,
          serverUpdatedAt: serverTimestamp()
        },
        { merge: true }
      );
    }
    await batch.commit();
    updatedCount += slice.length;
    if (typeof onProgress === 'function') {
      onProgress(updatedCount, toUpdate.length);
    }
  }

  return updatedCount;
}

export async function deleteMockQuestion(id) {
  requireFirebaseWrite();
  try {
    await deleteDoc(doc(db, 'mockQuestions', id));
  } catch (err) {
    const msg = recordError('firestoreService.deleteMockQuestion', err);
    throw new Error(`Firestore delete failed: ${msg}`);
  }
  saveLocalData(
    STORAGE_KEYS.MOCK_QUESTIONS,
    cachedOrEmpty(STORAGE_KEYS.MOCK_QUESTIONS).filter((item) => item.id !== id)
  );
  return true;
}

function mergeResourcesWithInitial(customItems) {
  const custom = Array.isArray(customItems) ? customItems : [];
  if (custom.length === 0) return INITIAL_RESOURCES;

  const customIds = new Set(custom.map((c) => c.id).filter(Boolean));
  const customTitles = new Set(
    custom.map((c) => (c.title?.en || c.title || '').toLowerCase().trim()).filter(Boolean)
  );

  const nonOverlapping = INITIAL_RESOURCES.filter((base) => {
    if (customIds.has(base.id)) return false;
    const titleKey = (base.title?.en || base.title || '').toLowerCase().trim();
    if (titleKey && customTitles.has(titleKey)) return false;
    return true;
  });

  return [...custom, ...nonOverlapping];
}

export async function getResources(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && Array.isArray(inMemoryResources) && now - resourcesLastFetchedAt < MOCK_CACHE_TTL_MS) {
    return inMemoryResources;
  }

  if (isFirebaseConfigured && db && (!isFirestoreQuotaPaused() || forceRefresh)) {
    try {
      const items = await fetchCollection('resources', 200);
      const merged = mergeResourcesWithInitial(items);
      inMemoryResources = merged;
      resourcesLastFetchedAt = Date.now();
      saveLocalData(STORAGE_KEYS.RESOURCES, merged);
      markSyncSuccess();
      return merged;
    } catch (err) {
      recordError('firestoreService.getResources', err);
      markSyncFailure(err);
      const cached = cachedOrEmpty(STORAGE_KEYS.RESOURCES);
      return cached.length ? mergeResourcesWithInitial(cached) : INITIAL_RESOURCES;
    }
  }
  const local = getLocalData(STORAGE_KEYS.RESOURCES, []);
  return mergeResourcesWithInitial(local);
}

/**
 * Returns ONLY real admin-uploaded resources saved in Firestore (never merges bundled demo entries).
 * Used by the Materials storefront so it stays cleanly empty until admin uploads materials.
 */
export async function getUploadedResources() {
  if (isFirebaseConfigured && db) {
    try {
      const items = await fetchCollection('resources', 200);
      return Array.isArray(items)
        ? items.filter((item) => item && typeof item === 'object' && item.id)
        : [];
    } catch (err) {
      recordError('firestoreService.getUploadedResources', err);
      return [];
    }
  }
  return [];
}

export async function saveResource(res) {
  requireFirebaseWrite();
  const id = safeId(res.id || `res-${Date.now()}`, 'res');
  const rawPrice = res.price !== undefined && res.price !== '' && res.price !== null
    ? Number(res.price)
    : undefined;
  const boundedPrice = Number.isFinite(rawPrice)
    ? Math.max(0, Math.min(5000, Math.round(rawPrice)))
    : undefined;
  const payload = stripDangerousKeys(stripUndefined({
    ...res,
    id,
    isPaid: typeof res.isPaid === 'boolean' ? res.isPaid : (boundedPrice === 0 ? false : undefined),
    price: boundedPrice,
    downloadUrl: res.downloadUrl ? sanitizeDocumentUrl(res.downloadUrl, '') : undefined,
    officialSource: res.officialSource ? sanitizeExternalUrl(res.officialSource, '') : undefined,
    coverImageUrl: res.coverImageUrl ? sanitizeMediaUrl(res.coverImageUrl, '') : undefined
  }));
  assertInlineSize(payload);
  try {
    await setDoc(doc(db, 'resources', id), { ...payload, serverUpdatedAt: serverTimestamp() }, { merge: true });
  } catch (err) {
    const msg = recordError('firestoreService.saveResource', err);
    throw new Error(`Firestore save failed: ${msg}`);
  }
  inMemoryResources = null;
  resourcesLastFetchedAt = 0;
  const list = cachedOrEmpty(STORAGE_KEYS.RESOURCES);
  const index = list.findIndex((entry) => entry.id === id);
  if (index >= 0) list[index] = payload;
  else list.unshift(payload);
  saveLocalData(STORAGE_KEYS.RESOURCES, list);
  return payload;
}

export async function deleteResource(id) {
  requireFirebaseWrite();
  try {
    await deleteDoc(doc(db, 'resources', id));
  } catch (err) {
    const msg = recordError('firestoreService.deleteResource', err);
    throw new Error(`Firestore delete failed: ${msg}`);
  }
  inMemoryResources = null;
  resourcesLastFetchedAt = 0;
  saveLocalData(STORAGE_KEYS.RESOURCES, cachedOrEmpty(STORAGE_KEYS.RESOURCES).filter((item) => item.id !== id));
  return true;
}

/* ------------------------------------------------------------------
   PDF STORE PURCHASES (USER-SCOPED + ADMIN VERIFICATION)
   ------------------------------------------------------------------ */

export async function getUserPdfPurchases(userId) {
  if (!userId || !isFirebaseConfigured || !db) return [];
  try {
    const q = query(
      collection(db, 'pdfPurchases'),
      where('userId', '==', userId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...d.data(), id: d.id }))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'pdfPurchases');
    return [];
  }
}

export async function getAllPdfPurchases() {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const q = query(collection(db, 'pdfPurchases'), limit(300));
    const snap = await getDocsFromServer(q);
    return snap.docs
      .map((d) => ({ ...d.data(), id: d.id }))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'pdfPurchases');
    return [];
  }
}

export async function submitPdfPurchaseRequest({
  resourceId,
  resourceTitle,
  amount = 9,
  utrRef = '',
  razorpayOrderId = '',
  razorpayPaymentId = '',
  userId,
  userEmail = '',
  userName = '',
  paymentMethod = 'upi_manual'
}) {
  requireFirebaseWrite();
  if (!userId) throw new Error('Please sign in first to submit a purchase.');
  const safeResId = safeId(resourceId, 'pdf');
  const id = safeId(`pur-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, 'pur');
  const boundedAmount = Math.max(1, Math.min(5000, Math.round(Number(amount) || 9)));
  const nowIso = new Date().toISOString();
  const payload = stripDangerousKeys(stripUndefined({
    id,
    userId: String(userId).slice(0, 128),
    userEmail: userEmail ? String(userEmail).slice(0, 160) : undefined,
    userName: userName ? String(userName).slice(0, 120) : undefined,
    resourceId: safeResId,
    resourceTitle: String(resourceTitle || 'PDF Document').slice(0, 300),
    amount: boundedAmount,
    currency: 'INR',
    paymentMethod: paymentMethod === 'razorpay' ? 'razorpay' : 'upi_manual',
    status: 'pending_verification',
    utrRef: utrRef ? String(utrRef).trim().slice(0, 80) : undefined,
    razorpayOrderId: razorpayOrderId ? String(razorpayOrderId).trim().slice(0, 120) : undefined,
    razorpayPaymentId: razorpayPaymentId ? String(razorpayPaymentId).trim().slice(0, 120) : undefined,
    createdAt: nowIso,
    updatedAt: nowIso
  }));
  await setDoc(doc(db, 'pdfPurchases', id), payload);
  return payload;
}

export async function updatePdfPurchaseStatus(purchaseId, status, adminNotes = '', reviewedBy = '') {
  requireFirebaseWrite();
  if (!['pending_verification', 'approved', 'rejected'].includes(status)) {
    throw new Error('Invalid purchase status.');
  }
  const nowIso = new Date().toISOString();
  const patch = stripDangerousKeys({
    status,
    adminNotes: String(adminNotes || '').slice(0, 500),
    reviewedBy: String(reviewedBy || auth?.currentUser?.email || '').slice(0, 160),
    reviewedAt: nowIso,
    updatedAt: nowIso
  });
  await setDoc(doc(db, 'pdfPurchases', purchaseId), patch, { merge: true });
  return { id: purchaseId, ...patch };
}

export function resetDemonstrationData() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEYS.UPDATES);
      window.localStorage.removeItem(STORAGE_KEYS.CURRENT_AFFAIRS);
      window.localStorage.removeItem(STORAGE_KEYS.QUESTIONS);
      window.localStorage.removeItem(STORAGE_KEYS.MOCK_QUESTIONS);
      window.localStorage.removeItem(STORAGE_KEYS.RESOURCES);
    }
  } catch (e) {
    console.error('Failed to reset storage:', e);
  }
}

/* ============================================================================
 * USER JOB PROFILE: Bookmarks, Recently Viewed, Job Alerts, Application Reminders
 * Works offline/for guests via localStorage and syncs automatically with
 * Firestore `/userJobProfiles/{userId}` when authenticated.
 * ============================================================================ */

const EMPTY_JOB_PROFILE = {
  savedJobIds: [],
  recentlyViewed: [],
  reminders: [],
  preferredQualifications: [],
  preferredStates: [],
  preferredSectors: [],
  alertsEnabled: false,
  updatedAt: null
};

const profileSubscribers = new Set();

function normalizeUserJobProfile(raw, userId = null) {
  const safe = raw && typeof raw === 'object' ? raw : {};
  return {
    ...(userId ? { userId } : {}),
    savedJobIds: Array.isArray(safe.savedJobIds) ? safe.savedJobIds.filter(Boolean).slice(0, 200) : [],
    recentlyViewed: Array.isArray(safe.recentlyViewed) ? safe.recentlyViewed.filter(Boolean).slice(0, 30) : [],
    reminders: Array.isArray(safe.reminders) ? safe.reminders.filter(Boolean).slice(0, 100) : [],
    preferredQualifications: Array.isArray(safe.preferredQualifications)
      ? safe.preferredQualifications.filter(Boolean).slice(0, 12)
      : [],
    preferredStates: Array.isArray(safe.preferredStates) ? safe.preferredStates.filter(Boolean).slice(0, 40) : [],
    preferredSectors: Array.isArray(safe.preferredSectors) ? safe.preferredSectors.filter(Boolean).slice(0, 15) : [],
    alertsEnabled: Boolean(safe.alertsEnabled),
    updatedAt: safe.updatedAt || null
  };
}

function getLocalJobProfile() {
  const raw = getLocalData(STORAGE_KEYS.USER_JOB_PROFILE, EMPTY_JOB_PROFILE);
  return normalizeUserJobProfile(raw);
}

function saveLocalJobProfile(profile) {
  const normalized = normalizeUserJobProfile(profile);
  saveLocalData(STORAGE_KEYS.USER_JOB_PROFILE, normalized);
  profileSubscribers.forEach((cb) => {
    try {
      cb(normalized);
    } catch {
      // ignore subscriber failure
    }
  });
  return normalized;
}

export async function getUserJobProfile(userId = null) {
  const localProfile = getLocalJobProfile();
  if (!userId || !isFirebaseConfigured || !db || isFirestoreQuotaPaused()) {
    return localProfile;
  }

  try {
    const snap = await getDoc(doc(db, 'userJobProfiles', userId));
    if (snap.exists()) {
      const remote = normalizeUserJobProfile(snap.data(), userId);
      saveLocalJobProfile(remote);
      return remote;
    }
    return { ...localProfile, userId };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `userJobProfiles/${userId}`);
    return localProfile;
  }
}

export function subscribeToUserJobProfile(callback, userId = null) {
  profileSubscribers.add(callback);
  callback(getLocalJobProfile());

  let unsubFirestore = () => {};
  if (userId && isFirebaseConfigured && db && !isFirestoreQuotaPaused()) {
    try {
      unsubFirestore = onSnapshot(
        doc(db, 'userJobProfiles', userId),
        (snap) => {
          if (snap.exists()) {
            const remote = normalizeUserJobProfile(snap.data(), userId);
            saveLocalJobProfile(remote);
          }
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `userJobProfiles/${userId}`);
          if (isQuotaError(err)) {
            try {
              unsubFirestore();
            } catch {
              // ignore
            }
          }
        }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `userJobProfiles/${userId}`);
    }
  }

  return () => {
    profileSubscribers.delete(callback);
    unsubFirestore();
  };
}

export async function saveUserJobProfile(patch, userId = null) {
  const current = getLocalJobProfile();
  const next = normalizeUserJobProfile(
    {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString()
    },
    userId
  );

  saveLocalJobProfile(next);

  if (userId && isFirebaseConfigured && db && !isFirestoreQuotaPaused()) {
    try {
      await setDoc(
        doc(db, 'userJobProfiles', userId),
        stripDangerousKeys({ ...next, userId }),
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `userJobProfiles/${userId}`);
    }
  }

  return next;
}

export async function toggleSavedJob(jobId, userId = null) {
  if (!jobId) return getLocalJobProfile();
  const current = getLocalJobProfile();
  const exists = current.savedJobIds.includes(jobId);
  const nextIds = exists
    ? current.savedJobIds.filter((id) => id !== jobId)
    : [jobId, ...current.savedJobIds.filter((id) => id !== jobId)];
  return saveUserJobProfile({ savedJobIds: nextIds }, userId);
}

export async function recordRecentlyViewedJob(job, userId = null) {
  if (!job || !job.id) return getLocalJobProfile();
  const current = getLocalJobProfile();
  const entry = {
    id: job.id,
    slug: job.slug || job.id,
    viewedAt: new Date().toISOString()
  };
  const nextRecent = [
    entry,
    ...current.recentlyViewed.filter((item) => item && item.id !== job.id)
  ].slice(0, 20);
  return saveUserJobProfile({ recentlyViewed: nextRecent }, userId);
}

export async function toggleJobReminder(job, userId = null) {
  if (!job || !job.id) return getLocalJobProfile();
  const current = getLocalJobProfile();
  const exists = current.reminders.some((r) => r && r.jobId === job.id);
  const nextReminders = exists
    ? current.reminders.filter((r) => r && r.jobId !== job.id)
    : [
        {
          jobId: job.id,
          slug: job.slug || job.id,
          title: typeof job.title === 'string' ? job.title : job.title?.en || '',
          lastDate: getApplicationLastDate(job) || '',
          createdAt: new Date().toISOString()
        },
        ...current.reminders
      ].slice(0, 100);
  return saveUserJobProfile({ reminders: nextReminders }, userId);
}

