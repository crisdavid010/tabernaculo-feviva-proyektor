import type { CountdownConfig, SlideItem, TickerSpeed } from '../types';

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatTimeMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Calcula los segundos restantes reales sin deriva incluso en pestañas en segundo plano */
export function getEffectiveRemainingSeconds(countdown: CountdownConfig, nowMs = Date.now()): number {
  if (!countdown.isRunning || !countdown.endsAt) {
    return Math.max(0, Math.ceil(countdown.remainingSeconds));
  }
  const diff = (countdown.endsAt - nowMs) / 1000;
  return Math.max(0, Math.ceil(diff));
}

export function getTickerDurationSeconds(speed: TickerSpeed): number {
  switch (speed) {
    case 'slow':
      return 34;
    case 'fast':
      return 14;
    case 'normal':
    default:
      return 22;
  }
}

/**
 * Divide un texto largo (letras pegadas desde un documento) en diapositivas
 * separando por líneas en blanco.
 */
export function splitLyricsIntoSlides(rawText: string, prefixLabel = 'Estrofa'): SlideItem[] {
  const blocks = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((block) => block.trim())
    .filter(Boolean);

  return blocks.map((block, index) => {
    const lines = block.split('\n');
    const firstLine = lines[0].trim();
    // Si la primera línea es un encabezado tipo [Coro] o Coro:, úsala como etiqueta
    const bracketMatch = firstLine.match(/^\[(.+)\]$/);
    const colonMatch =
      lines.length > 1 && firstLine.length <= 24 ? firstLine.match(/^([A-Za-zÁÉÍÓÚáéíóúÑñ0-9\s]+):$/) : null;

    if (bracketMatch && lines.length > 1) {
      return {
        id: generateId('slide'),
        label: bracketMatch[1].trim(),
        text: lines.slice(1).join('\n').trim(),
      };
    }

    if (colonMatch && lines.length > 1) {
      return {
        id: generateId('slide'),
        label: colonMatch[1].trim(),
        text: lines.slice(1).join('\n').trim(),
      };
    }

    return {
      id: generateId('slide'),
      label: `${prefixLabel} ${index + 1}`,
      text: block,
    };
  });
}
