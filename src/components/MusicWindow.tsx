import React, { useState } from 'react';
import { ExternalLink, Maximize2, Minimize2, Minus, Music, X } from 'lucide-react';

export const MUSIC_URL = 'https://hmd-music.ai.studio/';

export type MusicState = 'closed' | 'open' | 'minimized';

interface MusicWindowProps {
  state: MusicState;
  onMinimize: () => void;
  onRestore: () => void;
  onClose: () => void;
}

/**
 * Fenêtre HMD Music. Quand on la met « en arrière-plan », l'iframe reste montée
 * (simplement cachée) pour que la musique continue de jouer.
 */
export const MusicWindow: React.FC<MusicWindowProps> = ({ state, onMinimize, onRestore, onClose }) => {
  const [fullscreen, setFullscreen] = useState(true);
  const [loaded, setLoaded] = useState(false);

  if (state === 'closed') return null;
  const hidden = state === 'minimized';

  return (
    <>
      <div
        className={`fixed inset-0 z-[55] flex items-stretch justify-center ${
          fullscreen ? '' : 'lg:items-center lg:p-8 lg:bg-black/50 lg:backdrop-blur-xs'
        } ${hidden ? 'hidden' : ''}`}
        role="dialog"
        aria-label="HMD Music"
      >
        <div
          className={`theme-surface theme-border flex flex-col overflow-hidden w-full ${
            fullscreen ? 'h-full' : 'h-full lg:h-[85vh] lg:max-w-5xl lg:rounded-2xl lg:border lg:shadow-xl'
          }`}
        >
          {/* Barre de titre façon fenêtre */}
          <div className="theme-surface-alt theme-border border-b flex items-center justify-between pl-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0 py-2">
              <Music className="h-4 w-4 theme-accent-text shrink-0" />
              <span className="text-sm font-semibold truncate">HMD Music</span>
            </div>
            <div className="flex items-stretch shrink-0">
              <a
                href={MUSIC_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] w-11 flex items-center justify-center hover:bg-black/10"
                aria-label="Ouvrir dans un nouvel onglet"
                title="Ouvrir dans un nouvel onglet"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={onMinimize}
                className="min-h-[44px] w-12 flex items-center justify-center hover:bg-black/10"
                aria-label="Mettre en arrière-plan"
                title="Mettre en arrière-plan (la musique continue)"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setFullscreen((v) => !v)}
                className="hidden lg:flex min-h-[44px] w-12 items-center justify-center hover:bg-black/10"
                aria-label={fullscreen ? 'Mode fenêtre' : 'Plein écran'}
                title={fullscreen ? 'Mode fenêtre' : 'Plein écran'}
              >
                {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] w-12 flex items-center justify-center hover:bg-red-600 hover:text-white"
                aria-label="Fermer HMD Music"
                title="Fermer (arrête la musique)"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="relative flex-1 min-h-0 bg-black">
            {!loaded && (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-white/70">
                Chargement de HMD Music…
              </div>
            )}
            <iframe
              src={MUSIC_URL}
              title="HMD Music"
              className="absolute inset-0 h-full w-full border-0"
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write; web-share"
              allowFullScreen
              onLoad={() => setLoaded(true)}
            />
          </div>
        </div>
      </div>

      {/* Pastille quand la fenêtre est en arrière-plan */}
      {hidden && (
        <div className="fixed z-[55] right-3 bottom-24 lg:right-5 lg:bottom-5 flex items-stretch rounded-full theme-surface theme-border border shadow-lg overflow-hidden">
          <button
            type="button"
            onClick={onRestore}
            className="flex items-center gap-2 pl-3.5 pr-3 min-h-[44px] text-sm font-semibold"
            aria-label="Rouvrir HMD Music"
          >
            <Music className="h-4 w-4 theme-accent-text" />
            HMD Music
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-10 flex items-center justify-center theme-muted hover:opacity-80"
            aria-label="Fermer HMD Music"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
};
