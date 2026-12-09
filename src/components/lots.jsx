// v5.8 — Choix des lots : on sélectionne le lot (péremption visible) et la quantité prise dans ce lot.
import { useState } from 'react';
import { toast } from '../store';
import { ISO_TODAY } from '../data/db';
import { A, fmt, sum, avail, frDate, activeCodes, storeLots, lotKey, laPropose, expCls } from '../lib/helpers';
import { ArtLabel, Mini, Select, Box } from './ui';

// lignes saisissables d'un article dans un magasin (sans lot : une seule ligne plafonnée au disponible)
const lotRows = (a, s) => { const L = storeLots(a, s); return L.length ? L.map(l => ({ ...l, k: lotKey(l), max: l.qty })) : [{ k: '', lot: '', rec: false, max: Math.max(0, avail(a, s)), none: true }]; };
export const pickedQty = v => sum(Object.values(v || {}), x => Math.max(0, parseInt(x) || 0));
// saisie → lots pris ; erreur si une quantité dépasse le contenu du lot
export function lotPicks(code, s, v) {
  const a = A(code), out = [];
  for (const r of lotRows(a, s)) {
    const q = parseInt((v || {})[r.k]) || 0; if (!q) continue;
    if (q < 0 || q > r.max) return { err: `${a.name} : ${q} demandé(s) dans le lot ${r.lot || '(sans lot)'}, qui n'en contient que ${r.max}.` };
    out.push({ code, src: s, lot: r.lot, rec: r.rec, qty: q });
  }
  return { picks: out };
}
export const LotTot = ({ v, want, label = 'Total choisi' }) => (
  <span className="text-[11px]">{label} : <strong className={want == null ? '' : v === want ? 'text-emerald-700' : v > want ? 'text-red-700' : 'text-amber-700'}>{fmt(v)}</strong>{want != null && ` / ${fmt(want)}`}</span>
);
// tableau des lots d'un article dans un magasin, une saisie « quantité prise » par lot
export function LotTable({ code, store, value, onChange }) {
  const a = A(code), rows = lotRows(a, store);
  const inp = r => { const x = value[r.k] ?? ''; return <input type="number" min="0" max={r.max} value={x} placeholder="0" onChange={e => onChange({ ...value, [r.k]: e.target.value })} className={`w-20 text-right frappe-input px-2 py-1 font-semibold ${(parseInt(x) || 0) > r.max ? 'ring-2 ring-red-500' : ''}`} />; };
  if (rows[0].none) return (
    <>
      <div className="text-[11px] text-slate-500">{a.reuse ? 'Matériel suivi sans lot.' : 'Aucun lot enregistré dans ce magasin.'} Disponible : {fmt(rows[0].max)}</div>
      {rows[0].max > 0 && <div className="flex items-center gap-2"><span className="text-[11px]">Quantité prise (sans lot)</span>{inp(rows[0])}</div>}
    </>
  );
  return (
    <table className="w-full text-left text-[11px]">
      <thead className="text-[10px] uppercase text-slate-500"><tr><th className="p-1.5">Lot</th><th className="p-1.5">Entrée</th><th className="p-1.5">Péremption</th><th className="p-1.5">État</th><th className="p-1.5 text-right">Dans le lot</th><th className="p-1.5 text-right">Quantité prise</th></tr></thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map(r => (
          <tr key={r.k}>
            <td className="p-1.5 font-mono">{r.lot}</td><td className="p-1.5">{r.arrival || '—'}</td>
            <td className={`p-1.5 ${expCls(r.expiry)}`}>{frDate(r.expiry)}{r.expiry && r.expiry < ISO_TODAY ? ' (périmé)' : ''}</td>
            <td className="p-1.5">{r.rec ? <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">récupéré — sort en premier</span> : 'normal'}</td>
            <td className="p-1.5 text-right font-mono">{fmt(r.qty)}</td><td className="p-1.5 text-right">{inp(r)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ----- Bordereau d'envoi vers une escale : un bloc par article, lots du M1 -----
export const envBlocks = lines => { const want = {}; lines.forEach(l => want[l.code] = (want[l.code] || 0) + (Number(l.qty) || 0)); return Object.entries(want).map(([code, q]) => ({ code, want: q, v: laPropose(A(code), 'M1', q) })); };
export function EnvLots({ blocks, setBlocks }) {
  const codes = activeCodes(), [add, setAdd] = useState(codes[0]);
  const set = (i, v) => setBlocks(bs => bs.map((x, j) => j === i ? { ...x, v } : x));
  const addArt = () => blocks.some(b => b.code === add) ? toast(`${A(add).name} est déjà dans le bordereau.`) : setBlocks(bs => [...bs, { code: add, want: null, v: {} }]);
  return (
    <div className="space-y-2">
      <div className="font-semibold">Articles envoyés : choisissez le lot (sa péremption est affichée) et la quantité prise dans ce lot</div>
      <Box className="bg-slate-50 border-slate-200 text-[11px]">Proposition automatique dans l'ordre de sortie (récupérés, puis lot le plus ancien). Pour prendre dans plusieurs lots, saisissez une quantité sur chaque lot. Le total doit correspondre à ce que vous envoyez ; il passe en vert quand il égale la quantité demandée.</Box>
      {blocks.map((b, i) => (
        <div key={b.code} className="p-3 rounded-lg border border-slate-200 bg-white space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <ArtLabel code={b.code} />
            <span className="text-[11px] text-slate-500">{b.want != null && <>Demandé : <strong>{fmt(b.want)}</strong> {A(b.code).unit} • </>}disponible M1 : {fmt(avail(A(b.code), 'M1'))}</span>
            <span className="ml-auto"><LotTot v={pickedQty(b.v)} want={b.want} /></span>
            <button type="button" className="text-slate-400 hover:text-red-600 px-1" title="Retirer l'article" onClick={() => setBlocks(bs => bs.filter((_, j) => j !== i))}>✕</button>
          </div>
          <LotTable code={b.code} store="M1" value={b.v} onChange={v => set(i, v)} />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Select value={add} onChange={setAdd} opts={codes.map(k => [k, `${k} — ${A(k).name}`])} className="frappe-input px-2 py-1.5 text-xs" />
        <Mini on={addArt}>+ Ajouter un article</Mini>
      </div>
    </div>
  );
}
