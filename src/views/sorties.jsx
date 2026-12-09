// v5 — Circuit unifié des sorties de stock (panne / vol irrégulier, risque de péremption, récupérés, sources escales des urgents).
import { useState } from 'react';
import { state, openModal, toast, done, tabOf } from '../store';
import { TODAY, ESCALES, FLIGHTS, ARTICLES, NOTIFS, URGENTS, SORTIES, ENVOIS, REGISTRE } from '../data/db';
import { A, STORE, fmt, avail, me, meName, can, isMag, isResp, now, newId, takeStock, addStock, logMove, firstLot, recovOf, m1Frozen, frozenMsg, flightLabel, activeCodes, linesStr, takeFromLot, lotExpiryAt, frDate } from '../lib/helpers';
import { PageHead, Table, Btn, Pill, Mono, ArtLabel, LinesTxt, KV, VTabs, Field, Input, Select, FileInput, Foot, Actions, H3, Box, Static, Stepper, LineEditor, useLines, useForm, ART_QTY, initLines } from '../components/ui';

const SORTIE_CAS = ['Panne appareil', 'Retard', 'Annulation', 'Déroutement', "Changement d'appareil", 'Retour au parking / remise des gaz', 'Autre vol irrégulier'];
const SORTIE_KINDS = ['Panne / vol irrégulier', 'Risque de péremption → magasin central'];
const HOLD_DECISIONS = ['Isoler (registre)', 'Envoyer vers un autre magasin', 'Destruction', 'Remise autorisée', 'Autre'];
const SORTIE_STEPS = ['Déclenchement', 'Validation', 'Sortie physique', 'Réception / décision M1'];
const sortieStep = s => ({ 'À valider': 2, 'À exécuter': 3, 'En transit': 4, 'En attente de décision': 4 })[s.status] || 5;
const execBy = s => ESCALES.includes(s.store) ? state.role === 'escale' && state.escale === s.store : s.store === 'PREST_ESD' ? isMag() || state.role === 'prestataire' : isMag();
export function sortieTodo(s) {
  if (s.status === 'À valider') return can('sortie_valid');
  if (s.status === 'À exécuter') return execBy(s);
  if (s.status === 'En transit') return isMag();
  if (s.status === 'En attente de décision') return isResp();
  return false;
}
export const SortieTable = ({ list }) => (
  <Table heads={['N°', 'Nature', 'Magasin', 'Vers / vol', 'Déclenchée par', 'Date', 'Articles', 'Statut']} empty="Aucune sortie."
    rows={list.map(s => ({ on: () => openSortie(s.id), c: [<Mono>{s.id}</Mono>, <>{s.kind}{s.cas && <div className="text-[10px] text-slate-500">{s.cas}</div>}</>, STORE(s.store).short, s.dest ? STORE(s.dest).short : s.flight || '—', s.trigger, s.date, <LinesTxt lines={s.lines} />, <Pill>{s.status}</Pill>] }))} />
);
export function Sorties() {
  const v = 'sorties', escR = state.role === 'escale';
  const list = SORTIES.filter(s => !escR || s.store === state.escale);
  const todo = list.filter(sortieTodo), hist = list.filter(s => ['Exécutée', 'Clôturée', 'Refusée', 'Reçue (état récupéré)'].includes(s.status)), cours = list.filter(s => !todo.includes(s) && !hist.includes(s));
  const t = tabOf(v, 'todo');
  return (
    <>
      <PageHead crumb="Stock › Écriture de stock (Stock Entry — Material Issue / Transfer)" title={escR ? `Sorties de stock — escale ${state.escale}` : 'Sorties de stock'}
        sub="Un seul circuit pour toutes les sorties : panne et vols irréguliers, produits à risque de péremption renvoyés au magasin central, retour ou affectation à un vol des articles récupérés, sorties d'escale pour un complément urgent. Une sortie déclenchée par un chef d'escale est validée par le responsable du magasin ; le stock diminue à la confirmation de la sortie physique. Les articles « récupérés » sortent toujours en premier."
        actions={(escR || isResp()) && <Btn k="pri" on={() => openSortieForm()}>+ Déclencher une sortie</Btn>} />
      <VTabs v={v} cur={t} items={[['todo', 'À traiter par moi', todo.length], ['cours', 'En cours', cours.length], ['hist', 'Historique', hist.length]]} />
      <SortieTable list={t === 'todo' ? todo : t === 'cours' ? cours : hist} />
    </>
  );
}

function SortieForm({ store, kind, code }) {
  const escR = state.role === 'escale';
  const [v, bind, setV] = useForm({ store, kind: kind || SORTIE_KINDS[0], cas: SORTIE_CAS[0], flight: '', com: kind && kind.startsWith('Risque') ? 'Date de péremption proche : rapatriement au magasin central' : '' });
  const st = v.store;
  const fl = FLIGHTS.filter(f => f.date === TODAY && f.route.includes(st)).map(f => [flightLabel(f), flightLabel(f)]);
  const colsFor = x => { const c = ARTICLES.filter(a => a.active && avail(a, x) > 0).map(a => a.code); return ART_QTY(c.length ? c : activeCodes()); };
  const cols = colsFor(st);
  const [lines, setLines, read] = useLines(cols, code ? [{ code, qty: Math.max(1, avail(A(code), st)) }] : [{}]);
  const submit = () => {
    const ls = read().filter(l => l.qty > 0);
    if (!ls.length) return toast('Ajoutez au moins un article.');
    for (const l of ls) if (l.qty > avail(A(l.code), st)) return toast(`${A(l.code).name} : quantité supérieure au disponible ${st} (${avail(A(l.code), st)}).`);
    const s = { id: newId('SOR'), kind: v.kind, cas: v.kind.startsWith('Panne') ? v.cas : '', store: st, dest: v.kind.startsWith('Risque') ? 'M1' : '', flight: v.flight, comment: v.com, trigger: escR ? "Chef d'escale" : 'Alerte système (responsable du magasin)', by: me(), createdBy: meName(), date: now(), status: escR ? 'À valider' : 'À exécuter', validatedBy: escR ? '' : me(), lines: ls };
    SORTIES.unshift(s);
    NOTIFS.unshift(escR ? { to: 'M1', date: now(), text: `Sortie ${s.id} (${st}, ${v.kind}) à valider.` } : { to: st, date: now(), text: `À sortir : ${linesStr(ls).join(', ')} (${v.kind}). Confirmez la sortie physique dans « Sorties de stock ».` });
    done(`${s.id} ${escR ? 'envoyée au responsable du magasin pour validation' : `créée : l'escale ${st} est notifiée`}.`);
  };
  return (
    <>
      <Stepper steps={SORTIE_STEPS} cur={1} />
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Magasin">{escR ? <Static>{STORE(st).label}</Static>
          : <Select value={st} onChange={x => { setV(s => ({ ...s, store: x, flight: '' })); setLines(initLines(colsFor(x), [{}])); }} opts={ESCALES.map(e => [e, STORE(e).label])} />}</Field>
        <Field label="Nature"><Select {...bind('kind')} opts={SORTIE_KINDS} /></Field>
        <Field label="Cas (panne / vol irrégulier)"><Select {...bind('cas')} opts={SORTIE_CAS} /></Field>
        <Field label="Vol concerné"><Select {...bind('flight')} opts={[['', '— sans objet —'], ...fl]} /></Field>
        <Field label="Commentaire" span="sm:col-span-2"><Input {...bind('com')} /></Field>
      </div>
      <Box className="bg-slate-50 border-slate-200 text-[11px]">« Risque de péremption » : les articles partent vers le magasin central, où ils entrent « en attente de décision » (non disponibles) jusqu'à la décision du responsable.</Box>
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot><Btn k="pri" on={submit}>{escR ? 'Envoyer pour validation' : "Valider & notifier l'escale"}</Btn></Foot>
    </>
  );
}
export function openSortieForm(store, kind, code) {
  const escR = state.role === 'escale', st = store || (escR ? state.escale : ESCALES[0]);
  openModal('Déclencher une sortie de stock', escR ? "Déclenchée par le chef d'escale : validée ensuite par le responsable du magasin central." : "Déclenchée par le responsable du magasin (depuis une alerte) : l'escale confirme la sortie physique.", () => <SortieForm store={st} kind={kind} code={code} />);
}

function HoldDecision({ s }) {
  const [v, bind] = useForm({ kind: HOLD_DECISIONS[0], dest: 'PREST_ESD', num: 'DEC-2026-0', file: '', to: '', motif: '' });
  const apply = () => {
    const k = v.kind, motif = v.motif.trim();
    if (m1Frozen()) return toast(frozenMsg());
    if (['Destruction', 'Remise autorisée'].includes(k) && !v.file) return toast('Joignez la décision signée.');
    if (k === 'Remise autorisée' && !v.to.trim()) return toast('Indiquez le destinataire de la remise.');
    if (k === 'Autre' && !motif) return toast('Précisez le motif de la décision « Autre ».');
    let detail = '';
    const lines = s.lines.filter(l => l.received);
    lines.forEach(l => { const a = A(l.code); a.hold.M1 = Math.max(0, (a.hold.M1 || 0) - l.received); });
    if (k === 'Isoler (registre)') lines.forEach(l => { const a = A(l.code); a.blocked.M1 = (a.blocked.M1 || 0) + l.received; const r = { id: newId('REG'), date: TODAY, code: l.code, lot: firstLot(l.code), store: 'M1', qty: l.received, motif: `Risque de péremption (retour ${s.store})`, photo: '—', status: 'Isolé', decision: null }; REGISTRE.unshift(r); logMove(r.id, `Blocage (isolé, ${l.received} u)`, l.code, 'M1', 0); detail = 'inscrit au registre'; });
    else if (k === 'Envoyer vers un autre magasin') {
      const d = v.dest, env = { id: newId('ENV'), kind: d.startsWith('PREST') ? 'PREST' : 'ESCALE', dest: d, src: s.id, parent: '', date: now(), status: 'En transit', motif: `Décision sur ${s.id} (risque de péremption)`, sentBy: me(), lines: lines.map(l => ({ code: l.code, qty: l.received, lot: firstLot(l.code) })) };
      ENVOIS.unshift(env); env.lines.forEach(l => { takeStock(A(l.code), 'M1', l.qty); logMove(env.id, `Envoi après décision ${s.id} → ${STORE(d).short}`, l.code, 'M1', -l.qty); });
      NOTIFS.unshift({ to: d.startsWith('PREST') ? 'PREST' : d, date: now(), text: `Envoi ${env.id} en transit (articles à consommer en priorité, péremption proche).` }); detail = `envoi ${env.id} vers ${STORE(d).short}`;
    } else lines.forEach(l => { takeStock(A(l.code), 'M1', l.received); detail = k === 'Autre' ? motif : k === 'Remise autorisée' ? `à ${v.to} (${v.num})` : v.num; logMove(s.id, `Sortie M1 — ${k}${detail ? ' : ' + detail : ''}`, l.code, 'M1', -l.received); });
    s.decision = { kind: k, detail, by: me(), file: v.file }; s.status = 'Clôturée';
    done(`${s.id} : décision « ${k} » appliquée.`);
  };
  return (
    <>
      <H3>Décision du responsable (articles en attente de décision au M1)</H3>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Décision"><Select {...bind('kind')} opts={HOLD_DECISIONS} /></Field>
        <Field label="Si envoi : magasin destinataire"><Select {...bind('dest')} opts={['PREST_ESD', ...ESCALES].map(k => [k, STORE(k).label])} /></Field>
        <Field label="N° de décision signée (destruction / remise)"><Input {...bind('num')} /></Field>
        <Field label="Décision signée (fichier)"><FileInput onChange={bind('file').onChange} /></Field>
        <Field label="Destinataire (si remise)"><Input {...bind('to')} /></Field>
        <Field label="Motif (obligatoire si « Autre »)"><Input {...bind('motif')} /></Field>
      </div>
      <Actions><Btn k="pri" on={apply}>Appliquer la décision</Btn></Actions>
    </>
  );
}
export function openSortie(id) {
  const s = SORTIES.find(x => x.id === id);
  openModal(`Sortie ${s.id}`, `${s.kind}${s.cas ? ' — ' + s.cas : ''} • ${STORE(s.store).label}`, () => {
    const hold = s.status === 'En attente de décision' && isResp(), recv = s.lines.some(l => l.received != null), lotC = s.lines.some(l => l.lot !== undefined);
    return (
      <>
        <Stepper steps={SORTIE_STEPS} cur={sortieStep(s)} />
        <KV pairs={[['Statut', <Pill>{s.status}</Pill>], ['Déclenchée par', s.trigger], ['Auteur', s.by], ['Validée par', s.validatedBy || '—'], ['Vers', s.dest ? STORE(s.dest).short : '—'], ['Vol', s.flight || '—'], ['Complément urgent', s.urg || '—'], ['Récupération', s.recup || '—']]} />
        {s.comment && <Box>{s.comment}</Box>}
        <Table heads={['Article', ...(lotC ? ['Lot à sortir (péremption)'] : []), '>Quantité', `>Disponible ${STORE(s.store).short}`, '>dont récupérés', ...(recv ? ['>Reçu M1'] : [])]}
          rows={s.lines.map(l => [<ArtLabel code={l.code} />, ...(lotC ? [l.lot !== undefined ? `${l.lot || 'sans lot'}${l.rec ? ' (récupéré)' : ''} · ${frDate(lotExpiryAt(l.code, s.store, l.lot))}` : '—'] : []), fmt(l.qty), fmt(avail(A(l.code), s.store)), fmt(recovOf(A(l.code), s.store)), ...(recv ? [fmt(l.received)] : [])])} />
        {s.decision && <Box className="bg-emerald-50 border-emerald-200 text-emerald-900">Décision : <strong>{s.decision.kind}</strong>{s.decision.detail ? ' — ' + s.decision.detail : ''} ({s.decision.by})</Box>}
        {hold && <HoldDecision s={s} />}
        {s.status === 'À valider' && can('sortie_valid') && <Actions><Btn k="red" on={() => decideSortie(id, false)}>Refuser</Btn><Btn k="ok" on={() => decideSortie(id, true)}>Valider la sortie</Btn></Actions>}
        {s.status === 'À exécuter' && execBy(s) && <Actions><Btn k="pri" on={() => execSortie(id)}>Confirmer la sortie physique</Btn></Actions>}
        {s.status === 'En transit' && isMag() && <Actions><Btn k="pri" on={() => openSortieReceive(id)}>Réceptionner au magasin central</Btn></Actions>}
      </>
    );
  });
}
function decideSortie(id, ok) {
  const s = SORTIES.find(x => x.id === id);
  s.status = ok ? 'À exécuter' : 'Refusée'; s.validatedBy = me();
  NOTIFS.unshift({ to: s.store, date: now(), text: ok ? `Sortie ${s.id} validée : confirmez la sortie physique.` : `Sortie ${s.id} refusée par le magasin central.` });
  done(`${s.id} ${ok ? 'validée' : 'refusée'}.`);
}
function execSortie(id) {
  const s = SORTIES.find(x => x.id === id);
  if (m1Frozen(s.store)) return toast(frozenMsg());
  for (const l of s.lines) if (l.qty > avail(A(l.code), s.store)) return toast(`${A(l.code).name} : disponible ${s.store} insuffisant (${avail(A(l.code), s.store)}).`);
  let rec = 0;
  s.lines.forEach(l => { rec += l.lot !== undefined ? takeFromLot(A(l.code), s.store, l.lot, l.rec, l.qty) : takeStock(A(l.code), s.store, l.qty); logMove(s.id, `${s.kind}${s.dest ? ' → ' + STORE(s.dest).short + ' (en transit)' : ''}${s.flight ? ' • ' + s.flight : ''}`, l.code, s.store, -l.qty); });
  s.status = s.dest ? 'En transit' : 'Exécutée'; s.execBy = me();
  if (s.dest) NOTIFS.unshift({ to: 'M1', date: now(), text: `Sortie ${s.id} en transit de ${s.store} vers le magasin central : à réceptionner.` });
  if (s.urg) { const u = URGENTS.find(x => x.id === s.urg); if (u && !SORTIES.some(x => x.urg === u.id && x.status === 'À exécuter')) u.status = 'Servie'; }
  done(`${s.id} : sortie confirmée, stock ${STORE(s.store).short} diminué${rec ? ` (${rec} article(s) récupéré(s) sortis en premier)` : ''}.`);
}
function SortieReceive({ s }) {
  const per = s.kind.startsWith('Risque');
  const [q, setQ] = useState(() => s.lines.map(l => String(l.qty)));
  const receive = () => {
    if (m1Frozen()) return toast(frozenMsg());
    s.lines.forEach((l, i) => {
      const n = Math.max(0, +q[i] || 0), a = A(l.code); l.received = n; addStock(a, 'M1', n);
      if (per) a.hold.M1 = (a.hold.M1 || 0) + n; else (a.recov = a.recov || {}).M1 = (a.recov.M1 || 0) + n;
      logMove(s.id, per ? `Retour ${s.store} (risque de péremption) — en attente de décision` : `Retour ${s.store} — état « récupéré »`, l.code, 'M1', n);
    });
    s.status = per ? 'En attente de décision' : 'Reçue (état récupéré)';
    done(per ? `${s.id} reçue : en attente de décision du responsable (non disponible).` : `${s.id} reçue au M1 (état récupéré, sortira en premier).`);
  };
  return (
    <>
      <Table heads={['Article', '>Envoyé', 'Reçu']} rows={s.lines.map((l, i) => [<ArtLabel code={l.code} />, fmt(l.qty),
        <input type="number" min="0" value={q[i]} onChange={e => setQ(x => x.map((y, j) => j === i ? e.target.value : y))} className="w-24 text-right frappe-input px-2 py-1 font-semibold" />])} />
      <Foot><Btn k="pri" on={receive}>Valider la réception</Btn></Foot>
    </>
  );
}
function openSortieReceive(id) {
  const s = SORTIES.find(x => x.id === id), per = s.kind.startsWith('Risque');
  openModal(`Réception au magasin central — ${s.id}`, per ? "Les articles entrent au M1 « en attente de décision » : non disponibles jusqu'à la décision du responsable." : "Les articles récupérés entrent au M1 avec l'état « récupéré » : ils sortiront en premier.", () => <SortieReceive s={s} />);
}
