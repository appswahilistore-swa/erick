import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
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
import { db, handleFirestoreError, isAdminEmail, OperationType } from './firebase';
import { normalizeQualityLabel } from './mediaUtils';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  appName: 'WORLD MOVIE',
  logoText: 'WORLD MOVIE',
  featuredMovieId: '',
  featuredBadge: 'Featured Premiere',
  announcementBanner: '',
  showSeriesSection: true,
  showPopularSection: true,
  showRomanceSection: true,
  showRecentSection: true,
  showRecommendedSection: true,
  supportEmail: '',
};

function mapMovieDoc(id: string, data: Record<string, unknown>): Movie {
  const rawType = String(data.contentType || 'movie').toLowerCase();
  return {
    id,
    title: String(data.title || 'Untitled'),
    description: String(data.description || ''),
    posterUrl: String(data.posterUrl || ''),
    backdropUrl: String(data.backdropUrl || ''),
    streamUrl: String(data.streamUrl || ''),
    downloadUrl: String(data.downloadUrl || ''),
    releaseYear: Number(data.releaseYear) || new Date().getFullYear(),
    categories: Array.isArray(data.categories)
      ? data.categories.map((c) => String(c))
      : [],
    duration: String(data.duration || ''),
    rating: Number(data.rating) || 0,
    cast: Array.isArray(data.cast) ? data.cast.map((c) => String(c)) : [],
    isPublished: data.isPublished !== false,
    isFeatured: Boolean(data.isFeatured),
    isPopular: Boolean(data.isPopular),
    isRecommended: Boolean(data.isRecommended),
    requiresSubscription: Boolean(data.requiresSubscription),
    downloadCount: Number(data.downloadCount) || 0,
    contentType: rawType === 'series' ? 'series' : 'movie',
    partCount: Number(data.partCount) || 0,
    seasonCount: Number(data.seasonCount) || 1,
    djName: String(data.djName || 'DJ World').trim() || 'DJ World',
    qualityLabel: normalizeQualityLabel(String(data.qualityLabel || 'HD')),
  };
}

export function subscribeMovies(
  isAdmin: boolean,
  onData: (movies: Movie[]) => void,
  onError?: (err: Error) => void
) {
  let fallbackUnsub: (() => void) | null = null;
  const primaryQuery = isAdmin
    ? query(collection(db, 'movies'))
    : query(collection(db, 'movies'), where('isPublished', '==', true));

  const unsub = onSnapshot(
    primaryQuery,
    (snapshot) => {
      const list = snapshot.docs.map((d) => mapMovieDoc(d.id, d.data()));
      list.sort(
        (a, b) => b.releaseYear - a.releaseYear || a.title.localeCompare(b.title)
      );
      onData(list);
    },
    (error) => {
      if (isAdmin && (error as { code?: string }).code === 'permission-denied') {
        fallbackUnsub = onSnapshot(
          query(collection(db, 'movies'), where('isPublished', '==', true)),
          (snap) => {
            const list = snap.docs.map((d) => mapMovieDoc(d.id, d.data()));
            list.sort(
              (a, b) =>
                b.releaseYear - a.releaseYear || a.title.localeCompare(b.title)
            );
            onData(list);
          },
          () => onError?.(error)
        );
        return;
      }
      if (onError) onError(error);
      else console.warn('subscribeMovies:', error.message);
    }
  );

  return () => {
    unsub();
    if (fallbackUnsub) fallbackUnsub();
  };
}

export function subscribeCategories(
  includeInactive: boolean,
  onData: (categories: Category[]) => void
) {
  let fallbackUnsub: (() => void) | null = null;
  const mapSnap = (docs: { id: string; data: () => Record<string, unknown> }[]) => {
    const list = docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || ''),
        displayOrder: Number(data.displayOrder) || 0,
        isActive: data.isActive !== false,
      };
    });
    list.sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
    return list;
  };

  const q = includeInactive
    ? query(collection(db, 'categories'), orderBy('displayOrder', 'asc'))
    : query(collection(db, 'categories'), where('isActive', '==', true));

  const unsub = onSnapshot(
    q,
    (snapshot) => onData(mapSnap(snapshot.docs)),
    (error) => {
      if (includeInactive && (error as { code?: string }).code === 'permission-denied') {
        fallbackUnsub = onSnapshot(
          query(collection(db, 'categories'), where('isActive', '==', true)),
          (snap) => onData(mapSnap(snap.docs)),
          () => onData([])
        );
        return;
      }
      onData([]);
    }
  );

  return () => {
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
        featuredMovieId: String(d.featuredMovieId || ''),
        featuredBadge: String(d.featuredBadge || 'Featured'),
        announcementBanner: String(d.announcementBanner || ''),
        showSeriesSection: d.showSeriesSection !== false,
        showPopularSection: d.showPopularSection !== false,
        showRomanceSection: d.showRomanceSection !== false,
        showRecentSection: d.showRecentSection !== false,
        showRecommendedSection: d.showRecommendedSection !== false,
        supportEmail: String(d.supportEmail || ''),
      });
    },
    () => {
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

  const mapNotifs = (docs: { id: string; data: () => Record<string, unknown> }[]) => {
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
          createdAt:
            typeof data.createdAt === 'number'
              ? data.createdAt
              : (data.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ||
                Date.now(),
        });
      }
    });
    list.sort((a, b) => b.createdAt - a.createdAt);
    return list;
  };

  const targets = uid ? ['', 'all', uid] : ['', 'all'];
  const filteredQuery = query(
    collection(db, 'notifications'),
    where('targetUserId', 'in', targets)
  );
  const primaryQuery = isAdmin
    ? query(collection(db, 'notifications'))
    : filteredQuery;

  const unsub = onSnapshot(
    primaryQuery,
    (snapshot) => onData(mapNotifs(snapshot.docs)),
    () => {
      if (isAdmin) {
        fallbackUnsub = onSnapshot(
          filteredQuery,
          (snap) => onData(mapNotifs(snap.docs)),
          () => onData([])
        );
      } else if (uid) {
        fallbackUnsub = onSnapshot(
          query(collection(db, 'notifications'), where('targetUserId', '==', uid)),
          (snap) => onData(mapNotifs(snap.docs)),
          () => onData([])
        );
      } else {
        onData([]);
      }
    }
  );

  return () => {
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
      if (!data.displayName && user.displayName) updates.displayName = user.displayName;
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
    console.error('ensureUserDocument error:', error);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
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
        subscriptionExpiresAt: Number(d.subscriptionExpiresAt) || 0,
        accountStatus: String(d.accountStatus || 'active'),
      });
    },
    (error) => handleFirestoreError(error, OperationType.GET, `users/${uid}`)
  );
}

export function subscribeViewingHistory(
  uid: string,
  onData: (items: ViewingHistoryItem[]) => void
) {
  const path = `users/${uid}/viewing_history`;
  return onSnapshot(
    query(collection(db, path), orderBy('watchedAt', 'desc')),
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
          watchedAt: Number(data.watchedAt) || 0,
        };
      });
      onData(list);
    },
    (error) => {
      console.error('subscribeViewingHistory error:', error);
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
      console.error('subscribeFavorites error:', error);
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
      console.error('subscribeUserDownloads error:', error);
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
          priceUgx: Number(data.priceUgx) || 0,
          durationDays: Number(data.durationDays) || 0,
          status: String(data.status || 'pending'),
          paymentVerified: Boolean(data.paymentVerified),
          paymentReference: String(data.paymentReference || ''),
        };
      });
      onData(list);
    },
    (error) => {
      console.error('subscribeUserSubscriptions error:', error);
    }
  );
}

export async function fetchMovieEpisodes(
  movieId: string,
  includeUnpublished = false
): Promise<Episode[]> {
  const path = `movies/${movieId}/episodes`;
  try {
    const snap = await getDocs(collection(db, path));
    const items = snap.docs
      .map((d) => {
        const data = d.data();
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
          isPublished: data.isPublished !== false,
        };
      })
      .filter((ep) => includeUnpublished || ep.isPublished);

    items.sort(
      (a, b) =>
        a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber
    );
    return items;
  } catch (error) {
    console.error('fetchMovieEpisodes error:', error);
    return [];
  }
}

export async function fetchMovieParts(
  movieId: string,
  includeUnpublished = false
): Promise<MoviePart[]> {
  const path = `movies/${movieId}/parts`;
  try {
    const snap = await getDocs(collection(db, path));
    const items = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          partNumber: Number(data.partNumber) || 1,
          title: String(data.title || `Part ${data.partNumber || 1}`),
          duration: String(data.duration || ''),
          streamUrl: String(data.streamUrl || ''),
          downloadUrl: String(data.downloadUrl || ''),
          isPublished: data.isPublished !== false,
        };
      })
      .filter((p) => includeUnpublished || p.isPublished);

    items.sort((a, b) => a.partNumber - b.partNumber);
    return items;
  } catch (error) {
    console.error('fetchMovieParts error:', error);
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
    console.error('saveViewingHistory error:', error);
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

export async function submitSubscriptionRequest(
  user: User,
  planId: string,
  planName: string,
  priceTzs: number,
  durationDays: number,
  paymentReference: string
): Promise<void> {
  try {
    await addDoc(collection(db, 'subscriptions'), {
      userId: user.uid,
      userEmail: user.email || '',
      planId,
      planName,
      priceUgx: priceTzs,
      durationDays,
      status: 'pending',
      paymentVerified: false,
      paymentReference: paymentReference.trim(),
    });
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
  try {
    if (movieId) {
      await setDoc(doc(db, 'movies', movieId), payload, { merge: true });
      return movieId;
    }
    const created = await addDoc(collection(db, 'movies'), payload);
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
    await deleteDoc(doc(db, 'movies', movieId));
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
        subscriptionExpiresAt: Number(data.subscriptionExpiresAt) || 0,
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
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || ''),
        userEmail: String(data.userEmail || ''),
        planId: String(data.planId || ''),
        planName: String(data.planName || ''),
        priceUgx: Number(data.priceUgx) || 0,
        durationDays: Number(data.durationDays) || 30,
        status: String(data.status || 'pending'),
        paymentVerified: Boolean(data.paymentVerified),
        paymentReference: String(data.paymentReference || ''),
      };
    });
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

export async function saveAppSettingsAdmin(settings: AppSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'app_settings', 'main'), settings, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'app_settings/main');
  }
}
