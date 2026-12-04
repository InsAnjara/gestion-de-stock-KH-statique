// Vols : programme, dotations, estimations ; récupérations après vol et affectation.
import { useState } from 'react';
import { state, openModal, toast, done, tabOf, refresh } from '../store';
import { TODAY, TOMORROW, WEEK, DAY_NAMES, FLIGHTS, DOT_STD, CONSO, ETATS, ARTICLES, RECOVERIES, ISO_TODAY } from '../data/db';
import { A, fmt, sum, avail, me, newId, addStock, logMove, frDate, dotationFor, qtyIn, estimate, used, allow } from '../lib/helpers';
import { downloadCsv } from '../lib/files';
import {
  PageHead, Card, Table, Btn, Mini, Pill, Mono, ArtLabel, LinesTxt, KV, VTabs, Tabs, Field, Input, Select, Grid, Foot, Stepper, LineEditor, useLines, useForm, ART_QTY, INP, NUM_SM
} from '../components/ui';
import { openReqPrestForm } from './envois';

// =========================================================================
// VOLS : PROGRAMME, DOTATIONS, ESTIMATIONS
// =========================================================================
const dayTabs = WEEK.map((w, i) => [w, `${DAY_NAMES[i]} ${w.slice(0, 5)}`]);
export function Vols() {
  const t = state.volTab;
  return (
    <>
      <PageHead crumb="Prestations à bord › Vol · Dotation standard" title={state.role === 'prestations' ? 'Dotations standard & estimations' : 'Programme des vols & dotations'}
        sub="Programme reçu automatiquement de l'API vols (dernière synchronisation 03/12/2026 14:00). La dotation d'un vol = dotation standard (appareil, trajet) + consommables selon le service et le nombre de passagers. La préparation se fait la veille et ne peut dépasser l'estimation, sauf complément urgent validé." />
      <Tabs items={[['programme', 'Programme & préparation'], ['estimation', 'Estimation jour / semaine'], ['standard', 'Dotations standard']]} active={t} onPick={k => { state.volTab = k; refresh(); }} />
      {t === 'programme' ? <VolsProgramme /> : t === 'estimation' ? <VolsEstimation /> : <VolsStandard />}
    </>
  );
}
function VolsProgramme() {
  const d = state.volDate, list = FLIGHTS.filter(f => f.date === d);
  return (
    <>
      <div className="frappe-card p-3 flex flex-wrap items-center gap-2 text-xs"><Tabs items={dayTabs} active={d} onPick={k => { state.volDate = k; refresh(); }} /></div>
      <Table heads={['Vol', 'Trajet', 'Départ', 'Appareil', 'Service', '>Passagers', 'Dotation', '>Récupérés affectés', 'Statut', '']}
        rows={list.map(f => {
          const dot = dotationFor(f), rec = sum(Object.values(f.recovered), x => x);
          const st = !f.fromTNR ? 'Retour → récupération' : f.prepared ? 'Préparée' : 'Prévue';
          return { on: () => openFlight(f.id), c: [<Mono>{f.num}</Mono>, f.route, f.dep, f.ac, f.service, f.pax, f.fromTNR ? `${dot.length} articles` : '—', rec || '—', <Pill>{st}</Pill>,
            state.role === 'prestataire' && f.fromTNR && !f.prepared ? <Mini on={() => openPrep(f.id)}>Préparer</Mini> : ''] };
        })} />
    </>
  );
}
function openFlight(id) {
  const f = FLIGHTS.find(x => x.id === id);
  openModal(`Vol ${f.num} — ${f.route}`, `${f.date} • départ ${f.dep} • ${f.ac} • ${f.service} • ${f.pax} passagers`, () => {
    const std = DOT_STD.filter(s => s.ac === f.ac).slice(-1)[0], dot = dotationFor(f);
    return (
      <>
        <KV pairs={[['Dotation standard', std ? `${std.id} (${std.version})` : '—'], ['Validité', std ? `${std.from} → ${std.to}` : '—'], ['Service', f.service], ['Statut', <Pill>{!f.fromTNR ? 'Retour → récupération' : f.prepared ? 'Préparée' : 'Prévue'}</Pill>]]} />
        {f.fromTNR
          ? <Table heads={['Article', 'Base', '>Prévu', '>Récupéré affecté', '>Sortie nette stock prestataire', '>Préparé']} rows={dot.map(l => {
            const base = std && std.lines.some(x => x.code === l.code) ? `Standard ${std.version}` : `Service ${f.service} × ${f.pax} pax`;
            const rec = f.recovered[l.code] || 0, prep = f.prepared ? qtyIn(f.prepared, l.code) : null;
            return [<ArtLabel code={l.code} />, base, fmt(l.qty), fmt(rec), fmt(Math.max(0, (prep ?? l.qty) - rec)), prep === null ? '—' : fmt(prep)];
          })} />
          : <div className="text-slate-500">Vol retour : les articles récupérés sont saisis dans « Récupérations après vol ».</div>}
      </>
    );
  });
}
function PrepForm({ id }) {
  const f = FLIGHTS.find(x => x.id === id), dot = dotationFor(f);
  const [q, setQ] = useState(() => dot.map(l => l.qty));
  const left = code => estimate([f.date], code) + allow([f.date], code) - used([f.date], code);
  const submit = () => {
    const lines = dot.map((l, i) => ({ code: l.code, qty: parseInt(q[i]) || 0 }));
    for (const l of lines) {
      const a = A(l.code), lf = left(l.code);
      if (l.qty > lf) return toast(`${a.name} : ${l.qty} dépasse l'estimation restante du jour (${lf}). Un complément urgent validé est nécessaire.`);
      const net = Math.max(0, l.qty - (f.recovered[l.code] || 0));
      if (!a.reuse && net > avail(a, 'PREST_ESD')) return toast(`${a.name} : stock ESD insuffisant (${avail(a, 'PREST_ESD')} pour ${net}). Faites une demande au magasin central.`);
    }
    lines.forEach(l => { const a = A(l.code), net = Math.max(0, l.qty - (f.recovered[l.code] || 0)); if (!a.reuse && net) { addStock(a, 'PREST_ESD', -net); logMove(`${f.num}-${f.date.slice(0, 5)}`, `Dotation vol ${f.num} (sortie nette)`, l.code, 'PREST_ESD', -net); } });
    f.prepared = lines;
    done(`Dotation ${f.num} du ${f.date} préparée : seule la quantité nette (après récupérations) sort du stock ESD.`);
  };
  return (
    <>
      <Table heads={['Article', '>Prévu', '>Récupéré affecté', '>Reste estimation jour', 'Quantité à mettre à bord']}
        rows={dot.map((l, i) => [<ArtLabel code={l.code} />, fmt(l.qty), fmt(f.recovered[l.code] || 0), fmt(left(l.code)),
          <input type="number" min="0" value={q[i]} onChange={e => setQ(s => s.map((x, j) => j === i ? e.target.value : x))} className={`${INP} font-semibold`} />])} />
      <Foot><Btn k="pri" on={submit}>Valider la préparation (sortie nette du stock prestataire)</Btn></Foot>
    </>
  );
}
function openPrep(id) {
  const f = FLIGHTS.find(x => x.id === id);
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
      {state.role === 'prestataire' && rows.some(r => r.need) && <div className="flex justify-end"><Btn k="pri" on={() => openReqPrestForm(rows.filter(r => r.need).map(r => ({ code: r.c, qty: r.need })))}>Demander le complément au magasin central</Btn></div>}
    </>
  );
}
function VolsStandard() {
  const conso = Object.entries(CONSO).flatMap(([s, m]) => Object.entries(m).map(([c, r]) => [s, <ArtLabel code={c} />, r >= 1 ? `${r} par passager` : `1 ${A(c).unit} pour ${Math.round(1 / r)} passagers`]));
  return (
    <>
      <Card title="Dotations standard (fixes par appareil et trajet)" extra={state.role === 'prestations' && <Mini on={openStdForm}>+ Nouvelle version</Mini>}>
        <Table heads={['Réf.', 'Appareil', 'Trajet', 'Version', 'Validité', 'Approuvée par', 'Articles']} rows={DOT_STD.map(s => [<Mono>{s.id}</Mono>, s.ac, s.trajet, s.version, `${s.from} → ${s.to}`, s.approved, <LinesTxt lines={s.lines} />])} />
      </Card>
      <Card title="Consommables variables (selon le service et le nombre de passagers)"><Table heads={['Service (heure du vol)', 'Article', 'Règle']} rows={conso} /></Card>
    </>
  );
}
function StdForm() {
  const cols = ART_QTY(ARTICLES.filter(a => a.reuse).map(a => a.code));
  const [v, bind] = useForm({ ac: 'AT7', trajet: 'Domestique court (TNR ↔ NOS / DIE / TMM)', ver: 'V4', from: '01/01/2027', to: '30/06/2027', appr: 'Resp. PAB + service PNC' });
  const [lines, setLines, read] = useLines(cols, [{ code: 'ART-088', qty: 1 }]);
  const save = () => {
    const ver = v.ver.trim();
    DOT_STD.push({ id: `DS-${v.ac}-${ver}`, ac: v.ac, trajet: v.trajet, version: ver, from: v.from, to: v.to, approved: v.appr, lines: read().filter(l => l.qty > 0) });
    done(`Dotation standard ${v.ac} ${ver} enregistrée.`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Appareil"><Select {...bind('ac')} opts={['AT7', 'B737']} /></Field>
        <Field label="Trajet"><Input {...bind('trajet')} /></Field>
        <Field label="Version"><Input {...bind('ver')} /></Field>
        <Field label="Valide du"><Input {...bind('from')} /></Field>
        <Field label="au"><Input {...bind('to')} /></Field>
        <Field label="Approuvée par"><Input {...bind('appr')} /></Field>
      </div>
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot><Btn k="pri" on={save}>Enregistrer la version</Btn></Foot>
    </>
  );
}
const openStdForm = () => openModal('Nouvelle version de dotation standard', 'Chaque vol utilise la version applicable à sa date.', () => <StdForm />);

// =========================================================================
// RÉCUPÉRATIONS APRÈS VOL & AFFECTATION AUX DOTATIONS DU LENDEMAIN
// =========================================================================
export function Recuperations() {
  const v = 'recuperations', day = state.recDate, can = ['prestataire', 'magasinier', 'responsable', 'magasinier_s', 'responsable_s'].includes(state.role);
  const dayFlights = FLIGHTS.filter(f => f.date === day).map(f => f.num);
  if (state.recFlight && !dayFlights.includes(state.recFlight)) state.recFlight = '';
  const list = RECOVERIES.filter(r => r.date === day && (!state.recFlight || r.flight === state.recFlight));
  const open = RECOVERIES.filter(r => r.date === TODAY && r.status === 'Saisie'), tot = {};
  open.forEach(r => r.lines.forEach(l => { tot[l.code] = tot[l.code] || { ok: 0, bad: 0 }; tot[l.code].ok += l.ok; tot[l.code].bad += l.bad; }));
  const t = tabOf(v, 'jour');
  return (
    <>
      <PageHead crumb="Prestations à bord › Récupération après vol" title="Récupérations après vol" sub="Saisie multi-articles par vol, sans choisir le vol de destination. En fin de journée, le total utilisable est affecté aux dotations des vols du lendemain : tout article récupéré doit être affecté."
        actions={<><Btn on={exportRecup}>Exporter la liste</Btn>{can && <Btn k="pri" on={openRecoveryForm}>+ Saisir une récupération</Btn>}</>} />
      <VTabs v={v} cur={t} items={[['jour', 'Saisies', list.length], ['aff', 'Affectation de fin de journée', open.length]]} />
      {t === 'jour' ? (
        <>
          <div className="frappe-card p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <Field label="Date"><Select value={day} onChange={x => { state.recDate = x; refresh(); }} opts={WEEK.map((w, i) => [w, `${DAY_NAMES[i]} ${w}`])} /></Field>
            <Field label="Vol"><Select value={state.recFlight} onChange={x => { state.recFlight = x; refresh(); }} opts={[['', 'Tous les vols'], ...[...new Set(dayFlights)].map(n => [n, n])]} /></Field>
          </div>
          <Table heads={['N°', 'Vol', 'Trajet', 'Motif', '>Récupéré', '>Utilisable', '>Écarté', 'Statut']} empty="Aucune récupération pour ce filtre."
            rows={list.map(r => ({ on: () => openRecovery(r.id), c: [<Mono>{r.id}</Mono>, <Mono>{r.flight}</Mono>, r.route, r.motif, fmt(sum(r.lines, l => l.rec)), fmt(sum(r.lines, l => l.ok)), fmt(sum(r.lines, l => l.bad)), <Pill>{r.status}</Pill>] }))} />
        </>
      ) : (
        <Card title={`Total du ${TODAY} à affecter aux dotations du ${TOMORROW} (${open.length} récupération(s))`} extra={can && open.length > 0 && <Btn k="pri" on={openAssign}>Prévisualiser l'affectation</Btn>}>
          <Table heads={['Article', '>Utilisable (à affecter)', '>Écarté']} empty="Toutes les récupérations du jour sont affectées." rows={Object.entries(tot).map(([c, x]) => [<ArtLabel code={c} />, <strong>{fmt(x.ok)}</strong>, fmt(x.bad)])} />
        </Card>
      )}
    </>
  );
}
function exportRecup() {
  const rows = [['N°', 'Date', 'Vol', 'Motif', 'Article', 'Récupéré', 'Utilisable', 'Écarté', 'Statut']];
  RECOVERIES.filter(r => r.date === state.recDate).forEach(r => r.lines.forEach(l => rows.push([r.id, r.date, r.flight, r.motif, A(l.code).name, l.rec, l.ok, l.bad, r.status])));
  downloadCsv(`recuperations_${state.recDate.replace(/\//g, '-')}.csv`, rows);
}
function openRecovery(id) {
  const r = RECOVERIES.find(x => x.id === id);
  openModal(`Récupération ${r.id}`, `Vol ${r.flight} (${r.route}) • ${r.date}`, () => (
    <>
      <KV pairs={[['Motif', r.motif], ['Saisi par', r.by], ['Statut', <Pill>{r.status}</Pill>], ['Affectation', r.assigned || '—']]} />
      <Table heads={['Article', '>Récupéré', '>Utilisable', '>Écarté', 'Date de péremption']} rows={r.lines.map(l => [<ArtLabel code={l.code} />, fmt(l.rec), fmt(l.ok), fmt(l.bad), frDate(l.dlc)])} />
    </>
  ));
}
const CHECKS = ['Non entamé', 'Emballage intact', 'Date limite de consommation respectée', 'Chaîne du froid respectée (ou sans objet)'];
function RecoveryForm() {
  const fl = FLIGHTS.filter(f => f.date === TODAY);
  const cols = [{ k: 'code', type: 'art', span: 4, label: 'Article', codes: ARTICLES.filter(a => a.active && !a.reuse).map(a => a.code) }, { k: 'rec', span: 2, label: 'Récupéré' }, { k: 'ok', span: 2, label: 'Utilisable' }, { k: 'bad', span: 1, label: 'Écarté' }, { k: 'dlc', type: 'date', span: 2, label: 'Péremption' }];
  const [v, bind] = useForm({ flight: 'MD511', motif: 'Retour normal' });
  const [chk, setChk] = useState(CHECKS.map(() => false));
  const [lines, setLines, read] = useLines(cols, [{}]);
  const submit = () => {
    const ls = read().filter(l => l.rec > 0);
    if (!ls.length) return toast('Ajoutez au moins un article récupéré.');
    for (const l of ls) {
      const a = A(l.code);
      if (l.ok + l.bad !== l.rec) return toast(`${a.name} : utilisable + écarté doit égaler le récupéré (${l.rec}).`);
      if (l.ok > 0 && l.dlc && l.dlc < ISO_TODAY) return toast(`${a.name} : date de péremption dépassée, la quantité doit être écartée.`);
      if (l.ok > 0 && a.perishable && !l.dlc) return toast(`${a.name} : renseignez la date de péremption.`);
    }
    if (ls.some(l => l.ok > 0) && chk.some(c => !c)) return toast('Contrôle incomplet : cochez les vérifications avant de déclarer des articles utilisables.');
    const f = FLIGHTS.find(x => x.date === TODAY && x.num === v.flight);
    const r = { id: newId('RCP'), date: TODAY, flight: f.num, route: f.route, motif: v.motif, by: me(), status: 'Saisie', lines: ls };
    RECOVERIES.unshift(r); done(`${r.id} enregistrée : ${sum(ls, l => l.ok)} utilisable(s), ${sum(ls, l => l.bad)} écarté(s).`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Vol de provenance"><Select {...bind('flight')} opts={fl.map(f => [f.num, `${f.num} — ${f.route} (${f.dep})`])} /></Field>
        <Field label="Motif"><Select {...bind('motif')} opts={['Retour normal', 'Vol annulé', 'Changement de prestation']} /></Field>
      </div>
      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 grid sm:grid-cols-2 gap-2">
        {CHECKS.map((t, i) => <label key={i} className="flex items-center gap-2"><input type="checkbox" checked={chk[i]} onChange={e => setChk(s => s.map((x, j) => j === i ? e.target.checked : x))} /> {t}</label>)}
      </div>
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot><Btn k="pri" on={submit}>Enregistrer la récupération</Btn></Foot>
    </>
  );
}
const openRecoveryForm = () => openModal('Saisir une récupération après vol', "Le vol de destination n'est pas choisi ici : l'affectation se fait en fin de journée.", () => <RecoveryForm />);
function AssignForm() {
  const [ctx] = useState(() => {
    const recs = RECOVERIES.filter(r => r.date === TODAY && r.status === 'Saisie'), tot = {};
    recs.forEach(r => r.lines.forEach(l => { if (l.ok > 0) tot[l.code] = (tot[l.code] || 0) + l.ok; }));
    const fl = FLIGHTS.filter(f => f.date === TOMORROW && f.fromTNR && !f.prepared);
    return { recs: recs.map(r => r.id), tot, codes: Object.keys(tot), fl };
  });
  const { recs, tot, codes, fl } = ctx;
  const need = (f, c) => Math.max(0, qtyIn(dotationFor(f), c) - (f.recovered[c] || 0));
  const [alloc, setAlloc] = useState(() => {
    const al = {};
    codes.forEach(c => { let left = tot[c]; al[c] = {}; fl.forEach(f => { const q = Math.min(left, need(f, c)); al[c][f.id] = q; left -= q; }); });
    return al;
  });
  const val = (c, id) => +alloc[c][id] || 0;
  const submit = () => {
    for (const c of codes) {
      const s = sum(fl, f => val(c, f.id));
      if (s !== tot[c]) return toast(`${A(c).name} : ${s} affecté(s) sur ${tot[c]} récupéré(s). Tout doit être affecté.`);
      for (const f of fl) { const v = val(c, f.id), n = need(f, c); if (v > n) return toast(`${f.num} : ${v} ${A(c).name} dépasse le besoin du vol (${n}).`); }
    }
    codes.forEach(c => fl.forEach(f => { const v = val(c, f.id); if (v) f.recovered[c] = (f.recovered[c] || 0) + v; }));
    recs.forEach(id => { const r = RECOVERIES.find(x => x.id === id); r.status = 'Affectée'; r.assigned = `Dotations du ${TOMORROW}`; });
    done(`Affectation validée : les articles récupérés réduisent la sortie nette du stock prestataire pour les vols du ${TOMORROW} (aucune entrée en magasin).`);
  };
  return (
    <>
      <Stepper steps={['Saisie des récupérations', 'Total du jour', 'Affectation aux dotations', 'Validation']} cur={3} />
      <Table heads={['Article', ...fl.map(f => `>${f.num} • ${f.service} • ${f.pax} pax`), '>Total récupéré', '>Reste à affecter']}
        rows={codes.map(c => {
          const rest = tot[c] - sum(fl, f => val(c, f.id));
          return [<ArtLabel code={c} />,
            ...fl.map(f => <><input type="number" min="0" value={alloc[c][f.id]} onChange={e => setAlloc(s => ({ ...s, [c]: { ...s[c], [f.id]: e.target.value } }))} className={NUM_SM} /><div className="text-[10px] text-slate-400">besoin {need(f, c)}</div></>),
            fmt(tot[c]), <span className={`font-bold ${rest === 0 ? 'text-emerald-700' : 'text-red-600'}`}>{rest}</span>];
        })} />
      <Foot><Btn k="pri" on={submit}>Valider l'affectation</Btn></Foot>
    </>
  );
}
const openAssign = () => openModal(`Affectation des récupérations aux dotations du ${TOMORROW}`, 'Répartition proposée automatiquement, modifiable. Chaque article récupéré doit être affecté en totalité, sans dépasser le besoin du vol.', () => <AssignForm />);
