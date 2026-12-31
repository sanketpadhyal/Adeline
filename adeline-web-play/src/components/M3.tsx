export function M3Loader({
  size = 28,
  color = 'var(--accent)',
  label,
}: {
  size?: number;
  color?: string;
  label?: string;
}) {
  const isDarkInk = color === '#000000' || color === '#0b0b0c';

  return (
    <span className="m3-loader-wrap" role="progressbar" aria-label={label ?? 'Loading'}>
      <img
        src="/skeleton-for-dark-bg.gif"
        alt=""
        width={size}
        height={size}
        className="m3-gif-loader"
        style={{
          width: size,
          height: size,
          mixBlendMode: isDarkInk ? 'multiply' : 'screen',
          filter: isDarkInk ? 'invert(1) contrast(1.4)' : undefined,
        }}
      />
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
