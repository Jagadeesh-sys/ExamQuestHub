import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileText,
  Search,
  SlidersHorizontal,
  LayoutGrid,
  Landmark,
  ScrollText,
  Globe,
  FlaskConical,
  Layers,
  ChevronDown,
  Bookmark,
  ShoppingCart,
  Download,
  Lock,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Zap,
  ExternalLink,
  Copy,
  Check,
  X,
  CreditCard,
  Smartphone,
  AlertCircle,
  Loader2,
  LogIn,
  Eye
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import {
  getUploadedResources,
  getUserPdfPurchases,
  submitPdfPurchaseRequest
} from '../firebase/firestoreService.js';
import SkeletonLoader from '../components/SkeletonLoader.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { sanitizeDocumentUrl, sanitizeMediaUrl } from '../utils/security.js';
import { isFirestoreFileRef, openOrDownloadDocument } from '../firebase/fileStorageService.js';
import heroBooksImg from '../assets/images/materials_hero_books_1797768646217.jpg';
import coverPolityImg from '../assets/images/cover_polity_1797768644731.jpg';
import coverHistoryImg from '../assets/images/cover_history_1797768647227.jpg';
import coverScienceImg from '../assets/images/cover_science_1797768648179.jpg';
import coverCurrentAffairsImg from '../assets/images/cover_current_affairs_1797768648638.jpg';
import coverExamsPyqImg from '../assets/images/cover_exams_pyq_1797768647646.jpg';

const RECEIPT_STORAGE_KEY = 'eqh_pdf_verified_receipts_v1';
const BOOKMARKS_STORAGE_KEY = 'eqh_material_bookmarks_v1';

const COVER_THEMES = {
  polity: {
    src: coverPolityImg,
    imgClass: 'absolute left-[-33%] top-[-11%] w-[166%] h-[124%] max-w-none object-fill',
    gradient: 'from-[#4A0404]/90 via-[#4A0404]/40 to-transparent',
    fallbackBg: 'from-[#4A0404] to-[#7B0D0D]',
    kicker: 'POLITY & LAW'
  },
  history: {
    src: coverHistoryImg,
    imgClass: 'absolute left-[-33%] top-[-8%] w-[166%] h-[120%] max-w-none object-fill',
    gradient: 'from-[#0A1F3D]/90 via-[#0A1F3D]/35 to-transparent',
    fallbackBg: 'from-[#0A1F3D] to-[#184273]',
    kicker: 'HISTORY & CULTURE'
  },
  science: {
    src: coverScienceImg,
    imgClass: 'w-full h-full object-cover',
    gradient: 'from-[#052E16]/85 via-[#064E29]/30 to-transparent',
    fallbackBg: 'from-[#063B1E] to-[#0F6E38]',
    kicker: 'GENERAL SCIENCE'
  },
  current_affairs: {
    src: coverCurrentAffairsImg,
    imgClass: 'w-full h-full object-cover',
    gradient: 'from-[#23075A]/85 via-[#3B1594]/30 to-transparent',
    fallbackBg: 'from-[#2B0A6E] to-[#4A1FB8]',
    kicker: 'CURRENT AFFAIRS'
  },
  geography: {
    src: coverCurrentAffairsImg,
    imgClass: 'w-full h-full object-cover',
    gradient: 'from-[#0B2D48]/88 via-[#12456D]/35 to-transparent',
    fallbackBg: 'from-[#0B2D48] to-[#165B7A]',
    kicker: 'GEOGRAPHY'
  },
  papers: {
    src: coverExamsPyqImg,
    imgClass: 'absolute left-[-33%] top-[-11%] w-[166%] h-[124%] max-w-none object-fill',
    gradient: 'from-[#082235]/90 via-[#0B2D48]/35 to-transparent',
    fallbackBg: 'from-[#0B2D48] to-[#165B7A]',
    kicker: 'QUESTION PAPER'
  }
};

function getPdfPrice(item, defaultPrice = 9) {
  if (item?.isPaid === false || Number(item?.price) === 0) return 0;
  const parsed = Number(item?.price);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.max(1, Math.min(5000, Math.round(parsed)));
  }
  return defaultPrice;
}

function detectMaterialSubject(item) {
  const explicit = String(item?.subject || '').toLowerCase();
  const hay = `${explicit} ${item?.title?.en || item?.title || ''} ${item?.category || ''} ${item?.description?.en || item?.description || ''}`.toLowerCase();

  if (hay.includes('polity') || hay.includes('constitution') || hay.includes('governance')) return 'polity';
  if (hay.includes('history') || hay.includes('culture') || hay.includes('movement') || hay.includes('heritage')) return 'history';
  if (hay.includes('science') || hay.includes('physics') || hay.includes('chemistry') || hay.includes('biology')) return 'science';
  if (hay.includes('geography') || hay.includes('environment') || hay.includes('climate')) return 'geography';
  if (hay.includes('current affairs') || hay.includes('monthly') || hay.includes('digest') || hay.includes('affairs')) return 'current_affairs';
  return 'papers';
}

function extractShortCoverText(item, localizedTitle, subjectKey) {
  const customLabel = String(item?.coverLabel || '').trim();
  if (customLabel) {
    return {
      kicker: item.examBoard ? String(item.examBoard).slice(0, 14) : COVER_THEMES[subjectKey].kicker,
      headline: customLabel.slice(0, 28)
    };
  }
  const board = String(item?.examBoard || '').trim();
  const year = String(item?.year || '').trim();
  if (subjectKey === 'current_affairs') {
    const monthMatch = localizedTitle.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s*20\d{2}\b/i);
    return {
      kicker: 'CURRENT AFFAIRS',
      headline: monthMatch ? monthMatch[0] : (year || 'Digest')
    };
  }
  if (board && board !== 'All Competitive Exams') {
    const shortExam = localizedTitle
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/Official Bilingual Question Paper.*$/i, 'Paper')
      .replace(/Official Answer Key.*$/i, 'PYQ & Key')
      .replace(/All \d+ Shifts.*$/i, 'All Shifts')
      .replace(/Comprehensive Revised Syllabus.*$/i, 'Syllabus')
      .replace(/Scheme of Examination.*$/i, 'Syllabus')
      .replace(/Question Paper.*$/i, 'Paper')
      .trim();
    const compact = shortExam.length > 26 ? `${board} ${year}`.trim() : shortExam;
    return {
      kicker: COVER_THEMES[subjectKey].kicker,
      headline: compact
    };
  }
  const cleanTitle = localizedTitle.replace(/\s*\([^)]*\)/g, '').trim();
  return {
    kicker: COVER_THEMES[subjectKey].kicker,
    headline: cleanTitle.split(/\s+/).slice(0, 4).join(' ')
  };
}

function parseMaterialMeta(item) {
  const raw = String(item?.fileSize || '');
  const sizeMatch = raw.match(/(\d+(?:\.\d+)?\s*(?:MB|KB|GB))/i);
  const pagesMatch = item?.pages
    ? [null, `${item.pages} Pages`]
    : raw.match(/(\d+\s*Pages?)/i);
  const format = /\bDOCX?\b/i.test(raw) ? 'DOC' : 'PDF';
  const sizeText = sizeMatch ? sizeMatch[1].replace(/\s+/g, ' ').toUpperCase() : '';
  const pagesText = pagesMatch ? pagesMatch[1].replace(/\s+/g, ' ') : '';
  return { format, sizeText, pagesText };
}

function loadLocalReceipts() {
  try {
    const raw = window.localStorage.getItem(RECEIPT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalReceipt(key, token) {
  try {
    const current = loadLocalReceipts();
    current[key] = token;
    window.localStorage.setItem(RECEIPT_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

function loadBookmarks() {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[data-razorpay-checkout="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.setAttribute('data-razorpay-checkout', 'true');
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function MaterialCover({ item, title, subjectKey }) {
  const [imgFailed, setImgFailed] = useState(false);
  const customCover = sanitizeMediaUrl(item?.coverImageUrl || '', '');
  const hasExplicitTheme = Boolean(String(item?.subject || '').trim());

  // 1. Admin uploaded custom thumbnail — show cleanly edge-to-edge with no overlay text
  if (customCover && !imgFailed) {
    return (
      <div className="relative w-[96px] h-[96px] sm:w-[112px] sm:h-[112px] rounded-2xl overflow-hidden shrink-0 bg-[#EEF4FF] border border-[#DCE6F5] select-none">
        <img
          src={customCover}
          alt={title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // 2. Admin explicitly chose a subject cover theme
  if (hasExplicitTheme && !imgFailed) {
    const theme = COVER_THEMES[subjectKey] || COVER_THEMES.papers;
    const { kicker, headline } = extractShortCoverText(item, title, subjectKey);
    return (
      <div
        className={`relative w-[96px] h-[96px] sm:w-[112px] sm:h-[112px] rounded-2xl overflow-hidden shrink-0 bg-gradient-to-br ${theme.fallbackBg} select-none`}
      >
        <img
          src={theme.src}
          alt={title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className={theme.imgClass}
        />
        <div className={`absolute inset-0 bg-gradient-to-b ${theme.gradient}`} />
        <div className="relative z-10 h-full p-2 flex flex-col justify-start text-center">
          <span className="text-[8.5px] font-extrabold tracking-wider text-[#F7C948] uppercase leading-tight line-clamp-1">
            {kicker}
          </span>
          <span className="mt-1 font-heading font-extrabold text-[11px] sm:text-[12px] text-white leading-tight line-clamp-3 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
            {headline}
          </span>
        </div>
      </div>
    );
  }

  // 3. Clean minimal PDF tile when no thumbnail or theme is set (no random imagery)
  return (
    <div className="relative w-[96px] h-[96px] sm:w-[112px] sm:h-[112px] rounded-2xl overflow-hidden shrink-0 bg-gradient-to-br from-[#0E2547] to-[#1A4278] text-white flex flex-col items-center justify-center p-2 text-center select-none">
      <FileText className="w-7 h-7 text-[#F7C948] mb-1" />
      <span className="text-[10px] font-extrabold tracking-wide uppercase leading-tight line-clamp-1">
        {item?.examBoard || 'PDF'}
      </span>
      {item?.year && (
        <span className="text-[9.5px] text-blue-100 font-medium tabular-nums mt-0.5">
          {item.year}
        </span>
      )}
    </div>
  );
}

const PRIMARY_SUBJECTS = [
  { id: 'All', label: 'All', icon: LayoutGrid },
  { id: 'polity', label: 'Polity', icon: Landmark },
  { id: 'history', label: 'History', icon: ScrollText },
  { id: 'geography', label: 'Geography', icon: Globe },
  { id: 'science', label: 'Science', icon: FlaskConical }
];

const MORE_FILTERS = [
  { id: 'one_liners', label: 'One Liners' },
  { id: 'current_affairs', label: 'Current Affairs' },
  { id: 'papers', label: 'Previous Papers' },
  { id: 'syllabus', label: 'Syllabus & Notes' },
  { id: 'saved', label: 'Saved' },
  { id: 'purchased', label: 'My Purchases' }
];

export default function PdfStorePage() {
  const { currentUser, isAdmin, loginUserWithGoogle } = useAuth();
  const { getLocalized } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const [resources, setResources] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [verifiedReceiptIds, setVerifiedReceiptIds] = useState(() => new Set());
  const [bookmarks, setBookmarks] = useState(() => loadBookmarks());
  const [storeConfig, setStoreConfig] = useState({
    defaultPriceInr: 9,
    razorpayEnabled: false,
    razorpayKeyId: '',
    upiEnabled: false,
    upiId: '',
    merchantName: 'ExamQuestHub'
  });

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [showMoreRow, setShowMoreRow] = useState(false);
  const [showFilterTray, setShowFilterTray] = useState(false);
  const [boardFilter, setBoardFilter] = useState('All');
  const [priceFilter, setPriceFilter] = useState('All'); // All | Paid | Free
  const [sortBy, setSortBy] = useState('default'); // default | price_asc | price_desc | newest

  // Checkout Modal State
  const [checkoutItem, setCheckoutItem] = useState(null);
  const [utrRef, setUtrRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [checkoutSuccess, setCheckoutSuccess] = useState('');

  // Load catalog + server payment config
  useEffect(() => {
    let active = true;
    async function loadStore() {
      try {
        const [items, cfgRes] = await Promise.all([
          getUploadedResources(),
          fetch('/api/pdf-store/config').then((r) => (r.ok ? r.json() : null)).catch(() => null)
        ]);
        if (!active) return;
        const pdfItems = (items || []).filter((item) => item && item.id);
        setResources(pdfItems);
        if (cfgRes && typeof cfgRes === 'object') {
          setStoreConfig((prev) => ({ ...prev, ...cfgRes }));
        }
      } catch (err) {
        console.error('Failed to load materials:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadStore();
    return () => {
      active = false;
    };
  }, []);

  // Load signed-in user's purchases & verify any stored Razorpay receipt tokens server-side
  const refreshPurchases = useCallback(async () => {
    if (!currentUser?.uid) {
      setPurchases([]);
      setVerifiedReceiptIds(new Set());
      return;
    }
    const list = await getUserPdfPurchases(currentUser.uid);
    setPurchases(list);

    const localMap = loadLocalReceipts();
    const prefix = `${currentUser.uid}::`;
    const candidates = Object.entries(localMap).filter(([k, token]) => k.startsWith(prefix) && typeof token === 'string');
    if (candidates.length === 0) return;

    const validSet = new Set();
    await Promise.all(
      candidates.map(async ([key, receiptToken]) => {
        const resourceId = key.slice(prefix.length);
        try {
          const resp = await fetch('/api/pdf-store/verify-receipt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ receiptToken, resourceId, userId: currentUser.uid })
          });
          if (resp.ok) {
            const data = await resp.json();
            if (data?.valid) validSet.add(resourceId);
          }
        } catch {
          // Ignore verification network error
        }
      })
    );
    setVerifiedReceiptIds(validSet);
  }, [currentUser?.uid]);

  useEffect(() => {
    refreshPurchases();
  }, [refreshPurchases]);

  // Auto-open checkout when navigated with ?buy=<resourceId>
  useEffect(() => {
    const buyId = searchParams.get('buy');
    if (!buyId || resources.length === 0) return;
    const match = resources.find((item) => item.id === buyId);
    if (match) {
      setCheckoutItem(match);
      setCheckoutError('');
      setCheckoutSuccess('');
      setUtrRef('');
    }
  }, [searchParams, resources]);

  const toggleBookmark = (id) => {
    setBookmarks((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev];
      try {
        window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const purchaseByResource = useMemo(() => {
    const map = new Map();
    for (const p of purchases) {
      if (!p?.resourceId) continue;
      const existing = map.get(p.resourceId);
      if (!existing || p.status === 'approved') {
        map.set(p.resourceId, p);
      } else if (existing.status === 'rejected' && p.status === 'pending_verification') {
        map.set(p.resourceId, p);
      }
    }
    return map;
  }, [purchases]);

  const isUnlocked = useCallback(
    (item) => {
      if (!item) return false;
      if (isAdmin) return true;
      if (getPdfPrice(item, storeConfig.defaultPriceInr) === 0) return true;
      if (verifiedReceiptIds.has(item.id)) return true;
      const rec = purchaseByResource.get(item.id);
      return rec?.status === 'approved';
    },
    [isAdmin, storeConfig.defaultPriceInr, verifiedReceiptIds, purchaseByResource]
  );

  const boards = useMemo(() => {
    const set = new Set(['All']);
    for (const r of resources) {
      if (r.examBoard) set.add(r.examBoard);
    }
    return Array.from(set);
  }, [resources]);

  const activeAdvancedFilterCount =
    (boardFilter !== 'All' ? 1 : 0) +
    (priceFilter !== 'All' ? 1 : 0) +
    (sortBy !== 'default' ? 1 : 0);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = resources.filter((item) => {
      const subjectKey = detectMaterialSubject(item);
      const cat = String(item?.category || '').toLowerCase();

      if (activeFilter === 'saved') {
        if (!bookmarks.includes(item.id)) return false;
      } else if (activeFilter === 'purchased') {
        if (!purchaseByResource.has(item.id) && !verifiedReceiptIds.has(item.id)) return false;
      } else if (activeFilter === 'one_liners') {
        const titleStr = String(item?.title?.en || item?.title || '').toLowerCase();
        if (!cat.includes('one liner') && !cat.includes('one-liner') && !titleStr.includes('one liner') && !titleStr.includes('one-liner')) {
          return false;
        }
      } else if (activeFilter === 'syllabus') {
        if (!cat.includes('syllabus') && !cat.includes('notes') && !cat.includes('model')) return false;
      } else if (activeFilter === 'papers') {
        if (!cat.includes('previous') && !cat.includes('paper')) return false;
      } else if (activeFilter !== 'All' && subjectKey !== activeFilter) {
        return false;
      }

      if (boardFilter !== 'All' && item.examBoard !== boardFilter) return false;

      const price = getPdfPrice(item, storeConfig.defaultPriceInr);
      if (priceFilter === 'Free' && price > 0) return false;
      if (priceFilter === 'Paid' && price === 0) return false;

      if (q) {
        const title = getLocalized(item.title).toLowerCase();
        const desc = getLocalized(item.description).toLowerCase();
        const board = String(item.examBoard || '').toLowerCase();
        const year = String(item.year || '').toLowerCase();
        if (!title.includes(q) && !desc.includes(q) && !board.includes(q) && !year.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort(
        (a, b) => getPdfPrice(a, storeConfig.defaultPriceInr) - getPdfPrice(b, storeConfig.defaultPriceInr)
      );
    }
    if (sortBy === 'price_desc') {
      return [...list].sort(
        (a, b) => getPdfPrice(b, storeConfig.defaultPriceInr) - getPdfPrice(a, storeConfig.defaultPriceInr)
      );
    }
    if (sortBy === 'newest') {
      return [...list].sort((a, b) => String(b.year || '').localeCompare(String(a.year || '')));
    }
    return list;
  }, [
    resources,
    activeFilter,
    boardFilter,
    priceFilter,
    sortBy,
    searchQuery,
    bookmarks,
    purchaseByResource,
    verifiedReceiptIds,
    storeConfig.defaultPriceInr,
    getLocalized
  ]);

  const openCheckout = (item) => {
    setCheckoutItem(item);
    setCheckoutError('');
    setCheckoutSuccess('');
    setUtrRef('');
  };

  const closeCheckout = () => {
    setCheckoutItem(null);
    setCheckoutError('');
    setCheckoutSuccess('');
    setUtrRef('');
    if (searchParams.has('buy')) {
      const next = new URLSearchParams(searchParams);
      next.delete('buy');
      setSearchParams(next, { replace: true });
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setCheckoutError('');
    try {
      await loginUserWithGoogle();
    } catch (err) {
      setCheckoutError(err?.message || 'Could not sign in. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCopyUpi = async () => {
    if (!storeConfig.upiId) return;
    try {
      await navigator.clipboard.writeText(storeConfig.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      setCheckoutError('Please copy the UPI ID manually.');
    }
  };

  const handleRazorpayCheckout = async () => {
    if (!checkoutItem || !currentUser) return;
    setSubmitting(true);
    setCheckoutError('');
    setCheckoutSuccess('');

    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay checkout script. Check your internet connection.');
      }

      const orderRes = await fetch('/api/pdf-store/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resourceId: checkoutItem.id,
          userId: currentUser.uid
        })
      });
      const orderData = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok || !orderData?.orderId) {
        throw new Error(orderData?.error || 'Could not create payment order.');
      }

      const titleText = getLocalized(checkoutItem.title);
      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: storeConfig.merchantName || 'ExamQuestHub',
        description: titleText.slice(0, 120),
        order_id: orderData.orderId,
        prefill: {
          name: currentUser.displayName || '',
          email: currentUser.email || ''
        },
        theme: { color: '#0B4EDB' },
        handler: async (response) => {
          try {
            const verifyRes = await fetch('/api/pdf-store/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
                resourceId: checkoutItem.id,
                userId: currentUser.uid
              })
            });
            const verifyData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok || !verifyData?.verified || !verifyData?.receiptToken) {
              throw new Error(verifyData?.error || 'Payment verification failed.');
            }

            saveLocalReceipt(`${currentUser.uid}::${checkoutItem.id}`, verifyData.receiptToken);
            setVerifiedReceiptIds((prev) => {
              const next = new Set(prev);
              next.add(checkoutItem.id);
              return next;
            });

            try {
              await submitPdfPurchaseRequest({
                resourceId: checkoutItem.id,
                resourceTitle: titleText,
                amount: orderData.amountInr || getPdfPrice(checkoutItem, storeConfig.defaultPriceInr),
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                userId: currentUser.uid,
                userEmail: currentUser.email || '',
                userName: currentUser.displayName || '',
                paymentMethod: 'razorpay'
              });
              await refreshPurchases();
            } catch {
              // Verified receipt token still unlocks immediate download
            }

            setCheckoutSuccess('Payment verified! Your material is unlocked for download.');
          } catch (err) {
            setCheckoutError(err?.message || 'Could not verify your payment.');
          } finally {
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => setSubmitting(false)
        }
      });

      rzp.on('payment.failed', (evt) => {
        setCheckoutError(evt?.error?.description || 'Payment failed or was cancelled.');
        setSubmitting(false);
      });
      rzp.open();
    } catch (err) {
      setCheckoutError(err?.message || 'Checkout could not be started.');
      setSubmitting(false);
    }
  };

  const handleUpiSubmit = async (e) => {
    e.preventDefault();
    if (!checkoutItem || !currentUser) return;
    const cleanedUtr = utrRef.trim();
    if (cleanedUtr.length < 8) {
      setCheckoutError('Please enter your valid 12-digit UPI UTR / Transaction Reference ID.');
      return;
    }

    setSubmitting(true);
    setCheckoutError('');
    setCheckoutSuccess('');
    try {
      const price = getPdfPrice(checkoutItem, storeConfig.defaultPriceInr);
      await submitPdfPurchaseRequest({
        resourceId: checkoutItem.id,
        resourceTitle: getLocalized(checkoutItem.title),
        amount: price,
        utrRef: cleanedUtr,
        userId: currentUser.uid,
        userEmail: currentUser.email || '',
        userName: currentUser.displayName || '',
        paymentMethod: 'upi_manual'
      });
      await refreshPurchases();
      setUtrRef('');
      setCheckoutSuccess('Payment reference submitted! Once admin verifies your UTR, this PDF unlocks automatically.');
    } catch (err) {
      setCheckoutError(err?.message || 'Could not submit payment reference. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const checkoutPrice = checkoutItem ? getPdfPrice(checkoutItem, storeConfig.defaultPriceInr) : storeConfig.defaultPriceInr;
  const checkoutTitle = checkoutItem ? getLocalized(checkoutItem.title) : '';
  const checkoutUnlocked = checkoutItem ? isUnlocked(checkoutItem) : false;
  const checkoutSafeUrl = checkoutItem
    ? sanitizeDocumentUrl(checkoutItem.downloadUrl || checkoutItem.officialSource || '', '')
    : '';
  const upiDeepLink = storeConfig.upiEnabled && checkoutItem
    ? `upi://pay?pa=${encodeURIComponent(storeConfig.upiId)}&pn=${encodeURIComponent(storeConfig.merchantName || 'ExamQuestHub')}&am=${encodeURIComponent(String(checkoutPrice))}&cu=INR&tn=${encodeURIComponent(`PDF-${checkoutItem.id}`.slice(0, 40))}`
    : '';

  const isMoreActive = MORE_FILTERS.some((f) => f.id === activeFilter);
  const [openingDocKey, setOpeningDocKey] = useState('');

  const handleOpenMaterialDoc = async (rawUrl, title, { download = false, key = '' } = {}) => {
    setOpeningDocKey(key);
    try {
      await openOrDownloadDocument(rawUrl, title, { download });
    } catch (err) {
      setCheckoutError(err?.message || 'Could not load this PDF file. Please try again.');
    } finally {
      setOpeningDocKey('');
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-gradient-to-b from-[#F4F8FF] via-[#F7FAFF] to-[#EEF4FF] pb-24 lg:pb-12">
      <div className="max-w-[1200px] mx-auto px-3 sm:px-6 pt-3 sm:pt-6 space-y-4 sm:space-y-6">
        {/* Compact Hero Header Banner */}
        <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-white via-[#F3F7FF] to-[#E6F0FF] px-4 py-3 sm:px-7 sm:py-4 border border-[#DCE6F5]">
          <div className="flex items-center justify-between gap-3 sm:gap-6">
            <div className="min-w-0 flex-1 space-y-1">
              <h1 className="font-heading font-extrabold text-[23px] sm:text-3xl lg:text-[34px] tracking-tight leading-[1.08] text-[#0E2547]">
                Study <span className="text-[#0B4EDB]">Materials</span>
              </h1>
              {/* Dual Accent Underline */}
              <div className="flex items-center gap-1" aria-hidden="true">
                <span className="h-[3px] w-10 sm:w-14 rounded-full bg-[#0B4EDB]" />
                <span className="h-[3px] w-6 sm:w-9 rounded-full bg-[#F59E0B]" />
              </div>
              <p className="text-[11.5px] sm:text-sm text-slate-600 font-medium pt-0.5 max-w-xl">
                Verified Notes, Past Papers &amp; Practice PDFs
              </p>
            </div>

            <div className="w-[82px] h-[62px] sm:w-[132px] sm:h-[92px] lg:w-[156px] lg:h-[104px] shrink-0 flex items-center justify-end">
              <img
                src={heroBooksImg}
                alt="Study books and graduation cap illustration"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain mix-blend-multiply select-none"
              />
            </div>
          </div>
        </section>

        {/* Compact Search Input & Filter Button */}
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search study materials..."
                aria-label="Search study materials"
                className="w-full h-9 sm:h-10 pl-9 pr-8 bg-white border border-[#DCE6F5] rounded-xl text-xs sm:text-[13px] text-[#10233F] placeholder:text-slate-400 shadow-[0_1px_6px_rgba(11,78,219,0.04)] focus:outline-hidden focus:border-[#0B4EDB] focus-visible:ring-2 focus-visible:ring-[#0B4EDB]/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowFilterTray((prev) => !prev)}
              aria-label="Toggle filters"
              aria-expanded={showFilterTray}
              className={`relative h-9 w-9 sm:h-10 sm:w-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                showFilterTray || activeAdvancedFilterCount > 0
                  ? 'bg-[#0B4EDB] border-[#0B4EDB] text-white'
                  : 'bg-white border-[#DCE6F5] text-[#182B45] hover:bg-[#F3F7FF]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              {activeAdvancedFilterCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F59E0B] text-[#10233F] text-[9px] font-extrabold flex items-center justify-center">
                  {activeAdvancedFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Expandable Advanced Filter Tray */}
          {showFilterTray && (
            <div className="bg-white border border-[#DCE6F5] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 shadow-xs">
              <div>
                <label htmlFor="mat-board-filter" className="block text-[11px] font-bold text-slate-600 mb-1">
                  Exam Board
                </label>
                <select
                  id="mat-board-filter"
                  value={boardFilter}
                  onChange={(e) => setBoardFilter(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#F6F8FC] border border-[#DCE6F5] text-xs font-medium text-[#182B45] focus:outline-hidden focus:border-[#0B4EDB]"
                >
                  {boards.map((b) => (
                    <option key={b} value={b}>
                      {b === 'All' ? 'All Exam Boards' : b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="mat-price-filter" className="block text-[11px] font-bold text-slate-600 mb-1">
                  Pricing
                </label>
                <select
                  id="mat-price-filter"
                  value={priceFilter}
                  onChange={(e) => setPriceFilter(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#F6F8FC] border border-[#DCE6F5] text-xs font-medium text-[#182B45] focus:outline-hidden focus:border-[#0B4EDB]"
                >
                  <option value="All">All Materials</option>
                  <option value="Paid">Paid PDFs Only</option>
                  <option value="Free">Free PDFs Only</option>
                </select>
              </div>
              <div>
                <label htmlFor="mat-sort-filter" className="block text-[11px] font-bold text-slate-600 mb-1">
                  Sort By
                </label>
                <select
                  id="mat-sort-filter"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#F6F8FC] border border-[#DCE6F5] text-xs font-medium text-[#182B45] focus:outline-hidden focus:border-[#0B4EDB]"
                >
                  <option value="default">Featured Order</option>
                  <option value="newest">Newest Year</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              </div>
            </div>
          )}

          {/* Compact Subject Icon Tiles Row */}
          <div className="flex items-stretch gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5 md:grid md:grid-cols-6 md:overflow-visible">
            {PRIMARY_SUBJECTS.map((cat) => {
              const Icon = cat.icon;
              const isActive = activeFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveFilter(cat.id)}
                  className={`min-w-[62px] sm:min-w-[72px] md:min-w-0 min-h-[46px] sm:min-h-[48px] px-2 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#0B4EDB] border-[#0B4EDB] text-white shadow-[0_3px_10px_rgba(11,78,219,0.22)]'
                      : 'bg-white border-[#DCE6F5] text-[#182B45] hover:bg-[#F3F7FF]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#182B45]'}`} strokeWidth={1.9} />
                  <span className="text-[10px] sm:text-[11px] font-bold leading-none">{cat.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowMoreRow((prev) => !prev)}
              aria-expanded={showMoreRow}
              className={`min-w-[64px] sm:min-w-[72px] md:min-w-0 min-h-[46px] sm:min-h-[48px] px-2 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                showMoreRow || isMoreActive
                  ? 'bg-[#0B4EDB] border-[#0B4EDB] text-white shadow-[0_3px_10px_rgba(11,78,219,0.22)]'
                  : 'bg-white border-[#DCE6F5] text-[#182B45] hover:bg-[#F3F7FF]'
              }`}
            >
              <Layers className="w-4 h-4" strokeWidth={1.9} />
              <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-[11px] font-bold leading-none">
                <span>More</span>
                <ChevronDown className={`w-3 h-3 transition-transform ${showMoreRow ? 'rotate-180' : ''}`} />
              </span>
            </button>
          </div>

          {/* Secondary Categories Row (revealed when clicking More or when one is selected) */}
          {(showMoreRow || isMoreActive) && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {MORE_FILTERS.map((tab) => {
                const isActive = activeFilter === tab.id;
                const count =
                  tab.id === 'saved'
                    ? bookmarks.length
                    : tab.id === 'purchased'
                    ? purchases.length + verifiedReceiptIds.size
                    : null;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilter(isActive ? 'All' : tab.id)}
                    className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#0E2547] border-[#0E2547] text-white'
                        : 'bg-white border-[#DCE6F5] text-slate-700 hover:bg-[#F3F7FF]'
                    }`}
                  >
                    {tab.label}
                    {count !== null && count > 0 ? ` (${count})` : ''}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Quiet Count Line */}
        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <span>
            Showing <strong className="text-[#10233F] tabular-nums">{filtered.length}</strong>{' '}
            {filtered.length === 1 ? 'material' : 'materials'}
          </span>
          {(activeFilter !== 'All' || boardFilter !== 'All' || priceFilter !== 'All' || sortBy !== 'default' || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setActiveFilter('All');
                setBoardFilter('All');
                setPriceFilter('All');
                setSortBy('default');
                setSearchQuery('');
              }}
              className="text-[#0B4EDB] font-bold hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>

        {/* Material Cards List (Mobile stack / Desktop 2-col responsive grid) */}
        {loading ? (
          <SkeletonLoader count={4} />
        ) : filtered.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
            {filtered.map((item) => {
              const title = getLocalized(item.title);
              const price = getPdfPrice(item, storeConfig.defaultPriceInr);
              const unlocked = isUnlocked(item);
              const purchase = purchaseByResource.get(item.id);
              const isPending = !unlocked && purchase?.status === 'pending_verification';
              const isRejected = !unlocked && purchase?.status === 'rejected';
              const safeUrl = sanitizeDocumentUrl(item.downloadUrl || item.officialSource || '', '');
              const subjectKey = detectMaterialSubject(item);
              const meta = parseMaterialMeta(item);
              const isSaved = bookmarks.includes(item.id);

              return (
                <article
                  key={item.id}
                  className="bg-white rounded-3xl border border-[#DCE6F5] shadow-[0_6px_22px_rgba(14,37,71,0.06)] hover:shadow-[0_10px_28px_rgba(11,78,219,0.10)] transition-all p-3 sm:p-4 flex gap-3 sm:gap-4 items-stretch"
                >
                  {/* Square Subject Book Cover */}
                  <MaterialCover item={item} title={title} subjectKey={subjectKey} />

                  {/* Card Details */}
                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-heading font-extrabold text-[15px] sm:text-[17px] text-[#0E2547] leading-snug line-clamp-2">
                          {title}
                        </h2>
                        <button
                          type="button"
                          onClick={() => toggleBookmark(item.id)}
                          aria-label={isSaved ? 'Remove bookmark' : 'Save material'}
                          className={`-mt-1 -mr-1 min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            isSaved
                              ? 'text-[#0B4EDB] bg-[#EEF4FF]'
                              : 'text-slate-500 hover:bg-slate-100 hover:text-[#0E2547]'
                          }`}
                        >
                          <Bookmark className="w-[18px] h-[18px]" fill={isSaved ? 'currentColor' : 'none'} />
                        </button>
                      </div>

                      {/* Clean Unboxed File Metadata Row */}
                      <div className="mt-1.5 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11.5px] sm:text-xs text-slate-600 tabular-nums">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>{meta.format}</span>
                        </span>
                        {meta.sizeText && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">|</span>
                            <span>{meta.sizeText}</span>
                          </>
                        )}
                        {meta.pagesText && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">|</span>
                            <span>{meta.pagesText}</span>
                          </>
                        )}
                        {!meta.sizeText && !meta.pagesText && item.year && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">|</span>
                            <span>{item.year}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Price & Action Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2 min-w-0">
                        {/* Real Info Label (Board/Status — no fake ratings) */}
                        <span className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate max-w-[110px]">
                          {unlocked
                            ? price === 0
                              ? 'Free PDF'
                              : 'Unlocked'
                            : isPending
                            ? 'Pending'
                            : `${item.examBoard || 'Exam'}${item.year ? ` · ${item.year}` : ''}`}
                        </span>

                        {/* Signature Soft Green Price Block */}
                        <span
                          className={`px-2.5 sm:px-3 py-1 rounded-xl font-heading font-extrabold text-[15px] sm:text-lg leading-none tabular-nums whitespace-nowrap ${
                            price === 0
                              ? 'bg-[#DCFCE7] text-[#15803D]'
                              : 'bg-[#DCFCE7] text-[#15803D]'
                          }`}
                        >
                          {price === 0 ? 'Free' : `₹${price}`}
                        </span>
                      </div>

                      {unlocked ? (
                        safeUrl ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isFirestoreFileRef(safeUrl) ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenMaterialDoc(safeUrl, title, { download: false, key: `prev_${item.id}` })}
                                  disabled={openingDocKey === `prev_${item.id}`}
                                  aria-label={`Preview ${title}`}
                                  className="min-w-[40px] h-10 rounded-xl bg-[#EEF4FF] hover:bg-[#DCE8FF] text-[#0B4EDB] flex items-center justify-center transition-colors disabled:opacity-60 cursor-pointer"
                                >
                                  {openingDocKey === `prev_${item.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenMaterialDoc(safeUrl, title, { download: true, key: `dl_${item.id}` })}
                                  disabled={openingDocKey === `dl_${item.id}`}
                                  className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 sm:px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-[13px] font-bold transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                                >
                                  {openingDocKey === `dl_${item.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                                  <span>{openingDocKey === `dl_${item.id}` ? 'Loading...' : 'Download'}</span>
                                </button>
                              </>
                            ) : (
                              <>
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Preview ${title}`}
                                  className="min-w-[40px] h-10 rounded-xl bg-[#EEF4FF] hover:bg-[#DCE8FF] text-[#0B4EDB] flex items-center justify-center transition-colors"
                                >
                                  <Eye className="w-4 h-4" />
                                </a>
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={`${title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60)}.pdf`}
                                  className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 sm:px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-[13px] font-bold transition-colors whitespace-nowrap"
                                >
                                  <Download className="w-4 h-4" />
                                  <span>Download</span>
                                </a>
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] font-medium text-amber-700">File updating</span>
                        )
                      ) : isPending ? (
                        <button
                          type="button"
                          onClick={() => openCheckout(item)}
                          className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Check Status</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openCheckout(item)}
                          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 sm:px-5 rounded-xl bg-[#0B4EDB] hover:bg-[#083EB3] text-white text-xs sm:text-[13px] font-bold shadow-[0_4px_12px_rgba(11,78,219,0.28)] transition-all active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <ShoppingCart className="w-4 h-4" />
                          <span>{isRejected ? 'Retry Buy' : 'Buy Now'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : resources.length === 0 ? (
          <div className="bg-white border border-[#DCE6F5] rounded-3xl px-5 py-10 sm:py-14 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#EEF4FF] text-[#0B4EDB] flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <h2 className="font-heading font-extrabold text-lg text-[#0E2547]">
              No materials uploaded yet
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              Materials uploaded by the admin will appear here with their thumbnail and price.
            </p>
          </div>
        ) : (
          <EmptyState
            title={
              activeFilter === 'saved'
                ? 'No saved materials yet'
                : activeFilter === 'purchased'
                ? 'No purchases yet'
                : 'No materials match your search'
            }
            description={
              activeFilter === 'saved'
                ? 'Tap the bookmark icon on any PDF card to save it here.'
                : activeFilter === 'purchased'
                ? currentUser
                  ? 'Buy any material and it will appear here once verified.'
                  : 'Sign in with Google to view your purchased materials.'
                : 'Try clearing your search or selecting All subjects.'
            }
            onReset={() => {
              setSearchQuery('');
              setBoardFilter('All');
              setPriceFilter('All');
              setSortBy('default');
              setActiveFilter('All');
            }}
          />
        )}

        {/* Bottom 3-Column Trust Strip (matches reference UI) */}
        <section className="rounded-3xl bg-gradient-to-r from-[#E6F0FF] via-[#EEF5FF] to-[#E6F0FF] border border-[#D4E2F7] px-4 py-4 sm:px-8 sm:py-5">
          <div className="grid grid-cols-3 divide-x divide-[#C8DAF5]">
            <div className="flex items-center justify-center gap-2 sm:gap-3 px-1 sm:px-4">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0B4EDB]/12 text-[#0B4EDB] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <span className="text-[11px] sm:text-sm font-bold text-[#0E2547] leading-tight">
                Verified<br className="sm:hidden" /> Material
              </span>
            </div>
            <div className="flex items-center justify-center gap-2 sm:gap-3 px-1 sm:px-4">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0B4EDB]/12 text-[#0B4EDB] flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              <span className="text-[11px] sm:text-sm font-bold text-[#0E2547] leading-tight">
                Fast<br className="sm:hidden" /> Unlock
              </span>
            </div>
            <div className="flex items-center justify-center gap-2 sm:gap-3 px-1 sm:px-4">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0B4EDB]/12 text-[#0B4EDB] flex items-center justify-center shrink-0">
                <Download className="w-5 h-5" />
              </div>
              <span className="text-[11px] sm:text-sm font-bold text-[#0E2547] leading-tight">
                PDF<br className="sm:hidden" /> Format
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Secure Checkout Modal */}
      {checkoutItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdf-checkout-title"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-[#DCE6F5] overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-[#0E2547] text-white flex items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#F7C948]">
                  Secure Checkout
                </div>
                <h3 id="pdf-checkout-title" className="font-heading font-bold text-base leading-snug line-clamp-2">
                  {checkoutTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeCheckout}
                aria-label="Close checkout"
                className="p-1.5 rounded-lg hover:bg-white/15 text-white shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto no-scrollbar space-y-4">
              {/* Order Summary */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F4F8FF] border border-[#DCE6F5]">
                <div className="min-w-0 pr-3">
                  <div className="text-xs font-bold text-[#0E2547]">
                    {checkoutItem.examBoard || 'ExamQuestHub'}{checkoutItem.year ? ` • ${checkoutItem.year}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {checkoutItem.fileSize || 'PDF Document'} • Full Lifetime Access
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xl font-extrabold text-[#15803D] bg-[#DCFCE7] px-3 py-1 rounded-xl tabular-nums">
                    {checkoutPrice === 0 ? 'Free' : `₹${checkoutPrice}`}
                  </div>
                </div>
              </div>

              {checkoutError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{checkoutError}</span>
                </div>
              )}

              {checkoutSuccess && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{checkoutSuccess}</span>
                </div>
              )}

              {checkoutUnlocked && checkoutSafeUrl ? (
                <div className="space-y-3 pt-1">
                  <p className="text-xs text-slate-600">
                    This material is unlocked on your account. Preview or download it anytime.
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {isFirestoreFileRef(checkoutSafeUrl) ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenMaterialDoc(checkoutSafeUrl, checkoutTitle, { download: false, key: 'modal_prev' })}
                          disabled={openingDocKey === 'modal_prev'}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#EEF4FF] hover:bg-[#DCE8FF] text-[#0B4EDB] text-xs font-bold disabled:opacity-60 cursor-pointer"
                        >
                          {openingDocKey === 'modal_prev' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
                          <span>Preview PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenMaterialDoc(checkoutSafeUrl, checkoutTitle, { download: true, key: 'modal_dl' })}
                          disabled={openingDocKey === 'modal_dl'}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                        >
                          {openingDocKey === 'modal_dl' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                          <span>{openingDocKey === 'modal_dl' ? 'Loading...' : 'Download PDF'}</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <a
                          href={checkoutSafeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#EEF4FF] hover:bg-[#DCE8FF] text-[#0B4EDB] text-xs font-bold"
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>Preview PDF</span>
                        </a>
                        <a
                          href={checkoutSafeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          download={`${checkoutTitle.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60)}.pdf`}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold"
                        >
                          <Download className="w-4 h-4" />
                          <span>Download PDF</span>
                        </a>
                      </>
                    )}
                  </div>
                </div>
              ) : !currentUser ? (
                <div className="space-y-3 text-center py-2">
                  <p className="text-xs text-slate-600">
                    Sign in with Google so your ₹{checkoutPrice} purchase stays linked to your account.
                  </p>
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={authBusy}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#0B4EDB] hover:bg-[#083EB3] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                  >
                    {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                    <span>Sign in with Google to Continue</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Option 1: Razorpay Online Checkout */}
                  {storeConfig.razorpayEnabled && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={handleRazorpayCheckout}
                        disabled={submitting}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#0B4EDB] hover:bg-[#083EB3] text-white text-xs font-bold disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        {submitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CreditCard className="w-4 h-4" />
                        )}
                        <span>Pay ₹{checkoutPrice} Securely (UPI / Card / NetBanking)</span>
                      </button>
                      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Verified server-side with instant unlock</span>
                      </div>
                    </div>
                  )}

                  {storeConfig.razorpayEnabled && storeConfig.upiEnabled && (
                    <div className="flex items-center gap-3 text-[11px] text-slate-400">
                      <div className="flex-1 h-px bg-slate-200" />
                      <span>OR PAY VIA DIRECT UPI</span>
                      <div className="flex-1 h-px bg-slate-200" />
                    </div>
                  )}

                  {/* Option 2: Direct UPI + Admin Verification */}
                  {storeConfig.upiEnabled && (
                    <form onSubmit={handleUpiSubmit} className="space-y-3 p-3.5 rounded-2xl bg-[#F4F8FF] border border-[#DCE6F5]">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#0E2547]">
                        <Smartphone className="w-4 h-4 text-[#0B4EDB]" />
                        <span>Pay ₹{checkoutPrice} via UPI &amp; Submit UTR</span>
                      </div>

                      <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-[#DCE6F5]">
                        <span className="text-xs font-mono font-bold text-[#0E2547] truncate">
                          {storeConfig.upiId}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F8FF] hover:bg-slate-100 text-[11px] font-bold text-slate-700 shrink-0 cursor-pointer"
                        >
                          {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>

                      {upiDeepLink && (
                        <a
                          href={upiDeepLink}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white hover:bg-blue-50 text-[#0B4EDB] border border-[#0B4EDB]/30 text-xs font-bold transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open UPI App (₹{checkoutPrice})</span>
                        </a>
                      )}

                      <div className="space-y-1.5">
                        <label htmlFor="upi-utr-input" className="block text-[11px] font-bold text-slate-700">
                          Enter 12-digit UPI UTR / Transaction ID *
                        </label>
                        <input
                          id="upi-utr-input"
                          type="text"
                          required
                          maxLength={60}
                          value={utrRef}
                          onChange={(e) => setUtrRef(e.target.value)}
                          placeholder="e.g. 432189765432"
                          className="w-full px-3 py-2 text-xs bg-white border border-[#DCE6F5] rounded-xl focus:outline-hidden focus:border-[#0B4EDB]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B4EDB] hover:bg-[#083EB3] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                      >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>Submit UTR for Admin Verification</span>
                      </button>

                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Status will show <strong>Pending Verification</strong> until the admin approves your payment reference.
                      </p>
                    </form>
                  )}

                  {/* Honest Unconfigured State */}
                  {!storeConfig.razorpayEnabled && !storeConfig.upiEnabled && (
                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2 text-xs text-amber-900">
                      <div className="flex items-center gap-2 font-bold">
                        <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
                        <span>Payment Gateway Setup Required</span>
                      </div>
                      <p className="leading-relaxed text-amber-800">
                        Online checkout is not active yet. To accept real ₹{checkoutPrice} payments, add{' '}
                        <code className="font-mono bg-white/80 px-1 py-0.5 rounded">RAZORPAY_KEY_ID</code> and{' '}
                        <code className="font-mono bg-white/80 px-1 py-0.5 rounded">RAZORPAY_KEY_SECRET</code> (or{' '}
                        <code className="font-mono bg-white/80 px-1 py-0.5 rounded">STORE_UPI_ID</code> for manual UPI verification) in <strong>Settings → Secrets</strong>.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
