// Données métier fictives (en mémoire) — reprises telles quelles du prototype v4.8.
// Les tableaux sont exportés en const et modifiés en place (push / unshift / splice).

const TODAY = '03/12/2026', TOMORROW = '04/12/2026';
const WEEK = ['30/11/2026','01/12/2026','02/12/2026','03/12/2026','04/12/2026','05/12/2026','06/12/2026'];
const DAY_NAMES = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
const ISO_TODAY = '2026-12-03', ISO_3M = '2027-03-03';
const STORES_META = [
  { key: 'M1', label: 'Magasin central TNR (M1)', short: 'M1' },
  { key: 'PREST_ESD', label: 'Prestataire — ESD (épicerie & consommables)', short: 'ESD' },
  { key: 'PREST_ROUL', label: 'Prestataire — Magasin roulant (linge & matériel)', short: 'Roulant' },
  { key: 'DOUANE', label: 'Magasin sous douane TNR', short: 'Douane' },
  { key: 'NOS', label: 'Escale Nosy Be (NOS)', short: 'NOS' },
  { key: 'DIE', label: 'Escale Antsiranana (DIE)', short: 'DIE' },
  { key: 'TMM', label: 'Escale Toamasina (TMM)', short: 'TMM' }
];
const ESCALES = ['NOS', 'DIE', 'TMM'];
const INV_TYPES = ['Contrôle après sortie', 'Tournant hebdomadaire', 'Inventaire mensuel', 'Inventaire annuel de clôture', 'Comptage exceptionnel'];

const ARTICLES = [
  { code: 'ART-014', name: 'Gobelets carton 20cl logo MD', cat: 'Consommable', unit: 'Pièce', packQty: 50, perishable: false, reuse: false, active: true, minStock: 600, cmdPoint: 1200, avgDaily: 200, escMin: 80, prestMin: 150,
    stocks: { M1: 1200, PREST_ESD: 140, DOUANE: 150, NOS: 180, DIE: 90, TMM: 110 }, blocked: { M1: 40 },
    lots: [{ lot: 'LOT-26-09A', arrival: '15/09/2026', expiry: '', qty: 500 }, { lot: 'LOT-26-11B', arrival: '20/11/2026', expiry: '', qty: 700 }],
    history: ['01/11/2026 — Création (reprise des fiches de stock)'] },
  { code: 'ART-022', name: 'Jus de fruit exotique 25cl', cat: 'Boisson', unit: 'Boîte (24u)', packQty: 24, perishable: true, reuse: false, active: true, minStock: 100, cmdPoint: 180, avgDaily: 12, escMin: 20, prestMin: 30,
    stocks: { M1: 173, PREST_ESD: 48, DOUANE: 40, NOS: 26, DIE: 18, TMM: 22 }, blocked: { M1: 12 },
    lots: [{ lot: 'LOT-JUS-08', arrival: '10/10/2026', expiry: '2027-01-18', qty: 53 }, { lot: 'LOT-JUS-11', arrival: '25/11/2026', expiry: '2027-06-15', qty: 120 }],
    history: ['01/11/2026 — Création (reprise des fiches de stock)'] },
  { code: 'ART-039', name: 'Collation sucré-salé (pack)', cat: 'Consommable', unit: 'Pack', packQty: 1, perishable: true, reuse: false, active: true, minStock: 120, cmdPoint: 200, avgDaily: 40, escMin: 25, prestMin: 80,
    stocks: { M1: 95, PREST_ESD: 65, NOS: 18, DIE: 20, TMM: 25 }, blocked: {},
    lots: [{ lot: 'LOT-COL-12', arrival: '01/12/2026', expiry: '2026-12-10', qty: 95 }],
    history: ['01/11/2026 — Création (reprise des fiches de stock)'] },
  { code: 'ART-045', name: 'Viennoiserie petit-déjeuner (pack)', cat: 'Consommable', unit: 'Pack', packQty: 1, perishable: true, reuse: false, active: true, minStock: 100, cmdPoint: 180, avgDaily: 60, escMin: 0, prestMin: 80,
    stocks: { M1: 210, PREST_ESD: 30 }, blocked: {},
    lots: [{ lot: 'LOT-VIE-03', arrival: '02/12/2026', expiry: '2026-12-09', qty: 210 }],
    history: ['15/11/2026 — Création (besoin défini par le service PAB)'] },
  { code: 'ART-051', name: 'Serviettes & linge Business', cat: 'Lingerie', unit: 'Lot (10u)', packQty: 10, perishable: false, reuse: true, active: true, minStock: 80, cmdPoint: 150, avgDaily: 0, escMin: 20, prestMin: 0,
    stocks: { M1: 240, PREST_ROUL: 120, NOS: 15, DIE: 20, TMM: 25 }, blocked: {},
    lots: [{ lot: 'LOT-LNG-04', arrival: '04/11/2026', expiry: '', qty: 240 }],
    history: ['01/11/2026 — Création (reprise des fiches de stock)'] },
  { code: 'ART-088', name: 'Chariot repas standard', cat: 'Matériel roulant', unit: 'Unité', packQty: 1, perishable: false, reuse: true, active: true, minStock: 35, cmdPoint: 45, avgDaily: 0, escMin: 5, prestMin: 0,
    stocks: { M1: 39, PREST_ROUL: 24, NOS: 8, DIE: 6, TMM: 6 }, blocked: {},
    lots: [{ lot: 'PARC-CH-01', arrival: '01/01/2026', expiry: '', qty: 39 }],
    history: ['01/11/2026 — Création (reprise des fiches de stock)'] }
];

// Prix moyen pondéré (PMP) courant et PMP arrêté au 30/11/2026 (valorisation du mois précédent)
const PMP = { 'ART-014': [450, 445], 'ART-022': [36000, 35800], 'ART-039': [12000, 12000], 'ART-045': [6000, 5950], 'ART-051': [8500, 8500], 'ART-088': [850000, 850000] };
const ESC_TARGET = { 'ART-014': 250, 'ART-022': 40, 'ART-039': 60, 'ART-045': 0, 'ART-051': 40, 'ART-088': 8 };
ARTICLES.forEach(a => { [a.price, a.pricePrev] = PMP[a.code]; a.esc = {}; ESCALES.forEach(e => a.esc[e] = { min: a.escMin, target: ESC_TARGET[a.code] }); delete a.escMin; });
const VALO_DATE = '30/11/2026';

const LAST_COUNT = { M1: '02/12/2026 (tournant hebdo.)', PREST_ESD: '30/11/2026 (état du lundi)', PREST_ROUL: '23/11/2026 (état du lundi)', DOUANE: '30/11/2026', NOS: '28/11/2026', DIE: '28/11/2026', TMM: '21/11/2026' };

const PARTNERS = [
  { id: 'PART-01', name: 'SofiBoissons & Catering', type: 'Fournisseur', contact: 'Service commercial', phone: '+261 20 22 410 00', email: 'commercial@sofiboissons.mg', address: 'Ankorondrano, Antananarivo', nif: '4001 234 567', active: true },
  { id: 'PART-02', name: 'PackMada Industries', type: 'Fournisseur', contact: 'Bureau des ventes', phone: '+261 20 22 518 20', email: 'ventes@packmada.mg', address: 'Zone Forello, Tanjombato', nif: '4002 876 110', active: true },
  { id: 'PART-03', name: 'MadaFood Distribution', type: 'Fournisseur', contact: 'Mme Ravao', phone: '+261 34 05 220 14', email: 'ravao@madafood.mg', address: 'Andraharo, Antananarivo', nif: '4003 552 019', active: true },
  { id: 'PART-04', name: 'Prestataire Restauration TNR', type: 'Prestataire', contact: 'Exploitation sol TNR', phone: '+261 20 22 790 12', email: 'exploitation@resto-tnr.mg', address: 'Aéroport Ivato', nif: '4004 118 300', active: true }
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
  { to: 'NOS', date: '03/12/2026 13:10', text: 'Alerte de seuil : Collation sucré-salé (18, seuil 25) et Serviettes & linge Business (15, seuil 20) sous le seuil. Créez la demande de dotation préremplie depuis l\'alerte.' },
  { to: 'NOS', date: '02/12/2026 16:25', text: 'Demande DES-2026-0019 traitée : envoi ENV-2026-0102 mis à bord du vol MD312 du 03/12/2026 (fret).' },
  { to: 'M1', date: '02/12/2026 16:45', text: 'Écart à la réception de ENV-2026-0098 (Roulant) : 2 lots de linge non reçus, justificatif joint.' },
  { to: 'PREST', date: '03/12/2026 07:45', text: 'Envoi ENV-2026-0101 en transit vers ESD : réception à confirmer.' }
];

const URGENTS = [
  { id: 'URG-2026-0008', type: 'LOCAL', escale: 'DIE', flight: 'MD325 DIE → TNR (03/12)', date: TODAY, time: '10:15', by: "Chef d'escale DIE", authBy: "Chef d'escale DIE", motif: 'Retard correspondance passagers', status: 'Sortie effectuée', lines: [{ code: 'ART-039', qty: 12 }, { code: 'ART-014', qty: 20 }] },
  { id: 'URG-2026-0007', type: 'TNR', escale: 'TNR', flight: 'MD312 TNR → NOS (03/12)', date: TODAY, time: '06:05', by: "Chef d'escale TNR", motif: 'Surbooking (+24 passagers)', status: 'En attente', lines: [{ code: 'ART-045', qty: 40 }, { code: 'ART-022', qty: 1 }] }
];
const URG_ALLOW = {}; // `${date}|${code}` -> quantité autorisée en plus de l'estimation

const DOT_STD = [
  { id: 'DS-AT7-V3', ac: 'AT7', trajet: 'Domestique court (TNR ↔ NOS / DIE / TMM)', version: 'V3', from: '01/11/2026', to: '31/03/2027', approved: 'Resp. PAB + service PNC', lines: [{ code: 'ART-088', qty: 1 }, { code: 'ART-051', qty: 2 }] },
  { id: 'DS-B737-V2', ac: 'B737', trajet: 'Domestique moyen (TNR ↔ MJN)', version: 'V2', from: '01/10/2026', to: '31/03/2027', approved: 'Resp. PAB + service PNC', lines: [{ code: 'ART-088', qty: 3 }, { code: 'ART-051', qty: 6 }] }
];
// Consommables par passager selon le service (heure du vol)
const CONSO = {
  'Petit-déjeuner': { 'ART-045': 1, 'ART-014': 1, 'ART-022': 1 / 24 },
  'Collation': { 'ART-039': 1, 'ART-014': 1 },
  'Déjeuner': { 'ART-039': 1, 'ART-014': 2, 'ART-022': 1 / 24 },
  'Dîner': { 'ART-039': 1, 'ART-014': 2, 'ART-022': 1 / 24 }
};
const BASE_FLIGHTS = [
  { num: 'MD312', route: 'TNR → NOS', dep: '06:40', ac: 'AT7', service: 'Petit-déjeuner', pax: 62 },
  { num: 'MD324', route: 'TNR → DIE', dep: '08:15', ac: 'AT7', service: 'Collation', pax: 55 },
  { num: 'MD313', route: 'NOS → TNR', dep: '09:30', ac: 'AT7', service: 'Collation', pax: 60 },
  { num: 'MD325', route: 'DIE → TNR', dep: '11:40', ac: 'AT7', service: 'Collation', pax: 50 },
  { num: 'MD510', route: 'TNR → TMM', dep: '12:05', ac: 'AT7', service: 'Déjeuner', pax: 48 },
  { num: 'MD511', route: 'TMM → TNR', dep: '14:20', ac: 'AT7', service: 'Collation', pax: 45 },
  { num: 'MD704', route: 'TNR → MJN', dep: '18:50', ac: 'B737', service: 'Dîner', pax: 120 }
];
const FLIGHTS = [];
WEEK.forEach((d, di) => BASE_FLIGHTS.forEach((b, i) => FLIGHTS.push({
  ...b, id: `${b.num}-${d.slice(0, 2)}${d.slice(3, 5)}`, date: d, fromTNR: b.route.startsWith('TNR'),
  pax: Math.max(20, b.pax + ((di * 7 + i * 3) % 11) - 5), prepared: null, recovered: {}
})));

const RECOVERIES = [
  { id: 'RCP-2026-0302', date: TODAY, flight: 'MD325', route: 'DIE → TNR', motif: 'Retour normal', by: 'Agent ESD', status: 'Saisie', lines: [{ code: 'ART-014', rec: 5, ok: 5, bad: 0, dlc: '' }, { code: 'ART-039', rec: 4, ok: 4, bad: 0, dlc: '2026-12-10' }] },
  { id: 'RCP-2026-0301', date: TODAY, flight: 'MD313', route: 'NOS → TNR', motif: 'Retour normal', by: 'Agent ESD', status: 'Saisie', lines: [{ code: 'ART-014', rec: 6, ok: 4, bad: 2, dlc: '' }, { code: 'ART-022', rec: 2, ok: 2, bad: 0, dlc: '2027-06-15' }, { code: 'ART-039', rec: 5, ok: 3, bad: 2, dlc: '2026-12-10' }] },
  { id: 'RCP-2026-0298', date: '02/12/2026', flight: 'MD511', route: 'TMM → TNR', motif: 'Retour normal', by: 'Agent ESD', status: 'Affectée', assigned: 'Dotations du 03/12/2026', lines: [{ code: 'ART-014', rec: 8, ok: 7, bad: 1, dlc: '' }] }
];

const ROULANT = [
  { id: 'CH-12', code: 'ART-088', store: 'PREST_ROUL', status: 'En service', uses: 412, washes: 0, repairs: 1, last: '03/12 — mis à bord MD312' },
  { id: 'CH-07', code: 'ART-088', store: 'PREST_ROUL', status: 'En réparation', uses: 688, washes: 0, repairs: 3, last: '01/12 — fiche d\'anomalie FA-2026-022' },
  { id: 'CH-03', code: 'ART-088', store: 'M1', status: 'Rendu', uses: 150, washes: 0, repairs: 0, last: '28/11 — rendu au magasin central' },
  { id: 'LN-04', code: 'ART-051', store: 'PREST_ROUL', status: 'En lavage', uses: 86, washes: 84, repairs: 0, last: '02/12 — retour MD704' },
  { id: 'LN-09', code: 'ART-051', store: 'PREST_ROUL', status: 'En service', uses: 12, washes: 11, repairs: 0, last: '03/12 — mis à bord MD324' }
];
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
  { store: 'PREST_ESD', date: '30/11/2026', status: 'Reçu', lines: [{ code: 'ART-014', qty: 140 }, { code: 'ART-022', qty: 48 }, { code: 'ART-039', qty: 65 }, { code: 'ART-045', qty: 28 }] },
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
  { name: 'Rasoa M.', role: 'Magasinier suppléant', sites: 'TNR (M1)', replaces: 'Rakoto J.', active: true },
  { name: 'Rabe H.', role: 'Responsable du magasin', sites: 'Tous', replaces: '', active: true },
  { name: 'Andriamanana T.', role: 'Responsable suppléant', sites: 'Tous', replaces: 'Rabe H.', active: true },
  { name: 'Chef escale TNR', role: "Chef d'escale", sites: 'TNR (lecture stocks ESD + M1)', replaces: '', active: true },
  { name: 'Chef escale NOS', role: "Chef d'escale", sites: 'NOS uniquement', replaces: '', active: true },
  { name: 'Chef escale DIE', role: "Chef d'escale", sites: 'DIE uniquement', replaces: '', active: true },
  { name: 'Agent ESD', role: 'Prestataire', sites: 'ESD, Roulant', replaces: '', active: true },
  { name: 'Randria K.', role: 'Service des achats', sites: 'Achats', replaces: '', active: true }
];

const DELEGATIONS = [
  { id: 'DEL-2026-01', fonction: 'Magasinier', titulaire: 'Rakoto J.', suppleant: 'Rasoa M.', from: '01/12/2026', to: '05/12/2026', motif: 'Congés' },
  { id: 'DEL-2026-02', fonction: 'Responsable du magasin', titulaire: 'Rabe H.', suppleant: 'Andriamanana T.', from: '15/12/2026', to: '20/12/2026', motif: 'Mission' }
];

// Référentiel des 27 cas d'utilisation
const USE_CASES = [
  ['UC-A1', 'A', 'Créer, modifier les articles et leurs lots', 'Magasinier', 'magasinier', 'articles', "Fiche article unique (code vérifié), unité, conversion carton, seuils ; lots avec date d'entrée et date de péremption."],
  ['UC-A2', 'A', 'Gérer fournisseurs et prestataire (fiche + historique)', 'Magasinier / Achats', 'magasinier', 'partenaires', 'Création, modification, désactivation, suppression si aucune opération ; fiche avec historique.'],
  ['UC-A3', 'A', 'Gérer les magasins (M1, ESD, Roulant, Douane, Escales)', 'Responsable', 'responsable', 'stocks', 'Magasins enregistrés séparément.'],
  ['UC-A4', 'A', 'Comptes, droits et suppléants (délégation datée)', 'Responsable + IT', 'responsable', 'comptes', 'Suppléant aux droits réduits qui valide « pour le compte de » le titulaire pendant une délégation datée.'],
  ['UC-A5', 'A', "Valider le stock d'ouverture", 'Responsable', 'responsable', 'inventaire', "Comptage daté rapproché des fiches puis quantité d'ouverture validée."],
  ['UC-B1', 'B', 'Réceptionner un bon de commande (2 agents, BL importé)', 'Magasinier', 'magasinier', 'reception', 'Attendu / livré / accepté / refusé / manquant par ligne, justificatifs, livraison de remplacement rattachée.'],
  ['UC-B2', 'B', 'Sortir des articles avec choix du lot (prévu / réel)', 'Magasinier', 'magasinier', 'transfert_prest', 'Lot remis enregistré ; seule la quantité réellement remise diminue le stock.'],
  ['UC-B3', 'B', "Livrer le prestataire et suivre jusqu'à la réception", 'Magasinier', 'magasinier', 'transfert_prest', "Demande → envoi → transit → réception à l'aveugle → comparaison → justificatif ou remplacement."],
  ['UC-B4', 'B', 'Corriger une opération validée sans effacement', 'Responsable', 'responsable', 'mouvements', 'Écriture corrective liée avec motif et pièce.'],
  ['UC-B5', 'B', 'Mode dégradé hors ligne sur pièces numérotées', 'Magasinier', 'magasinier', 'dashboard', 'Bouton « En ligne » du bandeau supérieur.'],
  ['UC-B6', 'B', 'Contrôler le plomb du magasin central', 'Magasinier', 'magasinier', 'dashboard', 'Bouton « Plomb M1 » en bas du menu.'],
  ['UC-C1', 'C', 'Consulter stocks multi-sites et tableau de bord', 'Magasinier / Resp.', 'magasinier', 'stocks', 'Enregistré, bloqué, disponible, transit et dernier comptage par magasin.'],
  ['UC-C2', 'C', 'Exporter commandes, dotations, urgences, récupérations', 'Magasinier / Resp.', 'magasinier', 'recuperations', 'Exports CSV depuis chaque liste.'],
  ['UC-D1', 'D', 'Planifier et valider un comptage (5 types)', 'Magasinier / Resp.', 'magasinier', 'inventaire', 'Type de comptage, brouillon pour tous les articles actifs, validation.'],
  ['UC-D2', 'D', "Traiter un écart d'inventaire", 'Responsable', 'responsable', 'inventaire', 'Écart justifié par pièce ou PV signé, puis régularisation liée.'],
  ['UC-D3', 'D', 'Isoler, décider et sortir les périmés / retirés', 'Magasinier → Resp.', 'magasinier', 'perimes', 'Photo, registre, décision signée, exécution avec preuve ; une seule diminution.'],
  ['UC-E1', 'E', "Préparer les dotations de vol dans la limite de l'estimation", 'Prestataire', 'prestataire', 'vols', 'Dotation standard (appareil, trajet) + consommables selon service et passagers.'],
  ['UC-E2', 'E', 'Complément urgent (escales : sur leur stock ; TNR : validé par le responsable)', "Chef d'escale", 'escale', 'urgences', 'Escales : sortie urgente sur leur propre stock. Escale TNR : demande servie par le prestataire et/ou le magasin central.'],
  ['UC-E3', 'E', 'Saisir les récupérations et les affecter aux dotations du lendemain', 'Prestataire', 'prestataire', 'recuperations', "Saisie par vol, total du jour, prévisualisation et validation de l'affectation."],
  ['UC-F1', 'F', "Traiter une demande de dotation d'escale (bordereau fret)", 'Magasinier / Resp.', 'magasinier', 'dotation_escale', "Demande → bordereau prérempli → mise à bord → notification à l'escale."],
  ['UC-F2', 'F', "Réceptionner à l'escale (saisie à l'aveugle, complémentaire)", "Chef d'escale", 'escale', 'receptions_dest', "Quantités saisies sans voir l'envoyé (ou import Excel) ; la différence reste en transit jusqu'à la réception complémentaire."],
  ['UC-F3', 'F', "Rapprocher l'état du lundi du prestataire", 'Responsable', 'responsable', 'rapprochement', 'Aucune entrée créée ; « information attendue » si absent.'],
  ['UC-F4', 'F', 'Suivre chariots et linge (utilisations, lavages, réparations)', 'Magasinier', 'magasinier', 'roulant', "Nombre d'utilisations, statuts, fiche d'anomalie, rapprochement du linge par vol."],
  ['UC-G1', 'G', 'Alertes sécurité, point de commande, péremption < 3 mois', 'Magasinier / Resp.', 'magasinier', 'dashboard', 'Alertes avec couverture en jours.'],
  ['UC-G2', 'G', "Demande d'achat et bon de commande par fournisseur", 'Magasinier / Resp. → Achats', 'responsable', 'achats', 'Validation des échantillons, BC émis par le magasin, commande passée par les Achats avec date de livraison prévue.'],
  ['UC-G3', 'G', 'Saisir les offres fournisseurs', 'Service des achats', 'achats', 'achats', 'Offre multi-articles, fournisseur choisi dans la liste ou créé à la volée.'],
  ['UC-H1', 'H', 'Magasin sous douane', 'Magasin / Douane', 'responsable', 'stocks', 'Magasin sous douane présent dans la situation des stocks.']
].map(([ref, pkg, title, actor, role, view, desc]) => ({ ref, pkg, title, actor, role, view, desc }));

export {
  TODAY, TOMORROW, WEEK, DAY_NAMES, ISO_TODAY, ISO_3M, STORES_META, ESCALES, INV_TYPES, VALO_DATE, CONSO,
  ARTICLES, LAST_COUNT, PARTNERS, DAS, OFFERS, BCS, RECEPTIONS, REQ_PREST, DEM_ESC, ENVOIS, NOTIFS, URGENTS, URG_ALLOW,
  DOT_STD, FLIGHTS, RECOVERIES, ROULANT, LINGE_VOLS, REGISTRE, INVENTAIRES, SUGGESTED, MOVEMENTS, ETATS, SIGNALEMENTS,
  PERTES, USERS, DELEGATIONS, USE_CASES
};
