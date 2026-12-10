import React, { useEffect, useRef, useState } from 'react'

/** Presentation pieces for the warm Dashboard: soft card, plates, wave chart, ticket edge. */

export const CARD = 'bg-white rounded-[28px] border border-[#E5E0D8]'

export const WarmStyles = () => (
  <style>{`
    @keyframes warm-rise { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
    @keyframes warm-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-3px) } }
    .warm-rise { animation: warm-rise .55s cubic-bezier(.2,.8,.2,1) both }
    .warm-bob { animation: warm-bob 3.2s ease-in-out infinite }
    /* paper ticket: scalloped bottom edge */
    .warm-ticket {
      --r: 6px;
      -webkit-mask: radial-gradient(var(--r) at 50% 100%, #0000 98%, #000) 0 0 / calc(var(--r) * 2.6) 100%, linear-gradient(#000 0 0) 0 0 / 100% calc(100% - var(--r) * .55) no-repeat;
      mask: radial-gradient(var(--r) at 50% 100%, #0000 98%, #000) 0 0 / calc(var(--r) * 2.6) 100%, linear-gradient(#000 0 0) 0 0 / 100% calc(100% - var(--r) * .55) no-repeat;
    }
    @media (prefers-reduced-motion: reduce) { .warm-rise, .warm-bob { animation: none !important } }
  `}</style>
)

// Soft pulsing dot, the only "live" marker on the page.
export const Pulse = ({ color = '#12B76A' }) => (
  <span className="relative inline-flex w-2.5 h-2.5">
    <span className="absolute inset-0 rounded-full animate-ping opacity-60" style={{ backgroundColor: color }} />
    <span className="relative w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
  </span>
)

/** Every table drawn as a plate: filled when in use, an empty ring when free. */
export const Plates = ({ used, total, max = 36, color = '#FE8301' }) => {
  const n = Math.min(total, max)
  const filled = total > max ? Math.round((used / total) * n) : used
  return (
    <div className="flex flex-wrap gap-2.5" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const on = i < filled
        return (
          <span key={i} className={`relative w-[34px] h-[34px] rounded-full flex items-center justify-center transition-transform hover:scale-110 ${on ? 'warm-bob' : ''}`}
            style={{ animationDelay: `${(i % 7) * 0.25}s`, backgroundColor: on ? color : 'transparent', boxShadow: on ? 'none' : 'inset 0 0 0 2px #E5E0D8' }}>
            <span className="w-[16px] h-[16px] rounded-full" style={{ boxShadow: on ? 'inset 0 0 0 2px #fff' : 'inset 0 0 0 2px #E5E0D8' }} />
          </span>
        )
      })}
    </div>
  )
}

/** Smooth pastel wave chart with a hover read-out. */
export const WaveChart = ({ data = [], height = 220, color = '#FE8301', peakIndex = null, currentIndex = null }) => {
  const ref = useRef(null)
  const [w, setW] = useState(600)
  const [hover, setHover] = useState(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const pad = { t: 18, r: 10, b: 26, l: 10 }
  const max = Math.max(1, ...data.map(d => Number(d.value) || 0))
  const iw = w - pad.l - pad.r
  const ih = height - pad.t - pad.b
  const pts = data.map((d, i) => ({
    x: pad.l + (data.length > 1 ? (i / (data.length - 1)) * iw : iw / 2),
    y: pad.t + ih - ((Number(d.value) || 0) / max) * ih,
    ...d,
  }))

  if (data.length < 2 || data.every(d => !d.value)) {
    return (
      <div ref={ref} style={{ height }} className="flex flex-col items-center justify-center gap-1 text-center">
        <p className="text-[15px] font-[700] text-[#7A5C3E]">A quiet start</p>
        <p className="text-[13px] font-[500] text-[#8F6F50]">Sales will draw themselves here as orders come in.</p>
      </div>
    )
  }
  const line = pts.reduce((acc, p, i, a) => {
    if (i === 0) return `M ${p.x},${p.y}`
    const q = a[i - 1]
    return `${acc} C ${q.x + (p.x - q.x) * 0.5},${q.y} ${p.x - (p.x - q.x) * 0.5},${p.y} ${p.x},${p.y}`
  }, '')
  const every = Math.max(1, Math.ceil(pts.length / 8))
  const h = hover != null ? pts[hover] : null
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left
    let best = 0
    pts.forEach((p, i) => { if (Math.abs(p.x - x) < Math.abs(pts[best].x - x)) best = i })
    setHover(best)
  }
  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      <svg width={w} height={height} onMouseMove={onMove} onMouseLeave={() => setHover(null)} className="block">
        <path d={line} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p, i) => i % every === 0 && (
          <text key={i} x={p.x} y={height - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="#7A5C3E">{p.label}</text>
        ))}
        {peakIndex != null && pts[peakIndex] && (
          <g>
            
            <circle cx={pts[peakIndex].x} cy={pts[peakIndex].y} r="4.5" fill="#fff" stroke={color} strokeWidth="2.5" />
          </g>
        )}
        {currentIndex != null && pts[currentIndex] && (
          <circle cx={pts[currentIndex].x} cy={pts[currentIndex].y} r="4.5" fill="#fff" stroke="#7C5CE6" strokeWidth="2.5" />
        )}
        {h && (
          <g>
            <line x1={h.x} x2={h.x} y1={pad.t} y2={pad.t + ih} stroke="#E9D5BC" strokeDasharray="3 4" />
            <circle cx={h.x} cy={h.y} r="5.5" fill="#fff" stroke={color} strokeWidth="3" />
          </g>
        )}
      </svg>
      {h && (
        <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-full px-3 py-1.5 rounded-xl bg-white border border-[#E5E0D8] text-[12px] font-[700] text-[#3B2A1A] whitespace-nowrap"
          style={{ left: Math.min(Math.max(h.x, 50), w - 50), top: Math.max(h.y - 12, 30) }}>
          <span className="text-[#8F6F50] mr-1.5">{h.label}</span>₹{Number(h.value).toLocaleString('en-IN')}
        </div>
      )}
    </div>
  )
}
