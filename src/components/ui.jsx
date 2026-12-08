// Composants d'interface réutilisables (style Frappe UI low-fi).
import { Fragment, useRef, useState } from 'react';
import { state, refresh, setTab, closeModal } from '../store';
import { navigate } from '../lib/nav';
import { A, activeCodes, sortedLots, frDate } from '../lib/helpers';
import { downloadCsv, downloadSheet, readSheet, parseLines } from '../lib/files';

export const C = {
  pri: 'touch-target px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800',
  sec: 'touch-target px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50',
  ok: 'touch-target px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700',
  red: 'touch-target px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700',
  mini: 'px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-800 hover:bg-slate-900 hover:text-white whitespace-nowrap'
};
export const INP = 'touch-target w-full frappe-input px-3 py-2 text-xs';
export const NUM_SM = 'w-20 text-right frappe-input px-2 py-1 font-semibold';
const SPAN = { 1: 'col-span-1', 2: 'col-span-2', 3: 'col-span-3', 4: 'col-span-4', 5: 'col-span-5', 6: 'col-span-6', 7: 'col-span-7', 8: 'col-span-8', 9: 'col-span-9', 10: 'col-span-10', 11: 'col-span-11', 12: 'col-span-12' };

// Les boutons arrêtent la propagation : un bouton dans une ligne cliquable n'ouvre pas la ligne.
export const Btn = ({ k = 'sec', on, children, className = '' }) => (
  <button type="button" onClick={e => { e.stopPropagation(); on && on(e); }} className={`${C[k]} ${className}`}>{children}</button>
);
export const Mini = props => <Btn k="mini" {...props} />;

export function Pill({ children }) {
  const t = String(children); let c = 'bg-slate-100 text-slate-700';
  if (/justifié|attente|transmise|nouvelle|non traitée|isolé|approuver|signée|partiel|haute|émis|relance/i.test(t)) c = 'bg-amber-100 text-amber-800';
  if (/transit|préparée|commandé|réparation|lavage/i.test(t)) c = 'bg-blue-100 text-blue-800';
  if (/conforme|clôtur|^validé|validée|affectée|exécut|^traitée|actif|rapproch|en service|^reçu|^bc |effectuée|^ok$/i.test(t)) c = 'bg-emerald-100 text-emerald-800';
  if (/écart(?! justifié)|refus|manquant|attendue|inutilisable|rupture|inactif|non conforme|^alerte/i.test(t)) c = 'bg-red-100 text-red-800';
  if (/brouillon|figée|prévue/i.test(t)) c = 'bg-slate-100 text-slate-600';
  if (/^à |attendue|demandée|à confirmer|^gel|phase/i.test(t)) c = 'bg-amber-100 text-amber-800';
  if (/récupéré/i.test(t)) c = 'bg-violet-100 text-violet-800';
  return <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${c}`}>{t}</span>;
}
export const Mono = ({ children }) => <span className="font-mono font-bold text-slate-900">{children}</span>;
export const ArtLabel = ({ code }) => <><span className="font-mono text-slate-500">{code}</span> <span className="font-semibold text-slate-900">{A(code).name}</span></>;
export const Lines = ({ items }) => items.map((t, i) => <Fragment key={i}>{i > 0 && <br />}{t}</Fragment>);
export const LinesTxt = ({ lines }) => <Lines items={lines.map(l => `${(Number(l.qty) || 0).toLocaleString('fr-FR')} × ${A(l.code).name}`)} />;
export const H3 = ({ children }) => <h3 className="font-bold text-slate-900">{children}</h3>;
export const Note = ({ children }) => <p className="text-[11px] text-slate-500">{children}</p>;
export const Box = ({ children, className = 'bg-slate-50 border-slate-200' }) => <div className={`p-2.5 rounded-lg border ${className}`}>{children}</div>;
export const Danger = ({ children, className = 'p-3' }) => <div className={`${className} rounded-lg danger-box`}>{children}</div>;

export function PageHead({ crumb, title, sub, actions }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="text-[11px] text-slate-400 mb-0.5">{crumb}</div>
        <h1 className="text-lg font-bold text-slate-900">{title}</h1>
        {sub && <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">{sub}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}
export function Card({ title, extra, children }) {
  return (
    <div className="frappe-card p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        <div className="flex flex-wrap gap-2">{extra}</div>
      </div>
      {children}
    </div>
  );
}

// heads : libellés ; préfixe '>' = colonne numérique alignée à droite.
// rows : tableau de cellules, ou { c: cellules, on: clic, cls: classe }.
// « ⤓ Exporter » : export CSV du tableau affiché (masqué en CSS si le tableau contient une saisie).
export function Table({ heads, rows, empty = 'Aucun élément' }) {
  const right = h => typeof h === 'string' && h[0] === '>';
  const ref = useRef(null);
  const exp = () => downloadCsv(`export_${state.view}.csv`, [...ref.current.querySelectorAll('tr')].map(tr => [...tr.children].map(td => td.innerText.replace(/\s+/g, ' ').trim())));
  return (
    <div className="tbl-wrap border border-slate-200 rounded-lg overflow-hidden bg-white">
      {rows.length > 0 && <div className="tbl-exp flex justify-end px-2 py-1 bg-slate-50/70 border-b border-slate-200"><button type="button" onClick={exp} className="text-[10px] font-semibold text-slate-500 hover:text-slate-900">⤓ Exporter</button></div>}
      <div className="overflow-x-auto" ref={ref}>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
            <tr>{heads.map((h, i) => <th key={i} className={`p-2.5 whitespace-nowrap ${right(h) ? 'text-right' : ''}`}>{right(h) ? h.slice(1) : h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length ? rows.map((r, ri) => {
              const o = Array.isArray(r) ? { c: r } : r;
              return (
                <tr key={ri} onClick={o.on} className={`${o.on ? 'cursor-pointer hover:bg-slate-50' : ''} ${o.cls || ''}`}>
                  {o.c.map((v, i) => <td key={i} className={`p-2.5 align-top ${right(heads[i]) ? 'text-right font-mono' : ''}`}>{v}</td>)}
                </tr>
              );
            }) : <tr><td colSpan={heads.length} className="p-4 text-center text-slate-400">{empty}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ----- Champs de formulaire (contrôlés) -----
export function useForm(init) {
  const [v, setV] = useState(init);
  const bind = k => ({ value: v[k] ?? '', onChange: x => setV(s => ({ ...s, [k]: x })) });
  return [v, bind, setV];
}
export const Field = ({ label, span = '', children }) => (
  <div className={span}><label className="block font-semibold text-slate-700 mb-1">{label}</label>{children}</div>
);
export const Input = ({ value, onChange, type = 'text', className = INP, ...rest }) => (
  <input type={type} value={value ?? ''} onChange={e => onChange && onChange(e.target.value)} className={className} {...(type === 'number' ? { min: 0 } : {})} {...rest} />
);
export const optPairs = opts => opts.map(o => Array.isArray(o) ? o : [o, o]);
export const Select = ({ value, onChange, opts, className = INP, ...rest }) => (
  <select value={value ?? ''} onChange={e => onChange && onChange(e.target.value)} className={className} {...rest}>
    {optPairs(opts).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
  </select>
);
export const FileInput = ({ onChange, className = `${INP} text-[11px] py-1.5` }) => (
  <input type="file" className={className} onChange={e => onChange((e.target.files[0] || {}).name || '')} />
);
export const Static = ({ children }) => <div className={`${INP} bg-slate-100`}>{children}</div>;
export const Check = ({ checked, onChange, children }) => (
  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={!!checked} onChange={e => onChange(e.target.checked)} /> {children}</label>
);
export const Grid = ({ cols = 'grid-cols-1 sm:grid-cols-2', children }) => <div className={`grid ${cols} gap-3`}>{children}</div>;

export function Foot({ children, cancel = 'Annuler', onCancel = closeModal }) {
  return <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">{cancel && <Btn on={onCancel}>{cancel}</Btn>}{children}</div>;
}
export const Actions = ({ children, border = true }) => <div className={`flex flex-wrap justify-end gap-2 ${border ? 'pt-3 border-t border-slate-100' : 'pt-2'}`}>{children}</div>;

export const KV = ({ pairs }) => (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
    {pairs.map(([k, v], i) => (
      <div key={i} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
        <div className="text-[10px] uppercase text-slate-500">{k}</div>
        <div className="font-semibold text-slate-900 mt-0.5">{v}</div>
      </div>
    ))}
  </div>
);
export const Kpi = ({ label, val, sub, view, on, color = 'text-slate-900' }) => {
  const click = on || (view ? () => navigate(view) : null);
  return (
    <div onClick={click || undefined} className={`frappe-card p-4 ${click ? 'cursor-pointer hover:border-slate-400' : ''}`}>
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1.5 text-2xl font-bold ${color}`}>{val}</div>
      <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>
    </div>
  );
};
export const Stepper = ({ steps, cur }) => (
  <div className="flex flex-wrap items-center gap-1.5">
    {steps.map((st, i) => (
      <Fragment key={i}>
        <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${i + 1 === cur ? 'bg-slate-900 text-white border-slate-900' : i + 1 < cur ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-white text-slate-500 border-slate-200'}`}>Étape {i + 1} · {st}</span>
        {i < steps.length - 1 && <span className="text-slate-300">›</span>}
      </Fragment>
    ))}
  </div>
);
export const SecHead = ({ n, t }) => (
  <div className="flex items-center gap-2 pt-1">
    <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center">{n}</span>
    <span className="text-sm font-bold text-slate-900">{t}</span>
  </div>
);
export const Tabs = ({ items, active, onPick }) => (
  <div className="flex flex-wrap gap-1.5">
    {items.map(([k, l]) => (
      <button type="button" key={k} onClick={() => onPick(k)} className={`touch-target px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${k === active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}>{l}</button>
    ))}
  </div>
);
// Onglets d'état : une seule liste par page, avec compteur.
export const VTabs = ({ v, items, cur }) => (
  <div className="frappe-card p-2">
    <Tabs active={cur} onPick={k => setTab(v, k)} items={items.map(([k, l, n]) => [k, n === undefined ? l : <>{l} <span className={`ml-1 px-1.5 rounded-full text-[10px] ${k === cur ? 'bg-white/20' : 'bg-slate-100'}`}>{n}</span></>])} />
  </div>
);
// Champ de recherche lié à une clé de l'état d'interface.
export const SearchBox = ({ k, ph }) => (
  <input type="text" value={state[k]} onChange={e => { state[k] = e.target.value; refresh(); }} placeholder={ph} className="touch-target frappe-input px-3 py-1.5 text-xs w-full sm:w-64" />
);
export const AlertList = ({ list }) => list.length ? (
  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
    {list.map((a, i) => (
      <div key={i} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div><span className={`px-2 py-0.5 rounded text-[10px] font-bold mr-2 ${a.lvl === 'red' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>{a.tag}</span>{a.txt}</div>
        {a.act && <Mini on={a.act.run}>{a.act.label}</Mini>}
      </div>
    ))}
  </div>
) : <div className="text-slate-400">Aucune alerte.</div>;

export const ImportBar = ({ onTemplate, onFile }) => (
  <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
    <span className="font-semibold">Import Excel :</span>
    <Mini on={onTemplate}>Télécharger le modèle</Mini>
    <label className={`${C.mini} cursor-pointer`}>Importer un fichier<input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { onFile(e.target.files[0]); e.target.value = ''; }} /></label>
    <span className="text-[11px] text-slate-500">Les quantités importées remplissent la saisie ; rien n'est validé automatiquement.</span>
  </div>
);

// ----- Éditeur de lignes multi-articles -----
// cols : [{ k, type: 'art'|'lot'|'text'|'date'|'file'|(num), span, label, codes, lot, def }]
let rowKey = 0;
function normRow(cols, r) {
  const o = { ...r, _k: ++rowKey }, artC = cols.find(c => c.type === 'art');
  if (artC) { const codes = artC.codes || activeCodes(); if (!o.code || !codes.includes(o.code)) o.code = codes[0]; }
  cols.forEach(c => {
    if (c.type === 'lot') { const lots = sortedLots(o.code); if (!lots.some(l => l.lot === o.lot)) o.lot = (lots[0] || {}).lot || ''; }
    else if (c.type !== 'art') o[c.k] = o[c.k] ?? c.def ?? '';
  });
  return o;
}
export const initLines = (cols, rows) => (rows && rows.length ? rows : [{}]).map(r => normRow(cols, r));
export const readLines = (cols, rows) => rows.map(r => {
  const o = {};
  cols.forEach(c => { o[c.k] = ['text', 'art', 'lot', 'date', 'file'].includes(c.type) ? r[c.k] : parseInt(r[c.k]) || 0; });
  return o;
});
export const LotOptions = ({ code }) => {
  const lots = sortedLots(code);
  return lots.length ? lots.map(l => <option key={l.lot} value={l.lot}>{l.lot} · entrée {l.arrival} · DLC {frDate(l.expiry)} · {l.qty}</option>) : <option value="">— aucun lot —</option>;
};
export function LineEditor({ cols, rows, setRows }) {
  const cl = 'w-full frappe-input px-2 py-1.5 text-xs';
  const upd = (k, patch) => setRows(rs => rs.map(r => r._k === k ? { ...r, ...patch } : r));
  const cell = (c, r) => {
    const v = r[c.k];
    if (c.type === 'art') {
      const codes = c.codes || activeCodes();
      return <select className={cl} value={v} onChange={e => upd(r._k, { code: e.target.value, ...(c.lot ? { lot: (sortedLots(e.target.value)[0] || {}).lot || '' } : {}) })}>{codes.map(k => <option key={k} value={k}>{k} — {A(k).name}</option>)}</select>;
    }
    if (c.type === 'lot') return <select className={cl} value={v} onChange={e => upd(r._k, { lot: e.target.value })}><LotOptions code={r.code} /></select>;
    if (c.type === 'file') return <input type="file" className={`${cl} text-[10px]`} onChange={e => upd(r._k, { [c.k]: (e.target.files[0] || {}).name || '' })} />;
    if (c.type === 'text' || c.type === 'date') return <input type={c.type} className={cl} value={v ?? ''} onChange={e => upd(r._k, { [c.k]: e.target.value })} />;
    return <input type="number" min="0" className={`${cl} font-semibold`} value={v ?? ''} onChange={e => upd(r._k, { [c.k]: e.target.value })} />;
  };
  return (
    <div className="space-y-1.5">
      {cols.some(c => c.type === 'art') && <LineImportBar cols={cols} rows={rows} setRows={setRows} />}
      <div className="grid grid-cols-12 gap-2 text-[10px] uppercase font-semibold text-slate-500">{cols.map(c => <div key={c.k} className={SPAN[c.span]}>{c.label}</div>)}</div>
      <div className="space-y-1.5">
        {rows.map(r => (
          <div key={r._k} className="grid grid-cols-12 gap-2 items-center">
            {cols.map(c => <div key={c.k} className={SPAN[c.span]}>{cell(c, r)}</div>)}
            <div className="col-span-1 text-right"><button type="button" onClick={() => setRows(rs => rs.filter(x => x._k !== r._k))} className="text-slate-400 hover:text-red-600 px-1" title="Retirer la ligne">✕</button></div>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => setRows(rs => [...rs, normRow(cols, {})])} className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold">+ Ajouter un article</button>
    </div>
  );
}
// Import / modèle Excel générique des lignes (colonnes de saisie hors fichier et lot)
function LineImportBar({ cols, rows, setRows }) {
  const [msg, setMsg] = useState("Remplit les lignes ; rien n'est validé automatiquement.");
  const ic = cols.filter(c => !['file', 'lot'].includes(c.type)), head = c => c.type === 'art' ? 'Code' : c.label;
  const tpl = () => downloadSheet('saisie_lignes', [[...ic.map(head), 'Désignation (info)'], ...readLines(cols, rows).map(r => [...ic.map(c => r[c.k] ?? ''), A(r.code).name])]);
  const imp = f => readSheet(f, data => {
    const { out, err } = parseLines(data, ic, head, (ic.find(c => c.type === 'art').codes || activeCodes()));
    if (out.length) setRows(out.map(r => normRow(cols, r)));
    setMsg(<><strong>{out.length} ligne(s) importée(s)</strong>{err.length ? ' • rejetées : ' + err.join(' ; ') : ''} — vérifiez puis validez.</>);
  });
  return (
    <div className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
      <span className="font-semibold">Import Excel :</span><Mini on={tpl}>Modèle</Mini>
      <label className={`${C.mini} cursor-pointer`}>Importer<input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { imp(e.target.files[0]); e.target.value = ''; }} /></label>
      <span className="text-slate-500">{msg}</span>
    </div>
  );
}
// Hook : état d'un éditeur de lignes + lecture typée.
export function useLines(cols, rows) {
  const [lines, setLines] = useState(() => initLines(cols, rows));
  return [lines, setLines, () => readLines(cols, lines)];
}
export const ART_QTY = codes => [{ k: 'code', type: 'art', span: 8, label: 'Article', codes }, { k: 'qty', span: 3, label: 'Quantité' }];
