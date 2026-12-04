// Articles & lots, matériel roulant & linge, fournisseurs & prestataires.
import { state, refresh, openModal, closeModal, toast, done } from '../store';
import { TODAY, ARTICLES, ESCALES, STORES_META, MOVEMENTS, ROULANT, LINGE_VOLS, FLIGHTS, PARTNERS, VALO_DATE } from '../data/db';
import { A, P, STORE, fmt, sum, avail, cover, transitTo, me, canAdmin, mga, byArrival, frDate, partnerHistory } from '../lib/helpers';
import { downloadCsv } from '../lib/files';
import {
  PageHead, Card, Table, Btn, Mini, Pill, Mono, KV, Kpi, Tabs, Field, Input, Select, FileInput, Check, Grid, Foot, Actions, H3, Lines, useForm
} from '../components/ui';
import { openStockDetail } from './stock';
import { openOfferForm } from './achats';

// =========================================================================
// ARTICLES & LOTS
// =========================================================================
export function Articles() {
  const can = canAdmin();
  return (
    <>
      <PageHead crumb="Stock › Article (Item) & Lot (Batch)" title="Articles & lots" sub="Une fiche par article (code unique vérifié à la création), unité de stock, conversion carton, lots distincts avec date d'entrée et date de péremption. Cliquez un article pour ouvrir sa fiche."
        actions={can && <Btn k="pri" on={() => openArticleForm()}>+ Nouvel article</Btn>} />
      <Table heads={['Code', 'Article', 'Famille', 'Unité', 'Périssable', 'Réutilisable', '>Sécurité', '>Pt commande', '>PMP (MGA)', 'Statut']}
        rows={ARTICLES.map(x => ({ on: () => openArticle(x.code), c: [<Mono>{x.code}</Mono>, x.name, x.cat, <>{x.unit}{x.packQty > 1 && <> <span className="text-slate-400">({x.packQty}/carton)</span></>}</>, x.perishable ? 'Oui' : 'Non', x.reuse ? 'Oui' : 'Non', fmt(x.minStock), fmt(x.cmdPoint), fmt(x.price), <Pill>{x.active ? 'Actif' : 'Inactif'}</Pill>] }))} />
    </>
  );
}
function MoveHist({ code }) {
  const mv = MOVEMENTS.filter(m => m.code === code && m.qty);
  const tin = sum(mv.filter(m => m.qty > 0), m => m.qty), tout = -sum(mv.filter(m => m.qty < 0), m => m.qty);
  return (
    <>
      <div className="flex flex-wrap gap-3 text-xs">
        <span className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 font-semibold">Entrées : +{fmt(tin)}</span>
        <span className="px-2 py-1 rounded bg-slate-100 text-slate-800 font-semibold">Sorties : −{fmt(tout)}</span>
        <span className="text-slate-500 self-center">{mv.length} mouvement(s) enregistré(s)</span>
      </div>
      <Table heads={['Date', 'Pièce', 'Opération', 'Magasin', '>Entrée', '>Sortie', 'Auteur']} empty="Aucun mouvement enregistré pour cet article."
        rows={mv.map(m => [m.date, <Mono>{m.doc}</Mono>, m.type, STORE(m.store).short, m.qty > 0 ? <span className="text-emerald-700 font-bold">+{fmt(m.qty)}</span> : '', m.qty < 0 ? <span className="font-bold">−{fmt(-m.qty)}</span> : '', m.by])} />
    </>
  );
}
export function openArticleHistory(code) {
  const a = A(code);
  openModal(`${a.code} — ${a.name}`, 'Disponible total, répartition par magasin et historique des entrées et sorties.', () => {
    const stores = STORES_META.filter(m => (a.stocks[m.key] || 0) || transitTo(code, m.key));
    const totAvail = sum(STORES_META, m => avail(a, m.key));
    return (
      <>
        <KV pairs={[['Disponible total (réseau)', `${fmt(totAvail)} ${a.unit}`], ['Disponible magasin central', fmt(avail(a, 'M1'))], ['Bloqué (réseau)', fmt(sum(STORES_META, m => a.blocked[m.key] || 0))], ['En transit', fmt(sum(STORES_META, m => transitTo(code, m.key)))], ['Stock de sécurité M1', fmt(a.minStock)], ['Point de commande M1', fmt(a.cmdPoint)], ['Couverture M1', cover(a)], ['Valeur (réseau)', mga(sum(STORES_META, m => (a.stocks[m.key] || 0) * a.pricePrev))]]} />
        <H3>Disponible par magasin</H3>
        <Table heads={['Magasin', '>Enregistré', '>Bloqué', '>Disponible', '>En transit']} rows={stores.map(m => ({ on: () => openStockDetail(code, m.key), c: [m.label, fmt(a.stocks[m.key] || 0), fmt(a.blocked[m.key] || 0), <strong>{fmt(avail(a, m.key))}</strong>, fmt(transitTo(code, m.key))] }))
          .concat([{ cls: 'bg-slate-50', c: [<strong>Total</strong>, fmt(sum(stores, m => a.stocks[m.key] || 0)), fmt(sum(stores, m => a.blocked[m.key] || 0)), <strong>{fmt(totAvail)}</strong>, fmt(sum(stores, m => transitTo(code, m.key)))] }])} />
        <H3>Historique des entrées et sorties</H3>
        <MoveHist code={code} />
        <Actions><Btn on={() => openArticle(code)}>Ouvrir la fiche article</Btn></Actions>
      </>
    );
  });
}
export function openArticle(code) {
  const a = A(code);
  openModal(`${a.code} — ${a.name}`, `${a.cat} • ${a.unit} (${a.packQty}/carton)`, () => (
    <>
      <KV pairs={[['PMP actuel', mga(a.price)], ['PMP au ' + VALO_DATE, mga(a.pricePrev)], ['Stock de sécurité', fmt(a.minStock)], ['Point de commande', fmt(a.cmdPoint)], ['Conso. moyenne / jour', fmt(a.avgDaily)], ['Couverture M1', cover(a)], ['Périssable', a.perishable ? 'Oui' : 'Non'], ['Statut', <Pill>{a.active ? 'Actif' : 'Inactif'}</Pill>]]} />
      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-2"><H3>Lots</H3><Table heads={['Lot', "Date d'entrée", 'Date de péremption', '>Qté M1']} rows={[...a.lots].sort(byArrival).map(l => [<Mono>{l.lot}</Mono>, l.arrival, frDate(l.expiry), fmt(l.qty)])} /></div>
        <div className="space-y-2"><H3>Historique des créations & modifications</H3><div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">{a.history.map((h, i) => <div key={i}>• {h}</div>)}</div></div>
      </div>
      <H3>Historique des entrées et sorties</H3>
      <MoveHist code={code} />
      {canAdmin() && <Actions><Btn on={() => toggleArticle(a.code)}>{a.active ? 'Désactiver' : 'Réactiver'}</Btn><Btn k="pri" on={() => openArticleForm(a.code)}>Modifier</Btn></Actions>}
    </>
  ));
}
function ArticleForm({ old }) {
  const a = old ? A(old) : null;
  const [v, bind] = useForm(a
    ? { code: a.code, name: a.name, cat: a.cat, unit: a.unit, pack: a.packQty, avg: a.avgDaily, min: a.minStock, cmd: a.cmdPoint, per: a.perishable, reuse: a.reuse }
    : { code: 'ART-095', name: 'Plateau petit-déjeuner éco', cat: 'Consommable', unit: 'Pièce', pack: 1, avg: 0, price: 0, min: 100, cmd: 200, per: false, reuse: false });
  const save = () => {
    const code = v.code.trim().toUpperCase(), name = v.name.trim();
    if (!code || !name) return toast('Code et désignation obligatoires.');
    if ((!old || code !== old) && ARTICLES.some(x => x.code === code)) return toast(`Le code ${code} existe déjà : utilisez la fiche existante.`);
    const vals = { code, name, cat: v.cat, unit: v.unit.trim(), packQty: +v.pack || 1, avgDaily: +v.avg || 0, minStock: +v.min || 0, cmdPoint: +v.cmd || 0, perishable: v.per, reuse: v.reuse };
    if (old) { a.history.unshift(`${TODAY} — Modifié par ${me()}${old !== code ? ` (code ${old} → ${code})` : ''}`); Object.assign(a, vals); }
    else { const pr = +v.price || 0, esc0 = {}; ESCALES.forEach(e => esc0[e] = { min: 0, target: 0 }); ARTICLES.push({ ...vals, price: pr, pricePrev: pr, esc: esc0, active: true, prestMin: 0, stocks: {}, blocked: {}, lots: [], history: [`${TODAY} — Création par ${me()}`] }); }
    openArticle(code); toast(old ? `Article ${code} mis à jour.` : `Article ${code} créé.`);
  };
  return (
    <>
      <Grid>
        <Field label="Code"><Input {...bind('code')} /></Field>
        <Field label="Désignation"><Input {...bind('name')} /></Field>
        <Field label="Famille"><Select {...bind('cat')} opts={['Consommable', 'Boisson', 'Lingerie', 'Matériel roulant']} /></Field>
        <Field label="Unité de stock"><Input {...bind('unit')} /></Field>
        <Field label="Pièces par carton (conversion validée)"><Input type="number" {...bind('pack')} /></Field>
        <Field label="Consommation moyenne / jour"><Input type="number" {...bind('avg')} /></Field>
        {!a && <Field label="Prix unitaire initial (MGA)"><Input type="number" {...bind('price')} /></Field>}
        <Field label="Stock de sécurité"><Input type="number" {...bind('min')} /></Field>
        <Field label="Point de commande"><Input type="number" {...bind('cmd')} /></Field>
        <Check checked={v.per} onChange={bind('per').onChange}>Périssable (lot + date de péremption)</Check>
        <Check checked={v.reuse} onChange={bind('reuse').onChange}>Réutilisable (matériel / linge)</Check>
      </Grid>
      <Foot><Btn k="pri" on={save}>{a ? 'Enregistrer' : "Créer l'article"}</Btn></Foot>
    </>
  );
}
function openArticleForm(code) {
  openModal(code ? `Modifier l'article ${code}` : 'Nouvel article', code ? "Les modifications sont journalisées dans l'historique." : 'Le code est vérifié avant création : un article = une fiche.', () => <ArticleForm old={code} />);
}
function toggleArticle(code) { const a = A(code); a.active = !a.active; a.history.unshift(`${TODAY} — ${a.active ? 'Réactivé' : 'Désactivé'} par ${me()}`); toast(`Article ${code} ${a.active ? 'réactivé' : 'désactivé'}.`); }

// =========================================================================
// MATÉRIEL ROULANT & LINGE
// =========================================================================
export function Roulant() {
  const can = ['magasinier', 'responsable', 'prestataire'].includes(state.role);
  const cnt = s => ROULANT.filter(r => r.status === s).length;
  const ecTot = sum(LINGE_VOLS, x => x.out - x.back);
  return (
    <>
      <PageHead crumb="Stock › Équipement (Serial No)" title="Matériel roulant & linge de bord" sub="Suivi par équipement : nombre d'utilisations (vols), lavages, réparations et statut. Rapprochement du linge embarqué / revenu par vol."
        actions={can && <><Btn on={openEquipForm}>+ Nouvel équipement</Btn><Btn k="pri" on={openRoulantMove}>+ Enregistrer un mouvement</Btn></>} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="En service" val={cnt('En service')} sub="équipements" color="text-emerald-700" />
        <Kpi label="En lavage" val={cnt('En lavage')} sub="lots de linge" color="text-blue-700" />
        <Kpi label="En réparation" val={cnt('En réparation')} sub="avec fiche d'anomalie" color="text-amber-700" />
        <Kpi label="Manquants / inutilisables" val={cnt('Manquant') + cnt('Inutilisable')} sub="à réapprovisionner" color="text-red-700" />
      </div>
      <Table heads={['Réf.', 'Article', 'Magasin', 'Statut', '>Utilisations (vols)', '>Lavages', '>Réparations', 'Dernier mouvement']}
        rows={ROULANT.map(r => [<Mono>{r.id}</Mono>, A(r.code).name, STORE(r.store).short, <Pill>{r.status}</Pill>, fmt(r.uses), fmt(r.washes), fmt(r.repairs), r.last])} />
      <Card title={`Linge : rapprochement embarqué / revenu (mois en cours • ${ecTot} pièce(s) à expliquer)`} extra={can && <Mini on={openLingeForm}>+ Compte rendu de vacation</Mini>}>
        <Table heads={['Vol', 'Date', 'Compte rendu de vacation', '>Embarqué', '>Revenu', '>Écart']}
          rows={LINGE_VOLS.map(x => [x.flight, x.date, x.cr, fmt(x.out), fmt(x.back), <span className={x.out !== x.back ? 'text-red-600 font-bold' : ''}>{x.back - x.out}</span>])} />
      </Card>
    </>
  );
}
function EquipForm() {
  const [v, bind] = useForm({ id: 'CH-15', code: 'ART-088', store: 'PREST_ROUL' });
  const save = () => {
    const id = v.id.trim().toUpperCase();
    if (!id || ROULANT.some(r => r.id === id)) return toast('Référence vide ou déjà utilisée.');
    ROULANT.unshift({ id, code: v.code, store: v.store, status: 'En service', uses: 0, washes: 0, repairs: 0, last: `${TODAY} — création` });
    done(`Équipement ${id} créé.`);
  };
  return (
    <>
      <Grid cols="grid-cols-1 sm:grid-cols-3">
        <Field label="Référence"><Input {...bind('id')} /></Field>
        <Field label="Article"><Select {...bind('code')} opts={ARTICLES.filter(a => a.reuse).map(a => [a.code, a.name])} /></Field>
        <Field label="Magasin"><Select {...bind('store')} opts={['M1', 'PREST_ROUL', ...ESCALES].map(k => [k, STORE(k).short])} /></Field>
      </Grid>
      <Foot><Btn k="pri" on={save}>Créer</Btn></Foot>
    </>
  );
}
const openEquipForm = () => openModal('Nouvel équipement', 'Chariot ou lot de linge suivi individuellement.', () => <EquipForm />);
function RoulantMoveForm() {
  const [v, bind] = useForm({ id: ROULANT[0].id, act: 'bord', vol: 'MD324', file: '' });
  const save = () => {
    const r = ROULANT.find(x => x.id === v.id), act = v.act, vol = v.vol.trim(), f = v.file;
    if (['reparation', 'inutilisable'].includes(act) && !f) return toast("Joignez la fiche d'anomalie.");
    const M = { bord: ['En service', 'mis à bord ' + vol, () => r.uses++], retour: ['En service', 'retour ' + vol], lavage: ['En lavage', 'envoyé au lavage', () => r.washes++], retlavage: ['En service', 'retour du lavage'], reparation: ['En réparation', 'en réparation — ' + f, () => r.repairs++], manquant: ['Manquant', 'déclaré manquant'], inutilisable: ['Inutilisable', 'déclaré inutilisable — ' + f], rendu: ['Rendu', 'rendu au magasin central'] }[act];
    r.status = M[0]; r.last = `${TODAY.slice(0, 5)} — ${M[1]}`; if (M[2]) M[2]();
    done(`${r.id} : ${M[1]}.`);
  };
  return (
    <>
      <Grid>
        <Field label="Équipement"><Select {...bind('id')} opts={ROULANT.map(r => [r.id, `${r.id} — ${A(r.code).name} (${r.status})`])} /></Field>
        <Field label="Mouvement"><Select {...bind('act')} opts={[['bord', 'Mise à bord (vol)'], ['retour', 'Retour de vol'], ['lavage', 'Envoi au lavage'], ['retlavage', 'Retour du lavage'], ['reparation', "Envoi en réparation (fiche d'anomalie)"], ['manquant', 'Déclaré manquant'], ['inutilisable', 'Déclaré inutilisable'], ['rendu', 'Rendu au magasin central']]} /></Field>
        <Field label="Vol (si mise à bord / retour)"><Input {...bind('vol')} /></Field>
        <Field label="Fiche d'anomalie (obligatoire pour réparation / inutilisable)"><FileInput onChange={bind('file').onChange} /></Field>
      </Grid>
      <Foot><Btn k="pri" on={save}>Enregistrer</Btn></Foot>
    </>
  );
}
const openRoulantMove = () => openModal('Enregistrer un mouvement chariot / linge', "Chaque mise à bord incrémente le nombre d'utilisations ; chaque envoi au lavage le nombre de lavages.", () => <RoulantMoveForm />);
function LingeForm() {
  const fl = FLIGHTS.filter(f => f.date === TODAY && f.fromTNR);
  const [v, bind] = useForm({ vol: fl[0].num, cr: 'CRV-0312-', out: 20, back: 20 });
  const save = () => { LINGE_VOLS.push({ flight: v.vol, date: TODAY, out: +v.out || 0, back: +v.back || 0, cr: v.cr }); done('Compte rendu de vacation enregistré.'); };
  return (
    <>
      <Grid cols="grid-cols-1 sm:grid-cols-4">
        <Field label="Vol"><Select {...bind('vol')} opts={fl.map(f => f.num)} /></Field>
        <Field label="N° compte rendu"><Input {...bind('cr')} /></Field>
        <Field label="Embarqué"><Input type="number" {...bind('out')} /></Field>
        <Field label="Revenu"><Input type="number" {...bind('back')} /></Field>
      </Grid>
      <Foot><Btn k="pri" on={save}>Enregistrer</Btn></Foot>
    </>
  );
}
const openLingeForm = () => openModal('Compte rendu de vacation — linge', 'Quantités de linge mises à bord et revenues pour un vol au départ de TNR.', () => <LingeForm />);

// =========================================================================
// FOURNISSEURS & PRESTATAIRES (CRUD + fiche avec historique)
// =========================================================================
export function Partenaires() {
  const can = ['magasinier', 'responsable', 'achats'].includes(state.role);
  const list = PARTNERS.filter(p => state.partType === 'Tous' || p.type === state.partType);
  return (
    <>
      <PageHead crumb="Achats › Fournisseur (Supplier)" title="Fournisseurs & prestataires" sub="Fiche de chaque partenaire avec l'historique de ses opérations. L'inscription d'un partenaire ne crée aucun compte d'accès."
        actions={can && <Btn k="pri" on={() => openPartnerForm()}>+ Nouveau partenaire</Btn>} />
      <Tabs items={[['Tous', 'Tous'], ['Fournisseur', 'Fournisseurs'], ['Prestataire', 'Prestataires']]} active={state.partType} onPick={k => { state.partType = k; refresh(); }} />
      <Table heads={['Code', 'Nom', 'Type', 'Contact', 'Téléphone', 'Email', 'Statut', '']}
        rows={list.map(p => ({
          on: () => openPartner(p.id), c: [<Mono>{p.id}</Mono>, <strong>{p.name}</strong>, p.type, p.contact, p.phone, p.email, <Pill>{p.active ? 'Actif' : 'Inactif'}</Pill>,
            can ? <div className="flex gap-1 justify-end"><Mini on={() => openPartnerForm(p.id)}>Modifier</Mini><Mini on={() => togglePartner(p.id)}>{p.active ? 'Désactiver' : 'Réactiver'}</Mini><Mini on={() => deletePartner(p.id)}>Supprimer</Mini></div> : '']
        }))} />
    </>
  );
}
function openPartner(id) {
  const p = P(id);
  openModal(p.name, `${p.type} • ${p.id}`, () => {
    const h = partnerHistory(id);
    return (
      <>
        <KV pairs={[['Contact', p.contact], ['Téléphone', p.phone], ['Email', p.email], ['NIF / STAT', p.nif || '—'], ['Adresse', p.address || '—'], ['Statut', <Pill>{p.active ? 'Actif' : 'Inactif'}</Pill>], ['Opérations', h.length], ['Type', p.type]]} />
        <H3>Historique des opérations</H3>
        <Table heads={['Date', 'Opération', 'Pièce', 'Détail', 'Statut']} rows={h.map(r => [r[0], r[1], <Mono>{r[2]}</Mono>, <Lines items={r[3]} />, <Pill>{r[4]}</Pill>])} />
        <div className="flex justify-end"><Btn on={() => downloadCsv(`fiche_${id}.csv`, [['Date', 'Opération', 'Pièce', 'Statut'], ...partnerHistory(id).map(r => [r[0], r[1], r[2], r[4]])])}>Exporter la fiche</Btn></div>
      </>
    );
  });
}
function PartnerForm({ id, returnTo }) {
  const p = id ? P(id) : null;
  const [v, bind] = useForm({ name: p ? p.name : '', type: p ? p.type : 'Fournisseur', contact: p ? p.contact : '', phone: p ? p.phone : '', email: p ? p.email : '', nif: p ? p.nif : '', address: p ? p.address : '' });
  const save = () => {
    const vals = { name: v.name.trim(), type: v.type, contact: v.contact.trim(), phone: v.phone.trim(), email: v.email.trim(), nif: (v.nif || '').trim(), address: (v.address || '').trim() };
    if (!vals.name) return toast('Le nom est obligatoire.');
    if (PARTNERS.some(x => x.id !== id && x.name.toLowerCase() === vals.name.toLowerCase())) return toast('Un partenaire porte déjà ce nom.');
    let nid = id;
    if (id) Object.assign(P(id), vals);
    else { nid = 'PART-0' + (PARTNERS.length + 1); PARTNERS.push({ id: nid, ...vals, active: true }); }
    if (returnTo === 'offer') { state.offerDraft.supplier = nid; openOfferForm(); return toast(`Fournisseur ${vals.name} créé et sélectionné.`); }
    done(`Partenaire ${vals.name} enregistré.`);
  };
  return (
    <>
      <Grid>
        <Field label="Nom / raison sociale"><Input {...bind('name')} /></Field>
        <Field label="Type"><Select {...bind('type')} opts={['Fournisseur', 'Prestataire']} disabled={!!returnTo} /></Field>
        <Field label="Contact"><Input {...bind('contact')} /></Field>
        <Field label="Téléphone"><Input {...bind('phone')} /></Field>
        <Field label="Email"><Input {...bind('email')} /></Field>
        <Field label="NIF / STAT"><Input {...bind('nif')} /></Field>
        <Field label="Adresse" span="sm:col-span-2"><Input {...bind('address')} /></Field>
      </Grid>
      <Foot cancel={returnTo === 'offer' ? "Retour à l'offre" : 'Annuler'} onCancel={returnTo === 'offer' ? () => openOfferForm() : closeModal}>
        <Btn k="pri" on={save}>Enregistrer</Btn>
      </Foot>
    </>
  );
}
export function openPartnerForm(id, returnTo = '') {
  const p = id ? P(id) : null;
  openModal(p ? `Modifier ${p.name}` : 'Nouveau partenaire', returnTo === 'offer' ? "Après l'enregistrement, vous revenez au formulaire d'offre." : 'Informations standards du partenaire.', () => <PartnerForm id={id} returnTo={returnTo} />);
}
function togglePartner(id) { const p = P(id); p.active = !p.active; toast(`${p.name} ${p.active ? 'réactivé' : 'désactivé'}.`); }
function deletePartner(id) {
  if (partnerHistory(id).length) return toast('Partenaire lié à des opérations : suppression impossible, utilisez « Désactiver ».');
  PARTNERS.splice(PARTNERS.findIndex(p => p.id === id), 1); toast('Partenaire supprimé.');
}
