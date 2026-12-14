import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Film,
  LogIn,
  LogOut,
  MessageCircle,
  Phone,
  Shield,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  AppSettings,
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
  getEffectivePassDetails,
  TZS_SUBSCRIPTION_PLANS,
} from '../lib/mediaUtils';
import { PosterCard } from './PosterCard';
import { PWAInstallButton } from './PWAInstallButton';
import { ResolvedImage } from './ResolvedImage';

const PAYMENT_NETWORKS = [
  'M-Pesa (Vodacom)',
  'Mixx by Yas (Tigo Pesa)',
  'Airtel Money',
  'HaloPesa',
];

interface ProfileViewProps {
  authUser: User | null;
  userProfile: UserProfile | null;
  settings: AppSettings;
  favorites: FavoriteItem[];
  viewingHistory: ViewingHistoryItem[];
  subscriptions: SubscriptionRecord[];
  downloadsCount: number;
  movies: Movie[];
  onSignIn: () => void;
  onSignOut: () => void;
  onSelectMovie: (movie: Movie) => void;
  onRemoveFavorite: (movie: Movie) => void;
  onClearStaleAccountItems?: (
    staleFavoriteIds: string[],
    staleHistoryIds: string[]
  ) => Promise<void>;
  onUpdatePhone: (phoneNumber: string) => Promise<void>;
  onSubmitSubscription: (
    planId: string,
    planName: string,
    priceTzs: number,
    durationDays: number,
    paymentReference: string,
    paymentMethod?: string,
    phoneNumber?: string
  ) => Promise<void>;
  onOpenAdmin: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  authUser,
  userProfile,
  settings,
  favorites,
  viewingHistory,
  subscriptions,
  downloadsCount,
  movies,
  onSignIn,
  onSignOut,
  onSelectMovie,
  onRemoveFavorite,
  onClearStaleAccountItems,
  onUpdatePhone,
  onSubmitSubscription,
  onOpenAdmin,
}) => {
  const plans =
    settings.subscriptionPlans && settings.subscriptionPlans.length > 0
      ? settings.subscriptionPlans
      : TZS_SUBSCRIPTION_PLANS;

  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    plans.find((p) => p.highlighted)?.planId || plans[0].planId
  );
  const [selectedNetwork, setSelectedNetwork] = useState<string>(
    PAYMENT_NETWORKS[0]
  );
  const [payerPhone, setPayerPhone] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [submittingPass, setSubmittingPass] = useState(false);
  const [passMessage, setPassMessage] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [cleaningStale, setCleaningStale] = useState(false);

  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneFeedback, setPhoneFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile?.phoneNumber) {
      setPhoneInput(userProfile.phoneNumber);
      setPayerPhone((prev) => prev || userProfile.phoneNumber);
    }
  }, [userProfile?.phoneNumber]);

  useEffect(() => {
    if (!plans.some((p) => p.planId === selectedPlanId) && plans[0]) {
      setSelectedPlanId(plans.find((p) => p.highlighted)?.planId || plans[0].planId);
    }
  }, [plans, selectedPlanId]);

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

  const passDetails = getEffectivePassDetails(userProfile, subscriptions);
  const hasActivePass = passDetails.isActive;

  const isSuspended =
    userProfile?.accountStatus?.toLowerCase() === 'suspended';

  const selectedPlan =
    plans.find((p) => p.planId === selectedPlanId) || plans[0];

  const lipaCode = (settings.lipaNamba || '').trim();
  const whatsappClean = (settings.whatsappNumber || '').replace(/[^0-9]/g, '');

  const handleCopyLipaCode = async () => {
    if (!lipaCode) return;
    try {
      await navigator.clipboard.writeText(lipaCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPhone(true);
    setPhoneFeedback(null);
    try {
      await onUpdatePhone(phoneInput);
      setPhoneFeedback('Phone number updated');
      window.setTimeout(() => setPhoneFeedback(null), 2500);
    } catch {
      setPhoneFeedback('Could not update phone number');
    } finally {
      setSavingPhone(false);
    }
  };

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
        paymentRef,
        selectedNetwork,
        payerPhone.trim() || phoneInput.trim()
      );
      setPaymentRef('');
      setPassMessage(
        'Pass request submitted! Once verified, your account unlocks across Android & Web automatically.'
      );
    } catch {
      setPassMessage('Could not submit request. Please try again.');
    } finally {
      setSubmittingPass(false);
    }
  };

  const favoriteEntries = favorites
    .map((fav) => ({
      fav,
      movie: movies.find((m) => m.id === fav.movieId) || null,
    }))
    .filter((entry): entry is { fav: FavoriteItem; movie: Movie } =>
      Boolean(entry.movie)
    );

  const staleFavoriteIds = favorites
    .filter((fav) => !movies.some((m) => m.id === fav.movieId))
    .map((fav) => fav.id);

  const liveHistoryEntries = viewingHistory
    .map((item) => ({
      item,
      matched: movies.find((m) => m.id === item.movieId) || null,
    }))
    .filter((entry): entry is { item: ViewingHistoryItem; matched: Movie } =>
      Boolean(entry.matched)
    );

  const staleHistoryIds = viewingHistory
    .filter((item) => !movies.some((m) => m.id === item.movieId))
    .map((item) => item.id);

  const staleCount = staleFavoriteIds.length + staleHistoryIds.length;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 space-y-8 pb-14">
      {isSuspended && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-sm text-red-200">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-white">Account Suspended</p>
            <p className="text-xs text-white/75 mt-0.5">
              Please contact support if you believe this is a mistake.
            </p>
          </div>
        </div>
      )}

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
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  hasActivePass ? 'text-[#E5B84B]' : 'text-white/65'
                }`}
              >
                {hasActivePass && <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>
                  {hasActivePass ? passDetails.planName : 'Free Tier'}
                </span>
              </span>
              {hasActivePass && passDetails.expiresAt > 0 && (
                <>
                  <span className="text-white/30">·</span>
                  <span className="text-white/55">
                    Valid until{' '}
                    {new Date(passDetails.expiresAt).toLocaleDateString()}
                  </span>
                </>
              )}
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

      {/* Account Stats & Synced Phone Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-white/[0.08] bg-[#13141A] p-4">
            <p className="text-xs text-white/55">My List</p>
            <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
              {favoriteEntries.length}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#13141A] p-4">
            <p className="text-xs text-white/55">Watched</p>
            <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
              {liveHistoryEntries.length}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#13141A] p-4">
            <p className="text-xs text-white/55">Downloads</p>
            <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
              {downloadsCount}
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSavePhone}
          className="lg:col-span-7 flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#13141A] p-4"
        >
          <div className="flex items-center gap-2.5 flex-1">
            <Phone className="w-4 h-4 text-[#E5B84B] shrink-0" />
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="Mobile Money Phone (e.g. +255 7XX XXX XXX)"
              className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white placeholder:text-white/40 focus:border-[#E5B84B] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {phoneFeedback && (
              <span className="text-xs font-medium text-[#E5B84B]">
                {phoneFeedback}
              </span>
            )}
            <button
              type="submit"
              disabled={savingPhone}
              className="min-h-[44px] rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-50 whitespace-nowrap"
            >
              {savingPhone ? 'Saving...' : 'Save Phone'}
            </button>
          </div>
        </form>
      </div>

      {/* My List Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-[#E5B84B]" />
            <h2 className="text-lg sm:text-xl font-bold text-white">
              My List ({favoriteEntries.length})
            </h2>
          </div>
          {staleCount > 0 && onClearStaleAccountItems && (
            <button
              type="button"
              disabled={cleaningStale}
              onClick={async () => {
                setCleaningStale(true);
                try {
                  await onClearStaleAccountItems(staleFavoriteIds, staleHistoryIds);
                } finally {
                  setCleaningStale(false);
                }
              }}
              className="text-xs font-medium text-white/55 hover:text-[#E5B84B] disabled:opacity-50"
            >
              {cleaningStale
                ? 'Cleaning...'
                : `Clean up ${staleCount} removed ${staleCount === 1 ? 'item' : 'items'}`}
            </button>
          )}
        </div>

        {favoriteEntries.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#13141A] p-8 text-center">
            <p className="text-sm text-white/65">
              Your My List is empty. Tap + My List on any movie or series to save it here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {favoriteEntries.map(({ fav, movie }) => (
              <div key={fav.id} className="relative">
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

      {/* TZS Subscription Passes & App-Synced Payment Section */}
      <section id="subscription-passes" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-[#E5B84B]" />
            <h2 className="text-lg sm:text-xl font-bold text-white">
              Cinema Pass Subscriptions (TZS)
            </h2>
          </div>
          {hasActivePass && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Synced Pass Active (Android &amp; Web)</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((plan) => {
            const isSelected = selectedPlanId === plan.planId;
            return (
              <button
                key={plan.planId}
                type="button"
                onClick={() => setSelectedPlanId(plan.planId)}
                className={`relative text-left rounded-2xl border p-5 transition-all ${
                  isSelected
                    ? 'border-[#E5B84B] bg-[#E5B84B]/10 shadow-lg shadow-[#E5B84B]/5'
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
                {plan.badge && (
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-[#E5B84B]">
                    {plan.badge}
                  </p>
                )}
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
          className="rounded-2xl border border-white/10 bg-[#13141A] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white">
                Lipia {selectedPlan.planName} ({formatTzs(selectedPlan.priceTzs)})
              </h3>
              <p className="text-xs text-white/60 mt-0.5">
                Malipo yanafungua akaunti yako moja kwa moja kwenye Android App na Website kwa kutumia Google account hii.
              </p>
            </div>
            {whatsappClean && (
              <a
                href={`https://wa.me/${whatsappClean}?text=${encodeURIComponent(
                  `Habari WORLD MOVIE, nahitaji msaada wa kulipia ${selectedPlan.planName} (${formatTzs(
                    selectedPlan.priceTzs
                  )}) kwa email ${authUser.email || ''}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp Support</span>
              </a>
            )}
          </div>

          {/* Lipa Namba / Payment Code Box synced from App Settings */}
          <div className="rounded-2xl border border-[#E5B84B]/30 bg-[#0A0A0E] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E5B84B]/15 text-[#E5B84B]">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#E5B84B] uppercase tracking-wider">
                    {settings.paymentNetwork || 'Lipa Kwa Simu (Tanzania)'}
                  </p>
                  <p className="text-xs text-white/65">
                    Jina: {settings.paymentAccountName || settings.appName || 'WORLD MOVIE'}
                  </p>
                </div>
              </div>

              {lipaCode ? (
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl border border-white/15 bg-[#13141A] px-4 py-2 font-mono text-base sm:text-lg font-extrabold tracking-wider text-white">
                    {lipaCode}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyLipaCode}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#E5B84B] px-3.5 py-2 text-xs font-bold text-[#0A0A0E] hover:bg-[#d4a537]"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Namba</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <span className="text-xs font-medium text-amber-300/90">
                  Lipa Namba inasubiri kuwekwa kwenye App Settings
                </span>
              )}
            </div>

            {settings.paymentInstructions ? (
              <p className="text-xs text-white/75 leading-relaxed whitespace-pre-line border-t border-white/[0.06] pt-3">
                {settings.paymentInstructions}
              </p>
            ) : (
              <ol className="text-xs text-white/70 space-y-1 border-t border-white/[0.06] pt-3 list-decimal list-inside">
                <li>
                  Chagua mtandao wako (M-Pesa, Mixx by Yas / Tigo Pesa, Airtel Money, au HaloPesa) na lipa{' '}
                  <span className="font-mono font-semibold text-white">
                    {formatTzs(selectedPlan.priceTzs)}
                  </span>
                  {lipaCode ? (
                    <>
                      {' '}kwenda namba{' '}
                      <span className="font-mono font-semibold text-[#E5B84B]">
                        {lipaCode}
                      </span>
                    </>
                  ) : null}
                  .
                </li>
                <li>Nakili namba ya muamala (Transaction ID / Reference) kutoka kwenye SMS yako ya malipo.</li>
                <li>Weka namba yako ya simu na muamala hapa chini kuthibitisha kifurushi chako.</li>
              </ol>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={selectedNetwork}
              onChange={(e) => setSelectedNetwork(e.target.value)}
              aria-label="Mobile money network"
              className="h-12 rounded-xl border border-white/10 bg-[#0A0A0E] px-3.5 text-sm text-white focus:border-[#E5B84B] focus:outline-none"
            >
              {PAYMENT_NETWORKS.map((net) => (
                <option key={net} value={net}>
                  {net}
                </option>
              ))}
            </select>

            <input
              type="tel"
              value={payerPhone}
              onChange={(e) => setPayerPhone(e.target.value)}
              placeholder="Namba iliyolipia (07XX...)"
              className="h-12 rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white placeholder:text-white/40 focus:border-[#E5B84B] focus:outline-none"
            />

            <input
              type="text"
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              placeholder="Muamala / Reference (e.g. MP261116XYZ)"
              className="h-12 rounded-xl border border-white/10 bg-[#0A0A0E] px-4 text-sm text-white placeholder:text-white/40 focus:border-[#E5B84B] focus:outline-none"
            />

            <button
              type="submit"
              disabled={submittingPass}
              className="min-h-[48px] rounded-xl bg-[#E5B84B] px-5 py-2.5 text-sm font-bold text-[#0A0A0E] hover:bg-[#d4a537] disabled:opacity-50 whitespace-nowrap"
            >
              {submittingPass ? 'Inatuma...' : 'Thibitisha Malipo'}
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
                        sub.paymentVerified ||
                        ['active', 'approved', 'paid', 'completed'].includes(
                          sub.status.toLowerCase()
                        )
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
      {liveHistoryEntries.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#E5B84B]" />
            <h2 className="text-lg sm:text-xl font-bold text-white">
              Viewing History
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {liveHistoryEntries.slice(0, 9).map(({ item, matched }) => {
              const posterRaw = matched.posterUrl || item.posterUrl;
              const pct =
                item.durationMs > 0
                  ? Math.min(100, Math.round((item.positionMs / item.durationMs) * 100))
                  : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectMovie(matched)}
                  className="flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-[#13141A] hover:border-[#E5B84B]/40 p-3 text-left transition-colors"
                >
                  <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-white/5">
                    <ResolvedImage
                      src={posterRaw}
                      alt={matched.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">
                      {matched.title}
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
