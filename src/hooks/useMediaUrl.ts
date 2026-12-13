import { useEffect, useState } from 'react';
import { getMediaObjectUrl } from '../services/mediaStore';
import type { SlideBackground } from '../types';

/**
 * Resuelve la URL utilizable de un fondo (soporta URLs directas, data URLs y
 * archivos locales de video/imagen guardados en IndexedDB).
 */
export function useResolvedBackgroundUrl(background: SlideBackground | null | undefined): string {
  const [resolvedUrl, setResolvedUrl] = useState<string>(background?.value ?? '');

  useEffect(() => {
    if (!background) {
      setResolvedUrl('');
      return;
    }

    if (background.type === 'color' || background.type === 'gradient') {
      setResolvedUrl(background.value);
      return;
    }

    let cancelled = false;

    if (background.mediaId) {
      getMediaObjectUrl(background.mediaId).then((blobUrl) => {
        if (cancelled) return;
        if (blobUrl) {
          setResolvedUrl(blobUrl);
        } else {
          setResolvedUrl(background.value || '');
        }
      });
    } else {
      setResolvedUrl(background.value || '');
    }

    return () => {
      cancelled = true;
    };
  }, [background?.id, background?.mediaId, background?.type, background?.value]);

  return resolvedUrl;
}
