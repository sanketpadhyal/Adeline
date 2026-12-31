import { useLayoutEffect, useRef, useState } from 'react';
import { formatDuration } from '@shared/utils';
import { getPlaybackTime, seekTo } from '../lib/playerStore';

const wavelength = 40;
const radius = 2;
const gap = 4;

type Props = { current: number; duration: number; playing: boolean; scrubbing: boolean; color: string };

export default function PlaybackProgress({
  current,
  duration,
  playing,
  color = '#ffb49a',
}: {
  current: number;
  duration: number;
  playing: boolean;
  color?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const update = useRef<(props: Props) => void>(() => {});
  const [scrubTime, setScrubTime] = useState<number | null>(null);
  const scrubbingRef = useRef(false);
  const scrubValueRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const element = canvas.current!;
    const ctx = element.getContext('2d');
    if (!ctx) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let phase = 0;
    let amplitude = 0;
    let playback: Props = { current: 0, duration: 0, playing: false, scrubbing: false, color: '#ffb49a' };
    let width = 0;
    let frame = 0;
    let last = performance.now();

    const draw = (now: number) => {
      frame = 0;
      const elapsed = Math.max(0, now - last);
      last = now;
      const { current, duration, playing, scrubbing, color } = playback;
      const moving = playing && duration > 0 && !motion.matches;
      const time = scrubbing ? current : moving ? getPlaybackTime() : current;
      const end = duration > 0 ? width * Math.min(1, Math.max(0, time / duration)) : 0;
      const target = playing && duration > 0 ? 3 : 0;
      const delta = target - amplitude;
      amplitude += motion.matches ? delta : Math.sign(delta) * Math.min(Math.abs(delta), elapsed / 60);
      if (moving) phase = (phase + elapsed / 1000) % 1;

      ctx.clearRect(0, 0, width, 12);
      ctx.lineCap = 'round';
      ctx.lineWidth = radius * 2;
      const tip = Math.max(radius, end - radius);
      const trackStart = end > 0 ? tip + 2 * radius + gap : radius;
      if (trackStart <= width - radius) {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.moveTo(trackStart, 6);
        ctx.lineTo(width - radius, 6);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(width - radius, 6, radius, 0, 2 * Math.PI);
        ctx.fill();
      }
      if (end > 0) {
        // Ease the last half-wave into a level, rounded tip instead of clipping a moving crest.
        const y = (x: number) => {
          const t = Math.min(1, Math.min(x - radius, tip - x) / (wavelength / 2));
          const envelope = t * t * (3 - 2 * t);
          return 6 + amplitude * envelope * Math.sin(2 * Math.PI * (x / wavelength - phase));
        };
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(radius, y(radius));
        if (amplitude) {
          for (let x = radius + 1; x < tip; x++) ctx.lineTo(x, y(x));
        }
        ctx.lineTo(tip, y(tip));
        ctx.stroke();
      }
      if (moving || amplitude !== target) frame = requestAnimationFrame(draw);
    };

    update.current = (next) => {
      playback = next;
      if (frame && next.playing && !motion.matches) return;
      cancelAnimationFrame(frame);
      draw(performance.now());
    };

    const resize = () => {
      cancelAnimationFrame(frame);
      width = element.clientWidth;
      const scale = window.devicePixelRatio || 1;
      element.width = Math.round(width * scale);
      element.height = Math.round(12 * scale);
      ctx.scale(scale, scale);
      draw(performance.now());
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    motion.addEventListener('change', resize);
    resize();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      motion.removeEventListener('change', resize);
    };
  }, []);

  const displayTime = scrubTime !== null ? scrubTime : current;

  useLayoutEffect(() => {
    update.current({ current: displayTime, duration, playing, scrubbing: scrubTime !== null, color });
  }, [displayTime, duration, playing, scrubTime, color]);

  const commitScrub = () => {
    if (!scrubbingRef.current) return;
    scrubbingRef.current = false;
    const target = scrubValueRef.current;
    scrubValueRef.current = null;
    setScrubTime(null);
    if (target !== null && duration > 0) seekTo(target);
  };

  return (
    <div className="m3-wavy-track">
      <canvas ref={canvas} aria-hidden="true" />
      <input
        type="range"
        aria-label="Seek"
        aria-valuetext={formatDuration(displayTime) + ' of ' + formatDuration(duration)}
        min={0}
        max={duration || 1}
        step="any"
        disabled={!duration}
        value={Math.min(displayTime, duration)}
        onPointerDown={() => {
          scrubbingRef.current = true;
        }}
        onChange={(event) => {
          const val = event.currentTarget.valueAsNumber;
          if (scrubbingRef.current) {
            scrubValueRef.current = val;
            setScrubTime(val);
          } else {
            seekTo(val);
          }
        }}
        onPointerUp={commitScrub}
        onPointerCancel={() => {
          scrubbingRef.current = false;
          scrubValueRef.current = null;
          setScrubTime(null);
        }}
        onBlur={commitScrub}
      />
    </div>
  );
}
