import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Bookmark,
  CheckCircle2,
  Clock,
  Crown,
  LogIn,
  LogOut,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  FavoriteItem,
  Movie,
  SubscriptionRecord,
  UserProfile,
  ViewingHistoryItem,
} from '../types/cinema';
import { isAdminEmail } from '../lib/firebase';
import {
  formatRelativeTime,
  formatTzs,
  resolveMediaImageUrl,
  TZS_SUBSCRIPTION_PLANS,
} from '../lib/mediaUtils';
import { PosterCard } from './PosterCard';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileViewProps {
  authUser: User | null;
  userProfile: UserProfile | null;
  favorites: FavoriteItem[];
  viewingHistory: ViewingHistoryItem[];
  subscriptions: SubscriptionRecord[];
  movies: Movie[];
  onSignIn: () => void;
  onSignOut: () => void;
  onSelectMovie: (movie: Movie) => void;
  onRemoveFavorite: (movie: Movie) => void;
  onSubmitSubscription: (
    planId: string,
    planName: string,
    priceTzs: number,
    durationDays: number,
    paymentReference: string
  ) => Promise<void>;
  onOpenAdmin: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  authUser,
  userProfile,
  favorites,
  viewingHistory,
  subscriptions,
  movies,
  onSignIn,
  onSignOut,
  onSelectMovie,
  onRemoveFavorite,
  onSubmitSubscription,
  onOpenAdmin,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    TZS_SUBSCRIPTION_PLANS[1].planId
  );
  const [paymentRef, setPaymentRef] = useState('');
  const [submittingPass, setSubmittingPass] = useState(false);
  const [passMessage, setPassMessage] = useState<string | null>(null);

  if (!authUser) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 sm:py-16">
        <div className="rounded-3xl border border-white/10 bg-[#13141A] p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E5B84B]/15 text-[#E5B84B]">
            <Crown className="w-8 h-8" />
          </div>
          <h1 className="mt-5 text-2xl sm:text-3xl font-bold text-white">
            Sign in to WORLD MOVIE
          </h1>
          <p className="mt-2 text-sm text-white/65 leading-relaxed">
            Sync your My List, viewing progress, downloads, and Cinema Passes seamlessly between your Android phone, iPhone, and computer.
          </p>

          <div className="mt-7 flex flex-col gap-3">
            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[48px] w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#E5B84B] px-6 py-3 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Continue with Google</span>
            </button>

            <div className="flex justify-center pt-1">
              <PWAInstallButton variant="card" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isAdmin =
    authUser.emailVerified && isAdminEmail(authUser.email);

  const hasActivePass =
    userProfile?.subscriptionStatus?.toLowerCase() === 'active' &&
    (!userProfile.subscriptionExpiresAt ||
      userProfile.subscriptionExpiresAt > Date.now());

  const selectedPlan =
    TZS_SUBSCRIPTION_PLANS.find((p) => p.planId === selectedPlanId) ||
    TZS_SUBSCRIPTION_PLANS[1];

  const handleRequestPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentRef.trim()) {
      setPassMessage('Please enter your mobile money payment reference code.');
      return;
    }
    setSubmittingPass(true);
    setPassMessage(null);
    try {
      await onSubmitSubscription(
        selectedPlan.planId,
        selectedPlan.planName,
        selectedPlan.priceTzs,
        selectedPlan.durationDays,
        paymentRef
      );
      setPaymentRef('');
      setPassMessage(
        'Pass request submitted! Once verified, your account will unlock across all devices.'
      );
    } catch {
      setPassMessage('Could not submit request. Please try again.');
    } finally {
      setSubmittingPass(false);
    }
  };

  const favoriteMovies = favorites
    .map((f) => movies.find((m) => m.id === f.movieId))
    .filter((m): m is Movie => Boolean(m));

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 space-y-8 pb-14">
      {/* User Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 rounded-3xl border border-white/10 bg-[#13141A] p-5 sm:p-6">
        <div className="flex items-center gap-4 min-w-0">
          {authUser.photoURL || userProfile?.photoUrl ? (
            <img
              src={authUser.photoURL || userProfile?.photoUrl}
              alt={authUser.displayName || 'Profile'}
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-2xl object-cover border border-white/15 shrink-0"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E5B84B]/20 text-xl font-bold text-[#E5B84B] shrink-0">
              {(authUser.displayName || authUser.email || 'W')[0].toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-white truncate">
              {userProfile?.displayName || authUser.displayName || 'Viewer'}
            </h1>
            <p className="text-xs sm:text-sm text-white/60 truncate">
              {authUser.email}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`font-semibold ${
                  hasActivePass ? 'text-[#E5B84B]' : 'text-white/65'
                }`}
              >
                {hasActivePass
                  ? `${userProfile?.subscriptionPlanName || 'Active Cinema Pass'}`
                  : 'Free Tier'}
              </span>
              {hasActivePass && userProfile?.subscriptionExpiresAt ? (
                <>
                  <span className="text-white/30">·</span>
                  <span className="text-white/55">
                    Valid until{' '}
                    {new Date(
                      userProfile.subscriptionExpiresAt
                    ).toLocaleDateString()}
                  </span>
                </>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <PWAInstallButton variant="header" />

          {/* SECRET ADMIN PORTAL: Strictly revealed ONLY for appswahilistore@gmail.com */}
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#E5B84B] px-4 py-2 text-xs sm:text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] transition-colors whitespace-nowrap"
            >
              <Shield className="w-4 h-4" />
              <span>Admin Dashboard</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs sm:text-sm font-semibold text-white/85 hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* My List Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-[#E5B84B]" />
            <h2 className="text-lg sm:text-xl font-bold text-white">
              My List ({favorites.length})
            </h2>
          </div>
        </div>

        {favorites.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#13141A] p-8 text-center">
            <p className="text-sm text-white/65">
              Your My List is empty. Tap + My List on any movie or series to save it here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {favoriteMovies.map((movie) => (
              <div key={movie.id} className="relative">
                <PosterCard movie={movie} onSelect={onSelectMovie} />
                <button
                  type="button"
                  onClick={() => onRemoveFavorite(movie)}
                  className="mt-1.5 inline-flex items-center gap-1 text-xs text-white/50 hover:text-red-400"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* TZS Subscription Passes Section */}
      <section id="subscription-passes" className="space-y-4">
        <div className="flex items-center gap-2">
          <Crown className="w-5 h-5 text-[#E5B84B]" />
          <h2 className="text-lg sm:text-xl font-bold text-white">
            Cinema Pass Subscriptions (TZS)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {TZS_SUBSCRIPTION_PLANS.map((plan) => {
            const isSelected = selectedPlanId === plan.planId;
            return (
              <button
                key={plan.planId}
                type="button"
                onClick={() => setSelectedPlanId(plan.planId)}
                className={`text-left rounded-2xl border p-5 transition-colors ${
                  isSelected
                    ? 'border-[#E5B84B] bg-[#E5B84B]/10'
                    : 'border-white/10 bg-[#13141A] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white">
                    {plan.planName}
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#E5B84B]">
                    {plan.durationDays} Days
                  </span>
                </div>
                <p className="mt-2 font-mono text-2xl font-extrabold text-white">
                  {formatTzs(plan.priceTzs)}
                </p>
                <ul className="mt-4 space-y-2 text-xs text-white/70">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#E5B84B] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        <form
          onSubmit={handleRequestPass}
          className="rounded-2xl border border-white/10 bg-[#13141A] p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">
                Activate {selectedPlan.planName} ({formatTzs(selectedPlan.priceTzs)})
              </h3>
              <p className="text-xs text-white/60 mt-0.5">
                Enter your M-Pesa, Tigo Pesa, Airtel Money, or HaloPesa transaction reference for verification.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              placeholder="Transaction reference (e.g. MP261116XYZ)"
              className="h-12 flex-1 rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white placeholder:text-white/40 focus:border-[#E5B84B] focus:outline-none"
            />
            <button
              type="submit"
              disabled={submittingPass}
              className="min-h-[48px] rounded-xl bg-[#E5B84B] px-6 py-2.5 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] disabled:opacity-50 whitespace-nowrap"
            >
              {submittingPass ? 'Submitting...' : 'Submit Pass Request'}
            </button>
          </div>

          {passMessage && (
            <p className="text-xs font-medium text-[#E5B84B]">{passMessage}</p>
          )}

          {subscriptions.length > 0 && (
            <div className="pt-3 border-t border-white/[0.08] space-y-2">
              <p className="text-xs font-semibold text-white/75">
                Recent Pass Requests
              </p>
              <div className="space-y-2">
                {subscriptions.slice(0, 5).map((sub) => (
                  <div
                    key={sub.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/70 bg-black/30 rounded-xl px-3.5 py-2.5"
                  >
                    <span>
                      {sub.planName} ·{' '}
                      <span className="font-mono">{formatTzs(sub.priceUgx)}</span>
                    </span>
                    <span className="font-mono text-white/50">
                      Ref: {sub.paymentReference || 'N/A'}
                    </span>
                    <span
                      className={`font-semibold capitalize ${
                        sub.status === 'active'
                          ? 'text-emerald-400'
                          : 'text-[#E5B84B]'
                      }`}
                    >
                      {sub.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </section>

      {/* Viewing History Section */}
      {viewingHistory.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#E5B84B]" />
            <h2 className="text-lg sm:text-xl font-bold text-white">
              Viewing History
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {viewingHistory.slice(0, 9).map((item) => {
              const matched = movies.find((m) => m.id === item.movieId);
              const poster = resolveMediaImageUrl(
                item.posterUrl || matched?.posterUrl
              );
              const pct =
                item.durationMs > 0
                  ? Math.min(100, Math.round((item.positionMs / item.durationMs) * 100))
                  : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => matched && onSelectMovie(matched)}
                  className="flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-[#13141A] p-3 text-left hover:border-[#E5B84B]/40 transition-colors"
                >
                  <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-white/5">
                    {poster && (
                      <img
                        src={poster}
                        alt={item.movieTitle}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">
                      {item.movieTitle}
                    </p>
                    <p className="text-xs text-white/55 truncate">
                      {item.itemLabel} · {formatRelativeTime(item.watchedAt)}
                    </p>
                    <div className="mt-2 h-1 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#E5B84B]"
                        style={{ width: `${Math.max(5, pct)}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
