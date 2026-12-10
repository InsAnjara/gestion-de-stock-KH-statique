// Envois (prestataire & escales), demandes, réceptions à l'aveugle, programme des vols du site.
import { useState } from 'react';
import { state, openModal, closeModal, toast, done, tabOf, refresh } from '../store';
import {
  TODAY, TOMORROW, WEEK, DAY_NAMES, ENVOIS, REQ_PREST, DEM_ESC, FLIGHTS, ARTICLES, SUGGESTED, NOTIFS, URGENTS, LAST_COUNT, ESCALES,
  rotRoute, rotLegs, orig, dest
} from '../data/db';
import {
  A, STORE, fmt, sum, avail, me, meName, isMag, isResp, isTNR, isCreator, parseFr, now, newId, addStock, takeStock, logMove, firstLot, frDate,
  transitLeft, transitTo, escMin, escTarget, myStores, m1Frozen, frozenMsg, lotExpiry, deleteDraft, mySite, isPast, takeFromLot, can, byArrival, escLots
} from '../lib/helpers';
import { downloadCsv, downloadSheet, readSheet, parseImport } from '../lib/files';
import {
  PageHead, Table, Btn, Mini, Pill, Mono, ArtLabel, LinesTxt, KV, VTabs, Tabs, Field, Input, Select, FileInput, Foot, Actions, H3, Box, Danger,
  Stepper, LineEditor, useLines, useForm, ART_QTY, ImportBar, INP
} from '../components/ui';
import { isSerial, UNIT, UnitsTable, UnitPicker, envPool, assignEnvRefs, pendingRefs, applyRefRec } from './roulant';
import { openUrgentForm } from './urgences';
import { openRecoveryForm } from './recup';

const STEPS_PREST = ['Préparation (brouillon)', "Confirmation de l'envoi", 'En transit', 'Réception par le prestataire'];
const STEPS_ESC = ['Demande', 'Bordereau', 'Mise à bord', "Réception par l'escale", 'Réception complémentaire'];

// =========================================================================
// ENVOIS (PRESTATAIRE & ESCALES) — FORMULAIRE COMMUN
// ctx : { kind: 'PREST'|'ESCALE', srcId?, parentId?, envId? }
// =========================================================================
function envoiInit(ctx) {
  const { kind, srcId, parentId, envId } = ctx;
  const env = envId ? ENVOIS.find(e => e.id === envId) : null;
  if (env) return { env, dest: env.dest, motif: env.motif, lines: env.lines.map(l => ({ ...l, lot: l.lot || firstLot(l.code) })) };
  if (parentId) { const p = ENVOIS.find(e => e.id === parentId); return { env, dest: p.dest, motif: `Livraison de remplacement de ${p.id}`, lines: p.lines.map(l => ({ code: l.code, qty: Math.max(0, l.qty - (l.received || 0)), lot: firstLot(l.code) })).filter(l => l.qty > 0) }; }
  const d = (kind === 'PREST' ? REQ_PREST : DEM_ESC).find(x => x.id === srcId);
  return { env, dest: kind === 'PREST' ? d.store : d.escale, motif: `${kind === 'PREST' ? 'Demande prestataire' : 'Demande escale'} ${d.id}`, lines: d.lines.map(l => ({ code: l.code, qty: l.qty, lot: firstLot(l.code) })) };
}
// lot qui part : un seul lot par article au prestataire et aux escales (récupérés d'abord, puis péremption la plus proche) ; M1 : lot le plus ancien
const srcLot = (a, s) => s === 'M1' ? (a.lots.filter(l => l.qty > 0).sort(byArrival)[0] || null) : (escLots(a, s)[0] || null);
function splitByLot(a, s, q) {
  const out = []; let left = q;
  (s === 'M1' ? a.lots.filter(l => l.qty > 0).sort(byArrival).map(l => ({ ...l, rec: false })) : escLots(a, s)).forEach(l => { if (!left) return; const t = Math.min(left, l.qty); if (t > 0) { out.push({ code: a.code, qty: t, lot: l.lot, exp: l.expiry || '', ...(l.rec ? { rec: true } : {}) }); left -= t; } });
  if (left) out.push({ code: a.code, qty: left, lot: '', exp: '' });
  return out;
}
function EnvoiForm({ ctx, init }) {
  const { kind } = ctx, { env, dest: to, motif } = init;
  const flights = FLIGHTS.filter(f => (f.date === TOMORROW || (f.date === TODAY && f.dep > '14:30')) && f.load && rotRoute(f).includes(to)).map(f => `${f.num} du ${f.date} (${rotRoute(f)})`);
  const confirmStep = kind === 'PREST' && env && env.status === 'Brouillon';
  const byLot = kind === 'ESCALE', chooser = isResp() || can('env_source');
  const [from, setFrom] = useState(kind === 'ESCALE' ? (env && env.from) || 'PREST_ESD' : 'M1');
  const esc2 = ESCALES.includes(from), withRefs = confirmStep || (kind === 'ESCALE' && from === 'M1');
  const cols = byLot ? ART_QTY() : [{ k: 'code', type: 'art', span: 5, label: 'Article', lot: true }, { k: 'qty', span: 2, label: confirmStep ? 'Qté envoyée' : 'Qté prévue' }, { k: 'lot', type: 'lot', span: 4, label: 'Lot (entrée / péremption)' }];
  const [lines, setLines, read] = useLines(cols, init.lines);
  const fOpts = flights.length ? flights : ['À préciser par le fret'];
  const [flight, setFlight] = useState(fOpts[0]);
  const [flightTxt, setFlightTxt] = useState('');
  const [refs, setRefs] = useState([]);
  const srcOpts = [['PREST_ESD', 'Magasin du prestataire ESD (Sofitrans) — par défaut'], ['M1', 'Magasin central TNR (M1)'], ...ESCALES.filter(x => x !== to && x !== 'TNR').map(x => [x, `Escale ${x} (transfert entre escales)`])];
  const save = confirm => {
    let ls = read().filter(l => l.qty > 0);
    if (!ls.length) return toast('Ajoutez au moins un article.');
    if (confirm && m1Frozen(from)) return toast(frozenMsg());
    if (confirm) { const tot = {}; ls.forEach(l => tot[l.code] = (tot[l.code] || 0) + l.qty); for (const [c, q] of Object.entries(tot)) { const a = A(c); if (q > avail(a, from)) return toast(`${a.name} : ${q} au total, supérieur au disponible ${STORE(from).short} (${avail(a, from)}). ${byLot ? 'Choisissez une autre source ou réduisez la quantité.' : 'Vérifiez la situation.'}`); } }
    if (byLot) { const tot = {}; ls.forEach(l => tot[l.code] = (tot[l.code] || 0) + l.qty); ls = Object.entries(tot).flatMap(([c, q]) => splitByLot(A(c), from, q)); }
    let e = ctx.envId ? ENVOIS.find(x => x.id === ctx.envId) : null;
    const isNew = !e;
    if (isNew) e = { id: newId('ENV'), kind, from, dest: to, src: ctx.srcId || '', parent: ctx.parentId || '', date: now(), motif, createdBy: meName(), lines: [] };
    const nl = ls.map(l => ({ code: l.code, qty: l.qty, lot: l.lot, ...(l.exp ? { exp: l.exp } : {}), ...(l.rec ? { rec: true } : {}) }));
    // références vérifiées avant toute écriture : une erreur ne laisse pas d'envoi à moitié créé
    if (confirm && from === 'M1') { const err = assignEnvRefs(e, nl, refs.map(x => x.ref)); if (err) return toast(err); }
    if (isNew) ENVOIS.unshift(e);
    e.lines = nl;
    e.status = confirm ? (esc2 ? 'À préparer (escale source)' : 'En transit') : 'Brouillon';
    if (kind === 'ESCALE') e.flight = esc2 ? flightTxt.trim() || 'À communiquer par le service extérieur' : flight;
    if (ctx.srcId) { const d = (kind === 'PREST' ? REQ_PREST : DEM_ESC).find(x => x.id === ctx.srcId); d.status = 'Traitée'; d.env = e.id; }
    if (confirm && esc2) {
      e.validatedBy = me();
      NOTIFS.unshift({ to: from, date: now(), text: `À préparer : transfert ${e.id} vers l'escale ${e.dest} (${e.lines.map(l => `${l.qty} × ${A(l.code).name}`).join(', ')}) validé par le magasin central. Vol : ${e.flight}. Confirmez la remise au fret dans « Transferts entre escales ».` });
      NOTIFS.unshift({ to: e.dest, date: now(), text: `Transfert ${e.id} annoncé depuis l'escale ${from} (vol : ${e.flight}). Réception à saisir à l'arrivée.` });
      return done(`${e.id} validé : l'escale ${from} est notifiée pour préparer l'envoi.`);
    }
    if (confirm) {
      e.date = now(); e.sentBy = me();
      ls.forEach(l => {
        const a = A(l.code);
        if (byLot && l.lot) takeFromLot(a, from, l.lot, l.rec, l.qty);
        else { takeStock(a, from, l.qty); const lt = a.lots.find(x => x.lot === l.lot); if (lt && from === 'M1') lt.qty = Math.max(0, lt.qty - l.qty); }
        logMove(e.id, `${e.kind === 'PREST' ? 'Livraison prestataire' : 'Dotation escale'} → ${STORE(e.dest).short} (en transit)`, l.code, from, -l.qty);
        if (!SUGGESTED.some(s => s.code === l.code)) SUGGESTED.push({ code: l.code, store: from, ref: e.id, date: TODAY });
      });
      NOTIFS.unshift(e.kind === 'ESCALE'
        ? { to: e.dest, date: now(), text: `${e.src ? 'Demande ' + e.src + ' traitée : ' : ''}envoi ${e.id} mis à bord du vol ${e.flight} (fret). Courriel automatique envoyé à l'escale.` }
        : { to: 'PREST', date: now(), text: `Envoi ${e.id} en transit vers ${STORE(e.dest).short} : réception à confirmer.` });
    }
    closeModal();
    if (confirm && e.kind === 'ESCALE') openBordereau(e.id);
    toast(confirm ? `${e.id} : articles en transit vers ${STORE(e.dest).short}. Suggestion : lancer un comptage « contrôle après sortie ».` : `${e.id} enregistré en brouillon.`);
  };
  const hasSerial = lines.some(l => l.code && A(l.code) && isSerial(A(l.code)));
  const cur = lines.filter(l => l.code && A(l.code));
  return (
    <>
      <Stepper steps={kind === 'PREST' ? STEPS_PREST : STEPS_ESC} cur={kind === 'PREST' ? (confirmStep ? 2 : 1) : 2} />
      <Box>Formulaire prérempli depuis la demande, modifiable. {kind === 'PREST' ? (confirmStep ? 'Saisissez les quantités réellement remises et le lot : le stock M1 diminue et les articles passent en transit.' : 'Enregistrez le brouillon, puis confirmez les quantités réellement envoyées.') : "Après validation, le bordereau est généré pour le fret et l'escale est notifiée."}</Box>
      {kind === 'ESCALE' && <>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Source de l'envoi">{chooser ? <Select value={from} onChange={setFrom} opts={srcOpts} /> : <div className={`${INP} bg-slate-100`}>{STORE(from).label}</div>}</Field>
          {esc2 ? <Field label="Vol (information reçue du service extérieur)"><Input value={flightTxt} onChange={setFlightTxt} placeholder="À communiquer par le service extérieur" /></Field>
            : <Field label="Vol de mise à bord (fret)"><Select value={flight} onChange={setFlight} opts={fOpts} /></Field>}
        </div>
        <Box className="text-[11px]">{esc2 ? `Transfert de l'escale ${from} vers ${to} : ${from} reçoit une notification pour préparer l'envoi ; son stock diminue quand elle confirme la remise au fret. ${to} saisit ce qu'elle reçoit et le magasin central valide la réception.`
          : `Les articles partent par défaut du magasin du prestataire ESD, qui n'a qu'un lot par article : l'envoi prend une partie de ce lot et l'escale garde sa date de péremption.${chooser ? " En cas d'imprévu, choisissez une autre source." : ' Seul le responsable du magasin peut choisir une autre source.'}`}</Box>
        {cur.length > 0 && <Table heads={['Article', '>Demandé', `>Disponible ${STORE(from).short}`, 'Lot qui partira (péremption)']} rows={cur.map(l => { const a = A(l.code), lt = srcLot(a, from), q = Number(l.qty) || 0; return [<ArtLabel code={l.code} />, fmt(q), <span className={avail(a, from) < q ? 'text-red-600 font-bold' : ''}>{fmt(avail(a, from))}</span>, lt ? (lt.rec ? `${lt.lot} · récupérés (sortent en premier)` : `${lt.lot} · ${frDate(lt.expiry)}`) : '—']; })} />}
      </>}
      {withRefs && hasSerial && (
        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
          <div className="font-semibold">Matériel roulant envoyé (références)</div>
          <UnitPicker pool={envPool()} value={refs} onChange={setRefs} hint="si vide, les chariots utilisables du M1 sont attribués automatiquement" />
        </div>
      )}
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot>
        {kind === 'PREST' && (!env || env.status === 'Brouillon') && <Btn k={env ? 'sec' : 'pri'} on={() => save(false)}>Enregistrer en brouillon</Btn>}
        {(kind === 'ESCALE' || env) && <Btn k="pri" on={() => save(true)}>{kind === 'PREST' ? 'Confirmer les quantités envoyées' : 'Valider & générer le bordereau'}</Btn>}
      </Foot>
    </>
  );
}
export function openEnvoiForm(ctx) {
  const init = envoiInit(ctx), { env } = init;
  openModal(env ? `Confirmer les quantités envoyées — ${env.id}` : ctx.kind === 'PREST' ? 'Nouvel envoi vers le prestataire' : "Bordereau d'envoi vers l'escale",
    `${ctx.kind === 'ESCALE' ? 'Source au choix' : STORE('M1').label} → ${STORE(init.dest).label} • ${init.motif}`, () => <EnvoiForm ctx={ctx} init={init} />);
}
function openBordereau(id) {
  const e = ENVOIS.find(x => x.id === id);
  openModal(`Bordereau d'envoi ${e.id}`, 'Document pour le fret et la mise à bord.', () => (
    <>
      <div className="p-4 rounded-lg border border-slate-300 bg-white space-y-3">
        <div className="flex justify-between border-b border-slate-200 pb-2">
          <div><div className="font-bold text-sm">AIR MADAGASCAR — BORDEREAU D'ENVOI (FRET)</div><div className="text-slate-500">N° <strong>{e.id}</strong> • {e.motif}</div></div>
          <div className="text-right"><div>Date : <strong>{e.date}</strong></div><div>Destination : <strong>{STORE(e.dest).label}</strong></div><div>Vol : <strong>{e.flight || '—'}</strong></div></div>
        </div>
        <Table heads={['Code', 'Désignation', 'Lot', 'Péremption', '>Quantité']} rows={e.lines.map(l => { const lt = A(l.code).lots.find(x => x.lot === l.lot) || {}; return [<Mono>{l.code}</Mono>, A(l.code).name, l.lot || '—', frDate(lt.expiry), `${fmt(l.qty)} ${A(l.code).unit}`]; })} />
        <div className="grid grid-cols-3 gap-3 pt-6 text-center text-[11px] text-slate-500">
          <div className="border-t border-slate-300 pt-1">Magasin central</div><div className="border-t border-slate-300 pt-1">Agent d'intervention (chargement)</div><div className="border-t border-slate-300 pt-1">Fret</div>
        </div>
      </div>
      <Actions border={false}><Btn k="pri" on={() => window.print()}>Imprimer</Btn></Actions>
    </>
  ));
}
export function openEnvoi(id) {
  const e = ENVOIS.find(x => x.id === id);
  openModal(`Envoi ${e.id}`, `${e.kind === 'PREST' ? 'Livraison prestataire' : ESCALES.includes(e.from) ? 'Transfert entre escales' : 'Dotation escale'} • ${STORE(e.from || 'M1').label} → ${STORE(e.dest).label}`, () => {
    const recv = e.lines.some(l => l.received !== undefined), children = ENVOIS.filter(x => x.parent === id);
    const showSent = isMag() || recv; // le destinataire ne voit pas les quantités tant qu'il n'a pas saisi sa réception
    const steps = e.kind === 'PREST' ? STEPS_PREST : STEPS_ESC;
    const cur = e.status === 'Brouillon' ? 1 : e.status === 'En transit' ? 3 : e.status === 'Partiellement reçu' ? 5 : steps.length + 1;
    const units = e.lines.flatMap(l => (l.refs || []).map(UNIT)).filter(Boolean);
    return (
      <>
        <Stepper steps={steps} cur={cur} />
        <KV pairs={[['Statut', <Pill>{e.status}</Pill>], ['Date', e.date], ['Demande source', e.src || '—'], ['Remplacement de', e.parent || '—'], ['Remis par', e.status === 'Brouillon' ? '—' : e.sentBy || 'Rakoto J. (Magasinier)'], ['Reçu par', e.receivedBy || '—'], ['Vol (fret)', e.flight || '—'], ['Pièce justificative', e.justif || (e.pv ? `PV ${e.pv.num} (${e.pv.file})` : '—')]]} />
        <H3>{recv ? 'Comparaison envoyé / reçu' : 'Articles'}</H3>
        <Table heads={['Article', 'Lot', ...(showSent ? ['>Envoyé'] : []), ...(recv ? ['>Reçu', '>Refusé', '>En transit à vérifier'] : [])]}
          rows={e.lines.map(l => [<ArtLabel code={l.code} />, l.lot || '—', ...(showSent ? [fmt(l.qty)] : []), ...(recv ? [fmt(l.received), fmt(l.refused), <span className={`font-bold ${transitLeft(l) ? 'text-amber-700' : 'text-emerald-700'}`}>{fmt(transitLeft(l))}</span>] : [])])} />
        {units.length > 0 && <><H3>Chariots (références)</H3><UnitsTable list={units} /></>}
        {e.receptions && e.receptions.length > 0 && <><H3>Saisies de réception</H3><Table heads={['Le', 'Par', 'Type', 'Détail']} rows={e.receptions.map(r => [r.date, r.by, r.complement ? 'Réception complémentaire' : 'Réception', r.detail])} /></>}
        {children.length > 0 && <><H3>Livraisons de remplacement rattachées</H3><Table heads={['Envoi', 'Date', 'Statut']} rows={children.map(c => ({ on: () => openEnvoi(c.id), c: [<Mono>{c.id}</Mono>, c.date, <Pill>{c.status}</Pill>] }))} /></>}
        {e.pendingRec && <Box className="bg-amber-50 border-amber-200 text-amber-900">Réception saisie par {e.pendingRec.by} le {e.pendingRec.at} : {e.pendingRec.idx.map(i => `${A(e.lines[i].code).name} reçu ${e.pendingRec.vals[i].rec}${e.pendingRec.vals[i].ref ? `, refusé ${e.pendingRec.vals[i].ref}` : ''}`).join(' • ')}. À valider par le magasin central.</Box>}
        <Actions>
          {e.pendingRec && isMag() && <Btn k="ok" on={() => validateEscRec(id)}>Valider la réception</Btn>}
          {e.status === 'À préparer (escale source)' && state.role === 'escale' && state.escale === e.from && <Btn k="pri" on={() => confirmEscTransfer(id)}>Confirmer la remise au fret</Btn>}
          {isResp() && e.kind === 'ESCALE' && ['En transit', 'Partiellement reçu'].includes(e.status) && <Btn k="pri" on={() => openRespReception(id)}>Importer la réception de l'escale</Btn>}
          {e.status === 'Brouillon' && isCreator(e) && <Btn k="red" on={() => deleteDraft('envoi', id)}>Supprimer le brouillon</Btn>}
          <Btn on={() => exportEnvoi(id)}>Exporter le transfert (CSV)</Btn>
          {e.kind === 'PREST' && recv && <Btn on={() => openBonRemise(id)}>Bon de remise (PDF)</Btn>}
          {e.kind === 'ESCALE' && e.status !== 'Brouillon' && isMag() && <Btn on={() => openBordereau(id)}>Imprimer le bordereau</Btn>}
          {isMag() && e.status === 'Écart justifié' && !children.length && <Btn k="pri" on={() => openEnvoiForm({ kind: e.kind, parentId: id })}>Créer la livraison de remplacement</Btn>}
        </Actions>
      </>
    );
  });
}
function openBonRemise(id) {
  const e = ENVOIS.find(x => x.id === id);
  openModal(`Bon de remise ${e.id}`, 'Généré automatiquement depuis les deux validations nominatives (remise et réception) : aucune signature papier.', () => (
    <>
      <div className="p-4 rounded-lg border border-slate-300 bg-white space-y-3">
        <div className="flex justify-between border-b border-slate-200 pb-2">
          <div><div className="font-bold text-sm">AIR MADAGASCAR — BON DE REMISE AU PRESTATAIRE</div><div className="text-slate-500">N° <strong>{e.id}</strong> • Magasin central TNR → {STORE(e.dest).label}</div></div>
          <div className="text-right">Envoyé le <strong>{e.date}</strong><br />Reçu le <strong>{e.receivedAt || '—'}</strong></div>
        </div>
        <Table heads={['Article', 'Lot', '>Remis', '>Reçu', '>Refusé']} rows={e.lines.map(l => [A(l.code).name, l.lot || '—', fmt(l.qty), fmt(l.received), fmt(l.refused)])} />
        <div className="grid grid-cols-2 gap-3 text-[11px]">
          <div className="p-2 rounded bg-slate-50 border border-slate-200">Remis par (validation système) : <strong>{e.sentBy || 'Rakoto J. (Magasinier)'}</strong></div>
          <div className="p-2 rounded bg-slate-50 border border-slate-200">Reçu par (validation système) : <strong>{e.receivedBy || '—'}</strong></div>
        </div>
      </div>
      <Actions border={false}><Btn k="pri" on={() => window.print()}>Imprimer / PDF</Btn></Actions>
    </>
  ));
}
function exportEnvoi(id) {
  const rows = [['N° envoi', 'Remplacement de', 'Destination', 'Statut', 'Article', 'Lot', 'Envoyé', 'Reçu', 'Refusé', 'Pièce justificative']];
  [ENVOIS.find(e => e.id === id), ...ENVOIS.filter(e => e.parent === id)].forEach(e => e.lines.forEach(l => rows.push([e.id, e.parent, STORE(e.dest).short, e.status, A(l.code).name, l.lot, l.qty, l.received ?? '', l.refused ?? '', e.justif || ''])));
  downloadCsv(`transfert_${id}.csv`, rows);
}
function envoiActions(e) {
  if (!isMag()) return '';
  if (e.status === 'Brouillon') return <Mini on={() => openEnvoiForm({ kind: e.kind, envId: e.id })}>Confirmer les quantités</Mini>;
  if (e.status === 'Écart justifié' && !ENVOIS.some(x => x.parent === e.id)) return <Mini on={() => openEnvoiForm({ kind: e.kind, parentId: e.id })}>Remplacement</Mini>;
  return '';
}
const EnvoiTable = ({ list }) => (
  <Table heads={['Envoi', 'Source', 'Destination', 'Date', 'Origine', 'Articles', 'Statut', '']}
    rows={list.map(e => ({ on: () => openEnvoi(e.id), c: [<Mono>{e.id}</Mono>, STORE(e.from || 'M1').short, STORE(e.dest).short, e.date, e.parent ? `Remplacement de ${e.parent}` : e.src || '—',
      isMag() ? <LinesTxt lines={e.lines} /> : e.lines.map((l, i) => <div key={i}>{A(l.code).name}</div>), <Pill>{e.status}</Pill>, envoiActions(e)] }))} />
);

// ----- Livraisons prestataire -----
export function TransfertPrest() {
  const v = 'transfert_prest', envs = ENVOIS.filter(e => e.kind === 'PREST');
  const demT = list => <Table heads={['Demande', 'Date', 'Magasin', 'Motif', 'Articles', 'Statut']} rows={list.map(d => ({ on: () => openReqPrest(d.id), c: [<Mono>{d.id}</Mono>, d.date, STORE(d.store).short, d.motif, <LinesTxt lines={d.lines} />, <Pill>{d.status}</Pill>] }))} />;
  if (state.role === 'prestataire') {
    const t = tabOf(v, 'dem');
    return (
      <>
        <PageHead crumb="Stock › Demande de transfert (Material Request)" title="Demandes au magasin central" sub="Suite à une alerte de stock, le prestataire demande des articles au magasin central. Les réceptions se confirment dans « Réceptions à confirmer »."
          actions={<Btn k="pri" on={() => openReqPrestForm()}>+ Nouvelle demande au magasin central</Btn>} />
        <VTabs v={v} cur={t} items={[['dem', 'Mes demandes', REQ_PREST.length], ['env', 'Envois du magasin central', envs.length]]} />
        {t === 'dem' ? demT(REQ_PREST) : <EnvoiTable list={envs} />}
      </>
    );
  }
  const todo = [...REQ_PREST.filter(d => d.status === 'Nouvelle').map(d => ({ d })), ...envs.filter(e => e.status === 'Brouillon').map(e => ({ e }))];
  const cours = envs.filter(e => ['En transit', 'Partiellement reçu'].includes(e.status)), hist = envs.filter(e => !['Brouillon', 'En transit', 'Partiellement reçu'].includes(e.status));
  const t = tabOf(v, 'todo');
  const todoT = <Table heads={['Pièce', 'Nature', 'Date', 'Magasin', 'Articles', 'Statut', '']} empty="Rien à traiter."
    rows={todo.map(x => x.d
      ? { on: () => openReqPrest(x.d.id), c: [<Mono>{x.d.id}</Mono>, 'Demande du prestataire', x.d.date, STORE(x.d.store).short, <LinesTxt lines={x.d.lines} />, <Pill>{x.d.status}</Pill>, <Mini on={() => openEnvoiForm({ kind: 'PREST', srcId: x.d.id })}>Créer l'envoi</Mini>] }
      : { on: () => openEnvoi(x.e.id), c: [<Mono>{x.e.id}</Mono>, 'Envoi à confirmer', x.e.date, STORE(x.e.dest).short, <LinesTxt lines={x.e.lines} />, <Pill>{x.e.status}</Pill>, envoiActions(x.e)] })} />;
  return (
    <>
      <PageHead crumb="Stock › Demande de transfert · Écriture de stock (Stock Entry — Material Transfer)" title="Livraisons directes au prestataire" sub="Demande du prestataire → envoi (brouillon puis confirmation des quantités) → transit → réception saisie par le prestataire → comparaison. Écart = pièce justificative, alerte et livraison de remplacement rattachée." />
      <VTabs v={v} cur={t} items={[['todo', 'À traiter', todo.length], ['cours', 'En cours', cours.length], ['hist', 'Historique', hist.length]]} />
      {t === 'todo' ? todoT : <EnvoiTable list={t === 'cours' ? cours : hist} />}
    </>
  );
}
function openReqPrest(id) {
  const d = REQ_PREST.find(x => x.id === id);
  openModal(`Demande ${d.id}`, `${STORE(d.store).label} • ${d.date} • ${d.motif}`, () => (
    <>
      <KV pairs={[['Statut', <Pill>{d.status}</Pill>], ['Demandeur', d.by], ['Magasin', STORE(d.store).short], ['Envoi', d.env || '—']]} />
      <Table heads={['Article', '>Demandé', `>Disponible ${STORE(d.store).short}`, '>Disponible M1']} rows={d.lines.map(l => { const a = A(l.code); return [<ArtLabel code={l.code} />, fmt(l.qty), fmt(avail(a, d.store)), <span className={avail(a, 'M1') < l.qty ? 'text-red-600 font-bold' : ''}>{fmt(avail(a, 'M1'))}</span>]; })} />
      {isMag() && d.status === 'Nouvelle' && <Foot><Btn k="pri" on={() => openEnvoiForm({ kind: 'PREST', srcId: id })}>Créer l'envoi</Btn></Foot>}
    </>
  ));
}
function ReqPrestForm({ prefill }) {
  const cols = ART_QTY();
  const [v, bind] = useForm({ store: 'PREST_ESD', motif: prefill ? 'Estimation de la semaine supérieure au stock ESD' : 'Alerte stock bas' });
  const [lines, setLines, read] = useLines(cols, prefill || [{}]);
  const submit = () => {
    const ls = read().filter(l => l.qty > 0);
    if (!ls.length) return toast('Ajoutez au moins un article.');
    const d = { id: newId('DMP'), store: v.store, date: now(), by: me(), motif: v.motif, status: 'Nouvelle', lines: ls };
    REQ_PREST.unshift(d); NOTIFS.unshift({ to: 'M1', date: now(), text: `Nouvelle demande prestataire ${d.id} (${STORE(d.store).short}).` });
    done(`${d.id} envoyée au magasin central.`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Magasin du prestataire"><Select {...bind('store')} opts={[['PREST_ESD', 'ESD (épicerie & consommables)'], ['PREST_ROUL', 'Magasin roulant (linge & matériel)']]} /></Field>
        <Field label="Motif"><Input {...bind('motif')} /></Field>
      </div>
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot><Btn k="pri" on={submit}>Envoyer la demande</Btn></Foot>
    </>
  );
}
export const openReqPrestForm = prefill => openModal('Nouvelle demande au magasin central', 'Envoyée au magasinier et au responsable du magasin central.', () => <ReqPrestForm prefill={prefill} />);

// ----- Programme des vols du site (escale ou intervenant de récupération) -----
export function VolsEscale() {
  const e = mySite(), d = state.escVolDate || TODAY, recup = state.role === 'pab_recup';
  const list = FLIGHTS.filter(f => f.date === d && f.route.includes(e)).sort((x, y) => x.dep.localeCompare(y.dep));
  const recBtn = f => <Btn k="pri" on={() => openRecoveryForm({ site: e, fid: f.id })}>Récupération</Btn>;
  const muted = t => <span className="text-[11px] text-slate-400">{t}</span>;
  return (
    <>
      <PageHead crumb="Prestations à bord › Vol" title={recup ? `Programme des vols — site ${e}` : `Programme des vols — escale ${e}`}
        sub={recup ? "Vols arrivant sur le site : « Récupération » ouvre la saisie des articles récupérés. Les avions reviennent toujours à TNR : en escale, la récupération est une exception, faite directement par l'intervenant." : "Vols qui desservent l'escale (programme de l'API, rotations reconstituées). Le chef d'escale déclare la consommation de son stock DOT KK pendant un imprévu sur un vol au départ de son escale (« Complément urgent (DOT KK) »)."} />
      <div className="frappe-card p-3"><Tabs items={WEEK.map((w, i) => [w, `${DAY_NAMES[i]} ${w.slice(0, 5)}`])} active={d} onPick={k => { state.escVolDate = k; refresh(); }} /></div>
      <Table heads={['Vol', 'Trajet', 'Départ', 'Appareil', 'Type', 'Plage', '>Passagers', 'Rotation', 'Compléments urgents', '']} empty="Aucun vol ce jour pour ce site."
        rows={list.map(f => {
          const urg = URGENTS.filter(u => u.flightId === f.id), arrivedToday = dest(f) === e && isPast(f) && f.date === TODAY;
          const act = recup ? (arrivedToday ? recBtn(f) : '')
            : orig(f) === e && !isTNR() ? <Btn k="red" on={() => openUrgentForm(f.id)}>Complément urgent (DOT KK)</Btn>
            : arrivedToday && !isTNR() ? recBtn(f) : muted('arrivée');
          return [<Mono>{f.num}</Mono>, f.route, f.dep, <>{f.ac} <span className="text-[10px] text-slate-400">{f.reg}</span></>, f.type, f.service, f.pax,
            <>{rotRoute(f)}<div className="text-[10px] text-slate-500">étape {f.leg}/{rotLegs(f).length}</div></>,
            urg.length ? urg.map(u => <div key={u.id}><Mono>{u.id}</Mono> <Pill>{u.status}</Pill></div>) : <span className="text-slate-400">—</span>, act];
        })} />
    </>
  );
}

// ----- Dotations escales -----
const URG_RANK = { Haute: 0, Normale: 1 };
export function DotationEscale() {
  const v = 'dotation_escale';
  const demT = list => <Table heads={['Demande', 'Escale', 'Date', 'Urgence', 'Motif', 'Articles', 'Statut', '']} empty="Aucune demande."
    rows={list.map(d => ({ on: () => openDemEsc(d.id), c: [<Mono>{d.id}</Mono>, d.escale, d.date, <Pill>{d.urgency}</Pill>, d.motif, <LinesTxt lines={d.lines} />, <Pill>{d.status}</Pill>, isMag() && d.status === 'Non traitée' ? <Mini on={() => openDemEsc(d.id)}>Traiter</Mini> : ''] }))} />;
  if (state.role === 'escale') {
    const mine = DEM_ESC.filter(d => d.escale === state.escale), t = tabOf(v, 'cours');
    const cours = mine.filter(d => d.status === 'Non traitée'), hist = mine.filter(d => d.status !== 'Non traitée'), trs = ENVOIS.filter(x => ESCALES.includes(x.from) && (x.from === state.escale || x.dest === state.escale));
    const prep = x => x.status === 'À préparer (escale source)' && x.from === state.escale;
    return (
      <>
        <PageHead crumb="Stock › Demande de transfert (Material Request)" title={`Demandes de dotation — ${state.escale}`} sub="Suite à une alerte de stock de l'escale, le chef d'escale envoie une demande au magasin central."
          actions={<Btn k="pri" on={() => openDemEscForm()}>+ Nouvelle demande de dotation</Btn>} />
        <VTabs v={v} cur={t} items={[['cours', 'En attente du magasin central', cours.length], ['hist', 'Traitées', hist.length], ['trs', 'Transferts entre escales', trs.filter(prep).length]]} />
        {t === 'trs' ? <Table heads={['Transfert', 'Sens', 'Vol (information reçue)', 'Articles', 'Statut', '']} empty="Aucun transfert entre escales."
          rows={trs.map(x => ({ on: () => openEnvoi(x.id), c: [<Mono>{x.id}</Mono>, x.from === state.escale ? `Départ vers ${x.dest}` : `Arrivée de ${x.from}`, x.flight || '—', <LinesTxt lines={x.lines} />, <Pill>{x.status}</Pill>, prep(x) ? <Mini on={() => confirmEscTransfer(x.id)}>Confirmer la remise au fret</Mini> : ''] }))} />
          : demT(t === 'cours' ? cours : hist)}
      </>
    );
  }
  const t = tabOf(v, 'todo');
  const todo = DEM_ESC.filter(d => d.status === 'Non traitée').sort((a, b) => URG_RANK[a.urgency] - URG_RANK[b.urgency] || parseFr(a.date) - parseFr(b.date) || a.date.localeCompare(b.date));
  const envs = ENVOIS.filter(e => e.kind === 'ESCALE'), cours = envs.filter(e => ['Brouillon', 'En transit', 'Partiellement reçu', 'À préparer (escale source)', 'Reçu — à valider par le magasin central'].includes(e.status)), hist = envs.filter(e => !cours.includes(e));
  return (
    <>
      <PageHead crumb="Stock › Demande de transfert · Écriture de stock (Stock Entry — Material Transfer)" title="Dotations vers les escales" sub="« À traiter » : demandes triées par urgence puis par date ; ouvrir une demande affiche son contenu et le stock de l'escale, puis permet de créer le bordereau. « En cours » : envois en transit ou partiellement reçus." />
      <VTabs v={v} cur={t} items={[['todo', 'À traiter', todo.length], ['cours', 'En cours', cours.length], ['hist', 'Historique', hist.length]]} />
      {t === 'todo' ? demT(todo) : <EnvoiTable list={t === 'cours' ? cours : hist} />}
    </>
  );
}
export function openDemEsc(id) {
  const d = DEM_ESC.find(x => x.id === id);
  openModal(`Demande ${d.id} — escale ${d.escale}`, `${d.date} • ${d.motif}`, () => (
    <>
      <KV pairs={[['Statut', <Pill>{d.status}</Pill>], ['Urgence', <Pill>{d.urgency}</Pill>], ['Envoi', d.env || '—'], ['Dernier comptage escale', LAST_COUNT[d.escale]]]} />
      <Table heads={['Article', '>Demandé', `>Stock ${d.escale} (disponible)`, `>En transit vers ${d.escale}`, '>Disponible M1']}
        rows={d.lines.map(l => { const a = A(l.code); return [<ArtLabel code={l.code} />, fmt(l.qty), fmt(avail(a, d.escale)), fmt(transitTo(l.code, d.escale)), <span className={avail(a, 'M1') < l.qty ? 'text-red-600 font-bold' : ''}>{fmt(avail(a, 'M1'))}</span>]; })} />
      {isMag() && d.status === 'Non traitée' && <Foot><Btn k="pri" on={() => openEnvoiForm({ kind: 'ESCALE', srcId: id })}>Créer le bordereau d'envoi</Btn></Foot>}
      {state.role === 'escale' && d.status === 'Non traitée' && isCreator(d) && <Actions><Btn k="red" on={() => deleteDraft('des', id)}>Supprimer</Btn><Btn k="pri" on={() => openDemEscForm(false, id)}>Modifier</Btn></Actions>}
    </>
  ));
}
function DemEscForm({ fromAlerts, editId, urgId }) {
  const e = state.escale, cols = ART_QTY(), ed = editId ? DEM_ESC.find(x => x.id === editId) : null, ug = urgId ? URGENTS.find(x => x.id === urgId) : null;
  const pre = ed ? ed.lines : ug ? ug.lines.map(l => ({ code: l.code, qty: l.qty })) : fromAlerts ? ARTICLES.filter(a => escMin(a, e) && avail(a, e) < escMin(a, e)).map(a => ({ code: a.code, qty: Math.max(0, escTarget(a, e) - avail(a, e) - transitTo(a.code, e)) })).filter(l => l.qty > 0) : [{}];
  const [v, bind] = useForm({ urg: ed ? ed.urgency : 'Normale', motif: ed ? ed.motif : ug ? `Ravitaillement DOT KK après le complément urgent ${ug.id} (${ug.motif})` : fromAlerts ? 'Alerte stock bas' : 'Dotation mensuelle' });
  const [lines, setLines, read] = useLines(cols, pre);
  const submit = () => {
    const ls = read().filter(l => l.qty > 0);
    if (!ls.length) return toast('Ajoutez au moins un article.');
    if (ed) { Object.assign(ed, { urgency: v.urg, motif: v.motif, lines: ls }); return done(`${ed.id} modifiée.`); }
    const d = { id: newId('DES'), escale: e, date: now(), urgency: v.urg, motif: v.motif, status: 'Non traitée', createdBy: meName(), lines: ls };
    if (ug) { ug.dem = d.id; d.urg = ug.id; }
    DEM_ESC.unshift(d); NOTIFS.unshift({ to: 'M1', date: now(), text: `Nouvelle demande de dotation ${d.id} (${d.escale}, urgence ${d.urgency})${d.urg ? ` — ravitaillement après ${d.urg}` : ''}.` });
    done(`${d.id} envoyée au magasin central.`);
  };
  return (
    <>
      {fromAlerts && <Box>Préremplie depuis l'alerte de seuil : quantité = stock cible − disponible − en transit. Modifiable.</Box>}
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Urgence"><Select {...bind('urg')} opts={['Normale', 'Haute']} /></Field>
        <Field label="Motif"><Input {...bind('motif')} /></Field>
      </div>
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot><Btn k="pri" on={submit}>{ed ? 'Enregistrer les modifications' : 'Envoyer la demande'}</Btn></Foot>
    </>
  );
}
export const openDemEscForm = (fromAlerts, editId, urgId) => openModal(`Nouvelle demande de dotation — ${state.escale}`, 'Transmise au magasin central TNR.', () => <DemEscForm key={editId || urgId || 'new'} fromAlerts={fromAlerts} editId={editId} urgId={urgId} />);

// ----- Réceptions à confirmer (escale / prestataire) — saisie à l'aveugle -----
export function ReceptionsDest() {
  const v = 'receptions_dest', stores = myStores(), list = ENVOIS.filter(e => stores.includes(e.dest));
  const pend = list.filter(e => ['En transit', 'Partiellement reçu'].includes(e.status)), doneL = list.filter(e => !['Brouillon', 'En transit', 'Partiellement reçu'].includes(e.status));
  const t = tabOf(v, 'todo');
  return (
    <>
      <PageHead crumb="Stock › Écriture de stock (Stock Entry — fin de transit)" title="Réceptions à confirmer" sub={state.role === 'escale' ? "Saisissez ce qui a réellement été reçu : les quantités envoyées ne sont pas affichées. Une différence reste « en transit à vérifier » sur l'envoi ; à l'arrivée du reste, saisissez une réception complémentaire." : 'Saisissez ce qui a réellement été reçu : les quantités envoyées ne sont pas affichées. Toute différence exige une pièce justificative.'} />
      <VTabs v={v} cur={t} items={[['todo', 'À réceptionner', pend.length], ['done', 'Confirmées', doneL.length]]} />
      {t === 'todo'
        ? <Table heads={['Envoi', 'Destination', "Date d'envoi", 'Nature', 'Articles attendus', 'Statut', '']} empty="Aucun envoi en transit."
          rows={pend.map(e => [<Mono>{e.id}</Mono>, STORE(e.dest).short, e.date, e.parent ? `Remplacement de ${e.parent}` : e.motif, e.lines.filter(l => transitLeft(l) > 0).map((l, i) => <div key={i}>{A(l.code).name}</div>), <Pill>{e.status}</Pill>,
            e.status === 'Partiellement reçu' ? <Btn k="pri" on={() => openBlindReception(e.id, true)}>Réception complémentaire</Btn> : <Btn k="pri" on={() => openBlindReception(e.id)}>Saisir la réception</Btn>])} />
        : <Table heads={['Envoi', 'Destination', 'Reçu le', 'Statut']} rows={doneL.map(e => ({ on: () => openEnvoi(e.id), c: [<Mono>{e.id}</Mono>, STORE(e.dest).short, e.receivedAt || '—', <Pill>{e.status}</Pill>] }))} />}
    </>
  );
}
const blindIdx = (e, complement) => e.lines.map((l, i) => i).filter(i => !complement || transitLeft(e.lines[i]) > 0);
// Saisie commune (réception à l'aveugle et import du responsable) : quantités, ou références pour le roulant en transit
function useBlind(e, idx) {
  const [vals, setVals] = useState(() => Object.fromEntries(idx.map(i => [i, e.tmp && e.tmp[i] ? { rec: String(e.tmp[i].rec), ref: String(e.tmp[i].ref) } : { rec: '', ref: '0' }])));
  const [picks, setPicks] = useState(() => Object.fromEntries(idx.filter(i => pendingRefs(e.lines[i]).length).map(i => [i, (e.tmpRefs || {})[i] || []])));
  const [msg, setMsg] = useState(null);
  const setV = (i, k, x) => setVals(s => ({ ...s, [i]: { ...s[i], [k]: x } }));
  const template = () => downloadSheet(`reception_${e.id}`, [['Code', 'Désignation', 'Lot', 'Quantité reçue', 'Quantité refusée'], ...idx.map(i => { const l = e.lines[i]; return [l.code, A(l.code).name, l.lot || '', '', 0]; })]);
  const importFile = f => readSheet(f, rows => {
    const { out, errors } = parseImport(rows, idx.map(i => e.lines[i].code), [['rec', 'quantité reçue'], ['ref', 'quantité refusée']]);
    let n = 0; const nv = { ...vals };
    idx.forEach(i => { const o = out[e.lines[i].code]; if (!o || picks[i]) return; if (o.rec != null) { nv[i] = { ...nv[i], rec: String(o.rec) }; n++; } if (o.ref != null) nv[i] = { ...nv[i], ref: String(o.ref) }; });
    setVals(nv); setMsg({ n, errors });
  });
  // renvoie { i: { rec, ref } }, ou null après un message d'erreur
  const read = () => {
    const v = {};
    for (const i of idx) {
      if (picks[i]) { v[i] = { rec: picks[i].length, ref: 0 }; continue; }
      const rec = parseInt(vals[i].rec); if (isNaN(rec)) { toast('Renseignez la quantité reçue pour chaque article (0 si rien reçu).'); return null; }
      v[i] = { rec, ref: parseInt(vals[i].ref) || 0 };
    }
    return v;
  };
  const cells = i => picks[i]
    ? [<span className="text-[11px] text-slate-500">par référence (ci-dessous)</span>, '']
    : [<input type="number" min="0" value={vals[i].rec} onChange={ev => setV(i, 'rec', ev.target.value)} className={`${INP} font-semibold`} />,
      <input type="number" min="0" value={vals[i].ref} onChange={ev => setV(i, 'ref', ev.target.value)} className={INP} />];
  const ui = (
    <>
      <ImportBar onTemplate={template} onFile={importFile} />
      {msg && (msg.errors.length
        ? <Danger className="p-2.5"><strong>{msg.n} ligne(s) importée(s)</strong> • {msg.errors.length} erreur(s) :{msg.errors.map((x, i) => <div key={i}>{x}</div>)}</Danger>
        : <Box className="bg-emerald-50 border-emerald-200 text-emerald-900"><strong>{msg.n} ligne(s) importée(s)</strong></Box>)}
    </>
  );
  const pickers = Object.keys(picks).map(i => (
    <div key={i} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
      <div className="font-semibold"><ArtLabel code={e.lines[i].code} /> — unités reçues et leur état à la réception</div>
      <UnitPicker pool={pendingRefs(e.lines[i])} value={picks[i]} onChange={x => setPicks(s => ({ ...s, [i]: x }))} withState hint="cherchez chaque référence reçue ; celles non ajoutées restent en transit à vérifier" />
    </div>
  ));
  return { ui, cells, pickers, read, picks };
}
function BlindCount({ id, complement }) {
  const e = ENVOIS.find(x => x.id === id), idx = blindIdx(e, complement), b = useBlind(e, idx);
  const next = () => {
    const v = b.read(); if (!v) return;
    const expected = i => complement ? transitLeft(e.lines[i]) : e.lines[i].qty;
    for (const i of idx) if (v[i].rec + v[i].ref > expected(i) && e.kind === 'ESCALE') return toast(`${A(e.lines[i].code).name} : la saisie dépasse la quantité attendue sur cet envoi.`);
    e.tmp = v; e.tmpRefs = b.picks;
    openBlindCompare(id, complement);
  };
  return (
    <>
      <Stepper steps={['Comptage', 'Comparaison', 'Validation']} cur={1} />
      <Box>{complement ? "Saisissez uniquement ce qui vient d'arriver pour compléter cet envoi." : 'Comptez les articles reçus et saisissez les quantités. Indiquez séparément les articles reçus abîmés (refusés).'}</Box>
      {b.ui}
      <Table heads={['Article', 'Lot', 'Qté reçue (bon état)', 'Qté refusée (abîmée)']} rows={idx.map(i => { const l = e.lines[i]; return [<ArtLabel code={l.code} />, l.lot || '—', ...b.cells(i)]; })} />
      {b.pickers}
      <Foot><Btn k="pri" on={next}>Étape suivante : comparaison</Btn></Foot>
    </>
  );
}
function openBlindReception(id, complement = false) {
  const e = ENVOIS.find(x => x.id === id);
  openModal(`${complement ? 'Réception complémentaire' : 'Réception'} de ${e.id}`, `${STORE(e.dest).label} • envoyé le ${e.date}`, () => <BlindCount id={id} complement={complement} />);
}
// Écritures de la réception (e.tmp / e.tmpRefs) ; renvoie le message de fin
function finalizeBlind(e, idx, complement, proof, hold = ESCALES.includes(e.from)) {
  if (proof) { e.justif = proof.file; e.cause = proof.cause; }
  if (hold) {
    e.pendingRec = { complement, idx, vals: e.tmp, refs: e.tmpRefs, by: me(), at: now() }; delete e.tmp; delete e.tmpRefs; e.status = 'Reçu — à valider par le magasin central';
    NOTIFS.unshift({ to: 'M1', date: now(), text: `Transfert ${e.id} (${e.from} → ${e.dest}) : réception saisie par ${e.dest}, à valider par le magasin central.` });
    return `Réception de ${e.id} enregistrée : le magasin central doit la valider pour que le stock de ${e.dest} augmente.`;
  }
  idx.forEach(i => { const l = e.lines[i], v = e.tmp[i]; l.received = (l.received || 0) + v.rec; l.refused = (l.refused || 0) + v.ref; if (v.rec) { addStock(A(l.code), e.dest, v.rec, { lot: l.lot, expiry: l.exp || lotExpiry(l.code, l.lot), rec: !!l.rec }); logMove(e.id, `${complement ? 'Réception complémentaire' : 'Réception confirmée'} ${STORE(e.dest).short}`, l.code, e.dest, v.rec); } });
  applyRefRec(e, Object.values(e.tmpRefs || {}).flat());
  (e.receptions = e.receptions || []).push({ date: now(), by: me(), complement, detail: idx.map(i => `${A(e.lines[i].code).name} +${e.tmp[i].rec}${e.tmp[i].ref ? ` (refusé ${e.tmp[i].ref})` : ''}`).join(', ') });
  delete e.tmp; delete e.tmpRefs;
  const left = sum(e.lines, transitLeft), refused = sum(e.lines, l => l.refused || 0);
  if (e.kind === 'PREST') e.status = proof ? 'Écart justifié' : 'Reçu conforme';
  else e.status = left ? 'Partiellement reçu' : complement ? 'Reçu (complété)' : refused ? 'Reçu avec refus' : 'Reçu conforme';
  e.receivedBy = me(); e.receivedAt = now();
  LAST_COUNT[e.dest] = `${TODAY} (réception ${e.id})`;
  NOTIFS.unshift({ to: 'M1', date: now(), text: e.kind === 'PREST' ? (proof ? `ALERTE : écart à la réception de ${e.id} (${STORE(e.dest).short}) — ${e.cause}, justificatif ${e.justif}.` : `Transfert ${e.id} réceptionné conforme par ${STORE(e.dest).short}.`)
    : left ? `Réception partielle de ${e.id} par ${e.dest} : ${left} unité(s) en transit à vérifier.` : `Envoi ${e.id} entièrement reçu par ${e.dest}${complement ? ' (après réception complémentaire)' : ''}.` });
  return e.kind === 'PREST' ? (proof ? 'Réception enregistrée avec écart justifié. Le magasin central est alerté.' : `Réception conforme : transfert ${e.id} réussi.`)
    : left ? `Réception enregistrée : ${left} unité(s) restent en transit à vérifier sur ${e.id}.` : `Envoi ${e.id} entièrement reçu.`;
}
function BlindCompare({ id, complement }) {
  const e = ENVOIS.find(x => x.id === id), idx = blindIdx(e, complement), vals = e.tmp;
  const expected = i => complement ? transitLeft(e.lines[i]) : e.lines[i].qty;
  const ecart = idx.some(i => vals[i].rec !== expected(i) || vals[i].ref > 0), escale = e.kind === 'ESCALE', needProof = ecart && !escale;
  const left = sum(idx, i => Math.max(0, expected(i) - vals[i].rec - vals[i].ref));
  const [cause, setCause] = useState('Colis manquant au débarquement (réserve signée)');
  const [file, setFile] = useState('');
  const finalize = () => {
    if (needProof && !file) return toast('Pièce justificative obligatoire en cas de différence.');
    done(finalizeBlind(e, idx, complement, needProof ? { file, cause } : null));
  };
  return (
    <>
      <Stepper steps={['Comptage', 'Comparaison', 'Validation']} cur={2} />
      <Table heads={['Article', complement ? '>Attendu (reste en transit)' : '>Envoyé', '>Reçu', '>Refusé', '>Reste en transit']}
        rows={idx.map(i => { const l = e.lines[i], x = expected(i) - vals[i].rec - vals[i].ref; return [<ArtLabel code={l.code} />, fmt(expected(i)), fmt(vals[i].rec), fmt(vals[i].ref), <span className={`font-bold ${x ? 'text-amber-700' : 'text-emerald-700'}`}>{fmt(Math.max(0, x))}</span>]; })} />
      {ecart && escale && <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">Pas de pièce à joindre. Les quantités reçues entrent en stock ; {fmt(left)} unité(s) restent « en transit à vérifier » sur cet envoi. À leur arrivée, saisissez une réception complémentaire sur ce même envoi.</div>}
      {needProof && (
        <Danger className="p-3 space-y-3">
          <div className="font-bold">Écart de réception : seules les quantités reçues en bon état entrent en stock. Le magasin central reçoit une alerte.</div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Cause"><Select value={cause} onChange={setCause} opts={['Colis manquant au débarquement (réserve signée)', 'Article endommagé pendant le transport', 'Erreur de comptage au départ TNR', 'Autre']} /></Field>
            <Field label="Pièce justificative (PV, réserve, photo)"><FileInput onChange={setFile} /></Field>
          </div>
        </Danger>
      )}
      <Foot cancel="Revenir au comptage" onCancel={() => openBlindReception(id, complement)}><Btn k="pri" on={finalize}>Étape 3 : valider la réception</Btn></Foot>
    </>
  );
}
function openBlindCompare(id, complement) {
  const e = ENVOIS.find(x => x.id === id), idx = blindIdx(e, complement), vals = e.tmp, escale = e.kind === 'ESCALE';
  const expected = i => complement ? transitLeft(e.lines[i]) : e.lines[i].qty;
  const ecart = idx.some(i => vals[i].rec !== expected(i) || vals[i].ref > 0);
  openModal(`Comparaison — ${e.id}`, ecart ? (escale ? 'Différence constatée : elle reste en transit à vérifier.' : 'Différence constatée : pièce justificative obligatoire.') : 'Quantités conformes.', () => <BlindCompare id={id} complement={complement} />);
}
// Le responsable reçoit le fichier de réception de l'escale (par e-mail par exemple) et l'enregistre pour son compte ; un écart est justifié par un PV
function RespReception({ id }) {
  const e = ENVOIS.find(x => x.id === id), idx = e.lines.map((l, i) => i).filter(i => transitLeft(e.lines[i]) > 0), b = useBlind(e, idx);
  const [v, bind] = useForm({ src: '', pv: '', pvFile: '' });
  const submit = () => {
    const vals = b.read(); if (!vals) return;
    for (const i of idx) if (vals[i].rec + vals[i].ref > transitLeft(e.lines[i])) return toast(`${A(e.lines[i].code).name} : la saisie dépasse la quantité attendue.`);
    const miss = idx.map(i => [i, transitLeft(e.lines[i]) - vals[i].rec - vals[i].ref]), ecart = miss.some(([, q]) => q) || idx.some(i => vals[i].ref);
    const pv = v.pv.trim();
    if (ecart && (!pv || !v.pvFile)) return toast("Écart constaté : numéro et fichier du PV d'écart obligatoires.");
    e.tmp = vals; e.tmpRefs = b.picks;
    finalizeBlind(e, idx, e.status === 'Partiellement reçu', null, false);
    if (ecart) { miss.forEach(([i, q]) => { if (q > 0) e.lines[i].lost = (e.lines[i].lost || 0) + q; }); e.pv = { num: pv, file: v.pvFile }; e.status = 'Reçu avec écart (PV)'; }
    e.receivedBy = `${me()} pour le compte de l'escale ${e.dest}`; e.respImport = v.src || '—';
    e.receptions[e.receptions.length - 1].by = e.receivedBy;
    done(`Réception de ${e.id} enregistrée pour le compte de ${e.dest}${ecart ? ` (écart clos par le PV ${pv})` : ''}.`);
  };
  return (
    <>
      {b.ui}
      <Table heads={['Article', 'Lot', '>Attendu', 'Qté reçue (bon état)', 'Qté refusée (abîmée)']} rows={idx.map(i => { const l = e.lines[i]; return [<ArtLabel code={l.code} />, l.lot || '—', fmt(transitLeft(l)), ...b.cells(i)]; })} />
      {b.pickers}
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Fichier reçu de l'escale"><FileInput onChange={bind('src').onChange} /></Field>
        <Field label="N° du PV d'écart (si écart)"><Input {...bind('pv')} /></Field>
        <Field label="PV signé (fichier)"><FileInput onChange={bind('pvFile').onChange} /></Field>
      </div>
      <Foot><Btn k="pri" on={submit}>Valider la réception</Btn></Foot>
    </>
  );
}
// transfert entre escales : l'escale source confirme la remise au fret (son stock diminue)
function confirmEscTransfer(id) {
  const e = ENVOIS.find(x => x.id === id), s0 = e.from;
  for (const l of e.lines) if (l.qty > avail(A(l.code), s0)) return toast(`${A(l.code).name} : ${avail(A(l.code), s0)} disponible(s) à ${s0}. Prévenez le magasin central.`);
  e.lines.forEach(l => { const a = A(l.code); if (l.lot) takeFromLot(a, s0, l.lot, l.rec, l.qty); else takeStock(a, s0, l.qty); logMove(e.id, `Transfert entre escales → ${e.dest} (en transit)`, l.code, s0, -l.qty); });
  e.status = 'En transit'; e.sentBy = me(); e.date = now();
  [e.dest, 'M1'].forEach(to => NOTIFS.unshift({ to, date: now(), text: `Transfert ${e.id} remis au fret par ${s0} (vol : ${e.flight}) : en transit vers ${e.dest}.` }));
  done(`${e.id} remis au fret : stock de ${s0} diminué, articles en transit vers ${e.dest}.`);
}
// le magasin central valide la réception saisie par l'escale destinataire
function validateEscRec(id) {
  const e = ENVOIS.find(x => x.id === id), p = e.pendingRec;
  e.tmp = p.vals; e.tmpRefs = p.refs; delete e.pendingRec;
  const msg = finalizeBlind(e, p.idx, p.complement, null, false);
  e.validatedRecBy = me();
  done(msg);
}
function openRespReception(id) {
  const e = ENVOIS.find(x => x.id === id);
  openModal(`Réception de ${e.id} pour le compte de l'escale ${e.dest}`, "Fichier de réception transmis par l'escale : importez-le (ou saisissez les quantités). En cas d'écart, un PV est obligatoire et l'écart est clos. Le circuit de réception de l'escale ne change pas.", () => <RespReception id={id} />);
}
