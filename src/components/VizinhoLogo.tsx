import React from 'react';

interface VizinhoLogoProps {
  size?: number;
  className?: string;
}

/**
 * Vizinhô brand mark: two location pins angled gently inward to form
 * the roof of a welcoming house, with a subtle smile in the negative space.
 */
export const VizinhoLogo: React.FC<VizinhoLogoProps> = ({ size = 34, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill="#0F766E" />
      {/* Left pin forming left roof pitch */}
      <path
        d="M19.2 10.6C16.2 10.6 11.4 13.6 10.2 17.5C9.2 20.6 10.8 24.4 15.8 28.4L19.1 24.2C16.4 22.1 14.9 19.9 15.5 17.9C16 16.2 17.5 15.1 19.2 15.1V10.6Z"
        fill="#FFFFFF"
      />
      {/* Right pin forming right roof pitch */}
      <path
        d="M20.8 10.6C23.8 10.6 28.6 13.6 29.8 17.5C30.8 20.6 29.2 24.4 24.2 28.4L20.9 24.2C23.6 22.1 25.1 19.9 24.5 17.9C24 16.2 22.5 15.1 20.8 15.1V10.6Z"
        fill="#CCFBF1"
      />
      {/* Subtle roof crest */}
      <path
        d="M11 16.8L20 9.8L29 16.8"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Gentle smile in negative space representing friendly neighbors */}
      <path
        d="M14.8 25.2C16.2 26.8 18 27.6 20 27.6C22 27.6 23.8 26.8 25.2 25.2"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Warm center dot inside roof */}
      <circle cx="20" cy="18.2" r="2.1" fill="#F59E0B" />
    </svg>
  );
};
