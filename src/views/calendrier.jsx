// v5 — Calendrier des comptages (planification, rappels, retards) & situation du stock à une date.
import { state, openModal, toast, done, tabOf, refresh } from '../store';
import { TODAY, DAY_NAMES, ESCALES, ARTICLES, MOVEMENTS, NOTIFS, COUNT_PLAN, PLAN_TYPES, REPEATS, REMINDERS, MOIS, frToDate, addSeries } from '../data/db';
import { A, STORE, fmt, sum, me, can, now, parseFr, addDays, transitTo, planStatus, canLaunch } from '../lib/helpers';
import { downloadSheet } from '../lib/files';
import { PageHead, Card, Table, Btn, Mini, Pill, ArtLabel, KV, VTabs, Field, Input, Select, Static, Foot, Actions, useForm } from '../components/ui';
import { openInvForm, openInventory } from './controle';

const STORES = () => ['M1', 'PREST_ESD', 'PREST_ROUL', 'DOUANE', ...ESCALES];
const launch = id => openInvForm('', '', '', -1, id);
function calNav(d) { let m = (state.calM ?? 11) + d, y = state.calY ?? 2026; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } state.calM = m; state.calY = y; refresh(); }

export function Calendrier() {
  const head = actions => <PageHead crumb="Stock › Réconciliation de stock › Planification" title="Calendrier des comptages" sub="Tournants hebdomadaires, inventaires mensuels et annuels : planifiés par le responsable du magasin (date et répétition), visibles par le magasinier (droit paramétrable). Rappel avant la date, alerte si la date passe sans comptage. « Situation à la date » donne le stock théorique du magasin, exportable." actions={actions} />;
  if (!can('cal_view')) return <>{head()}<Card title="Accès"><div className="text-slate-500">Calendrier non visible pour votre rôle (droit « Voir le calendrier des comptages » dans Comptes, rôles & droits).</div></Card></>;
  const ed = can('cal_edit'), t = tabOf('calendrier', 'mois'), y = state.calY ?? 2026, m = state.calM ?? 11, F = state.calF || (state.calF = { store: '', type: '', status: '' });
  const ok = p => (!F.store || p.store === F.store) && (!F.type || p.type === F.type) && (!F.status || planStatus(p) === F.status);
  const inMonth = p => { const d = frToDate(p.date); return d.getMonth() === m && d.getFullYear() === y; };
  const list = COUNT_PLAN.filter(p => ok(p) && inMonth(p)).sort((a, b) => frToDate(a.date) - frToDate(b.date));
  const setF = (k, x) => { F[k] = x; refresh(); };
  const bar = (
    <div className="frappe-card p-3 flex flex-wrap items-center gap-2 text-xs">
      <Mini on={() => calNav(-1)}>‹</Mini>
      <div className="w-36"><Select value={String(m)} onChange={x => { state.calM = +x; refresh(); }} opts={MOIS.map((x, i) => [String(i), x])} /></div>
      <div className="w-24"><Select value={String(y)} onChange={x => { state.calY = +x; refresh(); }} opts={['2026', '2027', '2028']} /></div>
      <Mini on={() => calNav(1)}>›</Mini><Mini on={() => { state.calM = 11; state.calY = 2026; refresh(); }}>Aujourd'hui</Mini>
      <span className="mx-2 h-6 w-px bg-slate-200" />
      <div className="w-36"><Select value={F.store} onChange={x => setF('store', x)} opts={[['', 'Tous les magasins'], ...STORES().map(k => [k, STORE(k).short])]} /></div>
      <div className="w-52"><Select value={F.type} onChange={x => setF('type', x)} opts={[['', 'Tous les types'], ...PLAN_TYPES]} /></div>
      <div className="w-36"><Select value={F.status} onChange={x => setF('status', x)} opts={[['', 'Tous les statuts'], 'Planifié', 'En retard', 'Lancé', 'Réalisé']} /></div>
    </div>
  );
  let body;
  if (t === 'liste') body = <Table heads={['Date', 'Type', 'Magasin', 'Répétition', 'Rappel', 'Statut', '']} empty={`Aucun comptage planifié en ${MOIS[m].toLowerCase()} ${y}.`}
    rows={list.map(p => ({ on: () => openPlan(p.id), c: [p.date, p.type, STORE(p.store).short, p.series ? `${p.repeat} jusqu'au ${p.until}` : '—', p.reminder, <Pill>{planStatus(p)}</Pill>, canLaunch(p) ? <Mini on={() => launch(p.id)}>Lancer</Mini> : ''] }))} />;
  else {
    const off = (new Date(y, m, 1).getDay() + 6) % 7, nd = new Date(y, m + 1, 0).getDate(), cells = [];
    for (let i = 0; i < off; i++) cells.push(<div key={'e' + i} />);
    for (let d = 1; d <= nd; d++) {
      const ds = `${String(d).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}/${y}`, ps = list.filter(p => p.date === ds);
      cells.push(
        <div key={ds} className={`min-h-[74px] p-1.5 rounded-lg border ${ds === TODAY ? 'border-slate-900' : 'border-slate-200'} bg-white`}>
          <div className="text-[10px] font-bold text-slate-500">{d}</div>
          {ps.map(p => { const st = planStatus(p); return <button key={p.id} type="button" onClick={() => openPlan(p.id)} className={`block w-full text-left mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${st === 'Réalisé' ? 'bg-emerald-100 text-emerald-800' : st === 'En retard' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>{STORE(p.store).short} • {p.type.split(' ')[0]}</button>; })}
        </div>
      );
    }
    body = <Card title={`${MOIS[m]} ${y}`}><div className="grid grid-cols-7 gap-1.5 text-xs">{DAY_NAMES.map(x => <div key={x} className="text-[10px] font-semibold text-slate-500 text-center">{x}</div>)}{cells}</div></Card>;
  }
  return (
    <>
      {head(ed && <Btn k="pri" on={() => openPlanForm()}>+ Planifier un comptage</Btn>)}
      {bar}
      <VTabs v="calendrier" cur={t} items={[['mois', 'Vue du mois'], ['liste', 'Liste du mois', list.length]]} />
      {body}
    </>
  );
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
