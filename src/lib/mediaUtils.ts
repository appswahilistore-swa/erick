import { QualityLabel, SubscriptionPlanOption } from '../types/cinema';

/**
 * Extracts Google Drive file ID from common Drive sharing or preview URLs.
 */
export function extractGoogleDriveFileId(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.includes('drive.google.com') && !trimmed.includes('docs.google.com')) {
    return null;
  }
  const patterns = [
    /\/file\/d\/([a-zA-Z0-9_-]{10,})/,
    /[?&]id=([a-zA-Z0-9_-]{10,})/,
    /\/d\/([a-zA-Z0-9_-]{10,})/,
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

/**
 * Converts Google Drive links into direct streamable video URLs.
 */
export function resolvePlayableStreamUrl(url?: string | null): string {
  if (!url) return '';
  const driveId = extractGoogleDriveFileId(url);
  if (driveId) {
    return `https://drive.google.com/uc?export=download&id=${driveId}`;
  }
  return url.trim();
}

/**
 * Returns Google Drive iframe preview URL for Drive-hosted videos when direct <video> playback faces Drive confirmation/CORS.
 */
export function resolveDrivePreviewUrl(url?: string | null): string | null {
  const driveId = extractGoogleDriveFileId(url);
  if (!driveId) return null;
  return `https://drive.google.com/file/d/${driveId}/preview`;
}

/**
 * Converts Google Drive links into direct download URLs with confirm flag.
 */
export function resolveDirectDownloadUrl(
  downloadUrl?: string | null,
  streamUrl?: string | null
): string {
  const raw = (downloadUrl && downloadUrl.trim()) || (streamUrl && streamUrl.trim()) || '';
  if (!raw) return '';
  const driveId = extractGoogleDriveFileId(raw);
  if (driveId) {
    return `https://drive.google.com/uc?export=download&confirm=t&id=${driveId}`;
  }
  return raw;
}

/**
 * Converts Google Drive links into displayable image URLs for posters, backdrops, or thumbnails.
 */
export function resolveMediaImageUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`;
  }
  return trimmed;
}

export function isHlsStream(url: string): boolean {
  return /\.m3u8(\?.*)?$/i.test(url);
}

/**
 * Determines DJ/VJ badge pill background color (#E11D2E crimson or #0F9D58 emerald).
 */
export function getDjBadgeColor(djName?: string | null): string {
  const clean = (djName || 'DJ World').trim();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = clean.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % 2 === 0 ? '#E11D2E' : '#0F9D58';
}

export function normalizeQualityLabel(q?: string | null): QualityLabel {
  const upper = (q || 'HD').toUpperCase();
  if (upper === '4K' || upper === 'FHD' || upper === 'HD' || upper === 'SD') {
    return upper;
  }
  return 'HD';
}

export function formatTzs(amount: number): string {
  return `TZS ${Math.round(amount || 0).toLocaleString('en-US')}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatPlaybackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatRelativeTime(timestampMs?: number): string {
  if (!timestampMs) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(timestampMs).toLocaleDateString();
}

export function triggerDeviceDownload(url: string, filename: string) {
  const safeName = filename.replace(/[^a-zA-Z0-9._ -]/g, '_') || 'world-movie-video.mp4';
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  link.rel = 'noopener noreferrer';
  // For cross-origin Drive/CDN URLs, target=_self or download attribute works cleanly without window.open popup blocking
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export const TZS_SUBSCRIPTION_PLANS: SubscriptionPlanOption[] = [
  {
    planId: 'weekly_pass',
    planName: 'Weekly Cinema Pass',
    priceTzs: 3000,
    durationDays: 7,
    features: [
      'Unlimited HD & FHD streaming',
      'All DJ/VJ narrated movies & series',
      'Offline device downloads',
    ],
  },
  {
    planId: 'monthly_pass',
    planName: 'Monthly VIP Pass',
    priceTzs: 10000,
    durationDays: 30,
    highlighted: true,
    features: [
      'Full 4K & FHD catalog access',
      'Priority new releases & series episodes',
      'Synced across Android, iPhone & Desktop',
    ],
  },
  {
    planId: 'quarterly_pass',
    planName: '90-Day Ultra Pass',
    priceTzs: 25000,
    durationDays: 90,
    features: [
      'Best value for 3 full months',
      'Unlimited multi-part & series downloads',
      'Instant cross-device resume history',
    ],
  },
];

export const HERO_FALLBACK_IMAGE = '/src/assets/images/cinema_hero_fallback_1794821316763.jpg';
