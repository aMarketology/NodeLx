import React from 'react';
import { Link } from 'react-router-dom';

/** Engraved botanical crimson rose emblem (crisp vector etching fallback + PNG support). */
export function NodlkxRose({ size = 26, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Stem & thorns */}
      <path d="M32 36 C31 44, 30 52, 28 60" stroke="#263E36" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M30.5 47 L27 45" stroke="#263E36" strokeWidth="1.2" strokeLinecap="round" />
      {/* Botanical leaves with etched veins */}
      <path d="M30 48 C22 46, 15 41, 13 35 C20 35, 27 39, 30 45 Z" fill="#263E36" fillOpacity="0.88" stroke="#081430" strokeWidth="0.7" />
      <path d="M15 37 C20 40, 25 43, 29 46" stroke="#FAF6F3" strokeWidth="0.6" strokeOpacity="0.65" />
      <path d="M31 44 C39 41, 46 36, 49 30 C42 30, 35 34, 31 41 Z" fill="#263E36" fillOpacity="0.88" stroke="#081430" strokeWidth="0.7" />
      <path d="M47 32 C42 35, 37 38, 32 42" stroke="#FAF6F3" strokeWidth="0.6" strokeOpacity="0.65" />
      {/* Sepals */}
      <path d="M26 35 C23 37, 20 38, 18 36 C21 34, 24 33, 27 33 Z" fill="#263E36" />
      <path d="M38 35 C41 37, 44 38, 46 36 C43 34, 40 33, 37 33 Z" fill="#263E36" />
      {/* Outer rose petals */}
      <path d="M32 36 C20 36, 15 26, 19 18 C22 13, 28 11, 32 13 C36 11, 42 13, 45 18 C49 26, 44 36, 32 36 Z" fill="#AC3448" stroke="#782C3C" strokeWidth="1" />
      {/* Layered engraved petals */}
      <path d="M21 22 C24 16, 32 14, 39 18 C43 22, 41 30, 33 32 C25 33, 19 28, 21 22 Z" fill="#B93B50" stroke="#782C3C" strokeWidth="0.9" />
      <path d="M25 22 C27 17, 35 17, 38 22 C40 26, 36 30, 31 30 C26 30, 24 26, 25 22 Z" fill="#AC3448" stroke="#782C3C" strokeWidth="0.9" />
      {/* Inner spiral & fine hatching */}
      <path d="M28 23 C29 19.5, 35 19.5, 35.5 23 C36 26, 32 27.5, 30 26 C28.5 25, 29.5 22.5, 32 22.5" stroke="#FAF6F3" strokeWidth="1" strokeLinecap="round" strokeOpacity="0.82" />
      <path d="M23 27 C25 29, 28 31, 32 31.5" stroke="#782C3C" strokeWidth="0.8" strokeLinecap="round" />
      <path d="M41 25 C40 28, 37 31, 33 32" stroke="#782C3C" strokeWidth="0.8" strokeLinecap="round" />
    </svg>
  );
}

/** Delicate antique manuscript corner flourish. */
export function BotanicalCorner({ position = 'top-left', className = '' }) {
  const transforms = {
    'top-left': '',
    'top-right': 'scale(-1, 1)',
    'bottom-left': 'scale(1, -1)',
    'bottom-right': 'scale(-1, -1)',
  };
  return (
    <svg
      width="44"
      height="44"
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{ transform: transforms[position] || '' }}
      aria-hidden="true"
    >
      <path d="M2 2 H38 M2 2 V38" stroke="#782C3C" strokeWidth="0.9" strokeOpacity="0.45" />
      <path d="M6 6 H28 M6 6 V28" stroke="#E8D8C8" strokeWidth="1" />
      <path d="M6 6 C14 6, 18 10, 22 14" stroke="#263E36" strokeWidth="0.8" strokeOpacity="0.45" strokeLinecap="round" />
      <path d="M12 8 C14 5, 18 5, 19 8 C16 9, 13 9, 12 8 Z" fill="#263E36" fillOpacity="0.38" />
      <path d="M8 12 C5 14, 5 18, 8 19 C9 16, 9 13, 8 12 Z" fill="#263E36" fillOpacity="0.38" />
      <circle cx="6" cy="6" r="2.2" fill="#AC3448" fillOpacity="0.7" />
    </svg>
  );
}

export default function Brand({ to = '/admin', showTagline = false }) {
  return (
    <Link to={to} className="brand">
      <img
        src="/nodlkx-rose.jpg"
        alt="Austin-Web LKX Botanical Rose"
        width={30}
        height={30}
        className="brand-rose"
        style={{ width: 30, height: 30, objectFit: 'contain', mixBlendMode: 'multiply' }}
      />
      <span className="brand-lockup">
        <span className="brand-name">Austin-Web LKX</span>
        {showTagline && <span className="brand-tagline">NODE LIST OF KEYS · MODULAR FRONT-END BUILDER</span>}
      </span>
    </Link>
  );
}
