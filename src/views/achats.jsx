// Achats (demandes, offres, bons de commande) et réceptions fournisseur au magasin central.
import { useState } from 'react';
import { state, openModal, closeModal, toast, done, tabOf, refresh } from '../store';
import { TODAY, DAS, OFFERS, BCS, RECEPTIONS, PARTNERS, NOTIFS, ROULANT } from '../data/db';
import {
  A, P, fmt, sum, avail, me, meName, isMag, isResp, selfBlocked, isCreator, deleteDraft, m1Frozen, frozenMsg, addDays, parseFr, now, newId, addStock, logMove, DATE_RE,
  daOpen, requested, validatedQty, neededCodes, lineStatus, offerStatus, BC_STEPS, bcStep, bcExp, bcOut, activeCodes
} from '../lib/helpers';
import { downloadCsv, downloadSheet, readSheet, parseImport } from '../lib/files';
import {
  PageHead, Table, Btn, Mini, Pill, Mono, ArtLabel, LinesTxt, KV, VTabs, Field, Input, Select, FileInput, Static, Grid, Foot, Actions, H3, Note, Box, Danger,
  Stepper, SecHead, LineEditor, ImportBar, useLines, useForm, ART_QTY, INP, C
} from '../components/ui';
import { openPartnerForm, supplierArticles } from './articles';
import { isSerial, UNIT, nextRefs, parseRefs } from './roulant';

// =========================================================================
// ACHATS : DEMANDES, OFFRES, BONS DE COMMANDE
// =========================================================================
export function Achats() {
  const isAch = state.role === 'achats', v = 'achats';
  const das = isAch ? DAS.filter(daOpen) : DAS;
  const daT = <Table heads={['Demande', 'Date', 'Demandeur', 'Livraison', 'Date souhaitée', 'Articles', 'Statut', '']}
    rows={das.map(d => ({ on: () => openDa(d.id), c: [<Mono>{d.id}</Mono>, d.date, d.by, 'Magasin central (M1)', d.wanted, <LinesTxt lines={d.lines} />, <Pill>{d.status}</Pill>,
      isResp() && d.status === 'À approuver' ? <Mini on={() => approveDa(d.id)}>Approuver & transmettre</Mini> : ''] }))} />;
  const offers = OFFERS.filter(o => !o.archived);
  const ofT = <Table heads={['Offre', 'Fournisseur', 'Date', '>Délai (j)', 'Articles proposés', 'Statut']} empty="Aucune offre saisie."
    rows={offers.map(o => ({ on: () => openOffer(o.id), c: [<Mono>{o.id}</Mono>, P(o.supplier).name, o.date, o.delay, <LinesTxt lines={o.lines} />, <Pill>{offerStatus(o)}</Pill>] }))} />;
  const bcAct = b => isAch && b.status === 'Émis par le magasin' ? <Mini on={() => openPlaceOrder(b.id)}>Passer la commande</Mini>
    : isAch && b.status === 'Commandé' ? <Mini on={() => openReport(b.id)}>Reporter la date</Mini>
    : <Mini on={() => openBcPrint(b.id)}>Imprimer</Mini>;
  const bcList = isAch ? [...BCS].sort((x, y) => (y.status === 'Émis par le magasin') - (x.status === 'Émis par le magasin')) : BCS;
  const bcT = <Table heads={['Bon de commande', 'Fournisseur', 'Émis le', 'Livraison prévue', 'Réf. fournisseur', 'Articles (confirmé / commandé)', 'Statut', '']}
    rows={bcList.map(b => ({ on: () => openBc(b.id), c: [<Mono>{b.id}</Mono>, P(b.supplier).name, b.date, b.due || <span className="text-slate-400">à fixer par les Achats</span>, b.ref || '—',
      b.lines.map((l, i) => <div key={i}>{l.conf ?? '—'} / {fmt(l.qty)} × {A(l.code).name}</div>), <Pill>{b.status}</Pill>, bcAct(b)] }))} />;
  const pendOff = offers.filter(o => o.lines.some(l => lineStatus(l) === 'En attente')).length;
  if (isAch) {
    const needs = neededCodes().filter(c => requested(c) > validatedQty(c));
    const agg = <Table heads={['Article', '>Demandé', '>Validé (échantillon)', '>En offre (en attente)', '>Reste à couvrir', 'Demandes sources']}
      rows={neededCodes().map(c => {
        const r = requested(c), vq = validatedQty(c), pend = sum(offers, o => sum(o.lines.filter(l => l.code === c && lineStatus(l) === 'En attente'), l => l.qty));
        return [<ArtLabel code={c} />, fmt(r), fmt(vq), fmt(pend), <strong className={r > vq ? 'text-amber-700' : 'text-emerald-700'}>{fmt(Math.max(0, r - vq))}</strong>, DAS.filter(d => daOpen(d) && d.lines.some(l => l.code === c)).map(d => d.id).join(', ')];
      })} />;
    const t = tabOf(v + 'A', 'besoins');
    return (
      <>
        <PageHead crumb="Achats › Demande de matériel (Material Request) · Offre fournisseur (Supplier Quotation) · Bon de commande (Purchase Order)" title="Demandes reçues & offres fournisseurs"
          sub="Le service des achats couvre les besoins du magasin central par des offres, puis passe au fournisseur les bons de commande émis par le magasin, avec la date de livraison prévue."
          actions={<Btn k="pri" on={() => openOfferForm(true)}>+ Ajouter une offre fournisseur</Btn>} />
        <VTabs v={v + 'A'} cur={t} items={[['besoins', 'Besoins à couvrir', needs.length], ['bc', 'Bons de commande à passer', BCS.filter(b => b.status === 'Émis par le magasin').length], ['off', 'Offres saisies', offers.length], ['da', 'Demandes reçues', das.length]]} />
        {({ besoins: agg, bc: bcT, off: ofT, da: daT })[t]}
      </>
    );
  }
  const t = tabOf(v, 'off');
  return (
    <>
      <PageHead crumb="Achats › Demande de matériel · Offre fournisseur · Bon de commande (Purchase Order)" title="Demandes d'achat, offres & bons de commande"
        sub="Livraison toujours au magasin central (M1). Les offres saisies par le service des achats sont examinées ici : validation de l'échantillon article par article, puis bon de commande par fournisseur, transmis au service des achats qui passe la commande."
        actions={<><Btn on={exportOrdered}>Exporter les articles commandés (avant réception)</Btn><Btn k="pri" on={() => openDaForm()}>+ Nouvelle demande d'achat</Btn></>} />
      <VTabs v={v} cur={t} items={[['off', 'Offres à examiner', pendOff], ['da', "Demandes d'achat", DAS.length], ['bc', 'Bons de commande', BCS.length]]} />
      {({ off: ofT, da: daT, bc: bcT })[t]}
    </>
  );
}

function DaForm({ code, editId }) {
  const a = code ? A(code) : null, ed = editId ? DAS.find(x => x.id === editId) : null, auto = isResp() && !selfBlocked(meName());
  const cols = ART_QTY();
  const [wanted, setWanted] = useState(ed ? ed.wanted : addDays(TODAY, 10));
  const [lines, setLines, read] = useLines(cols, ed ? ed.lines : a ? [{ code: a.code, qty: Math.max(a.cmdPoint * 2 - avail(a, 'PREST_ESD') - avail(a, 'M1'), a.minStock) }] : [{}]);
  // Pendant une délégation, le suppléant ne valide pas sa propre demande (sauf accès temporaire)
  const submit = draft => {
    const ls = read().filter(l => l.qty > 0);
    if (!ls.length) return toast('Ajoutez au moins un article avec une quantité.');
    let d = ed;
    if (!d) { d = { id: newId('DA'), date: TODAY, by: me(), createdBy: meName() }; DAS.unshift(d); }
    Object.assign(d, { approvedBy: !draft && auto ? me() : '', wanted, status: draft ? 'Brouillon' : auto ? 'Transmise' : 'À approuver', lines: ls });
    done(`${d.id} ${draft ? 'enregistrée en brouillon' : auto ? 'transmise au service des achats' : "enregistrée, en attente d'approbation du responsable"}${!draft && isResp() && !auto ? " (délégation : pas d'auto-validation)" : ''}.`);
  };
  return (
    <>
      <Grid>
        <Field label="Magasin de livraison"><Static>Magasin central TNR (M1)</Static></Field>
        <Field label="Date souhaitée"><Input value={wanted} onChange={setWanted} /></Field>
      </Grid>
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot><Btn on={() => submit(true)}>Enregistrer en brouillon</Btn><Btn k="pri" on={() => submit(false)}>{auto ? 'Enregistrer & transmettre aux Achats' : 'Enregistrer (à approuver)'}</Btn></Foot>
    </>
  );
}
export function openDaForm(code, editId) {
  if (!isMag()) return toast("Seuls le magasinier et le responsable créent des demandes d'achat.");
  openModal(editId ? `Modifier ${editId}` : "Nouvelle demande d'achat", 'Livraison au magasin central TNR (M1). Une demande créée par le magasinier est approuvée par le responsable avant transmission aux Achats. Le brouillon reste modifiable et supprimable par son créateur.', () => <DaForm code={code} editId={editId} />);
}
function approveDa(id) { const d = DAS.find(x => x.id === id); if (selfBlocked(d.createdBy)) return toast('Délégation : vous ne pouvez pas approuver votre propre demande (accès temporaire possible dans les droits).'); d.status = 'Transmise'; d.approvedBy = me(); closeModal(); toast(`${id} approuvée et transmise au service des achats.`); }
export function openDa(id) {
  const d = DAS.find(x => x.id === id);
  openModal(`Demande d'achat ${d.id}`, `${d.by} • ${d.date}`, () => (
    <>
      <KV pairs={[['Statut', <Pill>{d.status}</Pill>], ['Livraison', 'Magasin central (M1)'], ['Date souhaitée', d.wanted], ['Approuvée par', d.approvedBy || '—']]} />
      <Table heads={['Article', '>Quantité', '>Validé (toutes offres)', '>Reste à couvrir (global)']} rows={d.lines.map(l => [<ArtLabel code={l.code} />, `${fmt(l.qty)} ${A(l.code).unit}`, fmt(validatedQty(l.code)), fmt(Math.max(0, requested(l.code) - validatedQty(l.code)))])} />
      <Actions>
        {['Brouillon', 'À approuver'].includes(d.status) && isCreator(d) && <><Btn k="red" on={() => deleteDraft('da', d.id)}>Supprimer</Btn><Btn on={() => openDaForm('', d.id)}>Modifier</Btn></>}
        {isResp() && d.status === 'À approuver' && <Btn k="ok" on={() => approveDa(d.id)}>Approuver & transmettre</Btn>}
      </Actions>
    </>
  ));
}
function exportOrdered() {
  const rows = [['Bon de commande', 'Fournisseur', 'Article', 'Commandé', 'Accepté', 'Reste à recevoir', 'Livraison prévue']];
  BCS.filter(b => b.status !== 'Clôturé').forEach(b => b.lines.forEach(l => rows.push([b.id, P(b.supplier).name, A(l.code).name, l.qty, l.accepted, bcOut(l), b.due || 'à fixer'])));
  downloadCsv('articles_commandes.csv', rows);
}

// ----- Offre fournisseur (brouillon conservé pendant la création d'un fournisseur) -----
function OfferForm() {
  const d = state.offerDraft, sup = PARTNERS.filter(p => p.type === 'Fournisseur' && p.active);
  const att = d.supplier ? supplierArticles(d.supplier) : [], codes = [...new Set([...att, ...neededCodes(), ...activeCodes()])];
  const cols = [{ k: 'code', type: 'art', span: 6, label: 'Article demandé', codes }, { k: 'qty', span: 2, label: 'Qté proposée' }, { k: 'price', span: 3, label: 'Prix unitaire (MGA)' }];
  const [v, bind] = useForm({ supplier: d.supplier, delay: d.delay, sample: d.sample, note: d.note });
  const [lines, setLines, read] = useLines(cols, d.lines);
  const saveDraft = () => { state.offerDraft = { supplier: v.supplier, delay: +v.delay || 0, sample: v.sample, note: v.note, lines: read() }; return state.offerDraft; };
  const submit = () => {
    const dr = saveDraft(), ls = dr.lines.filter(l => l.qty > 0);
    if (!dr.supplier) return toast('Choisissez un fournisseur (ou créez-le).');
    if (!ls.length) return toast('Ajoutez au moins un article avec une quantité.');
    const ex = state.offerEdit && OFFERS.find(x => x.id === state.offerEdit);
    if (ex) { Object.assign(ex, { supplier: dr.supplier, delay: dr.delay, sample: dr.sample === 'Oui', note: dr.note, lines: ls.map(l => ({ ...l, status: 'En attente' })) }); state.offerDraft = null; state.offerEdit = null; return done(`${ex.id} modifiée.`); }
    const o = { id: newId('OFF'), supplier: dr.supplier, date: TODAY, delay: dr.delay, sample: dr.sample === 'Oui', note: dr.note, createdBy: meName(), lines: ls.map(l => ({ ...l, status: 'En attente' })) };
    OFFERS.unshift(o); state.offerDraft = null; NOTIFS.unshift({ to: 'M1', date: now(), text: `Nouvelle offre ${o.id} (${P(o.supplier).name}) à examiner.` });
    done(`${o.id} enregistrée et transmise au magasin central.`);
  };
  return (
    <>
      <Grid>
        <Field label="Fournisseur"><div className="flex gap-2"><Select value={v.supplier} onChange={x => { saveDraft(); state.offerDraft.supplier = x; openOfferForm(); }} opts={[['', '— choisir —'], ...sup.map(p => [p.id, p.name])]} /><Btn className="shrink-0" on={() => { saveDraft(); openPartnerForm(null, 'offer'); }}>+ Nouveau</Btn></div></Field>
        <Field label="Délai de livraison (jours)"><Input type="number" {...bind('delay')} /></Field>
        <Field label="Échantillon fourni"><Select {...bind('sample')} opts={['Oui', 'Non']} /></Field>
        <Field label="Note"><Input {...bind('note')} /></Field>
      </Grid>
      {d.supplier && <Box className="bg-slate-50 border-slate-200 text-[11px]">Articles rattachés à ce fournisseur (proposés en premier) : {att.length ? att.map(c => A(c).name).join(', ') : 'aucun'}. Vous pouvez ajouter tout autre article.</Box>}
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot><Btn k="pri" on={submit}>Enregistrer l'offre</Btn></Foot>
    </>
  );
}
function editOffer(id) { const o = OFFERS.find(x => x.id === id); state.offerEdit = id; state.offerDraft = { supplier: o.supplier, delay: o.delay, sample: o.sample ? 'Oui' : 'Non', note: o.note, lines: o.lines.map(l => ({ code: l.code, qty: l.qty, price: l.price })) }; openOfferForm(); }
export function openOfferForm(fresh) {
  if (fresh) state.offerEdit = null;
  if (fresh || !state.offerDraft) state.offerDraft = { supplier: '', delay: 3, sample: 'Oui', note: '', lines: neededCodes().slice(0, 1).map(c => ({ code: c, qty: Math.max(0, requested(c) - validatedQty(c)), price: 0 })) };
  openModal('Ajouter une offre fournisseur', "Le fournisseur est choisi dans la liste. L'offre est transmise au magasin central pour validation des échantillons.", () => <OfferForm />);
}
export function openOffer(id) {
  const o = OFFERS.find(x => x.id === id), p = P(o.supplier);
  openModal(`Offre ${o.id} — ${p.name}`, `Saisie par le service des achats le ${o.date}`, () => {
    const mag = isMag();
    const rows = o.lines.map((l, i) => {
      const st = lineStatus(l); let act = '';
      if (mag && !l.bc) act = st === 'En attente' ? <Mini on={() => openValidateLine(id, i)}>Valider l'échantillon</Mini> : st === 'Validée' || st === 'Échantillon non conforme' ? <Mini on={() => unvalidateLine(id, i)}>Annuler la décision</Mini> : '';
      return [<ArtLabel code={l.code} />, `${fmt(l.qty)} ${A(l.code).unit}`, fmt(l.price), fmt(l.qty * l.price), fmt(requested(l.code)), fmt(validatedQty(l.code)),
        <><Pill>{l.bc ? `BC ${l.bc}` : st}</Pill>{l.vqty && l.status === 'Validée' ? <div className="text-[10px] text-slate-500 mt-0.5">Retenu : {l.vqty}{l.signers ? ' • ' + l.signers : ''}</div> : null}</>, act];
    });
    const canBc = mag && o.lines.some(l => l.status === 'Validée' && !l.bc);
    const ob = BCS.find(b => o.lines.some(l => l.bc === b.id));
    return (
      <>
        <Stepper steps={BC_STEPS} cur={bcStep(ob)} />
        <KV pairs={[['Fournisseur', p.name], ['Contact', <>{p.contact}<br />{p.phone}</>], ['Délai de livraison', `${o.delay} jour(s)`], ['Échantillon', o.sample ? 'Fourni' : 'Non fourni']]} />
        {o.note && <Box>{o.note}</Box>}
        <Table heads={['Article', '>Qté proposée', '>PU (MGA)', '>Total (MGA)', '>Demandé (total)', '>Déjà validé', 'Statut', '']} rows={rows} />
        <Note>Une ligne « Figée » ne peut plus être validée : la quantité demandée est déjà couverte par une offre validée. Les décisions restent modifiables tant que le bon de commande n'est pas créé. Un bon de commande peut être créé dès qu'au moins un article est validé.</Note>
        {mag && <Foot>{canBc && <Btn k="pri" on={() => createBc(id)}>Créer le bon de commande (fournisseur {p.name})</Btn>}</Foot>}
        {isCreator(o) && o.lines.every(l => l.status === 'En attente' && !l.bc) && <Actions><Btn k="red" on={() => deleteDraft('offre', id)}>Supprimer l'offre</Btn><Btn k="pri" on={() => editOffer(id)}>Modifier l'offre</Btn></Actions>}
      </>
    );
  });
}
function ValidateLineForm({ id, i }) {
  const o = OFFERS.find(x => x.id === id), l = o.lines[i], rest = Math.max(0, requested(l.code) - validatedQty(l.code));
  const prev = OFFERS.find(x => x.id !== id && x.supplier === o.supplier && x.lines.some(m => m.code === l.code && m.status === 'Validée'));
  const ps = prev ? (prev.lines.find(m => m.code === l.code).signers || 'Rabe H., Directeur PAB').split(', ') : ['Rabe H.', ''];
  const [v, bind] = useForm({ res: 'Conforme', qty: Math.min(l.qty, rest), crit: '', s1: ps[0], s2: ps[1] || '' });
  const submit = () => {
    if (v.res === 'Non conforme') { l.status = 'Échantillon non conforme'; openOffer(id); return toast('Échantillon refusé pour cette ligne.'); }
    const q = +v.qty || 0, s1 = v.s1.trim(), s2 = v.s2.trim();
    if (q <= 0 || q > l.qty) return toast(`Quantité retenue entre 1 et ${l.qty}.`);
    if (!s1 || !s2) return toast('La fiche de choix est signée par au moins deux cadres.');
    Object.assign(l, { status: 'Validée', vqty: q, signers: `${s1}, ${s2}`, crit: v.crit });
    openOffer(id); toast(`Échantillon validé (${q} ${A(l.code).unit}). Les autres offres pour cet article sont figées si la quantité est couverte.`);
  };
  return (
    <>
      {prev && <Box className="bg-emerald-50 border-emerald-200 text-emerald-900">Échantillon déjà validé le {prev.date} (offre {prev.id}) pour ce fournisseur et cet article : l'essai n'est pas à refaire, la validation précédente est reprise.</Box>}
      <Grid>
        <Field label="Résultat de l'essai"><Select {...bind('res')} opts={['Conforme', 'Non conforme']} /></Field>
        <Field label={`Quantité retenue (proposé ${l.qty}, reste à couvrir ${rest})`}><Input type="number" {...bind('qty')} /></Field>
        <Field label="Critères constatés (dimensions, forme, couleur, matière)" span="sm:col-span-2"><Input {...bind('crit')} /></Field>
        <Field label="Signataire cadre 1"><Input {...bind('s1')} /></Field>
        <Field label="Signataire cadre 2"><Input {...bind('s2')} /></Field>
      </Grid>
      <Foot cancel="Retour à l'offre" onCancel={() => openOffer(id)}><Btn k="pri" on={submit}>Enregistrer la décision</Btn></Foot>
    </>
  );
}
function openValidateLine(id, i) {
  const o = OFFERS.find(x => x.id === id), l = o.lines[i];
  openModal(`Validation de l'échantillon — ${A(l.code).name}`, `${o.id} • ${P(o.supplier).name} • fiche de choix`, () => <ValidateLineForm id={id} i={i} />);
}
function unvalidateLine(id, i) { const l = OFFERS.find(x => x.id === id).lines[i]; l.status = 'En attente'; delete l.vqty; delete l.signers; refresh(); toast('Décision annulée : la ligne est de nouveau en attente.'); }
function createBc(id) {
  const o = OFFERS.find(x => x.id === id), lines = o.lines.filter(l => l.status === 'Validée' && !l.bc);
  const b = { id: newId('BC'), supplier: o.supplier, offer: o.id, date: TODAY, delay: o.delay, due: '', ref: '', dueHist: [], status: 'Émis par le magasin', lines: lines.map(l => ({ code: l.code, qty: l.vqty, conf: null, price: l.price, accepted: 0, refused: 0, missing: 0 })) };
  lines.forEach(l => l.bc = b.id); BCS.unshift(b);
  const ordered = c => sum(BCS.filter(x => !x.archived), x => sum(x.lines.filter(l => l.code === c), l => l.qty));
  DAS.filter(daOpen).forEach(d => { if (d.lines.every(l => ordered(l.code) >= requested(l.code))) d.status = 'Commandée'; else if (d.lines.some(l => ordered(l.code) > 0)) d.status = 'Partiellement commandée'; });
  NOTIFS.unshift({ to: 'ACHATS', date: now(), text: `Bon de commande ${b.id} (${P(b.supplier).name}) émis par le magasin central : commande à passer au fournisseur.` });
  openBcPrint(b.id); toast(`${b.id} émis et transmis au service des achats, qui passe la commande au fournisseur.`);
}
function PlaceOrderForm({ id }) {
  const b = BCS.find(x => x.id === id);
  const [v, bind] = useForm({ ref: '', due: addDays(TODAY, b.delay) });
  const [conf, setConf] = useState(b.lines.map(l => l.qty));
  const submit = () => {
    const ref = v.ref.trim(), due = v.due.trim();
    if (!ref || !DATE_RE.test(due)) return toast('Référence fournisseur et date prévue (JJ/MM/AAAA) obligatoires.');
    const c = conf.map(x => +x || 0);
    if (b.lines.some((l, i) => c[i] > l.qty)) return toast('La quantité confirmée ne peut pas dépasser la quantité commandée.');
    b.lines.forEach((l, i) => l.conf = c[i]);
    Object.assign(b, { ref, due, status: 'Commandé', orderedBy: me() });
    const short = b.lines.filter(l => l.conf < l.qty);
    NOTIFS.unshift({ to: 'M1', date: now(), text: `${b.id} commandé chez ${P(b.supplier).name} : livraison prévue le ${due}.${short.length ? ' Quantité confirmée inférieure : ' + short.map(l => `${A(l.code).name} ${l.conf}/${l.qty}`).join(', ') + ' — reste à couvrir par une nouvelle offre.' : ''}` });
    done(`${b.id} commandé, livraison prévue le ${due}.${short.length ? ' Le reste non confirmé repart dans les besoins.' : ''}`);
  };
  return (
    <>
      <Stepper steps={BC_STEPS} cur={4} />
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Référence de confirmation du fournisseur"><Input {...bind('ref')} /></Field>
        <Field label="Date de livraison prévue au magasin central"><Input {...bind('due')} /></Field>
      </div>
      <Table heads={['Article', '>Commandé', 'Quantité confirmée par le fournisseur']} rows={b.lines.map((l, i) => [<ArtLabel code={l.code} />, `${fmt(l.qty)} ${A(l.code).unit}`,
        <input type="number" min="0" max={l.qty} value={conf[i]} onChange={e => setConf(c => c.map((x, j) => j === i ? e.target.value : x))} className="w-28 text-right frappe-input px-2 py-1 font-semibold" />])} />
      <Note>Si le fournisseur confirme moins que commandé, la différence redevient « reste à couvrir » : le magasin central est prévenu et une nouvelle offre peut être saisie.</Note>
      <Foot><Btn k="pri" on={submit}>Confirmer la commande passée</Btn></Foot>
    </>
  );
}
function openPlaceOrder(id) {
  const b = BCS.find(x => x.id === id), p = P(b.supplier);
  openModal(`Passer la commande ${b.id}`, `${p.name} • ${p.contact} • ${p.phone}`, () => <PlaceOrderForm id={id} />);
}
function ReportForm({ id }) {
  const b = BCS.find(x => x.id === id);
  const [v, bind] = useForm({ due: addDays(b.due, 2), motif: 'Retard annoncé par le fournisseur' });
  const submit = () => {
    const d = v.due.trim();
    if (!DATE_RE.test(d)) return toast('Date au format JJ/MM/AAAA.');
    b.dueHist.push({ from: b.due, to: d, motif: v.motif, date: now(), by: me() }); b.due = d;
    NOTIFS.unshift({ to: 'M1', date: now(), text: `${b.id} : livraison reportée au ${d} (${v.motif}).` });
    done(`Livraison de ${b.id} reportée au ${d}.`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3"><Field label="Nouvelle date prévue"><Input {...bind('due')} /></Field><Field label="Motif"><Input {...bind('motif')} /></Field></div>
      <Foot><Btn k="pri" on={submit}>Enregistrer le report</Btn></Foot>
    </>
  );
}
function openReport(id) { const b = BCS.find(x => x.id === id); openModal(`Reporter la livraison — ${b.id}`, `Date prévue actuelle : ${b.due}`, () => <ReportForm id={id} />); }
function openBcPrint(id) {
  const b = BCS.find(x => x.id === id), p = P(b.supplier);
  openModal(`Bon de commande ${b.id}`, 'Document imprimable / exportable, consultable en temps réel par le service des achats.', () => (
    <>
      <div className="p-4 rounded-lg border border-slate-300 bg-white space-y-3">
        <div className="flex justify-between border-b border-slate-200 pb-2">
          <div><div className="font-bold text-sm">AIR MADAGASCAR — COMMISSARIAT &amp; PRESTATIONS À BORD</div><div className="text-slate-500">Bon de commande <strong>{b.id}</strong> • Offre {b.offer}</div></div>
          <div className="text-right"><div>Date : <strong>{b.date}</strong></div><div>Livraison : <strong>Magasin central TNR (M1)</strong></div><div>Livraison prévue : <strong>{b.due || 'à fixer par les Achats'}</strong></div></div>
        </div>
        <div>Fournisseur : <strong>{p.name}</strong> — {p.contact} • {p.phone}</div>
        <Table heads={['Code', 'Désignation', '>Quantité', '>PU (MGA)', '>Total (MGA)']} rows={b.lines.map(l => [<Mono>{l.code}</Mono>, A(l.code).name, `${fmt(l.qty)} ${A(l.code).unit}`, fmt(l.price), fmt(l.qty * l.price)])} />
      </div>
      <Actions border={false}><Btn on={() => window.print()}>Imprimer / PDF</Btn><Btn k="pri" on={closeModal}>Fermer</Btn></Actions>
    </>
  ));
}

// =========================================================================
// RÉCEPTION FOURNISSEUR (BON DE COMMANDE → MAGASIN CENTRAL)
// =========================================================================
export function Reception() {
  const v = 'reception', t = tabOf(v, 'todo');
  const open = BCS.filter(b => ['Commandé', 'Attente remplacement'].includes(b.status)).sort((x, y) => parseFr(x.due) - parseFr(y.due));
  const waiting = BCS.filter(b => b.status === 'Émis par le magasin');
  let body;
  if (t === 'todo') body = <Table heads={['Bon de commande', 'Fournisseur', 'Réf. fournisseur', 'Livraison prévue', 'Reste à recevoir', 'Statut', '']} empty="Aucun bon de commande à recevoir."
    rows={open.map(b => {
      const late = parseFr(b.due) < parseFr(TODAY), today = b.due === TODAY;
      return { on: () => openBc(b.id), c: [<Mono>{b.id}</Mono>, P(b.supplier).name, b.ref || '—',
        <><span className={late ? 'text-red-600 font-bold' : today ? 'text-blue-700 font-bold' : ''}>{b.due}{late ? ' (dépassée — relance)' : today ? " (aujourd'hui)" : ''}</span>{b.dueHist && b.dueHist.length > 0 && <div className="text-[10px] text-slate-500">reportée {b.dueHist.length} fois</div>}</>,
        b.lines.map((l, i) => <div key={i}>{bcOut(l)} / {bcExp(l)} × {A(l.code).name}</div>), <Pill>{b.status}</Pill>,
        isMag() ? <Mini on={() => openReceptionForm(b.id)}>{b.status === 'Attente remplacement' ? 'Livraison de remplacement' : 'Réceptionner'}</Mini> : ''] };
    })} />;
  else if (t === 'achats') body = <Table heads={['Bon de commande', 'Fournisseur', 'Émis le', 'Articles']} empty="Aucun bon de commande en attente des Achats."
    rows={waiting.map(b => ({ on: () => openBc(b.id), c: [<Mono>{b.id}</Mono>, P(b.supplier).name, b.date, <LinesTxt lines={b.lines} />] }))} />;
  else body = <Table heads={['Réception', 'Date', 'Bon de commande', 'Bon de livraison', 'Agents présents', 'Résultat par ligne']}
    rows={RECEPTIONS.map(r => [<><Mono>{r.id}</Mono>{r.replacement && <> <Pill>Remplacement</Pill></>}</>, r.date, r.bc, <>{r.bl}<div className="text-[10px] text-slate-500">Fichier : {r.blFile}</div></>, r.agents,
      r.lines.map((l, i) => <div key={i}>{A(l.code).name} : <strong>+{l.accepted}</strong> • refusé {l.refused} • manquant {l.missing}</div>)])} />;
  return (
    <>
      <PageHead crumb="Stock › Réception d'achat (Purchase Receipt)" title="Réceptions fournisseur — magasin central" sub="Bons de commande passés par le service des achats, triés par date de livraison prévue. Réception au magasin central TNR en présence de deux agents, avec import du bon de livraison." />
      <VTabs v={v} cur={t} items={[['todo', 'À recevoir', open.length], ['achats', 'En attente des Achats', waiting.length], ['hist', 'Historique', RECEPTIONS.length]]} />
      {body}
    </>
  );
}
export function openBc(id) {
  const b = BCS.find(x => x.id === id), p = P(b.supplier);
  openModal(`Bon de commande ${b.id}`, `${p.name} • livraison au magasin central`, () => (
    <>
      <Stepper steps={BC_STEPS} cur={bcStep(b)} />
      <KV pairs={[['Fournisseur', p.name], ['Émis le', b.date], ['Livraison prévue', b.due || 'à fixer par les Achats'], ['Statut', <Pill>{b.status}</Pill>], ['Réf. fournisseur', b.ref || '—'], ['Commande passée par', b.orderedBy || '—'], ['Offre', b.offer], ['Réceptions', RECEPTIONS.filter(r => r.bc === id).length]]} />
      <Table heads={['Article', '>Commandé', '>Confirmé', '>Accepté', '>Refusé', '>Manquant', '>Reste à recevoir']} rows={b.lines.map(l => [<ArtLabel code={l.code} />, fmt(l.qty), l.conf ?? '—', fmt(l.accepted), fmt(l.refused), fmt(l.missing), <strong>{fmt(bcOut(l))}</strong>])} />
      {b.dueHist && b.dueHist.length > 0 && <><H3>Reports de date</H3><Table heads={['Le', 'Ancienne date', 'Nouvelle date', 'Motif', 'Par']} rows={b.dueHist.map(h => [h.date, h.from, h.to, h.motif, h.by || '—'])} /></>}
      <H3>Livraisons rattachées</H3>
      <Table heads={['Réception', 'Date', 'BL', 'Type']} rows={RECEPTIONS.filter(r => r.bc === id).map(r => [<Mono>{r.id}</Mono>, r.date, `${r.bl} (${r.blFile})`, r.replacement ? 'Remplacement' : 'Livraison'])} />
      {isMag() && ['Commandé', 'Attente remplacement'].includes(b.status) ? <Foot><Btn k="pri" on={() => openReceptionForm(id)}>{b.status === 'Attente remplacement' ? 'Saisir la livraison de remplacement' : 'Saisir la réception'}</Btn></Foot>
        : state.role === 'achats' && b.status === 'Émis par le magasin' ? <Foot><Btn k="pri" on={() => openPlaceOrder(id)}>Passer la commande</Btn></Foot> : null}
    </>
  ));
}
function ReceptionForm({ id }) {
  const b = BCS.find(x => x.id === id), repl = b.status === 'Attente remplacement';
  const [lines] = useState(() => b.lines.map((l, i) => ({ ...l, i, out: bcOut(l) })).filter(l => l.out > 0));
  const [head, bind] = useForm({ bl: '', blFile: '', ag1: 'Rakoto J.', ag2: 'Rasoa M.', sign: 'Rabe H. (Responsable)' });
  const [q, setQ] = useState(() => Object.fromEntries(lines.map(l => [l.i, { d: l.out, a: l.out, r: 0, m: 0, x: '', fr: '', fm: '', refs: '' }])));
  const [imp, setImp] = useState(null);
  const template = () => downloadSheet(`reception_${id}`, [['Code', 'Désignation', 'Livré', 'Accepté', 'Refusé', 'Manquant'], ...lines.map(l => [l.code, A(l.code).name, l.out, l.out, 0, 0])]);
  const importFile = f => readSheet(f, rows => {
    const { out, errors } = parseImport(rows, lines.map(l => l.code), [['d', 'livré'], ['a', 'accepté'], ['r', 'refusé'], ['m', 'manquant']]); let n = 0;
    setQ(s => { const ns = { ...s }; lines.forEach(l => { const o = out[l.code]; if (!o) return; n++; ns[l.i] = { ...ns[l.i], ...Object.fromEntries(Object.entries(o).filter(([, x]) => x != null)) }; }); return ns; });
    setImp({ n: lines.filter(l => out[l.code]).length, errors });
  });
  // Références des unités acceptées : générées à la suite des références existantes et de celles déjà saisies
  const genRefs = i => { const n = +q[i].a || 0, used = Object.entries(q).filter(([k]) => +k !== i).flatMap(([, x]) => parseRefs(x.refs)); setL(i, { refs: nextRefs(n + used.length).filter(x => !used.includes(x)).slice(0, n).join(', ') }); };
  const setL = (i, patch, auto) => setQ(s => {
    const n = { ...s[i], ...patch };
    if (auto) { const d = +n.d || 0, r = +n.r || 0; n.m = Math.max(0, auto - d); n.a = Math.max(0, d - r); }
    return { ...s, [i]: n };
  });
  const num = (l, k, auto) => <input type="number" min="0" value={q[l.i][k]} onChange={e => setL(l.i, { [k]: e.target.value }, auto)} className={`${INP} font-semibold`} />;
  const submit = () => {
    if (m1Frozen()) return toast(frozenMsg());
    const bl = head.bl.trim(), a1 = head.ag1.trim(), a2 = head.ag2.trim();
    if (!a1 || !a2) return toast('Présence de deux agents requise à TNR : renseignez les deux agents (le dossier reste ouvert).');
    if (!bl || !head.blFile) return toast('Renseignez le n° du bon de livraison et importez son fichier.');
    const res = [];
    for (const ln of lines) {
      const i = ln.i, l = b.lines[i], out = bcOut(l), a = A(l.code), v = q[i];
      const d = +v.d || 0, ac = +v.a || 0, r = +v.r || 0, m = +v.m || 0;
      if (ac + r !== d) return toast(`${a.name} : accepté + refusé doit égaler le livré (${d}).`);
      if (d + m !== out) return toast(`${a.name} : livré + manquant doit égaler l'attendu (${out}).`);
      if (r > 0 && !v.fr) return toast(`${a.name} : joignez le justificatif du refus.`);
      if (m > 0 && !v.fm) return toast(`${a.name} : joignez le justificatif du manque.`);
      if (a.perishable && ac > 0 && !v.x) return toast(`${a.name} : date de péremption du lot obligatoire.`);
      let refs = [];
      if (isSerial(a) && ac > 0) { refs = parseRefs(v.refs); if (refs.length !== ac) return toast(`${a.name} : ${refs.length} référence(s) pour ${ac} unité(s) acceptée(s). Saisissez-les ou « Générer automatiquement ».`); const dup = refs.find(r => UNIT(r)); if (dup) return toast(`La référence ${dup} existe déjà.`); }
      res.push({ i, code: l.code, expected: out, delivered: d, accepted: ac, refused: r, missing: m, fRef: v.fr, fMiss: v.fm, dlc: v.x, refs });
    }
    const rid = newId('REC');
    res.forEach(x => {
      const l = b.lines[x.i], a = A(x.code);
      l.accepted += x.accepted; l.refused += x.refused; l.missing = x.missing;
      if (x.accepted > 0) {
        const tot = sum(Object.values(a.stocks), qq => qq);
        a.price = Math.round((tot * a.price + x.accepted * l.price) / (tot + x.accepted));
        addStock(a, 'M1', x.accepted);
        a.lots.push({ lot: `LOT-${rid.slice(-4)}-${x.code.slice(-3)}`, arrival: TODAY, expiry: x.dlc, qty: x.accepted });
        x.refs.forEach(ref => ROULANT.push({ ref, code: x.code, store: 'M1', state: 'Utilisable', flight: '', uses: 0, repairs: 0, hist: [{ d: now(), t: `Réception fournisseur ${rid} (${b.id})`, by: me() }] }));
        logMove(rid, `${repl ? 'Livraison de remplacement' : 'Réception achat'} (${b.id})`, x.code, 'M1', x.accepted);
      }
    });
    RECEPTIONS.unshift({ id: rid, bc: b.id, date: now(), bl, blFile: head.blFile, agents: `${a1} + ${a2}`, signer: head.sign, replacement: repl, lines: res });
    b.status = b.lines.every(l => l.accepted >= bcExp(l)) ? 'Clôturé' : 'Attente remplacement';
    const t = { a: sum(res, x => x.accepted), r: sum(res, x => x.refused), m: sum(res, x => x.missing) };
    done(`${rid} : +${t.a} au disponible M1, ${t.r} refusé(s) et ${t.m} manquant(s) tracés. ${b.status === 'Clôturé' ? 'Commande clôturée.' : 'En attente de remplacement.'} BL signé transmis aux Achats.`);
  };
  return (
    <>
      <ImportBar onTemplate={template} onFile={importFile} />
      {imp && (imp.errors.length ? <Danger className="p-2.5"><strong>{imp.n} ligne(s) du BL importée(s)</strong>{imp.errors.map((x, k) => <div key={k}>{x}</div>)}</Danger> : <Box className="bg-emerald-50 border-emerald-200 text-emerald-900"><strong>{imp.n} ligne(s) du BL importée(s)</strong></Box>)}
      <SecHead n={1} t="Bon de livraison & agents présents" />
      <Grid>
        <Field label="N° du bon de livraison"><Input {...bind('bl')} /></Field>
        <Field label="Import du bon de livraison (PDF / photo)"><FileInput onChange={bind('blFile').onChange} /></Field>
        <Field label="Agent 1 présent"><Input {...bind('ag1')} /></Field>
        <Field label="Agent 2 présent"><Input {...bind('ag2')} /></Field>
        <Field label="Signataire du BL (responsable ou suppléant)" span="sm:col-span-2"><Input {...bind('sign')} /></Field>
      </Grid>
      <SecHead n={2} t="Comptage par article & justificatifs des refus / manques" />
      <div className="space-y-2">
        {lines.map(l => {
          const a = A(l.code);
          return (
            <div key={l.i} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex flex-wrap justify-between gap-2"><span><ArtLabel code={l.code} /></span><span>Attendu : <strong>{l.out} {a.unit}</strong></span></div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <Field label="Livré">{num(l, 'd', l.out)}</Field>
                <Field label="Accepté (+ stock)">{num(l, 'a')}</Field>
                <Field label="Refusé">{num(l, 'r', l.out)}</Field>
                <Field label="Manquant">{num(l, 'm')}</Field>
                {a.perishable ? <Field label="Date de péremption du lot"><input type="date" value={q[l.i].x} onChange={e => setL(l.i, { x: e.target.value })} className={INP} /></Field> : <div />}
              </div>
              {isSerial(a) && <Field label="Références des unités acceptées (une par unité, séparées par des virgules)"><div className="flex gap-2"><input value={q[l.i].refs} onChange={e => setL(l.i, { refs: e.target.value })} className={`${INP} font-mono`} placeholder="CHR-0100, CHR-0101…" /><Mini className="shrink-0" on={() => genRefs(l.i)}>Générer automatiquement</Mini></div></Field>}
              <div className="grid sm:grid-cols-2 gap-2">
                <Field label="Justificatif du refus (si refus)"><FileInput onChange={f => setL(l.i, { fr: f })} /></Field>
                <Field label="Justificatif du manque (si manquant)"><FileInput onChange={f => setL(l.i, { fm: f })} /></Field>
              </div>
            </div>
          );
        })}
      </div>
      <SecHead n={3} t="Validation" />
      <Foot><Btn k="pri" on={submit}>Valider la réception</Btn></Foot>
    </>
  );
}
function openReceptionForm(id) {
  const b = BCS.find(x => x.id === id), repl = b.status === 'Attente remplacement';
  openModal(`${repl ? 'Livraison de remplacement' : 'Réception'} — ${b.id}`, `${P(b.supplier).name} • magasin central TNR (M1)${repl ? ' • rattachée au bon de commande' : ''}`, () => <ReceptionForm id={id} />);
}
