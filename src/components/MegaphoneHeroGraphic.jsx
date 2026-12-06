// src/components/MegaphoneHeroGraphic.jsx
import React from 'react';

export default function MegaphoneHeroGraphic({ className = '' }) {
  return (
    <svg
      viewBox="0 0 460 260"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`hero-megaphone-svg ${className}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        {/* Soft mint wave gradients for background */}
        <linearGradient id="mintGrad1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#D1FAE5" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#A7F3D0" stopOpacity="0.4" />
        </linearGradient>

        <linearGradient id="mintGrad2" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#D1FAE5" stopOpacity="0.0" />
        </linearGradient>

        <linearGradient id="coneGrad" x1="0" y1="0" x2="1" y2="0.8">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="70%" stopColor="#F1F5F9" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>

        <linearGradient id="greenSpire" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#059669" stopOpacity="0.25" />
        </linearGradient>

        <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="8" stdDeviation="12" floodColor="#064E3B" floodOpacity="0.12" />
        </filter>
      </defs>

      {/* Background Soft Hills & Clouds */}
      <path
        d="M200 240 C 260 210, 340 220, 460 200 L 460 260 L 200 260 Z"
        fill="url(#mintGrad1)"
      />
      <path
        d="M260 240 C 310 190, 390 195, 460 170 L 460 260 L 260 260 Z"
        fill="url(#mintGrad2)"
      />

      {/* Monas & Landmark Silhouettes */}
      <g opacity="0.45">
        {/* Monas Spire */}
        <path d="M400 70 L402 70 L405 130 L418 135 L418 140 L386 140 L386 135 L399 130 Z" fill="url(#greenSpire)" />
        {/* Monas Flame */}
        <path d="M402 54 C402 54 407 62 403 68 C400 72 399 72 399 72 C399 72 402 65 402 54 Z" fill="#F59E0B" opacity="0.75" />
        {/* Monas Base Platform */}
        <polygon points="378,165 426,165 432,185 372,185" fill="#10B981" opacity="0.35" />
        <rect x="382" y="140" width="40" height="25" fill="#10B981" opacity="0.3" />

        {/* Skyline / Trees backdrop */}
        <circle cx="345" cy="200" r="18" fill="#10B981" opacity="0.25" />
        <circle cx="370" cy="195" r="22" fill="#10B981" opacity="0.3" />
        <circle cx="435" cy="205" r="24" fill="#10B981" opacity="0.25" />
      </g>

      {/* Speech Bubble with 3 Dots */}
      <g filter="url(#softGlow)">
        <path
          d="M330 65 C330 52 342 40 358 40 L388 40 C404 40 416 52 416 65 C416 78 404 90 388 90 L360 90 L342 102 L346 90 C336 88 330 78 330 65 Z"
          fill="#FFFFFF"
        />
        {/* 3 Dots */}
        <circle cx="358" cy="65" r="3.5" fill="#064E3B" />
        <circle cx="373" cy="65" r="3.5" fill="#064E3B" />
        <circle cx="388" cy="65" r="3.5" fill="#064E3B" />
      </g>

      {/* Sound Waves from Megaphone */}
      <g stroke="#10B981" strokeWidth="4" strokeLinecap="round" opacity="0.85">
        <path d="M308 55 L320 45" />
        <path d="M318 78 L334 76" />
        <path d="M312 102 L326 112" />
      </g>

      {/* Main Megaphone */}
      <g filter="url(#softGlow)" transform="translate(10, 15)">
        {/* Megaphone Handle */}
        <path
          d="M246 122 L254 165 C256 172 250 178 243 178 L236 178 C229 178 224 172 222 165 L220 135 Z"
          fill="#064E3B"
        />
        {/* Handle Grip Detail */}
        <path d="M228 148 L248 148" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M230 158 L246 158" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />

        {/* Megaphone Body (Cone) */}
        <path
          d="M230 138 L290 85 C295 80 304 88 300 94 L252 148 C248 152 240 148 238 142 Z"
          fill="url(#coneGrad)"
          stroke="#064E3B"
          strokeWidth="3"
        />

        {/* Megaphone Cone Big Bell */}
        <path
          d="M244 140 L288 78 C290 75 296 76 297 80 L292 142 C291 146 286 148 283 145 Z"
          fill="url(#coneGrad)"
        />

        {/* Megaphone Base Cylinder (Green) */}
        <path
          d="M215 130 C208 124 208 114 216 106 L226 98 C234 90 245 92 250 100 L256 112 C260 120 256 130 248 136 Z"
          fill="#064E3B"
        />

        {/* Megaphone Front Speaker Rim (Angled Oval) */}
        <ellipse
          cx="292"
          cy="92"
          rx="18"
          ry="34"
          transform="rotate(32 292 92)"
          fill="#064E3B"
          stroke="#064E3B"
          strokeWidth="3"
        />
        {/* Inner Speaker Rim */}
        <ellipse
          cx="290"
          cy="92"
          rx="12"
          ry="26"
          transform="rotate(32 290 92)"
          fill="#176B4D"
        />
        {/* Speaker Core */}
        <circle cx="290" cy="92" r="5" fill="#34D399" />
      </g>

      {/* Little green decorative leaves/sparks on left */}
      <g fill="#10B981" opacity="0.6">
        <path d="M210 185 C200 175 195 190 205 195 C215 200 220 190 210 185 Z" />
        <path d="M225 195 C220 185 210 195 215 205 C220 215 230 205 225 195 Z" />
      </g>
    </svg>
  );
}

