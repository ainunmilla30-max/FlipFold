import React from 'react';
import type { LogoAnimationStyle } from '../types';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom FlipFold Laundry mark: folded linen layers forming the letter "F"
 * paired with fresh translucent water bubbles.
 */
export const BrandLogoMark: React.FC<BrandLogoProps> = ({ size = 36, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="ff-mark-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#2F80ED" />
        <stop offset="65%" stopColor="#5B7CFA" />
        <stop offset="100%" stopColor="#7C5CFA" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="16" fill="url(#ff-mark-bg)" />
    <path d="M16 17C16 14.7909 17.7909 13 20 13H27.5V48C27.5 50.2091 25.7091 52 23.5 52H20C17.7909 52 16 50.2091 16 48V17Z" fill="#FFFFFF" />
    <path d="M27.5 13H43C45.2091 13 47 14.7909 47 17V20.5C47 22.7091 45.2091 24.5 43 24.5H27.5V13Z" fill="#EAF3FF" />
    <path d="M21 29H38.5C40.7091 29 42.5 30.7909 42.5 33V34.5C42.5 36.7091 40.7091 38.5 38.5 38.5H21V29Z" fill="#D4E8FF" />
    <line x1="27.5" y1="13" x2="27.5" y2="24.5" stroke="#B6D6FB" strokeWidth="1.2" />
    <circle cx="47.5" cy="30.5" r="3.2" fill="#D5F6EB" />
    <circle cx="41.5" cy="45.5" r="4.5" fill="#FFFFFF" fillOpacity="0.45" />
    <circle cx="40.2" cy="44.2" r="1.2" fill="#FFFFFF" />
    <circle cx="50.5" cy="39" r="2" fill="#FFFFFF" fillOpacity="0.65" />
    <circle cx="51" cy="21" r="1.8" fill="#D5F6EB" fillOpacity="0.9" />
  </svg>
);

interface AnimatedLogoProps {
  logoUrl?: string;
  brandName?: string;
  animation?: LogoAnimationStyle;
  size?: number;
  darkSurface?: boolean;
}

/**
 * Dynamic logo animation wrapper: automatically binds and replays its entrance
 * and ambient motion whenever the displayed logo source or animation preset changes.
 */
export const AnimatedLogo: React.FC<AnimatedLogoProps> = ({
  logoUrl,
  brandName = 'FlipFold Laundry',
  animation = 'float',
  size = 88,
  darkSurface = false,
}) => {
  const logoKey = `${logoUrl || 'default-flipfold-mark'}::${animation}`;
  const motionClass =
    animation === 'flip'
      ? 'ff-logo-anim-flip'
      : animation === 'breathe'
        ? 'ff-logo-anim-breathe'
        : 'ff-logo-anim-float';

  const ringColor = darkSurface ? 'border-white/40' : 'border-[#2F80ED]/35';
  const bubbleColor = darkSurface ? 'bg-[#D5F6EB]/85' : 'bg-[#7C5CFA]/30';
  const bubbleAlt = darkSurface ? 'bg-white/75' : 'bg-[#2F80ED]/30';

  return (
    <div
      key={logoKey}
      className="relative inline-flex items-center justify-center ff-logo-enter"
      style={{ width: size * 1.48, height: size * 1.48 }}
    >
      {/* Dynamic water-ripple halo rings */}
      {(animation === 'ripple' || animation === 'breathe') && (
        <>
          <span
            aria-hidden="true"
            className={`absolute inset-3 rounded-[28px] border-2 ${ringColor} ff-ripple-ring pointer-events-none`}
          />
          <span
            aria-hidden="true"
            className={`absolute inset-3 rounded-[28px] border-2 ${ringColor} ff-ripple-ring-delayed pointer-events-none`}
          />
        </>
      )}

      {/* Dynamic orbiting water droplets */}
      {animation === 'orbit' && (
        <span
          aria-hidden="true"
          className="absolute inset-1 rounded-full ff-orbit-spin pointer-events-none"
        >
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#D5F6EB] shadow-sm" />
          <span className="absolute bottom-2 right-2 w-2.5 h-2.5 rounded-full bg-[#7C5CFA]/80" />
          <span className="absolute top-1/2 -left-1 w-2 h-2 rounded-full bg-[#2F80ED]/80" />
        </span>
      )}

      {/* Rising fresh bubbles linked to active logo */}
      {(animation === 'float' || animation === 'flip') && (
        <>
          <span
            aria-hidden="true"
            className={`absolute -right-1 top-5 w-2.5 h-2.5 rounded-full ${bubbleColor} ff-bubble-rise-1 pointer-events-none`}
          />
          <span
            aria-hidden="true"
            className={`absolute -left-1 bottom-7 w-2 h-2 rounded-full ${bubbleAlt} ff-bubble-rise-2 pointer-events-none`}
          />
          <span
            aria-hidden="true"
            className={`absolute right-4 -top-1 w-1.5 h-1.5 rounded-full ${bubbleAlt} ff-bubble-rise-3 pointer-events-none`}
          />
        </>
      )}

      {/* Main logo artwork (re-mounts and animates whenever logoUrl changes) */}
      <div
        className={`relative z-10 flex items-center justify-center rounded-2xl overflow-hidden shadow-xl shadow-[#142033]/20 ${
          logoUrl ? 'bg-white/95 p-1.5 ring-1 ring-white/60' : ''
        } ${motionClass}`}
        style={{ width: size, height: size }}
      >
        {logoUrl ? (
          <img
            src={logoUrl}
            alt={`${brandName} logo`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain rounded-xl"
          />
        ) : (
          <BrandLogoMark size={size} />
        )}
      </div>
    </div>
  );
};

interface BrandLockupProps {
  name?: string;
  tagline?: string;
  logoUrl?: string;
  compact?: boolean;
}

export const BrandLockup: React.FC<BrandLockupProps> = ({
  name = 'FlipFold Laundry',
  tagline = 'Clean. Folded. Delivered.',
  logoUrl,
  compact = false,
}) => {
  const iconSize = compact ? 32 : 40;
  return (
    <div className="flex items-center gap-3 min-w-0">
      {logoUrl ? (
        <div
          className="shrink-0 rounded-xl bg-white border border-[#E2EAF3] p-0.5 flex items-center justify-center overflow-hidden"
          style={{ width: iconSize, height: iconSize }}
        >
          <img
            src={logoUrl}
            alt={`${name} logo`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain rounded-lg"
          />
        </div>
      ) : (
        <BrandLogoMark size={iconSize} className="shrink-0" />
      )}
      <div className="min-w-0 leading-tight">
        <div className={`font-display font-semibold tracking-tight text-[#142033] truncate ${compact ? 'text-base' : 'text-lg'}`}>
          {name}
        </div>
        {!compact && (
          <div className="text-xs text-[#5A6B82] truncate">{tagline}</div>
        )}
      </div>
    </div>
  );
};
