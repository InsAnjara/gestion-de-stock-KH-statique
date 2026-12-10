// Articles & lots, fournisseurs rattachés, fournisseurs & prestataires.
import { useState } from 'react';
import { state, refresh, openModal, closeModal, toast, done } from '../store';
import { TODAY, ARTICLES, ESCALES, STORES_META, MOVEMENTS, ROULANT, PARTNERS, VALO_DATE, OFFERS, SUP_LINKS, FD_FAMS } from '../data/db';
import { A, P, STORE, fmt, sum, avail, cover, transitTo, me, canAdmin, mga, byArrival, frDate, partnerHistory, parseFr } from '../lib/helpers';
import { downloadCsv, downloadSheet, readSheet } from '../lib/files';
import {
  PageHead, Table, Btn, Mini, Pill, Mono, KV, Tabs, Field, Input, Select, Check, Grid, Foot, Actions, H3, Lines, Danger, ArtLabel, C, useForm
} from '../components/ui';
import { isSerial, isLinge, ROUL_STATES, UnitsTable, LingeTable } from './roulant';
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
        actions={can && <><Btn on={openArticlesImport}>Création d'articles en masse (import)</Btn><Btn k="pri" on={() => openArticleForm()}>+ Nouvel article</Btn></>} />
      <Table heads={['Code', 'Article', 'Famille', 'Unité', 'Périssable', 'Récupérable', 'Réutilisable', '>Sécurité ESD', '>Pt commande ESD', '>PMP (MGA)', 'Statut']}
        rows={ARTICLES.map(x => ({ on: () => openArticle(x.code), c: [<Mono>{x.code}</Mono>, x.name, x.cat, <>{x.unit}{x.packQty > 1 && <> <span className="text-slate-400">({x.packQty}/carton)</span></>}</>, x.perishable ? 'Oui' : 'Non', x.recup ? 'Oui' : 'Non', x.reuse ? (isSerial(x) ? 'Oui (par référence)' : 'Oui') : 'Non', fmt(x.minStock), fmt(x.cmdPoint), fmt(x.price), <Pill>{x.active ? 'Actif' : 'Inactif'}</Pill>] }))} />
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
      <KV pairs={[['PMP actuel', mga(a.price)], ['PMP au ' + VALO_DATE, mga(a.pricePrev)], ['Stock de sécurité (ESD)', fmt(a.minStock)], ['Point de commande (ESD)', fmt(a.cmdPoint)], ['Conso. moyenne / jour (ESD)', fmt(a.avgDaily)], ['Couverture (ESD)', cover(a)], ['Périssable (date limite)', a.perishable ? 'Oui' : 'Non'], ['Récupérable', a.recup ? 'Oui' : 'Non'], ['Sous emballage', a.pack ? 'Oui' : 'Non'], ['Chaîne du froid', a.cold ? 'Oui' : 'Non'], ['Suivi', isSerial(a) ? 'Par référence (unité)' : isLinge(a) ? 'Quantité par état' : 'Quantité / lot'], ['Statut', <Pill>{a.active ? 'Actif' : 'Inactif'}</Pill>]]} />
      <SupBlock code={code} />
      {isSerial(a) && <>
        <H3>Unités et leur état ({ROULANT.filter(u => u.code === code).length})</H3>
        <Table heads={['État', ...['M1', 'PREST_ROUL', ...ESCALES].map(k => '>' + STORE(k).short), '>À bord', '>En transit', '>Manquant']} rows={ROUL_STATES.map(st => [<Pill>{st}</Pill>, ...['M1', 'PREST_ROUL', ...ESCALES].map(k => fmt(ROULANT.filter(u => u.code === code && u.store === k && u.state === st && !u.flight).length)),
          st === 'Utilisable' ? fmt(ROULANT.filter(u => u.code === code && u.flight).length) : '', st === 'Utilisable' ? fmt(ROULANT.filter(u => u.code === code && u.state === 'En transit').length) : '', st === 'Utilisable' ? fmt(ROULANT.filter(u => u.code === code && u.state === 'Manquant').length) : ''])} />
        <div className="max-h-80 overflow-auto"><UnitsTable list={ROULANT.filter(u => u.code === code)} /></div>
      </>}
      {isLinge(a) && <><H3>Linge par état</H3><LingeTable /></>}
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
function ArticleForm({ old, pre = {} }) {
  const a = old ? A(old) : null;
  const [v, bind] = useForm(a
    ? { code: a.code, name: a.name, cat: a.cat, fam: String(a.fam || 1), unit: a.unit, pack: a.packQty, avg: a.avgDaily, min: a.minStock, cmd: a.cmdPoint, per: a.perishable, reuse: a.reuse, recup: a.recup, pk: a.pack, cold: a.cold }
    : { code: 'ART-095', name: 'Plateau petit-déjeuner éco', cat: 'Consommable', fam: '1', unit: 'Pièce', pack: 1, avg: 0, price: 0, min: 100, cmd: 200, per: false, reuse: false, recup: !!pre.recup, pk: false, cold: false });
  const save = () => {
    const code = v.code.trim().toUpperCase(), name = v.name.trim();
    if (!code || !name) return toast('Code et désignation obligatoires.');
    if ((!old || code !== old) && ARTICLES.some(x => x.code === code)) return toast(`Le code ${code} existe déjà : utilisez la fiche existante.`);
    const vals = { code, name, cat: v.cat, fam: +v.fam || 0, unit: v.unit.trim(), packQty: +v.pack || 1, avgDaily: +v.avg || 0, minStock: +v.min || 0, cmdPoint: +v.cmd || 0, perishable: v.per, reuse: v.reuse, recup: !!v.recup, pack: !!v.pk, cold: !!v.cold };
    if (old) { a.history.unshift(`${TODAY} — Modifié par ${me()}${old !== code ? ` (code ${old} → ${code})` : ''}`); Object.assign(a, vals); }
    else { const pr = +v.price || 0, esc0 = {}; ESCALES.forEach(e => esc0[e] = { min: 0, target: 0 }); ARTICLES.push({ ...vals, price: pr, pricePrev: pr, esc: esc0, active: true, prestMin: 0, stocks: {}, blocked: {}, hold: {}, recov: {}, lots: [], history: [`${TODAY} — Création par ${me()}`] }); }
    if (state.view !== 'recuperables') openArticle(code); else closeModal();
    toast(old ? `Article ${code} mis à jour.` : `Article ${code} créé.`);
  };
  return (
    <>
      <Grid>
        <Field label="Code"><Input {...bind('code')} /></Field>
        <Field label="Désignation"><Input {...bind('name')} /></Field>
        <Field label="Catégorie"><Select {...bind('cat')} opts={['Consommable', 'Boisson', 'Matériel', 'Lingerie', 'Matériel roulant']} /></Field>
        <Field label="Famille de la fiche de dotation"><Select {...bind('fam')} opts={FD_FAMS.map((x, i) => [String(i), x || '—']).slice(1)} /></Field>
        <Field label="Unité de stock"><Input {...bind('unit')} /></Field>
        <Field label="Pièces par carton (conversion validée)"><Input type="number" {...bind('pack')} /></Field>
        <Field label="Consommation moyenne / jour (ESD)"><Input type="number" {...bind('avg')} /></Field>
        {!a && <Field label="Prix unitaire initial (MGA)"><Input type="number" {...bind('price')} /></Field>}
        <Field label="Stock de sécurité (ESD)"><Input type="number" {...bind('min')} /></Field>
        <Field label="Point de commande (ESD)"><Input type="number" {...bind('cmd')} /></Field>
        <Check checked={v.per} onChange={bind('per').onChange}>Périssable (lot + date de péremption)</Check>
        <Check checked={v.reuse} onChange={bind('reuse').onChange}>Réutilisable (matériel roulant / linge)</Check>
      </Grid>
      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 grid sm:grid-cols-3 gap-2">
        <div className="sm:col-span-3 font-semibold">Denrée (points de contrôle à la récupération)</div>
        <Check checked={v.recup} onChange={bind('recup').onChange}>Récupérable (rendue non entamée)</Check>
        <Check checked={v.pk} onChange={bind('pk').onChange}>Sous emballage (ex. paquet de biscuits)</Check>
        <Check checked={v.cold} onChange={bind('cold').onChange}>Chaîne du froid</Check>
      </div>
      <Foot><Btn k="pri" on={save}>{a ? 'Enregistrer' : "Créer l'article"}</Btn></Foot>
    </>
  );
}
export function openArticleForm(code, pre = {}) {
  openModal(code ? `Modifier l'article ${code}` : 'Nouvel article', code ? "Les modifications sont journalisées dans l'historique." : 'Le code est vérifié avant création : un article = une fiche.', () => <ArticleForm old={code} pre={pre} />);
}
function toggleArticle(code) { const a = A(code); a.active = !a.active; a.history.unshift(`${TODAY} — ${a.active ? 'Réactivé' : 'Désactivé'} par ${me()}`); toast(`Article ${code} ${a.active ? 'réactivé' : 'désactivé'}.`); }

// ----- Création d'articles en masse (import) -----
const ART_IMPORT_COLS = ['Code', 'Désignation', 'Famille', 'Unité', 'Par carton', 'Périssable (O/N)', 'Réutilisable (O/N)', 'Conso. moyenne / jour', 'Stock de sécurité', 'Point de commande', 'PMP (MGA)'];
// Lignes d'import → articles valides + erreurs (code et désignation obligatoires, pas de doublon)
export function parseArticles(rows, existing) {
  const [, ...data] = rows, ok = [], err = [];
  data.forEach((r, n) => {
    const code = String(r[0] || '').trim().toUpperCase(), name = String(r[1] || '').trim();
    if (!code || !name) return err.push(`ligne ${n + 2} : code et désignation obligatoires`);
    if (existing.includes(code) || ok.some(a => a.code === code)) return err.push(`ligne ${n + 2} : ${code} existe déjà`);
    ok.push({ code, name, cat: r[2] || 'Consommable', unit: r[3] || 'Pièce', packQty: +r[4] || 1, perishable: /^o/i.test(r[5]), reuse: /^o/i.test(r[6]), avgDaily: +r[7] || 0, minStock: +r[8] || 0, cmdPoint: +r[9] || 0, price: +r[10] || 0 });
  });
  return { ok, err };
}
function ArticlesImport() {
  const [res, setRes] = useState(null);
  const imp = f => readSheet(f, rows => setRes(parseArticles(rows, ARTICLES.map(a => a.code))));
  const create = () => {
    res.ok.forEach(x => { const e0 = {}; ESCALES.forEach(e => e0[e] = { min: 0, target: 0 }); ARTICLES.push({ ...x, pricePrev: x.price, esc: e0, active: true, prestMin: 0, stocks: {}, blocked: {}, hold: {}, recov: {}, lots: [], history: [`${TODAY} — Création par import en masse (${me()})`] }); });
    done(`${res.ok.length} article(s) créé(s).`);
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
        <Mini on={() => downloadSheet('articles_en_masse', [ART_IMPORT_COLS, ['ART-101', 'Exemple : sachet de sucre', 'Consommable', 'Pièce', 100, 'O', 'N', 150, 500, 900, 80]])}>Télécharger le modèle</Mini>
        <label className={`${C.mini} cursor-pointer`}>Importer un fichier<input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { imp(e.target.files[0]); e.target.value = ''; }} /></label>
      </div>
      {!res ? <div className="text-slate-500">Aucun fichier importé.</div> : <>
        {res.err.length > 0 && <Danger className="p-2.5">{res.err.map((x, i) => <div key={i}>{x}</div>)}</Danger>}
        <Table heads={['Code', 'Désignation', 'Famille', 'Unité', '>Sécurité', '>Pt commande', '>PMP']} empty="Aucune ligne valide." rows={res.ok.map(a => [<Mono>{a.code}</Mono>, a.name, a.cat, a.unit, fmt(a.minStock), fmt(a.cmdPoint), fmt(a.price)])} />
        {res.ok.length > 0 && <div className="flex justify-end pt-2"><Btn k="pri" on={create}>Créer {res.ok.length} article(s)</Btn></div>}
      </>}
    </>
  );
}
const openArticlesImport = () => openModal("Création d'articles en masse", "Import d'un fichier Excel : aperçu et contrôle (codes en double, champs obligatoires) avant création.", () => <ArticlesImport />);

// ----- Fournisseurs rattachés aux articles (historique des offres + ajout manuel) -----
export function articleSuppliers(code) {
  const m = {};
  OFFERS.forEach(o => o.lines.filter(l => l.code === code).forEach(l => { const x = m[o.supplier] = m[o.supplier] || { supplier: o.supplier, offers: 0 }; x.offers++; if (!x.date || parseFr(o.date) >= parseFr(x.date)) Object.assign(x, { date: o.date, price: l.price, delay: o.delay }); }));
  SUP_LINKS.filter(k => k.code === code).forEach(k => { m[k.supplier] = m[k.supplier] || { supplier: k.supplier, offers: 0, date: k.date }; m[k.supplier].manual = true; });
  return Object.values(m);
}
export const supplierArticles = pid => [...new Set([...OFFERS.filter(o => o.supplier === pid).flatMap(o => o.lines.map(l => l.code)), ...SUP_LINKS.filter(k => k.supplier === pid).map(k => k.code)])];
const canLinkSup = () => canAdmin() || state.role === 'achats';
const supSrc = x => x.offers ? `${x.offers} offre(s)${x.manual ? ' + manuel' : ''}` : 'Ajout manuel';
function linkSup(code, pid) { SUP_LINKS.push({ code, supplier: pid, by: me(), date: TODAY }); toast(`${A(code).name} rattaché à ${P(pid).name}.`); }
function unlinkSup(code, pid) { SUP_LINKS.splice(SUP_LINKS.findIndex(k => k.code === code && k.supplier === pid), 1); toast('Rattachement retiré.'); }
function LinkAdd({ opts, label, onAdd }) {
  const [v, setV] = useState(opts[0][0]);
  return <div className="flex flex-wrap items-end gap-2"><div className="w-80"><Select value={v} onChange={setV} opts={opts} /></div><Btn on={() => onAdd(opts.some(o => o[0] === v) ? v : opts[0][0])}>{label}</Btn></div>;
}
function SupBlock({ code }) {
  const L = articleSuppliers(code), free = PARTNERS.filter(p => p.type === 'Fournisseur' && p.active && !L.some(x => x.supplier === p.id));
  return (
    <>
      <H3>Fournisseurs rattachés</H3>
      <Table heads={['Fournisseur', 'Origine', 'Dernière offre', '>Dernier prix (MGA)', '>Délai (j)', '']} empty="Aucun fournisseur : ajoutez-en un ou saisissez une offre." rows={L.map(x => [<strong>{P(x.supplier).name}</strong>, supSrc(x), x.offers ? x.date : '—', x.price ? fmt(x.price) : '—', x.delay ?? '—',
        canLinkSup() && x.manual && !x.offers ? <Mini on={() => unlinkSup(code, x.supplier)}>Retirer</Mini> : ''])} />
      {canLinkSup() && free.length > 0 && <LinkAdd key={free.length} opts={free.map(p => [p.id, p.name])} label="+ Rattacher ce fournisseur" onAdd={pid => linkSup(code, pid)} />}
    </>
  );
}
function PartnerArtBlock({ pid }) {
  const codes = supplierArticles(pid), free = ARTICLES.filter(a => a.active && !codes.includes(a.code));
  return (
    <>
      <H3>Articles rattachés</H3>
      <Table heads={['Article', 'Origine', 'Dernière offre', '>Dernier prix (MGA)', '']} empty="Aucun article rattaché." rows={codes.map(c => { const x = articleSuppliers(c).find(y => y.supplier === pid);
        return [<ArtLabel code={c} />, supSrc(x), x.offers ? x.date : '—', x.price ? fmt(x.price) : '—', canLinkSup() && x.manual && !x.offers ? <Mini on={() => unlinkSup(c, pid)}>Retirer</Mini> : '']; })} />
      {canLinkSup() && free.length > 0 && <LinkAdd key={free.length} opts={free.map(a => [a.code, `${a.code} — ${a.name}`])} label="+ Rattacher cet article" onAdd={c => linkSup(c, pid)} />}
    </>
  );
}
const ArtsShort = ({ pid }) => { const c = supplierArticles(pid); return c.length ? <><strong>{c.length}</strong> <span className="text-[10px] text-slate-500">{c.slice(0, 3).map(x => A(x).name).join(', ')}{c.length > 3 ? '…' : ''}</span></> : <span className="text-slate-400">—</span>; };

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
      <Table heads={['Code', 'Nom', 'Type', 'Articles rattachés', 'Contact', 'Téléphone', 'Email', 'Statut', '']}
        rows={list.map(p => ({
          on: () => openPartner(p.id), c: [<Mono>{p.id}</Mono>, <strong>{p.name}</strong>, p.type, p.type === 'Fournisseur' ? <ArtsShort pid={p.id} /> : '—', p.contact, p.phone, p.email, <Pill>{p.active ? 'Actif' : 'Inactif'}</Pill>,
            can ? <div className="flex gap-1 justify-end"><Mini on={() => openPartnerForm(p.id)}>Modifier</Mini><Mini on={() => togglePartner(p.id)}>{p.active ? 'Désactiver' : 'Réactiver'}</Mini><Mini on={() => deletePartner(p.id)}>Supprimer</Mini></div> : '']
        }))} />
    </>
  );
}
export function openPartner(id) {
  const p = P(id);
  openModal(p.name, `${p.type} • ${p.id}`, () => {
    const h = partnerHistory(id);
    return (
      <>
        <KV pairs={[['Contact', p.contact], ['Téléphone', p.phone], ['Email', p.email], ['NIF / STAT', p.nif || '—'], ['Adresse', p.address || '—'], ['Statut', <Pill>{p.active ? 'Actif' : 'Inactif'}</Pill>], ['Opérations', h.length], ['Type', p.type]]} />
        {p.type === 'Fournisseur' && <PartnerArtBlock pid={id} />}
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
