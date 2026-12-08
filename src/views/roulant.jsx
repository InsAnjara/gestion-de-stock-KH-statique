// Matériel roulant par référence (unité) & linge par état ; sélecteur d'unités réutilisé par les envois, réceptions, vols et inventaires.
import { useState } from 'react';
import { state, refresh, openModal, toast, done } from '../store';
import { TODAY, ARTICLES, STORES_META, ROULANT, LINGE_VOLS, FLIGHTS, FL } from '../data/db';
import { A, STORE, fmt, sum, avail, me, now, isMag, logMove, flightLabel } from '../lib/helpers';
import { PageHead, Card, Table, Btn, Mini, Pill, Mono, KV, Kpi, Field, Input, Select, Foot, H3, SearchBox, INP } from '../components/ui';

export const ROUL_STATES = ['Utilisable', 'En maintenance', 'En réparation'];
const LINGE_STATES = ['En lavage', 'En réparation'];
export const BAD = s => s === 'En maintenance' || s === 'En réparation';
export const isSerial = a => a.cat === 'Matériel roulant';
export const isLinge = a => a.cat === 'Lingerie';
export const UNIT = ref => ROULANT.find(u => u.ref === ref);
export const realStore = s => STORES_META.some(m => m.key === s);
export const freeUnits = (code, s) => ROULANT.filter(u => u.code === code && u.store === s && u.state === 'Utilisable' && !u.flight);
const canRoul = () => isMag() || ['pab_dot', 'prestataire'].includes(state.role);
export function unitLog(u, t) { u.hist.unshift({ d: now(), t, by: me() }); }
export function setUnitState(u, st, why) {
  const a = A(u.code);
  if (realStore(u.store)) { if (BAD(u.state) && !BAD(st)) a.blocked[u.store] = Math.max(0, (a.blocked[u.store] || 0) - 1); if (!BAD(u.state) && BAD(st)) a.blocked[u.store] = (a.blocked[u.store] || 0) + 1; }
  if (st === 'En réparation' && u.state !== 'En réparation') u.repairs++;
  u.state = st; unitLog(u, why || `État → ${st}`);
}
export function nextRefs(n, prefix = 'CHR') {
  let max = Math.max(0, ...ROULANT.filter(u => u.ref.startsWith(prefix)).map(u => +u.ref.split('-')[1] || 0));
  return Array.from({ length: n }, () => `${prefix}-${String(++max).padStart(4, '0')}`);
}
export const parseRefs = s => [...new Set(String(s || '').toUpperCase().split(/[\s,;]+/).map(x => x.trim()).filter(Boolean))];
export const UnitPill =({ u }) => <Pill>{u.flight ? 'À bord' : u.state}</Pill>;
export const unitWhere = u => u.flight ? `à bord ${FL(u.flight).num}` : u.store === 'TRANSIT' ? `en transit (${u.env || '—'})` : realStore(u.store) ? STORE(u.store).short : u.store;
const unitDesc = u => `${A(u.code).name} • ${unitWhere(u)} • ${u.flight ? 'À bord' : u.state}`;

// Linge : quantités par état (en lavage / en réparation = bloqué)
export const lstate = (a, s) => ((a.lstate = a.lstate || {})[s] = a.lstate[s] || { 'En lavage': 0, 'En réparation': 0 });
export function lingeSet(a, s, st, q, why) { if (!q) return; lstate(a, s)[st] += q; a.blocked[s] = (a.blocked[s] || 0) + q; logMove('LINGE', `${why} → ${st}`, a.code, s, 0); }
function lingeRestore(a, s, st, q) {
  q = Math.min(q, lstate(a, s)[st]); if (q <= 0) return toast('Quantité invalide.');
  lstate(a, s)[st] -= q; a.blocked[s] = Math.max(0, (a.blocked[s] || 0) - q); logMove('LINGE', `Linge remis utilisable (${st})`, a.code, s, 0);
  refresh(); toast(`${q} ${a.unit} de ${a.name} remis utilisables (${STORE(s).short}).`);
}

export const UnitsTable = ({ list, empty = 'Aucune unité.' }) => (
  <Table heads={['Référence', 'Article', 'Emplacement', 'État', '>Utilisations (vols)', '>Réparations', 'Dernier mouvement']} empty={empty}
    rows={list.map(u => ({ on: () => openUnit(u.ref), c: [<Mono>{u.ref}</Mono>, A(u.code).name, u.flight ? `À bord ${FL(u.flight).num}` : u.store === 'TRANSIT' ? 'En transit' : realStore(u.store) ? STORE(u.store).short : u.store, <UnitPill u={u} />, fmt(u.uses), fmt(u.repairs), (u.hist[0] || {}).t || '—'] }))} />
);
function LingeQty({ store, L }) {
  const [q, setQ] = useState(L['En lavage'] || L['En réparation']);
  return (
    <div className="flex flex-wrap gap-1 justify-end items-center">
      <input type="number" min="1" value={q} onChange={e => setQ(e.target.value)} className="w-20 text-right frappe-input px-2 py-1" />
      {LINGE_STATES.filter(s => L[s]).map(s => <Mini key={s} on={() => lingeRestore(A('ART-051'), store, s, +q)}>Remettre utilisable ({s.toLowerCase()})</Mini>)}
    </div>
  );
}
export function LingeTable() {
  const a = A('ART-051'), stores = STORES_META.filter(m => (a.stocks[m.key] || 0));
  return <Table heads={['Magasin', '>Stock', '>Utilisable', '>En lavage', '>En réparation', '']} rows={stores.map(m => { const L = lstate(a, m.key);
    return [STORE(m.key).label, fmt(a.stocks[m.key] || 0), <strong>{fmt(avail(a, m.key))}</strong>, fmt(L['En lavage']), fmt(L['En réparation']),
      canRoul() && (L['En lavage'] || L['En réparation']) ? <LingeQty store={m.key} L={L} /> : ''];
  })} />;
}

export function Roulant() {
  const F = state.roulF || (state.roulF = { store: '', st: '' });
  const q = state.roulQ.trim().toLowerCase(), has = (...t) => !q || t.some(x => String(x).toLowerCase().includes(q));
  const ok = u => has(u.ref, A(u.code).name, unitWhere(u)) && (!F.store || u.store === F.store || (F.store === 'BORD' && u.flight)) && (!F.st || (F.st === 'À bord' ? !!u.flight : u.state === F.st && !u.flight));
  const n = f => ROULANT.filter(f).length, ecTot = sum(LINGE_VOLS, x => x.out - x.back);
  return (
    <>
      <PageHead crumb="Stock › Numéro de série (Serial No)" title="Matériel roulant & linge" sub="Chaque unité de roulant a une référence qui la suit dans ses déplacements (réception, envois, vols, récupération, inventaire) et son état : utilisable, en maintenance (au retour d'un vol), en réparation. Le linge est suivi en quantité par état (utilisable, en lavage, en réparation). Une unité ou du linge non utilisable est bloqué." />
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Kpi label="Utilisables" val={n(u => u.state === 'Utilisable' && !u.flight)} sub="unités disponibles" color="text-emerald-700" />
        <Kpi label="À bord" val={n(u => u.flight)} sub="chargées sur un vol" color="text-blue-700" />
        <Kpi label="En maintenance" val={n(u => u.state === 'En maintenance')} sub="retour de vol" color="text-amber-700" />
        <Kpi label="En réparation" val={n(u => u.state === 'En réparation')} sub="fiche d'anomalie" color="text-amber-700" />
        <Kpi label="Manquantes / en transit" val={n(u => ['Manquant', 'En transit'].includes(u.state))} sub="à suivre" color="text-red-700" />
      </div>
      <div className="frappe-card p-3 flex flex-wrap gap-2 text-xs">
        <div className="w-56"><Select value={F.store} onChange={x => { F.store = x; refresh(); }} opts={[['', 'Tous les emplacements'], ['BORD', 'À bord'], ...STORES_META.filter(m => m.key !== 'PREST_ESD').map(m => [m.key, m.label])]} /></div>
        <SearchBox k="roulQ" ph="Rechercher référence, article, vol..." />
        <div className="w-48"><Select value={F.st} onChange={x => { F.st = x; refresh(); }} opts={[['', 'Tous les états'], ...ROUL_STATES, 'À bord', 'En transit', 'Manquant']} /></div>
      </div>
      <Card title="Chariots (une ligne par référence)"><UnitsTable list={ROULANT.filter(ok)} /></Card>
      <Card title="Linge par état"><LingeTable /></Card>
      <Card title={`Linge : rapprochement embarqué / revenu (mois en cours • ${ecTot} pièce(s) à expliquer)`} extra={canRoul() && <Mini on={openLingeForm}>+ Compte rendu de vacation</Mini>}>
        <Table heads={['Vol', 'Date', 'Compte rendu de vacation', '>Embarqué', '>Revenu', '>Écart']} rows={LINGE_VOLS.filter(x => has(x.flight, x.cr, x.date)).map(x => [x.flight, x.date, x.cr, fmt(x.out), fmt(x.back), <span className={x.out !== x.back ? 'text-red-600 font-bold' : ''}>{x.back - x.out}</span>])} />
      </Card>
    </>
  );
}
function UnitForm({ u }) {
  const [st, setSt] = useState(u.state), [why, setWhy] = useState('');
  const change = () => {
    if (st === u.state) return toast('État inchangé.');
    if (st === 'En réparation' && !why.trim()) return toast("Indiquez le motif ou la fiche d'anomalie.");
    setUnitState(u, st, `État ${u.state} → ${st}${why.trim() ? ' — ' + why.trim() : ''}`);
    openUnit(u.ref); toast(`${u.ref} : ${st.toLowerCase()}${st === 'Utilisable' ? ' — de nouveau disponible' : ''}.`);
  };
  return (
    <div className="grid sm:grid-cols-3 gap-3 items-end">
      <Field label="Nouvel état"><Select value={st} onChange={setSt} opts={ROUL_STATES} /></Field>
      <Field label="Motif / fiche d'anomalie"><Input value={why} onChange={setWhy} /></Field>
      <Btn k="pri" on={change}>Changer l'état</Btn>
    </div>
  );
}
export function openUnit(ref) {
  const u = UNIT(ref);
  openModal(`${u.ref} — ${A(u.code).name}`, u.flight ? 'À bord du vol ' + FL(u.flight).num : realStore(u.store) ? STORE(u.store).label : u.store, () => {
    const edit = canRoul() && ROUL_STATES.includes(u.state) && !u.flight && realStore(u.store);
    return (
      <>
        <KV pairs={[['État', <UnitPill u={u} />], ['Emplacement', u.flight ? `À bord ${flightLabel(FL(u.flight))}` : realStore(u.store) ? STORE(u.store).label : u.store], ['Utilisations (vols)', fmt(u.uses)], ['Réparations', fmt(u.repairs)]]} />
        {edit && <UnitForm u={u} />}
        <H3>Déplacements et changements d'état</H3>
        <Table heads={['Date', 'Mouvement', 'Par']} rows={u.hist.map(h => [h.d, h.t, h.by])} />
      </>
    );
  });
}
// Remise en état après récupération (service PAB)
function quickUnit(ref, st) { const u = UNIT(ref); setUnitState(u, st, `État ${u.state} → ${st} (remise en état ${me()})`); refresh(); toast(`${ref} : ${st.toLowerCase()}.`); }
export function Remise() {
  const units = ROULANT.filter(u => BAD(u.state) && !u.flight);
  return (
    <>
      <Card title={`Chariots à remettre en état (${units.length})`}>
        <Table heads={['Référence', 'Emplacement', 'État', 'Dernier mouvement', '']} empty="Aucun chariot en maintenance ou en réparation." rows={units.map(u => [<Mono>{u.ref}</Mono>, STORE(u.store).short, <Pill>{u.state}</Pill>, (u.hist[0] || {}).t || '—',
          <div className="flex gap-1 justify-end"><Mini on={() => quickUnit(u.ref, 'Utilisable')}>Remettre utilisable</Mini>{u.state !== 'En réparation' && <Mini on={() => quickUnit(u.ref, 'En réparation')}>Envoyer en réparation</Mini>}<Mini on={() => openUnit(u.ref)}>Fiche</Mini></div>])} />
      </Card>
      <Card title="Linge à remettre en état"><LingeTable /></Card>
    </>
  );
}
function LingeForm() {
  const fl = FLIGHTS.filter(f => f.date === TODAY && f.fromTNR);
  const [v, setV] = useState({ vol: fl[0].num, cr: 'CRV-0312-', out: 20, back: 20 });
  const b = k => ({ value: v[k], onChange: x => setV(s => ({ ...s, [k]: x })) });
  const save = () => { LINGE_VOLS.push({ flight: v.vol, date: TODAY, out: +v.out || 0, back: +v.back || 0, cr: v.cr }); done('Compte rendu de vacation enregistré.'); };
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <Field label="Vol"><Select {...b('vol')} opts={fl.map(f => f.num)} /></Field>
        <Field label="N° compte rendu"><Input {...b('cr')} /></Field>
        <Field label="Embarqué"><Input type="number" {...b('out')} /></Field>
        <Field label="Revenu"><Input type="number" {...b('back')} /></Field>
      </div>
      <Foot><Btn k="pri" on={save}>Enregistrer</Btn></Foot>
    </>
  );
}
const openLingeForm = () => openModal('Compte rendu de vacation — linge', 'Quantités de linge mises à bord et revenues pour un vol au départ de TNR.', () => <LingeForm />);

// ----- Sélecteur d'unités : recherche progressive, une suggestion cliquée ajoute l'unité -----
// value : [{ ref, st }] ; withState : un état par unité (states, stDefault)
export function UnitPicker({ pool, value, onChange, withState, states = ROUL_STATES, stDefault, hint }) {
  const [q, setQ] = useState(''), [open, setOpen] = useState(false);
  const chosen = value.map(x => x.ref), Q = q.trim().toUpperCase();
  const sug = pool.filter(r => !chosen.includes(r) && r.includes(Q)).slice(0, 10);
  const add = ref => { onChange([...value, { ref, st: stDefault || states[0] }]); setQ(''); };
  return (
    <div className="space-y-1.5">
      <div className="relative">
        <input autoComplete="off" value={q} placeholder="Rechercher une référence (ex. CHR-00…) puis cliquer la suggestion" onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} className={`${INP} font-mono`} />
        {open && (
          <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-auto">
            {sug.length ? sug.map(r => <button key={r} type="button" onMouseDown={() => add(r)} className="block w-full text-left px-3 py-1.5 hover:bg-slate-50 text-xs"><span className="font-mono font-bold">{r}</span> <span className="text-slate-500">{unitDesc(UNIT(r))}</span></button>)
              : <div className="px-3 py-1.5 text-xs text-slate-400">Aucune référence correspondante</div>}
          </div>
        )}
      </div>
      <div className="space-y-1">
        {value.map((x, k) => { const u = UNIT(x.ref); return (
          <div key={x.ref} className="flex flex-wrap items-center gap-2 text-xs p-1.5 rounded-lg border border-slate-200 bg-slate-50">
            <button type="button" onClick={() => openUnit(x.ref)} className="font-mono font-bold w-24 text-left hover:underline">{x.ref}</button>
            <span className="text-slate-500 flex-1">{u ? unitDesc(u) : 'référence inconnue'}</span>
            {withState && <select value={x.st} onChange={e => onChange(value.map((y, j) => j === k ? { ...y, st: e.target.value } : y))} className="frappe-input px-1.5 py-0.5 text-xs">{states.map(s => <option key={s}>{s}</option>)}</select>}
            <button type="button" onClick={() => onChange(value.filter((y, j) => j !== k))} className="text-slate-400 hover:text-red-600">Retirer</button>
          </div>
        ); })}
      </div>
      <div className="text-[11px] text-slate-500"><strong>{value.length}</strong> unité(s) sélectionnée(s){hint ? ' • ' + hint : ''}</div>
    </div>
  );
}

// ----- Envoi : chariots envoyés (typed = références choisies ; complétées automatiquement depuis le M1) -----
export const envPool = () => ROULANT.filter(u => ARTICLES.some(a => isSerial(a) && a.code === u.code) && u.store === 'M1' && u.state === 'Utilisable' && !u.flight).map(u => u.ref);
export function assignEnvRefs(env, lines, typed = []) {
  for (const l of lines.filter(x => isSerial(A(x.code)))) {
    const mine = typed.filter(r => UNIT(r).code === l.code);
    if (mine.length > l.qty) return `${A(l.code).name} : ${mine.length} référence(s) choisie(s) pour ${l.qty} unité(s).`;
    const auto = freeUnits(l.code, 'M1').filter(u => !mine.includes(u.ref)).slice(0, l.qty - mine.length).map(u => u.ref);
    if (mine.length + auto.length < l.qty) return `${A(l.code).name} : pas assez de chariots utilisables au M1.`;
    l.refs = [...mine, ...auto];
  }
  lines.filter(x => x.refs).forEach(l => l.refs.forEach(r => { const u = UNIT(r); u.store = 'TRANSIT'; u.state = 'En transit'; u.env = env.id; unitLog(u, `Envoi ${env.id} → ${STORE(env.dest).short} (en transit)`); }));
  return '';
}
// ----- Réception (escale / prestataire) : chariots reçus et leur état -----
export const pendingRefs = l => (l.refs || []).filter(r => (UNIT(r) || {}).store === 'TRANSIT');
export function applyRefRec(e, picked) {
  picked.forEach(x => { const u = UNIT(x.ref); u.store = e.dest; u.env = ''; u.state = 'Utilisable'; unitLog(u, `Reçu ${e.id} à ${STORE(e.dest).short}`); if (x.st !== 'Utilisable') setUnitState(u, x.st, `État à la réception : ${x.st}`); });
}
// ----- Inventaire : roulant compté par référence, avec l'état constaté -----
export const invPool = code => ROULANT.filter(u => u.code === code && u.state !== 'Manquant').map(u => u.ref);
export function applyInvRefs(v) {
  v.lines.forEach(l => { if (!l.refs) return; const found = l.refs.map(x => x.ref);
    l.refs.forEach(x => { const u = UNIT(x.ref);
      if (u.store !== v.store && !u.flight) unitLog(u, `Trouvée au comptage ${v.id} à ${STORE(v.store).short} (enregistrée à ${unitWhere(u)})`);
      if (!u.flight && ROUL_STATES.includes(u.state) && u.state !== x.st) setUnitState(u, x.st, `Comptage ${v.id} : état constaté ${x.st}`); else unitLog(u, `Trouvée au comptage ${v.id}`); });
    ROULANT.filter(u => u.code === l.code && u.store === v.store && !u.flight && !found.includes(u.ref)).forEach(u => unitLog(u, `Non trouvée au comptage ${v.id} (${STORE(v.store).short})`)); });
}
