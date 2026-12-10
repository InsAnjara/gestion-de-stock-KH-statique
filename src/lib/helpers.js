// Utilitaires & règles métier (reprises du prototype, sans HTML).
import {
  parseFr, TODAY, ISO_TODAY, ISO_3M, STORES_META, ESCALES, ARTICLES, PARTNERS, DELEGATIONS, ENVOIS, MOVEMENTS, BCS, ETATS, LAST_COUNT,
  DAS, OFFERS, FLIGHTS, URG_ALLOW, RECEPTIONS, REQ_PREST, DEM_ESC, PERTES, WEEK, RIGHTS, RECOVERIES, ROULANT, COUNT_PLAN,
  frToDate, rotLegs, rotRoute, personsFor, dotDetail, INVENTAIRES, EVENTS
} from '../data/db';
import { state, toast, done } from '../store';

// ----- Rôles & menus -----
const MENU_MAGASIN = [
  { section: 'Tableau de bord', items: [['dashboard', 'Tableau de bord']] },
  { section: 'Stock', items: [['stocks', 'Stocks TNR & prestataire'], ['stocks_escales', 'Stocks escales'], ['articles', 'Articles & lots'], ['roulant', 'Matériel roulant & linge'], ['perimes', 'Périmés & retirés (registre)'], ['mouvements', 'Historique & corrections']] },
  { section: 'Achats', items: [['achats', "Demandes d'achat & offres"], ['reception', 'Réceptions fournisseur'], ['sofitrans', 'Commandes directes Sofitrans'], ['partenaires', 'Fournisseurs & prestataires']] },
  { section: 'Transferts', items: [['transfert_prest', 'Livraisons prestataire'], ['dotation_escale', 'Dotations & transferts escales'], ['sorties', 'Sorties de stock']] },
  { section: 'Vols et dotations', items: [['vols', 'Programme & dotations vols'], ['plombs', 'Chariots & plombs des vols'], ['rapport_roul', 'Rapport quotidien du roulant'], ['urgences', 'Compléments urgents (DOT KK)'], ['recuperations', 'Récupérations après vol']] },
  { section: 'Inventaires', items: [['calendrier', 'Calendrier des événements'], ['inventaire', 'Inventaires & comptages']] }
];
const MENU_RESP = [{ section: 'Tableau de bord', items: [['tdb', 'Tableaux de bord']] }, ...MENU_MAGASIN.slice(1), { section: 'Administration', items: [['pertes', 'Indicateurs de perte'], ['rapprochement', 'États du lundi (prestataire)'], ['comptes', 'Comptes, rôles & droits']] }];
export const ROLES = {
  magasinier: { user: 'Rakoto J. (Magasinier)', home: 'dashboard', menu: MENU_MAGASIN },
  responsable: { user: 'Rabe H. (Responsable)', home: 'tdb', menu: MENU_RESP },
  escale: { user: "Chef d'escale", home: 'escale_home', menu: [
    { section: 'Escale', items: [['escale_home', 'Stock & notifications'], ['vols_escale', 'Programme des vols'], ['calendrier', "Calendrier de l'escale"]] },
    { section: 'Mouvements', items: [['dotation_escale', 'Demandes & transferts'], ['receptions_dest', 'Réceptions à confirmer'], ['urgences', 'Compléments urgents (DOT KK)'], ['sorties', 'Sorties de stock'], ['recuperations', 'Récupérations après vol']] },
    { section: 'Contrôle', items: [['inventaire', "Comptages de l'escale"]] }] },
  prestataire: { user: 'Agent ESD (Sofitrans — prestataire)', home: 'vols', menu: [
    { section: 'Vols et dotations', items: [['vols', 'Dotations des vols & préparation'], ['plombs', 'Chariots & plombs des vols'], ['rapport_roul', 'Rapport quotidien du roulant']] },
    { section: 'Stock prestataire', items: [['stocks', 'Stocks ESD & roulant'], ['transfert_prest', 'Demandes au magasin central'], ['receptions_dest', 'Réceptions à confirmer'], ['roulant', 'Matériel roulant & linge']] },
    { section: 'Planification', items: [['calendrier', 'Calendrier du prestataire'], ['sofitrans', 'Commandes directes (J-1)']] }] },
  achats: { user: 'Randria K. (Achats)', home: 'achats', menu: [{ section: 'Achats', items: [['achats', 'Demandes reçues & offres'], ['sofitrans', 'Factures Sofitrans'], ['partenaires', 'Fournisseurs'], ['pertes', 'Indicateurs de perte']] }, { section: 'Consultation', items: [['stocks', 'Situation des stocks']] }] },
  pab_dot: { user: 'Raharison L. (Resp. des dotations — PAB)', home: 'vols', menu: [
    { section: 'Dotations', items: [['vols', 'Rotations & dotations des vols'], ['param_dot', 'Paramétrage des dotations'], ['sofitrans', 'Commandes directes Sofitrans']] },
    { section: 'Suivi des vols', items: [['plombs', 'Chariots & plombs des vols'], ['urgences', 'Compléments urgents (DOT KK)'], ['recuperations', 'Récupérations & décisions'], ['sorties', 'Sorties de stock'], ['recuperables', 'Articles récupérables'], ['roulant', 'Roulant & linge']] },
    { section: 'Consultation', items: [['stocks', 'Situation des stocks'], ['stocks_escales', 'Stocks escales']] }] },
  pab_recup: { user: 'Ravelo S. (Intervenant récupération — PAB)', home: 'recuperations', menu: [{ section: 'Récupération après vol (TNR)', items: [['recuperations', 'Récupérations après vol'], ['vols_escale', 'Vols arrivant à TNR'], ['plombs', 'Plombs des vols']] }] }
};

const MENU_TNR = [{ section: 'Escale TNR', items: [['vols_escale', 'Programme des vols'], ['urgences', 'Compléments urgents'], ['stocks', 'Stocks prestataire & central (lecture)']] }];
export const isTNR = () => state.role === 'escale' && state.escale === 'TNR';
export const roleMenu = () => isTNR() ? MENU_TNR : ROLES[state.role].menu;
export const roleHome = () => isTNR() ? 'vols_escale' : ROLES[state.role].home;

// ----- Utilitaires -----
export const A = code => ARTICLES.find(a => a.code === code) || { code, name: code, unit: '', lots: [], stocks: {}, blocked: {} };
export const P = id => PARTNERS.find(p => p.id === id) || { name: '—', contact: '', phone: '', email: '' };
export const STORE = k => STORES_META.find(s => s.key === k) || { key: k, label: k, short: k };
export const fmt = n => (Number(n) || 0).toLocaleString('fr-FR');
export const sum = (arr, f) => arr.reduce((t, x) => t + (Number(f(x)) || 0), 0);
export const frDate = iso => iso ? iso.split('-').reverse().join('/') : '—';
export { parseFr };
export const addDays = (d, n) => { const x = parseFr(d); x.setDate(x.getDate() + n); return x.toLocaleDateString('fr-FR'); };
export const now = () => TODAY + ' 14:30';
export const nowT = () => `${TODAY} ${state.clock || '14:30'}`; // heure simulée
export const delegFor = fonction => DELEGATIONS.find(d => d.fonction === fonction && parseFr(d.from) <= parseFr(TODAY) && parseFr(TODAY) <= parseFr(d.to));
// Le suppléant du responsable est un magasinier, pendant une délégation datée
export const deleg = () => { const d = state.role === 'magasinier' && delegFor('Responsable du magasin'); return d && ROLES.magasinier.user.startsWith(d.suppleant) ? d : null; };
export const isMag = () => ['magasinier', 'responsable'].includes(state.role);
export const isResp = () => state.role === 'responsable' || !!deleg();
export const canAdmin = () => ['magasinier', 'responsable'].includes(state.role);
export const meName = () => state.role === 'escale' ? `Chef d'escale ${state.escale}` : state.role === 'pab_recup' ? `${ROLES.pab_recup.user} @TNR` : ROLES[state.role].user;
export const me = () => deleg() ? `${ROLES.magasinier.user} pour le compte de ${deleg().titulaire}` : meName();
export const can = p => RIGHTS[p].roles.includes(state.role) || (!!deleg() && RIGHTS[p].roles.includes('responsable'));
// Pendant une délégation : pas d'auto-validation ni de correction, sauf accès temporaire donné dans les droits
export const selfBlocked = creator => !!deleg() && String(creator || '').startsWith(ROLES.magasinier.user.split(' (')[0]) && !RIGHTS.deleg_self.roles.includes('magasinier');
export const corrBlocked = () => !!deleg() && !RIGHTS.deleg_corr.roles.includes('magasinier');
export const isCreator = o => o.createdBy === meName();
export const escMin = (a, e) => (a.esc[e] || {}).min || 0;
export const escTarget = (a, e) => (a.esc[e] || {}).target || 0;
export const mga = n => `${fmt(Math.round(n))} MGA`;
export const myStores = () => isTNR() ? [] : state.role === 'pab_recup' || state.role === 'pab_dot' ? [] : state.role === 'escale' ? [state.escale] : state.role === 'prestataire' ? ['PREST_ESD', 'PREST_ROUL'] : STORES_META.map(s => s.key);
export const avail = (a, s) => (a.stocks[s] || 0) - (a.blocked[s] || 0) - ((a.hold || {})[s] || 0);
// Sortie de stock : les articles « récupérés » sortent toujours en premier (avant le FEFO du reste du stock)
export function takeStock(a, s, q) { addStock(a, s, -q); const r = (a.recov || {})[s] || 0; if (r) a.recov[s] = Math.max(0, r - q); return Math.min(r, q); }
export const recovOf = (a, s) => (a.recov || {})[s] || 0;
// Inventaire annuel M1 en phase 3 : toute entrée / sortie du magasin central est bloquée (objet mutable : id de l'inventaire ou null)
export const FREEZE = { id: null };
export const m1Frozen = (store = 'M1') => store === 'M1' && !!FREEZE.id;
export const frozenMsg = () => `Magasin central gelé : inventaire annuel ${FREEZE.id} en phase 3 (comptage du service financier). Aucune entrée ni sortie M1, même urgente.`;
export const LOT_STORE = s => ESCALES.includes(s) || s === 'PREST_ESD';
export const addStock = (a, s, q, lot) => { a.stocks[s] = (a.stocks[s] || 0) + q; if (q && LOT_STORE(s)) escLotMove(a, s, q, lot); };
// Lots en escale : entrée avec le lot de l'envoi (ou de la récupération) ; sortie : récupérés d'abord, puis péremption la plus proche
function escLotMove(a, s, q, lot) {
  a.elots = a.elots || {}; const L = a.elots[s] = a.elots[s] || [];
  if (q > 0) { (a.lastIn = a.lastIn || {})[s] = { price: (lot && lot.price) || a.price, date: TODAY };
    const ex = lot && L.find(x => x.lot === lot.lot && !!x.rec === !!lot.rec); if (ex) ex.qty += q; else L.push({ lot: (lot && lot.lot) || 'NON-RÉF', arrival: TODAY, expiry: (lot && lot.expiry) || '', qty: q, rec: !!(lot && lot.rec) }); return; }
  let left = -q;
  escLots(a, s).forEach(x => { const t = Math.min(left, x.qty); x.qty -= t; left -= t; });
  a.elots[s] = L.filter(x => x.qty > 0);
}
export const escLots = (a, s) => [...((a.elots || {})[s] || [])].sort((x, y) => (y.rec ? 1 : 0) - (x.rec ? 1 : 0) || (x.expiry || '9999').localeCompare(y.expiry || '9999'));
export const nextExpiry = (a, s) => ((a.elots || {})[s] || []).map(x => x.expiry).filter(Boolean).sort()[0] || '';
export const lotExpiry = (code, lot) => (A(code).lots.find(x => x.lot === lot) || {}).expiry || '';
export const cover = a => a.avgDaily > 0 ? Math.floor(avail(a, 'PREST_ESD') / a.avgDaily) + ' j' : 'couverture non calculable'; // v6.0 : couverture = stock du prestataire ESD ÷ consommation moyenne
// v6.0 — planification au magasin du prestataire ESD (consommation des dotations des vols) ; le magasin central le réapprovisionne
export const PLAN_STORE = 'PREST_ESD';
export const planZone = a => { const v = avail(a, PLAN_STORE); return a.reuse || !a.cmdPoint ? 'na' : v <= a.minStock ? 'sous' : v <= a.cmdPoint ? 'entre' : 'ok'; };
export const openDaFor = code => DAS.filter(d => !d.archived && !['Annulée', 'Refusée', 'Commandée'].includes(d.status) && d.lines.some(l => l.code === code));
export const coverDays = a => a.avgDaily > 0 ? Math.floor(avail(a, PLAN_STORE) / a.avgDaily) : null;
export const transitLeft = l => Math.max(0, l.qty - (l.received || 0) - (l.refused || 0) - (l.lost || 0));
export const transitTo = (code, store) => sum(ENVOIS.filter(e => ['En transit', 'Partiellement reçu'].includes(e.status) && e.dest === store), e => sum(e.lines.filter(l => l.code === code), transitLeft));
export const byArrival = (x, y) => parseFr(x.arrival) - parseFr(y.arrival);
export const sortedLots = code => [...A(code).lots].filter(l => l.qty > 0).sort(byArrival);
export const firstLot = code => (sortedLots(code)[0] || {}).lot || '';
// ----- lots : péremption d'un lot et sortie d'un lot précis -----
export const lotExpiryAt = (code, st, lot) => st === 'M1' ? lotExpiry(code, lot) : ((((A(code).elots || {})[st]) || []).find(x => x.lot === lot) || {}).expiry || '';
// sortie d'un lot précis (au lieu du FEFO automatique) ; renvoie la quantité « récupérée » sortie
export function takeFromLot(a, s, lot, rec, q) {
  a.stocks[s] = (a.stocks[s] || 0) - q;
  if (rec) a.recov[s] = Math.max(0, recovOf(a, s) - q);
  if (s === 'M1') { const lt = !rec && a.lots.find(x => x.lot === lot); if (lt) lt.qty = Math.max(0, lt.qty - q); }
  else if (LOT_STORE(s)) { const L = (a.elots || {})[s] || [], x = L.find(y => y.lot === lot && !!y.rec === !!rec); if (x) x.qty -= q; if (a.elots) a.elots[s] = L.filter(y => y.qty > 0); }
  return rec ? q : 0;
}
export const activeCodes = () => ARTICLES.filter(a => a.active).map(a => a.code);
export const linesStr = lines => lines.map(l => `${fmt(l.qty)} × ${A(l.code).name}`);
let SEQ = 110, MSEQ = 10;
export const newId = p => `${p}-2026-0${++SEQ}`;
export const nextMoveNo = () => ++MSEQ;
export function logMove(doc, type, code, store, qty) { MOVEMENTS.unshift({ n: ++MSEQ, doc, date: now(), type, code, store, qty, by: me() }); }
export const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;

// ----- Brouillons : suppression réservée au créateur -----
const DRAFT_SRC = { da: DAS, offre: OFFERS, envoi: ENVOIS, inv: INVENTAIRES, recup: RECOVERIES, des: DEM_ESC };
export function deleteDraft(kind, id) {
  const arr = DRAFT_SRC[kind], i = arr.findIndex(x => x.id === id), o = arr[i];
  if (!o) return;
  if (!isCreator(o)) return toast('Suppression réservée au créateur du brouillon.');
  if (kind === 'envoi' && o.src) { const d = [...REQ_PREST, ...DEM_ESC].find(x => x.id === o.src); if (d) { d.status = d.escale ? 'Non traitée' : 'Nouvelle'; delete d.env; } }
  arr.splice(i, 1); done(`${id} supprimé (brouillon).`);
}

// ----- Notifications (une boîte par rôle) -----
export const bellKey = () => ['magasinier', 'responsable'].includes(state.role) ? 'M1' : state.role === 'escale' ? state.escale : state.role === 'prestataire' ? 'PREST' : state.role === 'achats' ? 'ACHATS' : 'PAB';

// ----- Achats -----
export const daOpen = d => !d.archived && !['Brouillon', 'À approuver'].includes(d.status);
export const requested = code => sum(DAS.filter(daOpen), d => sum(d.lines.filter(l => l.code === code), l => l.qty));
export const BC_STEPS = ['Offre saisie (Achats)', 'Validation des échantillons (magasin)', 'BC émis par le magasin', 'Commande passée (Achats)', 'Réception (magasin)'];
export const bcStep = b => !b ? 2 : b.status === 'Émis par le magasin' ? 4 : b.status === 'Clôturé' ? 6 : 5;
// Quantité non confirmée par le fournisseur : redevient « reste à couvrir »
const shortfall = code => sum(BCS.filter(b => !b.archived), b => sum(b.lines.filter(l => l.code === code && l.conf != null), l => l.qty - l.conf));
export const validatedQty = code => sum(OFFERS.filter(o => !o.archived), o => sum(o.lines.filter(l => l.code === code && l.status === 'Validée'), l => l.vqty)) - shortfall(code);
export const neededCodes = () => [...new Set(DAS.filter(daOpen).flatMap(d => d.lines.map(l => l.code)))];
const lineFrozen = l => l.status === 'En attente' && validatedQty(l.code) >= requested(l.code);
export const lineStatus = l => lineFrozen(l) ? 'Figée' : l.status;
export function offerStatus(o) {
  if (o.lines.every(l => l.bc)) return 'BC émis';
  if (o.lines.some(l => l.bc)) return 'Partiellement commandée';
  if (o.lines.some(l => l.status === 'Validée')) return 'Partiellement validée';
  if (o.lines.every(l => lineStatus(l) !== 'En attente')) return 'Figée';
  return 'En attente validation';
}
export const bcExp = l => l.conf ?? l.qty;
export const bcOut = l => Math.max(0, bcExp(l) - l.accepted);

// ----- Alertes -----
// act : { label, run } — bouton rendu par l'interface. acts = actions disponibles (formulaires).
export function computeAlerts(acts = {}) {
  const out = [];
  ARTICLES.filter(a => a.active).forEach(a => {
    const v = avail(a, PLAN_STORE), z = planZone(a);
    const pl = acts.plan_detail ? { label: 'Planification', run: () => acts.plan_detail(a.code) } : null;
    if (z === 'sous') out.push({ lvl: 'red', tag: 'Stock de sécurité', txt: `${a.code} — ${a.name} : ${fmt(v)} disponibles ESD (sécurité ${fmt(a.minStock)}) • couverture ${cover(a)}`, act: pl });
    else if (z === 'entre') out.push({ lvl: 'amber', tag: 'Point de commande', txt: `${a.code} — ${a.name} : ${fmt(v)} disponibles ESD (point de commande ${fmt(a.cmdPoint)}) • couverture ${cover(a)}`, act: pl });
    ESCALES.forEach(e => { if (escMin(a, e) && avail(a, e) < escMin(a, e)) out.push({ lvl: 'amber', tag: `Stock bas ${e}`, txt: `${e} — ${a.name} : ${fmt(avail(a, e))} (seuil ${escMin(a, e)}, stock cible ${escTarget(a, e)})`, store: e, code: a.code }); });
    a.lots.forEach(l => { if (l.expiry && l.qty > 0 && l.expiry <= ISO_3M) out.push({ lvl: l.expiry < '2026-12-17' ? 'red' : 'amber', tag: 'Péremption < 3 mois', txt: `${a.code} lot ${l.lot} : ${fmt(l.qty)} ${a.unit}, DLC ${frDate(l.expiry)}`, act: isMag() && acts.isolate ? { label: 'Isoler', run: () => acts.isolate(a.code, l.lot) } : null }); });
  });
  planAlerts(acts).forEach(x => out.push(x)); eventAlerts(acts).forEach(x => out.push(x));
  ESCALES.forEach(e => ARTICLES.forEach(a => { const lots = escLots(a, e).filter(x => x.expiry && x.expiry <= ISO_3M); if (!lots.length) return;
    const d = lots.map(x => x.expiry).sort()[0], q = sum(lots, x => x.qty);
    out.push({ lvl: d < '2026-12-17' ? 'red' : 'amber', tag: `Péremption escale ${e}`, txt: `${e} — ${a.name} : ${fmt(q)} ${a.unit} à péremption < 3 mois (lot ${lots[0].lot}, ${frDate(d)})`, store: e, code: a.code,
      act: acts.sortie && (isResp() || (state.role === 'escale' && state.escale === e)) ? { label: 'Rapatrier vers M1', run: () => acts.sortie(e, 'Risque de péremption → magasin central', a.code) } : null }); }));
  BCS.filter(b => ['Commandé', 'Attente remplacement'].includes(b.status) && b.due && parseFr(b.due) < parseFr(TODAY)).forEach(b => out.push({ lvl: 'red', tag: 'Relance achat', txt: `${b.id} (${P(b.supplier).name}) : livraison prévue le ${b.due} dépassée`, act: acts.bc ? { label: 'Voir', run: () => acts.bc(b.id) } : null }));
  ETATS.filter(e => e.status === 'Information attendue').forEach(e => out.push({ lvl: 'red', tag: 'Information attendue', txt: `État du lundi ${STORE(e.store).short} non reçu (dernier état reçu le ${e.last})` }));
  return out;
}

// ----- Calendrier des comptages -----
export const planStatus = p => p.status === 'Planifié' && frToDate(p.date) < frToDate(TODAY) ? 'En retard' : p.status;
export const canLaunch = p => p.status === 'Planifié' && (isMag() || (state.role === 'escale' && state.escale === p.store));
export function planAlerts(acts = {}) {
  const t = frToDate(TODAY), out = [];
  COUNT_PLAN.filter(p => p.status === 'Planifié').forEach(p => {
    const days = Math.round((frToDate(p.date) - t) / 864e5), rem = +((p.reminder.match(/\d+/) || [0])[0]);
    const act = canLaunch(p) && acts.plan ? { label: 'Lancer', run: () => acts.plan(p.id) } : null;
    if (days < 0) out.push({ lvl: 'red', tag: 'Comptage en retard', txt: `${STORE(p.store).short} — ${p.type.toLowerCase()} prévu le ${p.date}, non réalisé`, store: p.store, act });
    else if (days === 0) out.push({ lvl: 'amber', tag: 'Comptage à venir', txt: `${STORE(p.store).short} — ${p.type.toLowerCase()} prévu aujourd'hui`, store: p.store, act });
    else if (rem && days <= rem) out.push({ lvl: 'amber', tag: 'Comptage à venir', txt: `${STORE(p.store).short} — ${p.type.toLowerCase()} le ${p.date} (rappel ${p.reminder})`, store: p.store, act });
  });
  return out;
}

// ----- v6.0 — Calendrier des événements : magasins visibles et rappels des événements planifiés -----
export const calStores = () => state.role === 'escale' ? [state.escale] : state.role === 'prestataire' ? ['PREST_ESD', 'PREST_ROUL'] : ['M1', 'PREST_ESD', 'PREST_ROUL', 'DOUANE', ...ESCALES];
export const canEv = store => isResp() || can('cal_edit') || (state.role === 'escale' && store === state.escale) || (state.role === 'prestataire' && store.startsWith('PREST'));
export function eventAlerts(acts = {}) {
  const t = frToDate(TODAY), out = [];
  EVENTS.filter(e => !e.done && e.reminder !== 'Aucun' && calStores().includes(e.store)).forEach(e => { const days = Math.round((frToDate(e.date) - t) / 864e5), rem = e.reminder === 'Le jour même' ? 0 : +((e.reminder.match(/\d+/) || [0])[0]);
    if (days >= 0 && days <= rem) out.push({ lvl: 'amber', tag: 'Événement à venir', txt: `${e.date} ${e.time} — ${e.title} (${STORE(e.store).short})`, store: e.store, act: acts.event ? { label: 'Ouvrir', run: () => acts.event(e.id) } : null }); });
  return out;
}

// ----- Escales -----
export const COUNT_MAX_DAYS = 7;
export function escSummary(e) {
  const arts = ARTICLES.filter(a => a.active);
  const low = arts.filter(a => escMin(a, e) && avail(a, e) < escMin(a, e));
  const transit = sum(arts, a => transitTo(a.code, e));
  const dems = DEM_ESC.filter(d => d.escale === e && d.status === 'Non traitée');
  const envs = ENVOIS.filter(x => x.dest === e && ['En transit', 'Partiellement reçu'].includes(x.status));
  const last = (LAST_COUNT[e] || '').slice(0, 10), days = last ? (parseFr(TODAY) - parseFr(last)) / 86400000 : 99;
  const etat = low.length ? 'Alerte' : days > COUNT_MAX_DAYS ? `Comptage > ${COUNT_MAX_DAYS} j` : 'OK';
  return { e, low, transit, dems, envs, last: last || '—', days, etat, rank: low.length ? 0 : days > COUNT_MAX_DAYS ? 1 : 2 };
}

// ----- Partenaires : historique des opérations (détail = liste de lignes de texte) -----
export function partnerHistory(id) {
  const p = P(id), rows = [];
  OFFERS.filter(o => o.supplier === id).forEach(o => rows.push([o.date, 'Offre fournisseur', o.id, linesStr(o.lines), offerStatus(o)]));
  BCS.filter(b => b.supplier === id).forEach(b => rows.push([b.date, 'Bon de commande', b.id, linesStr(b.lines), b.status]));
  RECEPTIONS.filter(r => (BCS.find(b => b.id === r.bc) || {}).supplier === id).forEach(r => rows.push([r.date.slice(0, 10), r.replacement ? 'Livraison de remplacement' : 'Réception', `${r.id} / ${r.bl}`, r.lines.map(l => `${A(l.code).name} : ${l.accepted} acceptés, ${l.refused} refusés, ${l.missing} manquants`), 'Enregistrée']));
  if (p.type === 'Prestataire') {
    ENVOIS.filter(e => e.kind === 'PREST').forEach(e => rows.push([e.date.slice(0, 10), 'Livraison au prestataire', e.id, [`→ ${STORE(e.dest).short}`, ...linesStr(e.lines)], e.status]));
    REQ_PREST.forEach(d => rows.push([d.date.slice(0, 10), 'Demande au magasin central', d.id, [d.motif], d.status]));
    ETATS.filter(x => x.date).forEach(x => rows.push([x.date, 'État du lundi', STORE(x.store).short, [`${x.lines.length} ligne(s)`], x.status]));
  }
  return rows.sort((a, b) => parseFr(b[0]) - parseFr(a[0]));
}

// ----- Vols : dotations, estimations -----
// v6.0 — Dotation d'une rotation : colonne de la fiche selon le type de service (+ additif multitronçon), chargée à TNR sur la 1re étape
export function dotationFor(f) {
  if (!f.load || f.cancelled) return [];
  return dotDetail(f).lines.filter(x => x.total > 0).map(x => ({ code: x.code, qty: x.total }));
}
export const qtyIn = (lines, code) => ((lines || []).find(l => l.code === code) || {}).qty || 0;
export const estimate = (dates, code) => sum(FLIGHTS.filter(f => dates.includes(f.date)), f => qtyIn(dotationFor(f), code));
export const used = (dates, code) => sum(FLIGHTS.filter(f => dates.includes(f.date) && f.prepared), f => qtyIn(f.prepared, code));
export const allow = (dates, code) => sum(dates, d => URG_ALLOW[d + '|' + code]);
FLIGHTS.forEach(f => { if (f.load && parseFr(f.date) <= parseFr(TODAY)) f.prepared = dotationFor(f); });
// FICTIF : chariots à bord des rotations du jour pas encore revenues (références visibles à la récupération)
FLIGHTS.filter(f => f.date === TODAY && f.load && f.dep <= '14:30' && !RECOVERIES.some(r => r.flightId === rotLegs(f).slice(-1)[0].id)).forEach(f => { dotationFor(f).filter(l => A(l.code).cat === 'Matériel roulant').forEach(l =>
  ROULANT.filter(u => u.code === l.code && u.store === 'PREST_ROUL' && u.state === 'Utilisable' && !u.flight).slice(0, l.qty).forEach(u => { u.seal = `PP-${54000 + ROULANT.indexOf(u)}`; u.flight = f.id; u.uses++; u.hist.unshift({ d: `${TODAY} ${f.dep}`, t: `Chargé à bord ${f.num} (${rotRoute(f)})`, by: 'Agent ESD (Prestataire)' }); })); f.roulRefs = ROULANT.filter(u => u.flight === f.id).map(u => u.ref); const sl = r => ROULANT.find(u => u.ref === r).seal; f.seals = Object.fromEntries(f.roulRefs.map(r => [r, sl(r)])); f.sealCheck = { at: `${TODAY} ${f.dep}`, by: 'Agent ESD (Prestataire)', res: Object.fromEntries(f.roulRefs.map(r => [r, { read: sl(r), ok: true }])) }; });
export const myFlight = f => isTNR() ? f.fromTNR : f.route.includes(state.escale); // une escale ne voit que ses vols
export const flightLabel = f => `${f.num} ${f.route} (${f.date.slice(0, 5)} ${f.dep})`;
export const mySite = () => state.role === 'pab_recup' ? 'TNR' : state.escale;
export const isPast = f => parseFr(f.date) < parseFr(TODAY) || (f.date === TODAY && f.dep <= (state.clock || '14:30'));

// ----- Tableaux de bord -----
export const storeValue = k => sum(ARTICLES, a => (a.stocks[k] || 0) * a.pricePrev);
export const storeSeuil = (a, k) => k === 'PREST_ESD' && !a.reuse ? a.minStock : ESCALES.includes(k) ? escMin(a, k) : 0;
export const storeLow = (a, k) => a.active && storeSeuil(a, k) > 0 && (k === 'PREST_ESD' ? avail(a, k) <= a.minStock : avail(a, k) < storeSeuil(a, k));
export const fmtShort = v => v >= 1e9 ? (v / 1e9).toFixed(1) + ' Md' : v >= 1e6 ? (v / 1e6).toFixed(1) + ' M' : v >= 1e4 ? Math.round(v / 1e3) + ' k' : fmt(Math.round(v));
export const parseDT = d => { const x = parseFr(d); const m = /(\d{2}):(\d{2})/.exec(d.slice(10)); if (m) x.setHours(+m[1], +m[2]); return x; };

// ---- FICTIF : historiques simulés (le prototype ne conserve que la semaine en cours) ----
const rnd = (seed => () => (seed = (seed * 9301 + 49297) % 233280) / 233280)(42);
export const MONTHS12 = ['déc. 25', 'janv. 26', 'févr. 26', 'mars 26', 'avr. 26', 'mai 26', 'juin 26', 'juil. 26', 'août 26', 'sept. 26', 'oct. 26', 'nov. 26'];
export const MONTHS6 = MONTHS12.slice(6);
export const VALUE_HIST = {}; // FICTIF : valeur de fin de mois par magasin (MGA)
STORES_META.forEach(m => { const cur = storeValue(m.key); VALUE_HIST[m.key] = MONTHS12.map((x, i) => Math.round(cur * (0.78 + i * 0.015 + 0.12 * rnd()))); });
// FICTIF : pertes du mois précédent hors réception / après vol (périmés détruits, écarts d'inventaire inexpliqués)
export const PERTES_EXTRA = [
  { cause: 'Périmés détruits', code: 'ART-045', qty: 60, where: 'M1' }, { cause: 'Périmés détruits', code: 'ART-022', qty: 4, where: 'M1' },
  { cause: "Écarts d'inventaire inexpliqués", code: 'ART-014', qty: 35, where: 'M1' }, { cause: "Écarts d'inventaire inexpliqués", code: 'ART-039', qty: 6, where: 'NOS' }
];
export const lossNovTotal = () => sum(PERTES, p => (p.refuse + p.manquant + p.ecarte) * A(p.code).pricePrev) + sum(PERTES_EXTRA, p => p.qty * A(p.code).pricePrev);
export const LOSS_HIST = MONTHS12.map((x, i) => i === 11 ? lossNovTotal() : Math.round(lossNovTotal() * (0.7 + 0.5 * rnd()))); // FICTIF sauf novembre
export const CONSO_VALUE_HIST = MONTHS12.map(() => Math.round(70e6 + 20e6 * rnd())); // FICTIF : valeur consommée par mois
// FICTIF : flux de dotation sur 6 mois par destination et article (doté / consommé / estimé)
export const FLUX_DESTS = ['PREST_ESD', 'NOS', 'DIE', 'TMM'], FLUX_CODES = ['ART-014', 'ART-022', 'ART-039', 'ART-045', 'ART-051'];
export const FLUX = {};
FLUX_DESTS.forEach(d => { FLUX[d] = {}; FLUX_CODES.forEach(c => {
  const base = d === 'PREST_ESD' ? Math.max(1, Math.round(estimate(WEEK, c) * 4.3)) : c === 'ART-045' ? 0 : escTarget(A(c), d) * 2;
  FLUX[d][c] = MONTHS6.map(() => { const est = Math.round(base * (0.9 + 0.2 * rnd())); const dot = Math.round(est * (d === 'TMM' ? 1.15 + 0.1 * rnd() : 0.95 + 0.1 * rnd())); const con = Math.round(d === 'DIE' ? est * (1.08 + 0.1 * rnd()) : dot * (d === 'TMM' ? 0.75 + 0.1 * rnd() : 0.9 + 0.1 * rnd())); return { est, dot, con }; });
}); });
