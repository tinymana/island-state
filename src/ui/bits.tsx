import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { G, get, setSpeed } from './store';
import { Icon } from './icons';
/** Explains a number on hover, focus or tap. */
export function Tip({ tip, children, className = '', side = 'below' }: { tip: ReactNode; children: ReactNode; className?: string; side?: 'below' | 'left' | 'above' }) {
  const r = useRef<HTMLDivElement>(null), p = useRef<HTMLDivElement>(null), [on, setOn] = useState(false), [pos, setPos] = useState({ x: 0, y: 0 }), tm = useRef(0);
  useLayoutEffect(() => { if (!on || !r.current || !p.current) return; const a = r.current.getBoundingClientRect(), b = p.current.getBoundingClientRect(); let x = side === 'left' ? a.left - b.width - 10 : a.left + a.width / 2 - b.width / 2, y = side === 'left' ? a.top + a.height / 2 - b.height / 2 : side === 'above' ? a.top - b.height - 8 : a.bottom + 8; x = Math.max(8, Math.min(innerWidth - b.width - 8, x)); if (y + b.height > innerHeight - 8) y = a.top - b.height - 8; y = Math.max(8, y); setPos({ x, y }); }, [on, tip, side]);
  useEffect(() => { if (!on) return; const f = (e: Event) => { if (!r.current?.contains(e.target as Node)) setOn(false); }; addEventListener('pointerdown', f, true); return () => removeEventListener('pointerdown', f, true); }, [on]);
  return <div ref={r} className={'tipbox ' + className} onPointerEnter={(e) => { if (e.pointerType === 'mouse') tm.current = window.setTimeout(() => setOn(true), 220); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') { clearTimeout(tm.current); setOn(false); } }} onClick={() => setOn(true)}>{children}{on && createPortal(<div ref={p} className="tip" role="tooltip" style={{ left: pos.x, top: pos.y }}>{tip}</div>, document.body)}</div>;
}
/** A building's own artwork, cut from the game atlas. */
export function Thumb({ sprite, w = 64, h = 52, grey = false }: { sprite: string; w?: number; h?: number; grey?: boolean }) {
  const c = useRef<HTMLCanvasElement>(null); useEffect(() => { const A = G.atlas, m = A?.sprites[sprite], cv = c.current; if (!A || !m || !cv) return; const d = Math.min(2, devicePixelRatio || 1); cv.width = w * d; cv.height = h * d; const g = cv.getContext('2d')!; g.imageSmoothingQuality = 'high'; const s = Math.min((w * d) / m.a[3], (h * d) / m.a[4], d * 1.1), dw = m.a[3] * s, dh = m.a[4] * s; if (grey) g.filter = 'grayscale(1) contrast(1.25) brightness(1.05)'; g.drawImage(A.day, m.a[1], m.a[2], m.a[3], m.a[4], (w * d - dw) / 2, h * d - dh, dw, dh); }, [sprite, w, h, grey]); return <canvas ref={c} className="thumb" style={{ width: w, height: h }} aria-hidden="true" />;
}
export function Slider({ label, value, min, max, step, fmt, on, note }: { label: string; value: number; min: number; max: number; step: number; fmt: (v: number) => string; on: (v: number) => void; note?: string }) {
  const [v, setV] = useState(value), drag = useRef(false); useEffect(() => { if (!drag.current) setV(value); }, [value]);
  return <label className="slider"><span className="sl-top"><span>{label}</span><b>{fmt(v)}</b></span><input type="range" min={min} max={max} step={step} value={v} style={{ ['--f' as any]: `${((v - min) / (max - min)) * 100}%` }} onPointerDown={() => (drag.current = true)} onPointerUp={() => (drag.current = false)} onChange={(e) => { const x = +e.target.value; setV(x); on(x); }} />{note && <span className="sl-note">{note}</span>}</label>;
}
export function Meter({ v, max = 100, tone = 'gold', label }: { v: number; max?: number; tone?: string; label?: string }) { return <div className={'meter ' + tone} role="meter" aria-valuenow={Math.round(v)} aria-valuemax={max} aria-label={label}><i style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%` }} /></div>; }
/** Bars that grow left or right of zero: what helps and what hurts. */
export function Factors({ list, max }: { list: { key: string; label: string; v: number }[]; max: number }) { return <div className="factors">{list.map((f) => <div key={f.key} className="factor"><span>{f.label}</span><div className="fbar"><i className={f.v >= 0 ? 'up' : 'down'} style={{ width: `${Math.min(50, (Math.abs(f.v) / max) * 50)}%` }} /></div><b>{(f.v >= 0 ? '+' : '−') + Math.abs(f.v).toFixed(max > 3 ? 1 : 2)}</b></div>)}</div>; }
export function Close({ on, label = 'Close' }: { on: () => void; label?: string }) { return <button className="x" onClick={on} aria-label={label}><Icon n="close" s={18} /></button>; }
export function Row({ k, v, sub, tone }: { k: ReactNode; v: ReactNode; sub?: ReactNode; tone?: string }) { return <div className={'row ' + (tone ?? '')}><span>{k}{sub && <small>{sub}</small>}</span><b>{v}</b></div>; }

/** Time stands still while a full-screen page is open, and picks up at the same speed when it closes. */
export function useHold(): void { useEffect(() => { const was = get().speed, last = get().lastSpeed, v = G.view; if (was) setSpeed(0); return () => { if (was && G.view === v && v && get().speed === 0) setSpeed(was || last); }; }, []); }
