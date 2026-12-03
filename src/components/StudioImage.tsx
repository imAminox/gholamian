import { useEffect, useRef, useState } from 'react';
import { Shirt } from 'lucide-react';

interface StudioImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function StudioImage({ src, alt, className = '', fallbackTitle }: StudioImageProps) {
  const [hasError, setHasError] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState<string>('');
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setHasError(false);
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoadedSrc(src);
    }
  }, [src]);

  const isUnsafeSrc =
    typeof src === 'string' &&
    /^\s*(javascript|vbscript|data):/i.test(src);

  if (hasError || !src || isUnsafeSrc) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#EFECE4] to-[#DCD5C7] text-[#5C574F] p-6 text-center">
        <Shirt className="w-8 h-8 mb-2 stroke-[1.25] text-[#171614]/60" />
        <span className="text-xs font-medium tracking-wide text-[#171614]/70">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  const isLoaded = loadedSrc === src;

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onLoad={() => setLoadedSrc(src)}
      onError={() => setHasError(true)}
      className={`w-full h-full object-cover transition-opacity duration-300 ease-out ${
        isLoaded ? 'opacity-100' : 'opacity-90'
      } ${className}`}
    />
  );
}
