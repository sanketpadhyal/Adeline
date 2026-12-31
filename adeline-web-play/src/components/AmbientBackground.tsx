import { useMemo, type CSSProperties } from 'react';

const RANDOM_AMBIENT_PALETTES: [string, string][] = [
  ['#991B1B', '#450A0A'],
  ['#B91C1C', '#3B0712'],
  ['#DC2626', '#4C0519'],
  ['#C2410C', '#431407'],
  ['#EA580C', '#4A1D06'],
  ['#D97706', '#451A03'],
  ['#B45309', '#3F1D06'],
  ['#CA8A04', '#422006'],
  ['#A16207', '#331D05'],
  ['#65A30D', '#1A2E05'],
  ['#4D7C0F', '#142608'],
  ['#365314', '#0F1F05'],
  ['#16A34A', '#052E16'],
  ['#15803D', '#062814'],
  ['#047857', '#022C22'],
  ['#059669', '#03291F'],
  ['#0D9488', '#042F2E'],
  ['#0F766E', '#042424'],
  ['#0891B2', '#083344'],
  ['#0E7490', '#062736'],
  ['#0284C7', '#082F49'],
  ['#0369A1', '#072238'],
  ['#2563EB', '#172554'],
  ['#1D4ED8', '#111B45'],
  ['#1E40AF', '#0F172A'],
  ['#4F46E5', '#1E1B4B'],
  ['#4338CA', '#17153B'],
  ['#3730A3', '#0F0E2A'],
  ['#6D28D9', '#2E1065'],
  ['#7C3AED', '#240B52'],
  ['#6B21A8', '#2A0A47'],
  ['#9333EA', '#3B0764'],
  ['#A21CAF', '#4A044E'],
  ['#C026D3', '#3D0540'],
  ['#DB2777', '#500724'],
  ['#BE185D', '#4A0422'],
  ['#9D174D', '#3D031D'],
  ['#E11D48', '#4C0519'],
  ['#BE123C', '#3F0716'],
  ['#9F1239', '#360414'],
  ['#FB7185', '#4C0519'],
  ['#F97316', '#431407'],
  ['#F59E0B', '#451A03'],
  ['#84CC16', '#1A2E05'],
  ['#10B981', '#022C22'],
  ['#14B8A6', '#042F2E'],
  ['#06B6D4', '#083344'],
  ['#3B82F6', '#172554'],
  ['#6366F1', '#1E1B4B'],
  ['#8B5CF6', '#2E1065'],
  ['#EC4899', '#500724'],
  ['#F43F5E', '#4C0519'],
  ['#14532D', '#052E16'],
  ['#78350F', '#291807'],
  ['#581C87', '#1E0836'],
  ['#1E3A8A', '#0A1638'],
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

  const style = {
    '--amb-p': primary,
    '--amb-s': secondary,
  } as CSSProperties;

  return <div className="ambient-bg" aria-hidden="true" style={style} />;
}
