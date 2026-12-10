// Tableaux de bord du responsable (opérationnel, tactique, analytique, stratégique).
import { state, openModal, tabOf, refresh } from '../store';
import {
  TODAY, TOMORROW, ARTICLES, STORES_META, ESCALES, BCS, ENVOIS, REGISTRE, URGENTS, DAS, OFFERS, INVENTAIRES, MOVEMENTS, ROULANT, RAPPORTS_ROUL,
  FLIGHTS, COUNT_PLAN, EVENTS, rotRoute,
  DEM_ESC, REQ_PREST, PERTES, LAST_COUNT, VALO_DATE, ISO_3M, SORTIES, RECOVERIES
} from '../data/db';
import {
  A, P, STORE, fmt, sum, avail, cover, transitTo, isMag, mga, parseFr, frDate, bcOut, lineStatus, computeAlerts, storeValue, storeSeuil, storeLow, fmtShort, parseDT, escMin, escTarget, calStores,
  MONTHS12, MONTHS6, VALUE_HIST, PERTES_EXTRA, lossNovTotal, LOSS_HIST, CONSO_VALUE_HIST, FLUX_DESTS, FLUX_CODES, FLUX
} from '../lib/helpers';
import { navigate } from '../lib/nav';
import { downloadCsv } from '../lib/files';
import { PageHead, Card, Table, Btn, Mini, Pill, Mono, ArtLabel, Kpi, VTabs, Field, Select, AlertList } from '../components/ui';
import { LineChart, BarChart, VBarChart, GroupBarChart, LegendItem, CHART_COLORS } from '../components/charts';
import { alertActs, openStockDetail } from './stock';
import { openDa, openOffer } from './achats';
import { DOT_ST, h2Start, toMin, fromMin, openSealCheck } from './dotation';
import { openFlight } from './vols';
import { openPlan, openEvent } from './calendrier';
import { openBc } from './achats';
import { openPlanDetail } from './plan';
import { ROUL_REPORT_DUE } from './plombs';
import { sortieTodo, openSortie } from './sorties';
import { recupTodo, openRecovery } from './recup';
import { realStore, UnitPill, openUnit } from './roulant';
import { openDecisionForm, openInventory, openIsolateForm } from './controle';
import { openArticleHistory } from './articles';
import { openSealModal } from '../components/Layout';

export function Tdb() {
  const t = tabOf('tdb', 'ope');
  const Body = { ope: TdbOpe, tac: TdbTac, ana: TdbAna, str: TdbStr }[t];
  return (
    <>
      <PageHead crumb="Stock › Espace de travail du responsable (Workspace)" title="Tableaux de bord du responsable du magasin central" sub="Quatre niveaux : opérationnel (en direct), tactique (chaque semaine), analytique (chaque mois, sur l'historique), stratégique (trimestre et année)." />
      <VTabs v="tdb" cur={t} items={[['ope', 'Opérationnel — situation du jour'], ['tac', 'Tactique — santé du stock'], ['ana', 'Analytique — flux & pertes'], ['str', 'Stratégique — coût du stock']]} />
      <Body />
    </>
  );
}
const StoreSel = ({ value, onChange, all }) => <Select value={value} onChange={onChange} opts={[['ALL', all], ...STORES_META.map(m => [m.key, m.label])]} />;

// ---- 1. Opérationnel ----
const ALERT_CATS = [['Rupture / stock de sécurité', /sécurité/], ['Point de commande', /commande/], ['Péremption < 3 mois', /Péremption < 3/], ['Livraison fournisseur en retard', /Relance/], ['État du lundi non reçu', /attendue/], ['Escales en alerte', /Stock bas [A-Z]{3}$|escale/], ['Comptages planifiés', /Comptage/]];
// v6.0 — « À faire aujourd'hui », ordonné par heure (données fictives pour les horaires)
const SHOP_OPEN = '05:30', J1_TIME = '17:00';
function todayTasks(valItems) {
  const T = [], now0 = toMin(state.clock), st = (done0, at) => done0 ? 'Fait' : at && toMin(at) < now0 ? 'En retard' : 'À faire';
  const rr = RAPPORTS_ROUL.find(r => r.date === TODAY), j1 = FLIGHTS.some(f => f.date === TOMORROW && f.dot && f.dot.j1);
  T.push({ t: ROUL_REPORT_DUE, what: 'Rapport quotidien du matériel roulant (prestataire)', detail: rr ? `reçu le ${rr.at}, ${rr.ecarts} écart(s)` : 'non reçu', s: st(!!rr, ROUL_REPORT_DUE), on: () => navigate('rapport_roul') });
  T.push({ t: SHOP_OPEN, what: 'Ouverture du magasin central — contrôle du plomb M1', detail: state.sealStatus, s: /^Conforme/.test(state.sealStatus) ? 'Fait' : 'À faire', on: openSealModal });
  COUNT_PLAN.filter(p => p.date === TODAY).forEach(p => T.push({ t: '08:00', what: `${p.type} — ${STORE(p.store).short}`, detail: p.id, s: p.status === 'Réalisé' ? 'Fait' : st(false, '08:00'), on: () => openPlan(p.id) }));
  BCS.filter(b => b.due === TODAY && b.status === 'Commandé').forEach(b => T.push({ t: '09:00', what: `Réception fournisseur ${b.id}`, detail: P(b.supplier).name, s: st(false, '09:00'), on: () => openBc(b.id) }));
  FLIGHTS.filter(f => f.date === TODAY && f.load && !f.cancelled && f.dot).forEach(f => { const s0 = f.dot.status;
    T.push({ t: h2Start(f), what: `Préparation H-1h30 — ${f.num} (départ ${f.dep})`, detail: `${rotRoute(f)} • ${s0}`, s: [DOT_ST.FIG, DOT_ST.VOL].includes(s0) ? 'Fait' : st(false, f.dep), on: () => openFlight(f.id) });
    if ((f.roulRefs || []).length) T.push({ t: fromMin(toMin(f.dep) - 20), what: `Contrôle des plombs à la mise à bord — ${f.num}`, detail: `${f.roulRefs.length} chariot(s) / armoire(s)`, s: f.sealCheck ? (Object.values(f.sealCheck.res).every(x => x.ok) ? 'Fait' : 'Écart') : st(false, f.dep), on: () => openSealCheck(f.id) }); });
  EVENTS.filter(e => e.date === TODAY && calStores().includes(e.store)).forEach(e => T.push({ t: e.time, what: e.title, detail: `${e.type} • ${STORE(e.store).short}`, s: e.done ? 'Fait' : st(false, e.time), on: () => openEvent(e.id) }));
  T.push({ t: J1_TIME, what: `Prévisionnel J-1 du ${TOMORROW.slice(0, 5)} (service PAB)`, detail: j1 ? 'généré' : 'à générer', s: j1 ? 'Fait' : st(false, J1_TIME), on: () => navigate('vols') });
  T.sort((a, b) => a.t.localeCompare(b.t));
  valItems.forEach(([t, d, on]) => T.push({ t: 'Dès que possible', what: `À valider — ${t}`, detail: d, s: 'À faire', on }));
  return T;
}
const TASK_CLS = { Fait: 'bg-emerald-100 text-emerald-800', 'À faire': 'bg-amber-100 text-amber-800', 'En retard': 'bg-red-100 text-red-800', 'Écart': 'bg-red-100 text-red-800' };
const TodayList = ({ T }) => (
  <>
    <div className="text-[11px] text-slate-500 mb-1">Heure simulée : <strong>{state.clock}</strong> • {T.filter(x => x.s !== 'Fait').length} à faire, dont {T.filter(x => ['En retard', 'Écart'].includes(x.s)).length} en retard ou en écart</div>
    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-80 overflow-y-auto">
      {T.map((x, i) => (
        <button key={i} type="button" onClick={x.on} className={`w-full text-left px-2.5 py-1.5 flex items-center gap-2 hover:bg-slate-50 ${x.s === 'Fait' ? 'opacity-60' : ''}`}>
          <span className="font-mono font-bold w-24 shrink-0 text-[11px]">{x.t}</span>
          <span className="flex-1 min-w-0"><span className="font-semibold">{x.what}</span><span className="block text-[10px] text-slate-500 truncate">{x.detail}</span></span>
          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${TASK_CLS[x.s] || 'bg-slate-100'}`}>{x.s}</span>
        </button>
      ))}
    </div>
  </>
);
function openAlerts(cat = -1) {
  const all = computeAlerts(alertActs()), list = cat < 0 ? all : all.filter(a => ALERT_CATS[cat][1].test(a.tag));
  openModal(cat < 0 ? `Alertes (${all.length})` : `Alertes — ${ALERT_CATS[cat][0]} (${list.length})`, 'Rupture et stock de sécurité, point de commande, péremption, livraison en retard, état du lundi, escales et prestataire.', () => {
    const cur = computeAlerts(alertActs()), l = cat < 0 ? cur : cur.filter(a => ALERT_CATS[cat][1].test(a.tag));
    return (
      <>
        <div className="flex flex-wrap gap-1.5"><Mini on={() => openAlerts(-1)}>Toutes</Mini>{ALERT_CATS.map(([n], k) => <Mini key={k} on={() => openAlerts(k)}>{n}</Mini>)}</div>
        <AlertList list={l} />
      </>
    );
  });
}
const kindColor = { 'Réception': 'bg-emerald-100 text-emerald-800', 'Réception prévue': 'bg-emerald-50 text-emerald-700', 'Envoi': 'bg-blue-100 text-blue-800', 'Dotation vol': 'bg-slate-200 text-slate-800', 'Sortie urgente escale': 'bg-red-100 text-red-800', 'Urgence TNR': 'bg-red-100 text-red-800', 'Complément urgent': 'bg-red-100 text-red-800', 'Régularisation': 'bg-amber-100 text-amber-800' };
function TdbOpe() {
  // --- 1. indicateurs ---
  const m1v = sum(ARTICLES, a => avail(a, 'M1')), recToday = BCS.filter(b => b.status === 'Commandé' && b.due === TODAY), recLate = BCS.filter(b => ['Commandé', 'Attente remplacement'].includes(b.status) && b.due && parseFr(b.due) < parseFr(TODAY));
  const open = ENVOIS.filter(e => ['Brouillon', 'En transit', 'Partiellement reçu'].includes(e.status)), partial = open.filter(e => e.status === 'Partiellement reçu').length;
  const blocked = sum(ARTICLES, a => sum(Object.values(a.blocked), x => x)), urgW = URGENTS.filter(u => u.status === 'Validé' && u.date === TODAY).length, sealOk = /^Conforme/.test(state.sealStatus);
  const K = ({ label, val, sub, on, color = 'text-slate-900' }) => (
    <div onClick={on} className="frappe-card p-3 cursor-pointer hover:border-slate-400"><div className="text-[11px] font-medium text-slate-500">{label}</div><div className={`mt-1 text-xl font-bold ${color}`}>{val}</div><div className="text-[11px] text-slate-500">{sub}</div></div>
  );
  // --- 2. à valider par moi ---
  const todo = [];
  DAS.filter(d => d.status === 'À approuver').forEach(d => todo.push(["Demande d'achat", d.id, () => openDa(d.id)]));
  OFFERS.filter(o => !o.archived && o.lines.some(l => lineStatus(l) === 'En attente')).forEach(o => todo.push(['Échantillons', `${o.id} • ${P(o.supplier).name}`, () => openOffer(o.id)]));
  SORTIES.filter(sortieTodo).forEach(x => todo.push(['Sortie', `${x.id} • ${x.store} • ${x.kind}`, () => openSortie(x.id)]));
  RECOVERIES.filter(recupTodo).forEach(r => todo.push(['Récupération', `${r.id} • ${r.site} • ${r.status}`, () => openRecovery(r.id)]));
  REGISTRE.filter(r => r.status === 'Isolé').forEach(r => todo.push(['Destruction', `${r.id} • ${A(r.code).name}`, () => openDecisionForm(r.id)]));
  INVENTAIRES.filter(v => v.status === 'Validé' && v.lines.some(l => l.counted !== l.theo && !l.res)).forEach(v => todo.push(['Écart inventaire (PV)', `${v.id} • ${STORE(v.store).short}`, () => openInventory(v.id)]));
  const alerts = computeAlerts();
  // --- 4. flux du jour (filtres magasin / article) ---
  const fs = state.fluxStore || 'ALL', fa = state.fluxArt || 'ALL', ev = [];
  MOVEMENTS.filter(m => m.date.startsWith(TODAY) && m.qty).forEach(m => ev.push({ t: m.date.slice(11, 16), dir: m.qty > 0 ? 'in' : 'out', stores: [m.store], codes: [m.code], kind: /Réception|remplacement/.test(m.type) ? 'Réception' : /Dotation vol/.test(m.type) ? 'Dotation vol' : /Correction|Régularisation|Ajustement/.test(m.type) ? 'Régularisation' : /Sortie urgente/.test(m.type) ? 'Sortie urgente escale' : 'Envoi', txt: `${m.type} — ${A(m.code).name} (${m.qty > 0 ? '+' : ''}${m.qty}, ${STORE(m.store).short})` }));
  URGENTS.filter(u => u.date === TODAY && u.status === 'Validé').forEach(u => ev.push({ t: (u.validatedAt || '').slice(11, 16) || u.time, dir: 'out', stores: [u.escale], codes: u.lines.map(l => l.code), kind: 'Complément urgent', txt: `${u.id} — ${u.escale}, ${u.flight} (${u.motif}) : ${u.lines.map(l => `${l.qty} × ${A(l.code).name}`).join(', ')} consommés (DOT KK)` }));
  recToday.forEach(b => ev.push({ t: 'prévu', dir: 'in', stores: ['M1'], codes: b.lines.map(l => l.code), kind: 'Réception prévue', txt: `${b.id} — ${P(b.supplier).name} : ${b.lines.map(l => `${bcOut(l)} × ${A(l.code).name}`).join(', ')}` }));
  const evF = ev.filter(e => (fs === 'ALL' || e.stores.includes(fs)) && (fa === 'ALL' || e.codes.includes(fa))).sort((a, b) => (a.t === 'prévu') - (b.t === 'prévu') || a.t.localeCompare(b.t));
  const hours = ['05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20'];
  // --- 5. disponible face aux seuils ---
  const avS = state.tdbAvStore || 'PREST_ESD', avStores = ['PREST_ESD', 'M1', 'PREST_ROUL', ...ESCALES];
  const thr = a => avS === 'PREST_ESD' ? [{ v: a.minStock, color: '#B91C1C', title: `Stock de sécurité ${a.minStock}` }, { v: a.cmdPoint, color: '#475569', dash: true, title: `Point de commande ${a.cmdPoint}` }]
    : ESCALES.includes(avS) ? [{ v: escMin(a, avS), color: '#B91C1C', title: `Seuil ${escMin(a, avS)}` }, { v: escTarget(a, avS), color: '#475569', dash: true, title: `Stock cible ${escTarget(a, avS)}` }] : [{ v: 0 }];
  const lo = a => thr(a)[0].v, hi = a => (thr(a)[1] || thr(a)[0]).v;
  // --- 6. situation du stock ---
  const st = tabOf('tdbStock', 'mag');
  let stock;
  if (st === 'mag') stock = <Table heads={['Magasin', '>Valeur (MGA)', '>Articles en alerte', '>Bloqué', '>En transit (entrant)', 'Dernier comptage / état']}
    rows={STORES_META.map(m => {
      const low = ARTICLES.filter(a => storeLow(a, m.key)).length;
      return { on: () => openStoreDetail(m.key), c: [<strong>{m.label}</strong>, fmt(storeValue(m.key)), <span className={`font-bold ${low ? 'text-red-600' : 'text-slate-900'}`}>{low}</span>, fmt(sum(ARTICLES, a => a.blocked[m.key] || 0)), fmt(sum(ARTICLES, a => transitTo(a.code, m.key))), LAST_COUNT[m.key] || '—'] };
    }).concat([{ cls: 'bg-slate-50', c: [<strong>Total</strong>, fmt(sum(STORES_META, m => storeValue(m.key))), '', '', '', ''] }])} />;
  else {
    const code = state.tdbArt || 'ART-039', a = A(code);
    stock = (
      <>
        <div className="max-w-md text-xs"><Field label="Article"><Select value={code} onChange={v => { state.tdbArt = v; refresh(); }} opts={ARTICLES.filter(x => x.active).map(x => [x.code, `${x.code} — ${x.name}`])} /></Field></div>
        <Table heads={['Magasin', '>Enregistré', '>Bloqué', '>Disponible', '>En transit', '>Seuil', '>Couverture']}
          rows={STORES_META.map(m => ({ on: () => openStockDetail(code, m.key), c: [<strong>{m.label}</strong>, fmt(a.stocks[m.key] || 0), fmt(a.blocked[m.key] || 0), <span className={`font-bold ${storeLow(a, m.key) ? 'text-red-600' : 'text-slate-900'}`}>{fmt(avail(a, m.key))}</span>, fmt(transitTo(code, m.key)), storeSeuil(a, m.key) || '—', m.key === 'M1' ? cover(a) : '—'] }))
            .concat([{ cls: 'bg-slate-50', c: [<strong>Total réseau</strong>, fmt(sum(STORES_META, m => a.stocks[m.key] || 0)), fmt(sum(STORES_META, m => a.blocked[m.key] || 0)), fmt(sum(STORES_META, m => avail(a, m.key))), fmt(sum(STORES_META, m => transitTo(code, m.key))), '', ''] }])} />
      </>
    );
  }
  return (
    <>
      <div className="text-xs text-slate-500">Situation du jour — <strong className="text-slate-800">{TODAY}, 14:30</strong> (heure locale TNR).</div>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <K label="Disponible magasin central" val={fmt(m1v)} sub={`valeur ${fmtShort(storeValue('M1'))} MGA`} on={() => openStoreDetail('M1')} />
        <K label="Réceptions prévues aujourd'hui" val={recToday.length} sub={`${recLate.length} en retard`} on={() => navigate('reception')} color={recLate.length ? 'text-red-700' : 'text-blue-700'} />
        <K label="Transferts ouverts" val={open.length} sub={`dont ${partial} réception(s) partielle(s)`} on={() => navigate('dotation_escale')} color="text-blue-700" />
        <K label="Stock bloqué" val={fmt(blocked)} sub={`${REGISTRE.filter(r => r.status !== 'Exécuté').length} dossier(s) au registre`} on={() => navigate('perimes')} color="text-amber-700" />
        <K label="Compléments urgents du jour" val={urgW} sub="consommation DOT KK des escales" on={() => navigate('urgences')} color={urgW ? 'text-amber-700' : 'text-slate-900'} />
        <K label="Plomb du jour (M1)" val={sealOk ? 'Conforme' : 'ÉCART'} sub={state.sealStatus} on={openSealModal} color={sealOk ? 'text-emerald-700' : 'text-red-700'} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title={`À faire aujourd'hui (${todayTasks(todo).filter(x => x.s !== 'Fait').length})`}><TodayList T={todayTasks(todo)} /></Card>
        <Card title={`Alertes (${alerts.length}, dont ${alerts.filter(a => a.lvl === 'red').length} critiques)`} extra={<Mini on={() => openAlerts()}>Voir toutes les alertes</Mini>}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {ALERT_CATS.map(([n, re], i) => { const c = alerts.filter(a => re.test(a.tag)).length; return (
              <button key={i} type="button" onClick={() => openAlerts(i)} className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border text-left flex justify-between gap-2 ${c ? 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'}`}><span>{n}</span><span>{c}</span></button>
            ); })}
          </div>
        </Card>
      </div>
      <Card title={`Flux du jour (${evF.length} opération(s))`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
          <Field label="Magasin"><StoreSel value={fs} onChange={v => { state.fluxStore = v; refresh(); }} all="Tous les magasins" /></Field>
          <Field label="Article"><Select value={fa} onChange={v => { state.fluxArt = v; refresh(); }} opts={[['ALL', 'Tous les articles'], ...ARTICLES.filter(a => a.active).map(a => [a.code, `${a.code} — ${a.name}`])]} /></Field>
        </div>
        <GroupBarChart labels={hours.map(h => h + 'h')} a={hours.map(h => evF.filter(e => e.dir === 'in' && e.t.startsWith(h)).length)} b={hours.map(h => evF.filter(e => e.dir === 'out' && e.t.startsWith(h)).length)} na="Entrées" nb="Sorties" label="Opérations du jour par heure" h={240} W={1200} />
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {evF.length ? evF.map((e, i) => (
            <div key={i} className="p-2 flex gap-2"><span className="font-mono font-bold w-12 shrink-0">{e.t}</span><span className={`px-1.5 py-0.5 rounded text-[10px] font-bold h-fit whitespace-nowrap ${kindColor[e.kind] || 'bg-slate-100'}`}>{e.kind}</span><span className="text-slate-700">{e.txt}</span></div>
          )) : <div className="p-2 text-slate-400">Aucune opération pour ce filtre.</div>}
        </div>
      </Card>
      <Card title="Disponible face aux seuils">
        <div className="max-w-xs"><Field label="Magasin"><Select value={avS} onChange={v => { state.tdbAvStore = v; refresh(); }} opts={avStores.map(k => [k, STORE(k).label])} /></Field></div>
        <VBarChart label={`Disponible — ${STORE(avS).label}`} h={280} items={ARTICLES.filter(a => a.active && (avS === 'PREST_ROUL' ? a.reuse : avS === 'M1' || ESCALES.includes(avS) || !a.reuse)).map(a => { const v = avail(a, avS); return { name: a.name, value: v, sub: avS === 'PREST_ESD' ? `couverture ${cover(a)}` : '', color: !hi(a) ? '#475569' : v <= lo(a) ? '#DC2626' : v <= hi(a) ? '#D97706' : '#059669', on: () => avS === 'PREST_ESD' ? openPlanDetail(a.code) : avS === 'M1' ? openArticleHistory(a.code) : openStockDetail(a.code, avS), marks: thr(a).filter(m => m.v) }; })} />
        <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
          {avS === 'PREST_ESD' ? <><LegendItem color="#B91C1C" text="Stock de sécurité" /><LegendItem color="#475569" text="Point de commande (pointillé)" /></> : ESCALES.includes(avS) ? <><LegendItem color="#B91C1C" text="Seuil" /><LegendItem color="#475569" text="Stock cible (pointillé)" /></> : <span>Pas de repères pour ce magasin (planification au magasin ESD)</span>}
          <LegendItem color="#059669" text="Au-dessus" bar /><LegendItem color="#D97706" text="Entre les deux repères" bar /><LegendItem color="#DC2626" text="Sous le seuil" bar />
          <span className="text-slate-500">• Cliquez une barre pour le détail.</span>
        </div>
      </Card>
      <Card title="Situation du stock en temps réel">
        <VTabs v="tdbStock" cur={st} items={[['mag', 'Par magasin'], ['art', 'Par article']]} />
        {stock}
      </Card>
    </>
  );
}
function openStoreDetail(k) {
  openModal(`Stock — ${STORE(k).label}`, `Dernier comptage / état : ${LAST_COUNT[k] || '—'} • valeur ${mga(storeValue(k))} (PMP au ${VALO_DATE})`, () => {
    const list = ARTICLES.filter(a => a.active && (k === 'M1' || (a.stocks[k] || 0) > 0 || transitTo(a.code, k) > 0));
    return <Table heads={['Article', 'Unité', '>Enregistré', '>Bloqué', '>Disponible', '>En transit', '>Seuil', '>Valeur (MGA)']}
      rows={list.map(a => ({ on: () => openStockDetail(a.code, k), c: [<ArtLabel code={a.code} />, a.unit, fmt(a.stocks[k] || 0), fmt(a.blocked[k] || 0), <span className={`font-bold ${storeLow(a, k) ? 'text-red-600' : 'text-slate-900'}`}>{fmt(avail(a, k))}</span>, fmt(transitTo(a.code, k)), storeSeuil(a, k) || '—', fmt((a.stocks[k] || 0) * a.pricePrev)] }))} />;
  });
}

// ---- 2. Tactique ----
const MiniStat = ({ k, v, x, color = 'text-slate-900' }) => (
  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200"><div className="text-[10px] uppercase text-slate-500">{k}</div><div className={`text-lg font-bold ${color}`}>{v}</div>{x !== undefined && <div className="text-[11px] text-slate-500">{x}</div>}</div>
);
function TdbTac() {
  const f = state.tdbStore || 'ALL', inS = k => f === 'ALL' || f === k;
  // matériel roulant & linge
  const eq = ROULANT.filter(u => inS(u.store)), cnt = x => eq.filter(u => (x === 'À bord' ? !!u.flight : u.state === x && !u.flight)).length;
  // péremption des consommables (les lots sont suivis au magasin central dans le prototype)
  const lots = inS('M1') ? ARTICLES.filter(a => !a.reuse).flatMap(a => a.lots.filter(l => l.expiry && l.qty > 0 && l.expiry <= ISO_3M).map(l => ({ a, l }))).sort((x, y) => x.l.expiry.localeCompare(y.l.expiry)) : [];
  // situation après inventaire
  const invL = INVENTAIRES.filter(v => v.status === 'Validé' && inS(v.store)).flatMap(v => v.lines.map(l => ({ v, l })));
  return (
    <>
      <div className="frappe-card p-3 max-w-md text-xs"><Field label="Magasin"><StoreSel value={f} onChange={v => { state.tdbStore = v; refresh(); }} all="Tous les magasins" /></Field></div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <Card title="Matériel roulant & linge">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">{[['Utilisable', 'text-emerald-700'], ['À bord', 'text-blue-700'], ['En maintenance', 'text-amber-700'], ['En réparation', 'text-amber-700'], ['Manquant', 'text-red-700']].map(([x, c]) => <MiniStat key={x} k={x} v={cnt(x)} color={c} />)}</div>
          <Table heads={['Chariot le plus utilisé', 'Emplacement', '>Utilisations', '>Réparations', 'État']} empty="Aucun chariot dans ce magasin."
            rows={[...eq].sort((x, y) => y.uses - x.uses).slice(0, 3).map(u => ({ on: () => openUnit(u.ref), c: [<><Mono>{u.ref}</Mono> {A(u.code).name}</>, realStore(u.store) ? STORE(u.store).short : u.store, fmt(u.uses), fmt(u.repairs), <UnitPill u={u} />] }))} />
          <div className="text-slate-600">Dernier rapport roulant du prestataire : {RAPPORTS_ROUL[0] ? `${RAPPORTS_ROUL[0].date} (${RAPPORTS_ROUL[0].ecarts} écart(s))` : 'aucun'}.</div>
        </Card>
        <Card title="Péremption des consommables (< 3 mois)">
          <Table heads={['Lot', 'Article', 'Magasin', 'Péremption', '>Quantité', '>Valeur (MGA)', '']} empty={f === 'ALL' || f === 'M1' ? 'Aucun lot à moins de 3 mois.' : 'Les lots et dates de péremption sont suivis au magasin central.'}
            rows={lots.map(({ a, l }) => [<Mono>{l.lot}</Mono>, a.name, 'M1', <span className={l.expiry < '2026-12-17' ? 'text-red-600 font-bold' : ''}>{frDate(l.expiry)}</span>, `${fmt(l.qty)} ${a.unit}`, fmt(l.qty * a.pricePrev), isMag() ? <Mini on={() => openIsolateForm(a.code, l.lot)}>Isoler</Mini> : ''])} />
        </Card>
      </div>
      <Card title="Situation par article après chaque inventaire" extra={<Mini on={exportTdbInv}>Exporter</Mini>}>
        <Table heads={['Comptage', 'Date', 'Magasin', 'Article', '>Théorique', '>Compté', '>Écart', '>Écart (MGA)', 'Résolution']} empty="Aucun comptage validé."
          rows={invL.map(({ v, l }) => { const d = l.counted - l.theo; return { on: () => openInventory(v.id), c: [<Mono>{v.id}</Mono>, v.date, STORE(v.store).short, A(l.code).name, fmt(l.theo), fmt(l.counted), <span className={`font-bold ${d ? 'text-red-600' : 'text-emerald-700'}`}>{d}</span>, fmt(d * A(l.code).pricePrev), d ? <Pill>{l.res || 'Écart à traiter'}</Pill> : <Pill>Conforme</Pill>] }; })} />
      </Card>
    </>
  );
}
function exportTdbInv() {
  downloadCsv('situation_apres_inventaire.csv', [['Comptage', 'Date', 'Magasin', 'Article', 'Théorique', 'Compté', 'Écart', 'Écart MGA', 'Résolution'], ...INVENTAIRES.filter(v => v.status === 'Validé').flatMap(v => v.lines.map(l => [v.id, v.date, STORE(v.store).short, A(l.code).name, l.theo, l.counted, l.counted - l.theo, (l.counted - l.theo) * A(l.code).pricePrev, l.res || '']))]);
}

// ---- 3. Analytique ----
function TdbAna() {
  const code = state.anaArt || 'ART-039', dest = state.anaDest || 'NOS', a = A(code);
  const rows = FLUX_DESTS.map(d => { const m = FLUX[d][code]; return { d, dot: sum(m, x => x.dot), con: sum(m, x => x.con), est: sum(m, x => x.est) }; });
  const m = FLUX[dest][code];
  const causes = [
    ['Réception (refus + manquants)', PERTES.map(p => ({ code: p.code, qty: p.refuse + p.manquant, where: P(p.supplier).name }))],
    ['Après vol (articles écartés)', PERTES.map(p => ({ code: p.code, qty: p.ecarte, where: 'Vols TNR' }))],
    ['Périmés détruits', PERTES_EXTRA.filter(p => p.cause === 'Périmés détruits').map(p => ({ ...p, where: STORE(p.where).short }))],
    ["Écarts d'inventaire inexpliqués", PERTES_EXTRA.filter(p => p.cause !== 'Périmés détruits').map(p => ({ ...p, where: STORE(p.where).short }))]
  ];
  const val = x => x.qty * A(x.code).pricePrev;
  return (
    <>
      <div className="frappe-card p-3 grid sm:grid-cols-3 gap-3 text-xs">
        <Field label="Période"><Select value="6" opts={[['6', `6 derniers mois (${MONTHS6[0]} → ${MONTHS6[5]})`]]} /></Field>
        <Field label="Article"><Select value={code} onChange={v => { state.anaArt = v; refresh(); }} opts={FLUX_CODES.map(c => [c, `${c} — ${A(c).name}`])} /></Field>
        <Field label="Destination (courbe)"><Select value={dest} onChange={v => { state.anaDest = v; refresh(); }} opts={FLUX_DESTS.map(d => [d, STORE(d).label])} /></Field>
      </div>
      <Card title={`Flux de dotation — ${a.name} (cumul 6 mois)`}>
        <Table heads={['Destination', '>Doté', '>Consommé', '>Estimé', '>Consommé / estimé', '>Doté non consommé', 'Lecture']}
          rows={rows.map(r => {
            const ce = r.est ? Math.round(r.con / r.est * 100) : 0, rest = r.dot - r.con;
            const lecture = !r.est ? '—' : ce > 105 ? <Pill>Consomme plus que prévu (urgences ?)</Pill> : rest > r.dot * 0.15 ? <Pill>Reçoit trop (stock qui dort)</Pill> : <Pill>OK</Pill>;
            return { on: () => { state.anaDest = r.d; refresh(); }, c: [<strong>{STORE(r.d).label}</strong>, fmt(r.dot), fmt(r.con), fmt(r.est), r.est ? ce + ' %' : '—', <span className={rest > r.dot * 0.15 ? 'text-amber-700 font-bold' : ''}>{fmt(rest)}</span>, lecture] };
          })} />
        <p className="text-[11px] text-slate-500">Cliquez une destination pour afficher sa courbe.</p>
      </Card>
      <Card title={`Évolution mensuelle — ${a.name} • ${STORE(dest).label}`}>
        <LineChart labels={MONTHS6} label={`Flux ${a.name} — ${STORE(dest).label}`} h={260} W={1200}
          series={[{ name: 'Doté', values: m.map(x => x.dot) }, { name: 'Consommé', values: m.map(x => x.con), color: '#2563EB' }, { name: 'Estimé', values: m.map(x => x.est), color: '#D97706', dash: true }]} />
      </Card>
      <Card title="Pertes du mois précédent (novembre 2026) par cause" extra={<Mini on={exportTdbAna}>Exporter</Mini>}>
        <Table heads={['Cause', '>Quantité', '>Valeur (MGA)', 'Article le plus touché', 'Fournisseur / lieu']}
          rows={causes.map(([c, l]) => { const top = [...l].sort((x, y) => val(y) - val(x))[0] || {}; return [c, fmt(sum(l, x => x.qty)), <strong>{fmt(sum(l, val))}</strong>,
            top.code ? <button type="button" className="text-blue-700 hover:underline" onClick={() => { state.mvtQ = top.code; navigate('mouvements'); }}>{A(top.code).name}</button> : '—', top.where || '—']; })
            .concat([{ cls: 'bg-slate-50', c: [<strong>Total novembre 2026</strong>, '', <strong>{fmt(lossNovTotal())}</strong>, '', ''] }])} />
        <p className="text-[11px] text-slate-500">Cliquez un article pour descendre jusqu'aux mouvements et pièces (historique & corrections).</p>
      </Card>
    </>
  );
}
function exportTdbAna() {
  const rows = [['Destination', 'Article', 'Mois', 'Doté', 'Consommé', 'Estimé']];
  FLUX_DESTS.forEach(d => FLUX_CODES.forEach(c => FLUX[d][c].forEach((x, i) => rows.push([STORE(d).short, A(c).name, MONTHS6[i], x.dot, x.con, x.est]))));
  downloadCsv('flux_dotation_6_mois.csv', rows);
}

// ---- 4. Stratégique ----
function TdbStr() {
  const total = sum(STORES_META, m => storeValue(m.key)), first = sum(STORES_META, m => VALUE_HIST[m.key][0]);
  const loss12 = sum(LOSS_HIST, x => x), conso12 = sum(CONSO_VALUE_HIST, x => x);
  const groups = [['Magasin central (M1)', ['M1']], ['Prestataire (ESD + Roulant)', ['PREST_ESD', 'PREST_ROUL']], ['Escales', ESCALES], ['Sous douane', ['DOUANE']]];
  const series = [{ name: 'Total', values: MONTHS12.map((x, i) => sum(STORES_META, m => VALUE_HIST[m.key][i])) }, ...groups.map(([n, ks], k) => ({ name: n, values: MONTHS12.map((x, i) => sum(ks, kk => VALUE_HIST[kk][i])), color: CHART_COLORS[k + 1] }))];
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Valeur totale du stock" val={fmtShort(total) + ' MGA'} sub={`PMP au ${VALO_DATE}`} />
        <Kpi label="Évolution sur 12 mois" val={`${total >= first ? '+' : ''}${Math.round((total - first) / first * 100)} %`} sub={`depuis ${MONTHS12[0]}`} color={total >= first ? 'text-amber-700' : 'text-emerald-700'} />
        <Kpi label="Coût des pertes (12 mois)" val={fmtShort(loss12) + ' MGA'} sub="réception, après vol, périmés, inventaire" color="text-red-700" />
        <Kpi label="Pertes / valeur consommée" val={(loss12 / conso12 * 100).toFixed(1) + ' %'} sub={`sur ${fmtShort(conso12)} MGA consommés`} color="text-red-700" />
      </div>
      <Card title="Valeur du stock par magasin" extra={<Mini on={exportTdbStr}>Exporter pour la direction</Mini>}>
        <Table heads={['Magasin', '>Valeur actuelle (MGA)', '>Part', `>Il y a 12 mois (${MONTHS12[0]})`, '>Évolution']}
          rows={STORES_META.map(m => { const v = storeValue(m.key), o = VALUE_HIST[m.key][0]; return { on: () => openStoreDetail(m.key), c: [<strong>{m.label}</strong>, fmt(v), total ? (v / total * 100).toFixed(1) + ' %' : '—', fmt(o), o ? `${v >= o ? '+' : ''}${Math.round((v - o) / o * 100)} %` : '—'] }; })
            .concat([{ cls: 'bg-slate-50', c: [<strong>Total</strong>, <strong>{fmt(total)}</strong>, '100 %', fmt(first), ''] }])} />
      </Card>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card title="Évolution de la valeur du stock (12 mois, fin de mois)"><LineChart labels={MONTHS12} series={series} label="Valeur du stock sur 12 mois" /></Card>
        <Card title="Coût des pertes par mois (MGA)"><BarChart labels={MONTHS12} values={LOSS_HIST} label="Coût des pertes sur 12 mois" /></Card>
      </div>
    </>
  );
}
function exportTdbStr() {
  downloadCsv('cout_stock_12_mois.csv', [['Magasin', ...MONTHS12, 'Actuel'], ...STORES_META.map(m => [m.label, ...VALUE_HIST[m.key], storeValue(m.key)]), ['Coût des pertes', ...LOSS_HIST, '']]);
}
