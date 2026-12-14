import { useEffect, useState } from 'react';
import {
  isPCloudUrl,
  resolveDirectDownloadUrl,
  resolveMediaImageUrl,
  resolvePlayableStreamUrl,
  resolvePCloudUrlAsync,
} from '../lib/mediaUtils';

export function useResolvedMediaUrl(
  rawUrl?: string | null,
  mode: 'image' | 'stream' | 'download' = 'image',
  fallbackUrl?: string | null
): { url: string; resolving: boolean } {
  const effectiveRaw =
    mode === 'download'
      ? (rawUrl && rawUrl.trim()) || (fallbackUrl && fallbackUrl.trim()) || ''
      : (rawUrl && rawUrl.trim()) || '';

  const needsAsync = isPCloudUrl(effectiveRaw);

  const syncValue = (() => {
    if (!effectiveRaw || needsAsync) return '';
    if (mode === 'image') return resolveMediaImageUrl(effectiveRaw);
    if (mode === 'download') return resolveDirectDownloadUrl(effectiveRaw, fallbackUrl);
    return resolvePlayableStreamUrl(effectiveRaw);
  })();

  const [asyncUrl, setAsyncUrl] = useState<string>('');
  const [resolving, setResolving] = useState<boolean>(needsAsync);

  useEffect(() => {
    if (!effectiveRaw || !needsAsync) {
      setAsyncUrl('');
      setResolving(false);
      return;
    }

    let cancelled = false;
    setResolving(true);

    resolvePCloudUrlAsync(effectiveRaw).then((resolved) => {
      if (!cancelled) {
        setAsyncUrl(resolved);
        setResolving(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [effectiveRaw, needsAsync]);

  return {
    url: needsAsync ? asyncUrl : syncValue,
    resolving: needsAsync ? resolving : false,
  };
}
