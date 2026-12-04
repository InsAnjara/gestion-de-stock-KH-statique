// Utilitaires & règles métier (reprises du prototype, sans HTML).
import {
  TODAY, ISO_3M, STORES_META, ESCALES, ARTICLES, PARTNERS, DELEGATIONS, ENVOIS, MOVEMENTS, BCS, ETATS, LAST_COUNT,
  DAS, OFFERS, FLIGHTS, DOT_STD, CONSO, URG_ALLOW, RECEPTIONS, REQ_PREST, DEM_ESC, PERTES, WEEK
} from '../data/db';
import { state } from '../store';

// ----- Rôles & menus -----
const MENU_MAGASIN = [
  { section: 'Pilotage', items: [['dashboard', 'Tableau de bord'], ['mouvements', 'Historique & corrections']] },
  { section: 'Stock', items: [['stocks', 'Stocks TNR & prestataire'], ['stocks_escales', 'Stocks escales'], ['articles', 'Articles & lots'], ['roulant', 'Matériel roulant & linge'], ['partenaires', 'Fournisseurs & prestataires']] },
  { section: 'Approvisionnement', items: [['achats', "Demandes d'achat & offres"], ['reception', 'Réceptions fournisseur']] },
  { section: 'Transferts', items: [['transfert_prest', 'Livraisons prestataire'], ['dotation_escale', 'Dotations escales']] },
  { section: 'Vols', items: [['vols', 'Programme & dotations vols'], ['recuperations', 'Récupérations après vol'], ['urgences', 'Compléments urgents']] },
  { section: 'Contrôle', items: [['perimes', 'Périmés & retirés (registre)'], ['inventaire', 'Inventaires & comptages']] }
];
const MENU_RESP = MENU_MAGASIN.map(g => ({ ...g, items: g.items.filter(i => i[0] !== 'dashboard') })); // le responsable a ses tableaux de bord
const RESP_MENU = [{ section: 'Pilotage du responsable', items: [['tdb', 'Tableaux de bord']] }, ...MENU_RESP, { section: 'Supervision', items: [['pertes', 'Indicateurs de perte'], ['rapprochement', 'États du lundi (prestataire)'], ['comptes', 'Comptes & suppléants']] }];
export const ROLES = {
  magasinier: { user: 'Rakoto J. (Magasinier)', home: 'dashboard', menu: MENU_MAGASIN },
  responsable: { user: 'Rabe H. (Responsable)', home: 'tdb', menu: RESP_MENU },
  magasinier_s: { user: 'Rasoa M.', supp: 'Magasinier', home: 'dashboard', menu: MENU_MAGASIN },
  responsable_s: { user: 'Andriamanana T.', supp: 'Responsable du magasin', home: 'tdb', menu: RESP_MENU },
  escale: { user: "Chef d'escale", home: 'escale_home', menu: [{ section: 'Escale', items: [['escale_home', 'Stock & notifications'], ['vols_escale', 'Programme des vols'], ['dotation_escale', 'Demandes de dotation'], ['receptions_dest', 'Réceptions à confirmer'], ['urgences', 'Compléments urgents'], ['inventaire', "Comptages de l'escale"]] }] },
  prestataire: { user: 'Agent ESD (Prestataire)', home: 'vols', menu: [{ section: 'Vols', items: [['vols', 'Programme & dotations vols'], ['recuperations', 'Récupérations après vol']] }, { section: 'Stock prestataire', items: [['stocks', 'Stocks ESD & roulant'], ['transfert_prest', 'Demandes au magasin central'], ['receptions_dest', 'Réceptions à confirmer'], ['roulant', 'Matériel roulant & linge']] }] },
  achats: { user: 'Randria K. (Achats)', home: 'achats', menu: [{ section: 'Achats', items: [['achats', 'Demandes reçues & offres'], ['partenaires', 'Fournisseurs'], ['pertes', 'Indicateurs de perte']] }, { section: 'Consultation', items: [['stocks', 'Situation des stocks']] }] },
  prestations: { user: 'Service PAB', home: 'vols', menu: [{ section: 'Prestations à bord', items: [['vols', 'Dotations standard & estimations'], ['recuperations', 'Récupérations'], ['urgences', 'Compléments urgents']] }] }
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
export const parseFr = d => { const [dd, mm, yy] = d.slice(0, 10).split('/').map(Number); return new Date(yy, mm - 1, dd); };
export const addDays = (d, n) => { const x = parseFr(d); x.setDate(x.getDate() + n); return x.toLocaleDateString('fr-FR'); };
export const now = () => TODAY + ' 14:30';
export const delegFor = fonction => DELEGATIONS.find(d => d.fonction === fonction && parseFr(d.from) <= parseFr(TODAY) && parseFr(TODAY) <= parseFr(d.to));
export const isSupp = () => !!ROLES[state.role].supp;
export const suppActive = () => isSupp() && !!delegFor(ROLES[state.role].supp);
export const isMag = () => ['magasinier', 'responsable'].includes(state.role) || suppActive();
export const isResp = () => state.role === 'responsable' || (state.role === 'responsable_s' && suppActive());
export const canAdmin = () => ['magasinier', 'responsable'].includes(state.role); // titulaires uniquement (articles, seuils, partenaires, PV, comptes)
export const me = () => state.role === 'escale' ? `Chef d'escale ${state.escale}` : isSupp() ? `${ROLES[state.role].user} pour le compte de ${(delegFor(ROLES[state.role].supp) || {}).titulaire || '—'}` : ROLES[state.role].user;
export const escMin = (a, e) => (a.esc[e] || {}).min || 0;
export const escTarget = (a, e) => (a.esc[e] || {}).target || 0;
export const mga = n => `${fmt(Math.round(n))} MGA`;
export const myStores = () => isTNR() ? [] : state.role === 'escale' ? [state.escale] : state.role === 'prestataire' ? ['PREST_ESD', 'PREST_ROUL'] : STORES_META.map(s => s.key);
export const avail = (a, s) => (a.stocks[s] || 0) - (a.blocked[s] || 0);
export const addStock = (a, s, q) => { a.stocks[s] = (a.stocks[s] || 0) + q; };
export const cover = a => a.avgDaily > 0 ? Math.floor(avail(a, 'M1') / a.avgDaily) + ' j' : 'non calculable';
export const transitLeft = l => Math.max(0, l.qty - (l.received || 0) - (l.refused || 0));
export const transitTo = (code, store) => sum(ENVOIS.filter(e => ['En transit', 'Partiellement reçu'].includes(e.status) && e.dest === store), e => sum(e.lines.filter(l => l.code === code), transitLeft));
export const byArrival = (x, y) => parseFr(x.arrival) - parseFr(y.arrival);
export const sortedLots = code => [...A(code).lots].filter(l => l.qty > 0).sort(byArrival);
export const firstLot = code => (sortedLots(code)[0] || {}).lot || '';
export const activeCodes = () => ARTICLES.filter(a => a.active).map(a => a.code);
export const linesStr = lines => lines.map(l => `${fmt(l.qty)} × ${A(l.code).name}`);
let SEQ = 110, MSEQ = 10;
export const newId = p => `${p}-2026-0${++SEQ}`;
export const nextMoveNo = () => ++MSEQ;
export function logMove(doc, type, code, store, qty) { MOVEMENTS.unshift({ n: ++MSEQ, doc, date: now(), type, code, store, qty, by: me() }); }
export const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;

// ----- Notifications (une boîte par rôle) -----
export const bellKey = () => ['magasinier', 'responsable', 'magasinier_s', 'responsable_s'].includes(state.role) ? 'M1' : state.role === 'escale' ? state.escale : state.role === 'prestataire' ? 'PREST' : state.role === 'achats' ? 'ACHATS' : 'PAB';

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
    const v = avail(a, 'M1');
    const da = acts.da ? { label: "Demande d'achat", run: () => acts.da(a.code) } : null;
    if (!a.reuse && v <= a.minStock) out.push({ lvl: 'red', tag: 'Stock de sécurité', txt: `${a.code} — ${a.name} : ${fmt(v)} disponibles M1 (sécurité ${fmt(a.minStock)}) • couverture ${cover(a)}`, act: da });
    else if (!a.reuse && v <= a.cmdPoint) out.push({ lvl: 'amber', tag: 'Point de commande', txt: `${a.code} — ${a.name} : ${fmt(v)} disponibles M1 (point de commande ${fmt(a.cmdPoint)}) • couverture ${cover(a)}`, act: da });
    if (a.prestMin && avail(a, 'PREST_ESD') < a.prestMin) out.push({ lvl: 'amber', tag: 'Stock prestataire bas', txt: `ESD — ${a.name} : ${fmt(avail(a, 'PREST_ESD'))} (seuil ${a.prestMin})`, store: 'PREST' });
    ESCALES.forEach(e => { if (escMin(a, e) && avail(a, e) < escMin(a, e)) out.push({ lvl: 'amber', tag: `Stock bas ${e}`, txt: `${e} — ${a.name} : ${fmt(avail(a, e))} (seuil ${escMin(a, e)}, stock cible ${escTarget(a, e)})`, store: e, code: a.code }); });
    a.lots.forEach(l => { if (l.expiry && l.qty > 0 && l.expiry <= ISO_3M) out.push({ lvl: l.expiry < '2026-12-17' ? 'red' : 'amber', tag: 'Péremption < 3 mois', txt: `${a.code} lot ${l.lot} : ${fmt(l.qty)} ${a.unit}, DLC ${frDate(l.expiry)}`, act: isMag() && acts.isolate ? { label: 'Isoler', run: () => acts.isolate(a.code, l.lot) } : null }); });
  });
  BCS.filter(b => ['Commandé', 'Attente remplacement'].includes(b.status) && b.due && parseFr(b.due) < parseFr(TODAY)).forEach(b => out.push({ lvl: 'red', tag: 'Relance achat', txt: `${b.id} (${P(b.supplier).name}) : livraison prévue le ${b.due} dépassée`, act: acts.bc ? { label: 'Voir', run: () => acts.bc(b.id) } : null }));
  ETATS.filter(e => e.status === 'Information attendue').forEach(e => out.push({ lvl: 'red', tag: 'Information attendue', txt: `État du lundi ${STORE(e.store).short} non reçu (dernier état reçu le ${e.last})` }));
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
export function dotationFor(f) {
  if (!f.fromTNR) return [];
  const std = DOT_STD.filter(s => s.ac === f.ac).slice(-1)[0], m = {};
  (std ? std.lines : []).forEach(l => m[l.code] = (m[l.code] || 0) + l.qty);
  Object.entries(CONSO[f.service] || {}).forEach(([c, r]) => m[c] = (m[c] || 0) + Math.ceil(f.pax * r));
  return Object.entries(m).map(([code, qty]) => ({ code, qty }));
}
export const qtyIn = (lines, code) => ((lines || []).find(l => l.code === code) || {}).qty || 0;
export const estimate = (dates, code) => sum(FLIGHTS.filter(f => dates.includes(f.date)), f => qtyIn(dotationFor(f), code));
export const used = (dates, code) => sum(FLIGHTS.filter(f => dates.includes(f.date) && f.prepared), f => qtyIn(f.prepared, code));
export const allow = (dates, code) => sum(dates, d => URG_ALLOW[d + '|' + code]);
FLIGHTS.forEach(f => { if (f.fromTNR && parseFr(f.date) <= parseFr(TODAY)) f.prepared = dotationFor(f); });
export const myFlight = f => isTNR() ? f.fromTNR : f.route.includes(state.escale); // une escale ne voit que ses vols
export const flightLabel = f => `${f.num} ${f.route} (${f.date.slice(0, 5)} ${f.dep})`;

// ----- Tableaux de bord -----
export const storeValue = k => sum(ARTICLES, a => (a.stocks[k] || 0) * a.pricePrev);
export const storeSeuil = (a, k) => k === 'M1' ? a.minStock : k === 'PREST_ESD' ? (a.prestMin || 0) : ESCALES.includes(k) ? escMin(a, k) : 0;
export const storeLow = (a, k) => a.active && !(k === 'M1' && a.reuse) && storeSeuil(a, k) > 0 && (k === 'M1' ? avail(a, k) <= a.minStock : avail(a, k) < storeSeuil(a, k));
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
