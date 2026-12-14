import React, { useEffect, useState } from 'react';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';

interface ResolvedImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallbackSrc?: string;
  fallback?: React.ReactNode;
}

export const ResolvedImage: React.FC<ResolvedImageProps> = ({
  src,
  fallbackSrc,
  fallback = null,
  alt = '',
  className = '',
  onError,
  ...rest
}) => {
  const { url, resolving } = useResolvedMediaUrl(src, 'image');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src, url]);

  const effectiveSrc = !failed && url ? url : fallbackSrc || '';

  if (resolving && !effectiveSrc) {
    return <div className={`bg-[#13141A] animate-pulse ${className}`} aria-hidden="true" />;
  }

  if (!effectiveSrc) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={(e) => {
        setFailed(true);
        onError?.(e);
      }}
      {...rest}
    />
  );
};
