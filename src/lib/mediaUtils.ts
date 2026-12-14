import {
  QualityLabel,
  SubscriptionPlanOption,
  SubscriptionRecord,
  UserProfile,
} from '../types/cinema';

/**
 * Normalizes Firestore Timestamp, ISO date string, Unix seconds, or milliseconds into epoch ms.
 */
export function normalizeTimestampMs(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    // Unix seconds (< 10 billion) -> convert to milliseconds
    return raw < 10_000_000_000 ? Math.round(raw * 1000) : Math.round(raw);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    const asNum = Number(trimmed);
    if (Number.isFinite(asNum) && asNum > 0) {
      return asNum < 10_000_000_000 ? Math.round(asNum * 1000) : Math.round(asNum);
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }
  if (raw instanceof Date) {
    const ms = raw.getTime();
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
  }
  if (typeof raw === 'object') {
    const maybeTs = raw as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof maybeTs.toMillis === 'function') {
      const ms = maybeTs.toMillis();
      return Number.isFinite(ms) && ms > 0 ? ms : 0;
    }
    const secs =
      typeof maybeTs.seconds === 'number'
        ? maybeTs.seconds
        : typeof maybeTs._seconds === 'number'
          ? maybeTs._seconds
          : 0;
    if (secs > 0) return Math.round(secs * 1000);
  }
  return 0;
}

const ACTIVE_SUB_STATUSES = new Set([
  'active',
  'paid',
  'premium',
  'vip',
  'subscribed',
  'approved',
  'verified',
  'completed',
]);

export function getEffectivePassDetails(
  profile: UserProfile | null,
  subscriptions: SubscriptionRecord[] = []
): { isActive: boolean; planName: string; expiresAt: number } {
  if (profile?.accountStatus?.toLowerCase() === 'suspended') {
    return { isActive: false, planName: '', expiresAt: 0 };
  }

  const now = Date.now();
  const profileStatus = (profile?.subscriptionStatus || '').trim().toLowerCase();
  const profileExpires = normalizeTimestampMs(profile?.subscriptionExpiresAt);

  if (ACTIVE_SUB_STATUSES.has(profileStatus)) {
    if (!profileExpires || profileExpires > now) {
      return {
        isActive: true,
        planName: profile?.subscriptionPlanName || 'Active Cinema Pass',
        expiresAt: profileExpires,
      };
    }
  }

  for (const sub of subscriptions) {
    const subStatus = (sub.status || '').trim().toLowerCase();
    const isMarkedPaid = sub.paymentVerified === true || ACTIVE_SUB_STATUSES.has(subStatus);
    if (!isMarkedPaid) continue;

    let subExpires = normalizeTimestampMs(sub.expiresAt);
    if (!subExpires && sub.createdAt && sub.durationDays > 0) {
      subExpires = normalizeTimestampMs(sub.createdAt) + sub.durationDays * 24 * 60 * 60 * 1000;
    }
    if (!subExpires || subExpires > now) {
      return {
        isActive: true,
        planName: sub.planName || profile?.subscriptionPlanName || 'Active Cinema Pass',
        expiresAt: subExpires,
      };
    }
  }

  return { isActive: false, planName: '', expiresAt: 0 };
}

export function hasActiveCinemaPass(
  profile: UserProfile | null,
  subscriptions: SubscriptionRecord[] = []
): boolean {
  return getEffectivePassDetails(profile, subscriptions).isActive;
}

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
 * Detects Bunny.net Stream player URLs (player.mediadelivery.net / iframe.mediadelivery.net)
 * and converts them into an embeddable iframe URL.
 */
export function resolveBunnyEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const match = trimmed.match(
    /^https?:\/\/(?:player|iframe)\.mediadelivery\.net\/(?:play|embed)\/([^/?#]+)\/([^/?#]+)/i
  );
  if (match?.[1] && match?.[2]) {
    return `https://iframe.mediadelivery.net/embed/${match[1]}/${match[2]}?autoplay=true&preload=true`;
  }
  if (/^https?:\/\/(?:player|iframe)\.mediadelivery\.net\//i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function isDirectDownloadableUrl(
  downloadUrl?: string | null,
  streamUrl?: string | null
): boolean {
  const dl = (downloadUrl || '').trim();
  const st = (streamUrl || '').trim();
  if (dl && !resolveBunnyEmbedUrl(dl)) return true;
  if (!dl && st && !resolveBunnyEmbedUrl(st)) return true;
  return false;
}

export function detectStreamSourceLabel(url?: string | null): string {
  const raw = (url || '').trim();
  if (!raw) return 'No Stream URL';
  if (resolveBunnyEmbedUrl(raw)) return 'Bunny Stream';
  if (isPCloudUrl(raw)) return 'pCloud';
  if (extractGoogleDriveFileId(raw)) return 'Google Drive';
  if (isHlsStream(raw)) return 'HLS Stream';
  return 'Direct Video';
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

export function isPCloudUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  return (
    trimmed.includes('u.pcloud.link') ||
    trimmed.includes('my.pcloud.com') ||
    trimmed.includes('e.pcloud.link') ||
    trimmed.includes('api.pcloud.com/getpublinkdownload') ||
    trimmed.includes('eapi.pcloud.com/getpublinkdownload')
  );
}

const pCloudCache = new Map<string, { promise: Promise<string>; expiresAt: number }>();

export async function resolvePCloudUrlAsync(url: string): Promise<string> {
  const trimmed = url.trim();
  if (!isPCloudUrl(trimmed)) return trimmed;

  const now = Date.now();
  const cached = pCloudCache.get(trimmed);
  if (cached && cached.expiresAt > now) {
    return cached.promise;
  }

  const resolvePromise = (async () => {
    try {
      const parsed = new URL(trimmed);
      const code = parsed.searchParams.get('code');
      const fileid = parsed.searchParams.get('fileid');
      if (!code) return trimmed;

      const isEu =
        parsed.hostname.includes('e.pcloud.link') ||
        parsed.hostname.includes('eapi.pcloud.com');
      const apiHost = isEu ? 'eapi.pcloud.com' : 'api.pcloud.com';
      const apiUrl = `https://${apiHost}/getpublinkdownload?code=${encodeURIComponent(
        code
      )}${fileid ? `&fileid=${encodeURIComponent(fileid)}` : ''}`;

      const res = await fetch(apiUrl);
      if (!res.ok) return trimmed;
      const json = (await res.json()) as {
        result?: number;
        hosts?: string[];
        path?: string;
      };
      if (json.result === 0 && Array.isArray(json.hosts) && json.hosts[0] && json.path) {
        return `https://${json.hosts[0]}${json.path}`;
      }
      return trimmed;
    } catch {
      return trimmed;
    }
  })();

  pCloudCache.set(trimmed, {
    promise: resolvePromise,
    expiresAt: now + 3 * 60 * 60 * 1000,
  });

  return resolvePromise;
}

export async function resolveAsyncMediaUrl(
  rawUrl?: string | null,
  mode: 'image' | 'stream' | 'download' = 'stream',
  fallbackStreamUrl?: string | null
): Promise<string> {
  const chosen =
    mode === 'download'
      ? (rawUrl && rawUrl.trim()) || (fallbackStreamUrl && fallbackStreamUrl.trim()) || ''
      : (rawUrl && rawUrl.trim()) || '';

  if (!chosen) return '';
  if (isPCloudUrl(chosen)) {
    return resolvePCloudUrlAsync(chosen);
  }
  if (mode === 'image') return resolveMediaImageUrl(chosen);
  if (mode === 'download') return resolveDirectDownloadUrl(chosen, fallbackStreamUrl);
  return resolvePlayableStreamUrl(chosen);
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
    badge: 'POPULAR',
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

export function parseSubscriptionPlans(raw: unknown): SubscriptionPlanOption[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const parsed: SubscriptionPlanOption[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const planName = String(obj.planName || obj.name || '').trim();
    const priceTzs = Number(obj.priceTzs ?? obj.price ?? obj.priceUgx) || 0;
    const durationDays = Number(obj.durationDays ?? obj.days) || 30;
    if (!planName || priceTzs <= 0) return;
    const features = Array.isArray(obj.features)
      ? obj.features.map((f) => String(f).trim()).filter(Boolean)
      : ['Full movies & series access', 'Synced across Android & Web'];
    parsed.push({
      planId: String(obj.planId || obj.id || `plan_${idx + 1}`).trim(),
      planName,
      priceTzs,
      durationDays,
      features,
      highlighted: Boolean(obj.highlighted),
      badge: obj.badge ? String(obj.badge).trim() : undefined,
    });
  });
  return parsed.length > 0 ? parsed : undefined;
}

export const HERO_FALLBACK_IMAGE = '/src/assets/images/cinema_hero_fallback_1794821316763.jpg';
