import { useMemo } from 'react';

const RANDOM_AMBIENT_PALETTES: [string, string][] = [
  ['#365314', '#142608'],
  ['#991B1B', '#450A0A'],
  ['#B45309', '#451A03'],
  ['#9D174D', '#4A0422'],
  ['#1D4ED8', '#172554'],
  ['#6B21A8', '#2E1065'],
  ['#0F766E', '#042F2E'],
  ['#3730A3', '#0F0E2A'],
  ['#C2410C', '#431407'],
  ['#047857', '#022C22'],
];

const MOOD_PALETTES: Record<string, [string, string]> = {
  workout: ['#991B1B', '#450A0A'],
  feel_good: ['#B45309', '#451A03'],
  romance: ['#9D174D', '#4A0422'],
  energize: ['#4D7C0F', '#1A2E05'],
  focus: ['#1D4ED8', '#172554'],
  party: ['#6B21A8', '#2E1065'],
  chill: ['#0F766E', '#042F2E'],
  sad: ['#334155', '#0F172A'],
  sleep: ['#3730A3', '#0F0E2A'],
  commute: ['#C2410C', '#431407'],
  indie: ['#047857', '#022C22'],
  retro: ['#92400E', '#291E12'],
  hip_hop: ['#7F1D1D', '#1F120A'],
  lofi: ['#0369A1', '#082F49'],
  rock: ['#7F1D1D', '#18181B'],
  devotional: ['#D97706', '#7C2D12'],
  travel: ['#0E7490', '#083344'],
};

const SESSION_PALETTE =
  RANDOM_AMBIENT_PALETTES[Math.floor(Math.random() * RANDOM_AMBIENT_PALETTES.length)];

export default function AmbientBackground({ moodKey }: { moodKey?: string | null }) {
  const [primary, secondary] = useMemo(() => {
    if (moodKey && moodKey !== 'newbie' && MOOD_PALETTES[moodKey]) {
      return MOOD_PALETTES[moodKey];
    }
    return SESSION_PALETTE;
  }, [moodKey]);

  return (
    <div
      className="ambient-bg"
      aria-hidden="true"
      style={{
        background: [
          `radial-gradient(ellipse 130% 105% at 50% 0%, ${primary}8f 0%, ${primary}61 24%, ${secondary}45 46%, ${secondary}21 64%, ${secondary}0a 80%, transparent 94%)`,
          `linear-gradient(180deg, ${primary}22 0%, transparent 72%)`,
        ].join(', '),
      }}
    />
  );
}
