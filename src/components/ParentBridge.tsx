import { useEffect, useRef } from 'react';
import { usePlayer, usePlaybackTime } from '../../context/PlayerContext';

/**
 * Pont avec l'app Pronote+ : quand HMD Music est affichée dans une iframe, ce composant
 *  - envoie au parent le morceau en cours, l'état lecture/pause et la position ;
 *  - exécute les commandes envoyées par le parent (lecture/pause, suivant, précédent, seek…).
 * Hors iframe, il ne fait rien.
 */
export const ParentBridge: React.FC = () => {
  const player = usePlayer();
  const { currentTime, duration } = usePlaybackTime();

  const playerRef = useRef(player);
  playerRef.current = player;
  const timeRef = useRef({ currentTime, duration });
  timeRef.current = { currentTime, duration };
  const lastSentRef = useRef(0);

  const inIframe = typeof window !== 'undefined' && window.parent !== window;

  const send = () => {
    if (!inIframe) return;
    const p = playerRef.current;
    const t = p.currentTrack;
    window.parent.postMessage(
      {
        source: 'hmd-music',
        type: 'state',
        track: t ? { id: t.id, title: t.title, artist: t.artist, thumbnail: t.thumbnail } : null,
        isPlaying: p.isPlaying,
        isLoading: p.isLoading,
        currentTime: timeRef.current.currentTime,
        duration: timeRef.current.duration || t?.duration || 0,
        shuffle: p.shuffle,
        repeat: p.repeat,
      },
      '*'
    );
    lastSentRef.current = Date.now();
  };

  // Changement de morceau / lecture / pause / modes : envoi immédiat
  useEffect(() => {
    send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.currentTrack?.id, player.isPlaying, player.isLoading, player.shuffle, player.repeat]);

  // Position : au plus 2 envois par seconde
  useEffect(() => {
    if (Date.now() - lastSentRef.current > 500) send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTime]);

  // Commandes reçues du parent (uniquement depuis la fenêtre parente)
  useEffect(() => {
    if (!inIframe) return;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent) return;
      const d = e.data;
      if (!d || d.target !== 'hmd-music') return;
      const p = playerRef.current;
      switch (d.type) {
        case 'hello':
          send();
          break;
        case 'toggle':
          p.togglePlayPause();
          break;
        case 'next':
          p.nextTrack();
          break;
        case 'prev':
          p.prevTrack();
          break;
        case 'seek':
          if (typeof d.seconds === 'number' && Number.isFinite(d.seconds)) p.seekTo(d.seconds);
          break;
        case 'shuffle':
          p.toggleShuffle();
          break;
        case 'repeat':
          p.toggleRepeat();
          break;
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inIframe]);

  return null;
};
