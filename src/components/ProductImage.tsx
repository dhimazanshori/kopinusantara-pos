import { useState } from 'react';
import { Coffee } from 'lucide-react';

interface ProductImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function ProductImage({ src, alt, className = '' }: ProductImageProps) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F2E9DD] to-[#E5D7C6] text-[#5C4332] ${className}`}
        aria-label={alt}
      >
        <Coffee className="w-7 h-7 opacity-70" />
        <span className="mt-1.5 text-[11px] font-medium px-2 text-center line-clamp-1 opacity-80">
          {alt}
        </span>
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
}
