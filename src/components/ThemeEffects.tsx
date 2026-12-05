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

  if (!enabled || effect === 'none') return null;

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
