import React, { useState } from 'react';

interface BrandLogoProps {
  src?: string;
  alt: string;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ src, alt, className = 'h-8 w-8' }) => {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`${className} rounded-lg bg-primary flex items-center justify-center text-on-primary shrink-0 shadow-xs`}
        aria-label={alt}
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
};

interface AvatarImageProps {
  src?: string;
  alt: string;
  initials: string;
  fallbackClassName?: string;
  className?: string;
}

export const AvatarImage: React.FC<AvatarImageProps> = ({
  src,
  alt,
  initials,
  fallbackClassName = 'bg-primary-fixed text-primary',
  className = 'w-8 h-8 rounded-full',
}) => {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`${className} ${fallbackClassName} flex items-center justify-center font-semibold text-xs shrink-0 select-none`}
        title={alt}
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`${className} object-cover shrink-0`}
    />
  );
};
