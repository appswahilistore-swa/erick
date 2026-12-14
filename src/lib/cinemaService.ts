import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AppSettings,
  Category,
  DownloadRecord,
  Episode,
  FavoriteItem,
  Movie,
  MoviePart,
  NotificationItem,
  SubscriptionRecord,
  UserProfile,
  ViewingHistoryItem,
} from '../types/cinema';
import {
  db,
  formatFirestoreErrorInfo,
  handleFirestoreError,
  isAdminEmail,
  isPermissionDeniedError,
  OperationType,
} from './firebase';
import {
  normalizeQualityLabel,
  normalizeTimestampMs,
  parseSubscriptionPlans,
} from './mediaUtils';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  appName: 'WORLD MOVIE',
  logoText: 'WORLD MOVIE',
  logoUrl: '',
  featuredMovieId: '',
  featuredBadge: 'Featured Premiere',
  announcementBanner: '',
  showSeriesSection: true,
  showPopularSection: true,
  showRomanceSection: true,
  showRecentSection: true,
  showRecommendedSection: true,
  supportEmail: '',
  lipaNamba: '',
  paymentNetwork: 'M-Pesa / Mixx by Yas / Airtel Money / HaloPesa',
  paymentAccountName: 'WORLD MOVIE',
  paymentInstructions: '',
  whatsappNumber: '',
  subscriptionPlans: undefined,
};

function parseStringList(raw: unknown, fallbackSingle?: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof fallbackSingle === 'string' && fallbackSingle.trim()) {
    return fallbackSingle
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function mapMovieDoc(id: string, data: Record<string, unknown>): Movie {
  const rawType = String(data.contentType || data.type || 'movie').toLowerCase();
  const categories = parseStringList(
    data.categories,
    data.genre || data.category
  );
  const cast = parseStringList(data.cast, data.actors);
  const rawStatus = String(data.status || '').trim().toLowerCase();
  const isDeleted =
    data.isDeleted === true ||
    data.deleted === true ||
    data.isArchived === true ||
    data.archived === true ||
    Boolean(data.deletedAt) ||
    ['deleted', 'removed', 'archived', 'trash'].includes(rawStatus);
  const isPublished =
    !isDeleted &&
    data.isPublished !== false &&
    String(data.isPublished ?? 'true').toLowerCase() !== 'false' &&
    rawStatus !== 'draft' &&
    rawStatus !== 'unpublished';

  return {
    id,
    title: String(data.title || data.name || 'Untitled'),
    description: String(data.description || data.synopsis || ''),
    posterUrl: String(
      data.posterUrl ||
        data.poster ||
        data.imageUrl ||
        data.thumbnailUrl ||
        data.coverImageOriginalUrl ||
        ''
    ),
    backdropUrl: String(
      data.backdropUrl ||
        data.bannerUrl ||
        data.coverUrl ||
        data.coverImageOriginalUrl ||
        ''
    ),
    streamUrl: String(data.streamUrl || data.videoUrl || data.url || ''),
    downloadUrl: String(data.downloadUrl || ''),
    releaseYear: Number(data.releaseYear || data.year) || new Date().getFullYear(),
    categories,
    duration: String(data.duration || ''),
    rating: Number(data.rating) || 0,
    cast,
    isPublished,
    isFeatured: Boolean(data.isFeatured),
    isPopular: Boolean(data.isPopular),
    isRecommended: Boolean(data.isRecommended),
    requiresSubscription: Boolean(data.requiresSubscription),
    downloadCount: Number(data.downloadCount) || 0,
    contentType: rawType === 'series' ? 'series' : 'movie',
    partCount: Number(data.partCount) || 0,
    seasonCount: Number(data.seasonCount) || 1,
    djName:
      String(data.djName || data.vjName || 'DJ World').trim() || 'DJ World',
    qualityLabel: normalizeQualityLabel(
      String(data.qualityLabel || data.quality || 'HD')
    ),
    bunnyVideoId: data.bunnyVideoId ? String(data.bunnyVideoId) : undefined,
    bunnyLibraryId:
      data.bunnyLibraryId != null && String(data.bunnyLibraryId).trim()
        ? String(data.bunnyLibraryId)
        : undefined,
    bunnyVideoStatus: data.bunnyVideoStatus ? String(data.bunnyVideoStatus) : undefined,
    isDeleted,
  };
}

export function subscribeMovies(
  isAdmin: boolean,
  isSignedIn: boolean,
  onData: (movies: Movie[]) => void,
  onError?: (err: Error) => void
) {
  let fallbackUnsub: (() => void) | null = null;
  let active = true;

  const sortMovies = (list: Movie[]) => {
    list.sort(
      (a, b) => b.releaseYear - a.releaseYear || a.title.localeCompare(b.title)
    );
    return list;
  };

  const primaryQuery = isAdmin
    ? query(collection(db, 'movies'))
    : query(collection(db, 'movies'), where('isPublished', '==', true));

  const tryUnfilteredFallbackIfEmpty = async () => {
    if (!isSignedIn || isAdmin || !active) return false;
    try {
      const snap = await getDocs(query(collection(db, 'movies'), limit(120)));
      if (!active) return false;
      const mapped = snap.docs
        .map((d) => mapMovieDoc(d.id, d.data()))
        .filter((m) => m.isPublished);
      if (mapped.length > 0) {
        onData(sortMovies(mapped));
        return true;
      }
    } catch {
      // Rules strictly enforce where('isPublished', '==', true)
    }
    return false;
  };

  const unsub = onSnapshot(
    primaryQuery,
    async (snapshot) => {
      const list = sortMovies(
        snapshot.docs.map((d) => mapMovieDoc(d.id, d.data()))
      );
      if (list.length === 0 && isSignedIn && !isAdmin) {
        const foundFallback = await tryUnfilteredFallbackIfEmpty();
        if (foundFallback) return;
      }
      if (active) onData(list);
    },
    (error) => {
      if (isAdmin && isPermissionDeniedError(error)) {
        fallbackUnsub = onSnapshot(
          query(collection(db, 'movies'), where('isPublished', '==', true)),
          (snap) => {
            if (!active) return;
            onData(
              sortMovies(snap.docs.map((d) => mapMovieDoc(d.id, d.data())))
            );
          },
          (fallbackErr) => {
            console.error(
              'Firestore Error: ',
              JSON.stringify(
                formatFirestoreErrorInfo(
                  fallbackErr,
                  OperationType.LIST,
                  'movies'
                )
              )
            );
            onError?.(fallbackErr);
          }
        );
        return;
      }
      console.error(
        'Firestore Error: ',
        JSON.stringify(
          formatFirestoreErrorInfo(error, OperationType.LIST, 'movies')
        )
      );
      onError?.(error);
    }
  );

  return () => {
    active = false;
    unsub();
    if (fallbackUnsub) fallbackUnsub();
  };
}

export function subscribeCategories(
  includeInactive: boolean,
  isSignedIn: boolean,
  onData: (categories: Category[]) => void
) {
  let fallbackUnsub: (() => void) | null = null;
  let active = true;

  const mapSnap = (docs: { id: string; data: () => Record<string, unknown> }[]) => {
    const list = docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || data.title || ''),
        displayOrder: Number(data.displayOrder) || 0,
        isActive: data.isActive !== false,
      };
    });
    list.sort(
      (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name)
    );
    return list;
  };

  const q = includeInactive
    ? query(collection(db, 'categories'))
    : query(collection(db, 'categories'), where('isActive', '==', true));

  const unsub = onSnapshot(
    q,
    async (snapshot) => {
      const list = mapSnap(snapshot.docs);
      if (list.length === 0 && isSignedIn && !includeInactive) {
        try {
          const fallbackSnap = await getDocs(
            query(collection(db, 'categories'), limit(50))
          );
          if (active && fallbackSnap.docs.length > 0) {
            onData(mapSnap(fallbackSnap.docs).filter((c) => c.isActive));
            return;
          }
        } catch {
          // Rules enforce active filter
        }
      }
      if (active) onData(list);
    },
    (error) => {
      if (includeInactive && isPermissionDeniedError(error)) {
        fallbackUnsub = onSnapshot(
          query(collection(db, 'categories'), where('isActive', '==', true)),
          (snap) => {
            if (active) onData(mapSnap(snap.docs));
          },
          () => {
            if (active) onData([]);
          }
        );
        return;
      }
      if (isSignedIn || !isPermissionDeniedError(error)) {
        console.warn(
          'subscribeCategories:',
          JSON.stringify(
            formatFirestoreErrorInfo(error, OperationType.LIST, 'categories')
          )
        );
      }
      if (active) onData([]);
    }
  );

  return () => {
    active = false;
    unsub();
    if (fallbackUnsub) fallbackUnsub();
  };
}

export function subscribeAppSettings(
  onData: (settings: AppSettings) => void
) {
  return onSnapshot(
    doc(db, 'app_settings', 'main'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_APP_SETTINGS);
        return;
      }
      const d = snap.data();
      onData({
        appName: String(d.appName || 'WORLD MOVIE'),
        logoText: String(d.logoText || d.appName || 'WORLD MOVIE'),
        logoUrl: String(d.logoUrl || ''),
        featuredMovieId: String(d.featuredMovieId || ''),
        featuredBadge: String(d.featuredBadge || 'Featured Premiere'),
        announcementBanner: String(d.announcementBanner || ''),
        showSeriesSection: d.showSeriesSection !== false,
        showPopularSection: d.showPopularSection !== false,
        showRomanceSection: d.showRomanceSection !== false,
        showRecentSection: d.showRecentSection !== false,
        showRecommendedSection: d.showRecommendedSection !== false,
        supportEmail: String(d.supportEmail || ''),
        lipaNamba: String(d.lipaNamba || d.paymentCode || ''),
        paymentNetwork: String(
          d.paymentNetwork || DEFAULT_APP_SETTINGS.paymentNetwork || ''
        ),
        paymentAccountName: String(
          d.paymentAccountName || d.appName || 'WORLD MOVIE'
        ),
        paymentInstructions: String(d.paymentInstructions || ''),
        whatsappNumber: String(d.whatsappNumber || ''),
        subscriptionPlans: parseSubscriptionPlans(d.subscriptionPlans),
      });
    },
    (error) => {
      if (!isPermissionDeniedError(error)) {
        console.warn(
          'subscribeAppSettings:',
          JSON.stringify(
            formatFirestoreErrorInfo(
              error,
              OperationType.GET,
              'app_settings/main'
            )
          )
        );
      }
      onData(DEFAULT_APP_SETTINGS);
    }
  );
}

export function subscribeNotifications(
  uid: string | null,
  isAdmin: boolean,
  onData: (items: NotificationItem[]) => void
) {
  let fallbackUnsub: (() => void) | null = null;
  let active = true;

  const mapNotifs = (
    docs: { id: string; data: () => Record<string, unknown> }[]
  ) => {
    const list: NotificationItem[] = [];
    docs.forEach((d) => {
      const data = d.data();
      const target = String(data.targetUserId || '');
      const isGlobal = !target || target === 'all';
      const isForUser = uid && target === uid;
      if (isAdmin || isGlobal || isForUser) {
        list.push({
          id: d.id,
          title: String(data.title || 'Update'),
          message: String(data.message || ''),
          type: String(data.type || 'general'),
          targetUserId: target,
          movieId: String(data.movieId || ''),
          movieTitle: String(data.movieTitle || ''),
          posterUrl: String(data.posterUrl || ''),
          createdAt: normalizeTimestampMs(data.createdAt) || Date.now(),
        });
      }
    });
    list.sort((a, b) => b.createdAt - a.createdAt);
    return list;
  };

  const targets = uid ? ['', 'all', uid] : ['', 'all'];
  const filteredQuery = query(
    collection(db, 'notifications'),
    where('targetUserId', 'in', targets),
    orderBy('createdAt', 'desc'),
    limit(120)
  );
  const unorderedFilteredQuery = query(
    collection(db, 'notifications'),
    where('targetUserId', 'in', targets),
    limit(120)
  );
  const primaryQuery = isAdmin
    ? query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(150))
    : filteredQuery;

  const unsub = onSnapshot(
    primaryQuery,
    async (snapshot) => {
      const mapped = mapNotifs(snapshot.docs);
      if (mapped.length === 0 && uid && !isAdmin) {
        try {
          const allSnap = await getDocs(
            query(collection(db, 'notifications'), limit(50))
          );
          if (active && allSnap.docs.length > 0) {
            onData(mapNotifs(allSnap.docs));
            return;
          }
        } catch {
          // Rules enforce targetUserId query
        }
      }
      if (active) onData(mapped);
    },
    () => {
      if (isAdmin) {
        fallbackUnsub = onSnapshot(
          unorderedFilteredQuery,
          (snap) => {
            if (active) onData(mapNotifs(snap.docs));
          },
          () => {
            if (active) onData([]);
          }
        );
      } else if (uid) {
        fallbackUnsub = onSnapshot(
          query(collection(db, 'notifications'), where('targetUserId', '==', uid), limit(80)),
          (snap) => {
            if (active) onData(mapNotifs(snap.docs));
          },
          () => {
            if (active) onData([]);
          }
        );
      } else {
        fallbackUnsub = onSnapshot(
          unorderedFilteredQuery,
          (snap) => {
            if (active) onData(mapNotifs(snap.docs));
          },
          () => {
            if (active) onData([]);
          }
        );
      }
    }
  );

  return () => {
    active = false;
    unsub();
    if (fallbackUnsub) fallbackUnsub();
  };
}

export async function ensureUserDocument(user: User): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        userId: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email?.split('@')[0] || 'Viewer',
        photoUrl: user.photoURL || '',
        phoneNumber: user.phoneNumber || '',
        subscriptionStatus: 'free',
        subscriptionPlanId: '',
        subscriptionPlanName: '',
        subscriptionExpiresAt: 0,
        accountStatus: 'active',
      });
    } else {
      const data = snap.data();
      const updates: Record<string, unknown> = {};
      if (!data.displayName && user.displayName)
        updates.displayName = user.displayName;
      if (!data.photoUrl && user.photoURL) updates.photoUrl = user.photoURL;
      if (!data.email && user.email) updates.email = user.email;
      if (Object.keys(updates).length > 0) {
        await updateDoc(userRef, updates);
      }
    }

    if (isAdminEmail(user.email)) {
      const adminRef = doc(db, 'admins', user.uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          adminUid: user.uid,
          email: user.email || '',
          setupCompleted: true,
        });
      }
    }
  } catch (error) {
    console.warn(
      'ensureUserDocument:',
      JSON.stringify(
        formatFirestoreErrorInfo(
          error,
          OperationType.WRITE,
          `users/${user.uid}`
        )
      )
    );
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
) {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        userId: String(d.userId || uid),
        email: String(d.email || ''),
        displayName: String(d.displayName || ''),
        photoUrl: String(d.photoUrl || ''),
        phoneNumber: String(d.phoneNumber || ''),
        subscriptionStatus: String(d.subscriptionStatus || 'free'),
        subscriptionPlanId: String(d.subscriptionPlanId || ''),
        subscriptionPlanName: String(d.subscriptionPlanName || ''),
        subscriptionExpiresAt: normalizeTimestampMs(d.subscriptionExpiresAt),
        accountStatus: String(d.accountStatus || 'active'),
      });
    },
    (error) => {
      console.error(
        'Firestore Error: ',
        JSON.stringify(
          formatFirestoreErrorInfo(error, OperationType.GET, `users/${uid}`)
        )
      );
      onData(null);
      onError?.(error);
    }
  );
}

export function subscribeViewingHistory(
  uid: string,
  onData: (items: ViewingHistoryItem[]) => void
) {
  const path = `users/${uid}/viewing_history`;
  return onSnapshot(
    query(collection(db, path)),
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          movieId: String(data.movieId || ''),
          movieTitle: String(data.movieTitle || ''),
          itemId: String(data.itemId || ''),
          itemLabel: String(data.itemLabel || ''),
          posterUrl: String(data.posterUrl || ''),
          positionMs: Number(data.positionMs) || 0,
          durationMs: Number(data.durationMs) || 0,
          watchedAt: normalizeTimestampMs(data.watchedAt),
        };
      });
      list.sort((a, b) => b.watchedAt - a.watchedAt);
      onData(list);
    },
    (error) => {
      console.error(
        'Firestore Error: ',
        JSON.stringify(
          formatFirestoreErrorInfo(error, OperationType.LIST, path)
        )
      );
    }
  );
}

export function subscribeFavorites(
  uid: string,
  onData: (items: FavoriteItem[]) => void
) {
  const q = query(collection(db, 'favorites'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || uid),
          movieId: String(data.movieId || ''),
          movieTitle: String(data.movieTitle || ''),
          posterUrl: String(data.posterUrl || ''),
          releaseYear: Number(data.releaseYear) || 0,
          rating: Number(data.rating) || 0,
          genre: String(data.genre || ''),
        };
      });
      onData(list);
    },
    (error) => {
      console.error(
        'Firestore Error: ',
        JSON.stringify(
          formatFirestoreErrorInfo(error, OperationType.LIST, 'favorites')
        )
      );
    }
  );
}

export function subscribeUserDownloads(
  uid: string,
  onData: (items: DownloadRecord[]) => void
) {
  const q = query(collection(db, 'downloads'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || uid),
          movieId: String(data.movieId || ''),
          movieTitle: String(data.movieTitle || ''),
          itemId: String(data.itemId || ''),
          itemLabel: String(data.itemLabel || ''),
          posterUrl: String(data.posterUrl || ''),
          status: String(data.status || 'completed'),
          bytesDownloaded: Number(data.bytesDownloaded) || 0,
          totalBytes: Number(data.totalBytes) || 0,
        };
      });
      onData(list);
    },
    (error) => {
      console.error(
        'Firestore Error: ',
        JSON.stringify(
          formatFirestoreErrorInfo(error, OperationType.LIST, 'downloads')
        )
      );
    }
  );
}

export function subscribeUserSubscriptions(
  uid: string,
  onData: (items: SubscriptionRecord[]) => void
) {
  const q = query(collection(db, 'subscriptions'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || uid),
          userEmail: String(data.userEmail || ''),
          planId: String(data.planId || ''),
          planName: String(data.planName || ''),
          priceUgx: Number(data.priceUgx ?? data.priceTzs ?? data.amount) || 0,
          durationDays: Number(data.durationDays) || 0,
          status: String(data.status || 'pending'),
          paymentVerified: Boolean(data.paymentVerified),
          paymentReference: String(data.paymentReference || ''),
          paymentMethod: data.paymentMethod ? String(data.paymentMethod) : undefined,
          phoneNumber: data.phoneNumber ? String(data.phoneNumber) : undefined,
          createdAt: normalizeTimestampMs(data.createdAt),
          expiresAt: normalizeTimestampMs(data.expiresAt),
        };
      });
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      onData(list);
    },
    (error) => {
      console.error(
        'Firestore Error: ',
        JSON.stringify(
          formatFirestoreErrorInfo(error, OperationType.LIST, 'subscriptions')
        )
      );
    }
  );
}

export async function fetchMovieEpisodes(
  movieId: string,
  includeUnpublished = false
): Promise<Episode[]> {
  const path = `movies/${movieId}/episodes`;
  try {
    const snap = includeUnpublished
      ? await getDocs(collection(db, path))
      : await getDocs(
          query(collection(db, path), where('isPublished', '==', true))
        ).catch(() => getDocs(collection(db, path)));

    const items = snap.docs
      .map((d) => {
        const data = d.data();
        const subStatus = String(data.status || '').trim().toLowerCase();
        const subDeleted =
          data.isDeleted === true ||
          data.deleted === true ||
          Boolean(data.deletedAt) ||
          ['deleted', 'removed', 'archived', 'trash'].includes(subStatus);
        return {
          id: d.id,
          seasonNumber: Number(data.seasonNumber) || 1,
          episodeNumber: Number(data.episodeNumber) || 1,
          title: String(data.title || `Episode ${data.episodeNumber || 1}`),
          description: String(data.description || ''),
          duration: String(data.duration || ''),
          thumbnailUrl: String(data.thumbnailUrl || ''),
          streamUrl: String(data.streamUrl || ''),
          downloadUrl: String(data.downloadUrl || ''),
          isPublished: !subDeleted && data.isPublished !== false,
        };
      })
      .filter((ep) => includeUnpublished || ep.isPublished);

    items.sort(
      (a, b) =>
        a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber
    );
    return items;
  } catch (error) {
    console.error(
      'Firestore Error: ',
      JSON.stringify(formatFirestoreErrorInfo(error, OperationType.LIST, path))
    );
    return [];
  }
}

export async function fetchMovieParts(
  movieId: string,
  includeUnpublished = false
): Promise<MoviePart[]> {
  const path = `movies/${movieId}/parts`;
  try {
    const snap = includeUnpublished
      ? await getDocs(collection(db, path))
      : await getDocs(
          query(collection(db, path), where('isPublished', '==', true))
        ).catch(() => getDocs(collection(db, path)));

    const items = snap.docs
      .map((d) => {
        const data = d.data();
        const subStatus = String(data.status || '').trim().toLowerCase();
        const subDeleted =
          data.isDeleted === true ||
          data.deleted === true ||
          Boolean(data.deletedAt) ||
          ['deleted', 'removed', 'archived', 'trash'].includes(subStatus);
        return {
          id: d.id,
          partNumber: Number(data.partNumber) || 1,
          title: String(data.title || `Part ${data.partNumber || 1}`),
          duration: String(data.duration || ''),
          streamUrl: String(data.streamUrl || ''),
          downloadUrl: String(data.downloadUrl || ''),
          isPublished: !subDeleted && data.isPublished !== false,
        };
      })
      .filter((p) => includeUnpublished || p.isPublished);

    items.sort((a, b) => a.partNumber - b.partNumber);
    return items;
  } catch (error) {
    console.error(
      'Firestore Error: ',
      JSON.stringify(formatFirestoreErrorInfo(error, OperationType.LIST, path))
    );
    return [];
  }
}

export async function toggleFavorite(
  uid: string,
  movie: Movie,
  isCurrentlyFavorite: boolean
): Promise<void> {
  const docId = `${uid}_${movie.id}`;
  const ref = doc(db, 'favorites', docId);
  try {
    if (isCurrentlyFavorite) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        userId: uid,
        movieId: movie.id,
        movieTitle: movie.title,
        posterUrl: movie.posterUrl,
        releaseYear: movie.releaseYear,
        rating: movie.rating,
        genre: movie.categories[0] || '',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `favorites/${docId}`);
  }
}

export async function saveViewingHistory(
  uid: string,
  payload: Omit<ViewingHistoryItem, 'id'>
): Promise<void> {
  const historyDocId = `${payload.movieId}_${payload.itemId || 'main'}`.replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const path = `users/${uid}/viewing_history/${historyDocId}`;
  try {
    await setDoc(doc(db, path), payload, { merge: true });
  } catch (error) {
    console.error(
      'Firestore Error: ',
      JSON.stringify(formatFirestoreErrorInfo(error, OperationType.WRITE, path))
    );
  }
}

export async function recordDownloadActivity(
  uid: string,
  movie: Movie,
  itemId: string,
  itemLabel: string
): Promise<void> {
  const dlDocId = `${uid}_${movie.id}_${itemId || 'main'}`.replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  try {
    await setDoc(doc(db, 'downloads', dlDocId), {
      userId: uid,
      movieId: movie.id,
      movieTitle: movie.title,
      itemId: itemId || 'main',
      itemLabel: itemLabel || 'Full Movie',
      posterUrl: movie.posterUrl,
      status: 'completed',
      bytesDownloaded: 100,
      totalBytes: 100,
    });
    await updateDoc(doc(db, 'movies', movie.id), {
      downloadCount: increment(1),
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `downloads/${dlDocId}`);
  }
}

export async function deleteDownloadRecord(downloadId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'downloads', downloadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `downloads/${downloadId}`);
  }
}

export async function deleteFavoriteById(favoriteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'favorites', favoriteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `favorites/${favoriteId}`);
  }
}

export async function deleteViewingHistoryItem(
  uid: string,
  historyId: string
): Promise<void> {
  const path = `users/${uid}/viewing_history/${historyId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cleanupUserStaleRecords(
  uid: string,
  favoriteIds: string[],
  historyIds: string[],
  downloadIds: string[]
): Promise<void> {
  const refs = [
    ...favoriteIds.map((id) => doc(db, 'favorites', id)),
    ...historyIds.map((id) => doc(db, `users/${uid}/viewing_history`, id)),
    ...downloadIds.map((id) => doc(db, 'downloads', id)),
  ];
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}

export async function submitSubscriptionRequest(
  user: User,
  planId: string,
  planName: string,
  priceTzs: number,
  durationDays: number,
  paymentReference: string,
  paymentMethod?: string,
  phoneNumber?: string
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      userId: user.uid,
      userEmail: user.email || '',
      planId,
      planName,
      priceUgx: priceTzs,
      durationDays,
      status: 'pending',
      paymentVerified: false,
      paymentReference: paymentReference.trim(),
      createdAt: Date.now(),
    };
    if (paymentMethod?.trim()) payload.paymentMethod = paymentMethod.trim();
    if (phoneNumber?.trim()) payload.phoneNumber = phoneNumber.trim();
    await addDoc(collection(db, 'subscriptions'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'subscriptions');
  }
}

export async function updateUserPhone(uid: string, phoneNumber: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), { phoneNumber: phoneNumber.trim() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// ---------------- ADMIN OPERATIONS ----------------

export async function saveMovieAdmin(
  movieId: string | null,
  payload: Omit<Movie, 'id'>
): Promise<string> {
  const cleanPayload: Record<string, unknown> = {
    title: payload.title,
    description: payload.description,
    posterUrl: payload.posterUrl,
    backdropUrl: payload.backdropUrl,
    streamUrl: payload.streamUrl,
    downloadUrl: payload.downloadUrl,
    releaseYear: payload.releaseYear,
    categories: payload.categories,
    duration: payload.duration,
    rating: payload.rating,
    cast: payload.cast,
    isPublished: payload.isPublished,
    isFeatured: payload.isFeatured,
    isPopular: payload.isPopular,
    isRecommended: payload.isRecommended,
    requiresSubscription: payload.requiresSubscription,
    downloadCount: payload.downloadCount,
    contentType: payload.contentType,
    partCount: payload.partCount,
    seasonCount: payload.seasonCount,
    djName: payload.djName,
    qualityLabel: payload.qualityLabel,
    updatedAt: Date.now(),
  };
  if (payload.bunnyVideoId) cleanPayload.bunnyVideoId = payload.bunnyVideoId;
  if (payload.bunnyLibraryId !== undefined) cleanPayload.bunnyLibraryId = payload.bunnyLibraryId;
  if (payload.bunnyVideoStatus) cleanPayload.bunnyVideoStatus = payload.bunnyVideoStatus;
  if (payload.isPublished) {
    cleanPayload.isDeleted = false;
    cleanPayload.deleted = false;
  }
  if (!movieId) cleanPayload.createdAt = Date.now();

  try {
    if (movieId) {
      await setDoc(doc(db, 'movies', movieId), cleanPayload, { merge: true });
      return movieId;
    }
    const created = await addDoc(collection(db, 'movies'), cleanPayload);
    return created.id;
  } catch (error) {
    handleFirestoreError(
      error,
      movieId ? OperationType.UPDATE : OperationType.CREATE,
      movieId ? `movies/${movieId}` : 'movies'
    );
  }
}

export async function deleteMovieAdmin(movieId: string): Promise<void> {
  try {
    const [epSnap, partSnap, notifSnap, settingsSnap] = await Promise.all([
      getDocs(collection(db, `movies/${movieId}/episodes`)).catch(() => null),
      getDocs(collection(db, `movies/${movieId}/parts`)).catch(() => null),
      getDocs(
        query(collection(db, 'notifications'), where('movieId', '==', movieId))
      ).catch(() => null),
      getDoc(doc(db, 'app_settings', 'main')).catch(() => null),
    ]);

    const refsToDelete = [
      ...(epSnap?.docs.map((d) => d.ref) || []),
      ...(partSnap?.docs.map((d) => d.ref) || []),
      ...(notifSnap?.docs.map((d) => d.ref) || []),
      doc(db, 'movies', movieId),
    ];

    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      refsToDelete.slice(i, i + 400).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }

    if (settingsSnap?.exists() && settingsSnap.data()?.featuredMovieId === movieId) {
      await setDoc(
        doc(db, 'app_settings', 'main'),
        { featuredMovieId: '', updatedAt: Date.now() },
        { merge: true }
      ).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `movies/${movieId}`);
  }
}

export async function saveEpisodeAdmin(
  movieId: string,
  episodeId: string | null,
  payload: Omit<Episode, 'id'>
): Promise<void> {
  const path = `movies/${movieId}/episodes`;
  try {
    if (episodeId) {
      await setDoc(doc(db, path, episodeId), payload, { merge: true });
    } else {
      await addDoc(collection(db, path), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteEpisodeAdmin(movieId: string, episodeId: string): Promise<void> {
  const path = `movies/${movieId}/episodes/${episodeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function savePartAdmin(
  movieId: string,
  partId: string | null,
  payload: Omit<MoviePart, 'id'>
): Promise<void> {
  const path = `movies/${movieId}/parts`;
  try {
    if (partId) {
      await setDoc(doc(db, path, partId), payload, { merge: true });
    } else {
      await addDoc(collection(db, path), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePartAdmin(movieId: string, partId: string): Promise<void> {
  const path = `movies/${movieId}/parts/${partId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCategoryAdmin(
  categoryId: string | null,
  payload: Omit<Category, 'id'>
): Promise<void> {
  try {
    if (categoryId) {
      await setDoc(doc(db, 'categories', categoryId), payload, { merge: true });
    } else {
      await addDoc(collection(db, 'categories'), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'categories');
  }
}

export async function deleteCategoryAdmin(categoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        userId: String(data.userId || d.id),
        email: String(data.email || ''),
        displayName: String(data.displayName || ''),
        photoUrl: String(data.photoUrl || ''),
        phoneNumber: String(data.phoneNumber || ''),
        subscriptionStatus: String(data.subscriptionStatus || 'free'),
        subscriptionPlanId: String(data.subscriptionPlanId || ''),
        subscriptionPlanName: String(data.subscriptionPlanName || ''),
        subscriptionExpiresAt: normalizeTimestampMs(data.subscriptionExpiresAt),
        accountStatus: String(data.accountStatus || 'active'),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchAllSubscriptionsAdmin(): Promise<SubscriptionRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'subscriptions'));
    const list = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || ''),
        userEmail: String(data.userEmail || ''),
        planId: String(data.planId || ''),
        planName: String(data.planName || ''),
        priceUgx: Number(data.priceUgx ?? data.priceTzs ?? data.amount) || 0,
        durationDays: Number(data.durationDays) || 30,
        status: String(data.status || 'pending'),
        paymentVerified: Boolean(data.paymentVerified),
        paymentReference: String(data.paymentReference || ''),
        paymentMethod: data.paymentMethod ? String(data.paymentMethod) : undefined,
        phoneNumber: data.phoneNumber ? String(data.phoneNumber) : undefined,
        createdAt: normalizeTimestampMs(data.createdAt),
        expiresAt: normalizeTimestampMs(data.expiresAt),
      };
    });
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'subscriptions');
  }
}

export async function activateSubscriptionAdmin(
  sub: SubscriptionRecord | null,
  targetUser: { userId: string; email: string },
  plan: { planId: string; planName: string; priceTzs: number; durationDays: number },
  paymentReference = 'ADMIN_ACTIVATED'
): Promise<void> {
  const expiresAt = Date.now() + plan.durationDays * 24 * 60 * 60 * 1000;
  try {
    const batch = writeBatch(db);
    if (sub) {
      batch.update(doc(db, 'subscriptions', sub.id), {
        status: 'active',
        paymentVerified: true,
        expiresAt,
        updatedAt: Date.now(),
      });
    } else {
      const newSubRef = doc(collection(db, 'subscriptions'));
      batch.set(newSubRef, {
        userId: targetUser.userId,
        userEmail: targetUser.email,
        planId: plan.planId,
        planName: plan.planName,
        priceUgx: plan.priceTzs,
        durationDays: plan.durationDays,
        status: 'active',
        paymentVerified: true,
        paymentReference,
        createdAt: Date.now(),
        expiresAt,
      });
    }
    batch.set(
      doc(db, 'users', targetUser.userId),
      {
        subscriptionStatus: 'active',
        subscriptionPlanId: plan.planId,
        subscriptionPlanName: plan.planName,
        subscriptionExpiresAt: expiresAt,
      },
      { merge: true }
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'subscriptions');
  }
}

export async function revokeUserSubscriptionAdmin(userId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', userId), {
      subscriptionStatus: 'free',
      subscriptionPlanId: '',
      subscriptionPlanName: '',
      subscriptionExpiresAt: 0,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function toggleUserAccountStatusAdmin(
  userId: string,
  nextStatus: 'active' | 'suspended'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', userId), { accountStatus: nextStatus });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function broadcastNotificationAdmin(
  payload: Omit<NotificationItem, 'id' | 'createdAt'>
): Promise<void> {
  try {
    await addDoc(collection(db, 'notifications'), {
      ...payload,
      createdAt: Date.now(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}

export async function deleteNotificationAdmin(notificationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `notifications/${notificationId}`
    );
  }
}

export async function purgeOrphanedNotificationsAdmin(
  validMovieIds: Set<string>
): Promise<number> {
  try {
    const snap = await getDocs(collection(db, 'notifications'));
    const orphanRefs = snap.docs
      .filter((d) => {
        const movieId = String(d.data().movieId || '').trim();
        return movieId !== '' && !validMovieIds.has(movieId);
      })
      .map((d) => d.ref);

    for (let i = 0; i < orphanRefs.length; i += 400) {
      const batch = writeBatch(db);
      orphanRefs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
    return orphanRefs.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'notifications');
  }
}

export async function saveAppSettingsAdmin(settings: AppSettings): Promise<void> {
  const payload: Record<string, unknown> = {
    appName: settings.appName,
    logoText: settings.logoText,
    logoUrl: settings.logoUrl || '',
    featuredMovieId: settings.featuredMovieId,
    featuredBadge: settings.featuredBadge,
    announcementBanner: settings.announcementBanner,
    showSeriesSection: settings.showSeriesSection,
    showPopularSection: settings.showPopularSection,
    showRomanceSection: settings.showRomanceSection,
    showRecentSection: settings.showRecentSection,
    showRecommendedSection: settings.showRecommendedSection,
    supportEmail: settings.supportEmail,
    lipaNamba: settings.lipaNamba || '',
    paymentNetwork: settings.paymentNetwork || '',
    paymentAccountName: settings.paymentAccountName || '',
    paymentInstructions: settings.paymentInstructions || '',
    whatsappNumber: settings.whatsappNumber || '',
    updatedAt: Date.now(),
  };
  if (Array.isArray(settings.subscriptionPlans) && settings.subscriptionPlans.length > 0) {
    payload.subscriptionPlans = settings.subscriptionPlans.map((p) => ({
      planId: p.planId,
      planName: p.planName,
      priceTzs: Number(p.priceTzs) || 0,
      durationDays: Number(p.durationDays) || 30,
      features: Array.isArray(p.features) ? p.features : [],
      highlighted: Boolean(p.highlighted),
      badge: p.badge || '',
    }));
  }
  try {
    await setDoc(doc(db, 'app_settings', 'main'), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'app_settings/main');
  }
}
