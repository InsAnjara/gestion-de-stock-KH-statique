// v6.0 — Cycle de vie de la dotation d'un vol
// J-1 : prévisionnel généré par le service PAB la veille (ordre de grandeur des quantités)
// H-1h30 : générée par le système (lots, récupérés disponibles d'abord) ; le prestataire prépare chariots et armoires d'abord
//          (plomb plastique par unité), puis le reste, vérifie le linge et place la dotation en zone de préparation (figée)
// Figée : réservée pour les autres vols, mais le stock prestataire ne diminue qu'au départ (« en vol »)
// Changement de programme reçu de l'API : le service PAB regénère les dotations ; une dotation figée ne change que si son vol a changé
import { useState } from 'react';
import { state, openModal, toast, done, refresh } from '../store';
import { TODAY, TOMORROW, FLIGHTS, FMAP, ROTATIONS, RECOVERIES, ROULANT, NOTIFS, CAPA, FL, orig, rotLegs, rotRoute, legPlage } from '../data/db';
import { A, fmt, sum, avail, me, nowT, addStock, logMove, escLots, dotationFor, qtyIn, frDate } from '../lib/helpers';
import { Card, Table, Btn, Mini, Pill, Mono, ArtLabel, LinesTxt, KV, Tabs, Field, Input, Select, Foot, H3, Box, Check, INP } from '../components/ui';
import { isSerial, isLinge, UNIT, unitLog, openUnit } from './roulant';
import { openFlight } from './vols';
import { openSofiForm } from './sofitrans';

export const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const fromMin = m => { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const PREP_MIN = 90; // préparation à H-1h30 (consommables et roulant)
export const DOT_ST = { J1: 'Prévisionnel J-1', H2: 'Générée H-1h30', FIG: 'En zone de préparation', MOD: 'Modifiée — à re-figer', VOL: 'En vol', ANN: 'Annulée' };
const DOT_STORE = a => a.reuse ? 'PREST_ROUL' : 'PREST_ESD';
export const h2Start = f => fromMin(toMin(f.dep) - PREP_MIN);
const inH2 = f => f.date === TODAY && toMin(state.clock) >= toMin(f.dep) - PREP_MIN && toMin(state.clock) < toMin(f.dep);
export const sumLines = L => { const m = {}; L.forEach(l => m[l.code] = (m[l.code] || 0) + l.qty); return Object.entries(m).map(([code, qty]) => ({ code, qty })); };
export const okLines = L => (L || []).filter(l => !l.miss);
const editable = f => !(f.dot && f.dot.status === DOT_ST.VOL);
export const canProgChange = f => state.role === 'pab_dot' && f.load && !f.cancelled && editable(f) && [TODAY, TOMORROW].includes(f.date);
export function dotLog(f, t, by) { (f.dot.hist = f.dot.hist || []).unshift({ at: nowT(), t, by: by || me() }); }
// quantités réservées par les dotations figées (pas encore parties) des autres vols
const reserved = (code, lot, exceptId) => sum(FLIGHTS.filter(f => f.dot && f.id !== exceptId && [DOT_ST.FIG, DOT_ST.MOD].includes(f.dot.status)), f => sum(okLines(f.dot.lines).filter(l => l.code === code && (lot === undefined || l.lot === lot)), l => l.qty));
// allocation : récupérés disponibles d'abord, puis lots par péremption (FEFO), hors réservations des autres vols
export function allocate(f, code, qty, own = []) {
  const a = A(code), s = DOT_STORE(a), out = [], mine = lot => sum(okLines(own).filter(l => l.code === code && (lot === undefined || l.lot === lot)), l => l.qty);
  if (a.reuse) { const q = Math.min(qty, Math.max(0, avail(a, s) - reserved(code, undefined, f.id) - mine())); if (q) out.push({ code, lot: '—', exp: '', qty: q, rec: false }); if (qty > q) out.push({ code, lot: 'MANQUANT', exp: '', qty: qty - q, miss: true }); return out; }
  let left = qty;
  escLots(a, s).forEach(x => { if (!left) return; const q = Math.min(left, Math.max(0, x.qty - reserved(code, x.lot, f.id) - mine(x.lot))); if (q > 0) { out.push({ code, lot: x.lot, exp: x.expiry || '', qty: q, rec: !!x.rec }); left -= q; } });
  if (left) out.push({ code, lot: 'MANQUANT', exp: '', qty: left, miss: true });
  return out;
}
function genH2(f, why) {
  f.dot.lines = [...dotationFor(f)].sort((x, y) => (isSerial(A(y.code)) ? 1 : 0) - (isSerial(A(x.code)) ? 1 : 0)).flatMap(l => isSerial(A(l.code)) ? [{ code: l.code, lot: '—', exp: '', qty: l.qty, rec: false }] : allocate(f, l.code, l.qty));
  f.dot.pending = []; f.dot.status = DOT_ST.H2; f.dot.genAt = nowT();
  dotLog(f, why || `Dotation générée par le système 1 h 30 avant le départ (${f.dep})`, 'Système');
  if (!why) NOTIFS.unshift({ to: 'PREST', date: nowT(), text: `ALERTE H-1h30 — ${f.num} (départ ${f.dep}) : préparez la dotation, chariots et armoires d'abord (plombs à poser), puis placez-la en zone de préparation.` });
}
// départ : la dotation figée sort réellement du stock prestataire, lot par lot
function lotTake(a, s, lot, q, rec) {
  const L = (a.elots || {})[s] || [], x = L.find(y => y.lot === lot && !!y.rec === !!rec) || L.find(y => y.lot === lot);
  if (x) x.qty = Math.max(0, x.qty - q); a.elots[s] = L.filter(y => y.qty > 0);
  a.stocks[s] = (a.stocks[s] || 0) - q; if (rec) a.recov[s] = Math.max(0, (a.recov[s] || 0) - q);
}
function departDot(f) {
  okLines(f.dot.lines).filter(l => !A(l.code).reuse).forEach(l => { lotTake(A(l.code), 'PREST_ESD', l.lot, l.qty, l.rec); logMove(f.id, `Dotation en vol ${f.num} (lot ${l.lot}${l.rec ? ', récupéré' : ''})`, l.code, 'PREST_ESD', -l.qty); });
  if ((f.roulRefs || []).length && !f.sealCheck) NOTIFS.unshift({ to: 'PAB', date: nowT(), text: `Vol ${f.num} parti sans contrôle des plombs à la mise à bord.` });
  f.prepared = sumLines(okLines(f.dot.lines)); f.dot.status = DOT_ST.VOL; dotLog(f, `Départ ${f.num} : dotation en vol, stock prestataire diminué`, 'Système');
}
function applyPending(f) {
  (f.dot.pending || []).forEach(p => {
    if (p.qty > 0 && !p.miss) { const x = f.dot.lines.find(l => l.code === p.code && l.lot === p.lot && !!l.rec === !!p.rec && !l.miss); if (x) x.qty += p.qty; else f.dot.lines.push({ ...p }); }
    else if (p.qty < 0) { const x = f.dot.lines.find(l => l.code === p.code && l.lot === p.lot && !l.miss); if (x) x.qty += p.qty; }
  });
  f.dot.lines = f.dot.lines.filter(l => l.qty > 0 || l.miss); f.dot.pending = [];
}
// horloge simulée : génération H-2 automatique, départ des vols
function tick() {
  FLIGHTS.filter(f => f.date === TODAY && f.load && !f.cancelled && f.dot).forEach(f => {
    if (f.dot.status === DOT_ST.J1 && inH2(f)) genH2(f);
    if (toMin(f.dep) <= toMin(state.clock) && [DOT_ST.J1, DOT_ST.H2, DOT_ST.FIG, DOT_ST.MOD].includes(f.dot.status)) {
      if (f.dot.status === DOT_ST.J1) genH2(f);
      if (f.dot.status !== DOT_ST.FIG) { applyPending(f); f.dot.lines = okLines(f.dot.lines); dotLog(f, 'Dotation figée automatiquement au départ (non placée en zone de préparation par le prestataire)', 'Système'); }
      departDot(f);
    }
  });
}
function setClock(t) {
  if (toMin(t) < toMin(state.clock)) return toast("L'heure simulée ne peut qu'avancer.");
  state.clock = t; tick(); toast(`Heure simulée : ${t}.`);
}
export const ClockBar = () => {
  const opts = Array.from({ length: 39 }, (_, i) => fromMin(240 + i * 30)).filter(t => toMin(t) >= toMin(state.clock)).concat(state.clock).filter((t, k, L) => L.indexOf(t) === k).sort();
  return (
    <div className="frappe-card p-3 flex flex-wrap items-center gap-2 text-xs">
      <span className="font-semibold">Heure simulée ({TODAY}) :</span>
      <div className="w-28"><Select value={state.clock} onChange={setClock} opts={opts} /></div>
      <Mini on={() => setClock(fromMin(toMin(state.clock) + 30))}>+30 min</Mini>
      <span className="text-slate-500">Une dotation est générée 2 h avant le départ, figée par le prestataire, et ne sort du stock prestataire qu'au départ du vol.</span>
    </div>
  );
};

// ----- initialisation : J-1 du jour (généré hier), retours normaux déjà en stock « récupéré », vols déjà partis -----
RECOVERIES.filter(r => r.status === 'Saisie' && r.site === 'TNR' && r.motif === 'Retour normal').forEach(r => { r.status = 'En stock (récupéré)'; r.store = 'PREST_ESD';
  r.lines.filter(l => l.ok).forEach(l => { const a = A(l.code); addStock(a, 'PREST_ESD', l.ok, { lot: `REC-${r.id.slice(-4)}`, rec: true }); a.recov.PREST_ESD = (a.recov.PREST_ESD || 0) + l.ok; }); });
FLIGHTS.filter(f => f.date === TODAY && f.load).forEach(f => {
  f.dot = { j1: { at: '02/12/2026 18:00', by: 'Raharison L. (Resp. des dotations — PAB)', lines: dotationFor(f) }, lines: [], pending: [], status: DOT_ST.J1, hist: [{ at: '02/12/2026 18:00', t: 'Prévisionnel J-1 généré par le service PAB', by: 'Raharison L. (Resp. des dotations — PAB)' }] };
  if (toMin(f.dep) <= toMin(state.clock)) { f.dot.lines = (f.prepared || dotationFor(f)).map(l => ({ code: l.code, lot: '—', exp: '', qty: l.qty })); f.dot.status = DOT_ST.VOL; f.dot.hist.unshift({ at: `${TODAY} ${f.dep}`, t: `Départ ${f.num} : dotation en vol`, by: 'Système' }); }
});
tick();

// ----- service PAB : prévisionnel J-1 -----
export function genJ1(date) {
  const fl = FLIGHTS.filter(f => f.date === date && f.load && !f.cancelled);
  fl.forEach(f => { const prev = f.dot && f.dot.j1; f.dot = f.dot || { lines: [], pending: [], hist: [] }; f.dot.j1 = { at: nowT(), by: me(), lines: dotationFor(f) }; f.dot.status = DOT_ST.J1; dotLog(f, prev ? 'Prévisionnel J-1 régénéré' : 'Prévisionnel J-1 généré par le service PAB'); });
  NOTIFS.unshift({ to: 'PREST', date: nowT(), text: `Dotations prévisionnelles du ${date} disponibles (${fl.length} rotation(s)) : à consulter et accuser réception.` });
  toast(`Prévisionnel J-1 du ${date} généré pour ${fl.length} rotation(s) et transmis au prestataire.`);
}
function ackJ1(date) { state.j1Ack[date] = { by: me(), at: nowT() }; toast(`Réception des dotations prévisionnelles du ${date} confirmée.`); }
export function VolsJ1() {
  const d = state.j1Date || TOMORROW, fl = FLIGHTS.filter(f => f.date === d && f.load && f.dot && f.dot.j1).sort((x, y) => x.dep.localeCompare(y.dep)), ack = state.j1Ack[d];
  const tot = sumLines(fl.filter(f => !f.cancelled).flatMap(f => f.dot.j1.lines));
  return (
    <>
      <div className="frappe-card p-3 flex flex-wrap items-center gap-2 text-xs">
        <Tabs items={[[TODAY, `Aujourd'hui ${TODAY.slice(0, 5)}`], [TOMORROW, `Demain ${TOMORROW.slice(0, 5)}`]]} active={d} onPick={k => { state.j1Date = k; refresh(); }} />
        <span className="text-slate-500">Prévisionnel généré la veille par le service PAB : ordre de grandeur des quantités de la journée. La dotation réelle de chaque vol est générée 2 h avant son départ.</span>
      </div>
      {!fl.length ? <div className="frappe-card p-6 text-center text-slate-500">Prévisionnel du {d} pas encore généré par le service PAB.</div> : <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {ack ? <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">Réception confirmée par {ack.by} le {ack.at}.</div>
            : <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">Réception non encore confirmée.</div>}
          {state.role === 'prestataire' && !ack && <Btn k="pri" on={() => ackJ1(d)}>Accuser réception</Btn>}
        </div>
        <Card title={`Totaux prévisionnels du ${d} (${fl.filter(f => !f.cancelled).length} rotation(s))`} extra={state.role === 'pab_dot' && d === TOMORROW && <Mini on={() => openSofiForm()}>Commande directe à Sofitrans</Mini>}>
          <Table heads={['Article', '>Total prévu', '>Disponible prestataire', '>Manque']} rows={tot.map(l => { const av = avail(A(l.code), DOT_STORE(A(l.code))), mq = Math.max(0, l.qty - av); return [<ArtLabel code={l.code} />, <strong>{fmt(l.qty)}</strong>, fmt(av), mq ? <span className="text-red-600 font-bold">{fmt(mq)}</span> : '—']; })} />
        </Card>
        <Card title="Par rotation">
          <Table heads={['Vol (chargement)', 'Rotation', 'Départ', 'Généré le', 'Articles', 'Statut actuel']}
            rows={fl.map(f => ({ on: () => openFlight(f.id), c: [<Mono>{f.num}</Mono>, rotRoute(f), f.dep, f.dot.j1.at, <LinesTxt lines={f.dot.j1.lines} />, <Pill>{f.cancelled ? 'Annulé' : f.dot.status}</Pill>] }))} />
        </Card>
      </>}
    </>
  );
}

// ----- prestataire : préparation H-1h30 -----
export function VolsH2() {
  const fl = FLIGHTS.filter(f => f.date === TODAY && f.load && f.dot).sort((x, y) => x.dep.localeCompare(y.dep));
  return (
    <>
      <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs">Alerte H-1h30 : le système génère la dotation de la rotation (récupérés disponibles d'abord, puis lots à la péremption la plus proche). Le prestataire prépare d'abord les chariots et armoires et pose un plomb plastique numéroté sur chacun, prépare le reste, vérifie le linge, puis place la dotation en zone de préparation : elle est figée et réservée, et ne change plus sauf si son propre vol est modifié. Le stock prestataire ne diminue qu'au départ du vol.</div>
      <Table heads={['Vol', 'Rotation', 'Départ', 'Génération', 'Statut', '>Articles', 'Écarts / manquants', '']} empty="Aucune dotation aujourd'hui."
        rows={fl.map(f => {
          const miss = [...f.dot.lines, ...(f.dot.pending || [])].filter(l => l.miss).length, pend = (f.dot.pending || []).length, todo = [DOT_ST.H2, DOT_ST.MOD].includes(f.dot.status);
          return { on: () => openFlight(f.id), cls: todo ? 'bg-amber-50/60' : '', c: [<Mono>{f.num}</Mono>, rotRoute(f), f.dep, `dès ${h2Start(f)}`, <Pill>{f.cancelled ? 'Annulé' : f.dot.status}</Pill>, fmt(sumLines(okLines(f.dot.lines)).length || f.dot.j1.lines.length),
            miss ? <span className="text-red-600 font-bold">{miss} manquant(s)</span> : pend ? <span className="text-amber-700 font-bold">{pend} modification(s)</span> : '—',
            state.role === 'prestataire' && todo && !f.cancelled ? <Mini on={() => openPrep(f.id)}>{f.dot.status === DOT_ST.MOD ? 'Préparer la modification' : 'Préparer (zone de préparation)'}</Mini>
              : [DOT_ST.FIG, DOT_ST.H2, DOT_ST.MOD].includes(f.dot.status) ? <Mini on={() => openPrep(f.id)}>Voir</Mini> : ''] };
        })} />
    </>
  );
}
const LotTable = ({ L, sign = false }) => (
  <Table heads={['Article', 'Lot', 'Péremption', 'Origine', '>Quantité']} empty="Aucune ligne."
    rows={L.map(l => ({ cls: l.miss ? 'bg-red-50' : '', c: [<ArtLabel code={l.code} />, l.miss ? <span className="text-red-600 font-bold">STOCK INSUFFISANT</span> : <Mono>{l.lot}</Mono>, l.exp ? frDate(l.exp) : '—',
      l.miss ? 'à demander au magasin central' : l.rec ? <Pill>Récupéré</Pill> : A(l.code).reuse ? 'Magasin roulant' : 'Stock prestataire',
      <strong className={sign ? (l.qty > 0 ? 'text-emerald-700' : 'text-red-600') : ''}>{sign && l.qty > 0 ? '+' : ''}{fmt(l.qty)}</strong>] }))} />
);
// ----- plombs plastiques : un par chariot / armoire préparé, contrôlé à la mise à bord -----
export const activeSeals = exceptId => FLIGHTS.filter(f => f.id !== exceptId && f.seals && f.dot && [DOT_ST.FIG, DOT_ST.MOD].includes(f.dot.status)).flatMap(f => Object.values(f.seals));
export const SealCheckTxt = ({ f, r }) => { const c = f.sealCheck && f.sealCheck.res[r]; return !c ? <span className="text-slate-400">à faire</span> : c.ok ? <span className="text-emerald-700 font-semibold">conforme</span> : <span className="text-red-700 font-bold">écart : {c.read}</span>; };
const unitBtn = r => <button type="button" className="font-mono hover:underline" onClick={() => openUnit(r)}>{r}</button>;
const sealPool = (f, code) => ROULANT.filter(u => u.code === code && u.store === 'PREST_ROUL' && u.state === 'Utilisable' && (!u.flight || u.flight === f.id));
function PrepView({ id }) {
  const f = FL(id), d = f.dot, can0 = state.role === 'prestataire' && [DOT_ST.H2, DOT_ST.MOD].includes(d.status) && !f.cancelled;
  const serial = dotationFor(f).filter(l => isSerial(A(l.code))), linge = dotationFor(f).filter(l => isLinge(A(l.code)));
  // une ligne par unité à charger : référence (unités déjà chargées d'abord) + n° du plomb posé
  const [rows, setRows] = useState(() => serial.flatMap(l => {
    const mine = (f.roulRefs || []).filter(r => UNIT(r).code === l.code), pre = [...mine, ...sealPool(f, l.code).filter(u => !u.flight && !mine.includes(u.ref)).map(u => u.ref)].slice(0, l.qty);
    return Array.from({ length: l.qty }, (_, i) => ({ code: l.code, ref: pre[i] || '', seal: (f.seals || {})[pre[i]] || '' }));
  }));
  const [lingeOk, setLingeOk] = useState(!!d.lingeOk);
  const setRow = (i, k, x) => setRows(s => s.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const freeze = () => {
    const miss = [...d.lines, ...(d.pending || [])].filter(l => l.miss);
    if (miss.length) return toast(`Stock insuffisant : ${miss.map(l => `${A(l.code).name} (${l.qty})`).join(', ')}. Faites une demande au magasin central, puis figez.`);
    const R = rows.map(x => ({ ...x, seal: x.seal.trim().toUpperCase() }));
    if (R.some(x => !x.ref)) return toast("Unité manquante : pas assez de chariots ou d'armoires utilisables au magasin roulant.");
    if (new Set(R.map(x => x.ref)).size !== R.length) return toast('Une même référence est choisie deux fois.');
    if (R.some(x => !x.seal)) return toast('Saisissez le numéro du plomb plastique posé sur chaque chariot et armoire.');
    const used = activeSeals(f.id); if (new Set(R.map(x => x.seal)).size !== R.length || R.some(x => used.includes(x.seal))) return toast('Numéro de plomb en double (sur ce vol ou sur une autre dotation en préparation).');
    if (linge.length && !lingeOk) return toast("Cochez « Linge vérifié » après avoir contrôlé la quantité et l'état du linge.");
    const refs = R.map(x => x.ref);
    (f.roulRefs || []).filter(r => !refs.includes(r)).forEach(r => { const u = UNIT(r); u.flight = ''; u.seal = ''; unitLog(u, `Retiré de la dotation ${f.num}`); });
    R.forEach(x => { const u = UNIT(x.ref); if (u.flight !== f.id) { u.flight = f.id; u.uses++; } u.seal = x.seal; unitLog(u, `Chargé dans la dotation ${f.num} (${rotRoute(f)}) — plomb ${x.seal}`); });
    f.roulRefs = refs; f.seals = Object.fromEntries(R.map(x => [x.ref, x.seal])); f.sealCheck = null;
    if (linge.length) d.lingeOk = nowT();
    const was = d.status; applyPending(f);
    d.status = DOT_ST.FIG; d.frozenAt = nowT(); f.prepared = sumLines(okLines(d.lines));
    dotLog(f, was === DOT_ST.MOD ? 'Modification préparée, dotation replacée en zone de préparation' : 'Dotation préparée, plombs posés, placée en zone de préparation (figée)');
    done(`Dotation ${f.num} en zone de préparation (figée, ${R.length} plomb(s)) : réservée jusqu'au départ (${f.dep}) ; le stock prestataire diminuera au départ.`);
  };
  const codes = [...new Set([...d.lines, ...(d.pending || [])].map(l => l.code))];
  return (
    <>
      {d.status === DOT_ST.MOD
        ? <><div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">Le programme de ce vol a changé : préparez la modification (ajouts / retraits) puis figez à nouveau. Le reste est déjà préparé.</div><H3>Déjà préparé</H3></>
        : <H3>Dotation {d.status === DOT_ST.H2 ? 'générée' : ''} — détail par lot</H3>}
      <H3>1. Chariots et armoires — à préparer en premier (plomb plastique par unité)</H3>
      {!serial.length ? <div className="text-xs text-slate-500">Aucun chariot ni armoire pour ce type de service.</div> : serial.map(l => (
        <div key={l.code} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
          <div className="font-semibold"><ArtLabel code={l.code} /> — {l.qty} unité(s)</div>
          {can0 ? <div className="space-y-1">{rows.map((x, i) => x.code !== l.code ? null : (
            <div key={i} className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-1 text-[11px] text-slate-500">{rows.slice(0, i + 1).filter(y => y.code === l.code).length}.</span>
              <div className="col-span-6"><Select value={x.ref} onChange={v => setRow(i, 'ref', v)} className={`${INP} w-full`} opts={sealPool(f, l.code).length ? sealPool(f, l.code).map(u => u.ref) : [['', '— aucune unité utilisable —']]} /></div>
              <div className="col-span-5"><Input value={x.seal} onChange={v => setRow(i, 'seal', v)} className={`${INP} w-full font-mono`} placeholder="N° du plomb posé" /></div>
            </div>))}</div>
            : <Table heads={['Référence', 'Plomb plastique', 'Contrôle mise à bord']} empty="Aucune unité préparée." rows={(f.roulRefs || []).filter(r => UNIT(r).code === l.code).map(r => [unitBtn(r), <Mono>{(f.seals || {})[r] || '—'}</Mono>, <SealCheckTxt f={f} r={r} />])} />}
        </div>
      ))}
      <H3>2. Consommables et matériel</H3>
      <LotTable L={d.lines.filter(l => !isSerial(A(l.code)) && !isLinge(A(l.code)))} />
      {(d.pending || []).length > 0 && <>
        <H3>Modification à préparer</H3><LotTable L={d.pending} sign />
        <H3>Nouveau total par article</H3>
        <Table heads={['Article', '>Avant', '>Après']} rows={codes.map(c => [<ArtLabel code={c} />, fmt(sum(okLines(d.lines).filter(l => l.code === c), l => l.qty)), <strong>{fmt(sum(okLines([...d.lines, ...d.pending]).filter(l => l.code === c), l => l.qty))}</strong>])} />
      </>}
      {linge.length > 0 && <>
        <H3>3. Linge — vérifié à la préparation</H3>
        <Table heads={['Article', '>Quantité']} rows={linge.map(l => [<ArtLabel code={l.code} />, fmt(l.qty)])} />
        {can0 ? <Check checked={lingeOk} onChange={setLingeOk}>Linge vérifié (quantité et état)</Check> : d.lingeOk && <div className="text-xs text-emerald-700">Linge vérifié le {d.lingeOk}.</div>}
      </>}
      {can0 && <Foot><Btn k="pri" on={freeze}>{d.status === DOT_ST.MOD ? 'Replacer en zone de préparation (modification préparée)' : 'Placer en zone de préparation (figer)'}</Btn></Foot>}
    </>
  );
}
function SealCheck({ f }) {
  const refs = f.roulRefs || [];
  const [vals, setVals] = useState(() => Object.fromEntries(refs.map(r => [r, (f.sealCheck && f.sealCheck.res[r] && f.sealCheck.res[r].read) || f.seals[r] || ''])));
  const save = () => {
    const res = {}, bad = [];
    refs.forEach(r => { const read = vals[r].trim().toUpperCase(), ok = read === String(f.seals[r] || '').toUpperCase(); res[r] = { read, ok }; if (!ok) bad.push(`${r} : ${read || 'plomb absent'} au lieu de ${f.seals[r]}`); });
    f.sealCheck = { at: nowT(), by: me(), res }; dotLog(f, bad.length ? `Contrôle des plombs : ${bad.length} écart(s)` : 'Contrôle des plombs à la mise à bord : conforme');
    if (bad.length) ['PAB', 'M1'].forEach(to => NOTIFS.unshift({ to, date: nowT(), text: `ALERTE plombs — vol ${f.num} : ${bad.join(' ; ')}.` }));
    done(bad.length ? `${bad.length} écart(s) de plomb signalé(s) au responsable des prestations à bord.` : `Plombs du vol ${f.num} conformes.`);
  };
  return (
    <>
      <Table heads={['Référence', 'Article', 'Plomb posé (préparation)', 'Plomb relevé à la mise à bord']} rows={refs.map(r => [<Mono>{r}</Mono>, A(UNIT(r).code).name, <Mono>{f.seals[r] || '—'}</Mono>,
        <Input value={vals[r]} onChange={v => setVals(s => ({ ...s, [r]: v }))} className={`${INP} w-40 font-mono`} />])} />
      <Foot><Btn k="pri" on={save}>Enregistrer le contrôle</Btn></Foot>
    </>
  );
}
export function openSealCheck(id) {
  const f = FL(id);
  if (!(f.roulRefs || []).length) return toast('Aucun chariot ni armoire préparé pour ce vol.');
  openModal(`Contrôle des plombs à la mise à bord — ${f.num}`, `${rotRoute(f)} • départ ${f.dep}. Relevez le numéro du plomb de chaque chariot et armoire : il doit être celui posé à la préparation. Un écart est signalé au responsable des prestations à bord.`, () => <SealCheck f={f} />);
}
export function openPrep(id) {
  const f = FL(id), d = f.dot;
  openModal(`Dotation ${f.num} — ${rotRoute(f)}`, `${f.date} • départ ${f.dep} • ${f.ac} ${f.reg} • ${d.status}${d.frozenAt ? ` • figée le ${d.frozenAt}` : ''}`, () => <PrepView id={id} />);
}

// ----- regénération des dotations après un changement de programme -----
// Une dotation figée (en zone de préparation, plombs posés) ne change que si son propre vol a été modifié.
export function regenAll() {
  const fl = FLIGHTS.filter(f => f.load && !f.cancelled && f.dot && [TODAY, TOMORROW].includes(f.date) && ![DOT_ST.VOL, DOT_ST.ANN].includes(f.dot.status));
  let n = 0, kept = 0;
  fl.forEach(f => {
    const own = rotLegs(f).some(l => l.pendingRegen), why = rotLegs(f).map(l => l.pendingRegen).find(Boolean) || 'Regénération des dotations';
    if ([DOT_ST.FIG, DOT_ST.MOD].includes(f.dot.status) && !own) { kept++; return; }
    reDot(f, why); n++;
    if (f.dot.status === DOT_ST.H2 && !inH2(f)) { f.dot.status = DOT_ST.J1; f.dot.lines = []; dotLog(f, 'Départ hors de la fenêtre H-1h30 : dotation remise au prévisionnel', 'Système'); }
    rotLegs(f).forEach(l => delete l.pendingRegen);
  });
  state.regenPending = false; tick();
  NOTIFS.unshift({ to: 'PREST', date: nowT(), text: `Dotations regénérées par le service PAB (${n} rotation(s)) : vérifiez les modifications à préparer.` });
  refresh(); toast(`${n} dotation(s) regénérée(s) ; ${kept} dotation(s) figée(s) non modifiée(s) (leur vol n'a pas changé).`);
}

// ----- changement de programme (simulation de l'API vols) -----
const PROG_CASES = ['Annulation du vol', "Changement d'itinéraire", "Changement d'heure", "Changement d'appareil"];
function rebuildRoute(f, stops) {
  const old = rotLegs(f), ddmm = f.id.split('-')[1], ids = [];
  for (let k = 0; k < stops.length - 1; k++) {
    let leg = old[k];
    if (!leg) { const base = old[old.length - 1]; leg = { ...base, num: `${base.num}${String.fromCharCode(65 + k)}`, recovered: {}, prepared: null, dot: null }; leg.id = `${leg.num}-${ddmm}`; FLIGHTS.push(leg); FMAP[leg.id] = leg; }
    leg.route = `${stops[k]} → ${stops[k + 1]}`; leg.leg = k + 1; leg.fromTNR = stops[k] === 'TNR';
    if (k) leg.dep = fromMin(toMin(FL(ids[k - 1]).dep) + 110);
    leg.service = legPlage(leg); leg.changed = true; ids.push(leg.id);
  }
  old.filter(l => !ids.includes(l.id)).forEach(l => { FLIGHTS.splice(FLIGHTS.indexOf(l), 1); delete FMAP[l.id]; });
  ROTATIONS[f.rot].legs = ids;
}
function reDot(f, why) {
  if (!f.dot) return;
  const d = f.dot;
  if (d.status === DOT_ST.J1) { d.j1 = { at: nowT(), by: 'Système', lines: dotationFor(f) }; return dotLog(f, `${why} — prévisionnel recalculé`, 'Système'); }
  if (d.status === DOT_ST.H2) return genH2(f, `${why} — dotation régénérée`);
  // figée : ajouts / retraits par rapport à ce qui est déjà préparé
  const need = dotationFor(f), prep = sumLines(okLines(d.lines)).concat(sumLines(okLines(d.pending || [])).map(p => ({ ...p, qty: 0 }))), codes = [...new Set([...need, ...prep].map(l => l.code))], pend = [];
  codes.forEach(c => {
    const have = sum(okLines(d.lines).filter(l => l.code === c), l => l.qty), delta = qtyIn(need, c) - have;
    if (delta > 0) pend.push(...(isSerial(A(c)) ? [{ code: c, lot: '—', exp: '', qty: delta }] : allocate(f, c, delta, d.lines)));
    if (delta < 0) { let left = -delta; okLines(d.lines).filter(l => l.code === c).sort((x, y) => (x.rec ? 1 : 0) - (y.rec ? 1 : 0) || (y.exp || '').localeCompare(x.exp || '')).forEach(l => { const q = Math.min(left, l.qty); if (q) { pend.push({ code: c, lot: l.lot, exp: l.exp, qty: -q, rec: l.rec }); left -= q; } }); }
  });
  d.pending = pend; d.status = pend.length ? DOT_ST.MOD : DOT_ST.FIG;
  dotLog(f, `${why} — ${pend.length ? `${pend.length} ligne(s) à ajouter / retirer, dotation à re-figer` : 'aucune modification de quantités'}`, 'Système');
}
function applyProgChange(f, v) {
  const cas = v.cas, why = v.why.trim() || cas, legs = rotLegs(f);
  let msg = '';
  if (cas === 'Annulation du vol') {
    legs.forEach(l => l.cancelled = true);
    if (f.dot) {
      if ([DOT_ST.FIG, DOT_ST.MOD].includes(f.dot.status)) {
        // les articles préparés reviennent en stock prestataire avec l'état « récupéré »
        okLines(f.dot.lines).filter(l => !A(l.code).reuse).forEach(l => { const a = A(l.code), L = a.elots.PREST_ESD || [], x = L.find(y => y.lot === l.lot && !!y.rec === !!l.rec);
          if (!l.rec && x) { x.qty -= l.qty; const r = L.find(y => y.lot === l.lot && y.rec); if (r) r.qty += l.qty; else L.unshift({ lot: l.lot, arrival: TODAY, expiry: l.exp, qty: l.qty, rec: true }); a.elots.PREST_ESD = L.filter(y => y.qty > 0); a.recov.PREST_ESD = (a.recov.PREST_ESD || 0) + l.qty; } });
        (f.roulRefs || []).forEach(r => { const u = UNIT(r); u.flight = ''; unitLog(u, `Vol ${f.num} annulé : chariot libéré`); }); f.roulRefs = [];
        msg = " Les articles préparés reviennent en stock prestataire avec l'état « récupéré ».";
      }
      f.dot.status = DOT_ST.ANN; f.dot.pending = []; dotLog(f, `Vol annulé — ${why}`, 'API vols');
    }
    NOTIFS.unshift({ to: 'PREST', date: nowT(), text: `Vol ${f.num} du ${f.date} annulé (${why}).${msg}` });
    return done(`${f.num} du ${f.date} annulé.${msg}`);
  }
  if (cas === "Changement d'itinéraire") {
    const stops = v.route.toUpperCase().split(/→|->|,|\s-\s/).map(x => x.trim()).filter(Boolean);
    if (stops.length < 2 || stops[0] !== orig(f) || stops.some(x => !/^[A-Z]{3}$/.test(x))) return toast(`Itinéraire : codes à 3 lettres séparés par « → », départ ${orig(f)}.`);
    const before = rotRoute(f); rebuildRoute(f, stops); msg = `itinéraire ${before} → devient ${rotRoute(f)}`;
  } else if (cas === "Changement d'heure") {
    const t = v.dep; if (!/^\d{2}:\d{2}$/.test(t)) return toast('Heure au format HH:MM.');
    if (f.date === TODAY && toMin(t) <= toMin(state.clock)) return toast("La nouvelle heure doit être après l'heure actuelle.");
    const delta = toMin(t) - toMin(f.dep), before = f.dep; legs.forEach(l => { l.dep = fromMin(toMin(l.dep) + delta); l.service = legPlage(l); l.changed = true; }); msg = `départ ${before} → ${f.dep}`;
  } else { const before = f.ac; legs.forEach(l => { l.ac = v.ac; l.changed = true; }); msg = `appareil ${before} → ${v.ac}`; }
  rotLegs(f).forEach(l => l.pendingRegen = `${cas} (${msg}) : ${why}`); state.regenPending = true;
  if (f.dot) dotLog(f, `Programme modifié reçu de l'API — ${cas} (${msg}) : ${why}. Dotation à regénérer.`, 'API vols');
  NOTIFS.unshift({ to: 'PAB', date: nowT(), text: `Programme modifié — ${f.num} du ${f.date} : ${msg} (${why}). Appuyez sur « Regénérer les dotations des vols ».` });
  done(`${f.num} : ${msg}. Appuyez sur « Regénérer les dotations des vols » pour mettre à jour les dotations.`);
}
function ProgChangeForm({ f, fl }) {
  const ex = rotRoute(f).split(' → '), sugg = ex.length === 3 ? [ex[0], 'SMS', ex[1], ex[2]].join(' → ') : rotRoute(f);
  const [v, setV] = useState({ cas: "Changement d'itinéraire", route: sugg, dep: fromMin(toMin(f.dep) + 60), ac: f.ac === 'AT7' ? 'B737' : 'AT7', why: 'Panne technique / ajustement du programme' });
  const b = k => ({ value: v[k], onChange: x => setV(s => ({ ...s, [k]: x })) });
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Vol (rotation)"><Select value={f.id} onChange={openProgChange} opts={fl.map(x => [x.id, `${x.num} ${x.date.slice(0, 5)} ${x.dep} — ${rotRoute(x)}${x.dot ? ' • ' + x.dot.status : ''}`])} /></Field>
        <Field label="Cas"><Select {...b('cas')} opts={PROG_CASES} /></Field>
        <Field label="Nouvel itinéraire"><Input {...b('route')} /></Field>
        <Field label="Nouvelle heure de départ"><Input {...b('dep')} /></Field>
        <Field label="Nouvel appareil"><Select {...b('ac')} opts={Object.keys(CAPA)} /></Field>
        <Field label="Cause (texte de l'API)"><Input {...b('why')} /></Field>
      </div>
      <Box className="bg-slate-50 border-slate-200 text-[11px]">Dotation actuelle : <strong>{f.dot ? f.dot.status : 'non générée'}</strong>. Figée : le prestataire voit les ajouts / retraits à préparer, comme une nouvelle préparation dont une partie est déjà faite. Annulée après figeage : les articles préparés reviennent en stock prestataire avec l'état « récupéré ».</Box>
      <Foot><Btn k="pri" on={() => applyProgChange(f, v)}>Appliquer le changement</Btn></Foot>
    </>
  );
}
export function openProgChange(fid) {
  const fl = FLIGHTS.filter(f => f.load && !f.cancelled && [TODAY, TOMORROW].includes(f.date) && editable(f) && !(f.date === TODAY && toMin(f.dep) <= toMin(state.clock)));
  const f = FL(fid) || fl[0]; if (!f) return toast('Aucun vol modifiable.');
  openModal('Changement de programme reçu (API vols)', "Simulation de l'information reçue de l'API (on ne gère pas les vols dépanneurs, seulement la mise à jour du programme). Le programme est mis à jour ; les dotations le sont quand le service PAB appuie sur « Regénérer les dotations des vols ». Une annulation s'applique tout de suite.", () => <ProgChangeForm key={f.id} f={f} fl={fl} />);
}

// ----- service PAB : cycle de la dotation dans la fiche du vol -----
export function DotCycle({ f }) {
  const d = f.dot; if (!d) return <div className="text-xs text-slate-500">Aucune dotation générée pour ce vol (prévisionnel J-1 généré la veille).</div>;
  const codes = [...new Set([...(d.j1 ? d.j1.lines : []), ...d.lines, ...(d.pending || [])].map(l => l.code))];
  return (
    <>
      <H3>Cycle de la dotation</H3>
      <KV pairs={[['Statut', <Pill>{f.cancelled ? 'Annulée' : d.status}</Pill>], ['Prévisionnel J-1', d.j1 ? `${d.j1.at} (${d.j1.by})` : '—'], ['Générée H-1h30', d.genAt || `prévue à ${h2Start(f)}`], ['En zone de préparation', d.frozenAt || '—']]} />
      <Table heads={['Article', '>Prévisionnel J-1', '>Générée / préparée', '>Modification en attente', '>Total actuel']} rows={codes.map(c => {
        const p = sum((d.pending || []).filter(l => l.code === c && !l.miss), l => l.qty), g = sum(okLines(d.lines).filter(l => l.code === c), l => l.qty), j = d.j1 ? qtyIn(d.j1.lines, c) : 0;
        return [<ArtLabel code={c} />, fmt(j), d.lines.length ? fmt(g) : '—', p ? <strong className={p > 0 ? 'text-emerald-700' : 'text-red-600'}>{p > 0 ? '+' : ''}{p}</strong> : '—', <strong>{fmt(d.lines.length ? g + p : j)}</strong>];
      })} />
      {d.lines.length > 0 && d.lines[0].lot !== '—' && <><H3>Détail par lot</H3><LotTable L={d.lines} /></>}
      <H3>Historique (versions et changements de programme)</H3>
      <Table heads={['Heure', 'Événement', 'Par']} rows={(d.hist || []).map(h => [h.at, h.t, h.by])} />
    </>
  );
}
