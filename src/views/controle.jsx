// Contrôle : registre des périmés / retirés, inventaires & comptages, historique & corrections.
import { useState } from 'react';
import { state, openModal, toast, done, tabOf, refresh } from '../store';
import { TODAY, ARTICLES, REGISTRE, INVENTAIRES, SUGGESTED, LAST_COUNT, INV_TYPES, ESCALES, MOVEMENTS } from '../data/db';
import { A, STORE, fmt, avail, me, isMag, isResp, isTNR, canAdmin, newId, addStock, logMove, activeCodes, firstLot, now, nextMoveNo } from '../lib/helpers';
import { downloadCsv, downloadSheet, readSheet, parseImport } from '../lib/files';
import {
  PageHead, Table, Btn, Mini, Pill, Mono, ArtLabel, KV, VTabs, Field, Input, Select, FileInput, Grid, Foot, Actions, Box, Danger, Note,
  Stepper, ImportBar, SearchBox, useForm, LotOptions, INP
} from '../components/ui';

// =========================================================================
// PÉRIMÉS, ABÎMÉS & RETIRÉS — REGISTRE
// =========================================================================
export function Perimes() {
  const can = isMag(), resp = isResp();
  return (
    <>
      <PageHead crumb="Stock › Registre des articles retirés" title="Périmés, abîmés & retirés du service" sub="Le magasinier isole et photographie la quantité, l'inscrit au registre (stock bloqué, toujours visible). Le responsable joint la décision signée ; l'exécution diminue le stock une seule fois."
        actions={can && <Btn k="pri" on={() => openIsolateForm()}>+ Isoler un article</Btn>} />
      <Table heads={['N° registre', 'Date', 'Article', 'Lot', 'Magasin', '>Qté', 'Motif', 'Photo', 'Décision', 'Statut', '']}
        rows={REGISTRE.map(r => [<Mono>{r.id}</Mono>, r.date, <ArtLabel code={r.code} />, r.lot, STORE(r.store).short, fmt(r.qty), r.motif, r.photo,
          r.decision ? <>{r.decision.num} — {r.decision.action}<div className="text-[10px] text-slate-500">{r.decision.file}</div></> : '—', <Pill>{r.status}</Pill>,
          resp && r.status === 'Isolé' ? <Mini on={() => openDecisionForm(r.id)}>Joindre la décision signée</Mini> : can && r.status === 'Décision signée' ? <Mini on={() => openExecForm(r.id)}>Exécuter la décision</Mini> : ''])} />
    </>
  );
}
function IsolateForm({ code, lot }) {
  const c = code || ARTICLES[0].code;
  const [v, bind, setV] = useForm({ art: c, lot: lot || firstLot(c), store: 'M1', qty: 5, motif: 'Périmé', photo: '' });
  const submit = () => {
    const a = A(v.art), s = v.store, q = +v.qty || 0;
    if (q <= 0 || q > avail(a, s)) return toast(`Quantité invalide (disponible ${STORE(s).short} : ${avail(a, s)}).`);
    if (!v.photo) return toast('La photo est obligatoire.');
    a.blocked[s] = (a.blocked[s] || 0) + q;
    const r = { id: newId('REG'), date: TODAY, code: a.code, lot: v.lot, store: s, qty: q, motif: v.motif, photo: v.photo, status: 'Isolé', decision: null };
    REGISTRE.unshift(r); logMove(r.id, `Blocage (isolé, ${q} u)`, a.code, s, 0);
    done(`${r.id} : ${q} ${a.unit} bloqué(s), en attente de décision signée.`);
  };
  return (
    <>
      <Grid>
        <Field label="Article"><Select value={v.art} onChange={x => setV(s => ({ ...s, art: x, lot: firstLot(x) }))} opts={activeCodes().map(k => [k, `${k} — ${A(k).name}`])} /></Field>
        <Field label="Lot"><select value={v.lot} onChange={e => setV(s => ({ ...s, lot: e.target.value }))} className={INP}><LotOptions code={v.art} /></select></Field>
        <Field label="Magasin"><Select {...bind('store')} opts={['M1', 'PREST_ESD', 'PREST_ROUL', 'DOUANE'].map(k => [k, STORE(k).short])} /></Field>
        <Field label="Quantité à isoler"><Input type="number" {...bind('qty')} /></Field>
        <Field label="Motif"><Select {...bind('motif')} opts={['Périmé', 'Abîmé', 'Retiré du service']} /></Field>
        <Field label="Photo (obligatoire)"><FileInput onChange={bind('photo').onChange} /></Field>
      </Grid>
      <Foot><Btn k="pri" on={submit}>Isoler & inscrire au registre</Btn></Foot>
    </>
  );
}
export const openIsolateForm = (code, lot) => openModal('Isoler un article périmé, abîmé ou retiré', 'La quantité passe en stock bloqué, interdit à toute distribution.', () => <IsolateForm code={code} lot={lot} />);
function DecisionForm({ id }) {
  const r = REGISTRE.find(x => x.id === id);
  const [v, bind] = useForm({ num: `DEC-2026-0${10 + REGISTRE.filter(x => x.decision).length}`, act: 'Destruction', dest: '', sign: 'Rabe H., Directeur PAB', file: '' });
  const submit = () => {
    if (!v.file) return toast('Joignez la décision signée.');
    if (v.act === 'Remise autorisée' && /périm/i.test(r.motif)) return toast('Une denrée périmée reste exclue de toute remise.');
    r.decision = { num: v.num, action: v.act, dest: v.dest, signers: v.sign, file: v.file }; r.status = 'Décision signée';
    done(`Décision ${r.decision.num} enregistrée.`);
  };
  return (
    <>
      <Grid>
        <Field label="N° de décision"><Input {...bind('num')} /></Field>
        <Field label="Décision"><Select {...bind('act')} opts={['Destruction', 'Remise autorisée']} /></Field>
        <Field label="Destinataire (si remise)"><Input {...bind('dest')} /></Field>
        <Field label="Signataires (hiérarchie)"><Input {...bind('sign')} /></Field>
        <Field label="Décision signée (fichier)" span="sm:col-span-2"><FileInput onChange={bind('file').onChange} /></Field>
      </Grid>
      <Foot><Btn k="pri" on={submit}>Enregistrer la décision</Btn></Foot>
    </>
  );
}
export function openDecisionForm(id) {
  const r = REGISTRE.find(x => x.id === id);
  openModal(`Fiche de décision — ${r.id}`, `${A(r.code).name} • ${r.qty} ${A(r.code).unit} • numérotation chronologique`, () => <DecisionForm id={id} />);
}
function ExecForm({ id }) {
  const r = REGISTRE.find(x => x.id === id);
  const [f, setF] = useState('');
  const submit = () => {
    const a = A(r.code);
    if (!f) return toast('Joignez la preuve de sortie.');
    addStock(a, r.store, -r.qty); a.blocked[r.store] = Math.max(0, (a.blocked[r.store] || 0) - r.qty);
    const lt = a.lots.find(x => x.lot === r.lot); if (lt) lt.qty = Math.max(0, lt.qty - r.qty);
    r.status = 'Exécuté'; r.proof = f;
    logMove(r.decision.num, r.decision.action === 'Destruction' ? 'Sortie pour destruction' : 'Sortie — remise autorisée', r.code, r.store, -r.qty);
    done(`${r.id} clôturé : stock diminué une seule fois de ${r.qty}.`);
  };
  return (
    <>
      <Field label="Preuve de sortie (PV de destruction ou bordereau signé par le destinataire)"><FileInput onChange={setF} /></Field>
      <Foot><Btn k="pri" on={submit}>Exécuter & clôturer</Btn></Foot>
    </>
  );
}
function openExecForm(id) {
  const r = REGISTRE.find(x => x.id === id);
  openModal(`Exécuter la décision ${r.decision.num}`, `${r.decision.action} — ${A(r.code).name} • ${r.qty} ${A(r.code).unit}`, () => <ExecForm id={id} />);
}

// =========================================================================
// INVENTAIRES & COMPTAGES
// =========================================================================
const INV_STEPS = ['Type de comptage', 'Comptage (brouillon)', 'Validation', 'Traitement des écarts'];
const canCount = () => isMag() || (state.role === 'escale' && !isTNR());
const invStores = () => state.role === 'escale' ? [state.escale] : ['M1', 'PREST_ESD', 'PREST_ROUL', 'DOUANE', ...ESCALES];
export function Inventaire() {
  const v = 'inventaire', can = canCount(), stores = invStores();
  const list = INVENTAIRES.filter(x => stores.includes(x.store)), sug = isMag() ? SUGGESTED : [];
  const t = tabOf(v, 'list');
  return (
    <>
      <PageHead crumb="Stock › Réconciliation de stock (Stock Reconciliation)" title={state.role === 'escale' ? `Comptages — escale ${state.escale}` : 'Inventaires & comptages'}
        sub="Choisir le type de comptage, puis initier : le brouillon couvre tous les articles actifs du magasin (saisie à la main ou import Excel) et reste modifiable jusqu'à validation. Après validation, chaque écart est justifié par une pièce ou par un PV signé."
        actions={can && <Btn k="pri" on={() => openInvForm()}>+ Nouveau comptage</Btn>} />
      <div className="text-xs text-slate-500">Derniers comptages : {stores.map((k, i) => <span key={k}>{i > 0 && ' • '}<strong className="text-slate-800">{STORE(k).short}</strong> {(LAST_COUNT[k] || '—').slice(0, 10)}</span>)}</div>
      <VTabs v={v} cur={t} items={[['list', 'Comptages', list.length], ...(isMag() ? [['sug', 'Suggérés après sortie', sug.length]] : [])]} />
      {t === 'sug' && isMag()
        ? <Table heads={['Article', 'Magasin', 'Après la sortie', 'Date', '']} empty="Aucun comptage suggéré." rows={sug.map((x, i) => [<ArtLabel code={x.code} />, STORE(x.store).short, <Mono>{x.ref}</Mono>, x.date, <Mini on={() => openInvForm('Contrôle après sortie', x.store, x.code, i)}>Lancer le contrôle</Mini>])} />
        : <Table heads={['N°', 'Type', 'Magasin', 'Date', 'Équipe(s)', '>Articles', '>Écarts', 'Statut']}
          rows={list.map(x => ({ on: () => openInventory(x.id), c: [<Mono>{x.id}</Mono>, x.type, STORE(x.store).short, x.date, x.teamA + (x.teamB ? ' / ' + x.teamB : ''), x.lines.length, x.status === 'Validé' ? x.lines.filter(l => l.counted !== l.theo).length : '—', <Pill>{x.status}</Pill>] }))} />}
    </>
  );
}
function InvForm({ type, store, code, sugIdx }) {
  const stores = invStores();
  const [v, bind] = useForm({ type, store: store || stores[0], date: TODAY, a: state.role === 'escale' ? `Chef d'escale ${state.escale}` : 'Rakoto J., Rasoa M.', b: '' });
  const create = () => {
    const teamA = v.a.trim(), teamB = v.b.trim();
    if (!teamA) return toast("Indiquez l'équipe de comptage.");
    if (v.type === 'Inventaire annuel de clôture' && !teamB) return toast('Inventaire annuel : deux équipes comptent puis rapprochent leurs résultats.');
    const arts = v.type === 'Contrôle après sortie' && code ? [code] : ARTICLES.filter(a => a.active && (v.store === 'M1' || (a.stocks[v.store] || 0) > 0)).map(a => a.code);
    const inv = { id: newId('INV'), type: v.type, store: v.store, date: v.date, teamA, teamB: v.type === 'Inventaire annuel de clôture' ? teamB : '', status: 'Brouillon', lines: arts.map(c => ({ code: c, countedA: null, countedB: null, counted: null })) };
    INVENTAIRES.unshift(inv); if (sugIdx >= 0) SUGGESTED.splice(sugIdx, 1);
    openInventory(inv.id);
  };
  return (
    <>
      <Stepper steps={INV_STEPS} cur={1} />
      <Grid>
        <Field label="Type de comptage"><Select {...bind('type')} opts={INV_TYPES} /></Field>
        <Field label="Magasin"><Select {...bind('store')} opts={stores.map(k => [k, STORE(k).label])} /></Field>
        <Field label="Date"><Input {...bind('date')} /></Field>
        <Field label="Équipe A (noms)"><Input {...bind('a')} /></Field>
        <Field label="Équipe B (obligatoire pour l'inventaire annuel)" span="sm:col-span-2"><Input {...bind('b')} /></Field>
      </Grid>
      {code && <Box>Contrôle après sortie limité à <ArtLabel code={code} />.</Box>}
      <Foot><Btn k="pri" on={create}>Étape suivante : initier le comptage (brouillon)</Btn></Foot>
    </>
  );
}
function openInvForm(type = 'Tournant hebdomadaire', store, code = '', sugIdx = -1) {
  openModal('Nouveau comptage', 'Le comptage démarre en brouillon.', () => <InvForm type={type} store={store} code={code} sugIdx={sugIdx} />);
}
const toStr = x => x === null || x === undefined ? '' : String(x);
function InvDraft({ id }) {
  const inv = INVENTAIRES.find(x => x.id === id), two = !!inv.teamB, can = canCount();
  const [vals, setVals] = useState(() => inv.lines.map(l => ({ a: toStr(l.countedA), b: toStr(l.countedB), r: toStr(l.counted) })));
  const setV = (i, k, x) => setVals(s => s.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const num = (i, k) => <input type="number" min="0" value={vals[i][k]} onChange={e => setV(i, k, e.target.value)} className="w-24 text-right frappe-input px-2 py-1 font-semibold" />;
  const save = validate => {
    const val = x => x !== '' ? parseInt(x) : null;
    inv.lines.forEach((l, i) => {
      l.countedA = val(vals[i].a);
      if (two) { l.countedB = val(vals[i].b); l.counted = val(vals[i].r) ?? (l.countedA !== null && l.countedA === l.countedB ? l.countedA : null); }
      else l.counted = l.countedA;
    });
    if (!validate) { openInventory(id); return toast('Brouillon enregistré.'); }
    if (!canCount()) return toast('Droits insuffisants.');
    const miss = inv.lines.find(l => l.counted === null);
    if (miss) return toast(two ? `${A(miss.code).name} : comptages des deux équipes différents ou manquants, indiquez la quantité retenue.` : `${A(miss.code).name} : quantité comptée manquante.`);
    inv.lines.forEach(l => l.theo = A(l.code).stocks[inv.store] || 0);
    inv.status = 'Validé'; LAST_COUNT[inv.store] = `${inv.date} (${inv.type.toLowerCase()})`;
    openInventory(id); toast(`Comptage ${inv.id} validé.`);
  };
  const template = () => downloadSheet(`comptage_${inv.id}`, [['Code', 'Désignation', 'Unité', 'Quantité comptée', ...(two ? ['Quantité équipe B'] : [])], ...inv.lines.map(l => [l.code, A(l.code).name, A(l.code).unit, '', ...(two ? [''] : [])])]);
  const importFile = f => readSheet(f, rows => {
    const { out, errors } = parseImport(rows, inv.lines.map(l => l.code), [['a', 'quantité comptée'], ['b', 'quantité équipe b']]);
    openModal(`Aperçu de l'import — ${inv.id}`, "Vérifiez avant de remplir le brouillon. Rien n'est validé automatiquement.", () => <InvImportPreview id={id} out={out} errors={errors} />);
  });
  return (
    <>
      <Stepper steps={INV_STEPS} cur={2} />
      <InvHead inv={inv} />
      {can && <ImportBar onTemplate={template} onFile={importFile} />}
      <Table heads={['Article', 'Unité', `>Compté (${two ? 'équipe A' : 'équipe'})`, ...(two ? ['>Compté (équipe B)', '>Quantité retenue'] : [])]}
        rows={inv.lines.map((l, i) => [<ArtLabel code={l.code} />, A(l.code).unit, num(i, 'a'), ...(two ? [num(i, 'b'), num(i, 'r')] : [])])} />
      {can && <Foot><Btn on={() => save(false)}>Enregistrer le brouillon</Btn><Btn k="pri" on={() => save(true)}>Étape 3 : valider le comptage</Btn></Foot>}
    </>
  );
}
const InvHead = ({ inv }) => <KV pairs={[['Type', inv.type], ['Magasin', STORE(inv.store).short], ['Date', inv.date], ['Statut', <Pill>{inv.status}</Pill>]]} />;
function InvImportPreview({ id, out, errors }) {
  const inv = INVENTAIRES.find(x => x.id === id), two = !!inv.teamB;
  const ok = inv.lines.filter(l => out[l.code] && out[l.code].a != null);
  const apply = () => {
    let n = 0;
    inv.lines.forEach(l => { const o = out[l.code]; if (!o || o.a == null) return; l.countedA = o.a; if (two) { if (o.b != null) l.countedB = o.b; if (l.countedA === l.countedB) l.counted = l.countedA; } else l.counted = o.a; n++; });
    openInventory(id); toast(`${n} ligne(s) importée(s) dans le brouillon (non validé).`);
  };
  return (
    <>
      <Stepper steps={INV_STEPS} cur={2} />
      {errors.length ? <Danger><strong>{errors.length} ligne(s) rejetée(s) :</strong>{errors.map((x, i) => <div key={i}>{x}</div>)}</Danger> : <Box className="bg-emerald-50 border-emerald-200 text-emerald-900">Aucune erreur détectée.</Box>}
      <Table heads={['Article', '>Quantité comptée', ...(two ? ['>Équipe B'] : [])]} empty="Aucune ligne reconnue." rows={ok.map(l => [<ArtLabel code={l.code} />, fmt(out[l.code].a), ...(two ? [out[l.code].b ?? '—'] : [])])} />
      <Note>{inv.lines.length - ok.length} article(s) du comptage restent à saisir.</Note>
      <Foot cancel="Revenir au comptage" onCancel={() => openInventory(id)}>{ok.length > 0 && <Btn k="pri" on={apply}>Remplir le brouillon ({ok.length} ligne(s))</Btn>}</Foot>
    </>
  );
}
function InvValidated({ id }) {
  const inv = INVENTAIRES.find(x => x.id === id);
  const open = inv.lines.filter(l => l.counted !== l.theo && !l.res).length;
  return (
    <>
      <Stepper steps={INV_STEPS} cur={open ? 4 : 5} />
      <InvHead inv={inv} />
      <Table heads={['Article', '>Théorique (système)', '>Compté retenu', '>Écart', '>Valeur écart (MGA)', 'Résolution', '']}
        rows={inv.lines.map((l, i) => {
          const d = l.counted - l.theo;
          return [<ArtLabel code={l.code} />, fmt(l.theo), fmt(l.counted), <span className={`font-bold ${d ? 'text-red-600' : 'text-emerald-700'}`}>{d}</span>, fmt(d * A(l.code).pricePrev),
            d ? <Pill>{l.res || 'Écart à traiter'}</Pill> : <Pill>Conforme</Pill>,
            d && !l.res && isMag() ? <div className="flex gap-1 justify-end"><Mini on={() => openInvResolve(id, i, 'piece')}>Justifier par pièce</Mini>{canAdmin() && <Mini on={() => openInvResolve(id, i, 'pv')}>PV d'écart</Mini>}</div> : ''];
        })} />
      <Actions><Btn on={() => exportInv(id)}>Exporter le comptage</Btn></Actions>
    </>
  );
}
export function openInventory(id) {
  const inv = INVENTAIRES.find(x => x.id === id);
  if (inv.status === 'Brouillon') return openModal(`Comptage ${inv.id} — brouillon`, "Saisie modifiable tant que le comptage n'est pas validé. Le stock théorique n'est pas affiché pendant le comptage.", () => <InvDraft id={id} />);
  const ecarts = inv.lines.filter(l => l.counted !== l.theo);
  openModal(`Comptage ${inv.id} — validé`, ecarts.length ? `${ecarts.length} écart(s) : rechercher d'abord les pièces (bons de sortie, bordereaux, BL), sinon procès-verbal signé.` : 'Aucun écart.', () => <InvValidated id={id} />);
}
function InvResolveForm({ id, i, kind }) {
  const inv = INVENTAIRES.find(x => x.id === id), l = inv.lines[i];
  const [v, bind] = useForm(kind === 'piece' ? { num: 'BS-2026-', cause: 'Mouvement omis dans le système', file: '' } : { num: 'PV-INV-2026-', cause: 'Rabe H.', file: '' });
  const submit = () => {
    const num = v.num.trim();
    if (!num || !v.file) return toast('Numéro et fichier obligatoires.');
    const d = l.counted - l.theo;
    addStock(A(l.code), inv.store, d);
    l.res = kind === 'piece' ? `Justifié par pièce ${num}` : `PV ${num} signé`;
    logMove(num, kind === 'piece' ? `Régularisation sur pièce (${v.cause})` : 'Ajustement inventaire (PV signé)', l.code, inv.store, d);
    openInventory(id); toast(`Écart régularisé (${d > 0 ? '+' : ''}${d}), lié à ${num}.`);
  };
  return (
    <>
      <Grid>
        {kind === 'piece'
          ? <><Field label="N° de la pièce retrouvée"><Input {...bind('num')} /></Field><Field label="Cause"><Select {...bind('cause')} opts={['Mouvement omis dans le système', 'Double saisie', "Erreur d'unité", 'Saisie dans un autre magasin']} /></Field></>
          : <><Field label="N° du procès-verbal"><Input {...bind('num')} /></Field><Field label="Signataire(s) — responsable(s) gestion des stocks"><Input {...bind('cause')} /></Field></>}
        <Field label={kind === 'piece' ? 'Pièce (fichier)' : 'PV signé (fichier)'} span="sm:col-span-2"><FileInput onChange={bind('file').onChange} /></Field>
      </Grid>
      <Foot cancel="Retour" onCancel={() => openInventory(id)}><Btn k="pri" on={submit}>Enregistrer la régularisation</Btn></Foot>
    </>
  );
}
function openInvResolve(id, i, kind) {
  const l = INVENTAIRES.find(x => x.id === id).lines[i];
  openModal(kind === 'piece' ? "Justifier l'écart par une pièce" : "Procès-verbal d'écart", `${A(l.code).name} • théorique ${l.theo}, compté ${l.counted} (écart ${l.counted - l.theo})`, () => <InvResolveForm id={id} i={i} kind={kind} />);
}
function exportInv(id) {
  const v = INVENTAIRES.find(x => x.id === id);
  downloadCsv(`${v.id}.csv`, [['Comptage', 'Type', 'Magasin', 'Date', 'Article', 'Théorique', 'Compté', 'Écart', 'Résolution'], ...v.lines.map(l => [v.id, v.type, STORE(v.store).short, v.date, A(l.code).name, l.theo, l.counted, l.counted - l.theo, l.res || ''])]);
}

// =========================================================================
// HISTORIQUE & CORRECTIONS
// =========================================================================
export function Mouvements() {
  const q = state.mvtQ.toLowerCase(), ro = state.role === 'achats';
  const list = MOVEMENTS.filter(m => !q || (m.doc + m.code + m.type + A(m.code).name).toLowerCase().includes(q));
  return (
    <>
      <PageHead crumb="Stock › Grand livre de stock (Stock Ledger)" title="Historique des mouvements & corrections" sub="Une écriture validée n'est jamais modifiée ni supprimée : la correction crée une écriture liée avec motif et pièce."
        actions={<Btn on={exportMvts}>Exporter le journal</Btn>} />
      <div className="frappe-card p-3"><SearchBox k="mvtQ" ph="Filtrer pièce, article, type..." /></div>
      <Table heads={['Pièce', 'Date', 'Type', 'Article', 'Magasin', '>Qté', 'Auteur', ...(ro ? [] : [''])]}
        rows={list.map(m => ({ cls: m.isCorr ? 'bg-amber-50/60' : '', c: [<Mono>{m.doc}</Mono>, m.date, m.type, <ArtLabel code={m.code} />, STORE(m.store).short,
          <span className={`font-bold ${m.qty > 0 ? 'text-emerald-700' : ''}`}>{m.qty > 0 ? '+' : ''}{m.qty}</span>, m.by, ...(ro ? [] : [m.isCorr ? '' : <Mini on={() => openCorrection(m.n)}>Corriger</Mini>])] }))} />
    </>
  );
}
function exportMvts() { downloadCsv('journal_mouvements.csv', [['Pièce', 'Date', 'Type', 'Article', 'Magasin', 'Quantité', 'Auteur'], ...MOVEMENTS.map(m => [m.doc, m.date, m.type, A(m.code).name, STORE(m.store).short, m.qty, m.by])]); }
function CorrectionForm({ n }) {
  const m = MOVEMENTS.find(x => x.n === n);
  const [v, bind] = useForm({ delta: -2, pj: 'PJ-RECT-2026-', motif: '', file: '' });
  const submit = () => {
    if (state.role !== 'responsable') return toast('Refusé : seul un agent habilité (responsable) peut corriger une opération validée.');
    const d = +v.delta || 0, motif = v.motif.trim();
    if (!d || !motif || !v.file) return toast('Ajustement, motif et pièce obligatoires.');
    addStock(A(m.code), m.store, d);
    MOVEMENTS.unshift({ n: nextMoveNo(), doc: 'CORR-' + m.doc, date: now(), type: `Correction liée à ${m.doc} (${v.pj} • ${motif})`, code: m.code, store: m.store, qty: d, by: me(), isCorr: true });
    done(`Correction liée à ${m.doc} enregistrée sans effacer l'original.`);
  };
  return (
    <>
      <Grid>
        <Field label="Ajustement (+/−)"><Input type="number" min={undefined} {...bind('delta')} /></Field>
        <Field label="N° pièce justificative"><Input {...bind('pj')} /></Field>
        <Field label="Motif obligatoire" span="sm:col-span-2"><Input {...bind('motif')} /></Field>
        <Field label="Pièce (fichier)" span="sm:col-span-2"><FileInput onChange={bind('file').onChange} /></Field>
      </Grid>
      <Foot><Btn k="pri" on={submit}>Enregistrer l'écriture liée</Btn></Foot>
    </>
  );
}
function openCorrection(n) {
  const m = MOVEMENTS.find(x => x.n === n);
  openModal(`Correction liée à ${m.doc}`, "L'écriture originale reste intacte ; une écriture corrective liée est ajoutée.", () => <CorrectionForm n={n} />);
}
