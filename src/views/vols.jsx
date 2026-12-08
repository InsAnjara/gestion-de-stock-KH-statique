// Vols : rotations & préparation, modifications du lendemain (prestataire), estimations, situation prévue en fin de journée.
import { useState } from 'react';
import { state, openModal, toast, done, refresh } from '../store';
import {
  TODAY, TOMORROW, WEEK, DAY_NAMES, FLIGHTS, ETATS, ARTICLES, URG_ALLOW, ENVOIS, SORTIES, REQ_PREST, DEM_ESC, BCS,
  FL, dest, rotLegs, rotRoute, loadFlight, personsFor, typeRule, stdFor, consoAt
} from '../data/db';
import { A, fmt, sum, avail, isResp, parseFr, addStock, logMove, dotationFor, dotationLegs, qtyIn, estimate, used, allow, transitTo, bcOut } from '../lib/helpers';
import { PageHead, Card, Table, Btn, Mini, Pill, Mono, ArtLabel, KV, Tabs, Foot, Box, Danger, Actions, INP } from '../components/ui';
import { openReqPrestForm } from './envois';
import { isSerial, UNIT, unitLog, freeUnits, UnitPicker } from './roulant';

const dayTabs = WEEK.map((w, i) => [w, `${DAY_NAMES[i]} ${w.slice(0, 5)}`]);
export function Vols() {
  const pre = state.role === 'prestataire';
  const items = [['programme', 'Rotations & préparation'], ...(pre ? [['lendemain', `Modifications du ${TOMORROW.slice(0, 5)}`]] : []), ['estimation', 'Estimation jour / semaine']];
  const t = items.some(i => i[0] === state.volTab) ? state.volTab : 'programme';
  return (
    <>
      <PageHead crumb="Prestations à bord › Vol · Rotation · Dotation" title="Rotations & dotations des vols"
        sub="Programme reçu de l'API vols (synchronisation 03/12/2026 14:00) ; les rotations sont reconstituées par appareil, lieu et heure. La dotation d'une rotation couvre toutes ses étapes (chacune dans sa tranche horaire), est calculée sur la capacité maximale et est chargée une seule fois à TNR. Paramétrage : service PAB."
        actions={(isResp() || state.role === 'pab_dot') && <Btn k="pri" on={() => openDayPreview('PREST_ESD')}>Situation prévue en fin de journée</Btn>} />
      <Tabs items={items} active={t} onPick={k => { state.volTab = k; refresh(); }} />
      {t === 'programme' ? <VolsProgramme /> : t === 'lendemain' ? <VolsLendemain /> : <VolsEstimation />}
    </>
  );
}
const flightStatus = f => f.load ? (f.prepared ? 'Préparée' : 'Prévue') : dest(f) === 'TNR' ? 'Retour → récupération' : 'Étape (escale)';
function VolsProgramme() {
  const d = state.volDate;
  const list = FLIGHTS.filter(f => f.date === d).sort((x, y) => loadFlight(x).dep.localeCompare(loadFlight(y).dep) || x.reg.localeCompare(y.reg) || x.leg - y.leg);
  return (
    <>
      <div className="frappe-card p-3 flex flex-wrap items-center gap-2 text-xs"><Tabs items={dayTabs} active={d} onPick={k => { state.volDate = k; refresh(); }} /></div>
      <Table heads={['Rotation (appareil)', 'Étape', 'Vol', 'Trajet', 'Départ', 'Type', 'Tranche', '>Pers. servies', 'Dotation', 'Statut', '']}
        rows={list.map(f => {
          const L = loadFlight(f), dot = dotationFor(f);
          const dcell = f.load ? <><strong>{dot.length} articles</strong> • {rotLegs(f).length} étape(s)</> : L.load ? <span className="text-slate-500">incluse dans {L.num} (TNR)</span> : <span className="text-amber-700">rotation ne partant pas de TNR</span>;
          return { on: () => openFlight(f.id), cls: f.leg === 1 ? 'border-t-2 border-slate-200' : '', c: [f.leg === 1 ? <><strong>{rotRoute(f)}</strong><div className="text-[10px] text-slate-500">{f.reg} • {f.ac}</div></> : '', `${f.leg}/${rotLegs(f).length}`, <Mono>{f.num}</Mono>, f.route, f.dep, f.type, f.service,
            <>{personsFor(f)}{f.type === 'Passager' && <span className="text-[10px] text-slate-400"> ({f.pax} rés.)</span>}</>, dcell, <Pill>{flightStatus(f)}</Pill>,
            state.role === 'prestataire' && f.load && !f.prepared ? <Mini on={() => openPrep(f.id)}>Préparer</Mini> : ''] };
        })} />
    </>
  );
}
export function openFlight(id) {
  const f = FL(id), L = loadFlight(f);
  if (!f.load) return openModal(`Vol ${f.num} — ${f.route}`, `${f.date} • départ ${f.dep} • ${f.ac} ${f.reg} • ${f.type} • tranche ${f.service}`, () => (
    <>
      <KV pairs={[['Rotation', rotRoute(f)], ['Étape', `${f.leg} / ${rotLegs(f).length}`], ['Personnes servies', `${personsFor(f)} (${typeRule(f.type)})`], ['Statut', <Pill>{flightStatus(f)}</Pill>]]} />
      <Box>{L.load ? `La dotation de cette étape (tranche ${f.service}) est incluse dans celle de la rotation, chargée à TNR sur le vol ${L.num}.` : 'Rotation ne partant pas de TNR (exception) : aucune dotation calculée.'}</Box>
      {L.load && <div className="flex justify-end"><Btn k="pri" on={() => openFlight(L.id)}>Voir la dotation de {L.num}</Btn></div>}
    </>
  ));
  const std = stdFor(f), cv = consoAt(f.date);
  openModal(`Rotation ${rotRoute(f)} — chargée sur ${f.num}`, `${f.date} • ${f.ac} ${f.reg} • ${f.type} (${typeRule(f.type)}) • paramétrage ${cv.version}${std ? ` + ${std.id}` : ''}`, () => {
    const legs = dotationLegs(f), dot = dotationFor(f);
    return (
      <>
        <Table heads={['Étape', 'Vol', 'Trajet', 'Départ', 'Tranche', '>Personnes servies']} rows={legs.map((x, i) => [i + 1, <Mono>{x.f.num}</Mono>, x.f.route, x.f.dep, x.f.service, x.persons])} />
        <Table heads={['Article', ...legs.map(x => `>${x.f.num}`), '>Standard', '>Total chargé', '>Récupéré affecté', '>Sortie nette ESD', '>Préparé']} rows={dot.map(l => {
          const rec = f.recovered[l.code] || 0, prep = f.prepared ? qtyIn(f.prepared, l.code) : null;
          return [<ArtLabel code={l.code} />, ...legs.map(x => fmt(qtyIn(x.lines, l.code))), fmt(std ? qtyIn(std.lines, l.code) : 0), <strong>{fmt(l.qty)}</strong>, fmt(rec), fmt(Math.max(0, (prep ?? l.qty) - rec)), prep === null ? '—' : fmt(prep)];
        })} />
      </>
    );
  });
}
// Prestataire : ce qui change pour les dotations du lendemain (récupérés affectés, compléments urgents, nouvelle version)
function VolsLendemain() {
  const fl = FLIGHTS.filter(f => f.date === TOMORROW && f.load), cv = consoAt(TOMORROW), newV = cv.from === TOMORROW;
  const urg = Object.entries(URG_ALLOW).filter(([k]) => k.startsWith(TOMORROW + '|'));
  return (
    <>
      <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900">Le prestataire gère physiquement les dotations. Pour chaque rotation du {TOMORROW} : dotation calculée (paramétrage {cv.version}{newV && <>, <strong>nouvelle version applicable à partir de demain</strong></>}), articles récupérés affectés par le service PAB (à mettre à bord en premier, ils réduisent la sortie du stock ESD) et compléments urgents validés.</div>
      {urg.length > 0 && <Card title="Compléments urgents validés pour demain"><Table heads={['Article', '>Quantité autorisée en plus']} rows={urg.map(([k, q]) => [<ArtLabel code={k.split('|')[1]} />, fmt(q)])} /></Card>}
      {fl.map(f => {
        const dot = dotationFor(f), ch = dot.filter(l => f.recovered[l.code]).length;
        return (
          <Card key={f.id} title={`${f.num} • ${rotRoute(f)} • départ ${f.dep} • ${f.ac} ${f.reg}`} extra={ch > 0 && <Pill>{`${ch} ligne(s) modifiée(s)`}</Pill>}>
            <Table heads={['Article', '>Dotation calculée', '>Récupérés affectés', '>À sortir du stock ESD', 'Modification']} rows={dot.map(l => {
              const r = f.recovered[l.code] || 0;
              return { cls: r ? 'bg-amber-50/60' : '', c: [<ArtLabel code={l.code} />, fmt(l.qty), r ? <strong>−{fmt(r)}</strong> : '—', <strong>{fmt(Math.max(0, l.qty - r))}</strong>, r ? <Pill>Récupérés affectés</Pill> : newV ? <Pill>Nouvelle version</Pill> : <span className="text-slate-400">—</span>] };
            })} />
          </Card>
        );
      })}
    </>
  );
}
// Situation prévue en fin de journée (M1, prestataire) : en supposant que les sorties prévues du jour sont faites
function dayPreviewRows(store) {
  const fl = FLIGHTS.filter(f => f.date === TODAY && f.load && !f.prepared);
  return ARTICLES.filter(a => a.active).map(a => {
    const c = a.code, q = L => sum(L.filter(l => l.code === c), l => l.qty);
    let inn = 0, out = 0;
    if (store === 'PREST_ESD') {
      out = sum(fl, f => Math.max(0, qtyIn(dotationFor(f), c) - (f.recovered[c] || 0)));
      inn = transitTo(c, 'PREST_ESD');
    } else {
      out = sum(ENVOIS.filter(e => e.status === 'Brouillon'), e => q(e.lines))
        + sum(SORTIES.filter(s => s.store === 'M1' && s.status === 'À exécuter'), s => q(s.lines))
        + sum(REQ_PREST.filter(d => d.status === 'Nouvelle'), d => q(d.lines))
        + sum(DEM_ESC.filter(d => d.status === 'Non traitée'), d => q(d.lines));
      inn = sum(BCS.filter(b => ['Commandé', 'Attente remplacement'].includes(b.status) && b.due && parseFr(b.due) <= parseFr(TODAY)), b => sum(b.lines.filter(l => l.code === c), bcOut))
        + sum(SORTIES.filter(s => s.dest === 'M1' && s.status === 'En transit'), s => q(s.lines));
    }
    const cur = avail(a, store), prev = cur + inn - out, min = store === 'M1' ? a.minStock : a.prestMin || 0;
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
function PrepForm({ id }) {
  const f = FL(id), dot = dotationFor(f);
  const [q, setQ] = useState(() => dot.map(l => l.qty));
  // chariots chargés : proposition = premières unités utilisables du magasin roulant
  const [refs, setRefs] = useState(() => Object.fromEntries(dot.filter(l => isSerial(A(l.code))).map(l => [l.code, freeUnits(l.code, 'PREST_ROUL').slice(0, l.qty).map(u => ({ ref: u.ref }))])));
  const left = code => estimate([f.date], code) + allow([f.date], code) - used([f.date], code);
  const submit = () => {
    const lines = dot.map((l, i) => ({ code: l.code, qty: parseInt(q[i]) || 0 }));
    for (const l of lines) {
      const a = A(l.code), lf = left(l.code);
      if (l.qty > lf) return toast(`${a.name} : ${l.qty} dépasse l'estimation restante du jour (${lf}). Un complément urgent validé est nécessaire.`);
      const net = Math.max(0, l.qty - (f.recovered[l.code] || 0));
      if (!a.reuse && net > avail(a, 'PREST_ESD')) return toast(`${a.name} : stock ESD insuffisant (${avail(a, 'PREST_ESD')} pour ${net}). Faites une demande au magasin central.`);
    }
    const ser = lines.filter(x => isSerial(A(x.code)) && x.qty);
    for (const l of ser) { const n = (refs[l.code] || []).length; if (n !== l.qty) return toast(`${A(l.code).name} : choisissez ${l.qty} unité(s) chargée(s) (${n} choisie(s)).`); }
    f.roulRefs = ser.flatMap(l => refs[l.code].map(x => x.ref));
    f.roulRefs.forEach(ref => { const u = UNIT(ref); u.flight = f.id; u.uses++; unitLog(u, `Chargé à bord ${f.num} (${rotRoute(f)})`); });
    lines.forEach(l => { const a = A(l.code), net = Math.max(0, l.qty - (f.recovered[l.code] || 0)); if (!a.reuse && net) { addStock(a, 'PREST_ESD', -net); logMove(`${f.num}-${f.date.slice(0, 5)}`, `Dotation vol ${f.num} (sortie nette)`, l.code, 'PREST_ESD', -net); } });
    f.prepared = lines;
    done(`Dotation ${f.num} du ${f.date} préparée : seule la quantité nette (après récupérations) sort du stock ESD.`);
  };
  return (
    <>
      <Table heads={['Article', '>Prévu', '>Récupéré affecté', '>Reste estimation jour', 'Quantité à mettre à bord']}
        rows={dot.map((l, i) => [<ArtLabel code={l.code} />, fmt(l.qty), fmt(f.recovered[l.code] || 0), fmt(left(l.code)),
          <input type="number" min="0" value={q[i]} onChange={e => setQ(s => s.map((x, j) => j === i ? e.target.value : x))} className={`${INP} font-semibold`} />])} />
      {dot.filter(l => refs[l.code]).map(l => (
        <div key={l.code} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
          <div className="font-semibold"><ArtLabel code={l.code} /> — unités chargées ({l.qty} prévue(s))</div>
          <UnitPicker pool={freeUnits(l.code, 'PREST_ROUL').map(u => u.ref)} value={refs[l.code]} onChange={x => setRefs(s => ({ ...s, [l.code]: x }))} hint="proposition : les premières unités utilisables du magasin roulant" />
        </div>
      ))}
      <Foot><Btn k="pri" on={submit}>Valider la préparation (sortie nette du stock prestataire)</Btn></Foot>
    </>
  );
}
function openPrep(id) {
  const f = FL(id);
  openModal(`Préparer la dotation — ${f.num} du ${f.date}`, "Quantités pré-remplies depuis la dotation calculée. Un dépassement de l'estimation du jour est bloqué sauf complément urgent validé.", () => <PrepForm id={id} />);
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
