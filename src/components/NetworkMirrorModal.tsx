import {
  Check,
  Copy,
  ExternalLink,
  Info,
  Monitor,
  Radio,
  RefreshCw,
  Send,
  Tv,
  Wifi,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchNetworkInfo, type NetworkMirrorInfo } from '../services/networkSync';

interface NetworkMirrorModalProps {
  isOpen: boolean;
  onClose: () => void;
  connectedClients: number;
  onForceSyncSnapshot: () => void;
}

type MirrorRouteKey = 'live' | 'stage' | 'lower-third';
type LowerThirdBgMode = 'transparent' | 'chroma-green' | 'chroma-blue';

const ROUTE_OPTIONS: {
  key: MirrorRouteKey;
  path: string;
  label: string;
  shortDesc: string;
  usage: string;
}[] = [
  {
    key: 'live',
    path: '/live',
    label: 'Pantalla Limpia (/live)',
    shortDesc: 'Espejo en vivo exacto sin menús de operador',
    usage: 'Ideal para proyectores secundarios, TVs del salón o tablets en la misma red Wi-Fi.',
  },
  {
    key: 'stage',
    path: '/stage',
    label: 'Monitor de Retorno (/stage)',
    shortDesc: 'Texto actual, siguiente bloque y cronómetro gigante',
    usage: 'Diseñado para el altar, músicos, cantores y predicador en celulares, tablets o TV de retorno.',
  },
  {
    key: 'lower-third',
    path: '/lower-third',
    label: 'Franja Inferior OBS (/lower-third)',
    shortDesc: 'Tercio inferior transparente o croma para transmisión',
    usage: 'Agrégala como Browser Source (1920×1080) en OBS Studio sobre tu cámara en vivo.',
  },
];

export function NetworkMirrorModal({
  isOpen,
  onClose,
  connectedClients,
  onForceSyncSnapshot,
}: NetworkMirrorModalProps) {
  const [netInfo, setNetInfo] = useState<NetworkMirrorInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedBase, setSelectedBase] = useState<string>('');
  const [selectedRoute, setSelectedRoute] = useState<MirrorRouteKey>('live');
  const [lowerThirdBg, setLowerThirdBg] = useState<LowerThirdBgMode>('transparent');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [syncSentFlash, setSyncSentFlash] = useState(false);

  const loadInfo = useCallback(async () => {
    setLoading(true);
    try {
      const info = await fetchNetworkInfo();
      setNetInfo(info);
      if (info && info.addresses.length > 0) {
        const lanBase = `http://${info.primaryIp}:${info.port}`;
        setSelectedBase((prev) => prev || lanBase);
      } else if (typeof window !== 'undefined') {
        setSelectedBase((prev) => prev || window.location.origin);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void loadInfo();
  }, [isOpen, loadInfo]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const baseCandidates = useMemo(() => {
    const list: { label: string; value: string }[] = [];
    const seen = new Set<string>();

    if (netInfo?.addresses?.length) {
      for (const item of netInfo.addresses) {
        const val = `http://${item.address}:${netInfo.port}`;
        if (!seen.has(val)) {
          seen.add(val);
          list.push({
            label: `${item.address}:${netInfo.port} (${item.interfaceName})`,
            value: val,
          });
        }
      }
    }

    if (typeof window !== 'undefined' && window.location.origin) {
      const origin = window.location.origin;
      if (!seen.has(origin)) {
        seen.add(origin);
        list.push({
          label: `${origin.replace(/^https?:\/\//, '')} (URL actual)`,
          value: origin,
        });
      }
    }

    return list;
  }, [netInfo]);

  const activeBase =
    selectedBase ||
    baseCandidates[0]?.value ||
    (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000');

  const activeUrl = useMemo(() => {
    if (selectedRoute === 'lower-third') {
      const suffix =
        lowerThirdBg === 'transparent' ? '' : `?bg=${encodeURIComponent(lowerThirdBg)}`;
      return `${activeBase}/lower-third${suffix}`;
    }
    return `${activeBase}/${selectedRoute}`;
  }, [activeBase, selectedRoute, lowerThirdBg]);

  useEffect(() => {
    if (!isOpen || !activeUrl) return;
    let active = true;
    void QRCode.toDataURL(activeUrl, {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0A192F',
        light: '#FFFFFF',
      },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [isOpen, activeUrl]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      // Fallback silencioso si el navegador restringe portapapeles
    }
  };

  const handleForceSnapshot = () => {
    onForceSyncSnapshot();
    setSyncSentFlash(true);
    window.setTimeout(() => setSyncSentFlash(false), 1600);
  };

  if (!isOpen) return null;

  const activeClients = Math.max(connectedClients, netInfo?.clients ?? 0);
  const currentMeta = ROUTE_OPTIONS.find((r) => r.key === selectedRoute) ?? ROUTE_OPTIONS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="network-mirror-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col bg-[#0e1118] border border-[#d4af37]/45 rounded-[4px] shadow-2xl overflow-hidden text-[#f5f6f8]">
        {/* Cabecera */}
        <div className="shrink-0 flex items-center justify-between gap-4 px-5 py-4 bg-[#141824] border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[3px] bg-[#d4af37]/15 border border-[#d4af37]/50 flex items-center justify-center shrink-0">
              <Wifi className="w-4 h-4 text-[#d4af37]" />
            </div>
            <div className="min-w-0">
              <h2
                id="network-mirror-title"
                className="font-[family-name:var(--font-display)] text-sm sm:text-base font-bold uppercase tracking-[0.12em] text-[#f5f6f8] truncate"
              >
                Espejo Web en Vivo (Red Local / OBS)
              </h2>
              <p className="font-[family-name:var(--font-mono)] text-[11px] text-[#94a3b8]">
                IP local detectada:{' '}
                <span className="text-[#f3d06b] font-semibold">
                  {netInfo ? `${netInfo.primaryIp}:${netInfo.port}` : 'Detectando…'}
                </span>{' '}
                · {activeClients}{' '}
                {activeClients === 1 ? 'dispositivo conectado' : 'dispositivos conectados'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadInfo()}
              disabled={loading}
              title="Actualizar dirección IP y dispositivos conectados"
              className="p-2 rounded-[2px] bg-[#1b2130] hover:bg-[#252d40] border border-white/10 text-[#cbd5e1] cursor-pointer transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar espejo de red"
              className="p-2 rounded-[2px] bg-[#1b2130] hover:bg-red-900/60 border border-white/10 text-[#cbd5e1] cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Contenido */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {/* Selector de interfaz / IP si hay varias */}
          {baseCandidates.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[#131722] border border-white/10 rounded-[3px]">
              <label
                htmlFor="lan-interface-select"
                className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.12em] text-[#94a3b8]"
              >
                Dirección de red / origen:
              </label>
              <select
                id="lan-interface-select"
                value={activeBase}
                onChange={(e) => setSelectedBase(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-[family-name:var(--font-mono)] bg-[#0b0e15] text-[#f5f6f8] border border-[#d4af37]/40 rounded-[2px] focus:outline-none focus:border-[#d4af37]"
              >
                {baseCandidates.map((cand) => (
                  <option key={cand.value} value={cand.value}>
                    {cand.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Selector de las 3 rutas dedicadas */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {ROUTE_OPTIONS.map((opt) => {
              const isSelected = selectedRoute === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSelectedRoute(opt.key)}
                  className={`text-left p-3 rounded-[3px] border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#d4af37]/15 border-[#d4af37] text-white'
                      : 'bg-[#131722] border-white/10 text-[#cbd5e1] hover:border-[#d4af37]/45'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    {opt.key === 'live' ? (
                      <Monitor className="w-4 h-4 text-[#d4af37] shrink-0" />
                    ) : opt.key === 'stage' ? (
                      <Radio className="w-4 h-4 text-[#d4af37] shrink-0" />
                    ) : (
                      <Tv className="w-4 h-4 text-[#d4af37] shrink-0" />
                    )}
                    <span className="font-[family-name:var(--font-mono)] text-xs font-bold uppercase tracking-[0.08em]">
                      {opt.path}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-[#f5f6f8]">{opt.shortDesc}</p>
                </button>
              );
            })}
          </div>

          {/* Tarjeta principal con QR + enlace rápido */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center p-4 bg-[#121622] border border-white/10 rounded-[3px]">
            {/* Código QR local (offline) */}
            <div className="md:col-span-4 flex flex-col items-center justify-center gap-2">
              <div className="w-44 h-44 rounded-[4px] bg-white p-2 flex items-center justify-center shadow-lg border-2 border-[#d4af37]/60">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Código QR para ${activeUrl}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-slate-500 text-center px-2">
                    Generando código QR…
                  </span>
                )}
              </div>
              <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] text-[#94a3b8]">
                Escanea con celular o tablet
              </span>
            </div>

            {/* Detalles y acciones del enlace */}
            <div className="md:col-span-8 flex flex-col gap-3 min-w-0">
              <div>
                <h3 className="text-sm font-bold text-[#f3d06b]">{currentMeta.label}</h3>
                <p className="text-xs text-[#cbd5e1] mt-0.5 leading-relaxed">
                  {currentMeta.usage}
                </p>
              </div>

              {selectedRoute === 'lower-third' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.12em] text-[#94a3b8] mr-1">
                    Fondo OBS:
                  </span>
                  {(
                    [
                      { id: 'transparent', label: 'Transparente (Alpha)' },
                      { id: 'chroma-green', label: 'Croma Verde' },
                      { id: 'chroma-blue', label: 'Croma Azul' },
                    ] as const
                  ).map((bgOpt) => (
                    <button
                      key={bgOpt.id}
                      type="button"
                      onClick={() => setLowerThirdBg(bgOpt.id)}
                      className={`px-2.5 py-1 rounded-[2px] text-[11px] font-[family-name:var(--font-mono)] border cursor-pointer transition-colors ${
                        lowerThirdBg === bgOpt.id
                          ? 'bg-[#d4af37] text-[#0c0d11] border-[#d4af37] font-bold'
                          : 'bg-[#0b0e15] text-[#cbd5e1] border-white/15 hover:border-[#d4af37]/60'
                      }`}
                    >
                      {bgOpt.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Campo de enlace con Copiar + Abrir */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex-1 min-w-0 px-3 py-2 bg-[#080a10] border border-white/15 rounded-[2px] font-[family-name:var(--font-mono)] text-xs text-[#f3d06b] truncate select-all">
                  {activeUrl}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy(activeUrl, 'active')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[2px] text-xs font-[family-name:var(--font-mono)] font-bold uppercase tracking-[0.1em] bg-[#d4af37] hover:bg-[#e5c458] text-[#0c0d11] cursor-pointer transition-colors"
                  >
                    {copiedKey === 'active' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                  <a
                    href={activeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[2px] text-xs font-[family-name:var(--font-mono)] uppercase tracking-[0.1em] bg-[#1a2030] hover:bg-[#242c42] border border-white/15 text-[#f5f6f8] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir</span>
                  </a>
                </div>
              </div>

              {/* Botón de envío inmediato de snapshot */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[#94a3b8]">
                  Los clientes nuevos reciben el snapshot inicial automáticamente al conectarse.
                </span>
                <button
                  type="button"
                  onClick={handleForceSnapshot}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] text-[11px] font-[family-name:var(--font-mono)] uppercase tracking-[0.1em] bg-[#182235] hover:bg-[#22304a] border border-[#d4af37]/40 text-[#f3d06b] cursor-pointer transition-colors"
                >
                  {syncSentFlash ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Snapshot enviado</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Reenviar snapshot</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Lista rápida de los 3 enlaces listos para copiar */}
          <div className="space-y-1.5">
            <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.14em] text-[#94a3b8]">
              Accesos rápidos en esta red
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {ROUTE_OPTIONS.map((opt) => {
                const url = `${activeBase}${opt.path}`;
                return (
                  <div
                    key={opt.key}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-[#111520] border border-white/10 rounded-[2px]"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span className="font-[family-name:var(--font-mono)] text-[11px] font-bold text-[#d4af37] shrink-0 w-24">
                        {opt.path}
                      </span>
                      <span className="font-[family-name:var(--font-mono)] text-xs text-[#cbd5e1] truncate">
                        {url}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(url, opt.key)}
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-[family-name:var(--font-mono)] text-[#f5f6f8] bg-[#1b2232] hover:bg-[#273147] border border-white/10 rounded-[2px] cursor-pointer"
                    >
                      {copiedKey === opt.key ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === opt.key ? 'Listo' : 'Copiar'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Aviso importante sobre transmisión de video/cámara hacia internet (OBS + RTMP/WebRTC) */}
          <div className="flex items-start gap-3 p-3.5 rounded-[3px] bg-amber-950/30 border border-amber-400/35">
            <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-100/90 leading-relaxed space-y-1">
              <p className="font-semibold text-amber-200">
                Transmisión con cámara y audio hacia internet (YouTube / Facebook / Zoom):
              </p>
              <p>
                Este espejo sincroniza en tiempo real el <strong>estado de proyección</strong>{' '}
                (versículos, letras, fondos, avisos y cronómetro) dentro de tu red local. Para
                transmitir video de cámara y audio en vivo hacia internet, integra la ruta{' '}
                <code className="px-1 py-0.5 bg-black/40 rounded text-[#f3d06b]">/lower-third</code>{' '}
                (o <code className="px-1 py-0.5 bg-black/40 rounded text-[#f3d06b]">/live</code>)
                como fuente <strong>Browser Source en OBS Studio</strong> y emite desde OBS usando{' '}
                <strong>RTMP</strong> o <strong>WebRTC</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
