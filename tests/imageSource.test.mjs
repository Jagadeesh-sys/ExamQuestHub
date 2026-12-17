import test from 'node:test';
import assert from 'node:assert/strict';

import {
  unwrapImageRedirectUrl,
  extractDomainFromUrl,
  deriveImageSourceFromUrl,
  extractImageOriginFromClipboardHtml,
  resolveCurrentAffairImageSource,
  formatImageSourceLabel
} from '../src/utils/imageSource.js';
import { DEFAULT_TOPIC_IMAGES } from '../src/firebase/topicImages.js';

test('Extracts image URL and clean brand source from copied webpage HTML', () => {
  const html =
    '<html><body><!--StartFragment--><img src="https://images.indianexpress.com/2026/11/courtroom.jpg?w=800" alt="Courtroom"/><!--EndFragment--></body></html>';
  const res = extractImageOriginFromClipboardHtml(html);
  assert.equal(
    res.imageUrl,
    'https://images.indianexpress.com/2026/11/courtroom.jpg?w=800'
  );
  assert.equal(res.imageSource, 'indianexpress');

  // Google thumbnail proxy inside an anchor link resolves to actual site brand, not gstatic
  const googleHtml =
    '<a href="https://indianexpress.com/article/india/high-court-123/"><img src="https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTest"/></a>';
  const gRes = extractImageOriginFromClipboardHtml(googleHtml);
  assert.equal(gRes.imageSource, 'indianexpress');

  // Google Images relative /imgres link wrapping data:image/jpeg base64 resolves inner publisher
  const googleRelativeHtml =
    '<a href="/imgres?imgurl=https%3A%2F%2Fth-i.thgim.com%2Fpublic%2Fnews%2Fpic.jpg&imgrefurl=https%3A%2F%2Fwww.thehindu.com%2Fnews%2Fstory"><img src="data:image/jpeg;base64,/9j/4AAQ"/></a>';
  const grRes = extractImageOriginFromClipboardHtml(googleRelativeHtml);
  assert.equal(grRes.imageUrl, 'https://th-i.thgim.com/public/news/pic.jpg');
  assert.equal(grRes.imageSource, 'thehindu');

  // Protocol-relative src like Wikimedia //upload.wikimedia.org/...
  const wikiHtml = '<img src="//upload.wikimedia.org/wikipedia/commons/e/e1/ISRO.jpg" />';
  const wRes = extractImageOriginFromClipboardHtml(wikiHtml);
  assert.equal(wRes.imageUrl, 'https://upload.wikimedia.org/wikipedia/commons/e/e1/ISRO.jpg');
  assert.equal(wRes.imageSource, 'wikimedia');
});

test('Unwraps Google Images, Bing, WordPress Photon, AMP, and multi-tenant CDN URLs cleanly', () => {
  const googleRes = unwrapImageRedirectUrl(
    'https://www.google.com/imgres?imgurl=https%3A%2F%2Fimages.indianexpress.com%2F2026%2F06%2Fisro.jpg&imgrefurl=https%3A%2F%2Findianexpress.com%2Farticle%2Findia%2Fisro%2F'
  );
  assert.equal(googleRes.imageUrl, 'https://images.indianexpress.com/2026/06/isro.jpg');
  assert.equal(deriveImageSourceFromUrl(googleRes.imageUrl), 'indianexpress');
  assert.equal(extractDomainFromUrl(googleRes.pageRefUrl), 'indianexpress.com');
  assert.equal(formatImageSourceLabel('th-i.thgim.com'), 'thehindu');
  assert.equal(formatImageSourceLabel('static.pib.gov.in'), 'pib');
  assert.equal(formatImageSourceLabel('img.etimg.com'), 'economictimes');
  assert.equal(
    deriveImageSourceFromUrl('https://i0.wp.com/indianexpress.com/wp-content/uploads/2026/11/photo.jpg'),
    'indianexpress'
  );
  assert.equal(
    deriveImageSourceFromUrl('https://media.assettype.com/deccanherald/2026-11/sample.jpg'),
    'deccanherald'
  );
  assert.equal(
    deriveImageSourceFromUrl('https://www-thehindu-com.cdn.ampproject.org/i/s/th-i.thgim.com/public/test.jpg'),
    'thehindu'
  );
  assert.equal(formatImageSourceLabel('ISRO Official'), 'ISRO Official');
});

test('resolveCurrentAffairImageSource resolves image origin/source for all external images and NEVER falls back to article sourceUrl', () => {
  // 1. Copied binary image with clipboard HTML origin saved in imageOriginUrl (article sourceUrl is pib.gov.in)
  const pastedWithOrigin = {
    sourceUrl: 'https://pib.gov.in/PressReleasePage.aspx?PRID=12345',
    sourceName: 'Press Information Bureau',
    imageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    imageOriginUrl: 'https://upload.wikimedia.org/wikipedia/commons/e/e1/ISRO_GSLV.jpg'
  };
  assert.equal(resolveCurrentAffairImageSource(pastedWithOrigin), 'wikimedia');

  // 2. Direct external image URL without explicit imageSource -> uses formatted imageUrl brand, NOT article sourceUrl
  const directImageUrl = {
    sourceUrl: 'https://pib.gov.in/PressReleasePage.aspx?PRID=99999',
    sourceName: 'PIB',
    imageUrl: 'https://www.thehindu.com/news/national/photo-123/alternates/FREE_1200/pic'
  };
  assert.equal(resolveCurrentAffairImageSource(directImageUrl), 'thehindu');

  // 3. Explicit imageSource wins over everything
  const explicitSource = {
    sourceUrl: 'https://pib.gov.in/release',
    imageUrl: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=600&q=80',
    imageSource: 'ISRO Official'
  };
  assert.equal(resolveCurrentAffairImageSource(explicitSource), 'ISRO Official');

  // 4. Unsplash topic/initial images display 'unsplash' accurately, while transient lite placeholders stay blank
  const unsplashArticle = {
    sourceUrl: 'https://pib.gov.in/release',
    sourceName: 'PIB',
    imageUrl: DEFAULT_TOPIC_IMAGES['National Affairs']
  };
  assert.equal(resolveCurrentAffairImageSource(unsplashArticle), 'unsplash');

  const litePlaceholder = {
    sourceUrl: 'https://pib.gov.in/release',
    imageUrl: DEFAULT_TOPIC_IMAGES['National Affairs'],
    _isLitePlaceholder: true
  };
  assert.equal(resolveCurrentAffairImageSource(litePlaceholder), '');

  // 5. Raw screenshot/base64 with NO imageSource/origin returns empty (never pib.gov.in)
  const rawScreenshotOnly = {
    sourceUrl: 'https://pib.gov.in/release',
    sourceName: 'PIB',
    imageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
  };
  assert.equal(resolveCurrentAffairImageSource(rawScreenshotOnly), '');
});
