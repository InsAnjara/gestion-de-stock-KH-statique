// Tableau de bord magasin, stocks (TNR, prestataire, douane), stocks escales, espace escale.
import { useState } from 'react';
import { state, refresh, openModal, toast, done } from '../store';
import {
  TOMORROW, TODAY, ARTICLES, ENVOIS, REGISTRE, INVENTAIRES, OFFERS, DAS, BCS, REQ_PREST, DEM_ESC, URGENTS, RECOVERIES,
  SUGGESTED, LAST_COUNT, VALO_DATE, ESCALES, MOVEMENTS, SORTIES, ROULANT, ISO_3M
} from '../data/db';
import {
  A, STORE, fmt, sum, avail, cover, planZone, transitTo, me, isMag, isResp, isTNR, canAdmin, mga, parseFr, byArrival, frDate,
  computeAlerts, lineStatus, escSummary, escMin, escTarget, COUNT_MAX_DAYS, transitLeft, escLots, nextExpiry, recovOf, LOT_STORE
} from '../lib/helpers';
import { downloadSheet, readSheet, parseImport } from '../lib/files';
import { navigate } from '../lib/nav';
import {
  PageHead, Card, Table, Btn, Mini, Pill, Mono, ArtLabel, LinesTxt, KV, Kpi, Tabs, SearchBox, AlertList, Field, Select, H3, Foot, Check, ImportBar, Box, Danger, Note
} from '../components/ui';
import { openDaForm, openBc } from './achats';
import { openIsolateForm, openInvForm } from './controle';
import { openDemEsc, openEnvoi, openDemEscForm } from './envois';
import { openUrgentForm } from './urgences';
import { openSortieForm } from './sorties';
import { openPlanDetail } from './plan';
import { openEvent } from './calendrier';
import { isSerial, UnitsTable } from './roulant';
import { openEtatForm } from './supervision';

export const alertActs = () => ({ da: openDaForm, isolate: openIsolateForm, bc: openBc, sortie: openSortieForm, plan: id => openInvForm('', '', '', -1, id), plan_detail: openPlanDetail, event: openEvent });

// =========================================================================
// TABLEAU DE BORD (magasinier)
// =========================================================================
export function Dashboard() {
  const alerts = computeAlerts(alertActs());
  const open = ENVOIS.filter(e => ['Brouillon', 'En transit', 'Partiellement reçu'].includes(e.status));
  const valM1 = sum(ARTICLES, a => (a.stocks.M1 || 0) * a.pricePrev);
  const blockedTot = sum(ARTICLES, a => sum(Object.values(a.blocked), x => x));
  const m1 = sum(ARTICLES, a => avail(a, 'M1'));
  const lastInv = INVENTAIRES.find(i => i.status === 'Validé');
  const todo = [];
  const pendOff = OFFERS.filter(o => !o.archived && o.lines.some(l => lineStatus(l) === 'En attente')).length;
  if (pendOff) todo.push(['Offres fournisseurs', `${pendOff} offre(s) reçue(s) du service des achats à examiner`, 'achats']);
  const daAppr = DAS.filter(d => d.status === 'À approuver').length;
  if (daAppr && isResp()) todo.push(["Demande d'achat", `${daAppr} demande(s) à approuver`, 'achats']);
  const bcOpen = BCS.filter(b => ['Commandé', 'Attente remplacement'].includes(b.status)).sort((x, y) => parseFr(x.due) - parseFr(y.due));
  if (bcOpen.length) todo.push(['Réception', `${bcOpen.length} bon(s) de commande à recevoir • prochaine livraison prévue le ${bcOpen[0].due}`, 'reception']);
  const bcEmis = BCS.filter(b => b.status === 'Émis par le magasin').length;
  if (bcEmis) todo.push(['Achats', `${bcEmis} bon(s) de commande émis, en attente de passage de commande par le service des achats`, 'achats']);
  const dmp = REQ_PREST.filter(d => d.status === 'Nouvelle').length, envB = ENVOIS.filter(e => e.status === 'Brouillon').length;
  if (dmp || envB) todo.push(['Prestataire', `${dmp} demande(s) à traiter • ${envB} envoi(s) en brouillon à confirmer`, 'transfert_prest']);
  const des = DEM_ESC.filter(d => d.status === 'Non traitée').length;
  if (des) todo.push(['Escales', `${des} demande(s) de dotation non traitée(s)`, 'dotation_escale']);
  const urg = URGENTS.filter(u => u.status === 'Validé' && u.date === TODAY && !u.dem).length;
  if (urg) todo.push(['Complément urgent', `${urg} consommation(s) DOT KK du jour sans demande de ravitaillement`, 'urgences']);
  const rec = RECOVERIES.filter(r => r.date === TODAY && r.status === 'Saisie').length;
  if (rec) todo.push(['Récupérations', `${rec} récupération(s) du jour à affecter aux dotations du ${TOMORROW}`, 'recuperations']);
  if (SUGGESTED.length) todo.push(['Comptage suggéré', `${SUGGESTED.length} contrôle(s) après sortie proposé(s)`, 'inventaire']);
  return (
    <>
      <PageHead crumb="Stock › Tableau de bord" title={`Tableau de bord — ${me()}`} sub="Stock, transferts ouverts, blocages, alertes et dernière date de situation."
        actions={<Btn k="pri" on={() => openDaForm()}>+ Demande d'achat</Btn>} />
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <Kpi label="Disponible magasin central (M1)" val={fmt(m1)} sub="unités, toutes familles" view="stocks" />
        <Kpi label="Valeur du stock M1" val={fmt(Math.round(valM1 / 1000)) + ' k MGA'} sub={`PMP au ${VALO_DATE}`} view="stocks" />
        <Kpi label="Transferts ouverts" val={open.length} sub={`${open.filter(e => e.status !== 'Brouillon').length} en transit • ${open.filter(e => e.status === 'Brouillon').length} brouillon`} view="transfert_prest" color="text-blue-700" />
        <Kpi label="Blocages" val={fmt(blockedTot)} sub={`unités bloquées • ${REGISTRE.filter(r => r.status !== 'Exécuté').length} dossier(s) au registre`} view="perimes" color="text-amber-700" />
        <Kpi label="Alertes" val={alerts.length} sub={`${alerts.filter(a => a.lvl === 'red').length} critique(s)`} color="text-red-700" />
        <Kpi label="Dernière situation (comptage M1)" val={LAST_COUNT.M1.slice(0, 10)} sub={lastInv ? `${lastInv.type} • ${lastInv.id}` : ''} view="inventaire" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card title="À traiter aujourd'hui">
          {todo.length ? (
            <div className="divide-y divide-slate-100">
              {todo.map(([t, d, v]) => (
                <div key={t} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div><span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[10px] mr-2">{t}</span>{d}</div>
                  <Mini on={() => navigate(v)}>Ouvrir →</Mini>
                </div>
              ))}
            </div>
          ) : <div className="text-slate-400">Rien à traiter.</div>}
        </Card>
        <Card title={`Alertes (${alerts.length})`}><AlertList list={alerts} /></Card>
      </div>
    </>
  );
}

// =========================================================================
// STOCKS
// =========================================================================
export function Stocks() {
  const stores = state.role === 'prestataire' ? ['PREST_ESD', 'PREST_ROUL'] : isTNR() ? ['PREST_ESD', 'PREST_ROUL', 'M1'] : ['M1', 'PREST_ESD', 'PREST_ROUL', 'DOUANE'];
  if (!stores.includes(state.stockStore)) state.stockStore = stores[0];
  const s = state.stockStore, q = state.stockQ.toLowerCase();
  const list = ARTICLES.filter(a => a.active && (!q || (a.code + a.name + a.cat).toLowerCase().includes(q)) && (s === 'M1' || (a.stocks[s] || 0) > 0 || transitTo(a.code, s) > 0));
  const heads = ['Article', 'Unité', '>Enregistré', '>Bloqué', '>Disponible', '>En transit (entrant)', ...(s === 'M1' ? ['>Couverture'] : []), '>PMP (MGA)', '>Valeur (MGA)'];
  const rows = list.map(a => ({
    on: () => openStockDetail(a.code, s), c: [
      <><ArtLabel code={a.code} /><div className="text-[10px] text-slate-500">{a.cat}{a.perishable ? ' • Périssable' : ''}{a.reuse ? ' • Réutilisable' : ''}</div></>,
      a.unit, fmt(a.stocks[s] || 0), fmt(a.blocked[s] || 0),
      <span className={`font-bold ${s === 'PREST_ESD' && planZone(a) === 'sous' ? 'text-red-600' : 'text-slate-900'}`}>{fmt(avail(a, s))}</span>,
      fmt(transitTo(a.code, s)), ...(s === 'M1' ? [cover(a)] : []), fmt(a.pricePrev), fmt((a.stocks[s] || 0) * a.pricePrev)]
  }));
  return (
    <>
      <PageHead crumb="Stock › Solde des stocks (Stock Balance)" title={state.role === 'prestataire' ? 'Stocks ESD & magasin roulant' : 'Stocks — magasin central, prestataire et sous douane'}
        sub="Disponible = enregistré − bloqué. Le transit entrant reste séparé tant que la réception n'est pas confirmée. Cliquez une ligne pour voir les lots et les mouvements."
        actions={state.role === 'prestataire' && <Btn k="pri" on={() => openEtatForm('PREST_ROUL')}>Transmettre l'état du lundi</Btn>} />
      <div className="frappe-card p-3 flex flex-wrap items-center justify-between gap-2.5">
        <Tabs items={stores.map(k => [k, `${STORE(k).short} • ${fmt(sum(ARTICLES, a => avail(a, k)))}`])} active={s} onPick={k => { state.stockStore = k; refresh(); }} />
        <SearchBox k="stockQ" ph="Filtrer code ou article..." />
      </div>
      <div className="text-xs text-slate-500">{STORE(s).label} • Dernier comptage / état : <strong className="text-slate-800">{LAST_COUNT[s] || '—'}</strong> • Valeur du magasin : <strong className="text-slate-800">{mga(sum(list, a => (a.stocks[s] || 0) * a.pricePrev))}</strong> (prix moyen pondéré au {VALO_DATE})</div>
      <Table heads={heads} rows={rows} />
    </>
  );
}
export function openStockDetail(code, s) {
  const a = A(code);
  openModal(`${a.code} — ${a.name}`, STORE(s).label, () => {
    const mv = MOVEMENTS.filter(m => m.code === code && m.store === s);
    return (
      <>
        <KV pairs={[['Enregistré', fmt(a.stocks[s] || 0) + ' ' + a.unit], ['Bloqué', fmt(a.blocked[s] || 0)], ['Disponible', fmt(avail(a, s))], ['En transit (entrant)', fmt(transitTo(code, s))], ['Dernier comptage', LAST_COUNT[s] || '—'], ['Unité / carton', `${a.unit} • ${a.packQty}/carton`], ['Couverture (ESD)', cover(a)], ['PMP actuel', mga(a.price)], ['PMP au ' + VALO_DATE, mga(a.pricePrev)], ['Valeur', mga((a.stocks[s] || 0) * a.pricePrev)], ['Périssable', a.perishable ? 'Oui' : 'Non']]} />
        {s === 'M1' && <><H3>Lots</H3><Table heads={['Lot', "Date d'entrée", 'Date de péremption', '>Quantité']} rows={[...a.lots].sort(byArrival).map(l => [<Mono>{l.lot}</Mono>, l.arrival, frDate(l.expiry), fmt(l.qty)])} /></>}
        {LOT_STORE(s) && <>
          <H3>Lots du magasin (ordre de sortie : récupérés, puis péremption la plus proche)</H3>
          <Table heads={['Lot', "Date d'entrée", 'Date de péremption', 'État', '>Quantité']} empty="Aucun lot." rows={escLots(a, s).map(l => [<Mono>{l.lot}</Mono>, l.arrival, l.expiry ? frDate(l.expiry) : '—', <Pill>{l.rec ? 'Récupéré' : 'Normal'}</Pill>, fmt(l.qty)])} />
          {(a.lastIn || {})[s] && <div className="text-xs text-slate-600">Prix unitaire de la dernière entrée : <strong>{mga(a.lastIn[s].price)}</strong> (le {a.lastIn[s].date})</div>}
        </>}
        {isSerial(a) && <><H3>Unités (références)</H3><UnitsTable list={ROULANT.filter(u => u.code === code && u.store === s)} /></>}
        <H3>Mouvements expliquant le solde</H3>
        <Table heads={['Pièce', 'Date', 'Type', '>Qté', 'Auteur']} rows={mv.map(m => [<Mono>{m.doc}</Mono>, m.date, m.type, (m.qty > 0 ? '+' : '') + m.qty, m.by])} />
      </>
    );
  });
}

export function EscStockTable({ list }) {
  const one = list.length === 1;
  const heads = ['Article', 'Unité', ...list.flatMap(e => [`>${e} disponible`, `>${e} en transit`, ...(one ? ['>Bloqué', '>dont récupérés', 'Péremption la plus proche', '>Prix unitaire dernière entrée'] : [])])];
  const rows = ARTICLES.filter(a => a.active).map(a => {
    const cells = [<ArtLabel code={a.code} />, a.unit, ...list.flatMap(e => {
      const ne = nextExpiry(a, e), li = (a.lastIn || {})[e];
      const qty = <><span className={`font-bold ${escMin(a, e) && avail(a, e) < escMin(a, e) ? 'text-red-600' : 'text-blue-700'}`}>{fmt(avail(a, e))}</span><div className="text-[10px] text-slate-400">seuil {escMin(a, e) || '—'} • cible {escTarget(a, e) || '—'}</div></>;
      return [one ? qty : <button type="button" onClick={ev => { ev.stopPropagation(); openStockDetail(a.code, e); }} className="hover:underline" title="Lots et mouvements">{qty}</button>, fmt(transitTo(a.code, e)),
        ...(one ? [fmt(a.blocked[e] || 0), recovOf(a, e) ? <span className="font-bold text-violet-700">{fmt(recovOf(a, e))}</span> : '0', ne ? <span className={ne <= ISO_3M ? 'text-amber-700 font-bold' : ''}>{frDate(ne)}</span> : '—', li ? <>{fmt(li.price)} MGA<div className="text-[10px] text-slate-400">le {li.date}</div></> : '—'] : [])];
    })];
    return one ? { on: () => openStockDetail(a.code, list[0]), c: cells } : cells;
  });
  rows.push({ cls: 'bg-slate-50', c: [<strong>Dernier comptage / état</strong>, '', ...list.flatMap(e => [LAST_COUNT[e], '', ...(one ? ['', '', '', ''] : [])])] });
  return <><Table heads={heads} rows={rows} />{one && <Note>Cliquez une ligne : lots de l'escale avec leur date de péremption et mouvements de stock de l'article.</Note>}</>;
}

// Situation des escales : une ligne par escale, ou une ligne par escale pour un article
export function StocksEscales() {
  const t = state.escTab || 'escale';
  let body;
  if (t === 'escale') {
    let rows = ESCALES.map(escSummary).sort((x, y) => x.rank - y.rank || x.e.localeCompare(y.e));
    if (state.escAlertOnly) rows = rows.filter(r => r.rank < 2);
    body = (
      <>
        <Check checked={state.escAlertOnly} onChange={v => { state.escAlertOnly = v; refresh(); }}>Seulement les escales à surveiller (alerte ou comptage ancien)</Check>
        <Table heads={['Escale', '>Articles sous le seuil', '>En transit', '>Demandes en cours', 'Dernier comptage', 'État']} empty="Aucune escale à surveiller."
          rows={rows.map(r => ({
            on: () => openEscale(r.e), c: [
              <strong>{STORE(r.e).label}</strong>,
              <><span className={`font-bold ${r.low.length ? 'text-red-600' : 'text-slate-900'}`}>{r.low.length}</span>{r.low.length > 0 && <div className="text-[10px] text-slate-500 font-sans">{r.low.map(a => a.name).join(', ')}</div>}</>,
              <>{fmt(r.transit)} u<div className="text-[10px] text-slate-500 font-sans">{r.envs.length} envoi(s)</div></>,
              <>{r.dems.length}{r.dems.length > 0 && <div className="text-[10px] text-slate-500 font-sans">{r.dems.map(d => d.urgency.toLowerCase()).join(', ')}</div>}</>,
              <>{r.last}{r.days > COUNT_MAX_DAYS && <> <span className="text-[10px] text-amber-700">(il y a {Math.round(r.days)} j)</span></>}</>,
              <Pill>{r.etat}</Pill>]
          }))} />
      </>
    );
  } else {
    const code = state.escArt || ARTICLES.find(a => a.active && !a.reuse).code, a = A(code);
    const rows = ESCALES.map(e => { const d = avail(a, e), tr = transitTo(code, e), low = escMin(a, e) && d < escMin(a, e); return { e, d, tr, low, need: Math.max(0, escTarget(a, e) - d - tr) }; });
    body = (
      <>
        <div className="max-w-md text-xs"><Field label="Article"><Select value={code} onChange={v => { state.escArt = v; refresh(); }} opts={ARTICLES.filter(x => x.active).map(x => [x.code, `${x.code} — ${x.name}`])} /></Field></div>
        <Table heads={['Escale', '>Disponible', '>En transit', '>Seuil', '>Stock cible', '>Manque pour la cible', 'Dernier comptage']} rows={[
          ...rows.map(r => ({ on: () => openStockDetail(code, r.e), c: [<strong>{STORE(r.e).label}</strong>, <span className={`font-bold ${r.low ? 'text-red-600' : 'text-slate-900'}`}>{fmt(r.d)}</span>, fmt(r.tr), escMin(a, r.e) || '—', escTarget(a, r.e) || '—', <span className={`font-bold ${r.need ? 'text-amber-700' : 'text-emerald-700'}`}>{fmt(r.need)}</span>, LAST_COUNT[r.e] || '—'] })),
          { cls: 'bg-slate-50', c: [<strong>Total réseau escales</strong>, fmt(sum(rows, r => r.d)), fmt(sum(rows, r => r.tr)), '', '', fmt(sum(rows, r => r.need)), ''] }]} />
      </>
    );
  }
  return (
    <>
      <PageHead crumb="Stock › Solde des stocks escales (Stock Balance)" title="Situation des escales" sub="« Par escale » : une ligne par escale, les escales en alerte en premier ; cliquez une escale pour sa fiche complète. « Par article » : où en est un article dans tout le réseau."
        actions={canAdmin() && <Btn k="pri" on={openEscParams}>Paramètres : seuils & stocks cibles</Btn>} />
      <Tabs items={[['escale', 'Par escale'], ['article', 'Par article']]} active={t} onPick={k => { state.escTab = k; refresh(); }} />
      {body}
    </>
  );
}
function openEscale(e) {
  openModal(`Situation — ${STORE(e).label}`, `Dernier comptage / état : ${LAST_COUNT[e] || '—'}`, () => {
    const r = escSummary(e), urg = URGENTS.filter(u => u.escale === e).slice(0, 5);
    return (
      <>
        <KV pairs={[['État', <Pill>{r.etat}</Pill>], ['Articles sous le seuil', r.low.length], ['En transit', `${fmt(r.transit)} u (${r.envs.length} envoi(s))`], ['Demandes en cours', r.dems.length]]} />
        <H3>Stock de l'escale</H3><EscStockTable list={[e]} />
        <H3>Demandes de dotation en cours</H3>
        <Table heads={['Demande', 'Date', 'Urgence', 'Articles', '']} empty="Aucune demande en cours." rows={r.dems.map(d => [<Mono>{d.id}</Mono>, d.date, <Pill>{d.urgency}</Pill>, <LinesTxt lines={d.lines} />, isMag() ? <Mini on={() => openDemEsc(d.id)}>Traiter</Mini> : ''])} />
        <H3>Envois en transit ou partiellement reçus</H3>
        <Table heads={['Envoi', 'Date', 'Vol', '>Reste en transit', 'Statut']} empty="Aucun envoi en cours." rows={r.envs.map(x => ({ on: () => openEnvoi(x.id), c: [<Mono>{x.id}</Mono>, x.date, x.flight || '—', fmt(sum(x.lines, transitLeft)), <Pill>{x.status}</Pill>] }))} />
        <H3>Compléments urgents récents</H3>
        <Table heads={['N°', 'Date', 'Vol', 'Motif', 'Articles', 'Statut']} empty="Aucun complément urgent." rows={urg.map(u => [<Mono>{u.id}</Mono>, `${u.date} ${u.time}`, u.flight, u.motif, <LinesTxt lines={u.lines} />, <Pill>{u.status}</Pill>])} />
      </>
    );
  });
}
function EscParamsForm() {
  const arts = ARTICLES.filter(a => a.active);
  const [v, setV] = useState(() => Object.fromEntries(arts.flatMap(a => ESCALES.flatMap(e => ['min', 'target'].map(k => [`${a.code}_${e}_${k}`, a.esc[e][k]])))));
  const save = () => {
    for (const a of arts) for (const e of ESCALES) {
      const m = +v[`${a.code}_${e}_min`] || 0, t = +v[`${a.code}_${e}_target`] || 0;
      if (t && t < m) return toast(`${a.name} (${e}) : le stock cible doit être supérieur ou égal au seuil.`);
    }
    for (const a of arts) for (const e of ESCALES) a.esc[e] = { min: +v[`${a.code}_${e}_min`] || 0, target: +v[`${a.code}_${e}_target`] || 0 };
    done('Seuils et stocks cibles enregistrés.');
  };
  const [msg, setMsg] = useState(null);
  const template = () => downloadSheet('seuils_escales', [['Code', 'Désignation', ...ESCALES.flatMap(e => [e + ' seuil', e + ' cible'])], ...arts.map(a => [a.code, a.name, ...ESCALES.flatMap(e => [a.esc[e].min, a.esc[e].target])])]);
  const importFile = f => readSheet(f, rows => {
    const cols = ESCALES.flatMap(e => [[`${e}_min`, `${e.toLowerCase()} seuil`], [`${e}_target`, `${e.toLowerCase()} cible`]]);
    const { out, errors } = parseImport(rows, arts.map(a => a.code), cols); let n = 0; const nv = { ...v };
    arts.forEach(a => { const o = out[a.code]; if (!o) return; n++; ESCALES.forEach(e => ['min', 'target'].forEach(k => { if (o[`${e}_${k}`] != null) nv[`${a.code}_${e}_${k}`] = o[`${e}_${k}`]; })); });
    setV(nv); setMsg({ n, errors });
  });
  return (
    <>
      <ImportBar onTemplate={template} onFile={importFile} />
      {msg && (msg.errors.length ? <Danger className="p-2.5"><strong>{msg.n} article(s) importé(s)</strong> • {msg.errors.map((x, i) => <div key={i}>{x}</div>)} — vérifiez puis enregistrez.</Danger> : <Box className="bg-emerald-50 border-emerald-200 text-emerald-900"><strong>{msg.n} article(s) importé(s)</strong> — vérifiez puis enregistrez.</Box>)}
      <Table heads={['Article', ...ESCALES.flatMap(e => [`${e} seuil`, `${e} cible`])]} rows={arts.map(a => [<ArtLabel code={a.code} />,
        ...ESCALES.flatMap(e => ['min', 'target'].map(k => { const key = `${a.code}_${e}_${k}`; return <input type="number" min="0" value={v[key]} onChange={ev => setV(s => ({ ...s, [key]: ev.target.value }))} className="w-20 text-right frappe-input px-2 py-1" />; }))])} />
      <Foot><Btn k="pri" on={save}>Enregistrer les paramètres</Btn></Foot>
    </>
  );
}
const openEscParams = () => openModal('Seuils & stocks cibles par escale', "Le seuil déclenche l'alerte ; la demande préremplie vise le stock cible (quantité = cible − disponible − en transit).", () => <EscParamsForm />);

export function EscaleHome() {
  const e = state.escale;
  const lows = computeAlerts(alertActs()).filter(a => a.store === e);
  const pend = ENVOIS.filter(x => x.dest === e && x.status === 'En transit').length;
  const dem = DEM_ESC.filter(d => d.escale === e && d.status === 'Non traitée').length;
  const urg = URGENTS.filter(u => u.escale === e && u.status === 'Brouillon').length;
  return (
    <>
      <PageHead crumb="Escale › Espace escale" title={STORE(e).label} sub={`Dernier comptage / état : ${LAST_COUNT[e]}`}
        actions={<><Btn k="pri" on={() => openDemEscForm()}>+ Demande de dotation</Btn><Btn on={() => openSortieForm()}>+ Sortie de stock</Btn><Btn k="red" on={() => openUrgentForm()}>+ Rapport de complément urgent</Btn></>} />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Kpi label="Envois à réceptionner" val={pend} sub="en transit vers l'escale" view="receptions_dest" color="text-blue-700" />
        <Kpi label="Demandes de dotation" val={dem} sub="non traitées par TNR" view="dotation_escale" color="text-amber-700" />
        <Kpi label="Sorties à confirmer" val={SORTIES.filter(x => x.store === e && x.status === 'À exécuter').length} sub="« à sortir » notifiées" view="sorties" color="text-amber-700" />
        <Kpi label="Compléments urgents" val={urg} sub="rapport(s) DOT KK en brouillon" view="urgences" color="text-red-700" />
      </div>
      <Card title="Alertes stock de l'escale" extra={lows.length > 0 && <Mini on={() => openDemEscForm(true)}>Créer une demande de dotation</Mini>}><AlertList list={lows} /></Card>
      <Card title="Stock de l'escale"><EscStockTable list={[e]} /></Card>
    </>
  );
}
