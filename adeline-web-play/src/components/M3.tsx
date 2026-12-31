import { useEffect, useState } from 'react';

const M3_SHAPES = [
  'M24 5C27.5 5 29.8 8.3 32.8 9.6C35.8 10.9 39.7 9.9 41.6 12.6C43.5 15.3 41.5 18.8 42.2 22C42.9 25.2 46 27.6 45.2 30.8C44.4 34 40.5 34.8 38.6 37.4C36.7 40 37.1 43.9 34 45.2C30.9 46.5 27.7 44 24.4 44C21.1 44 17.9 46.5 14.8 45.2C11.7 43.9 12.1 40 10.2 37.4C8.3 34.8 4.4 34 3.6 30.8C2.8 27.6 5.9 25.2 6.6 22C7.3 18.8 5.3 15.3 7.2 12.6C9.1 9.9 13 10.9 16 9.6C19 8.3 20.5 5 24 5Z',
  'M24 4C33 4 44 10 44 24C44 38 33 44 24 44C15 44 4 38 4 24C4 10 15 4 24 4Z',
  'M24 4C29 4 31 11 36 13C41 15 44 19 44 24C44 29 41 33 36 35C31 37 29 44 24 44C19 44 17 37 12 35C7 33 4 29 4 24C4 19 7 15 12 13C17 11 19 4 24 4Z',
  'M24 5C30 5 35 6 39 10C43 14 43 19 43 24C43 29 43 34 39 38C35 42 30 43 24 43C18 43 13 42 9 38C5 34 5 29 5 24C5 19 5 14 9 10C13 6 18 5 24 5Z',
  'M24 4C28 9 34 7 39 11C43 15 40 21 44 24C40 27 43 33 39 37C34 41 28 39 24 44C20 39 14 41 9 37C5 33 8 27 4 24C8 21 5 15 9 11C14 7 20 9 24 4Z',
];

export function M3Loader({
  size = 24,
  color = '#ffffff',
  label,
}: {
  size?: number;
  color?: string;
  label?: string;
}) {
  const [shapeIdx, setShapeIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setShapeIdx((prev) => (prev + 1) % M3_SHAPES.length);
    }, 520);
    return () => clearInterval(id);
  }, []);

  return (
    <span className="m3-loader-wrap" role="progressbar" aria-label={label ?? 'Loading'}>
      <svg
        className="m3-morph-loader"
        width={size}
        height={size}
        viewBox="0 0 48 48"
        style={{ color }}
      >
        <path
          d={M3_SHAPES[shapeIdx]}
          fill="currentColor"
          className="m3-morph-path"
        />
      </svg>
      {label && <span className="m3-loader-label">{label}</span>}
    </span>
  );
}

export function M3CardGridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="m3-pulse-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="m3-pulse-card">
          <div className="m3-pulse-art" />
          <div className="m3-pulse-line" />
          <div className="m3-pulse-line short" />
        </div>
      ))}
    </div>
  );
}

export function M3TrackListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="m3-pulse-list">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="m3-pulse-row">
          <div className="m3-pulse-thumb" />
          <div className="m3-pulse-meta">
            <div className="m3-pulse-line" />
            <div className="m3-pulse-line short" />
          </div>
        </div>
      ))}
    </div>
  );
}
