import { Activity, AlertTriangle, Coffee, RefreshCw, Volume2, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface AvCabinModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AvCabinModal({ isOpen, onClose }: AvCabinModalProps) {
  const [escucheCount, setEscucheCount] = useState<number>(() => {
    const saved = localStorage.getItem('tfv_escucha_count');
    return saved ? Number(saved) || 0 : 7;
  });
  const [showColorBars, setShowColorBars] = useState(false);
  const [vuLevels, setVuLevels] = useState<number[]>([65, 80, 45, 90, 70, 55, 85, 60]);

  useEffect(() => {
    if (!isOpen) return;
    const interval = window.setInterval(() => {
      setVuLevels([
        Math.floor(Math.random() * 40) + 50,
        Math.floor(Math.random() * 35) + 60,
        Math.floor(Math.random() * 50) + 40,
        Math.floor(Math.random() * 30) + 65,
        Math.floor(Math.random() * 45) + 55,
        Math.floor(Math.random() * 40) + 45,
        Math.floor(Math.random() * 35) + 70,
        Math.floor(Math.random() * 40) + 50,
      ]);
    }, 180);
    return () => window.clearInterval(interval);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleIncrementEscucha = () => {
    const next = escucheCount + 1;
    setEscucheCount(next);
    localStorage.setItem('tfv_escucha_count', String(next));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fadeIn">
      <div className="max-w-xl w-full bg-[#13151b] border border-[#d4af37] rounded-[2px] shadow-[0_24px_64px_rgba(0,0,0,0.8)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#191c24] border-b border-[rgba(245,246,248,0.08)]">
          <div className="flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-[#d4af37] animate-pulse" />
            <div>
              <h3 className="font-[family-name:var(--font-display)] text-base font-bold tracking-[0.06em] text-[#f5f6f8]">
                Modo Cabina AV / Diagnóstico de Operador
              </h3>
              <p className="font-[family-name:var(--font-mono)] text-[10px] text-[#d4af37] tracking-[0.14em] uppercase">
                Tabernáculo Fe Viva · Proyektor v4.0.2 · Protocolo Interno AV
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center text-[#828795] hover:text-[#f5f6f8] bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Tech Nods / Diagnostic Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] space-y-1">
              <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.14em] text-[#828795]">
                Latencia HDMI / Red
              </span>
              <p className="font-[family-name:var(--font-mono)] text-sm font-bold text-[#d4af37] tabular-nums">
                0.00ms — Sincronizado
              </p>
              <p className="text-[11px] text-[#828795] italic">
                El error estaba entre la silla y el fader.
              </p>
            </div>

            <div className="p-3.5 bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] space-y-1">
              <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.14em] text-[#828795]">
                Nivel de Café en Cabina
              </span>
              <div className="flex items-center gap-2">
                <Coffee className="w-4 h-4 text-amber-500 animate-bounce" />
                <p className="font-[family-name:var(--font-mono)] text-sm font-bold text-amber-400 tabular-nums">
                  12% (Crítico)
                </p>
              </div>
              <p className="text-[11px] text-[#828795] italic">
                Se requiere recarga antes del culto.
              </p>
            </div>
          </div>

          {/* ¿Se escucha? counter */}
          <div className="p-4 bg-[#191c24] border border-[#d4af37]/40 rounded-[2px] flex items-center justify-between gap-4">
            <div>
              <p className="font-[family-name:var(--font-display)] text-sm font-semibold text-[#f5f6f8]">
                Veces que alguien preguntó «¿se escucha?» hoy:
              </p>
              <p className="font-[family-name:var(--font-mono)] text-2xl font-bold text-[#d4af37] tabular-nums mt-1">
                {escucheCount}
              </p>
            </div>
            <button
              type="button"
              onClick={handleIncrementEscucha}
              className="px-4 py-2.5 font-[family-name:var(--font-mono)] text-[11px] font-bold uppercase tracking-[0.12em] text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              + Registrar «¿Se escucha?»
            </button>
          </div>

          {/* Simulated VU Meter */}
          <div className="p-4 bg-[#0c0d11] border border-[rgba(245,246,248,0.08)] rounded-[2px] space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.14em] text-[#828795]">
                Vúmetro Simulado de Consola (Panel Interno)
              </span>
              <button
                type="button"
                onClick={() => setShowColorBars(!showColorBars)}
                className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.1em] text-[#d4af37] hover:underline cursor-pointer"
              >
                {showColorBars ? 'Ocultar barras SMPTE' : 'Ver barras de color SMPTE'}
              </button>
            </div>

            <div className="grid grid-cols-8 gap-1.5 h-12 items-end pt-2">
              {vuLevels.map((lvl, idx) => (
                <div key={idx} className="h-full bg-[#191c24] rounded-[1px] flex flex-col justify-end overflow-hidden p-0.5">
                  <div
                    className={`w-full rounded-[1px] transition-all duration-150 ${
                      lvl > 80 ? 'bg-red-500' : lvl > 65 ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                    style={{ height: `${lvl}%` }}
                  />
                </div>
              ))}
            </div>

            {showColorBars && (
              <div className="grid grid-cols-7 h-10 rounded-[2px] overflow-hidden border border-[#d4af37]/40">
                <div className="bg-gray-100" title="Blanco" />
                <div className="bg-yellow-400" title="Amarillo" />
                <div className="bg-cyan-450" title="Cyan" style={{ backgroundColor: '#00d2d3' }} />
                <div className="bg-green-500" title="Verde" />
                <div className="bg-purple-600" title="Magenta" />
                <div className="bg-red-600" title="Rojo" />
                <div className="bg-blue-600" title="Azul" />
              </div>
            )}
          </div>

          {/* Footer note */}
          <p className="text-[12px] text-[#828795] text-center italic">
            "Hágase todo decentemente y en orden... y con los niveles de ganancia bien calibrados." 1 Corintios 14:40 (Versión AV)
          </p>
        </div>

        {/* Footer buttons */}
        <div className="px-6 py-4 bg-[#191c24] border-t border-[rgba(245,246,248,0.08)] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 font-[family-name:var(--font-mono)] text-[11px] font-bold uppercase tracking-[0.14em] text-[#0c0d11] bg-[#d4af37] hover:bg-[#e5c458] rounded-[2px] cursor-pointer"
          >
            Volver al Modo En Vivo
          </button>
        </div>
      </div>
    </div>
  );
}
