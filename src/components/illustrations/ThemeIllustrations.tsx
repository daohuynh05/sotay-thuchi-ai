"use client";

import React from "react";

interface IllustrationProps {
  className?: string;
}

/**
 * All illustrations strictly bind to CSS custom properties:
 * --theme-primary, --theme-primary-strong, --theme-accent, --theme-soft,
 * --theme-surface, --theme-card, --theme-ink, --theme-muted, --theme-border
 * Switching any of the 6 palettes or Light/Dark mode immediately recolors every artwork!
 */

export function OnboardingHeroIllustration({ className = "w-56 h-44" }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 280 210"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Ambient theme glow */}
      <ellipse cx="140" cy="112" rx="108" ry="74" fill="var(--theme-soft)" opacity="0.7" />
      <circle cx="52" cy="54" r="16" fill="var(--theme-accent)" opacity="0.22" />
      <circle cx="236" cy="146" r="12" fill="var(--theme-primary)" opacity="0.2" />

      {/* Back floating analytics card */}
      <rect
        x="126"
        y="24"
        width="112"
        height="82"
        rx="18"
        fill="var(--theme-card)"
        stroke="var(--theme-border)"
        strokeWidth="2"
      />
      {/* Dual bars inside back card */}
      <rect x="144" y="64" width="12" height="28" rx="5" fill="var(--theme-primary)" />
      <rect x="160" y="74" width="12" height="18" rx="5" fill="var(--theme-accent)" opacity="0.45" />
      <rect x="182" y="50" width="12" height="42" rx="5" fill="var(--theme-primary)" />
      <rect x="198" y="66" width="12" height="26" rx="5" fill="var(--theme-accent)" opacity="0.45" />
      <path
        d="M144 46 C160 40, 178 48, 212 36"
        stroke="var(--theme-primary-strong)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="212" cy="36" r="4" fill="var(--theme-primary)" />

      {/* Main stylized Fintech Wallet */}
      <rect
        x="38"
        y="76"
        width="162"
        height="104"
        rx="24"
        fill="var(--theme-primary)"
      />
      {/* Subtle geometric shine */}
      <path
        d="M62 76 H176 C189 76 200 87 200 100 V116 C158 134 102 126 38 144 V100 C38 87 49 76 62 76Z"
        fill="var(--theme-accent)"
        opacity="0.35"
      />
      {/* Wallet card peek */}
      <rect
        x="56"
        y="58"
        width="106"
        height="26"
        rx="10"
        fill="var(--theme-card)"
        stroke="var(--theme-primary)"
        strokeWidth="2.5"
      />
      <rect x="68" y="68" width="38" height="6" rx="3" fill="var(--theme-primary)" opacity="0.5" />

      {/* Wallet clasp */}
      <rect
        x="156"
        y="112"
        width="54"
        height="34"
        rx="14"
        fill="var(--theme-card)"
        stroke="var(--theme-primary-strong)"
        strokeWidth="2.5"
      />
      <circle cx="174" cy="129" r="6" fill="var(--theme-primary)" />

      {/* Wallet lines */}
      <rect x="58" y="106" width="52" height="8" rx="4" fill="#ffffff" opacity="0.85" />
      <rect x="58" y="122" width="76" height="6" rx="3" fill="#ffffff" opacity="0.45" />
      <rect x="58" y="150" width="36" height="10" rx="5" fill="#ffffff" opacity="0.9" />

      {/* AI Sparkle badge */}
      <g transform="translate(202, 54)">
        <circle cx="20" cy="20" r="20" fill="var(--theme-primary-strong)" />
        <path
          d="M20 8 L22.8 16.2 L31 19 L22.8 21.8 L20 30 L17.2 21.8 L9 19 L17.2 16.2 Z"
          fill="#ffffff"
        />
      </g>

      {/* Floating decorative sparkles */}
      <path
        d="M78 30 L80 35 L85 37 L80 39 L78 44 L76 39 L71 37 L76 35 Z"
        fill="var(--theme-primary)"
      />
      <circle cx="242" cy="108" r="4" fill="var(--theme-accent)" />
    </svg>
  );
}

export function AiAssistantIllustration({ className = "w-28 h-24" }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 180 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="90" cy="78" r="62" fill="var(--theme-soft)" opacity="0.85" />
      {/* Receipt paper floating on left */}
      <rect
        x="22"
        y="34"
        width="54"
        height="72"
        rx="12"
        fill="var(--theme-card)"
        stroke="var(--theme-primary)"
        strokeWidth="2"
      />
      <rect x="32" y="48" width="34" height="5" rx="2.5" fill="var(--theme-primary)" opacity="0.7" />
      <rect x="32" y="60" width="24" height="5" rx="2.5" fill="var(--theme-muted)" opacity="0.45" />
      <rect x="32" y="72" width="30" height="5" rx="2.5" fill="var(--theme-muted)" opacity="0.45" />
      <rect x="32" y="88" width="20" height="6" rx="3" fill="var(--theme-accent)" />

      {/* Friendly AI Orb / Bot */}
      <rect
        x="68"
        y="40"
        width="82"
        height="72"
        rx="26"
        fill="var(--theme-primary)"
      />
      {/* Antenna */}
      <line x1="109" y1="40" x2="109" y2="24" stroke="var(--theme-primary-strong)" strokeWidth="3" strokeLinecap="round" />
      <circle cx="109" cy="20" r="6" fill="var(--theme-accent)" />

      {/* Face screen */}
      <rect x="80" y="54" width="58" height="36" rx="14" fill="var(--theme-card)" />
      <circle cx="98" cy="71" r="4.5" fill="var(--theme-primary)" />
      <circle cx="120" cy="71" r="4.5" fill="var(--theme-primary)" />
      <path
        d="M103 80 C106 84, 112 84, 115 80"
        stroke="var(--theme-primary-strong)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Sparkle */}
      <path
        d="M154 30 L156.5 37.5 L164 40 L156.5 42.5 L154 50 L151.5 42.5 L144 40 L151.5 37.5 Z"
        fill="var(--theme-accent)"
      />
      {/* Scan laser line */}
      <line
        x1="18"
        y1="66"
        x2="78"
        y2="66"
        stroke="var(--theme-accent)"
        strokeWidth="2.5"
        strokeDasharray="4 4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function EmptyLedgerIllustration({ className = "w-44 h-36" }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 220 170"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <ellipse cx="110" cy="96" rx="84" ry="56" fill="var(--theme-soft)" opacity="0.7" />
      {/* Card stack */}
      <rect
        x="58"
        y="30"
        width="104"
        height="112"
        rx="20"
        fill="var(--theme-card)"
        stroke="var(--theme-border)"
        strokeWidth="2"
      />
      <rect x="74" y="48" width="44" height="8" rx="4" fill="var(--theme-primary)" />
      <rect x="74" y="66" width="72" height="6" rx="3" fill="var(--theme-muted)" opacity="0.3" />
      <rect x="74" y="82" width="56" height="6" rx="3" fill="var(--theme-muted)" opacity="0.3" />
      <rect x="74" y="102" width="72" height="22" rx="10" fill="var(--theme-soft)" />
      <circle cx="88" cy="113" r="5" fill="var(--theme-primary)" />
      <rect x="100" y="110" width="36" height="6" rx="3" fill="var(--theme-primary-strong)" opacity="0.7" />

      {/* Floating plus badge */}
      <circle cx="162" cy="126" r="20" fill="var(--theme-primary)" />
      <path d="M162 118 V134 M154 126 H170" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function BudgetTargetIllustration({ className = "w-28 h-24" }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 160 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="80" cy="74" r="56" fill="var(--theme-soft)" opacity="0.75" />
      <circle cx="80" cy="74" r="42" fill="var(--theme-card)" stroke="var(--theme-primary)" strokeWidth="6" />
      <circle cx="80" cy="74" r="24" fill="var(--theme-soft)" stroke="var(--theme-accent)" strokeWidth="5" />
      <circle cx="80" cy="74" r="9" fill="var(--theme-primary)" />
      {/* Arrow hitting target */}
      <path d="M126 28 L86 68" stroke="var(--theme-primary-strong)" strokeWidth="4" strokeLinecap="round" />
      <path d="M116 26 L130 24 L128 38" fill="var(--theme-accent)" />
    </svg>
  );
}

export function TravelModeIllustration({ className = "w-28 h-24" }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 180 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <ellipse cx="90" cy="76" rx="70" ry="50" fill="var(--theme-soft)" opacity="0.75" />
      {/* Globe */}
      <circle cx="76" cy="74" r="40" fill="var(--theme-primary)" />
      <ellipse cx="76" cy="74" rx="18" ry="40" stroke="#ffffff" strokeWidth="2.2" opacity="0.6" />
      <line x1="36" y1="74" x2="116" y2="74" stroke="#ffffff" strokeWidth="2.2" opacity="0.6" />
      <path d="M44 54 C60 60, 92 60, 108 54" stroke="#ffffff" strokeWidth="2" opacity="0.5" />
      <path d="M44 94 C60 88, 92 88, 108 94" stroke="#ffffff" strokeWidth="2" opacity="0.5" />

      {/* Boarding pass card */}
      <rect
        x="98"
        y="46"
        width="64"
        height="58"
        rx="14"
        fill="var(--theme-card)"
        stroke="var(--theme-primary-strong)"
        strokeWidth="2.5"
      />
      <rect x="110" y="58" width="24" height="6" rx="3" fill="var(--theme-primary)" />
      <rect x="110" y="72" width="40" height="5" rx="2.5" fill="var(--theme-muted)" opacity="0.4" />
      <rect x="110" y="84" width="32" height="8" rx="4" fill="var(--theme-soft)" />
      {/* Mini plane */}
      <path
        d="M126 24 L144 30 L134 38 L138 48 L128 40 L118 44 L124 34 L116 28 Z"
        fill="var(--theme-accent)"
      />
    </svg>
  );
}

export function CloudVaultIllustration({ className = "w-28 h-24" }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 180 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <ellipse cx="90" cy="76" rx="70" ry="48" fill="var(--theme-soft)" opacity="0.75" />
      {/* Cloud shape */}
      <path
        d="M52 96 H130 C143 96 152 87 152 76 C152 65 144 56 133 55 C129 40 115 30 98 30 C80 30 65 42 62 59 C50 61 40 70 40 82 C40 90 45 96 52 96Z"
        fill="var(--theme-card)"
        stroke="var(--theme-primary)"
        strokeWidth="3"
      />
      {/* Shield */}
      <path
        d="M92 52 L114 60 V76 C114 91 104 102 92 108 C80 102 70 91 70 76 V60 L92 52Z"
        fill="var(--theme-primary)"
      />
      <path
        d="M83 78 L90 85 L103 70"
        stroke="#ffffff"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DualChartIllustration({ className = "w-24 h-20" }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 150 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="12" y="14" width="126" height="92" rx="20" fill="var(--theme-soft)" opacity="0.7" />
      <rect x="28" y="54" width="14" height="36" rx="6" fill="var(--theme-primary)" />
      <rect x="46" y="66" width="14" height="24" rx="6" fill="var(--theme-accent)" opacity="0.55" />
      <rect x="70" y="38" width="14" height="52" rx="6" fill="var(--theme-primary)" />
      <rect x="88" y="56" width="14" height="34" rx="6" fill="var(--theme-accent)" opacity="0.55" />
      <rect x="112" y="46" width="14" height="44" rx="6" fill="var(--theme-primary)" />
      <path
        d="M35 42 L77 28 L119 34"
        stroke="var(--theme-primary-strong)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="35" cy="42" r="4" fill="var(--theme-card)" stroke="var(--theme-primary-strong)" strokeWidth="2.5" />
      <circle cx="77" cy="28" r="4" fill="var(--theme-card)" stroke="var(--theme-primary-strong)" strokeWidth="2.5" />
      <circle cx="119" cy="34" r="4" fill="var(--theme-card)" stroke="var(--theme-primary-strong)" strokeWidth="2.5" />
    </svg>
  );
}
