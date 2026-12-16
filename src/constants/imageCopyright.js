/**
 * Canonical constants, validation rules, licence metadata, keyword generator,
 * and safe public image resolver for Current Affairs image copyright compliance.
 */

import { normalizeTopic } from './currentAffairs.js';
import { sanitizeExternalUrl, sanitizeMediaUrl } from '../utils/security.js';

export const IMAGE_TYPES = [
  'Actual Event Photograph',
  'Representational Image',
  'AI Generated Illustration',
  'Original Graphic',
  'Official Government Photograph',
  'No Image'
];

export const IMAGE_LICENSES = [
  'Public Domain',
  'CC0',
  'CC BY',
  'CC BY-SA',
  'CC BY-NC',
  'CC BY-ND',
  'Other Creative Commons',
  'Pexels Licence',
  'Unsplash Licence',
  'Pixabay Licence',
  'Government Reuse Permission',
  'Purchased Stock Licence',
  'Direct Permission',
  'Original Content',
  'Unknown'
];

export const IMAGE_AUDIT_STATUSES = [
  'Verified',
  'Unverified',
  'Needs Review',
  'Missing Source',
  'Missing Licence',
  'Replacement Required',
  'Broken Image',
  'No Image'
];

export const COMPLAINT_STATUSES = [
  'Pending',
  'Under Review',
  'Image Hidden',
  'Image Replaced',
  'Resolved'
];

export const LICENCE_METADATA = {
  'Public Domain': {
    requiresAttribution: false,
    commercialRestricted: false,
    noDerivatives: false,
    requiresExtraReview: false,
    defaultUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    summary: 'Free of known copyright restrictions worldwide.'
  },
  CC0: {
    requiresAttribution: false,
    commercialRestricted: false,
    noDerivatives: false,
    requiresExtraReview: false,
    defaultUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    summary: 'No rights reserved; dedicated to the public domain.'
  },
  'CC BY': {
    requiresAttribution: true,
    commercialRestricted: false,
    noDerivatives: false,
    requiresExtraReview: false,
    defaultUrl: 'https://creativecommons.org/licenses/by/4.0/',
    summary: 'Permits reuse & adaptation with mandatory author/source attribution.'
  },
  'CC BY-SA': {
    requiresAttribution: true,
    commercialRestricted: false,
    noDerivatives: false,
    requiresExtraReview: false,
    defaultUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    summary: 'Attribution required; adaptations must carry the same ShareAlike licence.'
  },
  'CC BY-NC': {
    requiresAttribution: true,
    commercialRestricted: true,
    noDerivatives: false,
    requiresExtraReview: true,
    defaultUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
    summary: 'Non-Commercial only. Verify website monetization/ads compatibility before approval.'
  },
  'CC BY-ND': {
    requiresAttribution: true,
    commercialRestricted: false,
    noDerivatives: true,
    requiresExtraReview: true,
    defaultUrl: 'https://creativecommons.org/licenses/by-nd/4.0/',
    summary: 'No Derivatives permitted. Do not crop, overlay, or modify the image.'
  },
  'Other Creative Commons': {
    requiresAttribution: true,
    commercialRestricted: true,
    noDerivatives: true,
    requiresExtraReview: true,
    defaultUrl: 'https://creativecommons.org/licenses/',
    summary: 'Inspect exact CC deed for NC/ND/SA conditions before approving.'
  },
  'Pexels Licence': {
    requiresAttribution: false,
    commercialRestricted: false,
    noDerivatives: false,
    requiresExtraReview: false,
    defaultUrl: 'https://www.pexels.com/license/',
    summary: 'Free to use with Pexels attribution recommended.'
  },
  'Unsplash Licence': {
    requiresAttribution: false,
    commercialRestricted: false,
    noDerivatives: false,
    requiresExtraReview: false,
    defaultUrl: 'https://unsplash.com/license',
    summary: 'Free commercial/non-commercial use; cannot resell standalone photo.'
  },
  'Pixabay Licence': {
    requiresAttribution: false,
    commercialRestricted: false,
    noDerivatives: false,
    requiresExtraReview: false,
    defaultUrl: 'https://pixabay.com/service/license-summary/',
    summary: 'Free under Pixabay Content Licence; check trademark/depicted person limits.'
  },
  'Government Reuse Permission': {
    requiresAttribution: true,
    commercialRestricted: false,
    noDerivatives: false,
    requiresExtraReview: false,
    defaultUrl: '',
    summary: 'Official government/PIB/ministry release with documented reuse notice (GODL/courtesy).'
  },
  'Purchased Stock Licence': {
    requiresAttribution: false,
    commercialRestricted: false,
    noDerivatives: false,
    requiresExtraReview: true,
    defaultUrl: '',
    summary: 'Paid licence; record invoice/licence ID in Permission Evidence.'
  },
  'Direct Permission': {
    requiresAttribution: true,
    commercialRestricted: false,
    noDerivatives: false,
    requiresExtraReview: true,
    defaultUrl: '',
    summary: 'Written permission from copyright owner; store reference in Permission Evidence.'
  },
  'Original Content': {
    requiresAttribution: false,
    commercialRestricted: false,
    noDerivatives: false,
    requiresExtraReview: false,
    defaultUrl: '',
    summary: 'Created in-house by ExamQuestHub editorial/design team.'
  },
  Unknown: {
    requiresAttribution: true,
    commercialRestricted: true,
    noDerivatives: true,
    requiresExtraReview: true,
    defaultUrl: '',
    summary: 'Rights unconfirmed. Cannot be verified or shown publicly.'
  }
};

export const COPYRIGHT_FRIENDLY_SOURCES = [
  {
    id: 'wikimedia',
    name: 'Wikimedia Commons',
    baseUrl: 'https://commons.wikimedia.org/',
    buildSearchUrl: (q) => `https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(q)}&title=Special:MediaSearch&type=image`,
    licenceNote: 'CC BY / CC BY-SA / Public Domain (check per file)'
  },
  {
    id: 'openverse',
    name: 'Openverse',
    baseUrl: 'https://openverse.org/',
    buildSearchUrl: (q) => `https://openverse.org/search/image?q=${encodeURIComponent(q)}`,
    licenceNote: 'CC & Public Domain search'
  },
  {
    id: 'pexels',
    name: 'Pexels',
    baseUrl: 'https://www.pexels.com/',
    buildSearchUrl: (q) => `https://www.pexels.com/search/${encodeURIComponent(q)}/`,
    licenceNote: 'Pexels Licence (free reuse)'
  },
  {
    id: 'unsplash',
    name: 'Unsplash',
    baseUrl: 'https://unsplash.com/',
    buildSearchUrl: (q) => `https://unsplash.com/s/photos/${encodeURIComponent(q)}`,
    licenceNote: 'Unsplash Licence'
  },
  {
    id: 'pixabay',
    name: 'Pixabay',
    baseUrl: 'https://pixabay.com/',
    buildSearchUrl: (q) => `https://pixabay.com/images/search/${encodeURIComponent(q)}/`,
    licenceNote: 'Pixabay Content Licence'
  },
  {
    id: 'pib',
    name: 'PIB India',
    baseUrl: 'https://pib.gov.in/',
    buildSearchUrl: (q) => `https://pib.gov.in/indexd.aspx?reg=3&lang=1&search=${encodeURIComponent(q)}`,
    licenceNote: 'Official Govt Release (verify reuse & attribution)'
  }
];

export const REVERSE_IMAGE_SEARCH_ENGINES = [
  {
    id: 'google-lens',
    name: 'Google Lens',
    url: 'https://lens.google.com/',
    buildUrl: (imgUrl) =>
      imgUrl && /^https?:\/\//i.test(imgUrl)
        ? `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(imgUrl)}`
        : 'https://lens.google.com/'
  },
  {
    id: 'tineye',
    name: 'TinEye',
    url: 'https://tineye.com/',
    buildUrl: (imgUrl) =>
      imgUrl && /^https?:\/\//i.test(imgUrl)
        ? `https://tineye.com/search?url=${encodeURIComponent(imgUrl)}`
        : 'https://tineye.com/'
  }
];

export const TOPIC_FALLBACK_ILLUSTRATIONS = {
  'National Affairs': '/assets/topics/national-affairs.svg',
  'International Affairs': '/assets/topics/international-affairs.svg',
  'Science and Technology': '/assets/topics/science-technology.svg',
  Defence: '/assets/topics/defence.svg',
  Economy: '/assets/topics/economy.svg',
  Banking: '/assets/topics/banking.svg',
  Sports: '/assets/topics/sports.svg',
  'Awards and Honours': '/assets/topics/awards-honours.svg',
  Appointments: '/assets/topics/appointments.svg',
  'Important Days': '/assets/topics/important-days.svg',
  Environment: '/assets/topics/environment.svg',
  'Government Schemes': '/assets/topics/government-schemes.svg',
  'Andhra Pradesh current affairs': '/assets/topics/andhra-pradesh.svg',
  'Telangana current affairs': '/assets/topics/telangana.svg'
};

export function getFallbackTopicIllustration(topic) {
  const canonical = normalizeTopic(topic);
  return (
    TOPIC_FALLBACK_ILLUSTRATIONS[topic] ||
    TOPIC_FALLBACK_ILLUSTRATIONS[canonical] ||
    '/assets/topics/national-affairs.svg'
  );
}

export function isLocalFallbackIllustrationUrl(url) {
  const cleaned = String(url || '').trim();
  return cleaned.startsWith('/assets/topics/') && cleaned.endsWith('.svg');
}

export const VERIFICATION_CHECKLIST_ITEMS = [
  {
    key: 'originalSourceIdentified',
    label: 'The original image source webpage and creator have been identified.'
  },
  {
    key: 'copyrightOwnerChecked',
    label: 'The copyright owner or applicable public-domain/government ownership has been checked.'
  },
  {
    key: 'licencePermitsUsage',
    label: 'The selected licence permits display on the ExamQuestHub website and mobile app.'
  },
  {
    key: 'commercialRestrictionsReviewed',
    label: 'Commercial / Non-Commercial (NC) restrictions have been reviewed against site monetization.'
  },
  {
    key: 'modificationRestrictionsReviewed',
    label: 'Modification / No-Derivatives (ND) and ShareAlike (SA) restrictions have been checked.'
  },
  {
    key: 'attributionIncluded',
    label: 'Required photographer/creator and licence attribution text is included accurately.'
  },
  {
    key: 'permissionEvidenceRecorded',
    label: 'Permission evidence URL, licence deed URL, or documentation is recorded.'
  }
];

export const EMPTY_VERIFICATION_CHECKS = {
  originalSourceIdentified: false,
  copyrightOwnerChecked: false,
  licencePermitsUsage: false,
  commercialRestrictionsReviewed: false,
  modificationRestrictionsReviewed: false,
  attributionIncluded: false,
  permissionEvidenceRecorded: false
};

export function getVerificationBlockers(article, auditRecord = {}, checks = {}) {
  const blockers = [];
  const imageType = String(article?.imageType || '').trim();
  const licence = String(article?.imageLicense || '').trim();
  const licenceMeta = LICENCE_METADATA[licence] || null;
  const imageUrl = String(article?.imageUrl || '').trim();
  const isOriginalInHouse =
    imageType === 'Original Graphic' || imageType === 'AI Generated Illustration';

  if (imageType === 'No Image' || !imageUrl) {
    blockers.push('Attach a valid image or switch away from "No Image" before verifying.');
  }
  if (!imageType || !IMAGE_TYPES.includes(imageType)) {
    blockers.push('Select a supported Image Type.');
  }
  if (!licence || !IMAGE_LICENSES.includes(licence) || licence === 'Unknown') {
    blockers.push('Select a known copyright licence (Unknown cannot be verified).');
  }

  if (!isOriginalInHouse) {
    if (!String(article?.imageSourceName || '').trim()) {
      blockers.push('Enter the Image Source Name (do not default blindly to the article source).');
    }
    if (!sanitizeExternalUrl(article?.imageSourceUrl || '', '') && !isLocalFallbackIllustrationUrl(imageUrl)) {
      blockers.push('Enter a valid Original Image Webpage URL (https://...).');
    }
    if (!String(article?.imageCopyrightOwner || article?.imageAuthor || '').trim()) {
      blockers.push('Enter Photographer/Author or Copyright Owner.');
    }
  }

  if (licenceMeta?.requiresAttribution && !String(article?.imageCredit || '').trim()) {
    blockers.push(`Selected licence (${licence}) requires Image Attribution text.`);
  }

  if (
    (licence === 'Purchased Stock Licence' || licence === 'Direct Permission' || licence === 'Government Reuse Permission') &&
    !String(auditRecord?.imagePermissionEvidence || '').trim() &&
    !sanitizeExternalUrl(article?.imageLicenseUrl || '', '')
  ) {
    blockers.push(`${licence} requires Permission Evidence or a Licence URL.`);
  }

  if (licenceMeta?.noDerivatives && String(article?.imageModificationDetails || '').trim()) {
    blockers.push(`${licence} forbids modifications (No Derivatives). Use an unmodified image or choose another photo.`);
  }

  if (
    article?.imageSourceUrl &&
    article?.sourceUrl &&
    article.imageSourceUrl.trim() === article.sourceUrl.trim() &&
    article?.imageSourceName &&
    article?.sourceName &&
    article.imageSourceName.trim() === article.sourceName.trim() &&
    imageType !== 'Official Government Photograph' &&
    !String(auditRecord?.imagePermissionEvidence || '').trim()
  ) {
    blockers.push('Image source matches article source identically; confirm image ownership or record Permission Evidence.');
  }

  const missingChecks = VERIFICATION_CHECKLIST_ITEMS.filter((item) => !checks?.[item.key]);
  if (missingChecks.length > 0) {
    blockers.push(`Complete all ${VERIFICATION_CHECKLIST_ITEMS.length} copyright confirmation checks (${missingChecks.length} remaining).`);
  }

  return blockers;
}

export function formatImageCreditLabel(article) {
  if (!article) return '';
  const explicitCredit = String(article.imageCredit || '').trim();
  if (explicitCredit) return explicitCredit;

  const type = String(article.imageType || '').trim();
  if (type === 'AI Generated Illustration') {
    return article.imageAuthor ? `Illustration: ${article.imageAuthor}` : 'Illustration: ExamQuestHub AI';
  }
  if (type === 'Original Graphic') {
    return article.imageAuthor ? `Graphic: ${article.imageAuthor}` : 'Graphic: ExamQuestHub';
  }
  const creator = String(article.imageAuthor || article.imageCopyrightOwner || '').trim();
  const source = String(article.imageSourceName || '').trim();
  if (creator && source && creator.toLowerCase() !== source.toLowerCase()) {
    return `Photo: ${creator} / ${source}`;
  }
  if (creator) return `Photo: ${creator}`;
  if (source) return `Photo: ${source}`;
  return '';
}

export function getImageTypeBadgeLabel(article) {
  const type = String(article?.imageType || '').trim();
  if (type === 'Representational Image') return 'Representational Image';
  if (type === 'AI Generated Illustration') return 'AI Illustration';
  if (type === 'Original Graphic') return 'Original Graphic';
  if (type === 'Official Government Photograph') return 'Official Release Photo';
  if (type === 'Actual Event Photograph') return 'Event Photograph';
  return '';
}

/**
 * Resolves the safe public image for News Reels, Classic View, Cards, Article Detail, and SEO.
 * NEVER exposes unverified external image URLs publicly and NEVER attributes article sources as image sources.
 */
export function resolvePublicArticleImage(article) {
  const topic = article?.topic || 'National Affairs';
  const fallbackUrl = getFallbackTopicIllustration(topic);
  if (!article) {
    return {
      displayUrl: fallbackUrl,
      isFallback: true,
      hasVerifiedImage: false,
      badgeLabel: 'Topic Illustration',
      creditLabel: ''
    };
  }

  const rawSafeUrl = sanitizeMediaUrl(article.imageUrl, '');
  const isLocalAsset = isLocalFallbackIllustrationUrl(rawSafeUrl) || (rawSafeUrl.startsWith('/assets/') && !rawSafeUrl.startsWith('//'));
  const isVerified = article.imageRightsVerified === true && article.imageAuditStatus === 'Verified';
  const hiddenByStatus =
    article.imageType === 'No Image' ||
    article.imageAuditStatus === 'Broken Image' ||
    article.imageAuditStatus === 'Replacement Required' ||
    article.imageAuditStatus === 'No Image';

  if (hiddenByStatus || !rawSafeUrl) {
    return {
      displayUrl: fallbackUrl,
      isFallback: true,
      hasVerifiedImage: false,
      badgeLabel: 'Representational Illustration',
      creditLabel: ''
    };
  }

  if (isVerified || isLocalAsset) {
    const creditLabel = isLocalFallbackIllustrationUrl(rawSafeUrl) && !isVerified
      ? ''
      : formatImageCreditLabel(article);
    return {
      displayUrl: rawSafeUrl,
      isFallback: isLocalFallbackIllustrationUrl(rawSafeUrl),
      hasVerifiedImage: isVerified,
      badgeLabel: getImageTypeBadgeLabel(article),
      creditLabel
    };
  }

  // Legacy or unverified external image URL: hide publicly and substitute safe topic SVG
  return {
    displayUrl: fallbackUrl,
    isFallback: true,
    hasVerifiedImage: false,
    badgeLabel: 'Representational Illustration',
    creditLabel: ''
  };
}

/**
 * Generates clean, copyright-friendly search keywords from article headline + topic.
 */
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'by', 'with',
  'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'has', 'have',
  'had', 'new', 'india', 'indian', 'union', 'cabinet', 'approves', 'launches',
  'announces', 'conducts', 'concludes', 'held', 'marks', 'report', 'index', 'scheme',
  'yojana', 'pradhan', 'mantri', 'current', 'affairs', '2024', '2025', '2026', '2027'
]);

const TOPIC_KEYWORD_SEEDS = {
  'National Affairs': ['New Delhi government building', 'Indian parliament', 'public infrastructure'],
  'International Affairs': ['diplomatic summit flags', 'international conference', 'world map globe'],
  'Science and Technology': ['space rocket launch', 'satellite technology lab', 'scientific research'],
  Defence: ['naval ship ocean', 'defence aviation aircraft', 'military parade'],
  Economy: ['cargo container port', 'industrial manufacturing', 'indian economy trade'],
  Banking: ['central bank building', 'financial district skyline', 'digital banking'],
  Sports: ['athletics stadium track', 'sports championship medal', 'badminton cricket'],
  'Awards and Honours': ['golden trophy award', 'ceremony stage', 'laurel honour'],
  Appointments: ['conference podium microphone', 'official boardroom', 'formal portrait'],
  'Important Days': ['calendar commemoration', 'awareness ribbon', 'heritage monument'],
  Environment: ['solar wind renewable energy', 'tropical forest river', 'wildlife conservation'],
  'Government Schemes': ['rural agriculture village solar', 'public healthcare school', 'digital india'],
  'Andhra Pradesh current affairs': ['Visakhapatnam port coast', 'irrigation dam canal', 'Andhra Pradesh'],
  'Telangana current affairs': ['Hyderabad Charminar skyline', 'IT hub building', 'irrigation project']
};

export function generateImageSearchKeywords(article) {
  const rawHeadline = typeof article?.headline === 'object'
    ? (article.headline?.en || article.headline?.te || '')
    : (article?.headline || '');
  const topic = normalizeTopic(article?.topic || 'National Affairs');
  const tokens = String(rawHeadline || '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w.toLowerCase()));

  const suggestions = new Set();
  if (tokens.length >= 2) {
    suggestions.add(tokens.slice(0, 3).join(' '));
  }
  if (tokens.length >= 3) {
    suggestions.add(tokens.slice(1, 4).join(' '));
  }
  if (tokens.length === 1) {
    suggestions.add(tokens[0]);
  }
  const seeds = TOPIC_KEYWORD_SEEDS[topic] || TOPIC_KEYWORD_SEEDS['National Affairs'];
  seeds.forEach((s) => suggestions.add(s));
  return Array.from(suggestions).slice(0, 5);
}

/**
 * Classifies an article's image metadata into canonical audit statuses without
 * scraping external copyrighted news sites or auto-approving by domain.
 */
export function evaluateImageAuditMetadata(article, { duplicateUrlSet = new Set(), brokenUrlSet = new Set() } = {}) {
  const issues = [];
  const rawImageUrl = String(article?.imageUrl || '').trim();
  const safeImageUrl = sanitizeMediaUrl(rawImageUrl, '');
  const imageType = String(article?.imageType || '').trim();
  const sourceName = String(article?.imageSourceName || article?.imageSource || '').trim();
  const sourceUrl = String(article?.imageSourceUrl || '').trim();
  const owner = String(article?.imageCopyrightOwner || article?.imageAuthor || '').trim();
  const licence = String(article?.imageLicense || '').trim();
  const credit = String(article?.imageCredit || '').trim();
  const articleSourceUrl = String(article?.sourceUrl || '').trim();
  const articleSourceName = String(article?.sourceName || '').trim();

  if (imageType === 'No Image' || !rawImageUrl) {
    issues.push('No image attached');
    return { status: 'No Image', issues };
  }

  if (!safeImageUrl) {
    issues.push('Invalid or unsafe image URL');
    return { status: 'Broken Image', issues };
  }

  if (brokenUrlSet.has(rawImageUrl)) {
    issues.push('Image failed to load / broken URL');
    return { status: 'Broken Image', issues };
  }

  const isLocalFallback = isLocalFallbackIllustrationUrl(rawImageUrl);
  const isOriginalInHouse =
    imageType === 'Original Graphic' || imageType === 'AI Generated Illustration';

  // Detect article-source erroneously copied as image-source
  if (
    !isLocalFallback &&
    imageType !== 'Official Government Photograph' &&
    ((sourceName && articleSourceName && sourceName.toLowerCase() === articleSourceName.toLowerCase()) ||
      (sourceUrl && articleSourceUrl && sourceUrl.toLowerCase() === articleSourceUrl.toLowerCase()))
  ) {
    issues.push('Image source matches article source — verify actual image provenance');
  }

  // Flag suspicious stock URLs lacking licence/verification or known legacy placeholders
  if (!isLocalFallback && rawImageUrl.includes('images.unsplash.com') && article?.imageRightsVerified !== true) {
    issues.push('Unverified stock image URL requires provenance verification or replacement');
  }

  if (duplicateUrlSet.has(rawImageUrl) && !isLocalFallback) {
    issues.push('Duplicate image URL shared across multiple articles');
  }

  if (!sourceName && !sourceUrl && !isOriginalInHouse && !isLocalFallback) {
    issues.push('Missing image source name & webpage URL');
  } else if (!sourceName && !isOriginalInHouse && !isLocalFallback) {
    issues.push('Missing image source name');
  } else if (!sourceUrl && !isOriginalInHouse && !isLocalFallback) {
    issues.push('Missing original image webpage URL');
  }

  if (!owner && !isOriginalInHouse && !isLocalFallback) {
    issues.push('Missing photographer / copyright owner');
  }

  if (!licence || licence === 'Unknown' || !IMAGE_LICENSES.includes(licence)) {
    issues.push('Missing or unknown copyright licence');
  }

  if (licence && LICENCE_METADATA[licence]?.requiresAttribution && !credit) {
    issues.push('Missing required image attribution credit');
  }

  if (article?.imageRightsVerified !== true) {
    issues.push('Missing admin copyright verification record');
  }

  // Determine highest-priority canonical audit status
  if (article?.imageAuditStatus === 'Replacement Required') {
    return { status: 'Replacement Required', issues };
  }
  if (!sourceName && !sourceUrl && !isOriginalInHouse && !isLocalFallback) {
    return { status: 'Missing Source', issues };
  }
  if (!licence || licence === 'Unknown') {
    return { status: 'Missing Licence', issues };
  }
  if (article?.imageAuditStatus === 'Needs Review') {
    return { status: 'Needs Review', issues };
  }
  if (issues.length === 0 && article?.imageRightsVerified === true) {
    return { status: 'Verified', issues: [] };
  }
  if (issues.some((m) => m.includes('matches article source') || m.includes('Duplicate'))) {
    return { status: 'Needs Review', issues };
  }
  return { status: 'Unverified', issues };
}

export function normalizeCurrentAffairCopyrightFields(raw = {}) {
  const cleanType = IMAGE_TYPES.includes(raw.imageType) ? raw.imageType : '';
  const cleanLicense = IMAGE_LICENSES.includes(raw.imageLicense) ? raw.imageLicense : '';
  const cleanAuditStatus = IMAGE_AUDIT_STATUSES.includes(raw.imageAuditStatus)
    ? raw.imageAuditStatus
    : 'Unverified';

  return {
    imageUrl: sanitizeMediaUrl(raw.imageUrl, ''),
    imageSourceName: String(raw.imageSourceName || raw.imageSource || '').trim().slice(0, 200),
    imageSourceUrl: sanitizeExternalUrl(raw.imageSourceUrl, ''),
    imageAuthor: String(raw.imageAuthor || '').trim().slice(0, 200),
    imageCopyrightOwner: String(raw.imageCopyrightOwner || '').trim().slice(0, 200),
    imageLicense: cleanLicense,
    imageLicenseUrl: sanitizeExternalUrl(raw.imageLicenseUrl, ''),
    imageCredit: String(raw.imageCredit || '').trim().slice(0, 240),
    imageType: cleanType,
    imageRightsVerified: raw.imageRightsVerified === true,
    imageAuditStatus: cleanAuditStatus,
    imageVerifiedAt: raw.imageVerifiedAt || null,
    imageVerifiedBy: String(raw.imageVerifiedBy || '').trim().slice(0, 160),
    imageModificationDetails: String(raw.imageModificationDetails || '').trim().slice(0, 500),
    imageLastReviewedAt: raw.imageLastReviewedAt || null
  };
}

/**
 * Pure statistics calculator driven strictly by real database records.
 */
export function computeAuditStatistics(articles = [], auditRecordsMap = new Map()) {
  const list = Array.isArray(articles) ? articles : [];
  let articlesWithImages = 0;
  let verifiedImages = 0;
  let unverifiedImages = 0;
  let missingImageSources = 0;
  let missingImageLicences = 0;
  let missingPhotographerCredits = 0;
  let imagesRequiringReplacement = 0;
  let brokenImageUrls = 0;
  let aiGeneratedIllustrations = 0;
  let articlesWithoutImages = 0;
  let reviewedCount = 0;

  for (const art of list) {
    const rec = auditRecordsMap.get(art.id) || {};
    const effectiveImg = String(art.imageUrl || '').trim();
    const hasLegacy = Boolean(String(rec.legacyUnverifiedImageUrl || '').trim());
    const hasImage = Boolean(effectiveImg) && art.imageType !== 'No Image';

    if (hasImage || hasLegacy) {
      articlesWithImages += 1;
    } else {
      articlesWithoutImages += 1;
    }

    if (art.imageType === 'AI Generated Illustration') {
      aiGeneratedIllustrations += 1;
    }

    const status = String(art.imageAuditStatus || '').trim();
    if (art.imageRightsVerified === true && status === 'Verified') {
      verifiedImages += 1;
    } else if (hasImage || hasLegacy) {
      unverifiedImages += 1;
    }

    if (art.imageLastReviewedAt || art.imageVerifiedAt) {
      reviewedCount += 1;
    }

    if (hasImage && !isLocalFallbackIllustrationUrl(effectiveImg)) {
      const isInHouse = art.imageType === 'Original Graphic' || art.imageType === 'AI Generated Illustration';
      if (!isInHouse && !String(art.imageSourceName || '').trim() && !String(art.imageSourceUrl || '').trim()) {
        missingImageSources += 1;
      }
      if (!String(art.imageLicense || '').trim() || art.imageLicense === 'Unknown') {
        missingImageLicences += 1;
      }
      if (!isInHouse && !String(art.imageAuthor || '').trim() && !String(art.imageCopyrightOwner || '').trim() && !String(art.imageCredit || '').trim()) {
        missingPhotographerCredits += 1;
      }
    }

    if (
      status === 'Replacement Required' ||
      status === 'Needs Review' ||
      hasLegacy
    ) {
      imagesRequiringReplacement += 1;
    }
    if (status === 'Broken Image') {
      brokenImageUrls += 1;
    }
  }

  const totalArticles = list.length;
  const reviewedPercentage = totalArticles > 0 ? Math.round((reviewedCount / totalArticles) * 100) : 0;

  return {
    totalArticles,
    articlesWithImages,
    verifiedImages,
    unverifiedImages,
    missingImageSources,
    missingImageLicences,
    missingPhotographerCredits,
    imagesRequiringReplacement,
    brokenImageUrls,
    aiGeneratedIllustrations,
    articlesWithoutImages,
    reviewedCount,
    reviewedPercentage
  };
}

/**
 * Duplicate image detection across current affairs articles (exact URL & optional content hash).
 */
export function findDuplicateImages(articles = [], auditRecordsMap = new Map()) {
  const byUrl = new Map();
  const byHash = new Map();

  for (const art of articles) {
    const rec = auditRecordsMap.get(art.id);
    const candidateUrl = String(art.imageUrl || rec?.legacyUnverifiedImageUrl || '').trim();
    if (candidateUrl && !isLocalFallbackIllustrationUrl(candidateUrl)) {
      if (!byUrl.has(candidateUrl)) byUrl.set(candidateUrl, []);
      byUrl.get(candidateUrl).push(art);
    }

    const hash = String(rec?.imageContentHash || '').trim();
    if (hash) {
      if (!byHash.has(hash)) byHash.set(hash, []);
      byHash.get(hash).push(art);
    }
  }

  const groups = [];
  byUrl.forEach((groupArticles, url) => {
    if (groupArticles.length > 1) {
      groups.push({
        key: `url:${url}`,
        matchType: 'Exact Image URL',
        value: url,
        count: groupArticles.length,
        articles: groupArticles
      });
    }
  });

  byHash.forEach((groupArticles, hash) => {
    if (groupArticles.length > 1) {
      groups.push({
        key: `hash:${hash}`,
        matchType: 'Image Content Hash',
        value: hash,
        count: groupArticles.length,
        articles: groupArticles
      });
    }
  });

  return groups.sort((a, b) => b.count - a.count);
}

/**
 * Inspects current database articles for legacy unverified URLs / missing copyright schema fields.
 * Read-only dry run before running resumable migration.
 */
export function inspectMigrationDryRun(articles = [], existingAuditMap = new Map()) {
  const candidates = [];
  let alreadyCompliantCount = 0;
  let legacyExternalImagesToQuarantine = 0;
  let missingMetadataFieldsCount = 0;

  for (const art of articles) {
    const rec = existingAuditMap.get(art.id) || {};
    const img = String(art.imageUrl || '').trim();
    const isVerified = art.imageRightsVerified === true && art.imageAuditStatus === 'Verified';
    const hasSchemaFields =
      typeof art.imageAuditStatus === 'string' &&
      typeof art.imageRightsVerified === 'boolean' &&
      typeof art.imageLicense === 'string';

    const needsQuarantine =
      Boolean(img) &&
      !isLocalFallbackIllustrationUrl(img) &&
      !isVerified;

    if (needsQuarantine) {
      legacyExternalImagesToQuarantine += 1;
      candidates.push({ id: art.id, reason: 'Unverified external image will be moved to admin-only audit record and hidden publicly' });
    } else if (!hasSchemaFields) {
      missingMetadataFieldsCount += 1;
      candidates.push({ id: art.id, reason: 'Add missing copyright & audit status fields' });
    } else if (rec.legacyUnverifiedImageUrl || isVerified || art.imageAuditStatus) {
      alreadyCompliantCount += 1;
    }
  }

  return {
    totalArticles: articles.length,
    alreadyCompliantCount,
    legacyExternalImagesToQuarantine,
    missingMetadataFieldsCount,
    articlesToUpdate: candidates.length,
    estimatedWrites: candidates.length * 3,
    sampleChanges: candidates.slice(0, 8)
  };
}
