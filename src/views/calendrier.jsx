// v6.0 — Calendrier des événements : comptages + événements planifiés + événements calculés
// (achats prévus, transferts, réceptions, inventaire annuel, péremptions, relances) & situation du stock à une date.
import { useState } from 'react';
import { state, openModal, toast, done, tabOf, refresh } from '../store';
import {
  TODAY, TOMORROW, DAY_NAMES, ESCALES, ARTICLES, MOVEMENTS, NOTIFS, COUNT_PLAN, PLAN_TYPES, REPEATS, REMINDERS, MOIS, frToDate, addSeries,
  BCS, ENVOIS, DAS, ISO_3M, ISO_TODAY, EVENTS, EV_KINDS, EV_TYPES, EV_REM
} from '../data/db';
import { A, P, STORE, fmt, sum, me, nowT, can, now, parseFr, addDays, frDate, transitTo, planStatus, canLaunch, avail, openDaFor, PLAN_STORE, calStores, canEv, bellKey } from '../lib/helpers';
import { downloadSheet } from '../lib/files';
import { PageHead, Card, Table, Btn, Mini, Pill, ArtLabel, KV, VTabs, Field, Input, Select, Static, Foot, Actions, Check, useForm } from '../components/ui';
import { openInvForm, openInventory } from './controle';
import { openDa, openBc } from './achats';
import { openEnvoi } from './envois';
import { openArticle } from './articles';
import { openStockDetail } from './stock';
import { openPlanDetail } from './plan';

const STORES = () => ['M1', 'PREST_ESD', 'PREST_ROUL', 'DOUANE', ...ESCALES];
const launch = id => openInvForm('', '', '', -1, id);
function calNav(d) { let m = (state.calM ?? 11) + d, y = state.calY ?? 2026; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } state.calM = m; state.calY = y; refresh(); }
const evKind = t => /achat/i.test(t) ? "Demande d'achat" : /Transfert/.test(t) ? 'Transfert' : /Réception/.test(t) ? 'Réception' : 'Autre';
let EVT_SEQ = 3;

function calEvents() {
  const st = calStores(), out = [], t0 = frToDate(TODAY);
  COUNT_PLAN.forEach(p => out.push({ date: p.date, time: '', kind: p.type === 'Inventaire annuel de clôture' ? 'Inventaire annuel' : 'Comptage', store: p.store, label: `${p.type} — ${STORE(p.store).short}`, status: planStatus(p), on: () => openPlan(p.id) }));
  COUNT_PLAN.filter(p => p.type === 'Inventaire annuel de clôture' && p.status === 'Planifié').forEach(p => [[1, 'Phase 2 : sorties anticipées'], [2, 'Phase 3 : gel du M1 et comptage du service financier']].forEach(([k, l]) => out.push({ date: addDays(p.date, k), time: '', kind: 'Inventaire annuel', store: p.store, label: `Inventaire annuel — ${l}`, status: 'Planifié', on: () => openPlan(p.id) })));
  EVENTS.forEach(e => out.push({ date: e.date, time: e.time, kind: evKind(e.type), store: e.store, label: e.title, status: e.done ? 'Réalisé' : frToDate(e.date) < t0 ? 'En retard' : 'Planifié', on: () => openEvent(e.id), ev: e }));
  // demandes d'achat prévues : date à laquelle la couverture atteint le point de commande (ESD)
  ARTICLES.filter(a => a.active && !a.reuse && a.avgDaily > 0 && a.cmdPoint).forEach(a => { const days = Math.floor((avail(a, PLAN_STORE) - a.cmdPoint) / a.avgDaily);
    if (days <= 90) out.push({ date: addDays(TODAY, Math.max(0, days)), time: '', kind: "Demande d'achat", store: PLAN_STORE, label: `DA prévue — ${a.name} (point de commande ${days <= 0 ? 'atteint' : 'dans ' + days + ' j'})`, status: openDaFor(a.code).length ? 'Lancé' : 'Prévu', on: () => openPlanDetail(a.code) }); });
  BCS.filter(b => ['Commandé', 'Attente remplacement'].includes(b.status) && b.due).forEach(b => out.push({ date: b.due, time: '', kind: 'Réception', store: 'M1', label: `Réception fournisseur ${b.id} (${P(b.supplier).name})`, status: frToDate(b.due) < t0 ? 'En retard' : 'Prévu', on: () => openBc(b.id) }));
  ENVOIS.filter(e => ['En transit', 'Partiellement reçu', 'À préparer (escale source)', 'Brouillon'].includes(e.status)).forEach(e => { const d = e.date.slice(0, 10);
    out.push({ date: d, time: e.date.slice(11, 16), kind: 'Transfert', store: e.from || 'M1', label: `${e.id} ${STORE(e.from || 'M1').short} → ${STORE(e.dest).short} (${e.status})`, status: e.status, on: () => openEnvoi(e.id) });
    if (e.status !== 'Brouillon') out.push({ date: d === TODAY ? TOMORROW : addDays(d, 1), time: '', kind: 'Réception', store: e.dest, label: `Réception ${e.kind === 'PREST' ? 'prestataire' : 'escale'} attendue — ${e.id}`, status: 'Prévu', on: () => openEnvoi(e.id) }); });
  ARTICLES.forEach(a => { a.lots.filter(l => l.expiry && l.qty > 0 && l.expiry <= ISO_3M).forEach(l => out.push({ date: frDate(l.expiry), time: '', kind: 'Péremption', store: 'M1', label: `Péremption ${a.name} — lot ${l.lot} (${fmt(l.qty)})`, status: l.expiry < ISO_TODAY ? 'En retard' : 'Prévu', on: () => openArticle(a.code) }));
    Object.entries(a.elots || {}).forEach(([s, L]) => L.filter(l => l.expiry && l.qty > 0 && l.expiry <= ISO_3M).forEach(l => out.push({ date: frDate(l.expiry), time: '', kind: 'Péremption', store: s, label: `Péremption ${a.name} — lot ${l.lot} (${fmt(l.qty)}, ${STORE(s).short})`, status: l.expiry < ISO_TODAY ? 'En retard' : 'Prévu', on: () => openStockDetail(a.code, s) }))); });
  DAS.filter(d => d.status === 'Transmise' && d.wanted && frToDate(d.wanted) < t0).forEach(d => out.push({ date: TODAY, time: '', kind: 'Relance achats', store: 'M1', label: `Relancer les achats : ${d.id} requise le ${d.wanted}`, status: 'À faire', on: () => openDa(d.id) }));
  return out.filter(e => st.includes(e.store));
}

export function Calendrier() {
  const isMine = ['escale', 'prestataire'].includes(state.role);
  const head = actions => <PageHead crumb="Stock › Planification" title="Calendrier des événements" sub="Comptages, inventaire annuel (3 phases), demandes d'achat prévues (la couverture atteint le point de commande), transferts, réceptions (fournisseur, prestataire, escale), péremptions de moins de 3 mois et relances des achats. Les événements planifiés peuvent envoyer un rappel (notification). Chaque escale et le prestataire voient leur propre calendrier." actions={actions} />;
  if (!can('cal_view') && !isMine) return <>{head()}<Card title="Accès"><div className="text-slate-500">Calendrier non visible pour votre rôle (droit « Voir le calendrier » dans Comptes, rôles & droits).</div></Card></>;
  const t = tabOf('calendrier', 'mois'), y = state.calY ?? 2026, m = state.calM ?? 11, F = state.calF || (state.calF = { store: '', type: '', status: '' });
  const all = calEvents(), ok = e => (!F.store || e.store === F.store) && (!F.type || e.kind === F.type) && (!F.status || e.status === F.status);
  const inMonth = e => { const d = frToDate(e.date); return d.getMonth() === m && d.getFullYear() === y; };
  const list = all.filter(e => ok(e) && inMonth(e)).sort((a, b) => frToDate(a.date) - frToDate(b.date) || (a.time || '99').localeCompare(b.time || '99'));
  const setF = (k, x) => { F[k] = x; refresh(); }, stores = calStores();
  const tag = e => <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${EV_KINDS[e.kind]}`}>{e.kind}</span>;
  const bar = (
    <>
      <div className="frappe-card p-3 flex flex-wrap items-center gap-2 text-xs">
        <Mini on={() => calNav(-1)}>‹</Mini>
        <div className="w-36"><Select value={String(m)} onChange={x => { state.calM = +x; refresh(); }} opts={MOIS.map((x, i) => [String(i), x])} /></div>
        <div className="w-24"><Select value={String(y)} onChange={x => { state.calY = +x; refresh(); }} opts={['2026', '2027', '2028']} /></div>
        <Mini on={() => calNav(1)}>›</Mini><Mini on={() => { state.calM = 11; state.calY = 2026; refresh(); }}>Aujourd'hui</Mini>
        <span className="mx-2 h-6 w-px bg-slate-200" />
        {stores.length > 1 && <div className="w-36"><Select value={F.store} onChange={x => setF('store', x)} opts={[['', 'Tous les magasins'], ...stores.map(k => [k, STORE(k).short])]} /></div>}
        <div className="w-48"><Select value={F.type} onChange={x => setF('type', x)} opts={[['', 'Tous les événements'], ...Object.keys(EV_KINDS)]} /></div>
        <div className="w-36"><Select value={F.status} onChange={x => setF('status', x)} opts={[['', 'Tous les statuts'], 'Planifié', 'Prévu', 'En retard', 'Lancé', 'Réalisé', 'À faire']} /></div>
      </div>
      <div className="flex flex-wrap gap-1.5 text-[10px]">{Object.entries(EV_KINDS).map(([k, c]) => <span key={k} className={`px-1.5 py-0.5 rounded font-semibold ${c}`}>{k}</span>)}</div>
    </>
  );
  let body;
  if (t === 'liste') body = <Table heads={['Date', 'Heure', 'Événement', 'Magasin', 'Libellé', 'Statut']} empty={`Aucun événement en ${MOIS[m].toLowerCase()} ${y}.`}
    rows={list.map(e => ({ on: e.on, c: [e.date, e.time || '—', tag(e), STORE(e.store).short, e.label, <Pill>{e.status}</Pill>] }))} />;
  else {
    const off = (new Date(y, m, 1).getDay() + 6) % 7, nd = new Date(y, m + 1, 0).getDate(), cells = [];
    for (let i = 0; i < off; i++) cells.push(<div key={'e' + i} />);
    for (let d = 1; d <= nd; d++) {
      const ds = `${String(d).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}/${y}`, es = list.filter(e => e.date === ds);
      cells.push(
        <div key={ds} className={`min-h-[80px] p-1.5 rounded-lg border ${ds === TODAY ? 'border-slate-900' : 'border-slate-200'} bg-white`}>
          <div className="text-[10px] font-bold text-slate-500">{d}</div>
          {es.slice(0, 4).map((e, i) => <button key={i} type="button" onClick={e.on} title={e.label} className={`block w-full text-left mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold truncate ${EV_KINDS[e.kind]} ${e.status === 'En retard' ? 'ring-1 ring-red-500' : ''}`}>{e.time ? e.time + ' ' : ''}{e.label}</button>)}
          {es.length > 4 && <button type="button" onClick={() => { F.type = ''; state.tab.calendrier = 'liste'; refresh(); }} className="mt-1 text-[10px] text-slate-500 hover:underline">+ {es.length - 4} autre(s)</button>}
        </div>
      );
    }
    body = <Card title={`${MOIS[m]} ${y}`}><div className="grid grid-cols-7 gap-1.5 text-xs">{DAY_NAMES.map(x => <div key={x} className="text-[10px] font-semibold text-slate-500 text-center">{x}</div>)}{cells}</div></Card>;
  }
  return (
    <>
      {head(<>{can('cal_edit') && <Btn on={() => openPlanForm()}>+ Planifier un comptage</Btn>}{stores.some(canEv) && <Btn k="pri" on={() => openEventForm()}>+ Planifier un événement</Btn>}</>)}
      {bar}
      <VTabs v="calendrier" cur={t} items={[['mois', 'Vue du mois'], ['liste', 'Liste du mois', list.length]]} />
      {body}
    </>
  );
}

const AUD = () => [['M1', 'Magasin central'], ['PREST', 'Prestataire'], ['PAB', 'Service PAB'], ['ACHATS', 'Service des achats'], ...ESCALES.map(x => [x, `Escale ${x}`])];
function EventForm({ e }) {
  const stores = calStores().filter(canEv);
  const [v, bind] = useForm(e ? { type: e.type, store: e.store, date: e.date, time: e.time, title: e.title, rem: e.reminder } : { type: EV_TYPES[0], store: stores[0], date: addDays(TODAY, 2), time: '09:00', title: '', rem: 'J-1' });
  const [aud, setAud] = useState(() => (e ? e.notify : bellKey()).split(',').filter(Boolean));
  const save = () => {
    const title = v.title.trim(), notify = aud.join(',');
    if (!DATE_RE.test(v.date) || !/^\d{2}:\d{2}$/.test(v.time)) return toast('Date JJ/MM/AAAA et heure HH:MM.');
    if (!title) return toast('Saisissez un libellé.');
    const o = { type: v.type, store: v.store, date: v.date, time: v.time, title, reminder: v.rem, notify, by: me() };
    if (e) Object.assign(e, o); else EVENTS.push({ id: `EVT-2026-${String(EVT_SEQ++).padStart(3, '0')}`, ...o });
    aud.forEach(to => NOTIFS.unshift({ to, date: nowT(), text: `Événement planifié le ${v.date} à ${v.time} (${STORE(o.store).short}) : ${title}${o.reminder !== 'Aucun' ? ` — rappel ${o.reminder.toLowerCase()}` : ''}.` }));
    done(e ? 'Événement modifié.' : 'Événement planifié : les destinataires sont notifiés.');
  };
  const del = () => { EVENTS.splice(EVENTS.indexOf(e), 1); done('Événement supprimé.'); };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Type"><Select {...bind('type')} opts={EV_TYPES} /></Field>
        <Field label="Magasin"><Select {...bind('store')} opts={stores.map(k => [k, STORE(k).label])} /></Field>
        <Field label="Date"><Input {...bind('date')} /></Field>
        <Field label="Heure"><Input {...bind('time')} /></Field>
        <Field label="Libellé"><Input {...bind('title')} /></Field>
        <Field label="Rappel"><Select {...bind('rem')} opts={EV_REM} /></Field>
      </div>
      <div className="text-xs font-semibold">Notifier</div>
      <div className="flex flex-wrap gap-3 text-xs">{AUD().map(([k, l]) => <Check key={k} checked={aud.includes(k)} onChange={c => setAud(a => c ? [...a, k] : a.filter(x => x !== k))}>{l}</Check>)}</div>
      <Actions>{e && <Btn k="red" on={del}>Supprimer</Btn>}<Btn k="pri" on={save}>Enregistrer</Btn></Actions>
    </>
  );
}
export function openEventForm(id) {
  const e = id ? EVENTS.find(x => x.id === id) : null;
  openModal(e ? `Modifier ${e.id}` : 'Planifier un événement', 'Un rappel crée une notification pour les destinataires cochés (le jour choisi avant la date).', () => <EventForm e={e} />);
}
export function openEvent(id) {
  const e = EVENTS.find(x => x.id === id);
  openModal(e.title, `${e.type} • ${STORE(e.store).label} • ${e.date} à ${e.time}`, () => (
    <>
      <KV pairs={[['Rappel', e.reminder], ['Notifie', e.notify.split(',').filter(Boolean).join(', ') || '—'], ['Planifié par', e.by], ['Statut', <Pill>{e.done ? 'Réalisé' : 'Planifié'}</Pill>]]} />
      {canEv(e.store) && <Actions>{!e.done && <Btn k="ok" on={() => { e.done = true; done('Événement réalisé.'); }}>Marquer réalisé</Btn>}<Btn k="pri" on={() => openEventForm(id)}>Modifier</Btn></Actions>}
    </>
  ));
}
export function openPlan(id) {
  const p = COUNT_PLAN.find(x => x.id === id);
  openModal(`${p.type} — ${STORE(p.store).label}`, `${p.date} • ${p.id}`, () => {
    const ed = can('cal_edit') && p.status === 'Planifié';
    return (
      <>
        <KV pairs={[['Statut', <Pill>{planStatus(p)}</Pill>], ['Répétition', p.series ? `${p.repeat} jusqu'au ${p.until} (${p.series})` : 'Aucune'], ['Rappel', p.reminder], ['Planifié par', p.by], ['Comptage', p.inv || '—']]} />
        <Actions>
          <Btn on={() => openStockAt(p.store, p.date)}>Situation à la date</Btn>
          {p.inv && <Btn on={() => openInventory(p.inv)}>Ouvrir {p.inv}</Btn>}
          {ed && <><Btn on={() => openPlanForm(id)}>Modifier cette date</Btn><Btn k="red" on={() => deletePlan(id, false)}>Supprimer cette date</Btn>{p.series && <Btn k="red" on={() => deletePlan(id, true)}>Supprimer la série (dates à venir)</Btn>}</>}
          {canLaunch(p) && <Btn k="pri" on={() => launch(id)}>Lancer le comptage</Btn>}
        </Actions>
      </>
    );
  });
}
const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;
function PlanForm({ p }) {
  const stores = STORES().map(k => [k, STORE(k).label]);
  const [v, bind] = useForm(p ? { store: p.store, date: p.date, rem: p.reminder } : { type: PLAN_TYPES[0], store: 'M1', date: addDays(TODAY, 7), rep: 'Chaque semaine', until: '31/03/2027', rem: 'J-1' });
  const save = () => {
    if (!DATE_RE.test(v.date)) return toast('Date au format JJ/MM/AAAA.');
    if (p) { Object.assign(p, { store: v.store, date: v.date, reminder: v.rem }); return done(`${p.id} modifié.`); }
    if (v.rep !== 'Aucune' && (!DATE_RE.test(v.until) || frToDate(v.until) < frToDate(v.date))) return toast('Répétition : date de fin (JJ/MM/AAAA) postérieure à la première date.');
    const o = { type: v.type, store: v.store, from: v.date, repeat: v.rep, until: v.rep === 'Aucune' ? '' : v.until, reminder: v.rem, by: me() };
    const n = addSeries(o);
    NOTIFS.unshift({ to: ESCALES.includes(o.store) ? o.store : 'M1', date: now(), text: `Comptage planifié : ${o.type.toLowerCase()} ${STORE(o.store).short} à partir du ${v.date}${v.rep !== 'Aucune' ? ` (${v.rep.toLowerCase()} jusqu'au ${v.until})` : ''}, rappel ${o.reminder}.` });
    done(`${n} date(s) planifiée(s).`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Type">{p ? <Static>{p.type}</Static> : <Select {...bind('type')} opts={PLAN_TYPES} />}</Field>
        <Field label="Magasin"><Select {...bind('store')} opts={stores} /></Field>
        <Field label={p ? 'Date' : 'Date (première date)'}><Input {...bind('date')} /></Field>
        {!p && <><Field label="Répétition"><Select {...bind('rep')} opts={REPEATS} /></Field><Field label="Jusqu'au (si répétition)"><Input {...bind('until')} /></Field></>}
        <Field label="Rappel"><Select {...bind('rem')} opts={REMINDERS} /></Field>
      </div>
      <Foot><Btn k="pri" on={save}>{p ? 'Enregistrer' : 'Planifier'}</Btn></Foot>
    </>
  );
}
export function openPlanForm(id) {
  const p = id ? COUNT_PLAN.find(x => x.id === id) : null;
  if (p) return openModal(`Modifier ${p.id}`, 'Modifie uniquement cette date (les autres dates de la série ne changent pas).', () => <PlanForm p={p} />);
  openModal('Planifier un comptage', 'Le magasinier voit le planning, reçoit un rappel avant la date et une alerte si la date passe sans comptage. Le contrôle après sortie et le comptage exceptionnel se lancent à la demande (« Nouveau comptage »).', () => <PlanForm />);
}
function deletePlan(id, series) {
  const p = COUNT_PLAN.find(x => x.id === id), t = frToDate(TODAY);
  const del = series ? COUNT_PLAN.filter(x => x.series === p.series && x.status === 'Planifié' && frToDate(x.date) >= t) : [p];
  for (let i = COUNT_PLAN.length - 1; i >= 0; i--) if (del.includes(COUNT_PLAN[i])) COUNT_PLAN.splice(i, 1);
  done(`${del.length} date(s) supprimée(s) du planning.`);
}
// Stock théorique d'un magasin à une date : stock actuel moins les mouvements postérieurs (date future : stock actuel + en transit)
export function stockAt(code, store, date) {
  const a = A(code), cur = a.stocks[store] || 0;
  if (parseFr(date) >= parseFr(TODAY)) return cur;
  return cur - sum(MOVEMENTS.filter(m => m.code === code && m.store === store && parseFr(m.date) > parseFr(date)), m => m.qty);
}
export function openStockAt(store, date) {
  const fut = parseFr(date) > parseFr(TODAY), arts = ARTICLES.filter(a => a.active && (store === 'M1' || stockAt(a.code, store, date) || transitTo(a.code, store)));
  const rows = arts.map(a => ({ a, q: stockAt(a.code, store, date), tr: fut ? transitTo(a.code, store) : 0 }));
  openModal(`Situation du stock théorique — ${STORE(store).label}`, `${fut ? 'Projection au' : 'Au'} ${date}${fut ? ' (stock actuel + envois en transit)' : ' (stock actuel corrigé des mouvements postérieurs)'}`, () => (
    <>
      <Table heads={['Article', 'Unité', '>Stock théorique', ...(fut ? ['>En transit (attendu)'] : []), '>dont bloqué (actuel)', '>PMP', '>Valeur']}
        rows={rows.map(r => [<ArtLabel code={r.a.code} />, r.a.unit, <strong>{fmt(r.q + r.tr)}</strong>, ...(fut ? [fmt(r.tr)] : []), fmt(r.a.blocked[store] || 0), fmt(r.a.price), fmt((r.q + r.tr) * r.a.price)])} />
      <Actions><Btn k="pri" on={() => exportStockAt(store, date)}>Exporter la situation</Btn></Actions>
    </>
  ));
}
function exportStockAt(store, date) {
  downloadSheet(`situation_${store}_${date.replace(/\//g, '-')}`, [['Magasin', STORE(store).label, 'Date', date], [], ['Code', 'Désignation', 'Unité', 'Stock théorique', 'PMP', 'Valeur'], ...ARTICLES.filter(a => a.active).map(a => { const q = stockAt(a.code, store, date) + (parseFr(date) > parseFr(TODAY) ? transitTo(a.code, store) : 0); return [a.code, a.name, a.unit, q, a.price, q * a.price]; })]);
}
