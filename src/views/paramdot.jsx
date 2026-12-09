// v5 — Paramétrage des dotations (service PAB) & estimation tactique.
import { useState } from 'react';
import { state, openModal, toast, done, tabOf, refresh } from '../store';
import { TODAY, ARTICLES, FLIGHTS, NOTIFS, CAPA, TYPES_VOL, SERVICES, TRANCHES, trancheOf, ETAPES, DOT_STD, CONSO_V, consoAt } from '../data/db';
import { A, fmt, me, can, now, parseFr } from '../lib/helpers';
import { downloadCsv, downloadSheet, readSheet } from '../lib/files';
import { HBarChart, LegendItem } from '../components/charts';
import { PageHead, Card, Table, Btn, Mini, Mono, ArtLabel, LinesTxt, VTabs, Tabs, Field, Input, Select, Foot, H3, Box, Note, LineEditor, useLines, useForm, ART_QTY } from '../components/ui';

const ratioTxt = (c, r) => r >= 1 || !r ? `${+r.toFixed(2)} par personne` : `1 ${A(c).unit} pour ${Math.round(1 / r)} pers.`;
const CONSO_CODES = () => ARTICLES.filter(a => a.active && !a.reuse).map(a => a.code);
const SM = 'frappe-input px-2 py-1';
const replaceArr = (arr, next) => arr.splice(0, arr.length, ...next);

export function ParamDot() {
  const v = 'param_dot', t = tabOf(v, 'conso'), ed = can('dot_param'), cv = consoAt(TODAY);
  return (
    <>
      <PageHead crumb="Prestations à bord › Paramétrage des dotations" title="Paramétrage des dotations"
        sub="Dotation d'une étape = consommables par personne servie selon sa tranche horaire (et les règles propres au trajet, au type de vol ou à l'appareil), calculés sur la capacité maximale ; plus le matériel standard de la rotation (appareil, type de vol). Toute modification des quantités crée une nouvelle version avec sa date de validité." />
      {!ed && <Box className="bg-slate-50 border-slate-200 text-xs">Consultation : le paramétrage est réservé au responsable des dotations (droit « Paramétrer les dotations »).</Box>}
      <VTabs v={v} cur={t} items={[['conso', 'Consommables & règles par trajet'], ['std', 'Dotation standard (matériel)'], ['tranches', 'Tranches horaires'], ['capa', 'Appareils & types de vol'], ['estim', 'Estimation tactique']]} />
      {t === 'conso' ? <>
        <Card title={`Consommables de base par personne servie et par tranche — version applicable : ${cv.version} (depuis le ${cv.from})`} extra={ed && <Mini on={() => openConsoForm()}>+ Nouvelle version</Mini>}>
          <Table heads={['Article', ...SERVICES]} rows={CONSO_CODES().map(c => [<ArtLabel code={c} />, ...SERVICES.map(sv => cv.conso[sv] && cv.conso[sv][c] ? ratioTxt(c, cv.conso[sv][c]) : <span className="text-slate-300">—</span>)])} />
        </Card>
        <Card title="Règles par trajet (étape), tranche, type de vol ou appareil">
          <Table heads={['Trajet (étape)', 'Tranche', 'Type de vol', 'Appareil', 'Article', '>Par personne', 'Commentaire']} empty="Aucune règle : seules les quantités de base s'appliquent."
            rows={(cv.rules || []).map(r => [r.etape === '*' ? 'Toutes' : <strong>{r.etape}</strong>, r.service === '*' ? 'Toutes' : r.service, r.type === '*' ? 'Tous' : r.type, r.ac === '*' ? 'Tous' : r.ac, <ArtLabel code={r.code} />, +(+r.r).toFixed(3), r.note || ''])} />
          <Note>Une règle remplace la quantité de base de l'article pour les étapes qu'elle vise (0 = article retiré). Si plusieurs règles s'appliquent, la plus précise l'emporte ; une règle sur un trajet prime sur les autres critères. Les règles font partie de la version.</Note>
        </Card>
        <Card title="Versions du paramétrage">
          <Table heads={['Version', 'Applicable à partir du', 'Créée par', '>Règles', 'Origine']} rows={[...CONSO_V].reverse().map(x => [<Mono>{x.version}</Mono>, x.from, x.by, (x.rules || []).length, x.note])} />
        </Card>
      </> : t === 'std' ? (
        <Card title="Dotation standard (matériel chargé une fois par rotation) par appareil et type de vol" extra={ed && <Mini on={openStdForm}>+ Nouvelle version</Mini>}>
          <Table heads={['Réf.', 'Appareil', 'Type de vol', 'Version', 'Validité', 'Approuvée par', 'Articles']} rows={DOT_STD.map(x => [<Mono>{x.id}</Mono>, x.ac, x.type, x.version, `${x.from} → ${x.to}`, x.approved, <LinesTxt lines={x.lines} />])} />
        </Card>
      ) : t === 'tranches' ? <Tranches ed={ed} /> : t === 'capa' ? <><Appareils ed={ed} /><TypesVol ed={ed} /><Note>Données fictives à confirmer par le service PAB. Un appareil ou un type utilisé par le programme des vols ne peut être ni renommé ni supprimé.</Note></> : <EstimTactique ed={ed} />}
    </>
  );
}

// ----- Tranches horaires (édition locale, enregistrée en une fois) -----
function Tranches({ ed }) {
  const [rows, setRows] = useState(() => TRANCHES.map(x => ({ ...x })));
  const upd = (i, k, x) => setRows(rs => rs.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const del = i => { if (rows.length < 2) return toast('Il faut au moins une tranche.'); setRows(rs => rs.filter((r, j) => j !== i)); toast('Tranche retirée : enregistrez pour appliquer.'); };
  const save = () => {
    const n = rows.map(x => ({ ...x, service: x.service.trim() })).sort((x, y) => x.from.localeCompare(y.from));
    if (n.some(x => !/^\d{2}:\d{2}$/.test(x.from) || !/^\d{2}:\d{2}$/.test(x.to) || x.to < x.from || !x.service)) return toast('Heures au format HH:MM, fin après début, service renseigné.');
    for (let i = 1; i < n.length; i++) if (n[i].from <= n[i - 1].to) return toast(`Les tranches ${n[i - 1].from}–${n[i - 1].to} et ${n[i].from}–${n[i].to} se chevauchent.`);
    replaceArr(TRANCHES, n); replaceArr(SERVICES, [...new Set(n.map(x => x.service))]); FLIGHTS.forEach(f => f.service = trancheOf(f.dep));
    done('Tranches horaires enregistrées : services des vols recalculés.');
  };
  return (
    <>
      <Card title="Tranches horaires (heure de départ de chaque étape → service)" extra={ed && <><Mini on={() => setRows(rs => [...rs, { from: '00:00', to: '03:59', service: 'Collation' }])}>+ Ajouter une tranche</Mini><Mini on={save}>Enregistrer</Mini></>}>
        <Table heads={['De', 'À', 'Service', '']} rows={rows.map((x, i) => ed
          ? [<input value={x.from} onChange={e => upd(i, 'from', e.target.value)} className={`w-24 ${SM}`} />, <input value={x.to} onChange={e => upd(i, 'to', e.target.value)} className={`w-24 ${SM}`} />,
            <input value={x.service} list="svList" onChange={e => upd(i, 'service', e.target.value)} className={`w-48 ${SM}`} />, <Mini on={() => del(i)}>Supprimer</Mini>]
          : [x.from, x.to, x.service, ''])} />
        <datalist id="svList">{SERVICES.map(x => <option key={x} value={x} />)}</datalist>
      </Card>
      <Note>Chaque étape d'une rotation est servie selon la tranche de son heure de départ. Un nouveau nom de service crée une nouvelle colonne de consommables (à renseigner dans une nouvelle version).</Note>
    </>
  );
}
// ----- Appareils -----
function Appareils({ ed }) {
  const [rows, setRows] = useState(() => Object.entries(CAPA).map(([k, x]) => ({ k, k0: k, pax: String(x.pax), crew: String(x.crew) })));
  const usedAc = k => FLIGHTS.filter(f => f.ac === k).length;
  const upd = (i, k, x) => setRows(rs => rs.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const add = () => { let n = 1; while (rows.some(r => r.k === 'NOUVEAU-' + n)) n++; setRows(rs => [...rs, { k: 'NOUVEAU-' + n, pax: '0', crew: '0' }]); };
  const del = r => {
    if (r.k0 && (usedAc(r.k0) + DOT_STD.filter(x => x.ac === r.k0).length)) return toast(`${r.k0} est utilisé (programme des vols ou dotation standard) : suppression impossible.`);
    setRows(rs => rs.filter(x => x !== r)); toast(`Appareil ${r.k} supprimé.`);
  };
  const save = () => {
    const keys = rows.map(r => r.k.trim());
    if (keys.some(k => !k) || new Set(keys).size !== keys.length) return toast("Codes d'appareil vides ou en double.");
    if (rows.some(r => !+r.pax && !+r.crew)) return toast("Renseignez la capacité passagers et l'équipage.");
    Object.keys(CAPA).forEach(k => delete CAPA[k]);
    rows.forEach((r, i) => CAPA[keys[i]] = { pax: +r.pax || 0, crew: +r.crew || 0 });
    done('Appareils enregistrés.');
  };
  return (
    <Card title="Appareils (la dotation est toujours calculée sur la capacité maximale)" extra={ed && <><Mini on={add}>+ Ajouter un appareil</Mini><Mini on={save}>Enregistrer</Mini></>}>
      <Table heads={['Appareil', '>Passagers (capacité max)', '>Équipage', '>Vols au programme', '']} rows={rows.map((r, i) => ed
        ? [r.k0 && usedAc(r.k0) ? <strong>{r.k}</strong> : <input value={r.k} onChange={e => upd(i, 'k', e.target.value)} className={`w-32 ${SM}`} />,
          <input type="number" min="0" value={r.pax} onChange={e => upd(i, 'pax', e.target.value)} className={`w-24 text-right ${SM}`} />,
          <input type="number" min="0" value={r.crew} onChange={e => upd(i, 'crew', e.target.value)} className={`w-24 text-right ${SM}`} />, usedAc(r.k0), <Mini on={() => del(r)}>Supprimer</Mini>]
        : [r.k, r.pax, r.crew, usedAc(r.k), ''])} />
    </Card>
  );
}
// ----- Types de vol -----
function TypesVol({ ed }) {
  const [rows, setRows] = useState(() => TYPES_VOL.map(x => ({ ...x, n0: x.name, extra: String(x.extra) })));
  const usedTy = n => FLIGHTS.filter(f => f.type === n).length;
  const upd = (i, k, x) => setRows(rs => rs.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const del = r => {
    if (r.n0 && (FLIGHTS.some(f => f.type === r.n0) || DOT_STD.some(x => x.type === r.n0))) return toast(`Le type « ${r.n0} » est utilisé : suppression impossible.`);
    setRows(rs => rs.filter(x => x !== r)); toast(`Type « ${r.name} » supprimé.`);
  };
  const save = () => {
    const n = rows.map(r => ({ name: r.name.trim(), base: r.base, extra: +r.extra || 0, note: r.note || '' }));
    if (n.some(x => !x.name) || new Set(n.map(x => x.name)).size !== n.length) return toast('Noms de type vides ou en double.');
    replaceArr(TYPES_VOL, n); done('Types de vol enregistrés.');
  };
  return (
    <Card title="Types de vol" extra={ed && <><Mini on={() => setRows(rs => [...rs, { name: 'Nouveau type', base: 'crew', extra: '0', note: '' }])}>+ Ajouter un type</Mini><Mini on={save}>Enregistrer</Mini></>}>
      <Table heads={['Type', 'Personnes servies', '>+ nombre fixe', 'Commentaire', '>Vols au programme', '']} rows={rows.map((r, i) => ed
        ? [r.n0 && usedTy(r.n0) ? <strong>{r.name}</strong> : <input value={r.name} onChange={e => upd(i, 'name', e.target.value)} className={`w-32 ${SM}`} />,
          <Select value={r.base} onChange={x => upd(i, 'base', x)} opts={[['pax', 'Capacité passagers'], ['crew', 'Équipage']]} />,
          <input type="number" min="0" value={r.extra} onChange={e => upd(i, 'extra', e.target.value)} className={`w-20 text-right ${SM}`} />,
          <input value={r.note || ''} onChange={e => upd(i, 'note', e.target.value)} className={`w-full ${SM}`} />, usedTy(r.n0), <Mini on={() => del(r)}>Supprimer</Mini>]
        : [r.name, r.base === 'pax' ? 'Capacité passagers' : 'Équipage', r.extra, r.note || '', usedTy(r.name), ''])} />
    </Card>
  );
}

// ----- Consommables : nouvelle version (base + règles par trajet) -----
const newRule = () => ({ etape: ETAPES()[0], service: '*', type: '*', ac: '*', code: CONSO_CODES()[0], r: '1', note: '' });
function ConsoForm({ pre }) {
  const cv = consoAt(TODAY), base = pre || cv.conso;
  const [v, bind] = useForm({ from: '01/01/2027', note: pre ? "Ajustement issu de l'estimation tactique" : 'Révision du paramétrage' });
  const [vals, setVals] = useState(() => Object.fromEntries(SERVICES.flatMap(sv => CONSO_CODES().map(c => [`${sv}|${c}`, String(+((base[sv] || {})[c] || 0).toFixed(3))]))));
  const [rules, setRules] = useState(() => (cv.rules || []).map(r => ({ ...r, r: String(+(+r.r).toFixed(3)) })));
  const [msg, setMsg] = useState('Colonnes : Tranche, Code, Par personne.');
  const updR = (i, k, x) => setRules(rs => rs.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const template = () => downloadSheet('consommables_par_tranche', [['Tranche', 'Code', 'Désignation', 'Par personne'], ...SERVICES.flatMap(sv => CONSO_CODES().map(c => [sv, c, A(c).name, (cv.conso[sv] || {})[c] || 0]))]);
  const importFile = f => readSheet(f, rows => {
    const [h, ...data] = rows, ix = n => h.findIndex(x => String(x).toLowerCase().startsWith(n)); let ok = 0; const err = [], nv = { ...vals };
    data.forEach((r, i) => { const k = `${String(r[ix('tranche')]).trim()}|${String(r[ix('code')]).trim().toUpperCase()}`, x = Number(String(r[ix('par')]).replace(',', '.'));
      if (!(k in nv) || isNaN(x) || x < 0) return err.push(`ligne ${i + 2}`); nv[k] = String(x); ok++; });
    setVals(nv); setMsg(<><strong>{ok} valeur(s) importée(s)</strong>{err.length ? ` • rejetées : ${err.join(', ')}` : ''}</>);
  });
  const save = () => {
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(v.from) || parseFr(v.from) <= parseFr(TODAY)) return toast("Date de validité : JJ/MM/AAAA, postérieure à aujourd'hui.");
    const conso = {}; SERVICES.forEach(sv => { conso[sv] = {}; CONSO_CODES().forEach(c => { const x = +vals[`${sv}|${c}`] || 0; if (x) conso[sv][c] = x; }); });
    const n = CONSO_V.length + 1, nv = { id: `CV-V${n}`, version: `V${n}`, from: v.from, by: me(), note: v.note, conso, rules: rules.map(r => ({ ...r, r: +r.r || 0 })) };
    CONSO_V.push(nv); NOTIFS.unshift({ to: 'PREST', date: now(), text: `Nouvelle version ${nv.version} du paramétrage des dotations applicable à partir du ${v.from}.` });
    done(`Version ${nv.version} créée, applicable à partir du ${v.from} (${nv.rules.length} règle(s) par trajet).`);
  };
  const sel = (i, k, opts) => <Select value={rules[i][k]} onChange={x => updR(i, k, x)} opts={opts} />;
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3"><Field label="Applicable à partir du"><Input {...bind('from')} /></Field><Field label="Origine / commentaire"><Input {...bind('note')} /></Field></div>
      <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
        <span className="font-semibold">Import Excel :</span><Mini on={template}>Télécharger le modèle</Mini>
        <label className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold cursor-pointer">Importer un fichier<input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { importFile(e.target.files[0]); e.target.value = ''; }} /></label>
        <span className="text-[11px] text-slate-500">{msg}</span>
      </div>
      <H3>Quantités de base par tranche</H3>
      <Table heads={['Article', ...SERVICES]} rows={CONSO_CODES().map(c => [<ArtLabel code={c} />, ...SERVICES.map(sv => <input type="number" step="0.01" min="0" value={vals[`${sv}|${c}`]} onChange={e => setVals(s => ({ ...s, [`${sv}|${c}`]: e.target.value }))} className={`w-20 text-right ${SM}`} />)])} />
      <H3>Règles par trajet (étape), tranche, type de vol, appareil</H3>
      <div className="grid grid-cols-12 gap-1.5 text-[10px] uppercase font-semibold text-slate-500"><div className="col-span-2">Trajet</div><div className="col-span-2">Tranche</div><div className="col-span-1">Type</div><div className="col-span-1">Appareil</div><div className="col-span-3">Article</div><div className="col-span-1">Par pers.</div><div className="col-span-1">Note</div></div>
      <div className="space-y-1.5">
        {rules.map((r, i) => (
          <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
            <div className="col-span-2">{sel(i, 'etape', [['*', 'Toutes étapes'], ...ETAPES()])}</div>
            <div className="col-span-2">{sel(i, 'service', [['*', 'Toutes tranches'], ...SERVICES])}</div>
            <div className="col-span-1">{sel(i, 'type', [['*', 'Tous'], ...TYPES_VOL.map(t => t.name)])}</div>
            <div className="col-span-1">{sel(i, 'ac', [['*', 'Tous'], ...Object.keys(CAPA)])}</div>
            <div className="col-span-3">{sel(i, 'code', CONSO_CODES().map(c => [c, `${c} — ${A(c).name}`]))}</div>
            <div className="col-span-1"><input type="number" step="0.01" min="0" value={r.r} onChange={e => updR(i, 'r', e.target.value)} className="w-full text-right frappe-input px-1.5 py-1 text-xs" /></div>
            <div className="col-span-1"><input value={r.note || ''} onChange={e => updR(i, 'note', e.target.value)} className="w-full frappe-input px-1.5 py-1 text-xs" /></div>
            <div className="col-span-1 text-right"><button type="button" onClick={() => setRules(rs => rs.filter((x, j) => j !== i))} className="text-slate-400 hover:text-red-600 text-xs">Retirer</button></div>
          </div>
        ))}
      </div>
      <Mini on={() => setRules(rs => [...rs, newRule()])}>+ Ajouter une règle</Mini>
      <Foot><Btn k="pri" on={save}>Créer la version</Btn></Foot>
    </>
  );
}
const openConsoForm = pre => openModal(`Nouvelle version V${CONSO_V.length + 1} — consommables & règles par trajet`, 'Quantité par personne servie (0,5 = une unité pour deux personnes ; 0,042 = une boîte de 24 pour 24 personnes).', () => <ConsoForm pre={pre} />);

function StdForm() {
  const cols = ART_QTY(ARTICLES.filter(a => a.reuse).map(a => a.code));
  const [v, bind] = useForm({ ac: Object.keys(CAPA)[0], type: TYPES_VOL[0].name, ver: 'V4', from: '01/01/2027', to: '30/06/2027', appr: 'Resp. des dotations PAB + service PNC' });
  const [lines, setLines, read] = useLines(cols, [{ code: 'ART-088', qty: 1 }]);
  const save = () => {
    const ver = v.ver.trim();
    DOT_STD.push({ id: `DS-${v.ac}-${v.type.toUpperCase().slice(0, 6)}-${ver}`, ac: v.ac, type: v.type, version: ver, from: v.from, to: v.to, approved: v.appr, lines: read().filter(l => l.qty > 0) });
    done(`Dotation standard ${v.ac} / ${v.type} ${ver} enregistrée.`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Appareil"><Select {...bind('ac')} opts={Object.keys(CAPA)} /></Field>
        <Field label="Type de vol"><Select {...bind('type')} opts={TYPES_VOL.map(t => t.name)} /></Field>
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
const openStdForm = () => openModal('Nouvelle version de dotation standard (matériel)', "Matériel chargé une fois par rotation, selon l'appareil et le type de vol ; chaque vol utilise la version applicable à sa date.", () => <StdForm />);

// Estimation tactique : consommation observée sur les mois précédents (FICTIF), proposée comme nouvelle version
const obsRatio = (sv, c, m) => { const r = (consoAt(TODAY).conso[sv] || {})[c] || 0, h = [...(sv + c)].reduce((t, ch) => t + ch.charCodeAt(0), 0); return r * (0.74 + ((h + m * 7) % 27) / 100); };
// v5.7 — filtre et tri sur chaque colonne + histogramme construit à partir des lignes filtrées
const ET_NUM0 = () => ({ op: '', a: '', b: '' });
const etF = () => state.etF || (state.etF = { sv: '', art: '', par: ET_NUM0(), obs: ET_NUM0(), ec: ET_NUM0(), prop: '', sort: '', dir: 1 });
function etAllRows() {
  const m = state.estMonths || 6, cv = consoAt(TODAY), chk = state.etChk || (state.etChk = {});
  return SERVICES.flatMap(sv => CONSO_CODES().filter(c => (cv.conso[sv] || {})[c]).map(c => {
    const r = +cv.conso[sv][c].toFixed(3), o = +obsRatio(sv, c, m).toFixed(3), d = Math.round((o - r) / r * 100), k = `${sv}|${c}`;
    return { k, sv, c, name: A(c).name, r, o, d, chk: k in chk ? chk[k] : d < -10 };
  }));
}
// filtre numérique : '' (tous), eq, ge, le, bt (entre), neg, pos
function etNumOk(v, f) {
  const a = parseFloat(String(f.a).replace(',', '.')), b = parseFloat(String(f.b).replace(',', '.'));
  switch (f.op) {
    case 'eq': return isNaN(a) || Math.abs(v - a) < 1e-9;
    case 'ge': return isNaN(a) || v >= a;
    case 'le': return isNaN(a) || v <= a;
    case 'bt': return (isNaN(a) || v >= (isNaN(b) ? a : Math.min(a, b))) && (isNaN(b) || v <= (isNaN(a) ? b : Math.max(a, b)));
    case 'neg': return v < 0;
    case 'pos': return v > 0;
    default: return true;
  }
}
function etRows() {
  const f = etF(), q = f.art.trim().toLowerCase();
  const rows = etAllRows().filter(x => (!f.sv || x.sv === f.sv)
    && (!q || x.c.toLowerCase().includes(q) || x.name.toLowerCase().includes(q))
    && etNumOk(x.r, f.par) && etNumOk(x.o, f.obs) && etNumOk(x.d, f.ec)
    && (!f.prop || (f.prop === 'oui') === x.chk));
  const key = { sv: x => x.sv, art: x => x.name, par: x => x.r, obs: x => x.o, ec: x => x.d, prop: x => x.chk ? 1 : 0 }[f.sort];
  if (key) rows.sort((x, y) => { const a = key(x), b = key(y); return (typeof a === 'string' ? a.localeCompare(b, 'fr') : a - b) * f.dir; });
  return rows;
}
function etSort(col) { const f = etF(); if (f.sort !== col) { f.sort = col; f.dir = 1; } else if (f.dir === 1) f.dir = -1; else f.sort = ''; refresh(); }
function etSet(path, v) { const f = etF(), p = path.split('.'); if (p.length > 1) f[p[0]][p[1]] = v; else f[p[0]] = v; refresh(); }
const ecCls = d => d < -10 ? 'text-amber-700' : d > 10 ? 'text-red-700' : '';
function EstimTactique({ ed }) {
  const m = state.estMonths || 6, f = etF(), rows = etRows(), all = etAllRows(), nChk = all.filter(x => x.chk).length;
  const F = 'frappe-input px-1.5 py-1 text-[11px] font-normal normal-case';
  const numOps = ec => [['', 'Tous'], ['eq', '='], ['ge', '≥'], ['le', '≤'], ['bt', 'Entre'], ...(ec ? [['neg', 'Négatif'], ['pos', 'Positif']] : [])];
  const numF = (k, ec) => { const x = f[k];
    return (
      <div className="flex flex-col gap-1 items-end">
        <Select value={x.op} onChange={v => etSet(`${k}.op`, v)} opts={numOps(ec)} className={`${F} w-24`} />
        {['eq', 'ge', 'le', 'bt'].includes(x.op) && <div className="flex gap-1">
          <input type="number" step="any" value={x.a} placeholder={x.op === 'bt' ? 'min' : 'valeur'} onChange={e => etSet(`${k}.a`, e.target.value)} className={`${F} w-16 text-right`} />
          {x.op === 'bt' && <input type="number" step="any" value={x.b} placeholder="max" onChange={e => etSet(`${k}.b`, e.target.value)} className={`${F} w-16 text-right`} />}
        </div>}
      </div>
    ); };
  const head = (k, label, right) => (
    <th key={k} className={`p-2.5 whitespace-nowrap ${right ? 'text-right' : ''}`}>
      <button type="button" onClick={() => etSort(k)} className="uppercase font-semibold hover:text-slate-900" title="Trier (croissant, décroissant, sans tri)">{label} <span className={f.sort === k ? 'text-slate-900' : 'text-slate-300'}>{f.sort === k ? (f.dir === 1 ? '▲' : '▼') : '↕'}</span></button>
    </th>
  );
  const filt = [
    <Select value={f.sv} onChange={v => etSet('sv', v)} opts={[['', 'Toutes'], ...SERVICES]} className={`${F} w-full`} />,
    <input type="search" value={f.art} placeholder="Nom ou n° d'article" onChange={e => etSet('art', e.target.value)} className={`${F} w-full min-w-[160px]`} />,
    numF('par'), numF('obs'), numF('ec', true),
    ed ? <Select value={f.prop} onChange={v => etSet('prop', v)} opts={[['', 'Toutes'], ['oui', 'Retenues'], ['non', 'Non retenues']]} className={`${F} w-full`} /> : ''];
  const exp = () => downloadCsv('estimation_tactique.csv', [['Tranche', 'Article', 'Paramètre actuel', 'Consommé observé / pers.', 'Écart %', 'Proposition'], ...rows.map(x => [x.sv, `${x.c} — ${x.name}`, x.r, x.o, x.d, x.chk ? 'Retenue' : ''])]);
  const apply = () => {
    const base = JSON.parse(JSON.stringify(consoAt(TODAY).conso)), sel = all.filter(x => x.chk);
    if (!sel.length) return toast('Cochez au moins une proposition.');
    sel.forEach(x => base[x.sv][x.c] = x.o);
    openConsoForm(base);
  };
  return (
    <>
      <div className="frappe-card p-3 flex flex-wrap items-center gap-3 text-xs"><span className="font-semibold">Période analysée :</span>
        <Tabs items={[['3', '3 derniers mois'], ['6', '6 derniers mois (défaut)'], ['12', '12 derniers mois']]} active={String(m)} onPick={k => { state.estMonths = +k; refresh(); }} />
        <span className="text-slate-500">{fmt(m * 30 * 11)} étapes analysées (fictif)</span>
        <span className="ml-auto"><Btn on={() => { state.etShowChart = !state.etShowChart; refresh(); }}>{state.etShowChart ? 'Masquer le graphe' : 'Afficher le graphe'}</Btn></span>
      </div>
      {state.etShowChart && <Card title="Histogramme — consommation observée par personne servie (lignes filtrées du tableau)">
        {rows.length ? <HBarChart label="Consommation observée par personne servie, par article et par tranche"
          rows={rows.map(x => ({ name: `${x.name} · ${x.sv}`, value: x.o, text: `${x.o} (${x.d > 0 ? '+' : ''}${x.d} %)`, textCls: ecCls(x.d), color: x.d < -10 ? '#D97706' : x.d > 10 ? '#DC2626' : '#0F172A', marks: [{ v: x.r, color: '#2563EB', title: `Paramètre actuel : ${x.r} par personne` }] }))}
          legend={<><LegendItem color="#0F172A" text="Consommé observé / pers." bar /><LegendItem color="#D97706" text="Sous-consommé (écart < −10 %)" bar /><LegendItem color="#DC2626" text="Sur-consommé (écart > +10 %)" bar /><LegendItem color="#2563EB" text="Paramètre actuel" /></>} />
          : <p className="text-slate-400 text-center p-4">Aucune ligne à représenter.</p>}
        <Note>Une barre par ligne du tableau, dans l'ordre du tri. Le trait bleu marque le paramètre actuel. Le graphe suit les filtres.</Note>
      </Card>}
      <div className="tbl-wrap border border-slate-200 rounded-lg overflow-hidden bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 bg-slate-50/70 border-b border-slate-200 text-[10px]">
          <span className="font-semibold text-slate-500">{rows.length} / {all.length} lignes</span>
          <span className="flex gap-3"><button type="button" onClick={() => { state.etF = null; refresh(); }} className="font-semibold text-slate-500 hover:text-slate-900">Réinitialiser les filtres et le tri</button><button type="button" onClick={exp} className="font-semibold text-slate-500 hover:text-slate-900">⤓ Exporter</button></span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
              <tr>{head('sv', 'Tranche')}{head('art', 'Article')}{head('par', 'Paramètre actuel', 1)}{head('obs', 'Consommé observé / pers.', 1)}{head('ec', 'Écart', 1)}{head('prop', 'Proposition')}</tr>
              <tr className="bg-white border-t border-slate-200 align-top">{filt.map((x, i) => <th key={i} className={`p-1.5 ${[2, 3, 4].includes(i) ? 'text-right' : ''}`}>{x}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length ? rows.map(x => (
                <tr key={x.k}>
                  <td className="p-2.5 align-top">{x.sv}</td><td className="p-2.5 align-top"><ArtLabel code={x.c} /></td>
                  <td className="p-2.5 align-top text-right font-mono">{x.r}</td><td className="p-2.5 align-top text-right font-mono">{x.o}</td>
                  <td className="p-2.5 align-top text-right font-mono"><span className={`font-bold ${ecCls(x.d) || 'text-slate-700'}`}>{x.d} %</span></td>
                  <td className="p-2.5 align-top">{ed ? <label className="flex items-center gap-1.5"><input type="checkbox" checked={x.chk} onChange={e => { state.etChk[x.k] = e.target.checked; refresh(); }} /> retenir {x.o}</label> : '—'}</td>
                </tr>
              )) : <tr><td colSpan={6} className="p-4 text-center text-slate-400">Aucune ligne ne correspond aux filtres.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {ed && <div className="flex justify-end"><Btn k="pri" on={apply}>Créer une nouvelle version avec les {nChk} propositions retenues</Btn></div>}
      <Note>La consommation observée compare, par tranche et par article, ce qui a été chargé et ce qui est revenu en récupération (données fictives). Cliquez sur un titre de colonne pour trier. Les propositions retenues pré-remplissent une nouvelle version dont vous fixez la date de validité ; une ligne cochée reste retenue même si un filtre la masque.</Note>
    </>
  );
}
