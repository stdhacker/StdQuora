import React, { useId } from "react";

export function BrandIcon({ className = "h-7 w-7" }: { className?: string }): React.ReactElement {
  const uid = useId().replace(/:/g, "");
  const bgId = `stdq-bg-${uid}`;
  const rimId = `stdq-rim-${uid}`;
  const qId = `stdq-q-${uid}`;
  const coreId = `stdq-core-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={bgId} cx="35%" cy="28%" r="78%">
          <stop offset="0%" stopColor="#162033" />
          <stop offset="100%" stopColor="#090d16" />
        </radialGradient>
        <linearGradient id={rimId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.48" />
          <stop offset="50%" stopColor="#1e293b" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0.42" />
        </linearGradient>
        <linearGradient id={qId} x1="12%" y1="10%" x2="88%" y2="90%">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="55%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
        <linearGradient id={coreId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a5f3fc" />
          <stop offset="100%" stopColor="#6ee7b7" />
        </linearGradient>
      </defs>

      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="16"
        fill={`url(#${bgId})`}
        stroke={`url(#${rimId})`}
        strokeWidth="1.75"
      />

      {/* Precision Q ring with open upper-right neural gate */}
      <path
        d="M 39.89 19.40 A 14.5 14.5 0 1 0 43.85 34.28"
        fill="none"
        stroke={`url(#${qId})`}
        strokeWidth="5.4"
        strokeLinecap="round"
      />

      {/* Diagonal crystal-cut Q tail */}
      <line
        x1="36.2"
        y1="36.2"
        x2="48.5"
        y2="48.5"
        stroke={`url(#${qId})`}
        strokeWidth="5.4"
        strokeLinecap="round"
      />

      {/* Subtle inner neural core */}
      <circle cx="30" cy="30" r="4.0" fill={`url(#${coreId})`} opacity="0.92" />

      {/* Four-point precision AI spark in the upper-right gate */}
      <path
        d="M 46.8 11.8 L 48.4 16.0 L 52.6 17.6 L 48.4 19.2 L 46.8 23.4 L 45.2 19.2 L 41.0 17.6 L 45.2 16.0 Z"
        fill={`url(#${coreId})`}
      />
    </svg>
  );
}
