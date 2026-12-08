// Contrôle : registre des périmés / retirés, inventaires & comptages (dont inventaire annuel M1 en 3 phases), historique & corrections.
import { useState } from 'react';
import { state, openModal, toast, done, tabOf } from '../store';
import { TODAY, ARTICLES, REGISTRE, INVENTAIRES, SUGGESTED, LAST_COUNT, ESCALES, MOVEMENTS, ENVOIS, NOTIFS, COUNT_PLAN, FREE_TYPES, EXC_MOTIFS, frToDate } from '../data/db';
import {
  A, STORE, fmt, sum, avail, me, meName, isMag, isResp, isTNR, can, isCreator, selfBlocked, corrBlocked, newId, addStock, takeStock, logMove, activeCodes, firstLot, now, nextMoveNo, frDate,
  FREEZE, m1Frozen, frozenMsg, canLaunch, deleteDraft
} from '../lib/helpers';
import { navigate } from '../lib/nav';
import { downloadCsv, downloadSheet, readSheet, parseImport } from '../lib/files';
import {
  PageHead, Table, Btn, Mini, Pill, Mono, ArtLabel, LinesTxt, KV, VTabs, Field, Input, Select, FileInput, Static, Grid, Foot, Actions, Box, Danger, Note, H3,
  Stepper, ImportBar, SearchBox, useForm, useLines, LineEditor, ART_QTY, LotOptions, INP
} from '../components/ui';
import { isSerial, UnitPicker, invPool, applyInvRefs } from './roulant';
import { openEnvoi } from './envois';

// =========================================================================
// PÉRIMÉS, ABÎMÉS & RETIRÉS — REGISTRE
// =========================================================================
export function Perimes() {
  const canM = isMag(), resp = isResp(), t = tabOf('perimes', 'cours');
  const cours = REGISTRE.filter(r => r.status !== 'Exécuté'), hist = REGISTRE.filter(r => r.status === 'Exécuté');
  return (
    <>
      <PageHead crumb="Stock › Registre des articles retirés" title="Périmés, abîmés & retirés du service" sub="Le magasinier isole et photographie la quantité, l'inscrit au registre (stock bloqué, toujours visible). Le responsable joint la décision signée ; l'exécution diminue le stock une seule fois. Chaque entrée garde son historique (isolement, décision, exécution)."
        actions={canM && <Btn k="pri" on={() => openIsolateForm()}>+ Isoler un article</Btn>} />
      <VTabs v="perimes" cur={t} items={[['cours', 'En cours', cours.length], ['hist', 'Historique des décisions exécutées', hist.length]]} />
      <Table heads={['N° registre', 'Date', 'Article', 'Lot', 'Magasin', '>Qté', 'Motif', 'Décision', 'Statut', '']} empty={t === 'hist' ? 'Aucune décision exécutée.' : 'Aucun article isolé en attente.'}
        rows={(t === 'hist' ? hist : cours).map(r => ({ on: () => openRegistre(r.id), c: [<Mono>{r.id}</Mono>, r.date, <ArtLabel code={r.code} />, r.lot, STORE(r.store).short, fmt(r.qty), r.motif,
          r.decision ? <>{r.decision.num} — {r.decision.action}<div className="text-[10px] text-slate-500">{r.decision.file}</div></> : '—', <Pill>{r.status}</Pill>,
          resp && r.status === 'Isolé' ? <Mini on={() => openDecisionForm(r.id)}>Joindre la décision signée</Mini> : canM && r.status === 'Décision signée' ? <Mini on={() => openExecForm(r.id)}>Exécuter la décision</Mini> : ''] }))} />
    </>
  );
}
const regHist = (r, t) => (r.hist = r.hist || []).push({ d: now(), t, by: me() });
function regTimeline(r) {
  if (r.hist && r.hist.length) return r.hist;
  const h = [{ d: r.date, t: `Isolé et inscrit au registre (${r.motif})`, by: 'Magasin central' }];
  if (r.decision) h.push({ d: '—', t: `Décision signée ${r.decision.num} : ${r.decision.action}${r.decision.signers ? ' — ' + r.decision.signers : ''}`, by: 'Responsable du magasin' });
  if (r.status === 'Exécuté') h.push({ d: '—', t: `Décision exécutée${r.proof ? ' — preuve ' + r.proof : ''}`, by: 'Magasin central' });
  return h;
}
function openRegistre(id) {
  const r = REGISTRE.find(x => x.id === id);
  openModal(`Registre ${r.id}`, `${A(r.code).name} • lot ${r.lot} • ${STORE(r.store).label}`, () => (
    <>
      <KV pairs={[['Quantité', fmt(r.qty)], ['Motif', r.motif], ['Photo', r.photo], ['Statut', <Pill>{r.status}</Pill>], ['Décision', r.decision ? `${r.decision.num} — ${r.decision.action}` : '—'], ['Pièce', r.decision ? r.decision.file : '—']]} />
      <H3>Historique</H3>
      <Table heads={['Date', 'Étape', 'Par']} rows={regTimeline(r).map(h => [h.d, h.t, h.by])} />
    </>
  ));
}
function IsolateForm({ code, lot }) {
  const c = code || ARTICLES[0].code;
  const [v, bind, setV] = useForm({ art: c, lot: lot || firstLot(c), store: 'M1', qty: 5, motif: 'Périmé', photo: '' });
  const submit = () => {
    const a = A(v.art), s = v.store, q = +v.qty || 0;
    if (m1Frozen(s)) return toast(frozenMsg());
    if (q <= 0 || q > avail(a, s)) return toast(`Quantité invalide (disponible ${STORE(s).short} : ${avail(a, s)}).`);
    if (!v.photo) return toast('La photo est obligatoire.');
    a.blocked[s] = (a.blocked[s] || 0) + q;
    const r = { id: newId('REG'), date: TODAY, code: a.code, lot: v.lot, store: s, qty: q, motif: v.motif, photo: v.photo, status: 'Isolé', decision: null };
    r.hist = [{ d: now(), t: `Isolé et inscrit au registre (${r.motif}, photo ${r.photo})`, by: me() }];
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
    r.decision = { num: v.num, action: v.act, dest: v.dest, signers: v.sign, file: v.file }; r.status = 'Décision signée'; regHist(r, `Décision signée ${v.num} : ${v.act} (${v.file})`);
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
    if (m1Frozen(r.store)) return toast(frozenMsg());
    addStock(a, r.store, -r.qty); a.blocked[r.store] = Math.max(0, (a.blocked[r.store] || 0) - r.qty);
    const lt = a.lots.find(x => x.lot === r.lot); if (lt) lt.qty = Math.max(0, lt.qty - r.qty);
    r.status = 'Exécuté'; r.proof = f; regHist(r, `Décision exécutée — preuve ${f}`);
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
// INVENTAIRES & COMPTAGES (sans équipes, motifs du comptage exceptionnel, inventaire annuel M1 en 3 phases)
// =========================================================================
const INV_STEPS = ['Type de comptage', 'Comptage (brouillon)', 'Validation', 'Traitement des écarts'];
const ANNUAL_STEPS = ['Phase 1 · comptage du magasin', 'Phase 2 · sorties anticipées', 'Phase 3 · gel M1 & comptage du service financier', 'Clôture'];
const isAnnualM1 = v => v.type === 'Inventaire annuel de clôture' && v.store === 'M1';
const canCount = () => isMag() || (state.role === 'escale' && !isTNR());
const invStores = () => state.role === 'escale' ? [state.escale] : ['M1', 'PREST_ESD', 'PREST_ROUL', 'DOUANE', ...ESCALES];
const nextPlan = store => COUNT_PLAN.filter(p => p.store === store && p.status === 'Planifié').sort((x, y) => frToDate(x.date) - frToDate(y.date))[0];
export function Inventaire() {
  const v = 'inventaire', can0 = canCount(), stores = invStores();
  const list = INVENTAIRES.filter(x => stores.includes(x.store)), sug = isMag() ? SUGGESTED : [];
  const t = tabOf(v, 'list'), np = state.role === 'escale' ? nextPlan(state.escale) : null;
  return (
    <>
      <PageHead crumb="Stock › Réconciliation de stock (Stock Reconciliation)" title={state.role === 'escale' ? `Comptages — escale ${state.escale}` : 'Inventaires & comptages'}
        sub="Choisir le type de comptage, puis initier : le brouillon couvre tous les articles actifs du magasin (saisie à la main ou import Excel) et reste modifiable jusqu'à validation. Après validation, chaque écart est justifié par une pièce ou par un PV signé. L'inventaire annuel du magasin central se déroule en 3 phases (comptage, sorties anticipées, gel et comptage du service financier)."
        actions={<>{can('cal_view') && <Btn on={() => navigate('calendrier')}>Calendrier des comptages</Btn>}{can0 && <Btn k="pri" on={() => openInvForm()}>+ Nouveau comptage</Btn>}</>} />
      <div className="text-xs text-slate-500">Derniers comptages : {stores.map((k, i) => <span key={k}>{i > 0 && ' • '}<strong className="text-slate-800">{STORE(k).short}</strong> {(LAST_COUNT[k] || '—').slice(0, 10)}</span>)}
        {np && <> • <span className="text-amber-700 font-semibold">Prochain comptage planifié : {np.type.toLowerCase()} le {np.date}</span> {canLaunch(np) && <Mini on={() => openInvForm('', '', '', -1, np.id)}>Lancer</Mini>}</>}</div>
      <VTabs v={v} cur={t} items={[['list', 'Comptages', list.length], ...(isMag() ? [['sug', 'Suggérés après sortie', sug.length]] : [])]} />
      {t === 'sug' && isMag()
        ? <Table heads={['Article', 'Magasin', 'Après la sortie', 'Date', '']} empty="Aucun comptage suggéré." rows={sug.map((x, i) => [<ArtLabel code={x.code} />, STORE(x.store).short, <Mono>{x.ref}</Mono>, x.date, <Mini on={() => openInvForm('Contrôle après sortie', x.store, x.code, i)}>Lancer le contrôle</Mini>])} />
        : <Table heads={['N°', 'Type', 'Magasin', 'Date', 'Motif / phase', '>Articles', '>Écarts', 'Statut']}
          rows={list.map(x => ({ on: () => openInventory(x.id), c: [<Mono>{x.id}</Mono>, x.type, STORE(x.store).short, x.date, x.motif || (isAnnualM1(x) && x.phase && x.phase !== 'clos' ? `Phase ${x.phase}/3` : '—'), x.lines.length,
            ['Validé', 'Clôturé'].includes(x.status) ? x.lines.filter(l => l.counted !== l.theo).length : '—', <Pill>{x.status}</Pill>] }))} />}
    </>
  );
}
function InvForm({ type, store, code, sugIdx, p }) {
  const stores = invStores();
  const [v, bind] = useForm({ type, store, date: TODAY, motif: EXC_MOTIFS[0], motifTxt: '' });
  const create = () => {
    const exc = v.type === 'Comptage exceptionnel';
    let motif = exc ? v.motif : '';
    if (!p && !FREE_TYPES.includes(v.type)) return toast('Ce type de comptage se planifie dans le calendrier des comptages.');
    if (exc && motif === 'Autre') { motif = v.motifTxt.trim(); if (!motif) return toast('Motif « Autre » : précisez le motif.'); }
    if (v.type === 'Inventaire annuel de clôture' && v.store === 'M1' && INVENTAIRES.some(x => isAnnualM1(x) && x.phase && x.phase !== 'clos')) return toast('Un inventaire annuel du magasin central est déjà en cours.');
    const arts = v.type === 'Contrôle après sortie' && code ? [code] : ARTICLES.filter(a => a.active && (v.store === 'M1' || (a.stocks[v.store] || 0) > 0)).map(a => a.code);
    const inv = { id: newId('INV'), type: v.type, store: v.store, date: v.date, motif, status: 'Brouillon', createdBy: meName(), plan: p ? p.id : '', antic: [], lines: arts.map(c => ({ code: c, counted: null })) };
    if (isAnnualM1(inv)) { inv.phase = 1; inv.status = 'Phase 1 — comptage'; }
    INVENTAIRES.unshift(inv); if (sugIdx >= 0) SUGGESTED.splice(sugIdx, 1);
    if (p) { p.status = 'Lancé'; p.inv = inv.id; }
    openInventory(inv.id);
  };
  return (
    <>
      <Stepper steps={INV_STEPS} cur={1} />
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Type de comptage">{p ? <Static>{v.type}</Static> : <Select {...bind('type')} opts={FREE_TYPES} />}</Field>
        <Field label="Magasin">{p ? <Static>{STORE(v.store).label}</Static> : <Select {...bind('store')} opts={stores.map(k => [k, STORE(k).label])} />}</Field>
        <Field label="Date"><Input {...bind('date')} /></Field>
        {!p && <><Field label="Motif (comptage exceptionnel)"><Select {...bind('motif')} opts={EXC_MOTIFS} /></Field><Field label="Si « Autre » : préciser" span="sm:col-span-2"><Input {...bind('motifTxt')} /></Field></>}
      </div>
      {p && isAnnualM1(v) && <Box className="bg-slate-50 border-slate-200 text-[11px]">Inventaire annuel du magasin central : phase 1 comptage par le responsable et son équipe, phase 2 sorties anticipées pour couvrir le gel, phase 3 gel de toutes les entrées et sorties M1 (même urgentes) pendant le comptage du service financier, puis clôture (la quantité du service financier est retenue).</Box>}
      {code && <Box>Contrôle après sortie limité à <ArtLabel code={code} />.</Box>}
      <Foot><Btn k="pri" on={create}>Étape suivante : initier le comptage (brouillon)</Btn></Foot>
    </>
  );
}
export function openInvForm(type = 'Contrôle après sortie', store, code = '', sugIdx = -1, planId = '') {
  const p = COUNT_PLAN.find(x => x.id === planId);
  if (p) { type = p.type; store = p.store; }
  type = type || 'Contrôle après sortie'; store = store || invStores()[0];
  openModal(p ? `Lancer le comptage planifié — ${p.type}` : 'Nouveau comptage', p ? `Planifié le ${p.date} (${p.id}). Le comptage démarre en brouillon.` : 'Comptage à la demande : contrôle après sortie ou comptage exceptionnel. Les tournants hebdomadaires, inventaires mensuels et annuels se planifient dans le calendrier des comptages.',
    () => <InvForm type={type} store={store} code={code} sugIdx={sugIdx} p={p} />);
}
const toStr = x => x === null || x === undefined ? '' : String(x);
// Saisie du comptage : quantité, ou unités trouvées (et leur état) pour le matériel roulant
function useCount(v) {
  const [vals, setVals] = useState(() => v.lines.map(l => isSerial(A(l.code)) ? { refs: (l.refs || []).filter(x => x.found).map(x => ({ ref: x.ref, st: x.st })) } : { c: toStr(l.counted) }));
  const set = (i, x) => setVals(s => s.map((r, j) => j === i ? x : r));
  const cell = i => vals[i].refs
    ? <div className="text-left min-w-[340px]"><UnitPicker pool={invPool(v.lines[i].code)} value={vals[i].refs} onChange={x => set(i, { refs: x })} withState hint="ajoutez chaque unité trouvée et son état" /></div>
    : <input type="number" min="0" value={vals[i].c} onChange={e => set(i, { c: e.target.value })} className="w-24 text-right frappe-input px-2 py-1 font-semibold" />;
  const write = () => v.lines.forEach((l, i) => { const x = vals[i]; if (x.refs) { l.refs = x.refs.map(y => ({ ref: y.ref, found: true, st: y.st })); l.counted = x.refs.length; } else l.counted = x.c !== '' ? parseInt(x.c) : null; });
  return { cell, write };
}
const InvHead = ({ v }) => <KV pairs={[['Type', v.type], ['Magasin', STORE(v.store).short], ['Date', v.date], ['Statut', <Pill>{v.status}</Pill>], ...(v.motif ? [['Motif', v.motif]] : [])]} />;
const invTemplate = v => downloadSheet(`comptage_${v.id}`, [['Code', 'Désignation', 'Unité', 'Quantité comptée'], ...v.lines.map(l => [l.code, A(l.code).name, A(l.code).unit, ''])]);
const importInv = (v, back) => f => readSheet(f, rows => {
  const { out, errors } = parseImport(rows, v.lines.map(l => l.code), [['a', 'quantité comptée']]);
  openModal(`Aperçu de l'import — ${v.id}`, "Vérifiez avant de remplir le brouillon. Rien n'est validé automatiquement.", () => <InvImportPreview v={v} out={out} errors={errors} back={back} />);
});
function InvDraft({ id }) {
  const v = INVENTAIRES.find(x => x.id === id), can0 = canCount(), C = useCount(v);
  const save = validate => {
    C.write();
    if (!validate) { openInventory(id); return toast('Brouillon enregistré.'); }
    if (!canCount()) return toast('Droits insuffisants.');
    if (selfBlocked(v.createdBy)) return toast('Délégation : vous ne pouvez pas valider votre propre comptage (accès temporaire possible dans « Comptes, rôles & droits »).');
    if (m1Frozen(v.store)) return toast(frozenMsg());
    const miss = v.lines.find(l => l.counted === null);
    if (miss) return toast(`${A(miss.code).name} : quantité comptée manquante.`);
    v.lines.forEach(l => l.theo = A(l.code).stocks[v.store] || 0);
    applyInvRefs(v); v.status = 'Validé'; LAST_COUNT[v.store] = `${v.date} (${v.type.toLowerCase()})`;
    const p = COUNT_PLAN.find(x => x.id === v.plan); if (p) p.status = 'Réalisé';
    openInventory(id); toast(`Comptage ${v.id} validé.`);
  };
  return (
    <>
      <Stepper steps={INV_STEPS} cur={2} />
      <InvHead v={v} />
      {can0 && <ImportBar onTemplate={() => invTemplate(v)} onFile={f => { C.write(); importInv(v, () => openInventory(id))(f); }} />}
      <Table heads={['Article', 'Unité', '>Quantité comptée']} rows={v.lines.map((l, i) => [<ArtLabel code={l.code} />, A(l.code).unit, C.cell(i)])} />
      {can0 && <Actions>
        {isCreator(v) && <Btn k="red" on={() => deleteDraft('inv', id)}>Supprimer le brouillon</Btn>}
        <Btn on={() => save(false)}>Enregistrer le brouillon</Btn><Btn k="pri" on={() => save(true)}>Étape 3 : valider le comptage</Btn>
      </Actions>}
    </>
  );
}
function InvImportPreview({ v, out, errors, back }) {
  const ok = v.lines.filter(l => out[l.code] && out[l.code].a != null);
  const apply = () => {
    let n = 0;
    v.lines.forEach(l => { const o = out[l.code]; if (!o || o.a == null || isSerial(A(l.code))) return; l.counted = o.a; n++; });
    back(); toast(`${n} ligne(s) importée(s) dans le brouillon (non validé).`);
  };
  return (
    <>
      <Stepper steps={INV_STEPS} cur={2} />
      {errors.length ? <Danger><strong>{errors.length} ligne(s) rejetée(s) :</strong>{errors.map((x, i) => <div key={i}>{x}</div>)}</Danger> : <Box className="bg-emerald-50 border-emerald-200 text-emerald-900">Aucune erreur détectée.</Box>}
      <Table heads={['Article', '>Quantité comptée']} empty="Aucune ligne reconnue." rows={ok.map(l => [<ArtLabel code={l.code} />, fmt(out[l.code].a)])} />
      <Note>{v.lines.length - ok.length} article(s) du comptage restent à saisir.</Note>
      <Foot cancel="Revenir au comptage" onCancel={back}>{ok.length > 0 && <Btn k="pri" on={apply}>Remplir le brouillon ({ok.length} ligne(s))</Btn>}</Foot>
    </>
  );
}
function InvValidated({ id }) {
  const v = INVENTAIRES.find(x => x.id === id);
  const open = v.lines.filter(l => l.counted !== l.theo && !l.res).length;
  return (
    <>
      <Stepper steps={INV_STEPS} cur={open ? 4 : 5} />
      <InvHead v={v} />
      <Table heads={['Article', '>Théorique (système)', '>Compté', '>Écart', '>Valeur écart (MGA)', 'Résolution', '']}
        rows={v.lines.map((l, i) => {
          const d = l.counted - l.theo;
          return [<ArtLabel code={l.code} />, fmt(l.theo), fmt(l.counted), <span className={`font-bold ${d ? 'text-red-600' : 'text-emerald-700'}`}>{d}</span>, fmt(d * A(l.code).pricePrev),
            d ? <Pill>{l.res || 'Écart à traiter'}</Pill> : <Pill>Conforme</Pill>,
            d && !l.res && isMag() ? <div className="flex gap-1 justify-end"><Mini on={() => openInvResolve(id, i, 'piece')}>Justifier par pièce</Mini>{isResp() && <Mini on={() => openInvResolve(id, i, 'pv')}>PV d'écart</Mini>}</div> : ''];
        })} />
      <Actions><Btn on={() => exportInv(id)}>Exporter le comptage</Btn></Actions>
    </>
  );
}
export function openInventory(id) {
  const v = INVENTAIRES.find(x => x.id === id);
  if (isAnnualM1(v) && v.phase) return openAnnual(id);
  if (v.status === 'Brouillon') return openModal(`Comptage ${v.id} — brouillon`, "Saisie modifiable tant que le comptage n'est pas validé. Le stock théorique n'est pas affiché pendant le comptage.", () => <InvDraft id={id} />);
  const ecarts = v.lines.filter(l => l.counted !== l.theo);
  openModal(`Comptage ${v.id} — validé`, ecarts.length ? `${ecarts.length} écart(s) : rechercher d'abord les pièces (bons de sortie, bordereaux, BL), sinon procès-verbal signé.` : 'Aucun écart.', () => <InvValidated id={id} />);
}
function InvResolveForm({ id, i, kind }) {
  const v = INVENTAIRES.find(x => x.id === id), l = v.lines[i];
  const [f, bind] = useForm(kind === 'piece' ? { num: 'BS-2026-', cause: 'Mouvement omis dans le système', file: '' } : { num: 'PV-INV-2026-', cause: 'Rabe H.', file: '' });
  const submit = () => {
    const num = f.num.trim();
    if (!num || !f.file) return toast('Numéro et fichier obligatoires.');
    if (m1Frozen(v.store)) return toast(frozenMsg());
    if (kind === 'pv' && selfBlocked(v.createdBy)) return toast('Délégation : PV sur votre propre comptage bloqué (accès temporaire possible dans les droits).');
    const d = l.counted - l.theo;
    addStock(A(l.code), v.store, d);
    l.res = kind === 'piece' ? `Justifié par pièce ${num}` : `PV ${num} signé`;
    logMove(num, kind === 'piece' ? `Régularisation sur pièce (${f.cause})` : 'Ajustement inventaire (PV signé)', l.code, v.store, d);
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

// ----- Inventaire annuel du magasin central : 3 phases + clôture -----
const anticQty = (v, code) => sum(v.antic || [], x => sum(x.lines.filter(l => l.code === code), l => l.qty));
const AnnualHead = ({ v }) => (
  <>
    <Stepper steps={ANNUAL_STEPS} cur={v.phase === 'clos' ? 5 : v.phase} />
    <KV pairs={[['Magasin', 'Magasin central (M1)'], ['Ouvert le', v.date], ['Statut', <Pill>{v.status}</Pill>], ['Gel M1', v.phase === 3 ? `depuis le ${v.freezeAt}` : v.phase === 'clos' ? 'levé' : 'non']]} />
  </>
);
function Annual1({ v }) {
  const C = useCount(v), mag = isMag(), resp = isResp();
  const save = validate => {
    C.write();
    if (!validate) { openAnnual(v.id); return toast('Comptage enregistré.'); }
    if (selfBlocked(v.createdBy)) return toast('Délégation : validation de votre propre comptage bloquée.');
    const miss = v.lines.find(l => l.counted === null); if (miss) return toast(`${A(miss.code).name} : quantité comptée manquante.`);
    applyInvRefs(v); v.lines.forEach(l => l.countMag = l.counted); v.phase = 2; v.status = 'Phase 2 — sorties anticipées';
    openAnnual(v.id); toast('Phase 1 validée : préparez les sorties anticipées.');
  };
  return (
    <>
      <AnnualHead v={v} />
      {mag && <ImportBar onTemplate={() => invTemplate(v)} onFile={f => { C.write(); importInv(v, () => openAnnual(v.id))(f); }} />}
      <Table heads={['Article', 'Unité', '>Quantité comptée (magasin)']} rows={v.lines.map((l, i) => [<ArtLabel code={l.code} />, A(l.code).unit, C.cell(i)])} />
      {mag && <Actions><Btn on={() => save(false)}>Enregistrer</Btn>{resp && <Btn k="pri" on={() => save(true)}>Valider la phase 1 → sorties anticipées</Btn>}</Actions>}
    </>
  );
}
function Annual2({ v }) {
  const startFreeze = () => {
    FREEZE.id = v.id; v.phase = 3; v.status = 'Phase 3 — gel M1'; v.freezeAt = now();
    v.lines.forEach(l => l.theo = A(l.code).stocks.M1 || 0);
    ['M1', 'PREST', 'PAB', ...ESCALES].forEach(to => NOTIFS.unshift({ to, date: now(), text: `Magasin central gelé (inventaire annuel ${v.id}) : aucune entrée ni sortie M1, même urgente, jusqu'à la clôture.` }));
    openAnnual(v.id); toast('Magasin central gelé : comptage du service financier en cours.');
  };
  return (
    <>
      <AnnualHead v={v} />
      <Table heads={['Envoi', 'Destination', 'Articles']} empty="Aucune sortie anticipée pour le moment." rows={(v.antic || []).map(x => ({ on: () => openEnvoi(x.env), c: [<Mono>{x.env}</Mono>, STORE(x.dest).short, <LinesTxt lines={x.lines} />] }))} />
      {isMag() && <Actions><Btn on={() => openAnticForm(v.id)}>+ Sortie anticipée</Btn>{isResp() && <Btn k="red" on={startFreeze}>Passer en phase 3 : geler le magasin central</Btn>}</Actions>}
    </>
  );
}
function AnticForm({ id }) {
  const v = INVENTAIRES.find(x => x.id === id), cols = ART_QTY(ARTICLES.filter(a => a.active && avail(a, 'M1') > 0).map(a => a.code));
  const [dest, setDest] = useState('PREST_ESD');
  const [lines, setLines, read] = useLines(cols, [{}]);
  const submit = () => {
    const ls = read().filter(l => l.qty > 0);
    if (!ls.length) return toast('Ajoutez au moins un article.');
    for (const l of ls) if (l.qty > avail(A(l.code), 'M1')) return toast(`${A(l.code).name} : disponible M1 insuffisant (${avail(A(l.code), 'M1')}).`);
    const env = { id: newId('ENV'), kind: dest.startsWith('PREST') ? 'PREST' : 'ESCALE', dest, src: v.id, parent: '', date: now(), status: 'En transit', motif: `Sortie anticipée — inventaire annuel ${v.id}`, sentBy: me(), createdBy: meName(), lines: ls.map(l => ({ ...l, lot: firstLot(l.code) })) };
    ENVOIS.unshift(env); env.lines.forEach(l => { takeStock(A(l.code), 'M1', l.qty); logMove(env.id, `Sortie anticipée (inventaire annuel) → ${STORE(dest).short}`, l.code, 'M1', -l.qty); });
    NOTIFS.unshift({ to: dest.startsWith('PREST') ? 'PREST' : dest, date: now(), text: `Sortie anticipée ${env.id} en transit (gel prochain du magasin central pour inventaire annuel).` });
    v.antic.push({ env: env.id, dest, lines: ls });
    openAnnual(id); toast(`${env.id} : sortie anticipée en transit vers ${STORE(dest).short}.`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3"><Field label="Destination"><Select value={dest} onChange={setDest} opts={['PREST_ESD', 'PREST_ROUL', ...ESCALES].map(k => [k, STORE(k).label])} /></Field></div>
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot cancel="Retour" onCancel={() => openAnnual(id)}><Btn k="pri" on={submit}>Valider la sortie anticipée</Btn></Foot>
    </>
  );
}
const openAnticForm = id => openModal('Sortie anticipée (inventaire annuel)', 'Envoi du magasin central vers le prestataire ou une escale, pour couvrir la période de gel.', () => <AnticForm id={id} />);
function Annual3({ v }) {
  const mag = isMag(), resp = isResp();
  const [fin, setFin] = useState(() => v.lines.map(l => toStr(l.fin)));
  const [msg, setMsg] = useState(null);
  const read = () => v.lines.forEach((l, i) => l.fin = fin[i] !== '' ? parseInt(fin[i]) : null);
  const finTemplate = () => downloadSheet(`inventaire_financier_${v.id}`, [['Code', 'Désignation', 'Unité', 'Quantité service financier'], ...v.lines.map(l => [l.code, A(l.code).name, A(l.code).unit, ''])]);
  const importFin = f => readSheet(f, rows => {
    const { out, errors } = parseImport(rows, v.lines.map(l => l.code), [['f', 'quantité service']]); let n = 0;
    setFin(s => s.map((x, i) => { const o = out[v.lines[i].code]; if (o && o.f != null) { n++; return String(o.f); } return x; }));
    setMsg(<><strong>{Object.values(out).filter(o => o.f != null).length} ligne(s) importée(s)</strong>{errors.length ? ' • ' + errors.join(' • ') : ''}</>);
  });
  const close = () => {
    read();
    const miss = v.lines.find(l => l.fin === null); if (miss) return toast(`${A(miss.code).name} : quantité du service financier manquante.`);
    v.lines.forEach(l => { const a = A(l.code), d = l.fin - (a.stocks.M1 || 0); l.theo = a.stocks.M1 || 0; l.counted = l.fin; if (d) { addStock(a, 'M1', d); logMove(v.id, 'Inventaire annuel — quantité du service financier retenue', l.code, 'M1', d); } l.res = d ? 'Quantité du service financier retenue' : ''; });
    v.phase = 'clos'; v.status = 'Clôturé'; FREEZE.id = null; LAST_COUNT.M1 = `${TODAY} (inventaire annuel)`;
    const p = COUNT_PLAN.find(x => x.id === v.plan); if (p) p.status = 'Réalisé';
    NOTIFS.unshift({ to: 'M1', date: now(), text: `Inventaire annuel ${v.id} clôturé : gel du magasin central levé.` });
    openAnnual(v.id); toast('Inventaire annuel clôturé : quantités du service financier retenues, gel levé.');
  };
  return (
    <>
      <AnnualHead v={v} />
      <Danger className="p-2.5">{frozenMsg()}</Danger>
      {mag && (
        <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
          <span className="font-semibold">Service financier :</span><Mini on={exportValo}>Export de valorisation (et détails) du stock</Mini><Mini on={finTemplate}>Modèle de saisie</Mini>
          <label className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold cursor-pointer">Importer ses quantités<input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { importFin(e.target.files[0]); e.target.value = ''; }} /></label>
          <span className="text-[11px] text-slate-500">{msg}</span>
        </div>
      )}
      <Table heads={['Article', '>Théorique (au gel)', '>Compté magasin (phase 1)', '>Sorties anticipées', '>Magasin ajusté', '>Service financier (retenu)']}
        rows={v.lines.map((l, i) => [<ArtLabel code={l.code} />, fmt(l.theo), fmt(l.countMag), fmt(anticQty(v, l.code)), fmt(l.countMag - anticQty(v, l.code)),
          mag ? <input type="number" min="0" value={fin[i]} onChange={e => setFin(s => s.map((x, j) => j === i ? e.target.value : x))} className="w-24 text-right frappe-input px-2 py-1 font-semibold" /> : fmt(l.fin ?? '—')])} />
      {mag && <Actions><Btn on={() => { read(); openAnnual(v.id); toast('Quantités du service financier enregistrées.'); }}>Enregistrer</Btn>{resp && <Btn k="pri" on={close}>Clôturer : retenir les quantités du service financier & lever le gel</Btn>}</Actions>}
    </>
  );
}
function AnnualClosed({ v }) {
  return (
    <>
      <AnnualHead v={v} />
      <Table heads={['Article', '>Théorique', '>Magasin ajusté', '>Service financier (retenu)', '>Écart', '>Valeur écart (MGA)']}
        rows={v.lines.map(l => { const d = l.fin - l.theo; return [<ArtLabel code={l.code} />, fmt(l.theo), fmt(l.countMag - anticQty(v, l.code)), <strong>{fmt(l.fin)}</strong>, <span className={`font-bold ${d ? 'text-red-600' : 'text-emerald-700'}`}>{d}</span>, fmt(d * A(l.code).pricePrev)]; })} />
      <Actions><Btn on={exportValo}>Export de valorisation</Btn><Btn on={() => exportInv(v.id)}>Exporter le comptage</Btn></Actions>
    </>
  );
}
function openAnnual(id) {
  const v = INVENTAIRES.find(x => x.id === id), ph = v.phase;
  if (ph === 1) return openModal(`Inventaire annuel ${v.id} — phase 1`, 'Comptage par le responsable et son équipe. Les entrées et sorties restent possibles.', () => <Annual1 v={v} />);
  if (ph === 2) return openModal(`Inventaire annuel ${v.id} — phase 2`, "Sorties anticipées : servir à l'avance le prestataire et les escales pour couvrir la durée du gel (durée non connue à l'avance).", () => <Annual2 v={v} />);
  if (ph === 3) return openModal(`Inventaire annuel ${v.id} — phase 3 (gel M1)`, "Comptage du service financier (sans compte dans l'application). Saisissez ou importez ses quantités ; en cas d'écart, la quantité du service financier est retenue.", () => <Annual3 v={v} />);
  openModal(`Inventaire annuel ${v.id} — clôturé`, 'Quantités du service financier retenues ; écarts régularisés automatiquement.', () => <AnnualClosed v={v} />);
}
function exportValo() {
  const rows = [['Valorisation du stock — Magasin central TNR (M1)', '', `au ${TODAY}`], [], ['Code', 'Désignation', 'Unité', 'Quantité', 'dont bloqué', 'dont en attente de décision', 'dont récupéré', 'PMP (MGA)', 'Valeur (MGA)']];
  ARTICLES.filter(a => a.active).forEach(a => rows.push([a.code, a.name, a.unit, a.stocks.M1 || 0, a.blocked.M1 || 0, a.hold.M1 || 0, a.recov.M1 || 0, a.price, (a.stocks.M1 || 0) * a.price]));
  rows.push([], ['TOTAL', '', '', '', '', '', '', '', sum(ARTICLES.filter(a => a.active), a => (a.stocks.M1 || 0) * a.price)], [], ['Détail par lot'], ['Code', 'Lot', "Date d'entrée", 'Date de péremption', 'Quantité']);
  ARTICLES.forEach(a => a.lots.forEach(l => rows.push([a.code, l.lot, l.arrival, frDate(l.expiry), l.qty])));
  downloadSheet(`valorisation_stock_M1_${TODAY.replace(/\//g, '-')}`, rows);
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
    if (!isResp()) return toast('Refusé : seul un agent habilité (responsable) peut corriger une opération validée.');
    if (corrBlocked()) return toast('Refusé : correction bloquée pendant la délégation (accès temporaire à donner dans « Comptes, rôles & droits »).');
    if (m1Frozen(m.store)) return toast(frozenMsg());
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
