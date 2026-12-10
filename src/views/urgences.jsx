// v6.0 — COMPLÉMENT URGENT = RAPPORT DE CONSOMMATION DU STOCK « DOT KK » DE L'ESCALE
// Pendant un imprévu (retard, panne, vol annulé, changement d'appareil), l'escale sert ses passagers en attente avec son stock DOT KK.
// Le chef d'escale déclare ce qui a été consommé ; son stock diminue à la validation. Le ravitaillement passe par une demande de dotation.
import { state, openModal, toast, done, tabOf, closeModal, refresh } from '../store';
import { TODAY, TOMORROW, WEEK, FLIGHTS, ARTICLES, NOTIFS, URGENTS, LAST_COUNT, FL, orig } from '../data/db';
import { A, fmt, avail, me, meName, nowT, newId, takeStock, logMove, flightLabel, isTNR, escLots, escMin } from '../lib/helpers';
import { downloadCsv } from '../lib/files';
import { PageHead, Table, Btn, Pill, Mono, ArtLabel, LinesTxt, KV, VTabs, Field, Input, Select, Foot, Actions, LineEditor, useLines, useForm, ART_QTY } from '../components/ui';
import { openDemEscForm } from './envois';

const URG_CAUSES = ['Retard de vol', 'Panne', 'Vol annulé', "Changement d'appareil"];
const dotkkCodes = e => ARTICLES.filter(a => a.active && !a.reuse && (a.stocks[e] || 0) > 0).map(a => a.code);

export function Urgences() {
  const v = 'urgences', esc0 = state.role === 'escale';
  const list = URGENTS.filter(u => !esc0 || u.escale === state.escale);
  const draft = list.filter(u => u.status === 'Brouillon'), val = list.filter(u => u.status !== 'Brouillon');
  const t = tabOf(v, esc0 && draft.length ? 'draft' : 'val');
  return (
    <>
      <PageHead crumb="Prestations à bord › Complément urgent (DOT KK)" title={esc0 ? `Compléments urgents — escale ${state.escale}` : 'Compléments urgents (consommation DOT KK des escales)'}
        sub="Le stock de l'escale (DOT KK) sert les passagers en attente pendant un imprévu : retard de vol, panne, vol annulé, changement d'appareil. Le chef d'escale déclare ce qui a été consommé, pour quel vol et quelle cause : son stock diminue quand il valide le rapport. Il demande ensuite le ravitaillement par une demande de dotation (proposée automatiquement)."
        actions={<><Btn on={exportUrgents}>Exporter</Btn>{esc0 && !isTNR() && <Btn k="red" on={() => openUrgentForm()}>+ Rapport de complément urgent</Btn>}</>} />
      <VTabs v={v} cur={t} items={[['draft', 'Brouillons', draft.length], ['val', 'Validés', val.length]]} />
      <Table heads={['N°', 'Escale', 'Vol', 'Cause', '>Attente', '>Passagers servis', 'Articles consommés', 'Ravitaillement', 'Statut']} empty="Aucun rapport."
        rows={(t === 'draft' ? draft : val).map(u => ({ on: () => openUrgent(u.id), c: [<Mono>{u.id}</Mono>, u.escale, u.flight, u.motif, u.wait ? `${u.wait} min` : '—', fmt(u.pax || 0), <LinesTxt lines={u.lines} />, u.dem ? <Mono>{u.dem}</Mono> : '—', <Pill>{u.status}</Pill>] }))} />
    </>
  );
}
function exportUrgents() {
  const rows = [['N°', 'Escale', 'Vol', 'Attente', 'Cause', 'Article', 'Quantité', 'Lot', 'Statut']];
  URGENTS.filter(u => state.role !== 'escale' || u.escale === state.escale).forEach(u => u.lines.forEach(l => rows.push([u.id, u.escale, u.flight, u.wait ? u.wait + ' min' : '', u.motif, A(l.code).name, l.qty, l.lot || '', u.status])));
  downloadCsv('complements_urgents.csv', rows);
}

function UrgentForm({ fl, fid, ed }) {
  const e = state.escale, codes = dotkkCodes(e), cols = ART_QTY(codes);
  const [v, bind] = useForm({ vol: ed ? ed.flightId : fid || fl[0][0], motif: ed ? ed.motif : URG_CAUSES[0], wait: ed ? ed.wait : 120, pax: ed ? ed.pax : 40 });
  const [lines, setLines, read] = useLines(cols, ed ? ed.lines.map(l => ({ ...l })) : [{}]);
  const submit = validate => {
    const ls = read().filter(l => l.qty > 0), f = FL(v.vol);
    if (!ls.length) return toast('Ajoutez au moins un article consommé.');
    const tot = {}; ls.forEach(l => tot[l.code] = (tot[l.code] || 0) + l.qty);
    if (validate) for (const [c, q] of Object.entries(tot)) if (q > avail(A(c), e)) return toast(`${A(c).name} : ${q} déclaré(s), ${avail(A(c), e)} disponible(s) à ${e}.`);
    const data = { escale: e, flight: flightLabel(f), flightId: f.id, date: f.date, motif: v.motif, wait: +v.wait || 0, pax: +v.pax || 0, lines: Object.entries(tot).map(([code, qty]) => ({ code, qty })) };
    let u = ed;
    if (u) Object.assign(u, data); else { u = { id: newId('URG'), time: state.clock || '14:30', by: me(), createdBy: meName(), status: 'Brouillon', ...data }; URGENTS.unshift(u); }
    if (!validate) return done(`${u.id} enregistré en brouillon.`);
    validateUrgent(u.id);
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Vol concerné (au départ de votre escale)"><Select {...bind('vol')} opts={fl} /></Field>
        <Field label="Cause"><Select {...bind('motif')} opts={URG_CAUSES} /></Field>
        <Field label="Durée d'attente des passagers (min)"><Input type="number" {...bind('wait')} /></Field>
        <Field label="Passagers servis"><Input type="number" {...bind('pax')} /></Field>
      </div>
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <div className="text-[11px] text-slate-500">Disponible à {e} : {codes.map(c => `${A(c).name} ${fmt(avail(A(c), e))}`).join(' • ') || 'aucun article'}</div>
      <Foot><Btn on={() => submit(false)}>Enregistrer en brouillon</Btn><Btn k="red" on={() => submit(true)}>Valider : stock de l'escale diminué</Btn></Foot>
    </>
  );
}
export function openUrgentForm(fid, editId) {
  const e = state.escale, ed = editId ? URGENTS.find(x => x.id === editId) : null;
  const fl = [WEEK[WEEK.indexOf(TODAY) - 1], TODAY, TOMORROW].filter(Boolean).flatMap(d => FLIGHTS.filter(f => orig(f) === e && f.date === d).sort((x, y) => x.dep.localeCompare(y.dep))).map(f => [f.id, flightLabel(f)]);
  if (!fl.length) return toast(`Aucun vol au départ de ${e}.`);
  openModal(ed ? `Modifier ${ed.id}` : `Rapport de complément urgent — escale ${e}`, "Articles du stock DOT KK de l'escale consommés pendant l'imprévu. Enregistrez en brouillon ou validez : à la validation, le stock de l'escale diminue (récupérés d'abord, puis péremption la plus proche).",
    () => <UrgentForm key={editId || 'new'} fl={fl} fid={fid} ed={ed} />);
}
function validateUrgent(id) {
  const u = URGENTS.find(x => x.id === id), e = u.escale;
  for (const l of u.lines) if (l.qty > avail(A(l.code), e)) return toast(`${A(l.code).name} : ${avail(A(l.code), e)} disponible(s) à ${e}.`);
  u.lines.forEach(l => { const a = A(l.code), lot = escLots(a, e)[0]; l.lot = lot ? lot.lot : ''; takeStock(a, e, l.qty); logMove(u.id, `Complément urgent DOT KK (${u.motif}, ${u.flight.split(' (')[0]})`, l.code, e, -l.qty); });
  u.status = 'Validé'; u.validatedBy = me(); u.validatedAt = nowT(); LAST_COUNT[e] = `${TODAY} (complément urgent ${u.id})`;
  ['M1', 'PAB'].forEach(to => NOTIFS.unshift({ to, date: nowT(), text: `Complément urgent ${u.id} — ${e}, vol ${u.flight.split(' (')[0]} (${u.motif}, attente ${u.wait} min) : ${u.lines.map(l => `${l.qty} × ${A(l.code).name}`).join(', ')} consommés sur le stock DOT KK.` }));
  closeModal(); refresh();
  // ravitaillement : demande de dotation proposée, préremplie avec les quantités consommées
  openModal(`${u.id} validé — ravitaillement`, `Le stock DOT KK de ${e} a diminué. Proposez le ravitaillement au magasin central : la demande de dotation est préremplie avec les quantités consommées.`, () => (
    <>
      <Table heads={['Article', '>Consommé', `>Disponible ${e}`, '>Seuil']} rows={u.lines.map(l => { const a = A(l.code); return [<ArtLabel code={l.code} />, fmt(l.qty), fmt(avail(a, e)), fmt(escMin(a, e))]; })} />
      <Actions><Btn on={closeModal}>Plus tard</Btn><Btn k="pri" on={() => openDemEscForm(false, '', u.id)}>Créer la demande de dotation</Btn></Actions>
    </>
  ));
}
export function openUrgent(id) {
  const u = URGENTS.find(x => x.id === id);
  openModal(`Complément urgent ${u.id}`, `${u.escale} • ${u.flight}`, () => {
    const mine = state.role === 'escale' && state.escale === u.escale;
    return (
      <>
        <KV pairs={[['Statut', <Pill>{u.status}</Pill>], ['Cause', u.motif], ["Durée d'attente", u.wait ? `${u.wait} min` : '—'], ['Passagers servis', fmt(u.pax || 0)], ['Déclaré par', u.by], ['Validé le', u.validatedAt || '—'], ['Demande de ravitaillement', u.dem ? <Mono>{u.dem}</Mono> : '—']]} />
        <Table heads={['Article', '>Consommé', 'Lot sorti']} rows={u.lines.map(l => [<ArtLabel code={l.code} />, fmt(l.qty), l.lot || '—'])} />
        <Actions>
          {mine && u.status === 'Brouillon' && <><Btn k="red" on={() => { URGENTS.splice(URGENTS.findIndex(x => x.id === id), 1); done('Brouillon supprimé.'); }}>Supprimer</Btn><Btn on={() => openUrgentForm('', id)}>Modifier</Btn><Btn k="red" on={() => validateUrgent(id)}>Valider : stock diminué</Btn></>}
          {mine && u.status === 'Validé' && !u.dem && <Btn k="pri" on={() => openDemEscForm(false, '', u.id)}>Créer la demande de ravitaillement</Btn>}
        </Actions>
      </>
    );
  });
}
