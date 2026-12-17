/**
 * ExamQuestHub — Current Affairs Image Origin & Source Extraction Utilities
 *
 * Pure JS (Node + browser compatible). Strictly resolves where an IMAGE was obtained
 * (from explicit `imageSource`, `imageCredit`, `imageOriginUrl`, pasted HTML `<img src>`,
 * or any external HTTP(S) `imageUrl`), formatted cleanly like publisher brand labels
 * (e.g. `indianexpress`, `thehindu`, `pib`, `ndtv`, `wikimedia`, `unsplash`), and NEVER
 * falls back to the Current Affairs article source (`sourceUrl` / `sourceName`).
 */

import { sanitizeExternalUrl, sanitizeMediaUrl } from './security.js';

const HOST_BRAND_ALIASES = [
  ['indianexpress', 'indianexpress'],
  ['thgim', 'thehindu'],
  ['thehindu', 'thehindu'],
  ['pib.gov', 'pib'],
  ['ndtvprofit', 'ndtvprofit'],
  ['ndtv', 'ndtv'],
  ['toiimg', 'timesofindia'],
  ['timesofindia', 'timesofindia'],
  ['economictimes', 'economictimes'],
  ['etimg', 'economictimes'],
  ['indiatimes', 'timesofindia'],
  ['hindustantimes', 'hindustantimes'],
  ['livemint', 'livemint'],
  ['indiatoday', 'indiatoday'],
  ['businesstoday', 'businesstoday'],
  ['aajtak', 'aajtak'],
  ['tosshub', 'indiatoday'],
  ['nw18', 'news18'],
  ['news18', 'news18'],
  ['deccanherald', 'deccanherald'],
  ['financialexpress', 'financialexpress'],
  ['business-standard', 'business-standard'],
  ['theprint', 'theprint'],
  ['thewire', 'thewire'],
  ['thequint', 'thequint'],
  ['scroll.in', 'scroll'],
  ['tribuneindia', 'tribuneindia'],
  ['aniportalimages', 'ani'],
  ['aninews', 'ani'],
  ['ptinews', 'pti'],
  ['moneycontrol', 'moneycontrol'],
  ['firstpost', 'firstpost'],
  ['abplive', 'abplive'],
  ['zeebiz', 'zeebiz'],
  ['zeenews', 'zeenews'],
  ['indiatvnews', 'indiatv'],
  ['timesnownews', 'timesnownews'],
  ['tnn.in', 'timesnownews'],
  ['cnbctv18', 'cnbctv18'],
  ['latestly', 'latestly'],
  ['mid-day', 'mid-day'],
  ['telegraphindia', 'telegraphindia'],
  ['republicworld', 'republicworld'],
  ['theweek', 'theweek'],
  ['oneindia', 'oneindia'],
  ['jagranjosh', 'jagranjosh'],
  ['jagran', 'jagran'],
  ['livelaw', 'livelaw'],
  ['barandbench', 'barandbench'],
  ['prsindia', 'prsindia'],
  ['sansadtv', 'sansadtv'],
  ['ddnews', 'ddnews'],
  ['newsonair', 'newsonair'],
  ['eenadu', 'eenadu'],
  ['sakshi', 'sakshi'],
  ['andhrajyothy', 'andhrajyothy'],
  ['telanganatoday', 'telanganatoday'],
  ['namasthetelangaana', 'namasthetelangaana'],
  ['hansindia', 'thehansindia'],
  ['siasat', 'siasat'],
  ['wikimedia', 'wikimedia'],
  ['wikipedia', 'wikipedia'],
  ['unsplash', 'unsplash'],
  ['pexels', 'pexels'],
  ['pixabay', 'pixabay'],
  ['bbci.', 'bbc'],
  ['bbc.', 'bbc'],
  ['reuters', 'reuters'],
  ['apnews', 'apnews'],
  ['aljazeera', 'aljazeera'],
  ['cnn.', 'cnn'],
  ['nytimes', 'nytimes'],
  ['nyt.com', 'nytimes'],
  ['theguardian', 'theguardian'],
  ['guim.co.uk', 'theguardian'],
  ['bloomberg', 'bloomberg'],
  ['bwbx.io', 'bloomberg'],
  ['forbes', 'forbes'],
  ['isro.gov', 'isro'],
  ['drdo.gov', 'drdo'],
  ['rbi.org', 'rbi'],
  ['nasa.gov', 'nasa'],
  ['mod.gov', 'mod'],
  ['mea.gov', 'mea'],
  ['ytimg', 'youtube'],
  ['twimg', 'x'],
  ['fbcdn', 'facebook'],
  ['cdninstagram', 'instagram'],
  ['licdn', 'linkedin'],
  ['blogger.googleusercontent', 'blogger']
];

const MULTI_TENANT_PATH_CDNS = [
  'assettype.com',
  'arcpublishing.com',
  'tosshub.com'
];

function isSearchThumbnailProxyHost(host) {
  const h = String(host || '').toLowerCase();
  return (
    h.includes('gstatic.com') ||
    h.includes('firebasestorage.googleapis.com') ||
    h === 'googleusercontent.com' ||
    /^lh\d+\.googleusercontent\.com$/.test(h)
  );
}

/**
 * Normalizes protocol-relative (`//...`) or Google relative (`/imgres?...`, `/url?...`) URLs.
 */
function normalizeCandidateUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//') && !trimmed.startsWith('///')) {
    return `https:${trimmed}`;
  }
  if (/^\/(?:imgres|url)\?/i.test(trimmed)) {
    return `https://www.google.com${trimmed}`;
  }
  return trimmed;
}

/**
 * Checks if a multi-tenant CDN path (e.g. `media.assettype.com/deccanherald/...`) encodes the publisher.
 */
function extractBrandFromMultiTenantCdn(parsed) {
  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  const isMultiTenant = MULTI_TENANT_PATH_CDNS.some((cdn) => host.includes(cdn));
  if (!isMultiTenant) return '';

  const segments = parsed.pathname
    .split('/')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  for (const seg of segments.slice(0, 3)) {
    if (!seg || /^(?:images?|media|cdn|assets|prod|public|uploads?)$/.test(seg)) continue;
    for (const [needle, brand] of HOST_BRAND_ALIASES) {
      if (seg.includes(needle)) return brand;
    }
    if (/^[a-z][a-z0-9-]{2,24}$/.test(seg)) {
      return seg;
    }
  }
  return '';
}

/**
 * Formats a hostname or URL-derived source into a clean publisher label
 * matching the Reels badge style (e.g. `images.indianexpress.com` -> `indianexpress`).
 * Preserves custom human-written labels containing spaces unchanged.
 */
export function formatImageSourceLabel(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';

  // Custom manually-entered labels (e.g. "ISRO Official", "PIB Photo")
  if (/\s/.test(value)) return value;

  const normalized = normalizeCandidateUrl(value);
  let host = normalized.toLowerCase();
  if (host.startsWith('http://') || host.startsWith('https://')) {
    const unwrapped = unwrapImageRedirectUrl(normalized);
    const targetUrl = unwrapped.imageUrl || unwrapped.pageRefUrl || normalized;
    try {
      const parsed = new URL(targetUrl);
      const multiBrand = extractBrandFromMultiTenantCdn(parsed);
      if (multiBrand) return multiBrand;
    } catch {
      // ignore parse fallback
    }
    host = extractDomainFromUrl(targetUrl);
  }
  host = host.replace(/^www\./i, '');
  if (!host) return '';

  if (isSearchThumbnailProxyHost(host)) return '';

  // Handle AMP Project CDN subdomain encoding: e.g. `indianexpress-com.cdn.ampproject.org`
  const ampMatch = host.match(/^([a-z0-9-]+?)-(?:com|in|org|net|co-in|gov-in)\.cdn\.ampproject\.org$/i);
  if (ampMatch) {
    const decoded = ampMatch[1].replace(/^www-/, '').replace(/-/g, '');
    for (const [needle, brand] of HOST_BRAND_ALIASES) {
      if (decoded.includes(needle.replace(/[^a-z0-9]/g, ''))) return brand;
    }
    if (decoded) return decoded;
  }

  for (const [needle, brand] of HOST_BRAND_ALIASES) {
    if (host.includes(needle)) return brand;
  }

  // Only strip subdomains/TLD if this looks like a hostname
  if (!host.includes('.')) return value;

  const strippedPrefix = host.replace(
    /^(?:www|images?|img|static|staticimg|cdn|media|assets|photo|photos|cms|i|m)\./i,
    ''
  );
  const withoutTld = strippedPrefix.replace(
    /\.(?:co\.in|co\.uk|gov\.in|nic\.in|org\.in|ac\.in|com\.au|com|in|org|net|io|info|tv|news)$/i,
    ''
  );
  const parts = withoutTld.split('.').filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : strippedPrefix;
}

/**
 * Unwraps common image search proxy and CDN URLs (Google Images `imgres?imgurl=...`,
 * Bing `mediaurl=...`, DuckDuckGo `iu/?u=...`, WordPress Photon `i0.wp.com/...`,
 * Next.js `/_next/image?url=...`, Cloudflare `/cdn-cgi/image/...`, AMP `/i/s/...`)
 * into `{ imageUrl, pageRefUrl }`.
 */
export function unwrapImageRedirectUrl(rawUrl) {
  const normalized = normalizeCandidateUrl(rawUrl);
  const cleaned = sanitizeExternalUrl(normalized, '');
  if (!cleaned) return { imageUrl: '', pageRefUrl: '' };

  try {
    const parsed = new URL(cleaned);
    const host = parsed.hostname.toLowerCase();

    // Google Images /imgres?imgurl=...&imgrefurl=...
    if (host.includes('google.') && parsed.pathname.includes('/imgres')) {
      const innerImg = sanitizeMediaUrl(normalizeCandidateUrl(parsed.searchParams.get('imgurl') || ''), '');
      const refPage = sanitizeExternalUrl(normalizeCandidateUrl(parsed.searchParams.get('imgrefurl') || ''), '');
      if (innerImg) {
        return { imageUrl: innerImg, pageRefUrl: refPage };
      }
      if (refPage) {
        return { imageUrl: '', pageRefUrl: refPage };
      }
    }

    // Google /url?url=... or /url?q=...
    if (host.includes('google.') && parsed.pathname === '/url') {
      const target = sanitizeExternalUrl(
        normalizeCandidateUrl(parsed.searchParams.get('url') || parsed.searchParams.get('q') || ''),
        ''
      );
      if (target) return { imageUrl: '', pageRefUrl: target };
    }

    // Bing Images mediaurl=...
    if (host.includes('bing.com') && parsed.searchParams.get('mediaurl')) {
      const innerImg = sanitizeMediaUrl(normalizeCandidateUrl(parsed.searchParams.get('mediaurl') || ''), '');
      const refPage = sanitizeExternalUrl(normalizeCandidateUrl(parsed.searchParams.get('r') || ''), '');
      if (innerImg) {
        return { imageUrl: innerImg, pageRefUrl: refPage };
      }
    }

    // DuckDuckGo proxy external-content.duckduckgo.com/iu/?u=...
    if (host.includes('duckduckgo.com') && parsed.searchParams.get('u')) {
      const innerImg = sanitizeMediaUrl(normalizeCandidateUrl(parsed.searchParams.get('u') || ''), '');
      if (innerImg) {
        return { imageUrl: innerImg, pageRefUrl: '' };
      }
    }

    // WordPress Photon CDN: https://i0.wp.com/indianexpress.com/wp-content/...
    if (/^i\d+\.wp\.com$/i.test(host)) {
      const innerPath = parsed.pathname.replace(/^\/+/, '');
      if (innerPath && innerPath.includes('.')) {
        const innerUrl = sanitizeMediaUrl(`https://${innerPath}${parsed.search}`, '');
        if (innerUrl) {
          return { imageUrl: innerUrl, pageRefUrl: '' };
        }
      }
    }

    // AMP CDN: https://...-com.cdn.ampproject.org/i/s/images.indianexpress.com/...
    if (host.endsWith('.cdn.ampproject.org')) {
      const ampSecure = parsed.pathname.match(/^\/i\/s\/(.+)$/i);
      const ampPlain = parsed.pathname.match(/^\/i\/(.+)$/i);
      const inner = ampSecure?.[1] || ampPlain?.[1];
      if (inner) {
        const proto = ampSecure ? 'https://' : 'http://';
        const innerUrl = sanitizeMediaUrl(`${proto}${inner}${parsed.search}`, '');
        if (innerUrl) {
          return { imageUrl: innerUrl, pageRefUrl: '' };
        }
      }
    }

    // Next.js Image Optimization proxy: /_next/image?url=...
    if (parsed.pathname.includes('/_next/image') && parsed.searchParams.get('url')) {
      const rawInner = parsed.searchParams.get('url') || '';
      if (/^https?:\/\//i.test(rawInner)) {
        const innerUrl = sanitizeMediaUrl(rawInner, '');
        if (innerUrl) return { imageUrl: innerUrl, pageRefUrl: parsed.origin };
      } else {
        return { imageUrl: cleaned, pageRefUrl: parsed.origin };
      }
    }

    // Cloudflare Image Resizing / Substack fetch embedding inner https:// URL
    const embeddedHttps = cleaned.match(/\/(?:cdn-cgi\/image|image\/fetch)\/[^/]+\/(https?:\/\/.+|https?%3A%2F%2F.+)/i);
    if (embeddedHttps?.[1]) {
      const decoded = decodeURIComponent(embeddedHttps[1]);
      const innerUrl = sanitizeMediaUrl(decoded, '');
      if (innerUrl) {
        return { imageUrl: innerUrl, pageRefUrl: '' };
      }
    }
  } catch {
    // ignore URL parse error
  }

  return { imageUrl: cleaned, pageRefUrl: '' };
}

/**
 * Extracts a clean hostname (without leading `www.`) from an http(s) URL.
 */
export function extractDomainFromUrl(url) {
  const raw = normalizeCandidateUrl(url);
  if (!raw || raw.startsWith('data:') || raw.startsWith('/')) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Derives a clean image source label from an image URL or referring page URL.
 * Unwraps proxy CDNs (WordPress Photon, Google imgres, AMP, Cloudflare, etc.)
 * and returns empty string only for search thumbnail caches, Firebase Storage, or data URIs.
 */
export function deriveImageSourceFromUrl(url) {
  const normalized = normalizeCandidateUrl(url);
  if (!normalized || normalized.startsWith('data:')) return '';

  const unwrapped = unwrapImageRedirectUrl(normalized);
  const candidates = [unwrapped.imageUrl, unwrapped.pageRefUrl, normalized].filter(Boolean);

  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);
      const multiBrand = extractBrandFromMultiTenantCdn(parsed);
      if (multiBrand) return multiBrand;
    } catch {
      // ignore parse fallback
    }

    const host = extractDomainFromUrl(candidate);
    if (host && !isSearchThumbnailProxyHost(host)) {
      const formatted = formatImageSourceLabel(candidate);
      if (formatted) return formatted;
    }
  }
  return '';
}

/**
 * Extracts the `<img src="...">` (and optional wrapping `<a href="...">` / `data-lpage`)
 * from clipboard HTML (`text/html`) produced when right-clicking "Copy image" on a webpage.
 */
export function extractImageOriginFromClipboardHtml(html) {
  if (typeof html !== 'string' || !html.trim()) {
    return { imageUrl: '', pageRefUrl: '', imageSource: '' };
  }

  const decodeEntities = (str) =>
    str
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'");

  const collectMatches = (regex) => {
    const out = [];
    let match;
    while ((match = regex.exec(html)) !== null) {
      const raw = decodeEntities(match[1] || match[2] || match[3] || '').trim();
      if (raw) out.push(raw);
    }
    return out;
  };

  const rawImgCandidates = [
    ...collectMatches(/<img\b[^>]*\bdata-iurl\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi),
    ...collectMatches(/<img\b[^>]*\bdata-hi-res-src\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi),
    ...collectMatches(/<img\b[^>]*\bdata-original\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi),
    ...collectMatches(/<img\b[^>]*\bdata-(?:lazy-)?src\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi),
    ...collectMatches(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi)
  ];

  const srcsetMatches = [
    ...collectMatches(/<(?:img|source)\b[^>]*\bsrcset\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)
  ];
  for (const srcset of srcsetMatches) {
    const candidate = srcset.split(',')[0]?.trim().split(/\s+/)[0];
    if (candidate) rawImgCandidates.push(candidate);
  }

  const rawAnchorCandidates = [
    ...collectMatches(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi),
    ...collectMatches(/\bdata-lpage\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi),
    ...collectMatches(/\bdata-url\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi)
  ];

  const resolvedImages = [];
  const resolvedPages = [];

  for (const raw of rawImgCandidates) {
    const normalized = normalizeCandidateUrl(raw);
    if (!/^https?:\/\//i.test(normalized)) continue;
    const unwrapped = unwrapImageRedirectUrl(normalized);
    const safeImg = sanitizeMediaUrl(unwrapped.imageUrl || normalized, '');
    if (safeImg) resolvedImages.push(safeImg);
    if (unwrapped.pageRefUrl) resolvedPages.push(unwrapped.pageRefUrl);
  }

  for (const raw of rawAnchorCandidates) {
    const normalized = normalizeCandidateUrl(raw);
    if (!/^https?:\/\//i.test(normalized)) continue;
    const unwrapped = unwrapImageRedirectUrl(normalized);
    if (unwrapped.imageUrl && unwrapped.imageUrl !== normalized) {
      const safeInnerImg = sanitizeMediaUrl(unwrapped.imageUrl, '');
      if (safeInnerImg) resolvedImages.unshift(safeInnerImg);
    }
    const candidateRef = unwrapped.pageRefUrl || normalized;
    const safeRef = sanitizeExternalUrl(candidateRef, '');
    if (safeRef) resolvedPages.push(safeRef);
  }

  // Prefer a real non-proxy publisher image URL first, falling back to any valid HTTP image URL
  const bestImageUrl =
    resolvedImages.find((u) => Boolean(deriveImageSourceFromUrl(u))) ||
    resolvedImages[0] ||
    '';

  const bestPageRef =
    resolvedPages.find((u) => Boolean(deriveImageSourceFromUrl(u))) ||
    resolvedPages[0] ||
    '';

  const imageSource =
    resolvedImages.map(deriveImageSourceFromUrl).find(Boolean) ||
    resolvedPages.map(deriveImageSourceFromUrl).find(Boolean) ||
    '';

  return {
    imageUrl: bestImageUrl,
    pageRefUrl: bestPageRef,
    imageSource
  };
}

/**
 * Resolves where a Current Affairs IMAGE came from for UI display (Reels, Editorial, Detail, Cards).
 *
 * Strictly uses image-specific fields (`imageSource`, `imageCredit`, `imageOriginUrl`,
 * or any non-data HTTP(S) `imageUrl`) and NEVER falls back to article news `sourceUrl` / `sourceName`.
 */
export function resolveCurrentAffairImageSource(item) {
  if (!item || typeof item !== 'object') return '';

  if (item.imageSource && String(item.imageSource).trim()) {
    return formatImageSourceLabel(item.imageSource) || String(item.imageSource).trim();
  }
  if (item.imageCredit && String(item.imageCredit).trim()) {
    return formatImageSourceLabel(item.imageCredit) || String(item.imageCredit).trim();
  }

  const originUrl = item.imageOriginUrl ? String(item.imageOriginUrl).trim() : '';
  if (originUrl) {
    const originHost = deriveImageSourceFromUrl(originUrl);
    if (originHost) return originHost;
  }

  if (item._isLitePlaceholder) return '';

  const imgUrl = item.imageUrl ? String(item.imageUrl).trim() : '';
  if (imgUrl && !imgUrl.startsWith('data:')) {
    const imgHost = deriveImageSourceFromUrl(imgUrl);
    if (imgHost) return imgHost;
  }

  return '';
}
