import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="theme-accent-bg inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-transform active:scale-[0.98] whitespace-nowrap shrink-0 min-h-[44px]"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{compact ? 'Installer' : 'Installer l’application'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="theme-surface theme-border inline-flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors hover:opacity-90 whitespace-nowrap shrink-0 min-h-[44px]"
      >
        <Smartphone className="h-4 w-4 shrink-0 theme-accent-text" />
        <span>{compact ? 'App / APK' : isIOS ? 'Installer sur iPhone' : 'Installer sur mobile'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="theme-surface theme-border w-full max-w-md rounded-2xl border p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold">Installer Pronote+ sur votre téléphone</h3>
                <p className="theme-muted mt-1 text-sm">
                  {isIOS
                    ? 'Ajoutez cette application à votre écran d’accueil Safari pour y accéder comme une app native.'
                    : 'Installez la PWA directement depuis Chrome ou générez votre APK Android.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="theme-surface-alt rounded-lg p-2 min-h-[40px] min-w-[40px] flex items-center justify-center"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm">
                <li className="theme-surface-alt rounded-xl p-3">
                  1. Appuyez sur le bouton <strong>Partager</strong> en bas de Safari.
                </li>
                <li className="theme-surface-alt rounded-xl p-3">
                  2. Faites défiler et choisissez <strong>Sur l’écran d’accueil</strong>.
                </li>
                <li className="theme-surface-alt rounded-xl p-3">
                  3. Appuyez sur <strong>Ajouter</strong> : les pages consultées seront accessibles hors-ligne.
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-2.5 text-sm">
                <div className="theme-surface-alt rounded-xl p-3">
                  <strong>Installation directe Android (PWA / TWA) :</strong> ouvrez le menu Chrome (⋮) puis appuyez sur{' '}
                  <strong>Ajouter à l’écran d’accueil</strong> ou <strong>Installer l’application</strong>.
                </div>
                <div className="theme-surface-alt rounded-xl p-3">
                  <strong>Conversion en fichier .APK :</strong> ce site embarque un manifeste PWA complet et un cache IndexedDB hors-ligne, prêt pour PWABuilder, Bubblewrap (TWA) ou Capacitor WebView.
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="theme-accent-bg mt-5 w-full rounded-xl py-2.5 text-sm font-semibold min-h-[44px]"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};
