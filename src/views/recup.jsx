// v5 — Récupérations après vol : contrôle → entrée en stock « récupéré » → décision ; affectation TNR ; articles récupérables.
import { useState } from 'react';
import { state, openModal, toast, done, tabOf, refresh } from '../store';
import {
  TODAY, TOMORROW, WEEK, DAY_NAMES, ESCALES, ISO_TODAY, FLIGHTS, ARTICLES, RECOVERIES, ROULANT, SORTIES, NOTIFS, LINGE_VOLS, FL, orig, dest, rotRoute, loadFlight
} from '../data/db';
import {
  A, STORE, fmt, sum, me, meName, can, isTNR, isCreator, now, newId, addStock, logMove, frDate, escLots, m1Frozen, frozenMsg, flightLabel, mySite, isPast,
  dotationFor, qtyIn, deleteDraft
} from '../lib/helpers';
import { downloadCsv, downloadSheet, readSheet, parseImport } from '../lib/files';
import { PageHead, Card, Table, Btn, Mini, Pill, Mono, ArtLabel, KV, VTabs, Field, Input, Select, Static, Foot, Actions, H3, Stepper, INP, NUM_SM } from '../components/ui';
import { UNIT, BAD, realStore, unitLog, setUnitState, lingeSet, UnitPicker, Remise, openUnit } from './roulant';
import { openArticle, openArticleForm } from './articles';

const RECUP_MOTIFS = ['Retour normal', 'Vol régional (La Réunion)', 'Panne appareil', 'Retard', 'Annulation', 'Déroutement', "Changement d'appareil", 'Autre vol irrégulier'];
const RECUP_DEC = ['Maintenir en stock', 'Retour au magasin central', 'Affecter à un vol'];
const RECUP_STEPS = ['Saisie & contrôle', 'Entrée en stock « récupéré »', 'Décision'];
const isNormalTNR = r => r.site === 'TNR' && r.motif === 'Retour normal';
const recStore = site => site === 'TNR' ? 'PREST_ESD' : site;
const recStoreRoul = site => site === 'TNR' ? 'PREST_ROUL' : site;
const recupStep = r => r.status === 'En stock — décision attendue' ? 3 : 4;
export const recupTodo = r => r.status === 'En stock — décision attendue' && can('recup_decision');
export const checksFor = a => ['Non entamé', ...(a.pack ? ['Emballage intact'] : []), ...(a.perishable ? ['Date limite de consommation respectée'] : []), ...(a.cold ? ['Chaîne du froid respectée'] : [])];
const RECUP_CODES = () => ARTICLES.filter(a => a.active && a.recup && !a.reuse).map(a => a.code);
const rvLots = (a, site) => [...a.lots.filter(l => l.qty > 0), ...(ESCALES.includes(site) ? escLots(a, site).filter(l => !l.rec) : [])].filter((l, k, L) => L.findIndex(x => x.lot === l.lot) === k).sort((x, y) => (x.expiry || '9999').localeCompare(y.expiry || '9999'));

export function Recuperations() {
  const v = 'recuperations', site = ['pab_recup', 'escale'].includes(state.role) ? mySite() : state.recSite || '', day = state.recDate;
  const mine = RECOVERIES.filter(r => !site || r.site === site);
  const dayFlights = [...new Set(FLIGHTS.filter(f => f.date === day).map(f => f.num))];
  if (state.recFlight && !dayFlights.includes(state.recFlight)) state.recFlight = '';
  const todo = mine.filter(recupTodo), list = mine.filter(r => r.date === day && (!state.recFlight || r.flight === state.recFlight));
  const open = RECOVERIES.filter(r => r.date === TODAY && r.status === 'Saisie' && isNormalTNR(r)), tot = {};
  open.forEach(r => r.lines.forEach(l => { tot[l.code] = tot[l.code] || { ok: 0, bad: 0 }; tot[l.code].ok += l.ok; tot[l.code].bad += l.bad; }));
  const t = tabOf(v, todo.length ? 'todo' : 'jour'), showAff = !site || site === 'TNR', dec = can('recup_decision');
  const rTbl = L => <Table heads={['N°', 'Site', 'Vol', 'Trajet', 'Motif', '>Récupéré', '>Utilisable', '>Écarté', 'Statut', '']} empty="Aucune récupération."
    rows={L.map(r => ({ on: () => openRecovery(r.id), c: [<Mono>{r.id}</Mono>, r.site, <Mono>{r.flight}</Mono>, r.route, r.motif, fmt(sum(r.lines, l => l.rec)), fmt(sum(r.lines, l => l.ok)), fmt(sum(r.lines, l => l.bad)), <Pill>{r.status}</Pill>,
      recupTodo(r) ? <Mini on={() => openRecovery(r.id)}>Traiter</Mini> : ''] }))} />;
  const pick = (k, x) => { state[k] = x; refresh(); };
  const body = t === 'todo' ? rTbl(todo)
    : t === 'jour' ? (
      <>
        <div className={`frappe-card p-3 grid grid-cols-1 ${site ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3 text-xs`}>
          {!site && <Field label="Site"><Select value={state.recSite || ''} onChange={x => pick('recSite', x)} opts={[['', 'Tous les sites'], 'TNR', ...ESCALES]} /></Field>}
          <Field label="Date"><Select value={day} onChange={x => pick('recDate', x)} opts={WEEK.map((w, i) => [w, `${DAY_NAMES[i]} ${w}`])} /></Field>
          <Field label="Vol"><Select value={state.recFlight} onChange={x => pick('recFlight', x)} opts={[['', 'Tous les vols'], ...dayFlights.map(n => [n, n])]} /></Field>
        </div>
        {rTbl(list)}
      </>
    ) : t === 'etat' ? <Remise /> : (
      <Card title={`Retours normaux à TNR du ${TODAY} à affecter aux dotations du ${TOMORROW} (${open.length} récupération(s))`} extra={dec && open.length > 0 && <Btn k="pri" on={openAssign}>Prévisualiser l'affectation</Btn>}>
        <Table heads={['Article', '>Utilisable (à affecter)', '>Écarté']} empty="Toutes les récupérations du jour sont affectées." rows={Object.entries(tot).map(([c, x]) => [<ArtLabel code={c} />, <strong>{fmt(x.ok)}</strong>, fmt(x.bad)])} />
      </Card>
    );
  return (
    <>
      <PageHead crumb="Prestations à bord › Récupération après vol" title={site ? `Récupérations après vol — site ${site}` : 'Récupérations après vol'}
        sub="Saisie (ou import) par l'intervenant de récupération du service PAB, ou par le responsable du magasin. Contrôle → détails transmis au service PAB → entrée en stock avec l'état « récupéré » (sortie prioritaire) → décision du service PAB ou du responsable du magasin : retour au magasin central, affectation à un vol choisi ou maintien en stock (l'article redevient normal et suit le FEFO). Les avions reviennent toujours à TNR : la récupération s'y fait (retour normal : affectation aux dotations du lendemain). En escale, c'est une exception ; l'intervenant la fait directement, sans validation préalable."
        actions={<><Btn on={exportRecup}>Exporter la liste</Btn>{can('recup_saisie') && !(state.role === 'escale' && isTNR()) && <Btn k="pri" on={() => openRecoveryForm({ site: site || 'TNR' })}>+ Saisir une récupération</Btn>}</>} />
      <VTabs v={v} cur={t} items={[['todo', 'À traiter par moi', todo.length], ['jour', 'Saisies', list.length], ...(showAff ? [['aff', 'Affectation TNR (lendemain)', open.length]] : []), ...(dec ? [['etat', 'Roulant & linge à remettre en état', ROULANT.filter(u => BAD(u.state) && !u.flight).length]] : [])]} />
      {body}
    </>
  );
}
function exportRecup() {
  const rows = [['N°', 'Date', 'Vol', 'Motif', 'Article', 'Récupéré', 'Utilisable', 'Écarté', 'Statut']];
  RECOVERIES.filter(r => r.date === state.recDate).forEach(r => r.lines.forEach(l => rows.push([r.id, r.date, r.flight, r.motif, A(l.code).name, l.rec, l.ok, l.bad, r.status])));
  downloadCsv(`recuperations_${state.recDate.replace(/\//g, '-')}.csv`, rows);
}

// ----- Saisie : récupéré = chargé − utilisé (si le chargé est connu) ; récupéré = utilisable + écarté -----
const n0 = x => parseInt(x) || 0;
export function rvCalc(row, k) {
  const r = { ...row }, ch = r.ch;
  if (k === 'used' && ch) { const rec = Math.max(0, ch - n0(r.used)); r.rec = rec; r.ok = Math.max(0, rec - n0(r.bad)); if (n0(r.bad) > rec) { r.bad = rec; r.ok = 0; } }
  else if (ch) { const rec = n0(r.rec); if (k === 'ok') r.bad = Math.max(0, rec - Math.min(n0(r.ok), rec)); else r.ok = Math.max(0, rec - Math.min(n0(r.bad), rec)); if (n0(r.ok) > rec) r.ok = rec; }
  else r.rec = n0(r.ok) + n0(r.bad);
  return r;
}
const newRow = (code, site, ch, l = {}) => ({ code, ch: ch || 0, used: l.used ?? '', rec: l.rec ?? '', ok: l.ok ?? '', bad: l.bad ?? 0, lot: l.lot ?? (rvLots(A(code), site)[0] || {}).lot ?? '', chk: checksFor(A(code)).map(() => !!l.ok) });

function RecoveryForm({ r, site, f, fl, dot }) {
  const ch = c => qtyIn(dot, c), L = loadFlight(f), fixed = ['pab_recup', 'escale'].includes(state.role) || !!r;
  const lq = r ? 0 : ch('ART-051');
  const [rows, setRows] = useState(() => (r && r.lines.length ? r.lines : RECUP_CODES().filter(c => ch(c) > 0).map(c => ({ code: c }))).map(l => newRow(l.code, site, l.ch ?? ch(l.code), l)));
  const [units, setUnits] = useState(() => r ? [] : ROULANT.filter(u => u.flight === L.id).map(u => ({ ref: u.ref, st: 'En maintenance' })));
  const loadedN = units.length;
  const [motif, setMotif] = useState(r ? r.motif : site === 'TNR' ? 'Retour normal' : 'Autre vol irrégulier');
  const [lg, setLg] = useState({ ok: '0', wash: String(lq), rep: '0' });
  const [add, setAdd] = useState('');
  const [msg, setMsg] = useState('Colonnes : Code, Utilisé, Écarté.');
  const others = RECUP_CODES().filter(c => !rows.some(l => l.code === c)), addCode = others.includes(add) ? add : others[0];
  const upd = (i, k, x) => setRows(rs => rs.map((r0, j) => j !== i ? r0 : ['used', 'ok', 'bad'].includes(k) ? rvCalc({ ...r0, [k]: x }, k) : { ...r0, [k]: x }));
  const template = () => downloadSheet('recuperation', [['Code', 'Désignation', 'Chargé', 'Utilisé', 'Écarté'], ...rows.map(x => [x.code, A(x.code).name, x.ch || '', '', 0])]);
  const importFile = file => readSheet(file, data => {
    const { out, errors } = parseImport(data, RECUP_CODES(), [['used', 'utilisé'], ['bad', 'écarté'], ['ok', 'utilisable']]); let n = 0;
    const next = [...rows];
    Object.entries(out).forEach(([c, o]) => {
      let i = next.findIndex(x => x.code === c);
      if (i < 0) { next.push(newRow(c, site, ch(c))); i = next.length - 1; }
      let x = next[i];
      if (o.bad != null) x = { ...x, bad: o.bad };
      if (o.used != null) x = rvCalc({ ...x, used: o.used }, 'used');
      if (o.ok != null && !x.ch) x = rvCalc({ ...x, ok: o.ok }, 'ok');
      next[i] = x; n++;
    });
    setRows(next);
    setMsg(<><strong>{n} ligne(s) importée(s)</strong>{errors.length ? ' • ' + errors.join(' ; ') : ''} — cochez les contrôles puis validez.</>);
  });
  const submit = () => {
    const lines = rows.map(x => ({ code: x.code, ch: x.ch, used: n0(x.used), ok: n0(x.ok), bad: n0(x.bad), lot: x.lot || '', dlc: x.lot ? ((rvLots(A(x.code), site).find(y => y.lot === x.lot) || {}).expiry || '') : '', checked: x.chk.every(Boolean) })).map(l => ({ ...l, rec: l.ok + l.bad }));
    for (const l of lines) {
      const a = A(l.code);
      if ([l.used, l.ok, l.bad].some(q => q < 0)) return toast(`${a.name} : quantités négatives interdites.`);
      if (l.ch && l.used + l.rec !== l.ch) return toast(`${a.name} : utilisé (${l.used}) + récupéré (${l.rec}) doit égaler le chargé (${l.ch}).`);
      if (l.ok > 0 && a.perishable && !l.lot) return toast(`${a.name} : choisissez le lot (il donne la date de péremption).`);
      if (l.ok > 0 && l.dlc && l.dlc < ISO_TODAY) return toast(`${a.name} : le lot ${l.lot} est périmé, la quantité doit être écartée.`);
      if (l.ok > 0 && !l.checked) return toast(`${a.name} : contrôle incomplet, cochez chaque point avant de déclarer des articles utilisables.`);
    }
    const g = { ok: n0(lg.ok), wash: n0(lg.wash), rep: n0(lg.rep) };
    if (g.ok < 0 || g.wash < 0 || g.rep < 0 || (lq && g.ok + g.wash + g.rep > lq)) return toast(`Linge : quantités positives${lq ? `, au plus le chargé (${lq})` : ''}.`);
    const kept = lines.filter(l => l.rec || l.used), U = r ? [] : units, hasL = lq || g.ok + g.wash + g.rep;
    if (!kept.length && !U.length && !hasL) return toast('Aucun article à enregistrer.');
    const normal = site === 'TNR' && motif === 'Retour normal', rs = recStoreRoul(site);
    if (!normal && recStore(site) === 'M1' && m1Frozen()) return toast(frozenMsg());
    let rc = r;
    if (!rc) { rc = { id: newId('RCP'), site, date: TODAY, flight: f.num, flightId: f.id, route: f.route, by: me(), createdBy: meName() }; RECOVERIES.unshift(rc); }
    Object.assign(rc, { motif, lines: kept.map(({ checked, ...l }) => l), status: normal ? 'Saisie' : kept.some(l => l.ok) ? 'En stock — décision attendue' : 'Décidée' });
    if (!normal) {
      const st = recStore(site); rc.store = st;
      kept.filter(l => l.ok).forEach(l => { const a = A(l.code); addStock(a, st, l.ok, { lot: l.lot || `REC-${rc.id.slice(-4)}`, expiry: l.dlc, rec: true }); a.recov[st] = (a.recov[st] || 0) + l.ok; logMove(rc.id, `Entrée récupérés (${motif}, vol ${f.num}, lot ${l.lot || '—'}) — état « récupéré »`, l.code, st, l.ok); });
    }
    if (r) return done(`${rc.id} modifiée.`);
    // matériel roulant : retour au magasin roulant du site avec l'état saisi (ou manquant)
    rc.roul = U;
    U.forEach(x => { const u = UNIT(x.ref), a = A(u.code), from = u.flight ? 'PREST_ROUL' : u.store; u.flight = '';
      if (x.st === 'Manquant') { if (realStore(from)) addStock(a, from, -1); if (BAD(u.state) && realStore(from)) a.blocked[from] = Math.max(0, (a.blocked[from] || 0) - 1); u.store = 'Manquant'; u.state = 'Manquant'; unitLog(u, `Manquant au retour du vol ${f.num} (${rc.id})`); logMove(rc.id, `Chariot ${u.ref} manquant au retour`, u.code, from, -1); return; }
      if (from !== rs) { if (BAD(u.state) && realStore(from)) a.blocked[from] = Math.max(0, (a.blocked[from] || 0) - 1); if (realStore(from)) addStock(a, from, -1); addStock(a, rs, 1); logMove(rc.id, `Chariot ${u.ref} récupéré à ${STORE(rs).short}`, u.code, rs, 1); }
      else if (BAD(u.state)) a.blocked[rs] = Math.max(0, (a.blocked[rs] || 0) - 1);
      u.store = rs; u.state = 'Utilisable'; unitLog(u, `Retour du vol ${f.num} à ${STORE(rs).short} (${rc.id})`); if (x.st !== 'Utilisable') setUnitState(u, x.st, `État au retour : ${x.st}`); });
    // linge : quantités par état ; le manquant sort du stock
    if (hasL) {
      const a = A('ART-051'), miss = lq ? lq - g.ok - g.wash - g.rep : 0, q = g.ok + g.wash + g.rep; rc.linge = { ch: lq, ...g, miss };
      if (rs !== 'PREST_ROUL' && q) { addStock(a, 'PREST_ROUL', -q); addStock(a, rs, q); }
      if (miss) { addStock(a, 'PREST_ROUL', -miss); logMove(rc.id, `Linge manquant au retour du vol ${f.num}`, a.code, 'PREST_ROUL', -miss); }
      lingeSet(a, rs, 'En lavage', g.wash, `Retour du vol ${f.num}`); lingeSet(a, rs, 'En réparation', g.rep, `Retour du vol ${f.num}`);
      if (lq) LINGE_VOLS.push({ flight: f.num, date: TODAY, out: lq, back: lq - miss, cr: rc.id });
    }
    NOTIFS.unshift({ to: 'PAB', date: now(), text: `Récupération ${rc.id} (${site}, vol ${f.num}, ${motif}) contrôlée : ${kept.map(l => `${A(l.code).name} utilisé ${l.used}, ${l.ok} utilisable(s) / ${l.bad} écarté(s)`).join(', ') || 'aucun consommable'}${U.length ? ` ; chariots : ${U.map(x => `${x.ref} ${x.st.toLowerCase()}`).join(', ')}` : ''}${rc.linge ? ` ; linge : ${rc.linge.wash} en lavage, ${rc.linge.rep} en réparation, ${rc.linge.miss} manquant(s)` : ''}.` });
    done(normal ? `${rc.id} enregistrée : consommables à affecter en fin de journée aux dotations du ${TOMORROW}.` : `${rc.id} enregistrée${kept.some(l => l.ok) ? ` : ${sum(kept, l => l.ok)} article(s) entrés en stock ${STORE(rc.store).short} (état « récupéré »), décision attendue` : ''}.`);
  };
  const num = (i, k, ro) => <input type="number" min="0" value={rows[i][k]} readOnly={ro} tabIndex={ro ? -1 : undefined} onChange={e => upd(i, k, e.target.value)} className={`${INP} font-semibold ${ro ? 'bg-slate-100' : ''}`} />;
  return (
    <>
      <Stepper steps={RECUP_STEPS} cur={1} />
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Site">{fixed ? <Static>{site}</Static> : <Select value={site} onChange={x => openRecoveryForm({ site: x })} opts={['TNR', ...ESCALES]} />}</Field>
        <Field label="Vol de provenance">{r ? <Static>{flightLabel(f)}</Static> : <Select value={f.id} onChange={x => openRecoveryForm({ site, fid: x })} opts={fl.map(x => [x.id, flightLabel(x)])} />}</Field>
        <Field label="Motif"><Select value={motif} onChange={setMotif} opts={RECUP_MOTIFS} /></Field>
      </div>
      <div className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
        <span className="font-semibold">Import Excel :</span><Mini on={template}>Modèle</Mini>
        <label className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold cursor-pointer">Importer<input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { importFile(e.target.files[0]); e.target.value = ''; }} /></label>
        <span className="text-slate-500">{msg}</span>
      </div>
      <H3>Consommables récupérables</H3>
      <div className="space-y-2">
        {rows.map((x, i) => { const a = A(x.code), lots = a.perishable ? rvLots(a, site) : []; return (
          <div key={x.code} className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2"><span><ArtLabel code={x.code} /></span><span className="text-[11px] text-slate-500">Chargé sur la rotation : <strong>{x.ch ? fmt(x.ch) : '—'}</strong></span><button type="button" onClick={() => setRows(rs => rs.filter((y, j) => j !== i))} className="text-xs text-slate-400 hover:text-red-600">Retirer (absent)</button></div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <Field label="Utilisé à bord">{num(i, 'used')}</Field>
              <Field label="Récupéré (calculé)">{num(i, 'rec', true)}</Field>
              <Field label="dont utilisable">{num(i, 'ok')}</Field>
              <Field label="dont écarté">{num(i, 'bad')}</Field>
              {a.perishable ? <Field label="Lot (date de péremption)"><select value={x.lot} onChange={e => upd(i, 'lot', e.target.value)} className={INP}>{lots.length ? lots.map(y => <option key={y.lot} value={y.lot}>{y.lot} — {y.expiry ? frDate(y.expiry) : 'sans date'}</option>) : <option value="">aucun lot</option>}</select></Field> : <div />}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]"><span className="font-semibold">Contrôle :</span>{checksFor(a).map((t, k) => <label key={t} className="flex items-center gap-1"><input type="checkbox" checked={x.chk[k]} onChange={e => upd(i, 'chk', x.chk.map((c, j) => j === k ? e.target.checked : c))} /> {t}</label>)}</div>
          </div>
        ); })}
      </div>
      {others.length > 0 && <div className="flex flex-wrap items-end gap-2"><div className="w-72"><Select value={addCode} onChange={setAdd} opts={others.map(c => [c, `${c} — ${A(c).name}`])} /></div><Mini on={() => setRows(rs => [...rs, newRow(addCode, site, ch(addCode))])}>+ Ajouter un article</Mini></div>}
      {!r && <>
        <H3>Matériel roulant revenu</H3>
        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
          <UnitPicker pool={ROULANT.filter(u => u.state !== 'Manquant' && u.store !== 'TRANSIT').map(u => u.ref)} value={units} onChange={setUnits} withState states={['En maintenance', 'Utilisable', 'En réparation', 'Manquant']} stDefault="En maintenance"
            hint={loadedN ? `${loadedN} unité(s) chargée(s) sur la rotation, ajoutées automatiquement` : 'aucune unité enregistrée à bord : cherchez les références revenues'} />
        </div>
        <H3>Linge revenu</H3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <Field label="Chargé"><Static>{lq ? `${lq} ${A('ART-051').unit}` : 'non chargé'}</Static></Field>
          <Field label="Utilisable"><Input type="number" value={lg.ok} onChange={x => setLg(s => ({ ...s, ok: x }))} /></Field>
          <Field label="En lavage"><Input type="number" value={lg.wash} onChange={x => setLg(s => ({ ...s, wash: x }))} /></Field>
          <Field label="En réparation"><Input type="number" value={lg.rep} onChange={x => setLg(s => ({ ...s, rep: x }))} /></Field>
          <div className="text-[11px] text-slate-500">{lq ? 'Manquant = chargé − (utilisable + lavage + réparation)' : ''}</div>
        </div>
      </>}
      <Foot><Btn k="pri" on={submit}>Valider le contrôle & enregistrer</Btn></Foot>
    </>
  );
}
export function openRecoveryForm(o = {}) {
  const r = o.rid ? RECOVERIES.find(x => x.id === o.rid) : null;
  const site = r ? r.site : o.site || mySite();
  const fl = FLIGHTS.filter(f => f.date === TODAY && dest(f) === site && isPast(f));
  const f = r ? FL(r.flightId) : FL(o.fid) || fl[0];
  if (!f) return toast(`Aucun vol arrivé aujourd'hui à ${site}.`);
  const L = loadFlight(f), dot = L.load ? dotationFor(L) : [];
  openModal(r ? `Modifier la récupération ${r.id} (brouillon)` : `Récupération après vol — ${site}`, `${flightLabel(f)} • rotation ${rotRoute(f)}. Les articles récupérables chargés sont pré-remplis : retirez ceux qui ne sont pas revenus. Saisissez l'utilisé à bord : le récupéré et l'utilisable se calculent (récupéré = utilisable + écarté). La date de péremption vient du lot.`,
    () => <RecoveryForm key={`${site}|${f.id}`} r={r} site={site} f={f} fl={fl} dot={dot} />);
}

function useRecoveryDecision({ r }) {
  const vols = FLIGHTS.filter(x => !isPast(x) && [TODAY, TOMORROW].includes(x.date) && (r.site === 'TNR' ? x.load : orig(x) === r.site)).map(x => [x.id, flightLabel(x)]);
  const [dec, setDec] = useState(() => r.lines.map(() => ({ k: 'Maintenir en stock', fid: '' })));
  const setD = (i, k, x) => setDec(s => s.map((y, j) => j === i ? { ...y, [k]: x } : y));
  const save = () => {
    const st = r.store, out = { ret: [], vol: {} };
    for (const [i, l] of r.lines.entries()) if (l.ok && !l.dec && dec[i].k === 'Affecter à un vol' && !dec[i].fid) return toast(`${A(l.code).name} : choisissez le vol.`);
    r.lines.forEach((l, i) => {
      if (!l.ok || l.dec) return;
      const { k, fid } = dec[i];
      if (k === 'Maintenir en stock') { const a = A(l.code); a.recov[st] = Math.max(0, (a.recov[st] || 0) - l.ok); l.dec = { kind: k, detail: 'état normal, sortie selon la péremption (FEFO)', by: me() }; logMove(r.id, 'Récupéré → stock normal (maintien)', l.code, st, 0); }
      else if (k === 'Retour au magasin central') { out.ret.push({ code: l.code, qty: l.ok }); l.dec = { kind: k, by: me() }; }
      else { (out.vol[fid] = out.vol[fid] || []).push({ code: l.code, qty: l.ok }); l.dec = { kind: k, detail: flightLabel(FL(fid)), by: me() }; }
    });
    const mk = (kind, lines, extra) => { const s = { id: newId('SOR'), kind, store: st, recup: r.id, trigger: `Décision ${me()}`, by: me(), createdBy: meName(), date: now(), status: 'À exécuter', validatedBy: me(), lines, ...extra }; SORTIES.unshift(s); NOTIFS.unshift({ to: ESCALES.includes(st) ? st : st === 'PREST_ESD' ? 'PREST' : 'M1', date: now(), text: `À sortir : ${lines.map(l => `${l.qty} × ${A(l.code).name}`).join(', ')} (${kind}, récupération ${r.id}). Confirmez dans « Sorties de stock ».` }); return s.id; };
    const ids = [];
    if (out.ret.length) ids.push(mk('Retour au magasin central (récupéré)', out.ret, { dest: 'M1' }));
    Object.entries(out.vol).forEach(([fid, lines]) => { const fl = FL(fid); if (fl.load) lines.forEach(l => fl.recovered[l.code] = (fl.recovered[l.code] || 0) + l.qty); ids.push(mk('Affectation à un vol (récupéré)', lines, { flight: flightLabel(fl), flightId: fid })); });
    r.status = r.lines.every(l => !l.ok || l.dec) ? 'Décidée' : r.status;
    done(`Décisions enregistrées pour ${r.id}${ids.length ? ` : sorties ${ids.join(', ')} à confirmer` : ''}.`);
  };
  return { vols, dec, setD, save };
}
function RecoveryDetail({ id }) {
  const r = RECOVERIES.find(x => x.id === id), canDec = r.status === 'En stock — décision attendue' && can('recup_decision');
  const D = useRecoveryDecision({ r }), draft = r.status === 'Saisie' && isCreator(r);
  return (
    <>
      {isNormalTNR(r) ? <Stepper steps={['Saisie & contrôle', 'Affectation aux dotations du lendemain']} cur={r.status === 'Saisie' ? 2 : 3} /> : <Stepper steps={RECUP_STEPS} cur={recupStep(r)} />}
      <KV pairs={[['Motif', r.motif], ['Saisi par', r.by], ['Statut', <Pill>{r.status}</Pill>], ["Magasin d'entrée", r.store ? STORE(r.store).short : isNormalTNR(r) ? 'aucun (affectation)' : '—'], ['Affectation', r.assigned || '—'], ['Justification', r.just || '—']]} />
      {r.lines.length
        ? <Table heads={['Article', '>Chargé', '>Utilisé à bord', '>Récupéré', '>Utilisable', '>Écarté', 'Péremption', 'Décision']}
          rows={r.lines.map((l, i) => [<ArtLabel code={l.code} />, l.ch ? fmt(l.ch) : '—', l.used != null ? fmt(l.used) : '—', fmt(l.rec), fmt(l.ok), fmt(l.bad), frDate(l.dlc),
            l.dec ? <><Pill>{l.dec.kind}</Pill>{l.dec.detail && <div className="text-[10px] text-slate-500">{l.dec.detail}</div>}</>
              : canDec && l.ok ? <><Select value={D.dec[i].k} onChange={x => D.setD(i, 'k', x)} opts={RECUP_DEC} /><div className="mt-1"><Select value={D.dec[i].fid} onChange={x => D.setD(i, 'fid', x)} opts={D.vols.length ? [['', '— choisir —'], ...D.vols] : [['', 'aucun vol à venir']]} /></div><div className="text-[10px] text-slate-400">vol utilisé si « Affecter à un vol »</div></> : '—'])} />
        : <div className="text-slate-500">Lignes saisies après autorisation.</div>}
      {(r.roul || []).length > 0 && <><H3>Chariots</H3><Table heads={['Référence', 'État au retour', 'État actuel']} rows={r.roul.map(x => { const u = UNIT(x.ref); return { on: () => openUnit(x.ref), c: [<Mono>{x.ref}</Mono>, <Pill>{x.st}</Pill>, <Pill>{u.flight ? 'À bord' : u.state}</Pill>] }; })} /></>}
      {r.linge && <><H3>Linge</H3><KV pairs={[['Chargé', r.linge.ch], ['Utilisable', r.linge.ok], ['En lavage', r.linge.wash], ['En réparation', r.linge.rep], ['Manquant', r.linge.miss]]} /></>}
      {canDec && <Actions><Btn k="pri" on={D.save}>Enregistrer les décisions</Btn></Actions>}
      {draft && <Actions><Btn k="red" on={() => deleteDraft('recup', id)}>Supprimer le brouillon</Btn><Btn k="pri" on={() => openRecoveryForm({ rid: id })}>Modifier</Btn></Actions>}
    </>
  );
}
export function openRecovery(id) {
  const r = RECOVERIES.find(x => x.id === id);
  openModal(`Récupération ${r.id}`, `Site ${r.site} • vol ${r.flight} (${r.route}) • ${r.date}`, () => <RecoveryDetail id={id} />);
}

// ----- Affectation des retours normaux TNR aux dotations du lendemain -----
function AssignForm() {
  const [ctx] = useState(() => {
    const recs = RECOVERIES.filter(r => r.date === TODAY && r.status === 'Saisie' && isNormalTNR(r)), tot = {};
    recs.forEach(r => r.lines.forEach(l => { if (l.ok > 0) tot[l.code] = (tot[l.code] || 0) + l.ok; }));
    const fl = FLIGHTS.filter(f => f.date === TOMORROW && f.load && !f.prepared);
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

// ----- v5.3 — Articles récupérables & contrôles par article -----
function setRecup(code, on) { const a = A(code); a.recup = on; a.history.unshift(`${TODAY} — ${on ? 'Ajouté à' : 'Retiré de'} la liste des articles récupérables par ${me()}`); refresh(); toast(`${a.name} ${on ? 'ajouté à' : 'retiré de'} la liste des articles récupérables.`); }
export function Recuperables() {
  const ed = state.role === 'pab_dot', list = ARTICLES.filter(a => a.active && a.recup && !a.reuse), free = ARTICLES.filter(a => a.active && !a.reuse && !a.recup);
  const [add, setAdd] = useState('');
  const yes = v => v ? <span className="text-emerald-700 font-semibold">Oui</span> : <span className="text-slate-400">Non</span>;
  const addCode = free.some(a => a.code === add) ? add : (free[0] || {}).code;
  return (
    <>
      <PageHead crumb="Prestations à bord › Articles récupérables" title="Articles récupérables"
        sub="Liste tenue par le responsable des dotations, qui peut aussi modifier la fiche de l'article (emballage, date limite, chaîne du froid…). Ces articles sont pré-remplis dans le formulaire de récupération ; les points de contrôle affichés en découlent. Le matériel roulant et le linge sont toujours récupérés."
        actions={ed && <Btn k="pri" on={() => openArticleForm('', { recup: true })}>+ Nouvel article récupérable</Btn>} />
      <Table heads={['Article', 'Famille', 'Unité', 'Sous emballage', 'Date limite (lot)', 'Chaîne du froid', 'Points de contrôle', '']} empty="Aucun article récupérable."
        rows={list.map(a => ({ on: () => openArticle(a.code), c: [<ArtLabel code={a.code} />, a.cat, a.unit, yes(a.pack), yes(a.perishable), yes(a.cold),
          checksFor(a).map(t => <span key={t} className="inline-block mr-1 mb-1 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold">{t}</span>),
          ed ? <div className="flex gap-1 justify-end"><Mini on={() => openArticleForm(a.code)}>Modifier la fiche</Mini><Mini on={() => setRecup(a.code, false)}>Retirer</Mini></div> : ''] }))} />
      {ed && free.length > 0 && (
        <Card title="Ajouter un article existant à la liste">
          <div className="flex flex-wrap items-end gap-2"><div className="w-80"><Select value={addCode} onChange={setAdd} opts={free.map(a => [a.code, `${a.code} — ${a.name}`])} /></div><Btn k="pri" on={() => setRecup(addCode, true)}>Ajouter</Btn></div>
        </Card>
      )}
    </>
  );
}
