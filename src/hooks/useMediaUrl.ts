import { useEffect, useState } from 'react';
import { getMediaDataUrl, getMediaObjectUrl } from '../services/mediaStore';
import type { SlideBackground } from '../types';

function isDirectUrl(url: string | undefined): boolean {
  if (!url) return false;
  return (
    url.startsWith('data:') ||
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('/') ||
    url.startsWith('blob:')
  );
}

/**
 * Resuelve la URL utilizable de un fondo (soporta URLs directas, data URLs y
 * archivos locales de video/imagen guardados en IndexedDB).
 * Para imágenes y páginas PDF usa data URL desde IndexedDB en lugar de blob: URLs
 * para evitar fallos de origen entre ventanas.
 */
export function useResolvedBackgroundUrl(background: SlideBackground | null | undefined): string {
  const [resolvedUrl, setResolvedUrl] = useState<string>(
    () => background?.value || background?.thumbnail || ''
  );

  useEffect(() => {
    if (!background) {
      setResolvedUrl('');
      return;
    }

    if (background.type === 'color' || background.type === 'gradient') {
      setResolvedUrl(background.value);
      return;
    }

    // Si ya trae un data URL, URL absoluta o blob local de esta misma ventana, usarlo directo
    if (isDirectUrl(background.value)) {
      setResolvedUrl(background.value);
      return;
    }

    let cancelled = false;

    // Mostrar miniatura inmediata mientras carga la versión completa de IndexedDB
    if (background.thumbnail) {
      setResolvedUrl(background.thumbnail);
    } else {
      setResolvedUrl('');
    }

    if (background.mediaId) {
      const loader =
        background.type === 'video'
          ? getMediaObjectUrl(background.mediaId)
          : getMediaDataUrl(background.mediaId);

      void loader.then((url) => {
        if (cancelled) return;
        if (url) {
          setResolvedUrl(url);
        } else if (background.thumbnail) {
          setResolvedUrl(background.thumbnail);
        } else {
          setResolvedUrl(background.value || '');
        }
      });
    } else {
      setResolvedUrl(background.value || background.thumbnail || '');
    }

    return () => {
      cancelled = true;
    };
  }, [background?.id, background?.mediaId, background?.type, background?.value, background?.thumbnail]);

  return resolvedUrl;
}
