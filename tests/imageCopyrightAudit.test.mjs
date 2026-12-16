import test from 'node:test';
import assert from 'node:assert/strict';

import {
  IMAGE_TYPES,
  IMAGE_LICENSES,
  IMAGE_AUDIT_STATUSES,
  COMPLAINT_STATUSES,
  EMPTY_VERIFICATION_CHECKS,
  VERIFICATION_CHECKLIST_ITEMS,
  getFallbackTopicIllustration,
  isLocalFallbackIllustrationUrl,
  formatImageCreditLabel,
  resolvePublicArticleImage,
  generateImageSearchKeywords,
  evaluateImageAuditMetadata,
  getVerificationBlockers,
  normalizeCurrentAffairCopyrightFields,
  computeAuditStatistics,
  findDuplicateImages,
  inspectMigrationDryRun
} from '../src/constants/imageCopyright.js';

test('Canonical copyright enums match specification', () => {
  assert.equal(IMAGE_TYPES.length, 6);
  assert.equal(IMAGE_LICENSES.length, 15);
  assert.equal(IMAGE_AUDIT_STATUSES.length, 8);
  assert.equal(COMPLAINT_STATUSES.length, 5);
  assert.equal(VERIFICATION_CHECKLIST_ITEMS.length, 7);
});

test('Public image gate displays existing images without fake article-source credit and falls back when No Image or Broken', () => {
  const legacyArticleWithImage = {
    id: 'ca-1',
    topic: 'Economy',
    sourceName: 'PIB New Delhi',
    sourceUrl: 'https://pib.gov.in/PressRelease.aspx?ID=123',
    imageUrl: 'https://example-news.com/photo.jpg',
    imageRightsVerified: false,
    imageAuditStatus: 'Unverified'
  };

  const resolved = resolvePublicArticleImage(legacyArticleWithImage);
  assert.equal(resolved.isFallback, false);
  assert.equal(resolved.hasVerifiedImage, false);
  assert.equal(resolved.displayUrl, 'https://example-news.com/photo.jpg');
  assert.equal(resolved.creditLabel, '');

  const noImageResolved = resolvePublicArticleImage({
    id: 'ca-1b',
    topic: 'Economy',
    imageUrl: '',
    imageType: 'No Image'
  });
  assert.equal(noImageResolved.isFallback, true);
  assert.equal(noImageResolved.displayUrl, getFallbackTopicIllustration('Economy'));
  assert.equal(isLocalFallbackIllustrationUrl(noImageResolved.displayUrl), true);
});

test('Public image gate displays verified image with accurate photographer and source credit', () => {
  const verifiedArticle = {
    id: 'ca-2',
    topic: 'Science and Technology',
    sourceName: 'PIB New Delhi',
    sourceUrl: 'https://pib.gov.in/PressRelease.aspx?ID=456',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/ISRO_GSLV.jpg',
    imageSourceName: 'Wikimedia Commons',
    imageSourceUrl: 'https://commons.wikimedia.org/wiki/File:ISRO_GSLV.jpg',
    imageAuthor: 'R. Sharma',
    imageCopyrightOwner: 'R. Sharma',
    imageLicense: 'CC BY-SA',
    imageLicenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    imageCredit: 'Photo: R. Sharma / Wikimedia Commons',
    imageType: 'Actual Event Photograph',
    imageRightsVerified: true,
    imageAuditStatus: 'Verified'
  };

  const resolved = resolvePublicArticleImage(verifiedArticle);
  assert.equal(resolved.hasVerifiedImage, true);
  assert.equal(resolved.isFallback, false);
  assert.equal(resolved.displayUrl, verifiedArticle.imageUrl);
  assert.equal(resolved.creditLabel, 'Photo: R. Sharma / Wikimedia Commons');
  assert.equal(resolved.badgeLabel, 'Event Photograph');
});

test('Verification blockers reject checkbox-only approval when required metadata is missing', () => {
  const allChecked = Object.fromEntries(
    Object.keys(EMPTY_VERIFICATION_CHECKS).map((k) => [k, true])
  );

  const missingMetadataArticle = {
    id: 'ca-3',
    sourceName: 'PIB',
    sourceUrl: 'https://pib.gov.in/1',
    imageUrl: 'https://example.org/photo.jpg',
    imageType: 'Actual Event Photograph',
    imageLicense: 'CC BY',
    imageSourceName: '',
    imageSourceUrl: '',
    imageAuthor: '',
    imageCredit: ''
  };

  const blockers = getVerificationBlockers(missingMetadataArticle, {}, allChecked);
  assert.ok(blockers.length >= 3);

  const ndModifiedArticle = {
    ...missingMetadataArticle,
    imageSourceName: 'Wikimedia Commons',
    imageSourceUrl: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
    imageCopyrightOwner: 'Photographer',
    imageLicense: 'CC BY-ND',
    imageCredit: 'Photo: Photographer / Wikimedia Commons',
    imageModificationDetails: 'Cropped 16:9'
  };
  const ndBlockers = getVerificationBlockers(ndModifiedArticle, {}, allChecked);
  assert.ok(ndBlockers.some((b) => b.includes('No Derivatives')));
});

test('Automated audit classifies missing source, missing licence, duplicates, broken images, and article-source conflation without deleting articles', () => {
  const noImage = evaluateImageAuditMetadata({ id: '1', imageUrl: '', imageType: 'No Image' });
  assert.equal(noImage.status, 'No Image');

  const broken = evaluateImageAuditMetadata(
    { id: '2', imageUrl: 'https://broken.example/img.jpg', imageType: 'Actual Event Photograph' },
    { brokenUrlSet: new Set(['https://broken.example/img.jpg']) }
  );
  assert.equal(broken.status, 'Broken Image');

  const missingSource = evaluateImageAuditMetadata({
    id: '3',
    imageUrl: 'https://site.example/a.jpg',
    imageType: 'Representational Image',
    imageLicense: 'CC BY'
  });
  assert.equal(missingSource.status, 'Missing Source');

  const missingLicence = evaluateImageAuditMetadata({
    id: '4',
    imageUrl: 'https://site.example/b.jpg',
    imageType: 'Representational Image',
    imageSourceName: 'Flickr',
    imageSourceUrl: 'https://flickr.com/photos/123',
    imageLicense: 'Unknown'
  });
  assert.equal(missingLicence.status, 'Missing Licence');

  const sourceConflation = evaluateImageAuditMetadata({
    id: '5',
    sourceName: 'The Hindu',
    sourceUrl: 'https://thehindu.com/news/1',
    imageUrl: 'https://thehindu.com/img/1.jpg',
    imageSourceName: 'The Hindu',
    imageSourceUrl: 'https://thehindu.com/news/1',
    imageAuthor: 'Staff',
    imageLicense: 'Direct Permission',
    imageCredit: 'Photo: Staff',
    imageType: 'Actual Event Photograph'
  });
  assert.equal(sourceConflation.status, 'Needs Review');
  assert.ok(sourceConflation.issues.some((i) => i.includes('matches article source')));
});

test('Real DB audit statistics, duplicate detector, and migration dry-run work deterministically', () => {
  const articles = [
    {
      id: 'a1',
      headline: { en: "India's Merchandise Exports Grow" },
      topic: 'Economy',
      sourceName: 'PIB',
      sourceUrl: 'https://pib.gov.in/1',
      imageUrl: 'https://images.unsplash.com/photo-1',
      imageRightsVerified: false,
      imageAuditStatus: 'Unverified'
    },
    {
      id: 'a2',
      headline: { en: 'National Maritime Summit' },
      topic: 'National Affairs',
      sourceName: 'PIB',
      sourceUrl: 'https://pib.gov.in/2',
      imageUrl: 'https://images.unsplash.com/photo-1',
      imageRightsVerified: false,
      imageAuditStatus: 'Needs Review'
    },
    {
      id: 'a3',
      headline: { en: 'ExamQuestHub Local Graphic' },
      topic: 'Defence',
      sourceName: 'MoD',
      sourceUrl: 'https://mod.gov.in/1',
      imageUrl: '/assets/topics/defence.svg',
      imageType: 'Original Graphic',
      imageLicense: 'Original Content',
      imageRightsVerified: true,
      imageAuditStatus: 'Verified',
      imageVerifiedAt: '2026-12-01T00:00:00Z'
    },
    {
      id: 'a4',
      headline: { en: 'AI Illustration News' },
      topic: 'Science and Technology',
      sourceName: 'ISRO',
      sourceUrl: 'https://isro.gov.in/1',
      imageUrl: '',
      imageType: 'AI Generated Illustration',
      imageAuditStatus: 'Broken Image'
    }
  ];

  const stats = computeAuditStatistics(articles, new Map());
  assert.equal(stats.totalArticles, 4);
  assert.equal(stats.verifiedImages, 1);
  assert.equal(stats.brokenImageUrls, 1);
  assert.equal(stats.aiGeneratedIllustrations, 1);
  assert.equal(stats.articlesWithoutImages, 1);

  const dups = findDuplicateImages(articles, new Map());
  assert.equal(dups.length, 1);
  assert.equal(dups[0].count, 2);

  const dryRun = inspectMigrationDryRun(articles, new Map());
  assert.equal(dryRun.legacyExternalImagesToQuarantine, 2);
  assert.equal(dryRun.alreadyCompliantCount, 1);

  const kws = generateImageSearchKeywords(articles[0]);
  assert.ok(kws.length >= 3);

  const normalized = normalizeCurrentAffairCopyrightFields({
    imageUrl: 'javascript:alert(1)',
    imageCredit: '  Photo: Safe  ',
    imageRightsVerified: true
  });
  assert.equal(normalized.imageUrl, '');
  assert.equal(normalized.imageCredit, 'Photo: Safe');
  assert.equal(formatImageCreditLabel({ imageType: 'AI Generated Illustration' }), 'Illustration: ExamQuestHub AI');
});
