import React, { useState } from 'react';
import { Download, Share, PlusSquare, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'card'
            ? 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5B84B] px-4 py-3 text-sm font-semibold text-[#0A0A0E] hover:bg-[#d4a537] transition-colors min-h-[44px] whitespace-nowrap shrink-0'
            : 'inline-flex items-center gap-2 rounded-lg border border-[#E5B84B]/40 bg-[#E5B84B]/10 px-3 py-1.5 text-xs font-semibold text-[#E5B84B] hover:bg-[#E5B84B]/20 transition-colors min-h-[40px] whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-4 h-4" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS || variant === 'card') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'card'
              ? 'inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-medium text-white hover:bg-white/10 transition-colors min-h-[44px] whitespace-nowrap shrink-0'
              : 'inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/90 hover:bg-white/10 transition-colors min-h-[40px] whitespace-nowrap shrink-0'
          }
        >
          <Smartphone className="w-4 h-4 text-[#E5B84B]" />
          <span>{isIOS ? 'Add to iPhone' : 'Install App'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install WORLD MOVIE on iPhone"
          >
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-white/10 bg-[#13141A] p-6 pb-8 sm:pb-6 shadow-2xl">
              <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-4 sm:hidden" />
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Install WORLD MOVIE
                  </h3>
                  <p className="mt-1 text-sm text-white/65">
                    Add the app to your Home Screen for full-screen playback.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/60 hover:text-white hover:bg-white/10"
                  aria-label="Close install guide"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-5 space-y-4 text-sm text-white/85">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E5B84B]/15 text-[#E5B84B]">
                    <Share className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-white">
                      1. Tap the Share button
                    </p>
                    <p className="text-xs text-white/60 mt-0.5">
                      Open this site in Safari and tap the Share icon at the bottom of your screen.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E5B84B]/15 text-[#E5B84B]">
                    <PlusSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-white">
                      2. Tap &ldquo;Add to Home Screen&rdquo;
                    </p>
                    <p className="text-xs text-white/60 mt-0.5">
                      Scroll down in the Share menu, select Add to Home Screen, then tap Add.
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full min-h-[44px] rounded-xl bg-[#E5B84B] py-2.5 text-sm font-semibold text-[#0A0A0E] hover:bg-[#d4a537] transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
