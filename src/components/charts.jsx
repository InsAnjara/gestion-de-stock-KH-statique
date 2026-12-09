// Graphiques SVG (sans bibliothèque) — repris du prototype.
import { fmt, fmtShort } from '../lib/helpers';

export const CHART_COLORS = ['#0F172A', '#2563EB', '#D97706', '#059669', '#DC2626', '#7C3AED'];
const Tick = ({ x1, x2, y, label, size = 10 }) => (
  <><line x1={x1} x2={x2} y1={y} y2={y} stroke="#E2E8F0" /><text x={x1 - 6} y={y + 4} textAnchor="end" fontSize={size} fill="#64748B">{label}</text></>
);
export const LegendItem = ({ color, text, bar = false }) => (
  <span className="flex items-center gap-1.5"><span className={`inline-block ${bar ? 'w-3 h-3 rounded-sm' : 'w-0.5 h-3'}`} style={{ background: color }} />{text}</span>
);

export function LineChart({ labels, series, label, h = 220, W = 680 }) {
  const pl = 58, pr = 30, pt = 12, pb = 28, max = Math.max(1, ...series.flatMap(x => x.values)) * 1.1;
  const X = i => pl + i * (W - pl - pr) / Math.max(1, labels.length - 1), Y = v => h - pb - v / max * (h - pt - pb);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${h}`} className="w-full h-auto" role="img" aria-label={label}>
        {[0, 0.25, 0.5, 0.75, 1].map(f => <Tick key={f} x1={pl} x2={W - pr} y={Y(max * f)} label={fmtShort(max * f)} />)}
        {labels.map((l, i) => <text key={i} x={X(i)} y={h - 8} textAnchor="middle" fontSize="10" fill="#64748B">{l}</text>)}
        {series.map((x, k) => {
          const col = x.color || CHART_COLORS[k];
          return (
            <g key={k}>
              <polyline fill="none" stroke={col} strokeWidth="2" strokeDasharray={x.dash ? '5 4' : undefined} points={x.values.map((v, i) => `${X(i)},${Y(v)}`).join(' ')} />
              {x.values.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r="2.5" fill={col}><title>{`${x.name} — ${labels[i]} : ${fmt(Math.round(v))}`}</title></circle>)}
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
        {series.map((x, k) => <span key={k} className="flex items-center gap-1.5"><span className="inline-block w-3 h-0.5" style={{ background: x.color || CHART_COLORS[k] }} />{x.name}</span>)}
      </div>
    </>
  );
}

export function BarChart({ labels, values, label, color = '#DC2626', h = 200 }) {
  const W = 680, pl = 58, pr = 20, pt = 12, pb = 28, max = Math.max(1, ...values) * 1.1, bw = (W - pl - pr) / labels.length;
  const Y = v => h - pb - v / max * (h - pt - pb);
  return (
    <svg viewBox={`0 0 ${W} ${h}`} className="w-full h-auto" role="img" aria-label={label}>
      {[0, 0.5, 1].map(f => <Tick key={f} x1={pl} x2={W - pr} y={Y(max * f)} label={fmtShort(max * f)} />)}
      {values.map((v, i) => (
        <g key={i}>
          <rect x={pl + i * bw + bw * 0.2} y={Y(v)} width={bw * 0.6} height={h - pb - Y(v)} rx="2" fill={color}><title>{`${labels[i]} : ${fmt(Math.round(v))} MGA`}</title></rect>
          <text x={pl + i * bw + bw / 2} y={h - 8} textAnchor="middle" fontSize="10" fill="#64748B">{labels[i]}</text>
        </g>
      ))}
    </svg>
  );
}

// Histogramme vertical cliquable avec repères (seuils).
export function VBarChart({ items, label, h = 260 }) {
  const W = 1200, pl = 50, pr = 16, pt = 22, pb = 46, max = Math.max(1, ...items.flatMap(x => [x.value, ...(x.marks || []).map(m => m.v)])) * 1.12, bw = (W - pl - pr) / items.length;
  const Y = v => h - pb - v / max * (h - pt - pb);
  return (
    <svg viewBox={`0 0 ${W} ${h}`} className="w-full h-auto" role="img" aria-label={label}>
      {[0, 0.25, 0.5, 0.75, 1].map(f => <Tick key={f} x1={pl} x2={W - pr} y={Y(max * f)} label={fmtShort(max * f)} size={11} />)}
      {items.map((x, i) => {
        const cx = pl + i * bw, w = Math.min(90, bw * 0.5), x0 = cx + (bw - w) / 2;
        return (
          <g key={i} onClick={x.on} style={{ cursor: 'pointer' }}>
            <rect x={cx} y={pt} width={bw} height={h - pt - pb} fill="transparent" />
            <rect x={x0} y={Y(x.value)} width={w} height={h - pb - Y(x.value)} rx="3" fill={x.color}><title>{`${x.name} : ${fmt(x.value)} — cliquer pour le détail`}</title></rect>
            {(x.marks || []).map((m, j) => <line key={j} x1={x0 - 8} x2={x0 + w + 8} y1={Y(m.v)} y2={Y(m.v)} stroke={m.color} strokeWidth="2.5" strokeDasharray={m.dash ? '5 3' : undefined}><title>{m.title}</title></line>)}
            <text x={cx + bw / 2} y={Y(Math.max(x.value, ...(x.marks || []).map(m => m.v))) - 8} textAnchor="middle" fontSize="12" fontWeight="700" fill={x.color}>{fmt(x.value)}</text>
            <text x={cx + bw / 2} y={h - pb + 16} textAnchor="middle" fontSize="11" fill="#334155">{x.name.length > 26 ? x.name.slice(0, 25) + '…' : x.name}</text>
            <text x={cx + bw / 2} y={h - pb + 31} textAnchor="middle" fontSize="10" fill="#64748B">{x.sub || ''}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function GroupBarChart({ labels, a, b, na, nb, label, h = 190, W = 680 }) {
  const pl = 34, pr = 12, pt = 10, pb = 28, max = Math.max(1, ...a, ...b) + 1, bw = (W - pl - pr) / labels.length;
  const Y = v => h - pb - v / max * (h - pt - pb);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${h}`} className="w-full h-auto" role="img" aria-label={label}>
        {[0, Math.ceil(max / 2), max].map((v, i) => <Tick key={i} x1={pl} x2={W - pr} y={Y(v)} label={v} />)}
        {labels.map((l, i) => {
          const x = pl + i * bw;
          return (
            <g key={i}>
              <rect x={x + bw * 0.15} y={Y(a[i])} width={bw * 0.33} height={h - pb - Y(a[i])} rx="2" fill="#059669"><title>{`${l} — ${na} : ${a[i]}`}</title></rect>
              <rect x={x + bw * 0.52} y={Y(b[i])} width={bw * 0.33} height={h - pb - Y(b[i])} rx="2" fill="#0F172A"><title>{`${l} — ${nb} : ${b[i]}`}</title></rect>
              <text x={x + bw / 2} y={h - 8} textAnchor="middle" fontSize="10" fill="#64748B">{l}</text>
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-3 text-[11px] text-slate-600"><LegendItem color="#059669" text={na} bar /><LegendItem color="#0F172A" text={nb} bar /></div>
    </>
  );
}

// Barres horizontales (une ligne par élément) avec repères verticaux (marks)
export function HBarChart({ rows, label, legend }) {
  const max = Math.max(1, ...rows.flatMap(r => [r.value, ...(r.marks || []).map(m => m.v)])) * 1.08;
  return (
    <>
      <div className="space-y-1.5" role="img" aria-label={label}>
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-12 gap-2 items-center text-[11px]">
            <div className="col-span-4 truncate text-slate-700" title={r.name}>{r.name}</div>
            <div className="col-span-6 relative h-4 bg-slate-100 rounded">
              <div className="absolute inset-y-0 left-0 rounded" style={{ width: `${Math.min(100, r.value / max * 100)}%`, background: r.color || '#0F172A' }} />
              {(r.marks || []).map((m, k) => <div key={k} className="absolute w-0.5" style={{ top: -3, bottom: -3, left: `${m.v / max * 100}%`, background: m.color }} title={m.title} />)}
            </div>
            <div className={`col-span-2 text-right font-mono ${r.textCls || ''}`}>{r.text ?? fmt(r.value)}</div>
          </div>
        ))}
      </div>
      {legend && <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 pt-1">{legend}</div>}
    </>
  );
}
