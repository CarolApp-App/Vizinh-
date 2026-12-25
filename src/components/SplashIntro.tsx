import React, { useEffect, useState } from 'react';
import { VizinhoLogo } from './VizinhoLogo';

interface SplashIntroProps {
  onFinish: () => void;
}

type SplashPhase = 1 | 2 | 3;

const PHASE_COPY: Record<SplashPhase, string> = {
  1: 'Olhando a rua...',
  2: 'Abrindo o celular...',
  3: 'Marcado no Vizinhô!',
};

export const SplashIntro: React.FC<SplashIntroProps> = ({ onFinish }) => {
  const [phase, setPhase] = useState<SplashPhase>(1);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setPhase(3);
      const tFade = window.setTimeout(() => setFading(true), 850);
      const tEnd = window.setTimeout(onFinish, 1200);
      return () => {
        window.clearTimeout(tFade);
        window.clearTimeout(tEnd);
      };
    }

    const t2 = window.setTimeout(() => setPhase(2), 1450);
    const t3 = window.setTimeout(() => setPhase(3), 2280);
    const tFade = window.setTimeout(() => setFading(true), 3200);
    const tEnd = window.setTimeout(onFinish, 3620);

    return () => {
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(tFade);
      window.clearTimeout(tEnd);
    };
  }, [onFinish]);

  const handleSkip = () => {
    setFading(true);
    window.setTimeout(onFinish, 220);
  };

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F8F9FA] dark:bg-[#121212] px-6 transition-opacity duration-400 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-live="polite"
      aria-label="Abrindo o Vizinhô"
    >
      {/* Skip Button */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute top-5 right-5 min-h-[40px] px-4 rounded-xl bg-white/80 dark:bg-white/8 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
      >
        Pular
      </button>

      {/* Main Illustration Stage */}
      <div className="relative w-full max-w-[300px] aspect-square flex items-center justify-center">
        <svg
          viewBox="0 0 280 280"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label="Vizinho olhando para os lados, pegando o celular e marcando no app Vizinhô"
        >
          {/* Soft Circular Neighborhood Backdrop */}
          <circle
            cx="140"
            cy="146"
            r="112"
            className="fill-[#E6F4F2] dark:fill-[#1A2A28]"
          />

          {/* Subtle Houses Silhouette */}
          <g className="fill-[#CFE6E2] dark:fill-[#223734]">
            <path d="M52 192V150L78 131L104 150V192H52Z" />
            <rect x="64" y="160" width="12" height="14" rx="2" className="fill-white/75 dark:fill-[#121212]/45" />
            <rect x="82" y="160" width="12" height="14" rx="2" className="fill-white/75 dark:fill-[#121212]/45" />
            <path d="M174 192V144L204 122L234 144V192H174Z" />
            <rect x="188" y="156" width="13" height="15" rx="2" className="fill-white/75 dark:fill-[#121212]/45" />
            <rect x="208" y="156" width="13" height="15" rx="2" className="fill-white/75 dark:fill-[#121212]/45" />
          </g>

          {/* Small Trees */}
          <g>
            <rect x="44" y="176" width="4" height="18" rx="2" className="fill-[#7A9C97] dark:fill-[#334F4B]" />
            <circle cx="46" cy="171" r="11" className="fill-[#8FD1C7] dark:fill-[#1F5E57]" />
            <rect x="234" y="174" width="4" height="20" rx="2" className="fill-[#7A9C97] dark:fill-[#334F4B]" />
            <circle cx="236" cy="169" r="12" className="fill-[#8FD1C7] dark:fill-[#1F5E57]" />
          </g>

          {/* Ground / Sidewalk */}
          <path
            d="M36 196C72 188 208 188 244 196C232 230 190 256 140 256C90 256 48 230 36 196Z"
            className="fill-[#D4EBE8] dark:fill-[#182322]"
          />

          {/* Left & Right Looking Indicators (arc glances) */}
          <g className="splash-scan-left">
            <path
              d="M84 96C76 101 76 113 84 118"
              fill="none"
              stroke="#0F766E"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M74 91C63 99 63 116 74 123"
              fill="none"
              stroke="#0F766E"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.5"
            />
          </g>

          <g className="splash-scan-right">
            <path
              d="M196 96C204 101 204 113 196 118"
              fill="none"
              stroke="#0F766E"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M206 91C217 99 217 116 206 123"
              fill="none"
              stroke="#0F766E"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.5"
            />
          </g>

          {/* Neighbor Character Torso (friendly teal hoodie) */}
          <g>
            {/* Shadow under character */}
            <ellipse
              cx="134"
              cy="228"
              rx="42"
              ry="8"
              className="fill-[#0F766E]/15 dark:fill-black/35"
            />
            {/* Shoulders / Hoodie */}
            <path
              d="M88 224C88 178 106 154 134 154C162 154 180 178 180 224H88Z"
              fill="#0F766E"
            />
            {/* Hoodie Collar / V-detail */}
            <path
              d="M118 156C124 168 144 168 150 156"
              fill="none"
              stroke="#0B5953"
              strokeWidth="4"
              strokeLinecap="round"
            />
            {/* Neck */}
            <rect x="125" y="138" width="18" height="22" rx="8" fill="#E8B491" />

            {/* Left Arm relaxed */}
            <path
              d="M95 174C86 188 85 207 90 220"
              fill="none"
              stroke="#0D645D"
              strokeWidth="16"
              strokeLinecap="round"
            />
          </g>

          {/* Neighbor Head & Animated Eyes (looks left, then right, then down at phone) */}
          <g className="splash-head">
            {/* Ears */}
            <circle cx="105" cy="112" r="7" fill="#E8B491" />
            <circle cx="163" cy="112" r="7" fill="#E8B491" />
            {/* Face */}
            <rect x="106" y="79" width="56" height="62" rx="28" fill="#F2C6A7" />
            {/* Hair Cap */}
            <path
              d="M104 108C104 82 117 70 135 70C154 70 165 82 165 104C158 93 149 90 138 90C124 90 113 96 104 108Z"
              fill="#272A30"
            />
            {/* Eyes + Brows + Warm Smile shifting with gaze */}
            <g className="splash-eyes">
              <circle cx="123" cy="110" r="3.4" fill="#1F2937" />
              <circle cx="145" cy="110" r="3.4" fill="#1F2937" />
              {/* Tiny eye shine */}
              <circle cx="124.2" cy="108.8" r="1.1" fill="#FFFFFF" />
              <circle cx="146.2" cy="108.8" r="1.1" fill="#FFFFFF" />
              {/* Friendly brows */}
              <path
                d="M118 102C121 100 125 100 128 102"
                fill="none"
                stroke="#272A30"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M140 102C143 100 147 100 150 102"
                fill="none"
                stroke="#272A30"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              {/* Soft cheeks */}
              <circle cx="116" cy="119" r="4" fill="#F09E8B" opacity="0.45" />
              <circle cx="152" cy="119" r="4" fill="#F09E8B" opacity="0.45" />
              {/* Smile */}
              <path
                d="M126 123C130 128 138 128 142 123"
                fill="none"
                stroke="#A86446"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </g>
          </g>

          {/* Right Arm + Smartphone raising up and tapping in Vizinhô */}
          <g className="splash-arm-phone">
            {/* Forearm sleeve */}
            <path
              d="M168 184L188 160"
              stroke="#0D645D"
              strokeWidth="16"
              strokeLinecap="round"
            />
            {/* Hand holding phone */}
            <circle cx="188" cy="158" r="9.5" fill="#F2C6A7" />

            {/* Sleek Smartphone */}
            <g transform="translate(174, 108)">
              <rect
                x="0"
                y="0"
                width="44"
                height="72"
                rx="9"
                fill="#111827"
                stroke="#374151"
                strokeWidth="1.5"
              />
              {/* Phone Screen */}
              <rect x="4" y="5" width="36" height="62" rx="6" fill="#F8F9FA" />
              {/* Tiny Top Bar */}
              <rect x="14" y="8" width="16" height="2.6" rx="1.3" fill="#CBD5E1" />
              {/* Mini Map Grid Lines */}
              <path
                d="M4 25H40M4 41H40M19 14V51M30 14V51"
                stroke="#E2E8F0"
                strokeWidth="1.6"
              />
              {/* Mini Pin inside Phone */}
              <circle cx="22" cy="30" r="6" fill="#0F766E" opacity="0.2" />
              <circle cx="22" cy="30" r="3" fill="#0F766E" />
              {/* Teal "Avisar" Button inside Phone */}
              <rect x="9" y="53" width="26" height="10" rx="4" fill="#0F766E" />

              {/* Tap Ripple on "Avisar" Button */}
              <circle
                cx="22"
                cy="58"
                r="8"
                fill="#10B981"
                className="splash-tap-ripple"
              />

              {/* Friendly Tapping Thumb */}
              <ellipse
                cx="24"
                cy="60"
                rx="7"
                ry="5.5"
                fill="#F2C6A7"
                stroke="#E1AF8D"
                strokeWidth="1"
                className="splash-thumb"
              />
            </g>
          </g>

          {/* Popping Vizinhô Alert Pin Confirmation above Phone */}
          <g transform="translate(174, 48)">
            <g className="splash-pin-pop">
              <rect
                x="0"
                y="0"
                width="58"
                height="44"
                rx="14"
                fill="#FFFFFF"
                stroke="#0F766E"
                strokeWidth="2"
                className="dark:fill-[#1C1D1F]"
              />
              {/* Tiny speech tail */}
              <path
                d="M19 43L25 51L31 43Z"
                fill="#0F766E"
              />
              {/* Coral / Green Alert Check Pin */}
              <circle cx="21" cy="22" r="10" fill="#10B981" />
              <path
                d="M16.5 22L19.6 25.1L25.6 19.1"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Mini text lines */}
              <rect x="36" y="16" width="14" height="4" rx="2" fill="#0F766E" />
              <rect x="36" y="24" width="10" height="3.5" rx="1.75" fill="#94A3B8" />
            </g>
          </g>
        </svg>
      </div>

      {/* Brand Wordmark + Dynamic Step Caption */}
      <div className="splash-brand-reveal flex flex-col items-center text-center mt-2">
        <div className="flex items-center gap-2.5">
          <VizinhoLogo size={38} />
          <span className="font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Vizinhô
          </span>
        </div>
        <p className="text-sm font-medium text-[#0F766E] dark:text-[#5EEAD4] mt-2 min-h-[20px]">
          {PHASE_COPY[phase]}
        </p>
      </div>
    </div>
  );
};
