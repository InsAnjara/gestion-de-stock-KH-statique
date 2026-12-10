// Vols : rotations, préparation H-1h30 et prévisionnel J-1 (v6.0, voir ./dotation), estimations, situation prévue en fin de journée.
import { useState } from 'react';
import { state, openModal, toast, refresh } from '../store';
import {
  TODAY, TOMORROW, WEEK, DAY_NAMES, FLIGHTS, ETATS, ARTICLES, ENVOIS, SORTIES, REQ_PREST, DEM_ESC, BCS, NOTIFS,
  FL, dest, rotLegs, rotRoute, loadFlight, forcedPlage, legDur, svcOf, dotDetail
} from '../data/db';
import { A, fmt, sum, avail, isResp, parseFr, now, dotationFor, qtyIn, estimate, used, allow, transitTo, bcOut } from '../lib/helpers';
import { PageHead, Table, Btn, Mini, Pill, Mono, ArtLabel, KV, Tabs, Box, Danger, Actions, H3, INP } from '../components/ui';
import { openReqPrestForm } from './envois';
import { DOT_ST, ClockBar, VolsH2, VolsJ1, openPrep, openProgChange, canProgChange, genJ1, regenAll, DotCycle, dotLog, sumLines, okLines } from './dotation';

const dayTabs = WEEK.map((w, i) => [w, `${DAY_NAMES[i]} ${w.slice(0, 5)}`]);
export function Vols() {
  const pab = state.role === 'pab_dot', items = [['programme', 'Rotations'], ['h2', `Préparation H-1h30 du ${TODAY.slice(0, 5)}`], ['j1', 'Prévisionnel J-1'], ['estimation', 'Estimation jour / semaine']];
  const t = items.some(i => i[0] === state.volTab) ? state.volTab : 'programme';
  return (
    <>
      <PageHead crumb="Prestations à bord › Vol · Rotation · Dotation" title="Rotations & dotations des vols"
        sub="Programme reçu de l'API vols ; les rotations sont reconstituées par appareil, lieu et heure. La veille, le service PAB génère le prévisionnel J-1. Une heure trente avant chaque départ, le système génère la dotation de la rotation et alerte le prestataire ; il prépare d'abord les chariots et armoires (plomb plastique posé sur chacun), puis le reste, et place la dotation en zone de préparation (figée). Après un changement de programme reçu de l'API, le service PAB appuie sur « Regénérer les dotations des vols » : une dotation figée ne change que si son propre vol a changé. Le stock prestataire diminue au départ."
        actions={<>{pab && <><Btn on={() => genJ1(TOMORROW)}>Générer le prévisionnel J-1 du {TOMORROW.slice(0, 5)}</Btn><Btn on={() => openProgChange()}>Simuler un changement de programme (API)</Btn><Btn k={state.regenPending ? 'red' : 'sec'} on={regenAll}>Regénérer les dotations des vols{state.regenPending ? ' •' : ''}</Btn></>}{(isResp() || pab) && <Btn k="pri" on={() => openDayPreview('PREST_ESD')}>Situation prévue en fin de journée</Btn>}</>} />
      <ClockBar />
      <Tabs items={items} active={t} onPick={k => { state.volTab = k; refresh(); }} />
      {t === 'programme' ? <VolsProgramme /> : t === 'h2' ? <VolsH2 /> : t === 'j1' ? <VolsJ1 /> : <VolsEstimation />}
    </>
  );
}
const flightStatus = f => f.cancelled ? 'Annulé' : f.load ? (f.dot ? f.dot.status : 'Prévue') : dest(f) === 'TNR' ? 'Retour → récupération' : 'Étape (escale)';
function VolsProgramme() {
  const d = state.volDate;
  const list = FLIGHTS.filter(f => f.date === d).sort((x, y) => loadFlight(x).dep.localeCompare(loadFlight(y).dep) || x.reg.localeCompare(y.reg) || x.leg - y.leg);
  return (
    <>
      <div className="frappe-card p-3 flex flex-wrap items-center gap-2 text-xs"><Tabs items={dayTabs} active={d} onPick={k => { state.volDate = k; refresh(); }} /></div>
      <Table heads={['Rotation (appareil)', 'Étape', 'Vol', 'Trajet', 'Départ', 'Type', 'Plage', '>Temps de vol', 'Dotation', 'Statut', '']}
        rows={list.map(f => {
          const L = loadFlight(f), dot = dotationFor(f), sv = f.load ? svcOf(f) : null;
          const dcell = f.cancelled ? <span className="text-red-600">annulée</span> : f.load ? <>{dot.length} articles • {rotLegs(f).length} étape(s){f.changed && <> • <span className="text-amber-700 font-semibold">programme modifié</span></>}</> : L.load ? <span className="text-slate-500">incluse dans {L.num} (TNR)</span> : <span className="text-amber-700">rotation ne partant pas de TNR</span>;
          return { on: () => openFlight(f.id), cls: f.leg === 1 ? 'border-t-2 border-slate-200' : '', c: [f.leg === 1 ? <><strong>{rotRoute(f)}</strong><div className="text-[10px] text-slate-500">{f.reg} • {f.ac}</div></> : '', `${f.leg}/${rotLegs(f).length}`, <Mono>{f.num}</Mono>, f.route, f.dep, f.type, <>{f.service}{forcedPlage(f) && <span className="text-[10px] text-slate-500"> (forcé)</span>}</>, `${legDur(f)} min`,
            sv ? <><strong>{sv.type.short}{sv.add ? ' + additif' : ''}</strong><div className="text-[11px]">{dcell}</div></> : dcell, <Pill>{flightStatus(f)}</Pill>,
            state.role === 'prestataire' && f.load && f.dot && [DOT_ST.H2, DOT_ST.MOD].includes(f.dot.status) && !f.cancelled ? <Mini on={() => openPrep(f.id)}>Préparer</Mini>
              : canProgChange(f) ? <Mini on={() => openProgChange(f.id)}>Changer le programme</Mini> : ''] };
        })} />
    </>
  );
}
// Lignes « selon commande / selon nb PEQ » : la valeur de la fiche est une référence, ajustée vol par vol au J-1
function FlightDot({ f }) {
  const D = dotDetail(f), sv = D.s, editAdj = state.role === 'pab_dot' && !f.cancelled && (!f.dot || f.dot.status === DOT_ST.J1) && [TODAY, TOMORROW].includes(f.date);
  const [adj, setAdj] = useState(() => Object.fromEntries(D.lines.filter(x => A(x.code).cmd).map(x => [x.code, x.adj ?? ''])));
  const saveAdj = () => {
    f.adj = f.adj || {};
    Object.entries(adj).forEach(([c, v]) => { v = String(v).trim(); if (v === '') delete f.adj[c]; else f.adj[c] = Math.max(0, parseInt(v) || 0); });
    if (f.dot && f.dot.j1) { f.dot.j1.lines = dotationFor(f); dotLog(f, 'Ajustement J-1 des lignes « selon commande »'); }
    NOTIFS.unshift({ to: 'PREST', date: now(), text: `Dotation ${f.num} du ${f.date} : lignes « selon commande » ajustées.` });
    refresh(); toast('Ajustements J-1 enregistrés : le prévisionnel du vol est recalculé.');
  };
  return (
    <>
      <H3>Type de service : {sv.type.short}{sv.add ? ' + additif multitronçon' : ''}</H3>
      <Table heads={['Étape', 'Vol', 'Trajet', 'Départ', 'Plage', '>Temps de vol']} rows={sv.deps.map((x, i) => [i + 1, <Mono>{x.f.num}</Mono>, <>{x.f.route}{x.f.changed && <span className="text-[10px] text-amber-700"> modifié</span>}</>, x.f.dep, `${x.plage}${x.forced ? ' (forcée)' : ''}`, `${legDur(x.f)} min`])} />
      <ul className="list-disc pl-5 text-[11px] text-slate-600">{sv.why.map((w, i) => <li key={i}>{w}</li>)}{D.crewOnly && <li>Type de vol « {f.type} » : articles passagers (PAX) non chargés.</li>}</ul>
      <H3>Quantités à préparer (impact sur la préparation)</H3>
      <Table heads={['Article', `>Colonne ${sv.type.short}`, '>Additif', '>Règle', '>Ajusté J-1', '>Total à préparer']} empty={f.cancelled ? 'Vol annulé.' : 'Aucune ligne.'}
        rows={D.lines.map(x => [<><ArtLabel code={x.code} />{A(x.code).cmd && <span className="text-[10px] text-slate-500"> selon commande</span>}</>, fmt(x.base), x.add ? `+${fmt(x.add)}` : x.kio ? `+${x.kio} (Kiosé)` : '—', x.rule ? <span title={x.rule.note || ''}>{fmt(x.rule.qty)}</span> : '—',
          editAdj && A(x.code).cmd ? <input type="number" min="0" value={adj[x.code]} placeholder={x.base + x.add} onChange={e => setAdj(s => ({ ...s, [x.code]: e.target.value }))} className={`${INP} w-20 text-right`} /> : x.adj != null ? fmt(x.adj) : '—', <strong>{fmt(x.total)}</strong>])} />
      <DotCycle f={f} />
      <Actions>
        {editAdj && D.lines.some(x => A(x.code).cmd) && <Btn on={saveAdj}>Enregistrer les ajustements J-1</Btn>}
        {canProgChange(f) && <Btn k="red" on={() => openProgChange(f.id)}>Changement de programme (API)</Btn>}
        {f.dot && f.dot.lines.length > 0 && f.dot.lines[0].lot !== '—' && <Btn k="pri" on={() => openPrep(f.id)}>Voir la dotation (lots)</Btn>}
      </Actions>
    </>
  );
}
export function openFlight(id) {
  const f = FL(id), L = loadFlight(f);
  if (!f.load) return openModal(`Vol ${f.num} — ${f.route}`, `${f.date} • départ ${f.dep} • ${f.ac} ${f.reg} • ${f.type} • plage ${f.service}`, () => (
    <>
      <KV pairs={[['Rotation', rotRoute(f)], ['Étape', `${f.leg} / ${rotLegs(f).length}`], ['Plage du départ', `${f.service}${forcedPlage(f) ? ' (forcée)' : ''}`], ['Temps de vol', `${legDur(f)} min`], ['Statut', <Pill>{flightStatus(f)}</Pill>]]} />
      <Box>{L.load ? `Cette étape est couverte par la dotation de la rotation, chargée une seule fois à TNR sur le vol ${L.num}.` : 'Rotation ne partant pas de TNR (exception) : aucune dotation calculée.'}</Box>
      {L.load && <div className="flex justify-end"><Btn k="pri" on={() => openFlight(L.id)}>Voir la dotation de {L.num}</Btn></div>}
    </>
  ));
  const D = dotDetail(f);
  openModal(`Rotation ${rotRoute(f)} — chargée sur ${f.num}`, `${f.date} • départ ${f.dep} • ${f.ac} ${f.reg} • ${f.type} • fiche ${D.fd.ac} ${D.fd.version}${f.cancelled ? ' • ANNULÉ' : ''}`, () => <FlightDot key={f.id} f={f} />);
}
// Situation prévue en fin de journée (M1, prestataire) : en supposant que les sorties prévues du jour sont faites
function dayPreviewRows(store) {
  const fl = FLIGHTS.filter(f => f.date === TODAY && f.load && !f.cancelled && !(f.dot && f.dot.status === DOT_ST.VOL));
  const need = f => f.dot && f.dot.lines.length ? sumLines(okLines([...f.dot.lines, ...(f.dot.pending || [])])) : dotationFor(f);
  return ARTICLES.filter(a => a.active).map(a => {
    const c = a.code, q = L => sum(L.filter(l => l.code === c), l => l.qty);
    let inn = 0, out = 0;
    if (store === 'PREST_ESD') {
      out = sum(fl, f => qtyIn(need(f), c));
      inn = transitTo(c, 'PREST_ESD');
    } else {
      out = sum(ENVOIS.filter(e => e.status === 'Brouillon'), e => q(e.lines))
        + sum(SORTIES.filter(s => s.store === 'M1' && s.status === 'À exécuter'), s => q(s.lines))
        + sum(REQ_PREST.filter(d => d.status === 'Nouvelle'), d => q(d.lines))
        + sum(DEM_ESC.filter(d => d.status === 'Non traitée'), d => q(d.lines));
      inn = sum(BCS.filter(b => ['Commandé', 'Attente remplacement'].includes(b.status) && b.due && parseFr(b.due) <= parseFr(TODAY)), b => sum(b.lines.filter(l => l.code === c), bcOut))
        + sum(SORTIES.filter(s => s.dest === 'M1' && s.status === 'En transit'), s => q(s.lines));
    }
    const cur = avail(a, store), prev = cur + inn - out, min = store === 'PREST_ESD' && !a.reuse ? a.minStock : 0;
    return { a, cur, inn, out, prev, min };
  }).filter(r => r.cur || r.inn || r.out);
}
export function openDayPreview(store) {
  const rows = dayPreviewRows(store), bad = rows.filter(r => r.prev < r.min).length;
  openModal(`Situation prévue en fin de journée — ${TODAY}`, store === 'M1' ? "Magasin central : envois en brouillon, sorties à exécuter et demandes en attente supposées servies aujourd'hui ; livraisons fournisseurs attendues et retours en transit supposés reçus." : "Prestataire (ESD) : dotations du jour restant à préparer (nettes des récupérés affectés) supposées sorties ; envois en transit vers l'ESD supposés reçus.", () => (
    <>
      <Tabs items={[['PREST_ESD', 'Prestataire (ESD)'], ['M1', 'Magasin central (M1)']]} active={store} onPick={openDayPreview} />
      {bad ? <Danger className="p-2.5"><strong>{bad} article(s)</strong> passeraient sous le seuil en fin de journée.</Danger>
        : <Box className="bg-emerald-50 border-emerald-200 text-emerald-900">Aucun article sous le seuil en fin de journée.</Box>}
      <Table heads={['Article', 'Unité', '>Disponible actuel', '>Entrées attendues', '>Sorties prévues du jour', '>Stock prévu fin de journée', `>${store === 'M1' ? 'Stock de sécurité' : 'Seuil prestataire'}`, 'État']}
        rows={rows.map(r => ({ cls: r.prev < r.min ? 'bg-red-50/60' : '', c: [<ArtLabel code={r.a.code} />, r.a.unit, fmt(r.cur), r.inn ? `+${fmt(r.inn)}` : '—', r.out ? `−${fmt(r.out)}` : '—', <strong className={r.prev < 0 ? 'text-red-600' : ''}>{fmt(r.prev)}</strong>, fmt(r.min), <Pill>{r.prev < 0 ? 'Rupture prévue' : r.prev < r.min ? 'Sous le seuil' : 'OK'}</Pill>] }))} />
    </>
  ));
}
function VolsEstimation() {
  const d = state.estDate, codes = ARTICLES.filter(a => a.active && !a.reuse).map(a => a.code);
  const rows = codes.map(c => {
    const a = A(c), eJ = estimate([d], c), uJ = used([d], c), alJ = allow([d], c), eS = estimate(WEEK, c), uS = used(WEEK, c), alS = allow(WEEK, c);
    const need = Math.max(0, eS + alS - uS - avail(a, 'PREST_ESD'));
    return { c, need, cells: [<ArtLabel code={c} />, fmt(eJ), fmt(uJ), fmt(alJ), <strong>{fmt(eJ + alJ - uJ)}</strong>, fmt(eS), fmt(uS), <strong>{fmt(eS + alS - uS)}</strong>, fmt(avail(a, 'PREST_ESD')), fmt(avail(a, 'M1')), <span className={`font-bold ${need ? 'text-amber-700' : 'text-emerald-700'}`}>{fmt(need)}</span>] };
  });
  const etat = ETATS.find(e => e.store === 'PREST_ESD');
  return (
    <>
      <div className="frappe-card p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2"><span className="font-semibold">Jour :</span><Tabs items={dayTabs} active={d} onPick={k => { state.estDate = k; refresh(); }} /></div>
        <span className="text-slate-500">Semaine du 30/11 au 06/12 • Stock ESD : état du lundi {etat ? etat.date : '—'} + mouvements</span>
      </div>
      <Table heads={['Article', '>Estimé jour', '>Utilisé jour', '>Compl. urgent', '>Reste jour', '>Estimé semaine', '>Utilisé semaine', '>Reste semaine', '>Stock ESD', '>Stock M1', '>À transférer M1 → ESD']} rows={rows.map(r => r.cells)} />
      {state.role === 'prestataire' && rows.some(r => r.need) && <Actions border={false}><Btn k="pri" on={() => openReqPrestForm(rows.filter(r => r.need).map(r => ({ code: r.c, qty: r.need })))}>Demander le complément au magasin central</Btn></Actions>}
    </>
  );
}
