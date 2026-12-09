// v5 — Compléments urgents multi-sources : demandés par l'escale, validés par le magasin central qui choisit les sources.
import { useState } from 'react';
import { state, openModal, toast, done, tabOf } from '../store';
import { TODAY, TOMORROW, ESCALES, FLIGHTS, ARTICLES, NOTIFS, URGENTS, URG_ALLOW, ENVOIS, SORTIES, FL, orig, rotLegs, rotRoute } from '../data/db';
import { A, STORE, fmt, sum, avail, me, meName, can, now, newId, logMove, m1Frozen, frozenMsg, flightLabel, isPast, laPropose, takeFromLot, lotExpiryAt, frDate } from '../lib/helpers';
import { LotTable, LotTot, lotPicks, pickedQty } from '../components/lots';
import { downloadCsv } from '../lib/files';
import { PageHead, Table, Btn, Mini, Pill, Mono, ArtLabel, LinesTxt, KV, VTabs, Field, Input, Select, Foot, Actions, H3, Box, LineEditor, useLines, useForm, ART_QTY } from '../components/ui';
import { SortieTable } from './sorties';

// Sources : M1 et prestataire (TNR) en priorité ; escales de la rotation seulement si TNR est insuffisant ou si la rotation ne part pas de TNR
const urgEscales = f => [...new Set(rotLegs(f).filter(l => l.leg <= f.leg).map(orig))].filter(x => ESCALES.includes(x));
const urgSources = f => ['M1', 'PREST_ESD', ...urgEscales(f)];
// vol au départ d'une escale : l'appareil a déjà quitté TNR, les escales de la rotation sont prioritaires
const escFirst = f => orig(f) !== 'TNR';
const escAllowed = (f, l) => escFirst(f) || avail(A(l.code), 'M1') + avail(A(l.code), 'PREST_ESD') < l.qty;
const srcTxt = l => l.src ? Object.entries(l.src).filter(([, q]) => q).map(([k, q]) => `${STORE(k).short} ${q}`).join(' + ') : '—';

export function Urgences() {
  const v = 'urgences', esc0 = state.role === 'escale';
  const list = URGENTS.filter(u => !esc0 || u.escale === state.escale);
  const pend = list.filter(u => u.status === 'En attente'), cours = list.filter(u => /confirmer/.test(u.status)), hist = list.filter(u => !pend.includes(u) && !cours.includes(u));
  const t = tabOf(v, 'pend'), val = can('urg_valid');
  return (
    <>
      <PageHead crumb="Prestations à bord › Complément urgent" title={esc0 ? `Compléments urgents — escale ${state.escale}` : 'Compléments urgents'}
        sub="Demandé par le chef d'escale du vol concerné. Une escale ne sort jamais seule : le magasin central (responsable du magasin ou responsable des dotations PAB) valide le besoin et choisit les sources ligne par ligne — vol au départ de TNR : M1 et prestataire d'abord, escales de la rotation seulement si TNR est insuffisant ; vol au départ d'une escale : escales de la rotation en priorité. Une escale source reçoit une notification « à sortir » ; son stock diminue à sa confirmation."
        actions={<><Btn on={exportUrgents}>Exporter</Btn>{esc0 && <Btn k="red" on={() => openUrgentForm()}>+ Demande de complément urgent</Btn>}</>} />
      <VTabs v={v} cur={t} items={[['pend', 'À valider', pend.length], ['cours', 'Sorties escales à confirmer', cours.length], ['hist', 'Historique', hist.length]]} />
      <Table heads={['N°', 'Escale', 'Vol', 'Heure', 'Motif', 'Articles', 'Sources retenues', 'Statut', '']} empty="Aucun complément urgent."
        rows={(t === 'pend' ? pend : t === 'cours' ? cours : hist).map(u => ({ on: () => openUrgent(u.id), c: [<Mono>{u.id}</Mono>, u.escale, u.flight, u.time, u.motif, <LinesTxt lines={u.lines} />, u.lines.map((l, i) => <div key={i}>{srcTxt(l)}</div>), <Pill>{u.status}</Pill>,
          val && u.status === 'En attente' ? <Mini on={() => openUrgent(u.id)}>Valider & choisir les sources</Mini> : ''] }))} />
    </>
  );
}
function exportUrgents() {
  const rows = [['N°', 'Escale', 'Vol', 'Heure', 'Motif', 'Article', 'Quantité', 'Sources', 'Statut']];
  URGENTS.filter(u => state.role !== 'escale' || u.escale === state.escale).forEach(u => u.lines.forEach(l => rows.push([u.id, u.escale, u.flight, u.time, u.motif, A(l.code).name, l.qty, srcTxt(l), u.status])));
  downloadCsv('complements_urgents.csv', rows);
}

function UrgentForm({ fl, pick }) {
  const cols = ART_QTY(ARTICLES.filter(a => a.active && !a.reuse).map(a => a.code));
  const [v, bind] = useForm({ vol: pick || fl[0][0], motif: 'Surbooking' });
  const [lines, setLines, read] = useLines(cols, [{}]);
  const submit = () => {
    const ls = read().filter(l => l.qty > 0), f = FL(v.vol);
    if (!ls.length) return toast('Ajoutez au moins un article.');
    const u = { id: newId('URG'), escale: state.escale, flight: flightLabel(f), flightId: f.id, date: f.date, time: '14:30', by: me(), motif: v.motif, status: 'En attente', lines: ls };
    URGENTS.unshift(u);
    ['M1', 'PAB'].forEach(to => NOTIFS.unshift({ to, date: now(), text: `Complément urgent ${u.id} (${u.escale}, vol ${u.flight}) à valider : choisir les sources.` }));
    done(`${u.id} transmis au magasin central.`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Vol concerné (au départ de votre escale)"><Select {...bind('vol')} opts={fl} /></Field>
        <Field label="Motif"><Select {...bind('motif')} opts={['Surbooking', 'Ajout de passagers dernière minute', 'Retard / correspondance', "Changement d'appareil", 'Autre']} /></Field>
      </div>
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot><Btn k="red" on={submit}>Transmettre au magasin central</Btn></Foot>
    </>
  );
}
export function openUrgentForm(fid) {
  const e = state.escale;
  const fl = FLIGHTS.filter(f => orig(f) === e && !isPast(f) && [TODAY, TOMORROW].includes(f.date)).map(f => [f.id, flightLabel(f)]);
  if (!fl.length) return toast(`Aucun vol à venir au départ de ${e}.`);
  openModal(`Demande de complément urgent — escale ${e}`, "Transmise au magasin central (responsable du magasin / responsable des dotations PAB), qui valide et choisit les sources. Aucune sortie n'est faite par l'escale à ce stade.", () => <UrgentForm fl={fl} pick={fid} />);
}

// Répartition proposée : ordre de priorité des sources, escales fermées si TNR suffit
function proposeSplit(f, l, srcs) {
  const okE = escAllowed(f, l), order = !escFirst(f) ? srcs : [...srcs.filter(x => ESCALES.includes(x)), 'PREST_ESD', 'M1'];
  let left = l.qty; const prop = {};
  order.forEach(k => { if (ESCALES.includes(k) && !okE) return prop[k] = 0; const q = Math.min(left, Math.max(0, avail(A(l.code), k))); prop[k] = q; left -= q; });
  return prop;
}
function UrgentDecision({ id }) {
  const u = URGENTS.find(x => x.id === id), f = FL(u.flightId), srcs = urgSources(f);
  // par ligne et par source : { clé de lot: quantité prise }
  const [split, setSplit] = useState(() => u.lines.map(l => { const p = proposeSplit(f, l, srcs); return Object.fromEntries(srcs.map(k => [k, laPropose(A(l.code), k, p[k] || 0)])); }));
  const [v, bind] = useForm({ hors: 'Non', accord: '' });
  const setS = (i, k, x) => setSplit(s => s.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const decide = ok => {
    if (!ok) { u.status = 'Refusée'; u.validatedBy = me(); NOTIFS.unshift({ to: u.escale, date: now(), text: `Complément urgent ${u.id} refusé.` }); return done(`${u.id} refusé.`); }
    if (v.hors === 'Oui' && !v.accord.trim()) return toast("Ouverture hors horaires : l'accord préalable du responsable des prestations à bord est requis.");
    const sp = [];
    for (const [i, l] of u.lines.entries()) {
      const picks = [];
      for (const k of srcs) { if (ESCALES.includes(k) && !escAllowed(f, l)) continue; const r = lotPicks(l.code, k, split[i][k]); if (r.err) return toast(r.err); picks.push(...r.picks); }
      sp.push({ l, picks, src: Object.fromEntries(srcs.map(k => [k, sum(picks.filter(p => p.src === k), p => p.qty)])) });
    }
    for (const { l, src } of sp) {
      const a = A(l.code), tot = sum(Object.values(src), q => q);
      if (tot !== l.qty) return toast(`${a.name} : la somme des sources (${tot}) doit égaler la quantité demandée (${l.qty}).`);
      for (const k of srcs) if (src[k] > avail(a, k)) return toast(`${a.name} : stock ${STORE(k).short} insuffisant (${avail(a, k)}).`);
      if (src.M1 && m1Frozen()) return toast(frozenMsg());
    }
    u.validatedBy = me(); u.hors = v.hors === 'Oui' ? `Oui — accord ${v.accord}` : 'Non';
    const tnr = orig(f) === 'TNR';
    sp.forEach(({ l, src, picks }) => { l.src = src; l.lots = picks.map(p => ({ src: p.src, lot: p.lot, rec: p.rec, qty: p.qty })); const k = `${u.date}|${l.code}`; if (tnr) URG_ALLOW[k] = (URG_ALLOW[k] || 0) + src.M1 + src.PREST_ESD; });
    // vol au départ de TNR : la part ESD est chargée par le prestataire, la part M1 est transférée à l'ESD
    // vol au départ d'une escale : les parts M1 et ESD partent ensemble vers l'escale par le premier vol disponible
    const m1 = sp.flatMap(x => x.picks.filter(p => p.src === 'M1' || (!tnr && p.src === 'PREST_ESD')).map(p => ({ code: x.l.code, qty: p.qty, lot: p.lot, exp: lotExpiryAt(x.l.code, p.src, p.lot), ...(p.rec ? { rec: true } : {}), from: p.src })));
    let msg = `${u.id} validé.`;
    if (m1.length) {
      const env = { id: newId('ENV'), kind: tnr ? 'PREST' : 'ESCALE', dest: tnr ? 'PREST_ESD' : orig(f), src: u.id, parent: '', date: now(), status: 'En transit', motif: `Complément urgent ${u.id}`, sentBy: me(), flight: tnr ? '' : 'Premier vol disponible vers ' + orig(f), lines: m1 };
      ENVOIS.unshift(env);
      m1.forEach(g => { const a = A(g.code); takeFromLot(a, g.from, g.lot, g.rec, g.qty); logMove(env.id, `Complément urgent → ${STORE(env.dest).short} (en transit)`, g.code, g.from, -g.qty); });
      NOTIFS.unshift({ to: tnr ? 'PREST' : env.dest, date: now(), text: `Envoi urgent ${env.id} en transit (${u.id}).` });
      msg += ` Envoi ${env.id} en transit vers ${STORE(env.dest).short}.`;
    }
    const escs = srcs.filter(k => ESCALES.includes(k) && sp.some(x => x.src[k]));
    escs.forEach(k => {
      const s = { id: newId('SOR'), kind: 'Complément urgent (source escale)', store: k, urg: u.id, flight: u.flight, trigger: `Validation ${me()}`, by: me(), createdBy: meName(), date: now(), status: 'À exécuter', validatedBy: me(), lines: sp.flatMap(x => x.picks.filter(p => p.src === k).map(p => ({ code: x.l.code, qty: p.qty, lot: p.lot, ...(p.rec ? { rec: true } : {}) }))) };
      SORTIES.unshift(s);
      NOTIFS.unshift({ to: k, date: now(), text: `À sortir : ${s.lines.map(l => `${l.qty} × ${A(l.code).name} (lot ${l.lot || 'sans lot'})`).join(', ')} pour le complément urgent ${u.id} (vol ${u.flight}). Confirmez la sortie dans « Sorties de stock » : votre stock diminue à la confirmation.` });
    });
    u.status = escs.length ? 'Validée — sorties escales à confirmer' : 'Servie';
    if (escs.length) msg += ` Notification « à sortir » envoyée à ${escs.join(', ')}.`;
    NOTIFS.unshift({ to: u.escale, date: now(), text: `Complément urgent ${u.id} validé (${u.lines.map(srcTxt).join(' ; ')}).` });
    done(msg);
  };
  return (
    <>
      <Box>Répartition proposée automatiquement (modifiable) : {!escFirst(f) ? 'vol au départ de TNR : magasin du prestataire puis M1 ; les escales de la rotation ne sont ouvertes que si TNR ne suffit pas.' : `vol au départ de ${orig(f)} : l'appareil a déjà quitté TNR, les escales de la rotation sont proposées en priorité, puis prestataire et M1 (envoi par le premier vol disponible).`} Pour chaque source, choisissez le lot (sa péremption est affichée) et la quantité prise dans ce lot. Une escale source doit confirmer la sortie du lot indiqué ; son stock ne diminue qu'à ce moment.</Box>
      {u.lines.map((l, i) => { const a = A(l.code), okE = escAllowed(f, l), on = k => !ESCALES.includes(k) || okE; return (
        <div key={i} className="p-3 rounded-lg border border-slate-200 bg-white space-y-2">
          <div className="flex flex-wrap items-center gap-3"><ArtLabel code={l.code} /><span className="text-[11px] text-slate-500">Demandé : <strong>{fmt(l.qty)}</strong> {a.unit}</span><span className="ml-auto"><LotTot v={sum(srcs.filter(on), k => pickedQty(split[i][k]))} want={l.qty} label="Réparti" /></span></div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">{srcs.map(k => (
            <div key={k} className="p-2 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
              <div className="flex flex-wrap items-center gap-2"><strong>{STORE(k).short}</strong><span className="text-[10px] text-slate-500">disponible {fmt(avail(a, k))}</span>{ESCALES.includes(k) && okE && <span className="text-[10px] text-slate-500">— sortie à confirmer par l'escale</span>}{on(k) && <span className="ml-auto"><LotTot v={pickedQty(split[i][k])} label="Pris" /></span>}</div>
              {on(k) ? <LotTable code={l.code} store={k} value={split[i][k]} onChange={x => setS(i, k, x)} /> : <div className="text-[10px] text-slate-400">Non autorisé : TNR suffit pour cet article.</div>}
            </div>))}</div>
        </div>); })}
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Ouverture du magasin hors horaires ?"><Select {...bind('hors')} opts={['Non', 'Oui']} /></Field>
        <Field label="Si oui : accord préalable du responsable des prestations à bord (nom)"><Input {...bind('accord')} /></Field>
      </div>
      <Actions><Btn k="red" on={() => decide(false)}>Refuser</Btn><Btn k="ok" on={() => decide(true)}>Valider le besoin, les sources & les lots</Btn></Actions>
    </>
  );
}
export function openUrgent(id) {
  const u = URGENTS.find(x => x.id === id), f = FL(u.flightId), val = can('urg_valid') && u.status === 'En attente';
  const head = <KV pairs={[['Escale', u.escale], ['Vol', u.flight], ['Rotation', f ? rotRoute(f) : '—'], ['Statut', <Pill>{u.status}</Pill>], ['Émetteur', u.by], ['Motif', u.motif], ['Validé par', u.validatedBy || '—'], ['Hors horaires', u.hors || '—']]} />;
  if (!val) return openModal(`Complément urgent ${u.id}`, `${u.escale} • ${u.flight}`, () => {
    const sor = SORTIES.filter(s => s.urg === u.id);
    return (
      <>
        {head}
        <Table heads={['Article', '>Demandé', 'Sources retenues', 'Lots pris (péremption)']} rows={u.lines.map(l => [<ArtLabel code={l.code} />, fmt(l.qty), srcTxt(l), l.lots && l.lots.length ? l.lots.map((p, j) => <div key={j}>{STORE(p.src).short} · {p.lot || 'sans lot'}{p.rec ? ' (récupéré)' : ''} · {frDate(lotExpiryAt(l.code, p.src, p.lot))} · {fmt(p.qty)}</div>) : '—'])} />
        {sor.length > 0 && <><H3>Sorties demandées aux escales</H3><SortieTable list={sor} /></>}
      </>
    );
  });
  openModal(`Complément urgent ${u.id} — validation, sources & lots`, `${u.escale} • ${u.flight}`, () => <>{head}<UrgentDecision id={id} /></>);
}
