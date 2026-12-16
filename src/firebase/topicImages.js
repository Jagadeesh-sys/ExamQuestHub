import { normalizeTopic } from '../constants/currentAffairs.js';
import {
  TOPIC_FALLBACK_ILLUSTRATIONS,
  getFallbackTopicIllustration
} from '../constants/imageCopyright.js';
import { sanitizeMediaUrl } from '../utils/security.js';

export const DEFAULT_TOPIC_IMAGES = {
  ...TOPIC_FALLBACK_ILLUSTRATIONS,
  'National news': TOPIC_FALLBACK_ILLUSTRATIONS['National Affairs'],
  'International affairs': TOPIC_FALLBACK_ILLUSTRATIONS['International Affairs'],
  'Science and technology': TOPIC_FALLBACK_ILLUSTRATIONS['Science and Technology'],
  'Awards and honours': TOPIC_FALLBACK_ILLUSTRATIONS['Awards and Honours'],
  'Government schemes': TOPIC_FALLBACK_ILLUSTRATIONS['Government Schemes'],
  Default: '/assets/topics/national-affairs.svg'
};

export const getDefaultImageForTopic = (topic) => {
  if (DEFAULT_TOPIC_IMAGES[topic]) return DEFAULT_TOPIC_IMAGES[topic];
  const canonical = normalizeTopic(topic);
  return DEFAULT_TOPIC_IMAGES[canonical] || getFallbackTopicIllustration(topic);
};

const BROKEN_IMAGE_URL_FRAGMENTS = ['photo-1517976487502-d216f9f6e632'];

export const sanitizeTopicImageUrl = (url, topic) => {
  const raw = typeof url === 'string' ? url.trim() : '';
  if (!raw || BROKEN_IMAGE_URL_FRAGMENTS.some((frag) => raw.includes(frag))) {
    return getDefaultImageForTopic(topic);
  }
  const safe = sanitizeMediaUrl(raw, '');
  return safe || getDefaultImageForTopic(topic);
};
