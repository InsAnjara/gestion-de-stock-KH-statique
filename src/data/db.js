// Données métier fictives (en mémoire) — reprises du prototype v6.0.
// Les tableaux / objets sont exportés en const et modifiés en place (push / unshift / splice / delete).
const sum = (arr, f) => arr.reduce((t, x) => t + (Number(f(x)) || 0), 0);
const parseFr = d => { const [dd, mm, yy] = d.slice(0, 10).split('/').map(Number); return new Date(yy, mm - 1, dd); };

const TODAY = '03/12/2026', TOMORROW = '04/12/2026';
const WEEK = ['30/11/2026','01/12/2026','02/12/2026','03/12/2026','04/12/2026','05/12/2026','06/12/2026'];
const DAY_NAMES = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
const ISO_TODAY = '2026-12-03', ISO_3M = '2027-03-03';
const STORES_META = [
  { key: 'M1', label: 'Magasin central TNR (M1)', short: 'M1' },
  { key: 'PREST_ESD', label: 'Prestataire Sofitrans — ESD (épicerie, boissons & consommables)', short: 'ESD' },
  { key: 'PREST_ROUL', label: 'Prestataire — Magasin roulant (linge & matériel)', short: 'Roulant' },
  { key: 'DOUANE', label: 'Magasin sous douane TNR', short: 'Douane' },
  { key: 'NOS', label: 'Escale Nosy Be (NOS)', short: 'NOS' },
  { key: 'DIE', label: 'Escale Antsiranana (DIE)', short: 'DIE' },
  { key: 'TMM', label: 'Escale Toamasina (TMM)', short: 'TMM' },
  { key: 'SMS', label: 'Escale Sainte-Marie (SMS)', short: 'SMS' },
  { key: 'MJN', label: 'Escale Majunga (MJN)', short: 'MJN' }
];
// Toute escale avec stock : NOS, DIE, TMM, SMS, MJN ne sont que des exemples (la liste vient du paramétrage des sites)
const ESCALES = STORES_META.filter(m => m.key.length === 3 && m.key !== 'M1').map(m => m.key);
const INV_TYPES = ['Contrôle après sortie', 'Tournant hebdomadaire', 'Inventaire mensuel', 'Inventaire annuel de clôture', 'Comptage exceptionnel'];
const EXC_MOTIFS = ['Suspicion d\'écart', 'Vol / effraction', 'Plomb non conforme', 'Changement de responsable', "Demande d'audit", 'Autre'];

// =========================================================================
// DONNÉES MÉTIER (fictives)
// =========================================================================
const ARTICLES = [
  { code: 'ART-014', name: 'Gobelets carton 20cl logo MD', cat: 'Consommable', unit: 'Pièce', packQty: 50, perishable: false, reuse: false, active: true, minStock: 600, cmdPoint: 1200, avgDaily: 200, escMin: 80, prestMin: 150,
    stocks: { M1: 1200, PREST_ESD: 1500, DOUANE: 150, NOS: 180, DIE: 90, TMM: 110 }, blocked: { M1: 40 },
    lots: [{ lot: 'LOT-26-09A', arrival: '15/09/2026', expiry: '', qty: 500 }, { lot: 'LOT-26-11B', arrival: '20/11/2026', expiry: '', qty: 700 }],
    history: ['01/11/2026 — Création (reprise des fiches de stock)'] },
  { code: 'ART-022', name: 'Jus de fruit exotique 25cl', cat: 'Boisson', unit: 'Boîte (24u)', packQty: 24, perishable: true, reuse: false, active: true, minStock: 100, cmdPoint: 180, avgDaily: 12, escMin: 20, prestMin: 30,
    stocks: { M1: 173, PREST_ESD: 48, DOUANE: 40, NOS: 26, DIE: 18, TMM: 22 }, blocked: { M1: 12 },
    lots: [{ lot: 'LOT-JUS-08', arrival: '10/10/2026', expiry: '2027-01-18', qty: 53 }, { lot: 'LOT-JUS-11', arrival: '25/11/2026', expiry: '2027-06-15', qty: 120 }],
    history: ['01/11/2026 — Création (reprise des fiches de stock)'] },
  { code: 'ART-039', name: 'Collation sucré-salé (pack)', cat: 'Consommable', unit: 'Pack', packQty: 1, perishable: true, reuse: false, active: true, minStock: 120, cmdPoint: 200, avgDaily: 40, escMin: 25, prestMin: 80,
    stocks: { M1: 95, PREST_ESD: 720, NOS: 18, DIE: 20, TMM: 25 }, blocked: {},
    lots: [{ lot: 'LOT-COL-12', arrival: '01/12/2026', expiry: '2026-12-10', qty: 95 }],
    history: ['01/11/2026 — Création (reprise des fiches de stock)'] },
  { code: 'ART-045', name: 'Viennoiserie petit-déjeuner (pack)', cat: 'Consommable', unit: 'Pack', packQty: 1, perishable: true, reuse: false, active: true, minStock: 100, cmdPoint: 180, avgDaily: 60, escMin: 0, prestMin: 80,
    stocks: { M1: 210, PREST_ESD: 160 }, blocked: {},
    lots: [{ lot: 'LOT-VIE-03', arrival: '02/12/2026', expiry: '2026-12-09', qty: 210 }],
    history: ['15/11/2026 — Création (besoin défini par le service PAB)'] },
  { code: 'ART-051', name: 'Serviettes & linge Business', cat: 'Lingerie', unit: 'Lot (10u)', packQty: 10, perishable: false, reuse: true, active: true, minStock: 80, cmdPoint: 150, avgDaily: 0, escMin: 20, prestMin: 0,
    stocks: { M1: 240, PREST_ROUL: 120, NOS: 15, DIE: 20, TMM: 25 }, blocked: {},
    lots: [{ lot: 'LOT-LNG-04', arrival: '04/11/2026', expiry: '', qty: 240 }],
    history: ['01/11/2026 — Création (reprise des fiches de stock)'] },
  { code: 'ART-088', name: 'Chariot repas standard', cat: 'Matériel roulant', unit: 'Unité', packQty: 1, perishable: false, reuse: true, active: true, minStock: 35, cmdPoint: 45, avgDaily: 0, escMin: 5, prestMin: 0,
    stocks: { M1: 39, PREST_ROUL: 24, NOS: 8, DIE: 6, TMM: 6 }, blocked: {},
    lots: [{ lot: 'PARC-CH-01', arrival: '01/01/2026', expiry: '', qty: 39 }],
    history: ['01/11/2026 — Création (reprise des fiches de stock)'] },
  { code: 'ART-030', name: 'Eau minérale 50cl', cat: 'Boisson', unit: 'Bouteille', packQty: 24, perishable: true, reuse: false, active: true, minStock: 300, cmdPoint: 600, avgDaily: 90, escMin: 30, prestMin: 120,
    stocks: { M1: 1440, PREST_ESD: 800, NOS: 90, DIE: 60, TMM: 70 }, blocked: {},
    lots: [{ lot: 'LOT-EAU-10', arrival: '05/10/2026', expiry: '2027-01-20', qty: 440 }, { lot: 'LOT-EAU-11', arrival: '18/11/2026', expiry: '2027-09-30', qty: 1000 }],
    history: ['01/11/2026 — Création (reprise des fiches de stock)'] }
];

// =========================================================================
// v6.0 — CATALOGUE ISSU DE LA FICHE « NLLE DOTATION SUR VOL ATR — MCAR AIRLINES SEP26 v2 » (valable au 23/09/2026)
// Une ligne de la fiche = un article. Colonnes : BF, CF, BF/BF, BF/CF, CF/CF, TMM/Club, Additif multitronçon (> 50 min).
// Cellule : « 4 » quantité ; « 1*-3 » 1 si service BF, 3 sinon ; « 2* » 2 si service BF, rien sinon ; « j/y/dot » boissons et gobelets (J/C, Y/C, DOT).
// Les quantités x - (y) de la fiche sont déjà additionnées (guide de lecture rectifié).
// Drapeaux : p périssable, c « selon commande / selon nb PEQ » (ajustable au J-1), k Serviette Kiosé (+2 si multitronçon), a par appareil
// =========================================================================
const FD_FAMS = ['', 'Boissons', 'Épiceries', 'Nécessaire toilette & nettoyage', 'Matériel & consommables divers pour armement', 'Matériel & consommables pour prestations', 'Matériel de service'];
const FICHE_ROWS = [
  // [code existant, désignation, famille, catégorie, public, unité, drapeaux, 'BF|CF|BFBF|BFCF|CFCF|TMM|ADD']
  ['ART-101', 'Sainto 1,5L', 1, 'Boisson', 'PAX', 'Bouteille', 'p', '2/2/4|1/2/3|4/4/8|4/6/10|2/4/6|2/–/2|1*-1/0*-2/1*-3'],
  ['ART-030', 'Eau Vive 150 cl', 1, 'Boisson', 'PEQ', 'Bouteille', 'pc', '4|4|4|4|4|4|4'],
  ['ART-102', 'World / Coca Cola 1,5L', 1, 'Boisson', 'PAX', 'Bouteille', 'p', '2/–/2|1/1/2|2/1/3|2/4/6|1/3/4|1/–/1|1*-1/0*-1/1*-2'],
  ['ART-103', 'Ice Tea Pêche 1L', 1, 'Boisson', 'PAX', 'Bouteille', 'p', '2/1/3|1/1/2|4/2/6|3/3/6|1/2/3|1/–/1|1*-1/1*-1/2*-2'],
  ['ART-104', 'Eau gazeuse Cristal 1,5L', 1, 'Boisson', 'PAX', 'Bouteille', 'p', '2/–/2|1/–/1|1/–/2|2/2/4|1/1/2|1/–/1|1*-1/–/1*-1'],
  ['ART-022', 'Jus cocktail de fruits 1L', 1, 'Boisson', 'PAX', 'Bouteille', 'p', '2/1/3|1/2/3|4/2/6|3/4/7|2/3/5|1/–/1|1*-1/1*-2/2*-3'],
  ['ART-105', 'Jus de pomme 1L', 1, 'Boisson', 'PAX', 'Bouteille', 'p', '2/1/3|1/2/3|4/2/6|3/4/7|2/3/5|1/–/1|1*-1/1*-2/2*-3'],
  ['ART-106', 'Café Lyo 25 g', 2, 'Consommable', 'PAX', 'Sachet', 'p', '4||7|2||2*|2*'],
  ['ART-107', 'Café Lyo 1,6 g', 2, 'Consommable', 'PAX', 'Stick', 'p', '|10||10|10|10|'],
  ['ART-108', "Chocolat Rob'Quick", 2, 'Consommable', 'PAX', 'Boîte', 'p', '2||2|1||1*|1*'],
  ['ART-109', 'Lait non sucré 410 g', 2, 'Consommable', 'PAX', 'Boîte', 'p', '2||2|1||1*|1*'],
  ['ART-110', 'Thé PM', 2, 'Consommable', 'PAX', 'Sachet', 'p', '10|5|10|6|5|5|5*'],
  ['ART-111', 'Sucre (sachet)', 2, 'Consommable', 'PAX', 'Sachet', 'p', '20|5|10|10|10|10*-5|0*-5'],
  ['ART-112', 'Lait (sachet)', 2, 'Consommable', 'PEQ', 'Sachet', 'p', '2|2|2|2|2|2|2'],
  ['ART-113', 'Sel (sachet)', 2, 'Consommable', 'PEQ', 'Sachet', '', '2|2|2|2|2|2|2'],
  ['ART-114', 'Poivre (sachet)', 2, 'Consommable', 'PEQ', 'Sachet', '', '2|2|2|2|2|2|2'],
  ['ART-115', 'Papier hygiénique', 3, 'Consommable', '', 'Rouleau', '', '1|1|2|2|2|2|1'],
  ['ART-116', 'Serviette distributeur', 3, 'Consommable', '', 'Pièce', '', '50|50|75|75|75|50|50'],
  ['ART-117', 'Flacon de savon liquide', 3, 'Consommable', '', 'Flacon', 'a', '1|1|1|1|1|1|'],
  ['ART-118', 'Sac poubelle', 3, 'Consommable', '', 'Pièce', '', '3|3|6|6|6|4|2'],
  ['ART-119', 'Pelle', 3, 'Matériel', '', 'Unité', 'a', '1|1|1|1|1|1|'],
  ['ART-120', 'Balayette', 3, 'Matériel', '', 'Unité', 'a', '1|1|1|1|1|1|'],
  ['ART-121', 'Serpillère', 3, 'Matériel', '', 'Unité', '', '1|1|1|1|1|1|'],
  ['ART-122', 'Gants jetables (paire)', 3, 'Consommable', 'PEQ', 'Paire', 'c', '5|5|5|5|5|5|2'],
  ['ART-123', 'Voiture boisson ATLAS', 4, 'Matériel roulant', '', 'Unité', '', '1|1|1|1|1|1|'],
  ['ART-124', 'Armoire ATLAS', 4, 'Matériel roulant', '', 'Unité', '', '4|4|4|4|4|4|'],
  ['ART-125', 'Thermos 5L', 4, 'Matériel', '', 'Unité', '', '1||1|1||1*|'],
  ['ART-126', 'Thermos 1,5L', 4, 'Matériel', '', 'Unité', '', '2|1|2|2|2|1|'],
  ['ART-127', 'Verseuse plastique avec couvercle', 4, 'Matériel', '', 'Unité', '', '3||3|3||3*|'],
  ['ART-128', 'Tiroir ATLAS', 4, 'Matériel', '', 'Unité', '', '6|6|10|10|4|4|4'],
  ['ART-129', 'Bac à bonbons', 4, 'Matériel', '', 'Unité', '', '2|2|2|2|2|2|'],
  ['ART-130', 'Mélangeur', 4, 'Matériel', '', 'Unité', '', '1||1|1||1*|'],
  ['ART-131', 'Pince à glace', 4, 'Matériel', '', 'Unité', 'a', '1|1|1|1|1|1|'],
  ['ART-132', 'Jardinière', 4, 'Matériel', '', 'Unité', '', '1|1|1|1|1|1|'],
  ['ART-014', 'Gobelet carton', 4, 'Consommable', 'PAX', 'Pièce', '', '40/130/170|15/–/15|40/260/300|40/140/180|15/–/15|15-25*/–/15-25*|10*-15/65*/75*-10'],
  ['ART-133', 'Gobelet plastique', 4, 'Consommable', 'PAX', 'Pièce', '', '20/55/75|25/75/100|50/175/225|55/220/275|30/145/175|30/–/30|10*-15/40*-60/50*-75'],
  ['ART-134', 'Plomb plastique (dont 2 réserve)', 4, 'Consommable', '', 'Pièce', '', '8|8|8|8|8|6|4'],
  ['ART-135', 'Sac vomitoire (dont 15 réserve)', 4, 'Consommable', 'PAX', 'Pièce', '', '85|85|85|85|85|85|15'],
  ['ART-051', 'Têtière (dont 20 réserve)', 5, 'Lingerie', 'PAX', 'Pièce', '', '85|85|85|85|85|85|15'],
  ['ART-136', 'Sachet plastique (glaçon)', 5, 'Consommable', '', 'Pièce', '', '3|3|3|3|3|3|2'],
  ['ART-137', 'Serviette ouatée', 5, 'Consommable', 'PAX', 'Pièce', '', '100|100|200|200|200|100|100'],
  ['ART-138', 'Kit 3/1', 5, 'Consommable', 'PAX', 'Kit', '', '|10||10|10|10|0*-10'],
  ['ART-139', 'Kit 5/1 PEQ (réserve)', 5, 'Consommable', 'PEQ', 'Kit', '', '2|2|2|2|2|2|2'],
  ['ART-140', 'Bombe désodorisante', 5, 'Consommable', '', 'Unité', 'a', '1|1|1|1|1|1|'],
  ['ART-141', "Éliminateur d'odeur", 5, 'Consommable', '', 'Unité', 'a', '1|1|1|1|1|1|'],
  ['ART-142', 'Serviette Kiosé', 5, 'Lingerie', 'PEQ', 'Pièce', 'k', '6|6|6|6|6|6|'],
  ['ART-143', 'Insecticide', 5, 'Consommable', '', 'Unité', '', '1|1|1|1|1|1|'],
  ['ART-045', 'Mealbox 1/6', 5, 'Consommable', 'PAX', 'Box', 'pc', '10|10|20|20|20|20|10'],
  ['ART-039', 'Kit BF 3/1', 5, 'Consommable', 'PAX', 'Kit', 'p', '72||144|72||20*|72*'],
  ['ART-144', 'Plateau 1/1 avec nappe 1/1', 5, 'Matériel', 'PAX', 'Unité', 'c', '4|4|4|4|4|4|2'],
  ['ART-145', 'Tiroir ATLAS avec nappe 1/1', 5, 'Matériel', 'PAX', 'Unité', 'c', '7|7|7|7|7||3'],
  ['ART-088', 'Voiture repas ATLAS', 5, 'Matériel roulant', 'PAX', 'Unité', '', '2|2|2|2|2|2|'],
  ['ART-146', 'Armoire repas ATLAS (si VRA full)', 5, 'Matériel roulant', 'PAX', 'Unité', '', '||||||3'],
  ['ART-147', 'Plateau 1/1 (équipage)', 5, 'Matériel', 'PEQ', 'Unité', 'c', '4|4|4|4|4|4|4'],
  ['ART-148', 'Nappe antidérapante 1/1', 5, 'Lingerie', 'PEQ', 'Pièce', 'c', '4|4|4|4|4|4|4'],
  ['ART-149', 'Cassolette alu', 5, 'Consommable', 'PEQ', 'Pièce', 'c', '8|8|8|8|8|8|8'],
  ['ART-150', 'Ravier consommable', 5, 'Consommable', 'PEQ', 'Pièce', 'c', '4|8|4|8|8|8|4'],
  ['ART-151', 'Kit 5/1 PEQ', 5, 'Consommable', 'PEQ', 'Kit', 'c', '8|8|8|8|8|8|4'],
  ['ART-152', 'Plateau 1/1 avec nappe antidérapante', 6, 'Matériel', '', 'Unité', '', '2|2|2|2|2|2|'],
  ['ART-153', 'Plateau 1/2 avec nappe antidérapante', 6, 'Matériel', '', 'Unité', '', '2|2|2|2|2|2|']
];
const FD_COLS0 = ['BF', 'CF', 'BFBF', 'BFCF', 'CFCF', 'TMM', 'ADD'];
function cellQ(spec, bf) {
  spec = String(spec ?? '').trim(); if (!spec || spec === '–' || spec === '-') return 0;
  let m;
  if ((m = spec.match(/^(\d+)\*\s*-\s*(\d+)$/))) return bf ? +m[1] : +m[2];
  if ((m = spec.match(/^(\d+)\s*-\s*(\d+)\*$/))) return bf ? +m[2] : +m[1];
  if ((m = spec.match(/^(\d+)\*$/))) return bf ? +m[1] : 0;
  const n = parseFloat(spec.replace(',', '.')); return isNaN(n) ? 0 : n;
}
const FD_ROWS0 = {}, FD_JY0 = {};
FICHE_ROWS.forEach(([code, , , , , , , cells]) => { FD_ROWS0[code] = {}; cells.split('|').forEach((c, i) => { const p = c.split('/'); if (p.length === 3) { FD_ROWS0[code][FD_COLS0[i]] = p[2] === '–' ? '' : p[2]; (FD_JY0[code] = FD_JY0[code] || {})[FD_COLS0[i]] = `${p[0]}/${p[1]}`; } else FD_ROWS0[code][FD_COLS0[i]] = c === '–' ? '' : c; }); });
// Catalogue : les 7 articles déjà utilisés par les données fictives gardent leur code ; les autres lignes de la fiche deviennent des articles
(function buildCatalog() {
  const PRICE = { Boisson: 3500, Consommable: 600, Matériel: 45000, 'Matériel roulant': 850000, Lingerie: 8500 };
  FICHE_ROWS.forEach(([code, name, fam, cat, aud, unit, fl], k) => {
    const q = Math.max(...FD_COLS0.slice(0, 6).map(c => cellQ(FD_ROWS0[code][c], true))) || cellQ(FD_ROWS0[code].ADD, true) || 1;
    const props = { name, fam, cat, aud, unit, perishable: fl.includes('p'), cmd: fl.includes('c'), kiose: fl.includes('k'), parApp: fl.includes('a'), reuse: ['Matériel', 'Matériel roulant', 'Lingerie'].includes(cat) };
    let a = ARTICLES.find(x => x.code === code);
    if (a) { Object.assign(a, props); return; }
    const daily = Math.ceil(q * 9), reuse = props.reuse, dotkk = !reuse && (fam <= 2 || ['ART-133', 'ART-137', 'ART-116'].includes(code));
    const m1 = reuse ? Math.ceil(q * 3) : daily * 20, esd = reuse ? 0 : daily * (3 + (k % 4)), roul = reuse ? Math.ceil(q * 10) : 0;
    const stocks = { M1: m1, ...(esd ? { PREST_ESD: esd } : {}), ...(roul ? { PREST_ROUL: roul } : {}) };
    if (dotkk) ESCALES.forEach((e, i) => stocks[e] = Math.ceil(q * (1.2 + (i % 3) * 0.4)));
    const exp = props.perishable ? `2027-0${2 + (k % 7)}-${String(10 + (k % 18)).padStart(2, '0')}` : '';
    ARTICLES.push({ code, ...props, packQty: cat === 'Boisson' ? 6 : 1, active: true, minStock: reuse ? 0 : daily * 2, cmdPoint: reuse ? 0 : daily * 4, avgDaily: reuse ? 0 : daily,
      escMin: dotkk ? Math.ceil(q * 0.8) : 0, prestMin: reuse ? 0 : daily * 2, stocks, blocked: {},
      lots: [{ lot: `LOT-${code.slice(-3)}-11`, arrival: '20/11/2026', expiry: exp, qty: m1 }], history: ['23/09/2026 — Création (fiche de dotation ATR SEP26 v2)'], p0: Math.round(PRICE[cat] * (0.6 + (k % 5) * 0.2)) });
  });
  ARTICLES.sort((x, y) => (x.fam || 9) - (y.fam || 9) || x.code.localeCompare(y.code));
})();

// Prix moyen pondéré (PMP) courant et PMP arrêté au 30/11/2026 (valorisation du mois précédent)
const PMP = { 'ART-030': [1200, 1180], 'ART-014': [450, 445], 'ART-022': [36000, 35800], 'ART-039': [12000, 12000], 'ART-045': [6000, 5950], 'ART-051': [8500, 8500], 'ART-088': [850000, 850000] };
const ESC_TARGET = { 'ART-030': 120, 'ART-014': 250, 'ART-022': 40, 'ART-039': 60, 'ART-045': 0, 'ART-051': 40, 'ART-088': 8 };
// FICTIF : stocks des escales Sainte-Marie et Majunga (étapes des rotations régionales TNR → La Réunion → SMS / MJN → TNR)
const NEW_ESC = { 'ART-014': [70, 140], 'ART-022': [12, 30], 'ART-039': [14, 35], 'ART-051': [10, 30], 'ART-088': [3, 7], 'ART-030': [40, 85] };
// Fiche denrée : récupérable (rendue non entamée), sous emballage, chaîne du froid (+ « périssable » = date limite)
const DENREE = { 'ART-014': { recup: true, pack: true }, 'ART-022': { recup: true, pack: true, cold: true }, 'ART-039': { recup: true, pack: true }, 'ART-045': { recup: true, pack: true }, 'ART-030': { recup: true, pack: true } };
ARTICLES.forEach(a => { if (NEW_ESC[a.code]) [a.stocks.SMS, a.stocks.MJN] = NEW_ESC[a.code]; a.recov = {}; a.hold = {}; Object.assign(a, { recup: false, pack: false, cold: false }, DENREE[a.code] || {}); });
ARTICLES.forEach(a => { [a.price, a.pricePrev] = PMP[a.code] || [a.p0, Math.round(a.p0 * 0.99)]; a.esc = {}; ESCALES.forEach(e => a.esc[e] = { min: a.escMin || 0, target: ESC_TARGET[a.code] ?? (a.escMin ? a.escMin * 2 : 0) }); delete a.escMin; });
const VALO_DATE = '30/11/2026';

const LAST_COUNT = { SMS: '29/11/2026', MJN: '27/11/2026', M1: '02/12/2026 (tournant hebdo.)', PREST_ESD: '30/11/2026 (état du lundi)', PREST_ROUL: '23/11/2026 (état du lundi)', DOUANE: '30/11/2026', NOS: '28/11/2026', DIE: '28/11/2026', TMM: '21/11/2026' };

const PARTNERS = [
  { id: 'PART-01', name: 'SofiBoissons & Catering', type: 'Fournisseur', contact: 'Service commercial', phone: '+261 20 22 410 00', email: 'commercial@sofiboissons.mg', address: 'Ankorondrano, Antananarivo', nif: '4001 234 567', active: true },
  { id: 'PART-02', name: 'PackMada Industries', type: 'Fournisseur', contact: 'Bureau des ventes', phone: '+261 20 22 518 20', email: 'ventes@packmada.mg', address: 'Zone Forello, Tanjombato', nif: '4002 876 110', active: true },
  { id: 'PART-03', name: 'MadaFood Distribution', type: 'Fournisseur', contact: 'Mme Ravao', phone: '+261 34 05 220 14', email: 'ravao@madafood.mg', address: 'Andraharo, Antananarivo', nif: '4003 552 019', active: true },
  { id: 'PART-04', name: 'Sofitrans (prestataire et fournisseur)', type: 'Prestataire', contact: 'Exploitation sol TNR', phone: '+261 20 22 790 12', email: 'exploitation@resto-tnr.mg', address: 'Aéroport Ivato', nif: '4004 118 300', active: true }
];

const DAS = [
  { id: 'DA-2026-0043', date: '03/12/2026', by: 'Rakoto J. (Magasinier)', approvedBy: '', wanted: '15/12/2026', status: 'À approuver', lines: [{ code: 'ART-014', qty: 2000 }] },
  { id: 'DA-2026-0042', date: '02/12/2026', by: 'Rabe H. (Responsable)', approvedBy: 'Rabe H.', wanted: '12/12/2026', status: 'Transmise', lines: [{ code: 'ART-022', qty: 40 }, { code: 'ART-045', qty: 300 }] },
  { id: 'DA-2026-0041', date: '01/12/2026', by: 'Rakoto J. (Magasinier)', approvedBy: 'Rabe H.', wanted: '10/12/2026', status: 'Transmise', lines: [{ code: 'ART-039', qty: 400 }, { code: 'ART-022', qty: 80 }] },
  { id: 'DA-2026-0036', date: '24/11/2026', by: 'Rabe H. (Responsable)', approvedBy: 'Rabe H.', wanted: '01/12/2026', status: 'Commandée', archived: true, lines: [{ code: 'ART-022', qty: 10 }, { code: 'ART-051', qty: 150 }] }
];

const OFFERS = [
  { id: 'OFF-2026-0018', supplier: 'PART-03', date: '03/12/2026', delay: 3, sample: true, note: '', lines: [{ code: 'ART-039', qty: 250, price: 11500, status: 'En attente' }, { code: 'ART-045', qty: 300, price: 6000, status: 'En attente' }] },
  { id: 'OFF-2026-0017', supplier: 'PART-01', date: '02/12/2026', delay: 2, sample: true, note: 'Échantillons déposés au magasin central le 02/12.', lines: [{ code: 'ART-039', qty: 400, price: 12000, status: 'En attente' }, { code: 'ART-022', qty: 120, price: 35000, status: 'En attente' }] },
  { id: 'OFF-2026-0013', supplier: 'PART-02', date: '25/11/2026', delay: 7, sample: true, archived: true, lines: [{ code: 'ART-051', qty: 150, price: 8500, status: 'Validée', vqty: 150, bc: 'BC-2026-0084' }] },
  { id: 'OFF-2026-0012', supplier: 'PART-01', date: '25/11/2026', delay: 5, sample: true, archived: true, lines: [{ code: 'ART-022', qty: 10, price: 36000, status: 'Validée', vqty: 10, bc: 'BC-2026-0086' }] }
];

const BCS = [
  { id: 'BC-2026-0086', supplier: 'PART-01', offer: 'OFF-2026-0012', date: '26/11/2026', delay: 5, due: '01/12/2026', status: 'Attente remplacement', ref: 'CF-SOF-778', orderedBy: 'Randria K. (Achats)', dueHist: [], archived: true, lines: [{ code: 'ART-022', qty: 10, conf: 10, price: 36000, accepted: 6, refused: 2, missing: 2 }] },
  { id: 'BC-2026-0084', supplier: 'PART-02', offer: 'OFF-2026-0013', date: '27/11/2026', delay: 7, due: '03/12/2026', status: 'Commandé', ref: 'CF-PM-5521', orderedBy: 'Randria K. (Achats)', dueHist: [{ from: '04/12/2026', to: '03/12/2026', motif: 'Livraison avancée par le fournisseur', date: '02/12/2026 10:00', by: 'Randria K. (Achats)' }], archived: true, lines: [{ code: 'ART-051', qty: 150, conf: 150, price: 8500, accepted: 0, refused: 0, missing: 0 }] }
];

const RECEPTIONS = [
  { id: 'REC-2026-0031', bc: 'BC-2026-0086', date: '01/12/2026 09:10', bl: 'BL-SOF-9921', blFile: 'BL-SOF-9921.pdf', agents: 'Rakoto J. + Rasoa M.', signer: 'Rabe H. (Responsable)', replacement: false,
    lines: [{ code: 'ART-022', expected: 10, delivered: 8, accepted: 6, refused: 2, missing: 2, fRef: 'photo_cartons_ecrases.jpg', fMiss: 'BL_annote_manque.pdf' }] }
];

const REQ_PREST = [
  { id: 'DMP-2026-0009', store: 'PREST_ESD', date: '03/12/2026 10:20', by: 'Agent ESD', motif: 'Alerte stock bas ESD (viennoiseries)', status: 'Nouvelle', lines: [{ code: 'ART-045', qty: 120 }, { code: 'ART-022', qty: 15 }] },
  { id: 'DMP-2026-0008', store: 'PREST_ESD', date: '03/12/2026 07:30', by: 'Agent ESD', motif: 'Alerte stock bas ESD (jus)', status: 'Traitée', env: 'ENV-2026-0103', lines: [{ code: 'ART-022', qty: 10 }] },
  { id: 'DMP-2026-0007', store: 'PREST_ESD', date: '02/12/2026 17:10', by: 'Agent ESD', motif: 'Préparation semaine', status: 'Traitée', env: 'ENV-2026-0101', lines: [{ code: 'ART-039', qty: 65 }, { code: 'ART-014', qty: 200 }] }
];

const DEM_ESC = [
  { id: 'DES-2026-0021', escale: 'DIE', date: '03/12/2026 09:40', urgency: 'Normale', motif: 'Alerte stock bas (jus, collations)', status: 'Non traitée', lines: [{ code: 'ART-022', qty: 12 }, { code: 'ART-039', qty: 30 }] },
  { id: 'DES-2026-0020', escale: 'TMM', date: '02/12/2026 17:05', urgency: 'Haute', motif: 'Dotation mensuelle + hausse de trafic', status: 'Non traitée', lines: [{ code: 'ART-014', qty: 150 }, { code: 'ART-051', qty: 5 }] },
  { id: 'DES-2026-0019', escale: 'NOS', date: '02/12/2026 08:30', urgency: 'Normale', motif: 'Dotation mensuelle', status: 'Traitée', env: 'ENV-2026-0102', lines: [{ code: 'ART-022', qty: 20 }, { code: 'ART-014', qty: 100 }] }
];

const ENVOIS = [
  { id: 'ENV-2026-0103', kind: 'PREST', dest: 'PREST_ESD', src: 'DMP-2026-0008', parent: '', date: '03/12/2026 08:05', status: 'Brouillon', motif: 'Demande prestataire DMP-2026-0008', lines: [{ code: 'ART-022', qty: 10, lot: 'LOT-JUS-08' }] },
  { id: 'ENV-2026-0101', kind: 'PREST', dest: 'PREST_ESD', src: 'DMP-2026-0007', parent: '', date: '03/12/2026 07:45', status: 'En transit', motif: 'Demande prestataire DMP-2026-0007', lines: [{ code: 'ART-039', qty: 65, lot: 'LOT-COL-12' }, { code: 'ART-014', qty: 200, lot: 'LOT-26-09A' }] },
  { id: 'ENV-2026-0102', kind: 'ESCALE', dest: 'NOS', src: 'DES-2026-0019', parent: '', date: '02/12/2026 16:20', flight: 'MD312 du 03/12/2026', status: 'En transit', motif: 'Demande escale DES-2026-0019', lines: [{ code: 'ART-022', qty: 20, lot: 'LOT-JUS-08' }, { code: 'ART-014', qty: 100, lot: 'LOT-26-09A' }] },
  { id: 'ENV-2026-0098', kind: 'PREST', dest: 'PREST_ROUL', src: 'DMP-2026-0005', parent: '', date: '02/12/2026 15:20', status: 'Écart justifié', motif: 'Demande prestataire DMP-2026-0005', lines: [{ code: 'ART-051', qty: 12, lot: 'LOT-LNG-04', received: 10, refused: 0 }], justif: 'PV_ecart_ROUL_0212.pdf', cause: 'Colis incomplet à l\'arrivée', receivedBy: 'Agent Roulant', receivedAt: '02/12/2026 16:40' },
  { id: 'ENV-2026-0099', kind: 'ESCALE', dest: 'DIE', src: 'DES-2026-0017', parent: '', date: '01/12/2026 15:00', flight: 'MD324 du 02/12/2026', status: 'Reçu conforme', motif: 'Demande escale DES-2026-0017', lines: [{ code: 'ART-039', qty: 40, lot: 'LOT-COL-12', received: 40, refused: 0 }], receivedBy: "Chef d'escale DIE", receivedAt: '02/12/2026 10:05' }
];

const NOTIFS = [
  { to: 'M1', date: '03/12/2026 07:00', text: 'Comptage en retard : inventaire mensuel ESD prévu le 30/11/2026 non réalisé.' },
  { to: 'NOS', date: '03/12/2026 07:00', text: 'Rappel : inventaire mensuel NOS planifié le 05/12/2026 (J-2).' },
  { to: 'NOS', date: '03/12/2026 13:10', text: 'Alerte de seuil : Collation sucré-salé (18, seuil 25) et Serviettes & linge Business (15, seuil 20) sous le seuil. Créez la demande de dotation préremplie depuis l\'alerte.' },
  { to: 'NOS', date: '02/12/2026 16:25', text: 'Demande DES-2026-0019 traitée : envoi ENV-2026-0102 mis à bord du vol MD312 du 03/12/2026 (fret).' },
  { to: 'M1', date: '02/12/2026 16:45', text: 'Écart à la réception de ENV-2026-0098 (Roulant) : 2 lots de linge non reçus, justificatif joint.' },
  { to: 'PREST', date: '03/12/2026 07:45', text: 'Envoi ENV-2026-0101 en transit vers ESD : réception à confirmer.' }
];

const URGENTS = [
  { id: 'URG-2026-0010', escale: 'NOS', flight: 'MD313 NOS → TNR (03/12 09:30)', flightId: 'MD313-0312', date: TODAY, time: '11:40', by: "Chef d'escale NOS", createdBy: "Chef d'escale NOS", motif: 'Retard de vol', wait: 150, pax: 58, status: 'Brouillon', lines: [{ code: 'ART-030', qty: 12 }, { code: 'ART-014', qty: 60 }] },
  { id: 'URG-2026-0009', escale: 'DIE', flight: 'MD325 DIE → TNR (03/12 12:40)', flightId: 'MD325-0312', date: TODAY, time: '13:05', by: "Chef d'escale DIE", createdBy: "Chef d'escale DIE", motif: 'Panne', wait: 190, pax: 50, status: 'Validé', validatedBy: "Chef d'escale DIE", validatedAt: '03/12/2026 13:10', lines: [{ code: 'ART-022', qty: 6, lot: 'LOT-JUS-11' }, { code: 'ART-039', qty: 20, lot: 'LOT-COL-12' }] },
  { id: 'URG-2026-0008', escale: 'SMS', flight: 'MD083 SMS → TNR (02/12 10:10)', flightId: 'MD083-0212', date: '02/12/2026', time: '12:20', by: "Chef d'escale SMS", createdBy: "Chef d'escale SMS", motif: "Changement d'appareil", wait: 95, pax: 80, status: 'Validé', validatedBy: "Chef d'escale SMS", validatedAt: '02/12/2026 12:30', dem: 'DES-2026-0018', lines: [{ code: 'ART-030', qty: 24 }] }
];
const URG_ALLOW = {}; // `${date}|${code}` -> quantité autorisée en plus de l'estimation

// ---- Paramétrage des dotations (service PAB) — données FICTIVES ----
const CAPA = { AT7: { pax: 70, crew: 4 }, B737: { pax: 162, crew: 6 } }; // la dotation est toujours calculée sur la capacité maximale
// Types de vol (paramétrables) : personnes servies = capacité passagers ou équipage, + un nombre fixe
const TYPES_VOL = [
  { name: 'Passager', base: 'pax', extra: 0, note: 'Vol principal : capacité maximale passagers' },
  { name: 'Fret', base: 'crew', extra: 0, note: 'Équipage seul' },
  { name: 'Evasan', base: 'crew', extra: 4, note: '2 patients + 2 accompagnants' }
];
const TV = n => TYPES_VOL.find(t => t.name === n) || TYPES_VOL[0];
const personsFor = f => { const t = TV(f.type), c = CAPA[f.ac] || { pax: 0, crew: 0 }; return (t.base === 'pax' ? c.pax : c.crew) + (+t.extra || 0); };
const typeRule = n => { const t = TV(n); return `${t.base === 'pax' ? 'capacité passagers' : 'équipage'}${+t.extra ? ` + ${t.extra}` : ''}${t.note ? ` — ${t.note}` : ''}`; };
// ---- v6.0 — Plages horaires, types de service (colonnes de la fiche) et fiche de dotation par appareil ----
// Plage horaire : choisie par l'heure de départ de chaque tronçon (TNR compris). Un départ de TNR vers une escale « forcée » est toujours servi dans cette plage.
const PLAGES = [
  { code: 'BF', label: 'Break Fast (petit-déjeuner)', from: '03:30', to: '08:30', force: 'MJN, MOQ, SMS' },
  { code: 'CF', label: 'Collation froide', from: '08:30', to: '03:30', force: '' }
];
const inPlage = (t, p) => p.from <= p.to ? t >= p.from && t < p.to : t >= p.from || t < p.to;
const plageOf = t => (PLAGES.find(p => inPlage(t, p)) || PLAGES[0]).code;
const splitCodes = s => String(s || '').toUpperCase().split(/[\s,;]+/).filter(Boolean);
const forcedPlage = f => f.route.startsWith('TNR') ? PLAGES.find(p => splitCodes(p.force).includes(f.route.split(' → ')[1])) : null;
const legPlage = f => (forcedPlage(f) || {}).code || plageOf(f.dep);
const trancheOf = plageOf; // compatibilité : les anciennes « tranches horaires » sont remplacées par les plages
// Types de service = colonnes de la fiche. mode 1 : un tronçon ; 2 : aller / retour ; esc : rotation passant par une escale ; add : additif
const SVC_TYPES = [
  { code: 'BF', label: 'SCE BF std et (MJN-MOQ-SMS)', short: 'BF std', mode: '1', p1: 'BF', p2: '', esc: '', note: 'Un tronçon au départ en plage BF (tout départ de TNR vers MJN, MOQ ou SMS est servi BF)' },
  { code: 'CF', label: 'SCE CF std', short: 'CF std', mode: '1', p1: 'CF', p2: '', esc: '', note: 'Un tronçon au départ en plage CF' },
  { code: 'BFBF', label: 'SCE BF/BF std et (MJN-MOQ-SMS)', short: 'BF/BF', mode: '2', p1: 'BF', p2: 'BF', esc: '', note: 'BF à l\'aller, BF au retour' },
  { code: 'BFCF', label: 'SCE BF/CF std et (MJN-MOQ-SMS)', short: 'BF/CF', mode: '2', p1: 'BF', p2: 'CF', esc: '', note: 'BF à l\'aller, CF au retour' },
  { code: 'CFCF', label: 'SCE CF/CF std', short: 'CF/CF', mode: '2', p1: 'CF', p2: 'CF', esc: '', note: 'CF à l\'aller, CF au retour' },
  { code: 'TMM', label: 'SCE/TMM std ou SCE CLUB (uniquement)', short: 'TMM / Club', mode: 'esc', p1: '', p2: '', esc: 'TMM', note: 'Trajet très court (Club) : tout vol vers Tamatave, quel que soit le service' },
  { code: 'ADD', label: 'Additif multitronçon avec temps de vol supérieur à 50 min', short: 'Additif', mode: 'add', p1: '', p2: '', esc: '', legs: 3, min: 50, note: "S'ajoute à la colonne du service quand la rotation a au moins 3 tronçons et plus de 50 min de vol" }
];
const SVC = c => SVC_TYPES.find(t => t.code === c) || { code: c, label: c, short: c };
const FD_COLS = () => SVC_TYPES.map(t => t.code);
const SVC_COLS = () => SVC_TYPES.filter(t => t.mode !== 'add').map(t => t.code);
// Temps de vol par tronçon (minutes) — FICTIF : reçu de l'API vols avec l'heure d'arrivée
const DUR = { 'TNR → TMM': 45, 'TMM → TNR': 45, 'TNR → NOS': 100, 'NOS → TNR': 100, 'NOS → DIE': 40, 'DIE → NOS': 40, 'DIE → TNR': 95, 'TNR → DIE': 95, 'TNR → RUN': 110, 'RUN → TNR': 110, 'RUN → SMS': 95, 'SMS → TNR': 55, 'TNR → SMS': 55, 'RUN → MJN': 130, 'MJN → TNR': 65, 'TNR → MJN': 65 };
const legDur = f => DUR[f.route] || 60;
function svcOf(f0) {
  const L = rotLegs(loadFlight(f0)), deps = L.map(l => ({ f: l, plage: legPlage(l), forced: !!forcedPlage(l) })), why = [];
  const totalMin = sum(L, legDur), stops = [...new Set(L.flatMap(l => [orig(l), dest(l)]))];
  let t = SVC_TYPES.find(x => x.mode === 'esc' && splitCodes(x.esc).some(e => stops.includes(e)));
  if (t) why.push(`La rotation passe par ${t.esc} : colonne « ${t.short} », quel que soit le service.`);
  if (!t && L.length === 1) t = SVC_TYPES.find(x => x.mode === '1' && x.p1 === deps[0].plage);
  if (!t && L.length >= 2) {
    t = SVC_TYPES.find(x => x.mode === '2' && x.p1 === deps[0].plage && x.p2 === deps[1].plage);
    if (!t) { t = SVC_TYPES.find(x => x.mode === '2' && [x.p1, x.p2].sort().join() === [deps[0].plage, deps[1].plage].sort().join()); if (t) why.push(`Combinaison ${deps[0].plage}/${deps[1].plage} absente de la fiche : colonne « ${t.short} » retenue (à confirmer).`); }
    if (L.length >= 3) why.push(`${L.length} départs : le service se lit sur les départs de ${orig(L[0])} (${deps[0].plage}) et de ${orig(L[1])} (${deps[1].plage}).`);
  }
  t = t || SVC_TYPES[0];
  deps.filter(d => d.forced).forEach(d => why.push(`Départ de TNR vers ${dest(d.f)} : toujours servi ${d.plage}, même à ${d.f.dep}.`));
  const at = SVC_TYPES.find(x => x.mode === 'add'), multi = L.length >= ((at && at.legs) || 3), add = !!at && multi && totalMin > ((at && at.min) || 50);
  if (at) why.push(add ? `Multitronçon (${L.length} tronçons) et ${totalMin} min de vol (> ${at.min} min) : additif ajouté.` : multi ? `Multitronçon mais ${totalMin} min de vol : pas d'additif.` : `${L.length} tronçon(s) : pas d'additif multitronçon.`);
  return { col: t.code, type: t, deps, totalMin, multi, add, addCol: at && at.code, bf: deps[0].plage === 'BF', why };
}
// Fiche de dotation versionnée par appareil (date de validité). Un nouvel appareil reçoit automatiquement une copie de la fiche ATR, à adapter.
const FICHES = [
  { id: 'FD-AT7-SEP26v2', ac: 'AT7', version: 'SEP26 v2', from: '23/09/2026', by: 'Raharison L. (Resp. des dotations — PAB)', note: 'Fiche « NLLE DOTATION SUR VOL ATR — MCAR AIRLINES SEP26 v2 »', rows: FD_ROWS0, jy: FD_JY0,
    rules: [
      { etape: 'TNR → MJN', service: '*', type: '*', ac: '*', code: 'ART-045', qty: 12, note: 'Étape longue : 12 Mealbox au lieu de 10' },
      { etape: '*', service: '*', type: 'Fret', ac: '*', code: 'ART-030', qty: 6, note: 'Équipage fret : 6 bouteilles' }
    ] }
];
const copyFiche = (src, ac, note) => ({ ...JSON.parse(JSON.stringify(src)), id: `FD-${ac}-${src.version.replace(/\W/g, '')}`, ac, by: 'Système', note });
FICHES.push(copyFiche(FICHES[0], 'B737', "Copie automatique de la fiche ATR à l'ajout de l'appareil : à adapter"));
const ficheAt = (ac, d) => [...FICHES].filter(x => x.ac === ac && parseFr(x.from) <= parseFr(d)).sort((x, y) => parseFr(x.from) - parseFr(y.from)).slice(-1)[0] || FICHES.find(x => x.ac === ac) || FICHES[0];
const ruleMatch = (r, L, s, f) => (r.etape === '*' || L.some(l => l.route === r.etape)) && (r.service === '*' || r.service === s.col) && (r.type === '*' || r.type === f.type) && (r.ac === '*' || r.ac === f.ac);
const ruleSpec = r => (r.etape !== '*' ? 4 : 0) + ['service', 'type', 'ac'].filter(k => r[k] !== '*').length;
// Détail de la dotation d'une rotation : colonne du service + additif (+ Kiosé), puis règles, puis ajustement J-1 des lignes « selon commande »
function dotDetail(f0) {
  const f = loadFlight(f0), s = svcOf(f), fd = ficheAt(f.ac, f.date), L = rotLegs(f), crewOnly = TV(f.type).base === 'crew', best = {};
  (fd.rules || []).filter(r => ruleMatch(r, L, s, f)).forEach(r => { if (!best[r.code] || ruleSpec(r) > ruleSpec(best[r.code])) best[r.code] = r; });
  const lines = !f.load || f.cancelled ? [] : Object.entries(fd.rows).map(([code, cells]) => {
    const a = ARTICLES.find(x => x.code === code); if (!a || !a.active || (crewOnly && a.aud === 'PAX')) return null;
    const base = cellQ(cells[s.col], s.bf), add = s.add ? cellQ(cells[s.addCol], s.bf) : 0, kio = a.kiose && s.multi ? 2 : 0;
    let total = base + add + kio; const rule = best[code], adj = f.adj && f.adj[code] != null ? f.adj[code] : null;
    if (rule) total = rule.qty; if (adj != null) total = adj;
    return { code, base, add, kio, rule, adj, total };
  }).filter(x => x && (x.total || x.base || x.add || x.rule));
  return { f, s, fd, lines, crewOnly };
}
// Trajet = une étape (ex. TNR → NOS) : liste issue du programme des vols
const ETAPES = () => [...new Set(BASE_FLIGHTS.map(b => b.route))];
// Programme reçu de l'API vols : l'enchaînement des étapes (rotation) se déduit du lieu, de l'heure et de l'appareil
const BASE_FLIGHTS = [
  { num: 'MD900', route: 'TNR → TMM', dep: '05:30', ac: 'AT7', reg: '5R-MJF', type: 'Fret', pax: 0 },
  { num: 'MD312', route: 'TNR → NOS', dep: '06:40', ac: 'AT7', reg: '5R-MJA', pax: 62 },
  { num: 'MD080', route: 'TNR → RUN', dep: '04:30', ac: 'B737', reg: '5R-MFI', pax: 120 },
  { num: 'MD082', route: 'RUN → SMS', dep: '07:30', ac: 'B737', reg: '5R-MFI', pax: 95 },
  { num: 'MD901', route: 'TMM → TNR', dep: '08:00', ac: 'AT7', reg: '5R-MJF', type: 'Fret', pax: 0 },
  { num: 'MD324', route: 'TNR → NOS', dep: '08:15', ac: 'AT7', reg: '5R-MJB', pax: 55 },
  { num: 'MD313', route: 'NOS → TNR', dep: '09:30', ac: 'AT7', reg: '5R-MJA', pax: 60 },
  { num: 'MD083', route: 'SMS → TNR', dep: '10:10', ac: 'B737', reg: '5R-MFI', pax: 80 },
  { num: 'MD326', route: 'NOS → DIE', dep: '10:30', ac: 'AT7', reg: '5R-MJB', pax: 40 },
  { num: 'MD510', route: 'TNR → TMM', dep: '12:05', ac: 'AT7', reg: '5R-MJC', pax: 48 },
  { num: 'MD325', route: 'DIE → TNR', dep: '12:40', ac: 'AT7', reg: '5R-MJB', pax: 50 },
  { num: 'MD088', route: 'TNR → RUN', dep: '09:45', ac: 'B737', reg: '5R-MFJ', pax: 130 },
  { num: 'MD090', route: 'RUN → MJN', dep: '13:00', ac: 'B737', reg: '5R-MFJ', pax: 100 },
  { num: 'MD511', route: 'TMM → TNR', dep: '14:20', ac: 'AT7', reg: '5R-MJC', pax: 45 },
  { num: 'MD950', route: 'TNR → DIE', dep: '15:30', ac: 'AT7', reg: '5R-MJD', type: 'Evasan', pax: 2 },
  { num: 'MD091', route: 'MJN → TNR', dep: '16:00', ac: 'B737', reg: '5R-MFJ', pax: 90 },
  { num: 'MD704', route: 'TNR → MJN', dep: '18:50', ac: 'B737', reg: '5R-MFH', pax: 120 },
  { num: 'MD951', route: 'DIE → TNR', dep: '19:00', ac: 'AT7', reg: '5R-MJD', type: 'Evasan', pax: 0 },
  { num: 'MD705', route: 'MJN → TNR', dep: '21:10', ac: 'B737', reg: '5R-MFH', pax: 110 }
];
const FLIGHTS = [], FMAP = {}, ROTATIONS = {};
WEEK.forEach((d, di) => BASE_FLIGHTS.forEach((b, i) => FLIGHTS.push({
  type: 'Passager', ...b, id: `${b.num}-${d.slice(0, 2)}${d.slice(3, 5)}`, date: d, fromTNR: b.route.startsWith('TNR'),
  pax: b.pax ? Math.max(20, b.pax + ((di * 7 + i * 3) % 11) - 5) : 0, prepared: null, recovered: {}
})));
FLIGHTS.forEach(f => { FMAP[f.id] = f; f.service = legPlage(f); });
const FL = id => FMAP[id];
const orig = f => f.route.split(' → ')[0], dest = f => f.route.split(' → ')[1];
(function buildRotations() {
  WEEK.forEach(d => {
    const byReg = {};
    FLIGHTS.filter(f => f.date === d).sort((x, y) => x.dep.localeCompare(y.dep)).forEach(f => (byReg[f.reg] = byReg[f.reg] || []).push(f));
    Object.values(byReg).forEach(list => {
      let rot = null;
      list.forEach(f => {
        if (!rot || rot.last !== orig(f)) { rot = { id: `ROT-${f.reg}-${d.slice(0, 5)}-${f.dep}`, reg: f.reg, legs: [] }; ROTATIONS[rot.id] = rot; }
        rot.legs.push(f.id); rot.last = dest(f); f.rot = rot.id; f.leg = rot.legs.length;
      });
    });
  });
  FLIGHTS.forEach(f => f.load = f.leg === 1 && orig(f) === 'TNR'); // dotation chargée une seule fois, à TNR, sur la 1re étape
})();
const rotLegs = f => ROTATIONS[f.rot].legs.map(FL);
const rotRoute = f => { const L = rotLegs(f); return [orig(L[0]), ...L.map(dest)].join(' → '); };
const loadFlight = f => rotLegs(f)[0];

const RECOVERIES = [
  { id: 'RCP-2026-0302', date: TODAY, flight: 'MD325', route: 'DIE → TNR', motif: 'Retour normal', by: 'Agent ESD', status: 'Saisie', lines: [{ code: 'ART-014', rec: 5, ok: 5, bad: 0, dlc: '' }, { code: 'ART-039', rec: 4, ok: 4, bad: 0, dlc: '2026-12-10' }] },
  { id: 'RCP-2026-0301', date: TODAY, flight: 'MD313', route: 'NOS → TNR', motif: 'Retour normal', by: 'Agent ESD', status: 'Saisie', lines: [{ code: 'ART-014', rec: 6, ok: 4, bad: 2, dlc: '' }, { code: 'ART-022', rec: 2, ok: 2, bad: 0, dlc: '2027-06-15' }, { code: 'ART-039', rec: 5, ok: 3, bad: 2, dlc: '2026-12-10' }] },
  { id: 'RCP-2026-0298', date: '02/12/2026', flight: 'MD511', route: 'TMM → TNR', motif: 'Retour normal', by: 'Agent ESD', status: 'Affectée', assigned: 'Dotations du 03/12/2026', lines: [{ code: 'ART-014', rec: 8, ok: 7, bad: 1, dlc: '' }] }
];

RECOVERIES.forEach(r => Object.assign(r, { site: 'TNR', by: 'Ravelo S. (Intervenant récupération — PAB)', createdBy: 'Ravelo S. (Intervenant récupération — PAB) @TNR', flightId: `${r.flight}-${r.date.slice(0, 2)}${r.date.slice(3, 5)}` }));
RECOVERIES.unshift(
  { id: 'RCP-2026-0303', site: 'SMS', date: TODAY, flight: 'MD082', flightId: 'MD082-0312', route: 'RUN → SMS', motif: 'Vol régional (La Réunion)', store: 'SMS', by: 'Ravelo S. (Intervenant récupération — PAB)', createdBy: 'Ravelo S. (Intervenant récupération — PAB) @SMS', authBy: 'Rabe H. (Responsable)', status: 'En stock — décision attendue', lines: [{ code: 'ART-030', rec: 12, ok: 12, bad: 0, dlc: '2027-02-10' }, { code: 'ART-039', rec: 8, ok: 6, bad: 2, dlc: '2026-12-12' }] },
  { id: 'RCP-2026-0299', site: 'DIE', date: '02/12/2026', flight: 'MD325', flightId: 'MD325-0212', route: 'DIE → TNR', motif: 'Panne appareil', store: 'DIE', by: 'Ravelo S. (Intervenant récupération — PAB)', createdBy: 'Ravelo S. (Intervenant récupération — PAB) @DIE', status: 'Décidée', lines: [{ code: 'ART-039', rec: 20, ok: 20, bad: 0, dlc: '2026-12-10', dec: { kind: 'Maintenir en stock', detail: 'état normal, sortie selon la péremption (FEFO)', by: 'Raharison L. (Resp. des dotations — PAB)' } }] });
{ const art = c => ARTICLES.find(x => x.code === c);
  // FICTIF : lots des escales (n° de lot venant des envois du M1, date de péremption)
  const NEAR = { 'PREST_ESD|ART-022': '2027-01-18', 'PREST_ESD|ART-030': '2027-01-20', 'TMM|ART-022': '2027-01-18', 'NOS|ART-039': '2026-12-10', 'SMS|ART-039': '2026-12-12', 'MJN|ART-030': '2027-01-20' };
  ARTICLES.forEach(a => { a.elots = {}; [...ESCALES, 'PREST_ESD'].forEach(e => { const q = a.reuse && e === 'PREST_ESD' ? 0 : a.stocks[e] || 0; if (!q) return;
    const last = a.lots[a.lots.length - 1] || {}, first = a.lots[0] || {}, near = NEAR[`${e}|${a.code}`], q1 = near && first.lot !== last.lot ? Math.ceil(q * 0.4) : 0;
    a.elots[e] = [...(q1 ? [{ lot: first.lot || 'LOT-ANC', arrival: '05/11/2026', expiry: near, qty: q1 }] : []), { lot: last.lot || 'LOT-REF', arrival: '25/11/2026', expiry: a.perishable ? ((!q1 && near) || last.expiry || '') : '', qty: q - q1 }]; }); });
  ARTICLES.forEach(a => { a.lastIn = {}; ESCALES.forEach(e => { if (a.stocks[e]) a.lastIn[e] = { price: a.pricePrev, date: '25/11/2026' }; }); });
  art('ART-030').recov.SMS = 12; art('ART-039').recov.SMS = 6; art('ART-039').hold.M1 = 10;
  [['ART-030', 12, '2027-02-10'], ['ART-039', 6, '2026-12-12']].forEach(([c, q, d]) => { const L = art(c).elots.SMS; L[L.length - 1].qty -= q; L.unshift({ lot: 'REC-0303', arrival: '03/12/2026', expiry: d, qty: q, rec: true }); });
}
const SORTIES = [
  { id: 'SOR-2026-0014', kind: 'Panne / vol irrégulier', cas: 'Retard', store: 'DIE', flight: 'MD325 DIE → TNR (03/12 12:40)', comment: 'Retard de 3 h, passagers en salle d\'embarquement', trigger: "Chef d'escale", by: "Chef d'escale DIE", createdBy: "Chef d'escale DIE", date: '03/12/2026 11:50', status: 'À valider', lines: [{ code: 'ART-030', qty: 20 }, { code: 'ART-039', qty: 15 }] },
  { id: 'SOR-2026-0013', kind: 'Risque de péremption → magasin central', store: 'TMM', dest: 'M1', flight: 'MD511 TMM → TNR (02/12 14:20)', trigger: 'Alerte système (responsable du magasin)', by: 'Rabe H. (Responsable)', createdBy: 'Rabe H. (Responsable)', date: '02/12/2026 09:00', status: 'En transit', validatedBy: 'Rabe H. (Responsable)', lines: [{ code: 'ART-022', qty: 6 }] },
  { id: 'SOR-2026-0012', kind: 'Risque de péremption → magasin central', store: 'NOS', dest: 'M1', trigger: "Chef d'escale", by: "Chef d'escale NOS", createdBy: "Chef d'escale NOS", date: '01/12/2026 10:00', status: 'En attente de décision', validatedBy: 'Rabe H. (Responsable)', lines: [{ code: 'ART-039', qty: 10, received: 10 }] }
];

// Matériel roulant : une unité = une référence (traçabilité des déplacements et de l'état) — FICTIF : reprise de l'existant
const ROULANT = [];
(function seedUnits() {
  const a = ARTICLES.find(x => x.code === 'ART-088'); let n = 1;
  Object.entries(a.stocks).forEach(([s, q]) => { for (let i = 0; i < q; i++, n++) ROULANT.push({ ref: `CHR-${String(n).padStart(4, '0')}`, code: 'ART-088', store: s, state: 'Utilisable', flight: '', uses: (n * 37) % 640 + 20, repairs: n % 4, hist: [{ d: '01/11/2026 08:00', t: `Reprise de l'existant — ${s}`, by: 'Reprise des données' }] }); });
  const pr = ROULANT.filter(u => u.store === 'PREST_ROUL');
  [[pr[0], 'En maintenance', 'Retour du vol MD705 (02/12)'], [pr[1], 'En maintenance', 'Retour du vol MD511 (02/12)'], [pr[2], 'En réparation', "Roue bloquée — fiche d'anomalie FA-2026-022"]].forEach(([u, st, t]) => { u.state = st; u.hist.unshift({ d: '02/12/2026 18:20', t: `${st} — ${t}`, by: 'Ravelo S. (Intervenant récupération — PAB)' }); });
  a.blocked.PREST_ROUL = (a.blocked.PREST_ROUL || 0) + 3;
  // FICTIF : deux envois avec du matériel roulant en transit (réception escale et réception prestataire à faire)
  const m1u = ROULANT.filter(u => u.store === 'M1').slice(0, 5), art = c => ARTICLES.find(x => x.code === c);
  const E1 = { id: 'ENV-2026-0095', kind: 'ESCALE', dest: 'NOS', src: '', parent: '', date: '03/12/2026 06:10', flight: 'MD312 du 03/12/2026 (TNR → NOS → TNR)', status: 'En transit', motif: "Dotation escale : matériel et linge", sentBy: 'Rakoto J. (Magasinier)', createdBy: 'Rakoto J. (Magasinier)', lines: [{ code: 'ART-088', qty: 2, lot: '', refs: m1u.slice(0, 2).map(u => u.ref) }, { code: 'ART-051', qty: 10, lot: '' }, { code: 'ART-039', qty: 20, lot: 'LOT-COL-12' }] };
  const E2 = { id: 'ENV-2026-0096', kind: 'PREST', dest: 'PREST_ROUL', src: '', parent: '', date: '03/12/2026 09:30', status: 'En transit', motif: 'Renfort matériel roulant et linge', sentBy: 'Rakoto J. (Magasinier)', createdBy: 'Rakoto J. (Magasinier)', lines: [{ code: 'ART-088', qty: 3, lot: '', refs: m1u.slice(2).map(u => u.ref) }, { code: 'ART-051', qty: 30, lot: '' }] };
  ENVOIS.unshift(E1, E2);
  [[E1, m1u.slice(0, 2)], [E2, m1u.slice(2)]].forEach(([e, us]) => us.forEach(u => { u.store = 'TRANSIT'; u.state = 'En transit'; u.env = e.id; u.hist.unshift({ d: e.date, t: `Envoi ${e.id} → ${e.dest} (en transit)`, by: 'Rakoto J. (Magasinier)' }); }));
  a.stocks.M1 -= 5; art('ART-051').stocks.M1 -= 40; art('ART-039').stocks.M1 -= 20;
  // v6.0 : le linge n'a plus de cycle (lavage / réparation) : vérifié à la préparation et suivi par les comptages
  // v6.0 : voitures boisson, armoires ATLAS et armoires repas suivies par référence comme les voitures repas
  [['ART-123', 'VB'], ['ART-124', 'ARM'], ['ART-146', 'ARR']].forEach(([c, px]) => { const b = art(c); if (!b) return; let k = 1;
    Object.entries(b.stocks).forEach(([st, q]) => { for (let i = 0; i < q; i++, k++) ROULANT.push({ ref: `${px}-${String(k).padStart(4, '0')}`, code: c, store: st, state: 'Utilisable', flight: '', uses: (k * 29) % 400 + 10, repairs: k % 3, hist: [{ d: '01/11/2026 08:00', t: `Reprise de l'existant — ${st}`, by: 'Reprise des données' }] }); }); });
})();
const LINGE_VOLS = [
  { flight: 'MD704', date: '02/12/2026', out: 20, back: 18, cr: 'CRV-0212-704' },
  { flight: 'MD312', date: '03/12/2026', out: 8, back: 8, cr: 'CRV-0312-312' }
];

const REGISTRE = [
  { id: 'REG-2026-014', date: '02/12/2026', code: 'ART-014', lot: 'LOT-26-09A', store: 'M1', qty: 40, motif: 'Abîmé (carton humide)', photo: 'IMG_2041.jpg', status: 'Isolé', decision: null },
  { id: 'REG-2026-013', date: '28/11/2026', code: 'ART-022', lot: 'LOT-JUS-08', store: 'M1', qty: 12, motif: 'Retiré du service (emballage gonflé)', photo: 'IMG_1988.jpg', status: 'Décision signée', decision: { num: 'DEC-2026-009', action: 'Destruction', file: 'DEC-2026-009_signee.pdf', signers: 'Rabe H., Directeur PAB' } }
];

const INVENTAIRES = [
  { id: 'INV-2026-0045', type: 'Tournant hebdomadaire', store: 'M1', date: '02/12/2026', teamA: 'Rakoto J., Rasoa M.', teamB: '', status: 'Validé',
    lines: [{ code: 'ART-014', theo: 1210, counted: 1200, res: 'Justifié par pièce BS-2026-0199' }, { code: 'ART-022', theo: 173, counted: 173 }, { code: 'ART-039', theo: 95, counted: 95 }] }
];
[DAS, ENVOIS, INVENTAIRES].forEach(L => L.forEach(x => x.createdBy = x.by || 'Rakoto J. (Magasinier)'));
OFFERS.forEach(o => o.createdBy = 'Randria K. (Achats)'); DEM_ESC.forEach(d => d.createdBy = `Chef d'escale ${d.escale}`); REQ_PREST.forEach(d => d.createdBy = 'Agent ESD (Prestataire)');
DAS.unshift({ id: 'DA-2026-0044', date: '03/12/2026', by: 'Rakoto J. (Magasinier)', createdBy: 'Rakoto J. (Magasinier)', approvedBy: '', wanted: '20/12/2026', status: 'Brouillon', lines: [{ code: 'ART-030', qty: 1200 }] });
const SUGGESTED = [{ code: 'ART-039', store: 'M1', ref: 'ENV-2026-0101', date: TODAY }];

const MOVEMENTS = [
  { n: 8, doc: 'MD324-03/12', date: '03/12/2026 07:20', type: 'Dotation vol MD324 (sortie nette)', code: 'ART-039', store: 'PREST_ESD', qty: -48, by: 'Agent ESD' },
  { n: 7, doc: 'MD312-03/12', date: '03/12/2026 05:55', type: 'Dotation vol MD312 (sortie nette)', code: 'ART-045', store: 'PREST_ESD', qty: -60, by: 'Agent ESD' },
  { n: 6, doc: 'ENV-2026-0101', date: '03/12/2026 07:45', type: 'Livraison prestataire → ESD (en transit)', code: 'ART-039', store: 'M1', qty: -65, by: 'Rakoto J.' },
  { n: 5, doc: 'ENV-2026-0101', date: '03/12/2026 07:45', type: 'Livraison prestataire → ESD (en transit)', code: 'ART-014', store: 'M1', qty: -200, by: 'Rakoto J.' },
  { n: 4, doc: 'INV-2026-0045', date: '02/12/2026 17:00', type: 'Régularisation sur pièce BS-2026-0199', code: 'ART-014', store: 'M1', qty: -10, by: 'Rabe H.' },
  { n: 3, doc: 'ENV-2026-0102', date: '02/12/2026 16:20', type: 'Dotation escale → NOS (en transit)', code: 'ART-022', store: 'M1', qty: -20, by: 'Rakoto J.' },
  { n: 2, doc: 'REG-2026-014', date: '02/12/2026 11:00', type: 'Blocage (isolé, 40 u)', code: 'ART-014', store: 'M1', qty: 0, by: 'Rakoto J.' },
  { n: 1, doc: 'REC-2026-0031', date: '01/12/2026 09:10', type: 'Réception achat (BC-2026-0086)', code: 'ART-022', store: 'M1', qty: 6, by: 'Rakoto J. + Rasoa M.' }
];

const ETATS = [
  { store: 'PREST_ESD', date: '30/11/2026', status: 'Reçu', lines: [{ code: 'ART-014', qty: 1500 }, { code: 'ART-022', qty: 48 }, { code: 'ART-039', qty: 720 }, { code: 'ART-045', qty: 158 }, { code: 'ART-030', qty: 800 }] },
  { store: 'PREST_ROUL', date: '', last: '23/11/2026', status: 'Information attendue', lines: [] }
];
const SIGNALEMENTS = [{ date: '02/12/2026', from: 'Cuisine prestataire', text: 'Manque de viennoiseries signalé au service PAB (état cuisine du lundi).' }];

// Mois précédent (novembre 2026) : réception et après vol
const PERTES = [
  { code: 'ART-045', supplier: 'PART-03', recu: 1435, refuse: 45, manquant: 20, abord: 1720, ecarte: 88 },
  { code: 'ART-039', supplier: 'PART-01', recu: 888, refuse: 12, manquant: 0, abord: 1150, ecarte: 61 },
  { code: 'ART-022', supplier: 'PART-01', recu: 110, refuse: 6, manquant: 4, abord: 310, ecarte: 9 },
  { code: 'ART-014', supplier: 'PART-02', recu: 4970, refuse: 30, manquant: 0, abord: 6100, ecarte: 140 }
];

const USERS = [
  { name: 'Rakoto J.', role: 'Magasinier', sites: 'TNR (M1)', replaces: '', active: true },
  { name: 'Rasoa M.', role: 'Magasinier', sites: 'TNR (M1)', replaces: '', active: true },
  { name: 'Randrianasolo P.', role: 'Magasinier', sites: 'TNR (M1)', replaces: '', active: true },
  { name: 'Rabe H.', role: 'Responsable du magasin', sites: 'Tous', replaces: '', active: true },
  { name: 'Raharison L.', role: 'Responsable des dotations (PAB)', sites: 'Tous les vols', replaces: '', active: true },
  { name: 'Ravelo S.', role: 'Intervenant de récupération après vol (PAB)', sites: 'TNR + escales', replaces: '', active: true },
  { name: 'Chef escale SMS', role: "Chef d'escale", sites: 'SMS uniquement', replaces: '', active: true },
  { name: 'Chef escale MJN', role: "Chef d'escale", sites: 'MJN uniquement', replaces: '', active: true },
  { name: 'Chef escale TNR', role: "Chef d'escale", sites: 'TNR (lecture stocks ESD + M1)', replaces: '', active: true },
  { name: 'Chef escale NOS', role: "Chef d'escale", sites: 'NOS uniquement', replaces: '', active: true },
  { name: 'Chef escale DIE', role: "Chef d'escale", sites: 'DIE uniquement', replaces: '', active: true },
  { name: 'Agent ESD', role: 'Prestataire (Sofitrans)', sites: 'ESD, Roulant', replaces: '', active: true },
  { name: 'Randria K.', role: 'Service des achats', sites: 'Achats', replaces: '', active: true }
];

// Le suppléant du responsable est un magasinier (plusieurs magasiniers : il reste toujours quelqu'un sur place)
const DELEGATIONS = [
  { id: 'DEL-2026-01', fonction: 'Responsable du magasin', titulaire: 'Rabe H.', suppleant: 'Rakoto J.', from: '01/12/2026', to: '04/12/2026', motif: 'Mission' },
  { id: 'DEL-2026-02', fonction: 'Responsable du magasin', titulaire: 'Rabe H.', suppleant: 'Rasoa M.', from: '15/12/2026', to: '20/12/2026', motif: 'Congés' }
];
// Gestion des rôles & droits : rôles autorisés par droit (modifiable par le responsable)
const ROLE_COLS = [['responsable', 'Resp. magasin'], ['magasinier', 'Magasinier'], ['pab_dot', 'Resp. dotations (PAB)'], ['pab_recup', 'Interv. récupération (PAB)'], ['escale', "Chef d'escale"], ['prestataire', 'Prestataire']];
const RIGHTS = {
  recup_decision: { label: 'Décider du sort des articles récupérés (retour M1, vol choisi, maintien)', roles: ['responsable', 'pab_dot'] },
  recup_saisie: { label: 'Saisir / importer une récupération après vol (TNR : intervenant PAB ; escales : chef d\'escale)', roles: ['responsable', 'pab_dot', 'pab_recup', 'escale'] },
  env_source: { label: "Choisir la source d'une dotation escale (prestataire ESD, magasin central ou autre escale)", roles: ['responsable'] },
  sortie_valid: { label: "Valider une sortie déclenchée par un chef d'escale", roles: ['responsable'] },
  dot_param: { label: 'Paramétrer les dotations (fiche, règles, types de service, plages horaires, appareils)', roles: ['pab_dot'] },
  cal_edit: { label: 'Planifier les comptages et les événements (calendrier)', roles: ['responsable'] },
  cal_view: { label: 'Voir le calendrier des événements', roles: ['responsable', 'magasinier', 'pab_dot'] },
  deleg_self: { label: 'Suppléant (délégation) : valider ses propres demandes / comptages — accès temporaire', roles: [] },
  deleg_corr: { label: 'Suppléant (délégation) : corriger une opération validée — accès temporaire', roles: [] }
};

// Rattachements manuels article ↔ fournisseur
const SUP_LINKS = [{ code: 'ART-030', supplier: 'PART-01', by: 'Randria K. (Achats)', date: '20/11/2026' }, { code: 'ART-088', supplier: 'PART-02', by: 'Rabe H. (Responsable)', date: '15/11/2026' }];

// Comptages : les types réguliers se planifient (calendrier, répétition, rappel, alerte de retard) ; les autres se lancent à la demande
const PLAN_TYPES = ['Tournant hebdomadaire', 'Inventaire mensuel', 'Inventaire annuel de clôture'];
const FREE_TYPES = ['Contrôle après sortie', 'Comptage exceptionnel'];
const REPEATS = ['Aucune', 'Chaque semaine', 'Chaque mois', 'Chaque année'];
const REMINDERS = ['Aucun', 'J-1', 'J-2', 'J-7'];
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const frToDate = x => { const [d, m, y] = x.split('/').map(Number); return new Date(y, m - 1, d); };
const toFr = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
function planDates(from, rep, until) {
  const out = [], d = frToDate(from), end = until ? frToDate(until) : d;
  for (let i = 0; i < 160 && d <= end; i++) {
    out.push(toFr(d));
    if (rep === 'Chaque semaine') d.setDate(d.getDate() + 7); else if (rep === 'Chaque mois') d.setMonth(d.getMonth() + 1); else if (rep === 'Chaque année') d.setFullYear(d.getFullYear() + 1); else break;
  }
  return out;
}
const COUNT_PLAN = []; let PLAN_SEQ = 31, SERIES_SEQ = 1;
function addSeries(o) {
  const series = o.repeat !== 'Aucune' ? `SER-${String(SERIES_SEQ++).padStart(2, '0')}` : '';
  const dates = planDates(o.from, o.repeat, o.until);
  dates.forEach(date => COUNT_PLAN.push({ id: `PLN-2026-${String(PLAN_SEQ++).padStart(3, '0')}`, series, type: o.type, store: o.store, date, repeat: o.repeat, until: o.until, reminder: o.reminder, by: o.by, status: 'Planifié' }));
  return dates.length;
}
// FICTIF : planning du responsable
[{ type: 'Tournant hebdomadaire', store: 'M1', from: '25/11/2026', repeat: 'Chaque semaine', until: '31/03/2027', reminder: 'J-1' },
 { type: 'Inventaire mensuel', store: 'PREST_ESD', from: '30/11/2026', repeat: 'Chaque mois', until: '30/05/2027', reminder: 'J-2' },
 { type: 'Tournant hebdomadaire', store: 'PREST_ROUL', from: '03/12/2026', repeat: 'Chaque semaine', until: '25/03/2027', reminder: 'J-1' },
 { type: 'Tournant hebdomadaire', store: 'DIE', from: '03/12/2026', repeat: 'Chaque semaine', until: '25/03/2027', reminder: 'J-1' },
 { type: 'Inventaire mensuel', store: 'NOS', from: '05/12/2026', repeat: 'Chaque mois', until: '05/06/2027', reminder: 'J-2' },
 { type: 'Inventaire mensuel', store: 'SMS', from: '15/12/2026', repeat: 'Chaque mois', until: '15/06/2027', reminder: 'J-7' },
 { type: 'Inventaire annuel de clôture', store: 'M1', from: '28/12/2026', repeat: 'Chaque année', until: '28/12/2028', reminder: 'J-7' }
].forEach(o => addSeries({ ...o, by: 'Rabe H. (Responsable)' }));
COUNT_PLAN.filter(p => p.store === 'M1' && ['25/11/2026', '02/12/2026'].includes(p.date)).forEach(p => { p.status = 'Réalisé'; if (p.date === '02/12/2026') p.inv = 'INV-2026-0045'; });

// v6.0 — Calendrier des événements : événements planifiés (avec rappel) — FICTIF
const EV_KINDS = { 'Comptage': 'bg-amber-100 text-amber-800', 'Inventaire annuel': 'bg-purple-100 text-purple-800', "Demande d'achat": 'bg-blue-100 text-blue-800', 'Transfert': 'bg-sky-100 text-sky-800', 'Réception': 'bg-emerald-100 text-emerald-800', 'Péremption': 'bg-red-100 text-red-800', 'Relance achats': 'bg-rose-100 text-rose-800', 'Autre': 'bg-slate-100 text-slate-700' };
const EV_TYPES = ["Demande d'achat", 'Transfert vers le prestataire', 'Transfert vers une escale', 'Réception fournisseur', 'Réception prestataire', 'Réception escale', 'Autre'];
const EV_REM = ['Aucun', 'Le jour même', 'J-1', 'J-2', 'J-7'];
const EVENTS = [
  { id: 'EVT-2026-001', type: 'Réception prestataire', store: 'PREST_ESD', date: '05/12/2026', time: '09:00', title: 'Livraison hebdomadaire M1 → ESD (boissons)', reminder: 'J-1', by: 'Rabe H. (Responsable)', notify: 'M1,PREST' },
  { id: 'EVT-2026-002', type: 'Transfert vers une escale', store: 'NOS', date: '08/12/2026', time: '07:00', title: 'Dotation mensuelle NOS (fret MD312)', reminder: 'J-2', by: 'Rabe H. (Responsable)', notify: 'M1,NOS' }
];
// v6.0 — Sofitrans (prestataire et fournisseur) : commandes directes du J-1 avec facture
const SOFI = [{ id: 'CDS-2026-0007', date: '02/12/2026 18:20', for: TODAY, by: 'Raharison L. (Resp. des dotations — PAB)', status: 'Facture transmise aux achats', invoice: { num: 'FAC-SOF-2291', date: '03/12/2026', amount: 168000, file: 'FAC-SOF-2291.pdf', at: '03/12/2026 08:10' }, lines: [{ code: 'ART-106', qty: 24 }, { code: 'ART-110', qty: 60 }] }];
// v6.0 — Rapports quotidiens du matériel roulant (prestataire) et signalements de couverture aux achats
const RAPPORTS_ROUL = [{ id: 'RRL-2026-0212', date: '02/12/2026', at: '02/12/2026 03:45', by: 'Agent ESD (Prestataire)', units: 0, qty: [], ecarts: 0, note: 'RAS' }];
const COVER_SIGNALS = [];

// Référentiel des cas d'utilisation
const USE_CASES = [
  ['UC-A1', 'A', 'Créer, modifier les articles et leurs lots', 'Magasinier', 'magasinier', 'articles', "Fiche article unique (code vérifié), unité, conversion carton, seuils ; lots avec date d'entrée et date de péremption."],
  ['UC-A2', 'A', 'Gérer fournisseurs et prestataire (fiche + historique)', 'Magasinier / Achats', 'magasinier', 'partenaires', 'Création, modification, désactivation, suppression si aucune opération ; fiche avec historique.'],
  ['UC-A3', 'A', 'Gérer les magasins (M1, ESD, Roulant, Douane, Escales)', 'Responsable', 'responsable', 'stocks', 'Magasins enregistrés séparément.'],
  ['UC-A4', 'A', 'Comptes, rôles & droits, délégation du responsable', 'Responsable + IT', 'responsable', 'comptes', "Un magasinier remplace le responsable pendant une délégation datée (pas d'auto-validation ni de correction, sauf accès temporaire) ; matrice des droits paramétrable."],
  ['UC-A5', 'A', "Valider le stock d'ouverture", 'Responsable', 'responsable', 'inventaire', "Comptage daté rapproché des fiches puis quantité d'ouverture validée."],
  ['UC-B1', 'B', 'Réceptionner un bon de commande (2 agents, BL importé)', 'Magasinier', 'magasinier', 'reception', 'Attendu / livré / accepté / refusé / manquant par ligne, justificatifs, livraison de remplacement rattachée.'],
  ['UC-B2', 'B', 'Sortir des articles avec choix du lot (prévu / réel)', 'Magasinier', 'magasinier', 'transfert_prest', 'Lot remis enregistré ; seule la quantité réellement remise diminue le stock.'],
  ['UC-B3', 'B', "Livrer le prestataire et suivre jusqu'à la réception", 'Magasinier', 'magasinier', 'transfert_prest', "Demande → envoi → transit → réception à l'aveugle → comparaison → justificatif ou remplacement."],
  ['UC-B4', 'B', 'Corriger une opération validée sans effacement', 'Responsable', 'responsable', 'mouvements', 'Écriture corrective liée avec motif et pièce.'],
  ['UC-B5', 'B', 'Mode dégradé hors ligne sur pièces numérotées', 'Magasinier', 'magasinier', 'dashboard', 'Bouton « En ligne » du bandeau supérieur.'],
  ['UC-B6', 'B', 'Contrôler le plomb du magasin central', 'Magasinier', 'magasinier', 'dashboard', 'Bouton « Plomb M1 » en bas du menu.'],
  ['UC-C1', 'C', 'Consulter stocks multi-sites et tableau de bord', 'Magasinier / Resp.', 'magasinier', 'stocks', 'Enregistré, bloqué, disponible, transit et dernier comptage par magasin.'],
  ['UC-C2', 'C', 'Exporter commandes, dotations, urgences, récupérations', 'Magasinier / Resp.', 'magasinier', 'recuperations', 'Exports CSV depuis chaque liste.'],
  ['UC-D1', 'D', 'Calendrier des événements et comptages', 'Responsable / escale / prestataire', 'responsable', 'calendrier', "Comptages, inventaire annuel en 3 phases, demandes d'achat prévues par la couverture, transferts, réceptions, péremptions < 3 mois, relances des achats ; événements planifiés avec rappel (notification)."],
  ['UC-D4', 'D', 'Inventaire annuel du magasin central en 3 phases', 'Responsable + service financier', 'responsable', 'inventaire', 'Comptage, sorties anticipées, gel M1 et comptage du service financier (quantité retenue), export de valorisation.'],
  ['UC-D2', 'D', "Traiter un écart d'inventaire", 'Responsable', 'responsable', 'inventaire', 'Écart justifié par pièce ou PV signé, puis régularisation liée.'],
  ['UC-D3', 'D', 'Isoler, décider et sortir les périmés / retirés', 'Magasinier → Resp.', 'magasinier', 'perimes', 'Photo, registre, décision signée, exécution avec preuve ; une seule diminution.'],
  ['UC-E1', 'E', 'Préparer les dotations à H-1h30 (chariots et armoires d\'abord, plombs)', 'Prestataire', 'prestataire', 'vols', 'Fiche de dotation ATR par type de service (plages BF / CF) + additif multitronçon ; alerte H-1h30 ; plomb plastique par chariot et armoire ; zone de préparation (figée) ; contrôle des plombs à la mise à bord.'],
  ['UC-E2', 'E', 'Complément urgent : consommation du stock DOT KK', "Chef d'escale", 'escale', 'urgences', "Rapport rattaché au vol et à la cause (retard, panne, annulation, changement d'appareil) ; stock de l'escale diminué à la validation ; demande de ravitaillement proposée."],
  ['UC-E3', 'E', 'Récupération après vol : contrôle, stock « récupéré », décision', 'Intervenant de récupération (PAB)', 'pab_recup', 'recuperations', 'Saisie ou import, contrôle transmis au PAB, entrée en stock « récupéré » prioritaire, décision : retour M1, vol choisi ou maintien.'],
  ['UC-E4', 'E', 'Paramétrer les dotations et appliquer une estimation', 'Responsable des dotations (PAB)', 'pab_dot', 'param_dot', 'Fiche de dotation par appareil, règles, types de service, plages horaires, appareils et types de vol ; versions datées ; estimation tactique par rotation.'],
  ['UC-E5', 'E', 'Sorties de stock (circuit unifié)', "Chef d'escale / Responsable", 'escale', 'sorties', 'Panne, vols irréguliers, risque de péremption vers M1 (en attente de décision), retour ou affectation des récupérés.'],
  ['UC-F1', 'F', "Traiter une demande de dotation d'escale (bordereau fret)", 'Magasinier / Resp.', 'magasinier', 'dotation_escale', "Demande → bordereau prérempli → mise à bord → notification à l'escale."],
  ['UC-F2', 'F', "Réceptionner à l'escale (saisie à l'aveugle, complémentaire)", "Chef d'escale", 'escale', 'receptions_dest', "Quantités saisies sans voir l'envoyé (ou import Excel) ; la différence reste en transit jusqu'à la réception complémentaire."],
  ['UC-F3', 'F', "Rapprocher l'état du lundi du prestataire", 'Responsable', 'responsable', 'rapprochement', 'Aucune entrée créée ; « information attendue » si absent.'],
  ['UC-F4', 'F', 'Suivre chariots, armoires et linge (références, plombs, rapport quotidien)', 'Magasinier', 'magasinier', 'roulant', "Nombre d'utilisations, statuts, fiche d'anomalie, rapprochement du linge par vol."],
  ['UC-G1', 'G', 'Alertes sécurité, point de commande, péremption < 3 mois', 'Magasinier / Resp.', 'magasinier', 'dashboard', 'Alertes avec couverture en jours.'],
  ['UC-G2', 'G', "Demande d'achat et bon de commande par fournisseur", 'Magasinier / Resp. → Achats', 'responsable', 'achats', 'Validation des échantillons, BC émis par le magasin, commande passée par les Achats avec date de livraison prévue.'],
  ['UC-G3', 'G', 'Saisir les offres fournisseurs', 'Service des achats', 'achats', 'achats', 'Offre multi-articles, fournisseur choisi dans la liste ou créé à la volée.'],
  ['UC-H1', 'H', 'Magasin sous douane', 'Magasin / Douane', 'responsable', 'stocks', 'Magasin sous douane présent dans la situation des stocks.']
].map(([ref, pkg, title, actor, role, view, desc]) => ({ ref, pkg, title, actor, role, view, desc }));

export {
  parseFr, TODAY, TOMORROW, WEEK, DAY_NAMES, ISO_TODAY, ISO_3M, STORES_META, ESCALES, INV_TYPES, EXC_MOTIFS, VALO_DATE,
  ARTICLES, LAST_COUNT, PARTNERS, DAS, OFFERS, BCS, RECEPTIONS, REQ_PREST, DEM_ESC, ENVOIS, NOTIFS, URGENTS, URG_ALLOW,
  CAPA, TYPES_VOL, TV, personsFor, typeRule, ETAPES,
  FD_FAMS, FICHE_ROWS, FD_COLS0, cellQ, PLAGES, inPlage, plageOf, splitCodes, forcedPlage, legPlage, trancheOf, SVC_TYPES, SVC, FD_COLS, SVC_COLS, DUR, legDur, svcOf,
  FICHES, copyFiche, ficheAt, ruleMatch, ruleSpec, dotDetail,
  BASE_FLIGHTS, FLIGHTS, FMAP, ROTATIONS, FL, orig, dest, rotLegs, rotRoute, loadFlight,
  RECOVERIES, SORTIES, ROULANT, LINGE_VOLS, REGISTRE, INVENTAIRES, SUGGESTED, MOVEMENTS, ETATS, SIGNALEMENTS,
  PERTES, USERS, DELEGATIONS, ROLE_COLS, RIGHTS, SUP_LINKS,
  PLAN_TYPES, FREE_TYPES, REPEATS, REMINDERS, MOIS, frToDate, toFr, planDates, COUNT_PLAN, addSeries, USE_CASES,
  EV_KINDS, EV_TYPES, EV_REM, EVENTS, SOFI, RAPPORTS_ROUL, COVER_SIGNALS
};
