export function M3Loader({
  size = 24,
  color = 'var(--accent)',
  label,
}: {
  size?: number;
  color?: string;
  label?: string;
}) {
  return (
    <span className="m3-loader-wrap" role="progressbar" aria-label={label ?? 'Loading'}>
      <svg
        className="m3-loader"
        width={size}
        height={size}
        viewBox="0 0 48 48"
        style={{ color }}
      >
        <circle
          className="m3-loader-track"
          cx="24"
          cy="24"
          r="19"
          fill="none"
          strokeWidth="4.5"
        />
        <circle
          className="m3-loader-arc"
          cx="24"
          cy="24"
          r="19"
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </svg>
      {label && <span className="m3-loader-label">{label}</span>}
    </span>
  );
}
