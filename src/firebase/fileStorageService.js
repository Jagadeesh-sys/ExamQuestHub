import {
  getStorage,
  ref as storageRef,
  uploadBytesResumable,
  getDownloadURL
} from 'firebase/storage';
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  collection,
  query,
  orderBy
} from 'firebase/firestore';
import { app, db, auth, resolvedConfig } from './config.js';
import { sanitizeDocumentUrl } from '../utils/security.js';

export const FIRESTORE_FILE_PREFIX = 'firestore-file://';
export const MAX_INLINE_BYTES = 650 * 1024; // ~650 KB raw binary (~867 KB base64)
export const MAX_FIRESTORE_CHUNK_BYTES = 12 * 1024 * 1024; // 12 MB via Firestore chunks
export const MAX_STORAGE_BYTES = 25 * 1024 * 1024; // 25 MB via Firebase Storage
const CHUNK_BINARY_BYTES = 500 * 1024; // 500 KB raw binary (~667 KB base64, safely < 800 KB rule cap)
const STORAGE_PROBE_TIMEOUT_MS = 12000;

const blobUrlCache = new Map();
let storageBucketUnavailable = false;

export function isFirestoreFileRef(url) {
  return typeof url === 'string' && /^firestore-file:\/\/[a-zA-Z0-9_-]{1,128}$/.test(url.trim());
}

export function extractFirestoreFileId(url) {
  if (!isFirestoreFileRef(url)) return '';
  return url.trim().slice(FIRESTORE_FILE_PREFIX.length);
}

function uint8ToBase64(bytes) {
  const step = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, i + step);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e?.target?.result;
      if (typeof result === 'string' && result) {
        resolve(result);
      } else {
        reject(new Error('Failed to read file data.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file from local disk.'));
    reader.readAsDataURL(file);
  });
}

function sanitizeStorageFileName(name) {
  return String(name || 'document.pdf')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
}

function buildSafeFileId() {
  const rand = Math.random().toString(36).slice(2, 10);
  return `mat_${Date.now()}_${rand}`;
}

function resolveMimeType(file) {
  if (file.type && file.type.length <= 120) return file.type;
  const lower = String(file.name || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.txt')) return 'text/plain';
  return 'application/octet-stream';
}

async function tryFirebaseStorageUpload(file, fileId, onProgress) {
  if (!app || !resolvedConfig?.storageBucket) {
    throw new Error('storage-not-configured');
  }
  const storage = getStorage(app);
  // Fail fast if Storage is not enabled or rules block writes so fallback runs promptly.
  storage.maxUploadRetryTime = 8000;
  storage.maxOperationRetryTime = 8000;

  const safeName = sanitizeStorageFileName(file.name);
  const path = `materials/${fileId}/${safeName}`;
  const targetRef = storageRef(storage, path);

  return new Promise((resolve, reject) => {
    let settled = false;
    const task = uploadBytesResumable(targetRef, file, {
      contentType: resolveMimeType(file)
    });

    const timeoutTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          task.cancel();
        } catch {
          // ignore cancel errors
        }
        reject(new Error('storage-timeout'));
      }
    }, STORAGE_PROBE_TIMEOUT_MS);

    task.on(
      'state_changed',
      (snapshot) => {
        if (settled) return;
        const pct = snapshot.totalBytes > 0
          ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          : 0;
        if (pct > 0) {
          clearTimeout(timeoutTimer);
        }
        if (onProgress) {
          onProgress({
            percent: Math.min(99, pct),
            label: `Uploading to cloud storage... ${pct}%`
          });
        }
      },
      (err) => {
        clearTimeout(timeoutTimer);
        if (settled) return;
        settled = true;
        reject(err);
      },
      async () => {
        clearTimeout(timeoutTimer);
        if (settled) return;
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          settled = true;
          resolve(url);
        } catch (err) {
          settled = true;
          reject(err);
        }
      }
    );
  });
}

async function uploadChunkedToFirestore(file, fileId, onProgress) {
  if (!db) {
    throw new Error('Firestore database is not connected. Please sign in and try again.');
  }
  const uid = auth?.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in as an admin before uploading large PDF files.');
  }
  if (file.size > MAX_FIRESTORE_CHUNK_BYTES) {
    throw new Error(
      'This file is larger than 12 MB. Enable Firebase Storage in your Firebase Console or paste a hosted Google Drive / official PDF URL.'
    );
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkCount = Math.ceil(bytes.length / CHUNK_BINARY_BYTES);
  const mimeType = resolveMimeType(file);
  const safeName = sanitizeStorageFileName(file.name);

  if (onProgress) {
    onProgress({ percent: 5, label: `Preparing file (${chunkCount} parts)...` });
  }

  // Write parent metadata first so security rules' exists() check on chunks passes immediately.
  try {
    await setDoc(doc(db, 'materialFiles', fileId), {
      id: fileId,
      fileName: safeName,
      mimeType,
      totalSize: bytes.length,
      chunkCount,
      uploadedBy: uid,
      createdAt: new Date().toISOString()
    });
  } catch (err) {
    if (err?.code === 'permission-denied' || String(err?.message || '').toLowerCase().includes('permission')) {
      const ruleErr = new Error(
        `FIRESTORE_RULES_MISSING: Publish the updated firestore.rules to your Firebase project "${resolvedConfig?.projectId || 'examquesthub'}" (Firestore Database → Rules → Publish), or use the External Link / Google Drive tab.`
      );
      ruleErr.code = 'firestore-rules-missing';
      throw ruleErr;
    }
    throw err;
  }

  // Upload chunks in small parallel batches for speed without overwhelming the browser/network.
  const batchSize = 3;
  let completed = 0;
  for (let start = 0; start < chunkCount; start += batchSize) {
    const end = Math.min(chunkCount, start + batchSize);
    const promises = [];
    for (let idx = start; idx < end; idx++) {
      const offset = idx * CHUNK_BINARY_BYTES;
      const slice = bytes.subarray(offset, Math.min(bytes.length, offset + CHUNK_BINARY_BYTES));
      const base64 = uint8ToBase64(slice);
      const chunkDocRef = doc(db, 'materialFiles', fileId, 'chunks', `part_${String(idx).padStart(3, '0')}`);
      promises.push(
        setDoc(chunkDocRef, {
          index: idx,
          data: base64
        }).then(() => {
          completed += 1;
          if (onProgress) {
            const pct = Math.round(10 + (completed / chunkCount) * 88);
            onProgress({
              percent: Math.min(99, pct),
              label: `Uploading PDF... ${pct}% (Part ${completed} of ${chunkCount})`
            });
          }
        })
      );
    }
    await Promise.all(promises);
  }

  if (onProgress) {
    onProgress({ percent: 100, label: 'Upload complete!' });
  }

  return `${FIRESTORE_FILE_PREFIX}${fileId}`;
}

/**
 * Uploads any material document (PDF, DOC, DOCX, TXT).
 * - Files <= 650 KB: saved inline as a fast Data URL.
 * - Files > 650 KB: tries Firebase Storage first (up to 25 MB), and automatically falls back
 *   to chunked Firestore storage (up to 12 MB) so large PDFs upload seamlessly out of the box.
 */
export async function uploadMaterialDocument(file, { onProgress } = {}) {
  if (!file) throw new Error('No file selected.');
  if (file.size > MAX_STORAGE_BYTES) {
    throw new Error('Maximum supported file size is 25 MB. Please compress the PDF or paste a hosted URL.');
  }

  if (file.size <= MAX_INLINE_BYTES) {
    if (onProgress) onProgress({ percent: 50, label: 'Reading document...' });
    const dataUrl = await readAsDataUrl(file);
    if (onProgress) onProgress({ percent: 100, label: 'Document ready!' });
    return { url: dataUrl, storageMode: 'inline' };
  }

  const fileId = buildSafeFileId();

  // Attempt Firebase Storage first when authenticated, bucket configured, and not already known unavailable.
  if (!storageBucketUnavailable && auth?.currentUser && resolvedConfig?.storageBucket) {
    try {
      const storageUrl = await tryFirebaseStorageUpload(file, fileId, onProgress);
      return { url: storageUrl, storageMode: 'firebase-storage' };
    } catch (storageErr) {
      const code = String(storageErr?.code || '');
      const msg = String(storageErr?.message || '');
      if (
        code === 'storage/bucket-not-found' ||
        code === 'storage/unauthorized' ||
        code === 'storage/unknown' ||
        msg.includes('storage-timeout') ||
        msg.includes('404')
      ) {
        storageBucketUnavailable = true;
      }
      console.warn('[fileStorageService] Firebase Storage unavailable, falling back to Firestore chunks:', code || msg);
    }
  }

  // Fallback: chunked Firestore storage (works immediately with no Storage setup required).
  const refUrl = await uploadChunkedToFirestore(file, fileId, onProgress);
  return { url: refUrl, storageMode: 'firestore-chunked' };
}

/**
 * Resolves a document URL for preview or download.
 * For firestore-file://<id> references, downloads and reassembles chunks into a cached Blob URL.
 */
export async function resolveDocumentUrl(rawUrl, { onProgress } = {}) {
  const safeUrl = sanitizeDocumentUrl(rawUrl, '');
  if (!safeUrl) {
    throw new Error('Document link is missing or invalid.');
  }
  if (!isFirestoreFileRef(safeUrl)) {
    return { url: safeUrl, fileName: '' };
  }

  const fileId = extractFirestoreFileId(safeUrl);
  if (blobUrlCache.has(fileId)) {
    return blobUrlCache.get(fileId);
  }

  if (!db) {
    throw new Error('Database connection unavailable to load this file.');
  }

  if (onProgress) {
    onProgress({ percent: 10, label: 'Loading document metadata...' });
  }

  const metaSnap = await getDoc(doc(db, 'materialFiles', fileId));
  if (!metaSnap.exists()) {
    throw new Error('This PDF file could not be found. Please re-upload it from Admin.');
  }
  const meta = metaSnap.data();

  const chunksSnap = await getDocs(
    query(collection(db, 'materialFiles', fileId, 'chunks'), orderBy('index', 'asc'))
  );
  if (chunksSnap.empty) {
    throw new Error('PDF data parts are missing. Please re-upload this file from Admin.');
  }

  const parts = [];
  const total = chunksSnap.size;
  let idx = 0;
  chunksSnap.forEach((docSnap) => {
    const chunk = docSnap.data();
    if (typeof chunk?.data === 'string' && chunk.data.length > 0) {
      parts.push(base64ToUint8(chunk.data));
    }
    idx += 1;
    if (onProgress) {
      onProgress({
        percent: Math.round(15 + (idx / total) * 80),
        label: `Loading PDF (${idx}/${total})...`
      });
    }
  });

  const blob = new Blob(parts, { type: meta.mimeType || 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);
  const entry = { url: blobUrl, fileName: meta.fileName || 'document.pdf' };
  blobUrlCache.set(fileId, entry);
  return entry;
}

/**
 * Safely opens or downloads any document URL (https://, /assets/..., data:..., or firestore-file://...).
 */
export async function openOrDownloadDocument(rawUrl, suggestedTitle = 'document', { download = false } = {}) {
  const { url, fileName } = await resolveDocumentUrl(rawUrl);
  const cleanTitle = String(suggestedTitle || fileName || 'document')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 60);
  const finalDownloadName = fileName || `${cleanTitle || 'document'}.pdf`;

  const anchor = document.createElement('a');
  anchor.href = url;
  if (download) {
    anchor.download = finalDownloadName;
  } else {
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
  }
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
