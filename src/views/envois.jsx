// Envois (prestataire & escales), demandes, réceptions à l'aveugle, compléments urgents.
import { useState } from 'react';
import { state, openModal, closeModal, toast, done, tabOf, refresh } from '../store';
import {
  TODAY, TOMORROW, WEEK, DAY_NAMES, ENVOIS, REQ_PREST, DEM_ESC, FLIGHTS, ARTICLES, SUGGESTED, NOTIFS, URGENTS, URG_ALLOW, LAST_COUNT
} from '../data/db';
import {
  A, STORE, fmt, sum, avail, me, isMag, isResp, isTNR, parseFr, now, newId, addStock, logMove, firstLot, frDate,
  transitLeft, transitTo, escMin, escTarget, myStores, myFlight, flightLabel
} from '../lib/helpers';
import { downloadCsv, downloadSheet, readSheet, parseImport } from '../lib/files';
import {
  PageHead, Table, Btn, Mini, Pill, Mono, ArtLabel, LinesTxt, KV, VTabs, Tabs, Field, Input, Select, FileInput, Grid, Foot, Actions, H3, Box, Danger,
  Stepper, LineEditor, useLines, useForm, ART_QTY, ImportBar, INP, NUM_SM
} from '../components/ui';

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
function EnvoiForm({ ctx, init }) {
  const { kind } = ctx, { env, dest, motif } = init;
  const flights = FLIGHTS.filter(f => (f.date === TOMORROW || (f.date === TODAY && f.dep > '14:30')) && f.route === `TNR → ${dest}`).map(f => `${f.num} du ${f.date}`);
  const confirmStep = kind === 'PREST' && env && env.status === 'Brouillon';
  const cols = [{ k: 'code', type: 'art', span: 5, label: 'Article', lot: true }, { k: 'qty', span: 2, label: confirmStep || kind === 'ESCALE' ? 'Qté envoyée' : 'Qté prévue' }, { k: 'lot', type: 'lot', span: 4, label: 'Lot (entrée / péremption)' }];
  const [lines, setLines, read] = useLines(cols, init.lines);
  const fOpts = flights.length ? flights : ['À préciser par le fret'];
  const [flight, setFlight] = useState(fOpts[0]);
  const save = confirm => {
    const ls = read().filter(l => l.qty > 0);
    if (!ls.length) return toast('Ajoutez au moins un article.');
    if (confirm) for (const l of ls) { const a = A(l.code); if (l.qty > avail(a, 'M1')) return toast(`${a.name} : quantité supérieure au disponible M1 (${avail(a, 'M1')}). Vérifiez la situation.`); }
    let e = ctx.envId ? ENVOIS.find(x => x.id === ctx.envId) : null;
    if (!e) { e = { id: newId('ENV'), kind, dest, src: ctx.srcId || '', parent: ctx.parentId || '', date: now(), motif, lines: [] }; ENVOIS.unshift(e); }
    e.lines = ls.map(l => ({ code: l.code, qty: l.qty, lot: l.lot }));
    e.status = confirm ? 'En transit' : 'Brouillon';
    if (kind === 'ESCALE') e.flight = flight;
    if (ctx.srcId) { const d = (kind === 'PREST' ? REQ_PREST : DEM_ESC).find(x => x.id === ctx.srcId); d.status = 'Traitée'; d.env = e.id; }
    if (confirm) {
      e.date = now(); e.sentBy = me();
      ls.forEach(l => {
        const a = A(l.code); addStock(a, 'M1', -l.qty);
        const lt = a.lots.find(x => x.lot === l.lot); if (lt) lt.qty = Math.max(0, lt.qty - l.qty);
        logMove(e.id, `${e.kind === 'PREST' ? 'Livraison prestataire' : 'Dotation escale'} → ${STORE(e.dest).short} (en transit)`, l.code, 'M1', -l.qty);
        if (!SUGGESTED.some(s => s.code === l.code)) SUGGESTED.push({ code: l.code, store: 'M1', ref: e.id, date: TODAY });
      });
      NOTIFS.unshift(e.kind === 'ESCALE'
        ? { to: e.dest, date: now(), text: `${e.src ? 'Demande ' + e.src + ' traitée : ' : ''}envoi ${e.id} mis à bord du vol ${e.flight} (fret). Courriel automatique envoyé à l'escale.` }
        : { to: 'PREST', date: now(), text: `Envoi ${e.id} en transit vers ${STORE(e.dest).short} : réception à confirmer.` });
    }
    closeModal();
    if (confirm && e.kind === 'ESCALE') openBordereau(e.id);
    toast(confirm ? `${e.id} : articles en transit vers ${STORE(e.dest).short}. Suggestion : lancer un comptage « contrôle après sortie ».` : `${e.id} enregistré en brouillon.`);
  };
  return (
    <>
      <Stepper steps={kind === 'PREST' ? STEPS_PREST : STEPS_ESC} cur={kind === 'PREST' ? (confirmStep ? 2 : 1) : 2} />
      <Box>Formulaire prérempli depuis la demande, modifiable. {kind === 'PREST' ? (confirmStep ? 'Saisissez les quantités réellement remises et le lot : le stock M1 diminue et les articles passent en transit.' : 'Enregistrez le brouillon, puis confirmez les quantités réellement envoyées.') : "Après validation, le bordereau est généré pour le fret et l'escale est notifiée."}</Box>
      {kind === 'ESCALE' && <div className="grid sm:grid-cols-2 gap-3"><Field label="Vol de mise à bord (fret)"><Select value={flight} onChange={setFlight} opts={fOpts} /></Field></div>}
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot>{kind === 'PREST' && !env ? <Btn k="pri" on={() => save(false)}>Enregistrer en brouillon</Btn> : <Btn k="pri" on={() => save(true)}>{kind === 'PREST' ? 'Confirmer les quantités envoyées' : 'Valider & générer le bordereau'}</Btn>}</Foot>
    </>
  );
}
export function openEnvoiForm(ctx) {
  const init = envoiInit(ctx), { env } = init;
  openModal(env ? `Confirmer les quantités envoyées — ${env.id}` : ctx.kind === 'PREST' ? 'Nouvel envoi vers le prestataire' : "Bordereau d'envoi vers l'escale",
    `Magasin central TNR (M1) → ${STORE(init.dest).label} • ${init.motif}`, () => <EnvoiForm ctx={ctx} init={init} />);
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
  openModal(`Envoi ${e.id}`, `${e.kind === 'PREST' ? 'Livraison prestataire' : 'Dotation escale'} • Magasin central → ${STORE(e.dest).label}`, () => {
    const recv = e.lines.some(l => l.received !== undefined), children = ENVOIS.filter(x => x.parent === id);
    const showSent = isMag() || recv; // le destinataire ne voit pas les quantités tant qu'il n'a pas saisi sa réception
    const steps = e.kind === 'PREST' ? STEPS_PREST : STEPS_ESC;
    const cur = e.status === 'Brouillon' ? 1 : e.status === 'En transit' ? 3 : e.status === 'Partiellement reçu' ? 5 : steps.length + 1;
    return (
      <>
        <Stepper steps={steps} cur={cur} />
        <KV pairs={[['Statut', <Pill>{e.status}</Pill>], ['Date', e.date], ['Demande source', e.src || '—'], ['Remplacement de', e.parent || '—'], ['Remis par', e.status === 'Brouillon' ? '—' : e.sentBy || 'Rakoto J. (Magasinier)'], ['Reçu par', e.receivedBy || '—'], ['Vol (fret)', e.flight || '—'], ['Pièce justificative', e.justif || '—']]} />
        <H3>{recv ? 'Comparaison envoyé / reçu' : 'Articles'}</H3>
        <Table heads={['Article', 'Lot', ...(showSent ? ['>Envoyé'] : []), ...(recv ? ['>Reçu', '>Refusé', '>En transit à vérifier'] : [])]}
          rows={e.lines.map(l => [<ArtLabel code={l.code} />, l.lot || '—', ...(showSent ? [fmt(l.qty)] : []), ...(recv ? [fmt(l.received), fmt(l.refused), <span className={`font-bold ${transitLeft(l) ? 'text-amber-700' : 'text-emerald-700'}`}>{fmt(transitLeft(l))}</span>] : [])])} />
        {e.receptions && e.receptions.length > 0 && <><H3>Saisies de réception</H3><Table heads={['Le', 'Par', 'Type', 'Détail']} rows={e.receptions.map(r => [r.date, r.by, r.complement ? 'Réception complémentaire' : 'Réception', r.detail])} /></>}
        {children.length > 0 && <><H3>Livraisons de remplacement rattachées</H3><Table heads={['Envoi', 'Date', 'Statut']} rows={children.map(c => ({ on: () => openEnvoi(c.id), c: [<Mono>{c.id}</Mono>, c.date, <Pill>{c.status}</Pill>] }))} /></>}
        <Actions>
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
  <Table heads={['Envoi', 'Destination', 'Date', 'Origine', 'Articles', 'Statut', '']}
    rows={list.map(e => ({ on: () => openEnvoi(e.id), c: [<Mono>{e.id}</Mono>, STORE(e.dest).short, e.date, e.parent ? `Remplacement de ${e.parent}` : e.src || '—',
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

// ----- Programme des vols de l'escale (chaque escale ne voit que ses vols) -----
export function VolsEscale() {
  const e = state.escale, d = state.escVolDate || TODAY;
  const list = FLIGHTS.filter(f => f.date === d && myFlight(f));
  const open = f => parseFr(f.date) > parseFr(TODAY) || (f.date === TODAY && f.dep > '14:30');
  return (
    <>
      <PageHead crumb="Prestations à bord › Vol" title={`Programme des vols — escale ${e}`} sub={isTNR() ? "Vols au départ de TNR (programme reçu de l'API). Cliquez « Complément urgent » sur un vol pour faire une demande, validée par le responsable du magasin central." : "Vols qui desservent l'escale (programme reçu de l'API). Cliquez « Complément urgent » sur un vol pour enregistrer une sortie urgente sur le stock de l'escale."} />
      <div className="frappe-card p-3"><Tabs items={WEEK.map((w, i) => [w, `${DAY_NAMES[i]} ${w.slice(0, 5)}`])} active={d} onPick={k => { state.escVolDate = k; refresh(); }} /></div>
      <Table heads={['Vol', 'Trajet', 'Départ', 'Appareil', 'Service', '>Passagers', 'Compléments urgents', '']} empty="Aucun vol ce jour pour cette escale."
        rows={list.map(f => {
          const urg = URGENTS.filter(u => u.escale === e && (u.flightId === f.id || (u.flight.startsWith(f.num + ' ') && u.date === f.date)));
          return [<Mono>{f.num}</Mono>, f.route, f.dep, f.ac, f.service, f.pax,
            urg.length ? urg.map(u => <div key={u.id}><Mono>{u.id}</Mono> <Pill>{u.status}</Pill></div>) : <span className="text-slate-400">—</span>,
            open(f) ? <Btn k="red" on={() => openUrgentForm(f.id)}>Complément urgent</Btn> : <span className="text-[11px] text-slate-400">vol parti</span>];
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
    const cours = mine.filter(d => d.status === 'Non traitée'), hist = mine.filter(d => d.status !== 'Non traitée');
    return (
      <>
        <PageHead crumb="Stock › Demande de transfert (Material Request)" title={`Demandes de dotation — ${state.escale}`} sub="Suite à une alerte de stock de l'escale, le chef d'escale envoie une demande au magasin central."
          actions={<Btn k="pri" on={() => openDemEscForm()}>+ Nouvelle demande de dotation</Btn>} />
        <VTabs v={v} cur={t} items={[['cours', 'En attente du magasin central', cours.length], ['hist', 'Traitées', hist.length]]} />
        {demT(t === 'cours' ? cours : hist)}
      </>
    );
  }
  const t = tabOf(v, 'todo');
  const todo = DEM_ESC.filter(d => d.status === 'Non traitée').sort((a, b) => URG_RANK[a.urgency] - URG_RANK[b.urgency] || parseFr(a.date) - parseFr(b.date) || a.date.localeCompare(b.date));
  const envs = ENVOIS.filter(e => e.kind === 'ESCALE'), cours = envs.filter(e => ['Brouillon', 'En transit', 'Partiellement reçu'].includes(e.status)), hist = envs.filter(e => !cours.includes(e));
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
    </>
  ));
}
function DemEscForm({ fromAlerts }) {
  const e = state.escale, cols = ART_QTY();
  const pre = fromAlerts ? ARTICLES.filter(a => escMin(a, e) && avail(a, e) < escMin(a, e)).map(a => ({ code: a.code, qty: Math.max(0, escTarget(a, e) - avail(a, e) - transitTo(a.code, e)) })).filter(l => l.qty > 0) : [{}];
  const [v, bind] = useForm({ urg: 'Normale', motif: fromAlerts ? 'Alerte stock bas' : 'Dotation mensuelle' });
  const [lines, setLines, read] = useLines(cols, pre);
  const submit = () => {
    const ls = read().filter(l => l.qty > 0);
    if (!ls.length) return toast('Ajoutez au moins un article.');
    const d = { id: newId('DES'), escale: e, date: now(), urgency: v.urg, motif: v.motif, status: 'Non traitée', lines: ls };
    DEM_ESC.unshift(d); NOTIFS.unshift({ to: 'M1', date: now(), text: `Nouvelle demande de dotation ${d.id} (${d.escale}, urgence ${d.urgency}).` });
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
      <Foot><Btn k="pri" on={submit}>Envoyer la demande</Btn></Foot>
    </>
  );
}
export const openDemEscForm = fromAlerts => openModal(`Nouvelle demande de dotation — ${state.escale}`, 'Transmise au magasin central TNR.', () => <DemEscForm fromAlerts={fromAlerts} />);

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
function BlindCount({ id, complement }) {
  const e = ENVOIS.find(x => x.id === id), idx = blindIdx(e, complement);
  const [vals, setVals] = useState(() => Object.fromEntries(idx.map(i => [i, e.tmp && e.tmp[i] ? { rec: String(e.tmp[i].rec), ref: String(e.tmp[i].ref) } : { rec: '', ref: '0' }])));
  const [msg, setMsg] = useState(null);
  const setV = (i, k, x) => setVals(s => ({ ...s, [i]: { ...s[i], [k]: x } }));
  const template = () => downloadSheet(`reception_${id}`, [['Code', 'Désignation', 'Lot', 'Quantité reçue', 'Quantité refusée'], ...idx.map(i => { const l = e.lines[i]; return [l.code, A(l.code).name, l.lot || '', '', 0]; })]);
  const importFile = f => readSheet(f, rows => {
    const { out, errors } = parseImport(rows, idx.map(i => e.lines[i].code), [['rec', 'quantité reçue'], ['ref', 'quantité refusée']]);
    let n = 0; const nv = { ...vals };
    idx.forEach(i => { const o = out[e.lines[i].code]; if (!o) return; if (o.rec != null) { nv[i] = { ...nv[i], rec: String(o.rec) }; n++; } if (o.ref != null) nv[i] = { ...nv[i], ref: String(o.ref) }; });
    setVals(nv); setMsg({ n, errors });
  });
  const next = () => {
    const v = {};
    for (const i of idx) { const rec = parseInt(vals[i].rec); if (isNaN(rec)) return toast('Renseignez la quantité reçue pour chaque article (0 si rien reçu).'); v[i] = { rec, ref: parseInt(vals[i].ref) || 0 }; }
    const expected = i => complement ? transitLeft(e.lines[i]) : e.lines[i].qty;
    for (const i of idx) if (v[i].rec + v[i].ref > expected(i) && e.kind === 'ESCALE') return toast(`${A(e.lines[i].code).name} : la saisie dépasse la quantité attendue sur cet envoi.`);
    e.tmp = v;
    openBlindCompare(id, complement);
  };
  return (
    <>
      <Stepper steps={['Comptage', 'Comparaison', 'Validation']} cur={1} />
      <Box>{complement ? "Saisissez uniquement ce qui vient d'arriver pour compléter cet envoi." : 'Comptez les articles reçus et saisissez les quantités. Indiquez séparément les articles reçus abîmés (refusés).'}</Box>
      <ImportBar onTemplate={template} onFile={importFile} />
      {msg && (msg.errors.length
        ? <Danger className="p-2.5"><strong>{msg.n} ligne(s) importée(s)</strong> • {msg.errors.length} erreur(s) :{msg.errors.map((x, i) => <div key={i}>{x}</div>)}</Danger>
        : <Box className="bg-emerald-50 border-emerald-200 text-emerald-900"><strong>{msg.n} ligne(s) importée(s)</strong></Box>)}
      <Table heads={['Article', 'Lot', 'Qté reçue (bon état)', 'Qté refusée (abîmée)']} rows={idx.map(i => { const l = e.lines[i]; return [<ArtLabel code={l.code} />, l.lot || '—',
        <input type="number" min="0" value={vals[i].rec} onChange={ev => setV(i, 'rec', ev.target.value)} className={`${INP} font-semibold`} />,
        <input type="number" min="0" value={vals[i].ref} onChange={ev => setV(i, 'ref', ev.target.value)} className={INP} />]; })} />
      <Foot><Btn k="pri" on={next}>Étape suivante : comparaison</Btn></Foot>
    </>
  );
}
function openBlindReception(id, complement = false) {
  const e = ENVOIS.find(x => x.id === id);
  openModal(`${complement ? 'Réception complémentaire' : 'Réception'} de ${e.id}`, `${STORE(e.dest).label} • envoyé le ${e.date}`, () => <BlindCount id={id} complement={complement} />);
}
function BlindCompare({ id, complement }) {
  const e = ENVOIS.find(x => x.id === id), idx = blindIdx(e, complement), vals = e.tmp;
  const expected = i => complement ? transitLeft(e.lines[i]) : e.lines[i].qty;
  const ecart = idx.some(i => vals[i].rec !== expected(i) || vals[i].ref > 0), escale = e.kind === 'ESCALE', needProof = ecart && !escale;
  const left = sum(idx, i => Math.max(0, expected(i) - vals[i].rec - vals[i].ref));
  const [cause, setCause] = useState('Colis manquant au débarquement (réserve signée)');
  const [file, setFile] = useState('');
  const finalize = () => {
    if (needProof) { if (!file) return toast('Pièce justificative obligatoire en cas de différence.'); e.justif = file; e.cause = cause; }
    idx.forEach(i => { const l = e.lines[i], v = e.tmp[i]; l.received = (l.received || 0) + v.rec; l.refused = (l.refused || 0) + v.ref; if (v.rec) { addStock(A(l.code), e.dest, v.rec); logMove(e.id, `${complement ? 'Réception complémentaire' : 'Réception confirmée'} ${STORE(e.dest).short}`, l.code, e.dest, v.rec); } });
    (e.receptions = e.receptions || []).push({ date: now(), by: me(), complement, detail: idx.map(i => `${A(e.lines[i].code).name} +${e.tmp[i].rec}${e.tmp[i].ref ? ` (refusé ${e.tmp[i].ref})` : ''}`).join(', ') });
    delete e.tmp;
    const lft = sum(e.lines, transitLeft), refused = sum(e.lines, l => l.refused || 0);
    if (e.kind === 'PREST') e.status = needProof ? 'Écart justifié' : 'Reçu conforme';
    else e.status = lft ? 'Partiellement reçu' : complement ? 'Reçu (complété)' : refused ? 'Reçu avec refus' : 'Reçu conforme';
    e.receivedBy = me(); e.receivedAt = now();
    LAST_COUNT[e.dest] = `${TODAY} (réception ${e.id})`;
    NOTIFS.unshift({ to: 'M1', date: now(), text: e.kind === 'PREST' ? (needProof ? `ALERTE : écart à la réception de ${e.id} (${STORE(e.dest).short}) — ${e.cause}, justificatif ${e.justif}.` : `Transfert ${e.id} réceptionné conforme par ${STORE(e.dest).short}.`)
      : lft ? `Réception partielle de ${e.id} par ${e.dest} : ${lft} unité(s) en transit à vérifier.` : `Envoi ${e.id} entièrement reçu par ${e.dest}${complement ? ' (après réception complémentaire)' : ''}.` });
    done(e.kind === 'PREST' ? (needProof ? 'Réception enregistrée avec écart justifié. Le magasin central est alerté.' : `Réception conforme : transfert ${e.id} réussi.`)
      : lft ? `Réception enregistrée : ${lft} unité(s) restent en transit à vérifier sur ${e.id}.` : `Envoi ${e.id} entièrement reçu.`);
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

// =========================================================================
// COMPLÉMENTS URGENTS
// =========================================================================
export function Urgences() {
  const local = state.role === 'escale' && !isTNR();
  const list = URGENTS.filter(u => state.role !== 'escale' || u.escale === state.escale);
  const sub = local ? "Le complément urgent d'une escale est servi sur son propre stock : enregistrez la sortie avec le vol, le motif, l'heure et la personne qui l'autorise. Aucun article ne vient de Tananarive."
    : isTNR() ? 'Escale TNR : la demande multi-articles est validée par le responsable du magasin central. Chaque ligne est servie par le magasin du prestataire et/ou le magasin central (transfert vers le prestataire).'
    : 'Escales NOS, DIE, TMM : sorties urgentes sur leur propre stock (information). Escale TNR : demandes à valider par le responsable, servies par le prestataire et/ou le magasin central.';
  return (
    <>
      <PageHead crumb="Prestations à bord › Complément urgent" title={local ? `Compléments urgents — escale ${state.escale}` : 'Compléments urgents'} sub={sub}
        actions={<><Btn on={exportUrgents}>Exporter</Btn>{state.role === 'escale' && <Btn k="red" on={() => openUrgentForm()}>{local ? "+ Sortie urgente sur le stock de l'escale" : '+ Demande de complément urgent'}</Btn>}</>} />
      <Table heads={['N°', 'Type', 'Escale', 'Vol', 'Heure', 'Motif', 'Articles', 'Statut', '']}
        rows={list.map(u => ({ on: () => openUrgent(u.id), c: [<Mono>{u.id}</Mono>, u.type === 'LOCAL' ? 'Sortie sur stock escale' : 'Demande TNR', u.escale, u.flight, u.time, u.motif, <LinesTxt lines={u.lines} />, <Pill>{u.status}</Pill>,
          isResp() && u.type === 'TNR' && u.status === 'En attente' ? <Mini on={() => openUrgent(u.id)}>Examiner</Mini> : ''] }))} />
    </>
  );
}
function exportUrgents() {
  const rows = [['N°', 'Escale', 'Vol', 'Heure', 'Motif', 'Article', 'Quantité', 'Statut']];
  URGENTS.filter(u => state.role !== 'escale' || u.escale === state.escale).forEach(u => u.lines.forEach(l => rows.push([u.id, u.escale, u.flight, u.time, u.motif, A(l.code).name, l.qty, u.status])));
  downloadCsv('complements_urgents.csv', rows);
}
function UrgentForm({ fid }) {
  const e = state.escale, local = !isTNR(), pick = fid ? FLIGHTS.find(f => f.id === fid) : null;
  const fl = FLIGHTS.filter(f => f.date === (pick ? pick.date : TODAY) && myFlight(f)).map(f => [f.id, flightLabel(f)]);
  const codes = ARTICLES.filter(a => a.active && !a.reuse && (!local || avail(a, e) > 0)).map(a => a.code);
  const cols = [{ k: 'code', type: 'art', span: 8, label: local ? `Article (disponible ${e})` : 'Article', codes }, { k: 'qty', span: 3, label: 'Quantité' }];
  const [v, bind] = useForm({ vol: pick ? pick.id : (fl[0] || [''])[0], motif: 'Surbooking', time: '14:30', auth: `Chef d'escale ${e}` });
  const [lines, setLines, read] = useLines(cols, [{}]);
  const submit = () => {
    const ls = read().filter(l => l.qty > 0);
    if (!ls.length) return toast('Ajoutez au moins un article.');
    if (local) {
      for (const l of ls) if (l.qty > avail(A(l.code), e)) return toast(`${A(l.code).name} : quantité supérieure au disponible de l'escale (${avail(A(l.code), e)}).`);
      if (!v.auth.trim()) return toast('Indiquez la personne qui autorise la sortie.');
    }
    const f = FLIGHTS.find(x => x.id === v.vol);
    const u = { id: newId('URG'), type: local ? 'LOCAL' : 'TNR', escale: e, flight: flightLabel(f), flightId: v.vol, date: f.date, time: local ? v.time : '14:30', by: me(), authBy: local ? v.auth : '', motif: v.motif, status: local ? 'Sortie effectuée' : 'En attente', lines: ls };
    URGENTS.unshift(u);
    if (local) {
      ls.forEach(l => { addStock(A(l.code), e, -l.qty); logMove(u.id, `Sortie urgente ${u.flight}`, l.code, e, -l.qty); });
      NOTIFS.unshift({ to: 'M1', date: now(), text: `Information : sortie urgente ${u.id} sur le stock de ${e} (${u.motif}).` });
      const low = ls.filter(l => escMin(A(l.code), e) && avail(A(l.code), e) < escMin(A(l.code), e));
      return done(`${u.id} : sortie enregistrée sur le stock ${e}.${low.length ? " Seuil atteint : créez une demande de dotation depuis l'alerte." : ''}`);
    }
    NOTIFS.unshift({ to: 'M1', date: now(), text: `Complément urgent ${u.id} (escale TNR) à valider.` });
    done(`${u.id} transmis au responsable du magasin central.`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Vol concerné"><Select {...bind('vol')} opts={fl} /></Field>
        <Field label="Motif"><Select {...bind('motif')} opts={['Surbooking', 'Ajout de passagers dernière minute', 'Retard / correspondance', "Changement d'appareil", 'Autre']} /></Field>
        {local && <><Field label="Heure de la sortie"><Input {...bind('time')} /></Field><Field label="Autorisée par"><Input {...bind('auth')} /></Field></>}
      </div>
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot><Btn k="red" on={submit}>{local ? 'Enregistrer la sortie urgente' : 'Transmettre au magasin central'}</Btn></Foot>
    </>
  );
}
export function openUrgentForm(fid) {
  const e = state.escale, local = !isTNR();
  openModal(local ? `Sortie urgente — stock de l'escale ${e}` : 'Demande de complément urgent — escale TNR', local ? "Servie directement sur le stock de l'escale. Le stock diminue à l'enregistrement." : 'Transmise immédiatement au responsable du magasin central pour validation.', () => <UrgentForm fid={fid} />);
}
function UrgentDetail({ id }) {
  const u = URGENTS.find(x => x.id === id), resp = isResp() && u.type === 'TNR' && u.status === 'En attente';
  const [split, setSplit] = useState(() => u.lines.map(l => { const esd = Math.min(l.qty, Math.max(0, avail(A(l.code), 'PREST_ESD'))); return { esd, m1: l.qty - esd }; }));
  const [v, bind] = useForm({ hors: 'Non', accord: '' });
  const setS = (i, k, x) => setSplit(s => s.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const head = <KV pairs={[['Type', u.type === 'LOCAL' ? `Sortie sur stock ${u.escale}` : 'Demande escale TNR'], ['Émetteur', u.by], ['Motif', u.motif], ['Statut', <Pill>{u.status}</Pill>], ['Vol', u.flight], ['Heure', u.time], [u.type === 'LOCAL' ? 'Autorisée par' : 'Validé par', u.authBy || u.validatedBy || '—'], ['Hors horaires', u.hors || 'Non']]} />;
  if (u.type === 'LOCAL') return <>{head}<Table heads={['Article', '>Quantité sortie', `>Disponible ${u.escale} (après)`]} rows={u.lines.map(l => [<ArtLabel code={l.code} />, fmt(l.qty), fmt(avail(A(l.code), u.escale))])} /></>;
  const decide = ok => {
    if (!ok) { u.status = 'Refusée'; u.validatedBy = me(); return done(`${u.id} refusé.`); }
    if (v.hors === 'Oui' && !v.accord.trim()) return toast("Ouverture hors horaires : l'accord préalable du responsable des prestations à bord est requis.");
    const sp = u.lines.map((l, i) => ({ l, esd: +split[i].esd || 0, m1: +split[i].m1 || 0 }));
    for (const x of sp) {
      const a = A(x.l.code);
      if (x.esd + x.m1 !== x.l.qty) return toast(`${a.name} : ESD + M1 doit égaler la quantité demandée (${x.l.qty}).`);
      if (x.esd > avail(a, 'PREST_ESD')) return toast(`${a.name} : stock ESD insuffisant (${avail(a, 'PREST_ESD')}).`);
      if (x.m1 > avail(a, 'M1')) return toast(`${a.name} : stock M1 insuffisant (${avail(a, 'M1')}).`);
    }
    u.status = 'Validée'; u.validatedBy = me(); u.hors = v.hors === 'Oui' ? `Oui — accord ${v.accord}` : 'Non';
    sp.forEach(x => { x.l.fromEsd = x.esd; x.l.fromM1 = x.m1; const k = `${u.date}|${x.l.code}`; URG_ALLOW[k] = (URG_ALLOW[k] || 0) + x.l.qty; });
    const gaps = sp.filter(x => x.m1 > 0).map(x => ({ code: x.l.code, qty: x.m1, lot: firstLot(x.l.code) }));
    let msg = `${u.id} validé : quantités autorisées au-delà de l'estimation du jour.`;
    if (gaps.length) {
      const env = { id: newId('ENV'), kind: 'PREST', dest: 'PREST_ESD', src: u.id, parent: '', date: now(), status: 'En transit', motif: `Complément urgent ${u.id}`, sentBy: me(), lines: gaps };
      ENVOIS.unshift(env);
      gaps.forEach(g => { const a = A(g.code); addStock(a, 'M1', -g.qty); const lt = a.lots.find(x => x.lot === g.lot); if (lt) lt.qty = Math.max(0, lt.qty - g.qty); logMove(env.id, 'Transfert urgent → ESD (en transit)', g.code, 'M1', -g.qty); });
      NOTIFS.unshift({ to: 'PREST', date: now(), text: `Transfert urgent ${env.id} en transit vers ESD (${u.id}).` });
      msg += ` Part servie par le magasin central : transfert ${env.id} vers le prestataire.`;
    }
    NOTIFS.unshift({ to: 'TNR', date: now(), text: `Complément urgent ${u.id} validé.` });
    done(msg);
  };
  return (
    <>
      {head}
      <Table heads={['Article', '>Demandé', '>Disponible ESD', '>Disponible M1', '>Servi par ESD', '>Servi par M1 (transfert → ESD)']}
        rows={u.lines.map((l, i) => { const a = A(l.code); return [<ArtLabel code={l.code} />, fmt(l.qty), fmt(avail(a, 'PREST_ESD')), fmt(avail(a, 'M1')),
          resp ? <input type="number" min="0" value={split[i].esd} onChange={e => setS(i, 'esd', e.target.value)} className={NUM_SM} /> : fmt(l.fromEsd ?? '—'),
          resp ? <input type="number" min="0" value={split[i].m1} onChange={e => setS(i, 'm1', e.target.value)} className={NUM_SM} /> : fmt(l.fromM1 ?? '—')]; })} />
      {resp && <>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Ouverture du magasin hors horaires ?"><Select {...bind('hors')} opts={['Non', 'Oui']} /></Field>
          <Field label="Si oui : accord préalable du responsable des prestations à bord (nom)"><Input {...bind('accord')} /></Field>
        </div>
        <Actions><Btn k="red" on={() => decide(false)}>Refuser</Btn><Btn k="ok" on={() => decide(true)}>Valider l'urgence</Btn></Actions>
      </>}
    </>
  );
}
export function openUrgent(id) {
  const u = URGENTS.find(x => x.id === id);
  openModal(`Complément urgent ${u.id}`, u.type === 'LOCAL' ? `${u.escale} • ${u.flight}` : `Escale TNR • ${u.flight} • ${u.time}`, () => <UrgentDetail id={id} />);
}
