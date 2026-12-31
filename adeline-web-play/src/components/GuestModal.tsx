import { useRef, useState, type TouchEvent } from 'react';

export default function GuestModal({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef<number | null>(null);

  if (!open) return null;

  function handleTouchStart(e: TouchEvent<HTMLDivElement>) {
    startYRef.current = e.touches[0]?.clientY ?? null;
    setDragging(true);
  }

  function handleTouchMove(e: TouchEvent<HTMLDivElement>) {
    if (startYRef.current === null) return;
    const delta = (e.touches[0]?.clientY ?? startYRef.current) - startYRef.current;
    if (delta > 0) setDragY(delta);
  }

  function handleTouchEnd() {
    setDragging(false);
    if (dragY > 90) {
      setDragY(0);
      startYRef.current = null;
      onClose();
      return;
    }
    setDragY(0);
    startYRef.current = null;
  }

  return (
    <div className="guest-backdrop" onClick={onClose}>
      <div
        className="guest-sheet"
        style={{
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: dragging ? 'none' : 'transform 0.26s cubic-bezier(0.2, 0, 0, 1)',
        }}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div className="guest-handle" />

        <h2 className="guest-title">Continue as a guest?</h2>

        <svg
          viewBox="0 0 180 156"
          className="guest-illustration"
          aria-hidden="true"
        >
          <g transform="rotate(-7 88 76)">
            <rect
              x="28"
              y="14"
              width="116"
              height="122"
              rx="20"
              fill="#1E2025"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="2"
            />
            <circle cx="44" cy="30" r="3.5" fill="#B8F22E" />
            <rect x="54" y="28" width="32" height="4" rx="2" fill="#5D606B" />
            <rect x="42" y="42" width="88" height="52" rx="12" fill="#2A2C33" />
            <path
              d="M72 68v-5a14 14 0 0 1 28 0v5"
              fill="none"
              stroke="#B8F22E"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <rect x="70" y="65" width="7" height="12" rx="3.5" fill="#B8F22E" />
            <rect x="95" y="65" width="7" height="12" rx="3.5" fill="#B8F22E" />
            <rect x="69" y="83" width="34" height="3.5" rx="1.75" fill="#8E929E" />
            <rect x="75" y="89" width="22" height="3" rx="1.5" fill="#5D606B" />
            <path
              d="M52 114l5 5 10-10"
              fill="none"
              stroke="#B8F22E"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line x1="51" y1="124" x2="68" y2="124" stroke="#B8F22E" strokeWidth="2.5" strokeLinecap="round" />
            <text
              x="76"
              y="118"
              fill="#B5B8C2"
              fontSize="9"
              fontWeight="700"
              letterSpacing="0.8"
            >
              ON DEVICE
            </text>
          </g>
          <circle cx="136" cy="110" r="21" fill="#B8F22E" stroke="#141416" strokeWidth="4" />
          <path
            d="M128 103l16 14M132 103h6a5 5 0 0 1 4.9 4.1 4 4 0 0 1-.4 7.7M128 108.5a4.5 4.5 0 0 0 .5 8.5h9.5"
            fill="none"
            stroke="#131315"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <p className="guest-message">
          Your data will stay on this device. Guest mode does not use cloud storage.
        </p>

        <button type="button" className="guest-confirm-btn" onClick={onConfirm}>
          Continue as guest
        </button>
      </div>
    </div>
  );
}
