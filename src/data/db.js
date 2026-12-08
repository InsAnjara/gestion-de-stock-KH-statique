// Données métier fictives (en mémoire) — reprises du prototype v5.4.
// Les tableaux / objets sont exportés en const et modifiés en place (push / unshift / splice / delete).
const parseFr = d => { const [dd, mm, yy] = d.slice(0, 10).split('/').map(Number); return new Date(yy, mm - 1, dd); };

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

// Prix moyen pondéré (PMP) courant et PMP arrêté au 30/11/2026 (valorisation du mois précédent)
const PMP = { 'ART-030': [1200, 1180], 'ART-014': [450, 445], 'ART-022': [36000, 35800], 'ART-039': [12000, 12000], 'ART-045': [6000, 5950], 'ART-051': [8500, 8500], 'ART-088': [850000, 850000] };
const ESC_TARGET = { 'ART-030': 120, 'ART-014': 250, 'ART-022': 40, 'ART-039': 60, 'ART-045': 0, 'ART-051': 40, 'ART-088': 8 };
// FICTIF : stocks des escales Sainte-Marie et Majunga (étapes des rotations régionales TNR → La Réunion → SMS / MJN → TNR)
const NEW_ESC = { 'ART-014': [70, 140], 'ART-022': [12, 30], 'ART-039': [14, 35], 'ART-051': [10, 30], 'ART-088': [3, 7], 'ART-030': [40, 85] };
// Fiche denrée : récupérable (rendue non entamée), sous emballage, chaîne du froid (+ « périssable » = date limite)
const DENREE = { 'ART-014': { recup: true, pack: true }, 'ART-022': { recup: true, pack: true, cold: true }, 'ART-039': { recup: true, pack: true }, 'ART-045': { recup: true, pack: true }, 'ART-030': { recup: true, pack: true } };
ARTICLES.forEach(a => { if (NEW_ESC[a.code]) [a.stocks.SMS, a.stocks.MJN] = NEW_ESC[a.code]; a.recov = {}; a.hold = {}; Object.assign(a, { recup: false, pack: false, cold: false }, DENREE[a.code] || {}); });
ARTICLES.forEach(a => { [a.price, a.pricePrev] = PMP[a.code]; a.esc = {}; ESCALES.forEach(e => a.esc[e] = { min: a.escMin, target: ESC_TARGET[a.code] }); delete a.escMin; });
const VALO_DATE = '30/11/2026';

const LAST_COUNT = { SMS: '29/11/2026', MJN: '27/11/2026', M1: '02/12/2026 (tournant hebdo.)', PREST_ESD: '30/11/2026 (état du lundi)', PREST_ROUL: '23/11/2026 (état du lundi)', DOUANE: '30/11/2026', NOS: '28/11/2026', DIE: '28/11/2026', TMM: '21/11/2026' };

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
  { to: 'M1', date: '03/12/2026 07:00', text: 'Comptage en retard : inventaire mensuel ESD prévu le 30/11/2026 non réalisé.' },
  { to: 'NOS', date: '03/12/2026 07:00', text: 'Rappel : inventaire mensuel NOS planifié le 05/12/2026 (J-2).' },
  { to: 'NOS', date: '03/12/2026 13:10', text: 'Alerte de seuil : Collation sucré-salé (18, seuil 25) et Serviettes & linge Business (15, seuil 20) sous le seuil. Créez la demande de dotation préremplie depuis l\'alerte.' },
  { to: 'NOS', date: '02/12/2026 16:25', text: 'Demande DES-2026-0019 traitée : envoi ENV-2026-0102 mis à bord du vol MD312 du 03/12/2026 (fret).' },
  { to: 'M1', date: '02/12/2026 16:45', text: 'Écart à la réception de ENV-2026-0098 (Roulant) : 2 lots de linge non reçus, justificatif joint.' },
  { to: 'PREST', date: '03/12/2026 07:45', text: 'Envoi ENV-2026-0101 en transit vers ESD : réception à confirmer.' }
];

const URGENTS = [
  { id: 'URG-2026-0010', escale: 'SMS', flight: 'MD083 SMS → TNR (04/12 10:10)', flightId: 'MD083-0412', date: TOMORROW, time: '14:05', by: "Chef d'escale SMS", motif: 'Ajout de passagers dernière minute', status: 'En attente', lines: [{ code: 'ART-030', qty: 30 }, { code: 'ART-039', qty: 20 }] },
  { id: 'URG-2026-0009', escale: 'NOS', flight: 'MD326 NOS → DIE (04/12 10:30)', flightId: 'MD326-0412', date: TOMORROW, time: '13:40', by: "Chef d'escale NOS", motif: "Changement d'appareil", status: 'En attente', lines: [{ code: 'ART-039', qty: 160 }, { code: 'ART-030', qty: 25 }] },
  { id: 'URG-2026-0008', escale: 'SMS', flight: 'MD083 SMS → TNR (03/12 10:10)', flightId: 'MD083-0312', date: TODAY, time: '09:20', by: "Chef d'escale SMS", motif: 'Ajout de passagers dernière minute', status: 'Servie', validatedBy: 'Raharison L. (Resp. des dotations — PAB)', hors: 'Non', lines: [{ code: 'ART-030', qty: 25, src: { SMS: 25 } }, { code: 'ART-014', qty: 30, src: { SMS: 30 } }] },
  { id: 'URG-2026-0007', escale: 'TNR', flight: 'MD312 TNR → NOS (03/12 06:40)', flightId: 'MD312-0312', date: TODAY, time: '06:05', by: "Chef d'escale TNR", motif: 'Surbooking (+24 passagers)', status: 'En attente', lines: [{ code: 'ART-045', qty: 40 }, { code: 'ART-022', qty: 1 }] }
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
const SERVICES = ['Petit-déjeuner', 'Collation', 'Déjeuner', 'Dîner'];
const TRANCHES = [
  { from: '04:00', to: '09:29', service: 'Petit-déjeuner' }, { from: '09:30', to: '11:29', service: 'Collation' },
  { from: '11:30', to: '13:59', service: 'Déjeuner' }, { from: '14:00', to: '17:59', service: 'Collation' }, { from: '18:00', to: '23:59', service: 'Dîner' }
];
const trancheOf = dep => (TRANCHES.find(t => dep >= t.from && dep <= t.to) || TRANCHES[TRANCHES.length - 1]).service;
// Trajet = une étape (ex. TNR → NOS) : liste issue du programme des vols
const ETAPES = () => [...new Set(BASE_FLIGHTS.map(b => b.route))];
const DOT_STD = [
  { id: 'DS-AT7-PAX-V3', ac: 'AT7', type: 'Passager', version: 'V3', from: '01/11/2026', to: '31/03/2027', approved: 'Resp. des dotations PAB + service PNC', lines: [{ code: 'ART-088', qty: 1 }, { code: 'ART-051', qty: 2 }] },
  { id: 'DS-B737-PAX-V2', ac: 'B737', type: 'Passager', version: 'V2', from: '01/10/2026', to: '31/03/2027', approved: 'Resp. des dotations PAB + service PNC', lines: [{ code: 'ART-088', qty: 3 }, { code: 'ART-051', qty: 6 }] },
  { id: 'DS-AT7-FRET-V1', ac: 'AT7', type: 'Fret', version: 'V1', from: '01/11/2026', to: '31/03/2027', approved: 'Resp. des dotations PAB', lines: [{ code: 'ART-051', qty: 1 }] },
  { id: 'DS-AT7-EVASAN-V1', ac: 'AT7', type: 'Evasan', version: 'V1', from: '01/11/2026', to: '31/03/2027', approved: 'Resp. des dotations PAB + médecin', lines: [{ code: 'ART-051', qty: 2 }, { code: 'ART-088', qty: 1 }] }
];
// Consommables par personne servie, par tranche horaire — versionnés avec date de validité
const CONSO_V = [{ id: 'CV-V1', version: 'V1', from: '01/11/2026', by: 'Raharison L. (Resp. des dotations — PAB)', note: 'Paramétrage initial', conso: {
  'Petit-déjeuner': { 'ART-045': 1, 'ART-014': 1, 'ART-022': 1 / 24, 'ART-030': 0.5 },
  'Collation': { 'ART-039': 1, 'ART-014': 1, 'ART-030': 1 },
  'Déjeuner': { 'ART-039': 1, 'ART-014': 2, 'ART-022': 1 / 24, 'ART-030': 1 },
  'Dîner': { 'ART-039': 1, 'ART-014': 2, 'ART-022': 1 / 24, 'ART-030': 1 } },
  // Règles par étape / tranche / type / appareil : remplacent la quantité de base ; la règle la plus précise l'emporte (l'étape prime)
  rules: [
    { etape: 'TNR → MJN', service: 'Dîner', type: '*', ac: '*', code: 'ART-039', r: 2, note: 'Étape longue : 2 collations' },
    { etape: 'TNR → RUN', service: '*', type: '*', ac: '*', code: 'ART-022', r: 2 / 24, note: 'Vol régional : 2 jus par personne' },
    { etape: '*', service: '*', type: 'Fret', ac: '*', code: 'ART-030', r: 2, note: 'Équipage fret : 2 bouteilles' }
  ] }];
const consoAt = d => [...CONSO_V].sort((x, y) => parseFr(x.from) - parseFr(y.from)).filter(v => parseFr(v.from) <= parseFr(d)).slice(-1)[0] || CONSO_V[0];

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
  type: 'Passager', ...b, id: `${b.num}-${d.slice(0, 2)}${d.slice(3, 5)}`, date: d, fromTNR: b.route.startsWith('TNR'), service: trancheOf(b.dep),
  pax: b.pax ? Math.max(20, b.pax + ((di * 7 + i * 3) % 11) - 5) : 0, prepared: null, recovered: {}
})));
FLIGHTS.forEach(f => FMAP[f.id] = f);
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
const stdFor = f => DOT_STD.filter(x => x.ac === f.ac && x.type === f.type && parseFr(x.from) <= parseFr(f.date)).slice(-1)[0];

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
  // linge : quantités en lavage / en réparation (bloquées)
  const l = ARTICLES.find(x => x.code === 'ART-051'); l.lstate = { PREST_ROUL: { 'En lavage': 18, 'En réparation': 2 } }; l.blocked.PREST_ROUL = (l.blocked.PREST_ROUL || 0) + 20;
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
  { name: 'Agent ESD', role: 'Prestataire', sites: 'ESD, Roulant', replaces: '', active: true },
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
  urg_valid: { label: 'Valider un complément urgent et choisir les sources', roles: ['responsable', 'pab_dot'] },
  sortie_valid: { label: "Valider une sortie déclenchée par un chef d'escale", roles: ['responsable'] },
  dot_param: { label: 'Paramétrer les dotations (versions, tranches, capacités)', roles: ['pab_dot'] },
  cal_edit: { label: 'Planifier les comptages (calendrier)', roles: ['responsable'] },
  cal_view: { label: 'Voir le calendrier des comptages', roles: ['responsable', 'magasinier'] },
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
  ['UC-D1', 'D', 'Planifier et valider un comptage (5 types)', 'Magasinier / Resp.', 'responsable', 'calendrier', 'Calendrier des comptages (rappels, situation à la date), brouillon pour tous les articles actifs, motif du comptage exceptionnel, validation.'],
  ['UC-D4', 'D', 'Inventaire annuel du magasin central en 3 phases', 'Responsable + service financier', 'responsable', 'inventaire', 'Comptage, sorties anticipées, gel M1 et comptage du service financier (quantité retenue), export de valorisation.'],
  ['UC-D2', 'D', "Traiter un écart d'inventaire", 'Responsable', 'responsable', 'inventaire', 'Écart justifié par pièce ou PV signé, puis régularisation liée.'],
  ['UC-D3', 'D', 'Isoler, décider et sortir les périmés / retirés', 'Magasinier → Resp.', 'magasinier', 'perimes', 'Photo, registre, décision signée, exécution avec preuve ; une seule diminution.'],
  ['UC-E1', 'E', 'Préparer les dotations des rotations (toutes les étapes, chargées à TNR)', 'Prestataire', 'prestataire', 'vols', 'Rotations reconstituées depuis le programme ; dotation par tranche horaire de chaque étape, sur la capacité maximale ; modifications du lendemain.'],
  ['UC-E2', 'E', 'Complément urgent multi-sources', "Chef d'escale → magasin central / PAB", 'escale', 'urgences', "Demande du chef d'escale du vol ; validation et choix des sources par ligne (M1, prestataire, escales de la rotation) ; « à sortir » confirmé par l'escale source."],
  ['UC-E3', 'E', 'Récupération après vol : contrôle, stock « récupéré », décision', 'Intervenant de récupération (PAB)', 'pab_recup', 'recuperations', 'Saisie ou import, contrôle transmis au PAB, entrée en stock « récupéré » prioritaire, décision : retour M1, vol choisi ou maintien.'],
  ['UC-E4', 'E', 'Paramétrer les dotations et appliquer une estimation', 'Responsable des dotations (PAB)', 'pab_dot', 'param_dot', 'Tranches horaires, types de vol, capacités, matériel standard, consommables par personne ; versions datées.'],
  ['UC-E5', 'E', 'Sorties de stock (circuit unifié)', "Chef d'escale / Responsable", 'escale', 'sorties', 'Panne, vols irréguliers, risque de péremption vers M1 (en attente de décision), retour ou affectation des récupérés.'],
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
  parseFr, TODAY, TOMORROW, WEEK, DAY_NAMES, ISO_TODAY, ISO_3M, STORES_META, ESCALES, INV_TYPES, EXC_MOTIFS, VALO_DATE,
  ARTICLES, LAST_COUNT, PARTNERS, DAS, OFFERS, BCS, RECEPTIONS, REQ_PREST, DEM_ESC, ENVOIS, NOTIFS, URGENTS, URG_ALLOW,
  CAPA, TYPES_VOL, TV, personsFor, typeRule, SERVICES, TRANCHES, trancheOf, ETAPES, DOT_STD, CONSO_V, consoAt,
  BASE_FLIGHTS, FLIGHTS, FMAP, ROTATIONS, FL, orig, dest, rotLegs, rotRoute, loadFlight, stdFor,
  RECOVERIES, SORTIES, ROULANT, LINGE_VOLS, REGISTRE, INVENTAIRES, SUGGESTED, MOVEMENTS, ETATS, SIGNALEMENTS,
  PERTES, USERS, DELEGATIONS, ROLE_COLS, RIGHTS, SUP_LINKS,
  PLAN_TYPES, FREE_TYPES, REPEATS, REMINDERS, MOIS, frToDate, toFr, planDates, COUNT_PLAN, addSeries, USE_CASES
};
