import React, { useEffect, useState } from 'react';
import type { LogoAnimationStyle } from '../types';
import { AnimatedLogo } from './BrandLogo';

interface LoginTransitionProps {
  brandName: string;
  tagline: string;
  userName: string;
  logoUrl?: string;
  backgroundUrl?: string;
  animation?: LogoAnimationStyle;
  onComplete: () => void;
}

export const LoginTransition: React.FC<LoginTransitionProps> = ({
  brandName,
  tagline,
  userName,
  logoUrl,
  backgroundUrl,
  animation = 'float',
  onComplete,
}) => {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const tExit = setTimeout(() => setExiting(true), 1280);
    const tDone = setTimeout(() => onComplete(), 1640);
    return () => {
      clearTimeout(tExit);
      clearTimeout(tDone);
    };
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#162742] ${
        exiting ? 'ff-transition-exit pointer-events-none' : ''
      }`}
      role="status"
      aria-live="polite"
    >
      {/* Latar belakang & overlay identik dengan halaman login */}
      {backgroundUrl && (
        <img
          key={backgroundUrl}
          src={backgroundUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-br from-[#0F2342]/70 via-[#19355E]/45 to-[#4C2EC4]/65" />

      {/* Cahaya latar lembut identik dengan panggung login */}
      <div
        aria-hidden="true"
        className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#2F80ED]/25 blur-3xl pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-[#7C5CFA]/30 blur-3xl pointer-events-none"
      />

      <div className="relative z-10 flex flex-col items-center text-center px-6 space-y-5 text-white max-w-md">
        <AnimatedLogo
          logoUrl={logoUrl}
          brandName={brandName}
          animation={animation}
          size={112}
          darkSurface
        />

        <div className="space-y-1.5 ff-animate-in">
          <div className="text-xs font-medium text-[#D5F6EB] tracking-wide">
            {tagline}
          </div>
          <h2 className="font-display text-3xl font-semibold tracking-tight">
            Selamat datang, {userName.split(' ')[0]}
          </h2>
          <p className="text-xs text-white/85">
            Membuka dasbor {brandName}...
          </p>
        </div>

        <div className="w-52 h-1 rounded-full bg-white/25 overflow-hidden">
          <div className="h-full w-full rounded-full bg-white ff-transition-bar" />
        </div>
      </div>
    </div>
  );
};
