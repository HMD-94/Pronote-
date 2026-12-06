import React, { useMemo } from 'react';
import type { ThemeEffect } from '../lib/themes';

interface ThemeEffectsProps {
  effect: ThemeEffect;
  enabled: boolean;
}

export const ThemeEffects: React.FC<ThemeEffectsProps> = ({ effect, enabled }) => {
  const flakes = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        id: i,
        left: `${(i * 4.7 + (i % 3) * 2) % 98}%`,
        delay: `${(i * 0.65) % 9}s`,
        duration: `${7 + (i % 5) * 1.8}s`,
        size: i % 3 === 0 ? 5 : i % 2 === 0 ? 3.5 : 2.5,
      })),
    []
  );

  const petals = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        id: i,
        left: `${(i * 6.4 + (i % 4) * 3) % 98}%`,
        delay: `${-((i * 1.9) % 16)}s`,
        duration: `${14 + (i % 5) * 2.2}s`,
        size: 8 + (i % 4) * 2,
        color: i % 3 === 0 ? '#F8B4CC' : i % 3 === 1 ? '#FBCFE0' : '#F592B6',
      })),
    []
  );

  const stars = useMemo(
    () =>
      [
        { top: '9%', delay: '-2s', duration: '13s', len: 120 },
        { top: '24%', delay: '-9s', duration: '17s', len: 90 },
        { top: '41%', delay: '-5s', duration: '21s', len: 140 },
        { top: '58%', delay: '-13s', duration: '15s', len: 100 },
        { top: '74%', delay: '-7s', duration: '19s', len: 110 },
      ],
    []
  );

  if (!enabled || effect === 'none') return null;

  if (effect === 'sakura') {
    return (
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden="true">
        {petals.map((p) => (
          <span
            key={p.id}
            className="sakura-petal absolute"
            style={{
              left: p.left,
              width: `${p.size}px`,
              height: `${Math.round(p.size * 0.7)}px`,
              backgroundColor: p.color,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}
      </div>
    );
  }

  if (effect === 'stars') {
    return (
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden="true">
        {stars.map((s, i) => (
          <span
            key={i}
            className="shooting-star absolute left-0"
            style={{
              top: s.top,
              width: `${s.len}px`,
              animationDelay: s.delay,
              animationDuration: s.duration,
            }}
          />
        ))}
      </div>
    );
  }

  if (effect === 'snow') {
    return (
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden="true">
        {flakes.map((flake) => (
          <span
            key={flake.id}
            className="snowflake absolute -top-3 rounded-full bg-white/70"
            style={{
              left: flake.left,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              animationDelay: flake.delay,
              animationDuration: flake.duration,
            }}
          />
        ))}
      </div>
    );
  }

  return null;
};
