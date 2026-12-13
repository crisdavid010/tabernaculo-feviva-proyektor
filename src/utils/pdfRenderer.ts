import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { saveMediaBlob } from '../services/mediaStore';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface RenderedPdfResult {
  pageCount: number;
  pdfPageMediaIds: string[];
  thumbnailDataUrl: string;
}

/**
 * Renderiza cada página de un archivo PDF usando pdfjs-dist en un canvas
 * de alta nitidez y guarda cada página como Blob JPEG en IndexedDB para
 * proyectarla instantáneamente sin saturar localStorage.
 */
export async function renderPdfToIndexedDb(
  assetId: string,
  file: File,
  onProgress?: (current: number, total: number) => void
): Promise<RenderedPdfResult> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const pageCount = pdf.numPages;
  const pdfPageMediaIds: string[] = [];
  let thumbnailDataUrl = '';

  const MAX_WIDTH = 1440;

  for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
    onProgress?.(pageNum, pageCount);
    const page = await pdf.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(2, MAX_WIDTH / Math.max(1, baseViewport.width));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el lienzo canvas para el PDF.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error(`No se pudo exportar la página ${pageNum} del PDF.`));
        },
        'image/jpeg',
        0.88
      );
    });

    const pageMediaId = `${assetId}-page-${pageNum - 1}`;
    await saveMediaBlob(
      pageMediaId,
      blob,
      `${file.name} (Página ${pageNum})`,
      'image/jpeg'
    );
    pdfPageMediaIds.push(pageMediaId);

    // Generar miniatura liviana solo para la primera página
    if (pageNum === 1) {
      const thumbCanvas = document.createElement('canvas');
      const thumbScale = Math.min(1, 280 / Math.max(1, canvas.width));
      thumbCanvas.width = Math.max(1, Math.round(canvas.width * thumbScale));
      thumbCanvas.height = Math.max(1, Math.round(canvas.height * thumbScale));
      const thumbCtx = thumbCanvas.getContext('2d');
      if (thumbCtx) {
        thumbCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
        thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);
      }
    }
  }

  return { pageCount, pdfPageMediaIds, thumbnailDataUrl };
}

/** Genera una miniatura compacta para una imagen cargada localmente */
export function createImageThumbnail(file: File, maxWidth = 280): Promise<string> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxWidth / Math.max(1, img.width));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          resolve('');
        }
      } catch {
        resolve('');
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve('');
    };
    img.src = objectUrl;
  });
}

/** Lee la duración en segundos de un archivo local de video o audio usando Object URL */
export function probeMediaDuration(file: File, kind: 'video' | 'audio'): Promise<number | undefined> {
  return new Promise((resolve) => {
    const el = document.createElement(kind);
    const url = URL.createObjectURL(file);
    el.preload = 'metadata';
    const cleanup = () => {
      URL.revokeObjectURL(url);
      el.remove();
    };
    el.onloadedmetadata = () => {
      const dur = Number.isFinite(el.duration) ? el.duration : undefined;
      cleanup();
      resolve(dur);
    };
    el.onerror = () => {
      cleanup();
      resolve(undefined);
    };
    el.src = url;
  });
}
