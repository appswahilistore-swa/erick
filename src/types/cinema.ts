export type ContentType = 'movie' | 'series';
export type QualityLabel = 'FHD' | 'HD' | '4K' | 'SD';

export interface Movie {
  id: string;
  title: string;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  streamUrl: string;
  downloadUrl: string;
  releaseYear: number;
  categories: string[];
  duration: string;
  rating: number;
  cast: string[];
  isPublished: boolean;
  isFeatured: boolean;
  isPopular: boolean;
  isRecommended: boolean;
  requiresSubscription: boolean;
  downloadCount: number;
  contentType: ContentType;
  partCount: number;
  seasonCount: number;
  djName: string;
  qualityLabel: QualityLabel;
  bunnyVideoId?: string;
  bunnyLibraryId?: string;
  bunnyVideoStatus?: string;
  isDeleted?: boolean;
}

export interface Episode {
  id: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  description: string;
  duration: string;
  thumbnailUrl: string;
  streamUrl: string;
  downloadUrl: string;
  isPublished: boolean;
}

export interface MoviePart {
  id: string;
  partNumber: number;
  title: string;
  duration: string;
  streamUrl: string;
  downloadUrl: string;
  isPublished: boolean;
}

export interface Category {
  id: string;
  name: string;
  displayOrder: number;
  isActive: boolean;
}

export interface UserProfile {
  userId: string;
  email: string;
  displayName: string;
  photoUrl: string;
  phoneNumber: string;
  subscriptionStatus: string;
  subscriptionPlanId: string;
  subscriptionPlanName: string;
  subscriptionExpiresAt: number;
  accountStatus: string;
}

export interface ViewingHistoryItem {
  id: string;
  movieId: string;
  movieTitle: string;
  itemId: string;
  itemLabel: string;
  posterUrl: string;
  positionMs: number;
  durationMs: number;
  watchedAt: number;
}

export interface FavoriteItem {
  id: string;
  userId: string;
  movieId: string;
  movieTitle: string;
  posterUrl: string;
  releaseYear: number;
  rating: number;
  genre: string;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  userEmail: string;
  planId: string;
  planName: string;
  priceUgx: number;
  durationDays: number;
  status: string;
  paymentVerified: boolean;
  paymentReference: string;
  paymentMethod?: string;
  phoneNumber?: string;
  createdAt?: number;
  expiresAt?: number;
}

export interface DownloadRecord {
  id: string;
  userId: string;
  movieId: string;
  movieTitle: string;
  itemId: string;
  itemLabel: string;
  posterUrl: string;
  status: string;
  bytesDownloaded: number;
  totalBytes: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  targetUserId: string;
  movieId: string;
  movieTitle: string;
  posterUrl: string;
  createdAt: number;
}

export interface AppSettings {
  appName: string;
  logoText: string;
  logoUrl?: string;
  featuredMovieId: string;
  featuredBadge: string;
  announcementBanner: string;
  showSeriesSection: boolean;
  showPopularSection: boolean;
  showRomanceSection: boolean;
  showRecentSection: boolean;
  showRecommendedSection: boolean;
  supportEmail: string;
  lipaNamba?: string;
  paymentNetwork?: string;
  paymentAccountName?: string;
  paymentInstructions?: string;
  whatsappNumber?: string;
  subscriptionPlans?: SubscriptionPlanOption[];
}

export interface AdminRecord {
  adminUid: string;
  email: string;
  setupCompleted: boolean;
}

export interface SubscriptionPlanOption {
  planId: string;
  planName: string;
  priceTzs: number;
  durationDays: number;
  features: string[];
  highlighted?: boolean;
  badge?: string;
}

export interface PlaylistItem {
  itemId: string;
  itemLabel: string;
  streamUrl: string;
  downloadUrl: string;
}

export interface PlaybackSession {
  movie: Movie;
  itemId: string;
  itemLabel: string;
  streamUrl: string;
  downloadUrl: string;
  initialPositionMs: number;
  nextItem?: PlaylistItem | null;
  playlist?: PlaylistItem[];
}
