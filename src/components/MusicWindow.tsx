import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Maximize2, Minimize2, Minus, Music, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';

export const MUSIC_URL = 'https://hmd-music.ai.studio/';

export type MusicState = 'closed' | 'open' | 'minimized';

interface NowPlaying {
  track: { id: string; title: string; artist: string; thumbnail: string } | null;
  isPlaying: boolean;
  isLoading?: boolean;
  currentTime: number;
  duration: number;
}

const LAST_KEY = 'hmd_music_last';

function loadLast(): NowPlaying | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    const t = raw ? JSON.parse(raw) : null;
    if (t && typeof t.title === 'string') {
      return { track: t, isPlaying: false, currentTime: 0, duration: 0 };
    }
  } catch {
    /* ignore */
  }
  return null;
}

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
  const [now, setNow] = useState<NowPlaying | null>(loadLast);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const lastTrackIdRef = useRef<string | null>(null);

  // Reçoit l'état de lecture envoyé par HMD Music (uniquement depuis notre iframe)
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      const d = e.data;
      if (!d || d.source !== 'hmd-music' || d.type !== 'state') return;
      setNow({
        track: d.track && typeof d.track.title === 'string' ? d.track : null,
        isPlaying: Boolean(d.isPlaying),
        isLoading: Boolean(d.isLoading),
        currentTime: Number(d.currentTime) || 0,
        duration: Number(d.duration) || 0,
      });
      if (d.track && d.track.id !== lastTrackIdRef.current) {
        lastTrackIdRef.current = d.track.id;
        try {
          localStorage.setItem(LAST_KEY, JSON.stringify(d.track));
        } catch {
          /* ignore */
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const command = useCallback((cmd: { type: string; seconds?: number }) => {
    iframeRef.current?.contentWindow?.postMessage({ target: 'hmd-music', ...cmd }, '*');
  }, []);

  useEffect(() => {
    if (state === 'closed') setLoaded(false);
  }, [state]);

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
              ref={iframeRef}
              onLoad={() => {
                setLoaded(true);
                command({ type: 'hello' });
              }}
            />
          </div>
        </div>
      </div>

      {/* Mini lecteur quand la fenêtre est en arrière-plan */}
      {hidden && now?.track && (
        <div className="fixed z-[55] right-3 bottom-24 lg:right-5 lg:bottom-5 w-[min(340px,calc(100vw-1.5rem))] rounded-xl bg-[#181818] text-white border border-white/10 shadow-xl overflow-hidden">
          <div className="flex items-center gap-2.5 pl-2.5 pr-1.5 pt-2 pb-2.5">
            <button
              type="button"
              onClick={onRestore}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
              aria-label="Rouvrir HMD Music"
            >
              {now.track.thumbnail ? (
                <img
                  src={now.track.thumbnail}
                  alt=""
                  className="h-10 w-10 rounded-md object-cover shrink-0 bg-white/10"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="h-10 w-10 rounded-md bg-white/10 flex items-center justify-center shrink-0">
                  <Music className="h-4 w-4" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[13px] font-bold truncate leading-tight">{now.track.title}</div>
                <div className="text-xs text-white/60 truncate leading-tight mt-0.5">{now.track.artist}</div>
              </div>
            </button>
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => command({ type: 'prev' })}
                className="h-9 w-8 flex items-center justify-center text-white/80 hover:text-white"
                aria-label="Précédent"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={() => command({ type: 'toggle' })}
                className="h-9 w-9 rounded-full bg-white text-black flex items-center justify-center mx-0.5 active:scale-95 transition-transform"
                aria-label={now.isPlaying ? 'Pause' : 'Lecture'}
              >
                {now.isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => command({ type: 'next' })}
                className="h-9 w-8 flex items-center justify-center text-white/80 hover:text-white"
                aria-label="Suivant"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-9 w-8 flex items-center justify-center text-white/50 hover:text-white"
                aria-label="Fermer HMD Music"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {now.duration > 0 && (
            <div
              className="absolute left-0 right-0 bottom-0 h-3 cursor-pointer group"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                command({ type: 'seek', seconds: ratio * now.duration });
              }}
              role="slider"
              aria-label="Position dans le morceau"
              aria-valuemin={0}
              aria-valuemax={Math.round(now.duration)}
              aria-valuenow={Math.round(now.currentTime)}
            >
              <div className="absolute left-0 right-0 bottom-0 h-[3px] bg-white/20">
                <div
                  className="h-full bg-white group-hover:bg-[#1DB954] transition-colors"
                  style={{ width: `${Math.min(100, (now.currentTime / now.duration) * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sans infos du lecteur (pas encore de morceau) : simple pastille */}
      {hidden && !now?.track && (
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
