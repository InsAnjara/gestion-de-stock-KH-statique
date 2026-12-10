// v6.0 — Paramétrage des dotations (service PAB) : fiche de dotation (base), règles, types de service, plages horaires,
// appareils & types de vol, estimation tactique.
import { useState } from 'react';
import { state, openModal, toast, done, tabOf, refresh } from '../store';
import {
  TODAY, TOMORROW, ARTICLES, FLIGHTS, NOTIFS, CAPA, TYPES_VOL, ETAPES, FD_FAMS, FD_COLS0, cellQ, PLAGES, inPlage, legPlage,
  SVC_TYPES, SVC, FD_COLS, SVC_COLS, svcOf, FICHES, copyFiche, ficheAt
} from '../data/db';
import { A, fmt, me, can, now, parseFr, dotationFor } from '../lib/helpers';
import { downloadCsv, readSheet } from '../lib/files';
import { HBarChart, LegendItem } from '../components/charts';
import { PageHead, Card, Table, Btn, Mini, Mono, ArtLabel, VTabs, Tabs, Field, Input, Select, Foot, H3, Box, Note } from '../components/ui';
import { DOT_ST, fromMin } from './dotation';

const SM = 'frappe-input px-2 py-1';
const replaceArr = (arr, next) => arr.splice(0, arr.length, ...next);
const isArt = c => ARTICLES.some(a => a.code === c);
const FICHE_CODES = ac => Object.keys(ficheAt(ac || 'AT7', TODAY).rows).filter(isArt);
const CONSO_CODES = () => FICHE_CODES('AT7');
// les prévisionnels non figés suivent le paramétrage
const reJ1 = () => FLIGHTS.filter(f => f.dot && f.dot.status === DOT_ST.J1 && f.dot.j1).forEach(f => f.dot.j1.lines = dotationFor(f));
const CellTxt = ({ s }) => !String(s ?? '').trim() ? <span className="text-slate-300">–</span> : <>{String(s).split('*').map((p, i) => <span key={i}>{i > 0 && <sup>(*)</sup>}{p}</span>)}</>;
const FdCell = ({ fd, code, col }) => {
  const jy = (fd.jy || {})[code] && fd.jy[code][col], d = fd.rows[code] ? fd.rows[code][col] : '';
  return jy ? <><span className="text-slate-500"><CellTxt s={jy.split('/')[0]} /> / <CellTxt s={jy.split('/')[1]} /> /</span> <strong><CellTxt s={d} /></strong></> : <CellTxt s={d} />;
};
function FicheTable({ fd }) {
  const cols = FD_COLS(), fams = [...new Set(Object.keys(fd.rows).map(c => (A(c) || {}).fam || 0))].sort();
  return fams.map(fm => (
    <div key={fm} className="space-y-1">
      <H3>{fm ? fm + '. ' : ''}{FD_FAMS[fm] || 'Autres'}</H3>
      <Table heads={['Produit', ...cols.map(c => '>' + SVC(c).short)]} rows={Object.keys(fd.rows).filter(c => isArt(c) && (A(c).fam || 0) === fm).map(c => { const a = A(c); return [
        <><ArtLabel code={c} /><div className="text-[10px] text-slate-500">{[a.aud, a.cmd ? 'selon commande / nb PEQ' : '', a.parApp ? 'par appareil' : '', a.kiose ? '+2 si multitronçon' : ''].filter(Boolean).join(' • ')}</div></>,
        ...cols.map(col => <FdCell fd={fd} code={c} col={col} />)]; })} />
    </div>
  ));
}
function exportFiche(ac) {
  const fd = ficheAt(ac, TODAY);
  downloadCsv(`fiche_dotation_${ac}_${fd.version.replace(/\W/g, '')}.csv`, [['Code', 'Désignation', 'Famille', ...FD_COLS().map(c => SVC(c).short)], ...Object.keys(fd.rows).filter(isArt).map(c => [c, A(c).name, FD_FAMS[A(c).fam] || '', ...FD_COLS().map(col => fd.rows[c][col] || '')])]);
}

export function ParamDot() {
  const v = 'param_dot', t = tabOf(v, 'fiche'), ed = can('dot_param'), ac = state.fdAc && CAPA[state.fdAc] ? state.fdAc : 'AT7', fd = ficheAt(ac, TODAY);
  const acTabs = (
    <div className="frappe-card p-3 flex flex-wrap items-center gap-2 text-xs">
      <span className="font-semibold">Appareil :</span><Tabs items={Object.keys(CAPA).map(k => [k, k])} active={ac} onPick={k => { state.fdAc = k; refresh(); }} />
      <span className="text-slate-500">Version applicable : <strong>{fd.version}</strong> depuis le {fd.from}{fd.ac !== ac ? ` (fiche ${fd.ac} utilisée faute de fiche propre)` : ''}</span>
    </div>
  );
  return (
    <>
      <PageHead crumb="Prestations à bord › Paramétrage des dotations" title="Paramétrage des dotations"
        sub="La fiche de dotation de l'appareil est la base : quantité fixe par rotation selon le type de service (déterminé par la plage horaire de chaque départ), plus l'additif multitronçon. Les règles par trajet, type de service, type de vol ou appareil la modifient. Chaque version a une date de validité." />
      {!ed && <Box className="bg-slate-50 border-slate-200 text-xs">Consultation : le paramétrage est réservé au responsable des dotations (droit « Paramétrer les dotations »).</Box>}
      <VTabs v={v} cur={t} items={[['fiche', 'Fiche de dotation'], ['regles', 'Règles'], ['services', 'Types de service'], ['plages', 'Plages horaires'], ['capa', 'Appareils & types de vol'], ['estim', 'Estimation tactique']]} />
      {t === 'fiche' ? <>
        {acTabs}
        <Card title={`Fiche de dotation ${fd.ac} — ${fd.version} (${fd.note || ''})`} extra={<>{ed && <Mini on={() => openFicheForm(ac)}>+ Nouvelle version</Mini>}<Mini on={() => exportFiche(ac)}>Exporter</Mini></>}>
          <Box className="bg-slate-50 border-slate-200 text-[11px]">Quantité fixe par rotation, pleine ou non, selon le type de service ; elle ne change que si le paramétrage change. Boissons et gobelets : J/C / Y/C / <strong>DOT</strong> (seule la DOT est chargée). <sup>(*)</sup> = service BF : « 1<sup>(*)</sup>-3 » vaut 1 en service BF, 3 sinon ; « 2<sup>(*)</sup> » vaut 2 en service BF, rien sinon. L'additif s'ajoute à la colonne du service pour un vol multitronçon de plus de 50 min. Lignes « selon commande / nb PEQ » : valeur de référence, ajustable au J-1 vol par vol.</Box>
          <FicheTable fd={fd} />
        </Card>
        <Card title="Versions de la fiche">
          <Table heads={['Version', 'Appareil', 'Applicable à partir du', 'Créée par', '>Règles', 'Origine']} rows={[...FICHES].filter(x => x.ac === ac).reverse().map(x => [<Mono>{x.version}</Mono>, x.ac, x.from, x.by, (x.rules || []).length, x.note || ''])} />
        </Card>
      </> : t === 'regles' ? <>
        {acTabs}
        <Card title={`Règles de la version ${fd.version} (${fd.ac})`} extra={ed && <Mini on={() => openFicheForm(ac)}>Modifier les règles (nouvelle version)</Mini>}>
          <Table heads={['Trajet (étape)', 'Type de service', 'Type de vol', 'Appareil', 'Article', '>Quantité', 'Commentaire']} empty="Aucune règle : la fiche s'applique telle quelle."
            rows={(fd.rules || []).map(r => [r.etape === '*' ? 'Toutes' : <strong>{r.etape}</strong>, r.service === '*' ? 'Tous' : SVC(r.service).short, r.type === '*' ? 'Tous' : r.type, r.ac === '*' ? 'Tous' : r.ac, <ArtLabel code={r.code} />, <strong>{fmt(r.qty)}</strong>, r.note || ''])} />
        </Card>
        <Note>Une règle remplace la quantité de la fiche pour les rotations qu'elle vise (0 = article retiré). Si plusieurs règles s'appliquent, la plus précise l'emporte ; une règle sur un trajet prime sur les autres critères.</Note>
      </> : t === 'services' ? <Services ed={ed} />
        : t === 'plages' ? <Plages ed={ed} />
        : t === 'capa' ? <><Appareils ed={ed} /><TypesVol ed={ed} /><Note>Données fictives. Un appareil ou un type utilisé par le programme des vols ne peut être ni renommé ni supprimé. Un nouvel appareil reçoit automatiquement une copie de la fiche ATR en vigueur.</Note></>
        : <EstimTactique ed={ed} />}
    </>
  );
}

// ----- Types de service (colonnes de la fiche) -----
const MODES = [['1', 'Un tronçon'], ['2', 'Aller / retour'], ['esc', 'Rotation via escale(s)'], ['add', 'Additif multitronçon']];
function Services({ ed }) {
  const [rows, setRows] = useState(() => SVC_TYPES.map(x => ({ ...x, legs: x.legs ?? '', min: x.min ?? '' })));
  const usedSv = c => FLIGHTS.filter(f => f.load && [TODAY, TOMORROW].includes(f.date) && (svcOf(f).col === c || (svcOf(f).add && svcOf(f).addCol === c))).length;
  const upd = (i, k, x) => setRows(rs => rs.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const add = () => { let n = 1; while (rows.some(t => t.code === 'SV' + n)) n++; setRows(rs => [...rs.slice(0, -1), { code: 'SV' + n, label: 'Nouveau type de service', short: 'SV' + n, mode: 'esc', p1: '', p2: '', esc: '', note: '', legs: '', min: '' }, ...rs.slice(-1)]); toast('Type ajouté : renseignez sa règle puis enregistrez. Sa colonne est vide dans la fiche.'); };
  const del = i => {
    const x = rows[i];
    if (FD_COLS0.includes(x.code)) return toast(`« ${x.short} » est une colonne de la fiche ATR : modifiez-la plutôt que de la supprimer.`);
    if (FLIGHTS.some(f => f.load && svcOf(f).col === x.code)) return toast(`« ${x.short} » est utilisé par des rotations : suppression impossible.`);
    setRows(rs => rs.filter((r, j) => j !== i)); toast('Type supprimé : enregistrez pour appliquer.');
  };
  const save = () => {
    const n = rows.map(x => ({ ...x, label: x.label.trim(), short: x.short.trim(), esc: (x.esc || '').toUpperCase(), legs: +x.legs || undefined, min: +x.min || undefined }));
    if (n.some(x => !x.label || !x.short)) return toast('Libellé et abrégé obligatoires.');
    if (n.some(x => x.mode === '1' && !x.p1) || n.some(x => x.mode === '2' && (!x.p1 || !x.p2)) || n.some(x => x.mode === 'esc' && !x.esc)) return toast('Règle incomplète : plage(s) ou escale(s) à renseigner selon la règle de choix.');
    if (n.filter(x => x.mode === 'add').length > 1) return toast('Un seul additif multitronçon.');
    replaceArr(SVC_TYPES, n); reJ1();
    done('Types de service enregistrés : les prévisionnels non figés sont recalculés.');
  };
  const pl = (i, k) => <Select value={rows[i][k] || ''} onChange={x => upd(i, k, x)} opts={[['', '—'], ...PLAGES.map(p => p.code)]} className={SM} />;
  const txt = (i, k, w) => <input value={rows[i][k] ?? ''} onChange={e => upd(i, k, e.target.value)} className={`${w} ${SM}`} />;
  const num = (i, k) => <input type="number" min="0" value={rows[i][k]} onChange={e => upd(i, k, e.target.value)} className={`w-14 text-right ${SM}`} />;
  return (
    <>
      <Card title="Types de service (colonnes de la fiche)" extra={ed && <><Mini on={add}>+ Ajouter un type</Mini><Mini on={save}>Enregistrer</Mini></>}>
        <Table heads={['Code', 'Libellé', 'Abrégé', 'Règle de choix', 'Plage aller', 'Plage retour', 'Escales', '>Tronçons min.', '>Vol > (min)', 'Commentaire', '>Rotations J / J+1', '']} rows={rows.map((x, i) => ed
          ? [<strong className="font-mono">{x.code}</strong>, txt(i, 'label', 'w-56'), txt(i, 'short', 'w-20'), <Select value={x.mode} onChange={v => upd(i, 'mode', v)} opts={MODES} className={SM} />, pl(i, 'p1'), pl(i, 'p2'), txt(i, 'esc', 'w-20'), num(i, 'legs'), num(i, 'min'), txt(i, 'note', 'w-48'), usedSv(x.code), <Mini on={() => del(i)}>Supprimer</Mini>]
          : [<Mono>{x.code}</Mono>, x.label, x.short, Object.fromEntries(MODES)[x.mode], x.p1 || '—', x.p2 || '—', x.esc || '—', x.legs || '—', x.min || '—', x.note || '', usedSv(x.code), ''])} />
      </Card>
      <Note>Ordre de choix : une rotation qui passe par une escale d'un type « via escale » (TMM) prend ce type ; sinon un tronçon → type « un tronçon » de sa plage ; deux départs ou plus → type « aller / retour » des deux premiers départs. L'additif s'ajoute si la rotation compte au moins le nombre de tronçons indiqué et dépasse le temps de vol indiqué. Un nouveau type ajoute une colonne vide à la fiche, à renseigner dans une nouvelle version.</Note>
    </>
  );
}
// ----- Plages horaires (heure de départ de chaque tronçon) -----
function Plages({ ed }) {
  const [rows, setRows] = useState(() => PLAGES.map(x => ({ ...x, force: x.force || '' })));
  const upd = (i, k, x) => setRows(rs => rs.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const add = () => { let n = 1; while (rows.some(p => p.code === 'P' + n)) n++; setRows(rs => [...rs, { code: 'P' + n, label: 'Nouvelle plage', from: '00:00', to: '00:00', force: '' }]); };
  const del = i => {
    if (rows.length < 2) return toast('Il faut au moins une plage.');
    if (SVC_TYPES.some(t => t.p1 === rows[i].code || t.p2 === rows[i].code)) return toast(`La plage ${rows[i].code} est utilisée par un type de service.`);
    setRows(rs => rs.filter((r, j) => j !== i)); toast('Plage retirée : enregistrez pour appliquer.');
  };
  const save = () => {
    const n = rows.map(x => ({ code: x.code, label: x.label.trim(), from: x.from.trim(), to: x.to.trim(), force: x.force.toUpperCase() }));
    if (n.some(x => !/^\d{2}:\d{2}$/.test(x.from) || !/^\d{2}:\d{2}$/.test(x.to) || x.from === x.to || !x.label)) return toast('Heures au format HH:MM (début différent de la fin), libellé renseigné.');
    for (let m = 0; m < 1440; m += 5) { const t = fromMin(m), k = n.filter(p => inPlage(t, p)).length; if (k !== 1) return toast(`${t} est couverte par ${k} plage(s) : chaque heure doit appartenir à une seule plage.`); }
    replaceArr(PLAGES, n); FLIGHTS.forEach(f => f.service = legPlage(f)); reJ1();
    done('Plages horaires enregistrées : services des vols et prévisionnels non figés recalculés.');
  };
  const txt = (i, k, w) => <input value={rows[i][k]} onChange={e => upd(i, k, e.target.value)} className={`${w} ${SM}`} />;
  return (
    <>
      <Card title="Plages horaires (heure de départ de chaque tronçon, TNR compris)" extra={ed && <><Mini on={add}>+ Ajouter une plage</Mini><Mini on={save}>Enregistrer</Mini></>}>
        <Table heads={['Code', 'Libellé', 'De', 'À (exclu)', 'Départs de TNR toujours dans cette plage vers', '']} rows={rows.map((x, i) => ed
          ? [<strong className="font-mono">{x.code}</strong>, txt(i, 'label', 'w-56'), txt(i, 'from', 'w-20'), txt(i, 'to', 'w-20'), txt(i, 'force', 'w-40'), <Mini on={() => del(i)}>Supprimer</Mini>]
          : [<Mono>{x.code}</Mono>, x.label, x.from, x.to, x.force || '—', ''])} />
      </Card>
      <Note>Une plage peut passer minuit (CF : 08:30 → 03:30 le lendemain). Exemple : TNR → NOS → TNR avec départ de TNR à 08:20 (BF) et de NOS à 08:35 (CF) = service BF/CF. Les départs de TNR vers MJN, MOQ ou SMS sont toujours servis BF (vols de plus d'une heure).</Note>
    </>
  );
}
// ----- Appareils : un nouvel appareil reçoit une copie de la fiche ATR -----
function Appareils({ ed }) {
  const [rows, setRows] = useState(() => Object.entries(CAPA).map(([k, x]) => ({ k, k0: k, pax: String(x.pax), crew: String(x.crew) })));
  const usedAc = k => FLIGHTS.filter(f => f.ac === k).length;
  const upd = (i, k, x) => setRows(rs => rs.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const add = () => { let n = 1; while (rows.some(r => r.k === 'NOUVEAU-' + n)) n++; setRows(rs => [...rs, { k: 'NOUVEAU-' + n, pax: '0', crew: '0' }]); };
  const del = r => {
    if (r.k0 && usedAc(r.k0)) return toast(`${r.k0} est utilisé par le programme des vols : suppression impossible.`);
    setRows(rs => rs.filter(x => x !== r)); toast(`Appareil ${r.k} retiré : enregistrez pour appliquer (sa fiche sera supprimée).`);
  };
  const save = () => {
    const keys = rows.map(r => r.k.trim());
    if (keys.some(k => !k) || new Set(keys).size !== keys.length) return toast("Codes d'appareil vides ou en double.");
    if (rows.some(r => !+r.pax && !+r.crew)) return toast("Renseignez la capacité passagers et l'équipage.");
    const gone = Object.keys(CAPA).filter(k => !rows.some(r => r.k0 === k));
    replaceArr(FICHES, FICHES.filter(x => !gone.includes(x.ac)));
    rows.forEach((r, i) => { if (r.k0 && r.k0 !== keys[i]) FICHES.forEach(x => { if (x.ac === r.k0) x.ac = keys[i]; }); });
    Object.keys(CAPA).forEach(k => delete CAPA[k]);
    rows.forEach((r, i) => CAPA[keys[i]] = { pax: +r.pax || 0, crew: +r.crew || 0 });
    const added = keys.filter(k => !FICHES.some(x => x.ac === k));
    added.forEach(k => FICHES.push({ ...copyFiche(ficheAt('AT7', TODAY), k, "Copie automatique de la fiche ATR à l'ajout de l'appareil : à adapter"), from: TODAY, by: me() }));
    done(`Appareils enregistrés.${added.length ? ` Fiche de dotation créée par copie de la fiche ATR pour ${added.join(', ')} : à adapter.` : ''}`);
  };
  const own = k => { const f0 = ficheAt(k, TODAY); return CAPA[k] && f0.ac === k ? <>{f0.version}{/Copie/.test(f0.note || '') && <span className="text-[10px] text-amber-700"> copie ATR à adapter</span>}</> : <span className="text-amber-700">créée à l'enregistrement</span>; };
  return (
    <Card title="Appareils" extra={ed && <><Mini on={add}>+ Ajouter un appareil</Mini><Mini on={save}>Enregistrer</Mini></>}>
      <Table heads={['Appareil', '>Passagers (capacité max)', '>Équipage', 'Fiche de dotation', '>Vols au programme', '']} rows={rows.map((r, i) => ed
        ? [r.k0 && usedAc(r.k0) ? <strong>{r.k}</strong> : <input value={r.k} onChange={e => upd(i, 'k', e.target.value)} className={`w-32 ${SM}`} />,
          <input type="number" min="0" value={r.pax} onChange={e => upd(i, 'pax', e.target.value)} className={`w-24 text-right ${SM}`} />,
          <input type="number" min="0" value={r.crew} onChange={e => upd(i, 'crew', e.target.value)} className={`w-24 text-right ${SM}`} />, own(r.k0), usedAc(r.k0), <Mini on={() => del(r)}>Supprimer</Mini>]
        : [r.k, r.pax, r.crew, own(r.k), usedAc(r.k), ''])} />
    </Card>
  );
}
// ----- Types de vol -----
function TypesVol({ ed }) {
  const [rows, setRows] = useState(() => TYPES_VOL.map(x => ({ ...x, n0: x.name })));
  const usedTy = n => FLIGHTS.filter(f => f.type === n).length;
  const upd = (i, k, x) => setRows(rs => rs.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const del = r => {
    if (r.n0 && (FLIGHTS.some(f => f.type === r.n0) || FICHES.some(x => (x.rules || []).some(y => y.type === r.n0)))) return toast(`Le type « ${r.n0} » est utilisé : suppression impossible.`);
    setRows(rs => rs.filter(x => x !== r)); toast(`Type « ${r.name} » supprimé.`);
  };
  const save = () => {
    const n = rows.map(r => ({ name: r.name.trim(), base: r.base, extra: r.extra || 0, note: r.note || '' }));
    if (n.some(x => !x.name) || new Set(n.map(x => x.name)).size !== n.length) return toast('Noms de type vides ou en double.');
    replaceArr(TYPES_VOL, n); done('Types de vol enregistrés.');
  };
  const BASES = [['pax', 'Fiche complète'], ['crew', 'Sans les articles passagers (PAX)']];
  return (
    <Card title="Types de vol" extra={ed && <><Mini on={() => setRows(rs => [...rs, { name: 'Nouveau type', base: 'crew', extra: 0, note: '' }])}>+ Ajouter un type</Mini><Mini on={save}>Enregistrer</Mini></>}>
      <Table heads={['Type', 'Articles chargés', 'Commentaire', '>Vols au programme', '']} rows={rows.map((r, i) => ed
        ? [r.n0 && usedTy(r.n0) ? <strong>{r.name}</strong> : <input value={r.name} onChange={e => upd(i, 'name', e.target.value)} className={`w-32 ${SM}`} />,
          <Select value={r.base} onChange={x => upd(i, 'base', x)} opts={BASES} />,
          <input value={r.note || ''} onChange={e => upd(i, 'note', e.target.value)} className={`w-full ${SM}`} />, usedTy(r.n0), <Mini on={() => del(r)}>Supprimer</Mini>]
        : [r.name, Object.fromEntries(BASES)[r.base], r.note || '', usedTy(r.name), ''])} />
    </Card>
  );
}

// ----- Fiche : nouvelle version (cellules, règles, import Excel) -----
const CELL_RE = /^(\d+([.,]\d+)?|\d+\*(\s*-\s*\d+)?|\d+\s*-\s*\d+\*)$/;
const newRule = () => ({ etape: ETAPES()[0], service: '*', type: '*', ac: '*', code: CONSO_CODES()[0], qty: '1', note: '' });
function FicheForm({ ac, over, note }) {
  const fd = ficheAt(ac, TODAY), cols = FD_COLS(), codes = Object.keys(fd.rows).filter(isArt);
  const [v, setV] = useState({ from: '01/01/2027', ver: `${fd.version.replace(/\s*v\d+$/i, '')} v${(+((fd.version.match(/v(\d+)$/i) || [])[1] || 1)) + 1}`, note: note || 'Révision du paramétrage' });
  const [cells, setCells] = useState(() => Object.fromEntries(codes.map(c => [c, Object.fromEntries(cols.map(col => [col, over && over[c] && over[c][col] != null ? over[c][col] : fd.rows[c][col] || '']))])));
  const [rules, setRules] = useState(() => (fd.rules || []).map(r => ({ ...r, qty: String(r.qty ?? 0) })));
  const [msg, setMsg] = useState('Colonnes : Code, puis une colonne par type de service.');
  const updR = (i, k, x) => setRules(rs => rs.map((r, j) => j === i ? { ...r, [k]: x } : r));
  const importFile = f => readSheet(f, rows => {
    const [h, ...data] = rows, ic = h.findIndex(x => String(x).toLowerCase().startsWith('code')); let ok = 0; const err = [], nc = JSON.parse(JSON.stringify(cells));
    data.forEach((r, i) => { const c = String(r[ic] || '').trim().toUpperCase(); if (!nc[c]) return err.push(`ligne ${i + 2}`);
      cols.forEach(col => { const k = h.findIndex(x => String(x).trim() === SVC(col).short); if (k >= 0) { nc[c][col] = String(r[k] ?? ''); ok++; } }); });
    setCells(nc); setMsg(<><strong>{ok} cellule(s) importée(s)</strong>{err.length ? ` • rejetées : ${err.join(', ')}` : ''}</>);
  });
  const save = () => {
    const cur = ficheAt(ac, TODAY);
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(v.from) || parseFr(v.from) <= parseFr(TODAY)) return toast("Date de validité : JJ/MM/AAAA, postérieure à aujourd'hui.");
    const rows = {}, jy = {}, bad = [];
    codes.forEach(c => { rows[c] = {}; cols.forEach(col => { const x = String(cells[c][col] ?? '').trim(); if (x && !CELL_RE.test(x)) bad.push(`${A(c).name} / ${SVC(col).short} : « ${x} »`); rows[c][col] = x;
      if ((cur.jy || {})[c] && cur.jy[c][col] && x === cur.rows[c][col]) (jy[c] = jy[c] || {})[col] = cur.jy[c][col]; }); });
    if (bad.length) return toast(`Cellule(s) illisible(s) : ${bad.slice(0, 3).join(' ; ')}${bad.length > 3 ? '…' : ''}`);
    const nv = { id: `FD-${ac}-${Date.now() % 100000}`, ac, version: v.ver.trim() || 'Nouvelle', from: v.from, by: me(), note: v.note, rows, jy, rules: rules.map(r => ({ ...r, qty: Math.max(0, parseInt(r.qty) || 0) })) };
    FICHES.push(nv); NOTIFS.unshift({ to: 'PREST', date: now(), text: `Nouvelle version ${nv.version} de la fiche de dotation ${ac} applicable à partir du ${nv.from}.` });
    done(`Version ${nv.version} (${ac}) créée, applicable à partir du ${nv.from} (${nv.rules.length} règle(s)).`);
  };
  const b = k => ({ value: v[k], onChange: x => setV(s => ({ ...s, [k]: x })) });
  const sel = (i, k, opts) => <Select value={rules[i][k]} onChange={x => updR(i, k, x)} opts={opts} />;
  return (
    <>
      <div className="grid sm:grid-cols-3 gap-3"><Field label="Applicable à partir du"><Input {...b('from')} /></Field><Field label="Version"><Input {...b('ver')} /></Field><Field label="Origine / commentaire"><Input {...b('note')} /></Field></div>
      <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
        <span className="font-semibold">Import Excel :</span><Mini on={() => exportFiche(ac)}>Télécharger la fiche actuelle (modèle)</Mini>
        <label className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold cursor-pointer">Importer un fichier<input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { importFile(e.target.files[0]); e.target.value = ''; }} /></label>
        <span className="text-[11px] text-slate-500">{msg}</span>
      </div>
      <div className="overflow-x-auto">
        <Table heads={['Article', ...cols.map(c => '>' + SVC(c).short)]} rows={codes.map(c => [<ArtLabel code={c} />, ...cols.map(col => (
          <input value={cells[c][col]} onChange={e => { const x = e.target.value; setCells(s => ({ ...s, [c]: { ...s[c], [col]: x } })); }}
            className={`w-16 text-right frappe-input px-1.5 py-1 text-xs ${over && over[c] && over[c][col] != null ? 'ring-2 ring-amber-400' : ''}`} />))])} />
      </div>
      <H3>Règles par trajet, type de service, type de vol, appareil</H3>
      <div className="grid grid-cols-12 gap-1.5 text-[10px] uppercase font-semibold text-slate-500"><div className="col-span-2">Trajet</div><div className="col-span-2">Type de service</div><div className="col-span-1">Type</div><div className="col-span-1">Appareil</div><div className="col-span-3">Article</div><div className="col-span-1">Quantité</div><div className="col-span-1">Commentaire</div></div>
      <div className="space-y-1.5">
        {rules.map((r, i) => (
          <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
            <div className="col-span-2">{sel(i, 'etape', [['*', 'Toutes étapes'], ...ETAPES()])}</div>
            <div className="col-span-2">{sel(i, 'service', [['*', 'Tous services'], ...SVC_COLS().map(c => [c, SVC(c).short])])}</div>
            <div className="col-span-1">{sel(i, 'type', [['*', 'Tous'], ...TYPES_VOL.map(t => t.name)])}</div>
            <div className="col-span-1">{sel(i, 'ac', [['*', 'Tous'], ...Object.keys(CAPA)])}</div>
            <div className="col-span-3">{sel(i, 'code', CONSO_CODES().map(c => [c, `${c} — ${A(c).name}`]))}</div>
            <div className="col-span-1"><input type="number" min="0" value={r.qty} onChange={e => updR(i, 'qty', e.target.value)} className="w-full text-right frappe-input px-1.5 py-1 text-xs" /></div>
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
export const openFicheForm = (ac, over, note) => openModal(`Nouvelle version de la fiche de dotation — ${ac}`, "Saisie par cellule, comme sur la fiche : « 4 », « 1*-3 » (1 si service BF, 3 sinon), « 2* » (2 si service BF). Pour les boissons, seule la DOT est saisie ; le détail J/C / Y/C est conservé à titre indicatif.", () => <FicheForm ac={ac} over={over} note={note} />);

// Estimation tactique : consommation observée sur les mois précédents (FICTIF), proposée comme nouvelle version
const obsRatio = (sv, c, m) => { const r = cellQ((ficheAt('AT7', TODAY).rows[c] || {})[sv], sv.startsWith('BF')), h = [...(sv + c)].reduce((t, ch) => t + ch.charCodeAt(0), 0); return r * (0.74 + ((h + m * 7) % 27) / 100); };
// v5.7 — filtre et tri sur chaque colonne + histogramme construit à partir des lignes filtrées
const ET_NUM0 = () => ({ op: '', a: '', b: '' });
const etF = () => state.etF || (state.etF = { sv: '', art: '', par: ET_NUM0(), obs: ET_NUM0(), ec: ET_NUM0(), prop: '', sort: '', dir: 1 });
function etAllRows() {
  const m = state.estMonths || 6, fd = ficheAt('AT7', TODAY), chk = state.etChk || (state.etChk = {});
  return SVC_COLS().flatMap(sv => CONSO_CODES().filter(c => !A(c).reuse && cellQ((fd.rows[c] || {})[sv], sv.startsWith('BF'))).map(c => {
    const r = cellQ(fd.rows[c][sv], sv.startsWith('BF')), o = +obsRatio(sv, c, m).toFixed(1), d = Math.round((o - r) / r * 100), k = `${sv}|${c}`;
    return { k, sv, svl: SVC(sv).short, c, name: A(c).name, r, o, d, chk: k in chk ? chk[k] : d < -10 };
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
  const key = { sv: x => x.svl, art: x => x.name, par: x => x.r, obs: x => x.o, ec: x => x.d, prop: x => x.chk ? 1 : 0 }[f.sort];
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
    <Select value={f.sv} onChange={v => etSet('sv', v)} opts={[['', 'Toutes'], ...SVC_COLS().map(s => [s, SVC(s).short])]} className={`${F} w-full`} />,
    <input type="search" value={f.art} placeholder="Nom ou n° d'article" onChange={e => etSet('art', e.target.value)} className={`${F} w-full min-w-[160px]`} />,
    numF('par'), numF('obs'), numF('ec', true),
    ed ? <Select value={f.prop} onChange={v => etSet('prop', v)} opts={[['', 'Toutes'], ['oui', 'Retenues'], ['non', 'Non retenues']]} className={`${F} w-full`} /> : ''];
  const exp = () => downloadCsv('estimation_tactique.csv', [['Type de service', 'Article', 'Quantité de la fiche', 'Consommé observé / rotation', 'Écart %', 'Proposition'], ...rows.map(x => [x.svl, `${x.c} — ${x.name}`, x.r, x.o, x.d, x.chk ? 'Retenue' : ''])]);
  const apply = () => {
    const sel = all.filter(x => x.chk), over = {};
    if (!sel.length) return toast('Cochez au moins une proposition.');
    sel.forEach(x => (over[x.c] = over[x.c] || {})[x.sv] = String(Math.ceil(x.o)));
    openFicheForm('AT7', over, "Ajustement issu de l'estimation tactique");
  };
  return (
    <>
      <div className="frappe-card p-3 flex flex-wrap items-center gap-3 text-xs"><span className="font-semibold">Période analysée :</span>
        <Tabs items={[['3', '3 derniers mois'], ['6', '6 derniers mois (défaut)'], ['12', '12 derniers mois']]} active={String(m)} onPick={k => { state.estMonths = +k; refresh(); }} />
        <span className="text-slate-500">{fmt(m * 30 * 9)} rotations analysées (fictif)</span>
        <span className="ml-auto"><Btn on={() => { state.etShowChart = !state.etShowChart; refresh(); }}>{state.etShowChart ? 'Masquer le graphe' : 'Afficher le graphe'}</Btn></span>
      </div>
      {state.etShowChart && <Card title="Histogramme — consommation observée par rotation (lignes filtrées du tableau)">
        {rows.length ? <HBarChart label="Consommation observée par rotation, par article et par type de service"
          rows={rows.map(x => ({ name: `${x.name} · ${x.svl}`, value: x.o, text: `${x.o} (${x.d > 0 ? '+' : ''}${x.d} %)`, textCls: ecCls(x.d), color: x.d < -10 ? '#D97706' : x.d > 10 ? '#DC2626' : '#0F172A', marks: [{ v: x.r, color: '#2563EB', title: `Quantité de la fiche : ${x.r} par rotation` }] }))}
          legend={<><LegendItem color="#0F172A" text="Consommé observé / rotation" bar /><LegendItem color="#D97706" text="Sous-consommé (écart < −10 %)" bar /><LegendItem color="#DC2626" text="Sur-consommé (écart > +10 %)" bar /><LegendItem color="#2563EB" text="Paramètre actuel" /></>} />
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
              <tr>{head('sv', 'Type de service')}{head('art', 'Article')}{head('par', 'Quantité de la fiche', 1)}{head('obs', 'Consommé observé / rotation', 1)}{head('ec', 'Écart', 1)}{head('prop', 'Proposition')}</tr>
              <tr className="bg-white border-t border-slate-200 align-top">{filt.map((x, i) => <th key={i} className={`p-1.5 ${[2, 3, 4].includes(i) ? 'text-right' : ''}`}>{x}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length ? rows.map(x => (
                <tr key={x.k}>
                  <td className="p-2.5 align-top">{x.svl}</td><td className="p-2.5 align-top"><ArtLabel code={x.c} /></td>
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
      <Note>La consommation observée compare, par type de service et par article, la quantité de la fiche et ce qui a réellement été consommé (chargé moins revenu en récupération) (données fictives). Cliquez sur un titre de colonne pour trier. Les propositions retenues pré-remplissent une nouvelle version dont vous fixez la date de validité ; une ligne cochée reste retenue même si un filtre la masque.</Note>
    </>
  );
}
