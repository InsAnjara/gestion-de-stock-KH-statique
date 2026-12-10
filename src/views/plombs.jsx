// v6.0 — Plombs plastiques des chariots et armoires préparés, et rapport quotidien du matériel roulant (prestataire)
import { useState } from 'react';
import { state, openModal, done, refresh } from '../store';
import { TODAY, TOMORROW, FLIGHTS, ROULANT, NOTIFS, RAPPORTS_ROUL, rotRoute } from '../data/db';
import { A, fmt, me, nowT, newId, addStock } from '../lib/helpers';
import { downloadCsv } from '../lib/files';
import { PageHead, Table, Btn, Mini, Pill, Mono, ArtLabel, KV, Tabs, Field, Input, Select, Foot, H3, Box, INP } from '../components/ui';
import { DOT_ST, SealCheckTxt, openSealCheck } from './dotation';
import { UNIT, unitLog, setUnitState, ROUL_STATES, BAD, UnitPill, openUnit, rollQtyCodes } from './roulant';

const sealState = (f, r) => f.sealCheck && f.sealCheck.res[r] ? (f.sealCheck.res[r].ok ? 'conforme' : 'écart') : 'à faire';
export function Plombs() {
  const d = state.plDate || TODAY, fl = FLIGHTS.filter(f => f.date === d && f.load && !f.cancelled).sort((x, y) => x.dep.localeCompare(y.dep));
  const rows = fl.flatMap(f => (f.roulRefs || []).map(r => ({ f, r })));
  const can = ['prestataire', 'pab_dot', 'pab_recup', 'responsable'].includes(state.role), first = i => !i || rows[i - 1].f !== rows[i].f;
  const exp = () => downloadCsv(`plombs_${d.replace(/\//g, '')}.csv`, [['Vol', 'Départ', 'Référence', 'Article', 'Plomb', 'Contrôle'], ...rows.map(({ f, r }) => [f.num, f.dep, r, A(UNIT(r).code).name, (f.seals || {})[r] || '', sealState(f, r)])]);
  return (
    <>
      <PageHead crumb="Prestations à bord › Plombs des dotations" title="Chariots, armoires & plombs des vols"
        sub="Chaque chariot et chaque armoire préparés pour un vol est scellé par un plomb plastique numéroté, saisi par le prestataire à la préparation. À la mise à bord, le plomb relevé doit être celui de la préparation ; en vol, l'équipage casse le plomb pour utiliser la dotation. Distinct du plomb du magasin central."
        actions={<Btn on={exp}>Exporter</Btn>} />
      <div className="frappe-card p-3 flex flex-wrap items-center gap-2 text-xs">
        <Tabs items={[[TODAY, `Aujourd'hui ${TODAY.slice(0, 5)}`], [TOMORROW, `Demain ${TOMORROW.slice(0, 5)}`]]} active={d} onPick={k => { state.plDate = k; refresh(); }} />
        <span className="text-slate-500">{rows.length} unité(s) préparée(s) • {rows.filter(x => sealState(x.f, x.r) === 'écart').length} écart(s)</span>
      </div>
      <Table heads={['Vol', 'Rotation', 'Départ', 'Statut de la dotation', 'Référence', 'Article', 'Plomb plastique', 'Contrôle mise à bord', '']} empty="Aucun chariot préparé pour cette date."
        rows={rows.map(({ f, r }, i) => ({ cls: sealState(f, r) === 'écart' ? 'bg-red-50' : '', c: [first(i) ? <Mono>{f.num}</Mono> : '', first(i) ? rotRoute(f) : '', f.dep, <Pill>{f.dot ? f.dot.status : 'Prévue'}</Pill>,
          <button type="button" className="font-mono hover:underline" onClick={() => openUnit(r)}>{r}</button>, A(UNIT(r).code).name, <Mono>{(f.seals || {})[r] || '—'}</Mono>, <SealCheckTxt f={f} r={r} />,
          can && first(i) && f.dot && [DOT_ST.FIG, DOT_ST.MOD].includes(f.dot.status) ? <Mini on={() => openSealCheck(f.id)}>Contrôler les plombs</Mini> : ''] }))} />
    </>
  );
}

// ----- rapport quotidien du matériel roulant (prestataire, avant les vols) : références, état, quantités -----
export const ROUL_REPORT_DUE = '04:00';
export function RapportRoul() {
  const today = RAPPORTS_ROUL.find(r => r.date === TODAY), pr = state.role === 'prestataire';
  return (
    <>
      <PageHead crumb="Prestations à bord › Rapport du matériel roulant" title="Rapport quotidien du matériel roulant"
        sub={`Chaque jour avant les vols (au plus tard ${ROUL_REPORT_DUE}), le prestataire déclare l'état de chaque chariot et armoire (référence) et le comptage du reste du matériel et du linge (pinces, plateaux, thermos, tiroirs, têtières…). Les écarts avec le système sont signalés au magasin central.`}
        actions={pr && <Btn k="pri" on={openRoulReport}>{today ? '+ Rapport complémentaire' : `+ Rapport du ${TODAY.slice(0, 5)}`}</Btn>} />
      {!today && <Box className="bg-amber-50 border-amber-200 text-amber-900">Rapport du {TODAY} non reçu (attendu avant {ROUL_REPORT_DUE}).</Box>}
      <Table heads={['N°', 'Date', 'Envoyé le', 'Par', '>Unités déclarées', '>Lignes comptées', '>Écarts', 'Commentaire']} empty="Aucun rapport."
        rows={RAPPORTS_ROUL.map(r => ({ on: () => openRoulReportView(r.id), c: [<Mono>{r.id}</Mono>, r.date, r.at, r.by, fmt(r.units), fmt(r.qty.length), r.ecarts ? <span className="text-red-600 font-bold">{r.ecarts}</span> : '0', r.note || ''] }))} />
    </>
  );
}
function RoulReport() {
  const units = ROULANT.filter(u => u.store === 'PREST_ROUL' && !u.flight), codes = rollQtyCodes();
  const [st, setSt] = useState(() => Object.fromEntries(units.map(u => [u.ref, u.state])));
  const [q, setQ] = useState(() => Object.fromEntries(codes.map(c => { const a = A(c); return [c, { n: String(a.stocks.PREST_ROUL || 0), hs: String(a.blocked.PREST_ROUL || 0) }]; })));
  const [note, setNote] = useState('');
  const setQty = (c, k, x) => setQ(s => ({ ...s, [c]: { ...s[c], [k]: x } }));
  const save = () => {
    const ecarts = [], qty = [];
    units.forEach(u => { const s = st[u.ref]; if (s === u.state) return; ecarts.push(`${u.ref} : ${u.state} → ${s}`);
      if (s === 'Manquant') { const a = A(u.code); if (BAD(u.state)) a.blocked.PREST_ROUL = Math.max(0, (a.blocked.PREST_ROUL || 0) - 1); addStock(a, 'PREST_ROUL', -1); u.store = 'Manquant'; u.state = 'Manquant'; unitLog(u, 'Déclaré manquant au rapport quotidien'); }
      else setUnitState(u, s, 'Rapport quotidien du prestataire'); });
    codes.forEach(c => { const a = A(c), sys = a.stocks.PREST_ROUL || 0, n = Math.max(0, +q[c].n || 0), hs = Math.min(n, Math.max(0, +q[c].hs || 0));
      qty.push({ code: c, sys, counted: n, hs }); if (n !== sys) ecarts.push(`${a.name} : ${n} compté(s) pour ${sys} au système`); a.blocked.PREST_ROUL = hs; });
    const r = { id: newId('RRL'), date: TODAY, at: nowT(), by: me(), units: units.length, qty, ecarts: ecarts.length, detail: ecarts, note };
    RAPPORTS_ROUL.unshift(r);
    if (ecarts.length) NOTIFS.unshift({ to: 'M1', date: nowT(), text: `Rapport roulant ${r.id} : ${ecarts.length} écart(s) — ${ecarts.slice(0, 3).join(' ; ')}${ecarts.length > 3 ? '…' : ''}. Les quantités du système ne sont pas modifiées : à régulariser par un comptage.` });
    done(`Rapport ${r.id} envoyé${ecarts.length ? ` : ${ecarts.length} écart(s) signalé(s) au magasin central` : ', sans écart'}.`);
  };
  const num = (c, k) => <input type="number" min="0" value={q[c][k]} onChange={e => setQty(c, k, e.target.value)} className={`${INP} w-20 text-right`} />;
  return (
    <>
      <H3>1. Chariots et armoires ({units.length})</H3>
      <Table heads={['Référence', 'Article', 'État au système', 'État constaté']} rows={units.map(u => [<Mono>{u.ref}</Mono>, A(u.code).name, <UnitPill u={u} />,
        <Select value={st[u.ref]} onChange={x => setSt(s => ({ ...s, [u.ref]: x }))} opts={[...ROUL_STATES, 'Manquant']} className={INP} />])} />
      <H3>2. Matériel et linge (quantités)</H3>
      <Table heads={['Article', '>Au système', '>Compté', '>dont hors service']} rows={codes.map(c => [<ArtLabel code={c} />, fmt(A(c).stocks.PREST_ROUL || 0), num(c, 'n'), num(c, 'hs')])} />
      <Field label="Commentaire"><Input value={note} onChange={setNote} /></Field>
      <Foot><Btn k="pri" on={save}>Envoyer le rapport</Btn></Foot>
    </>
  );
}
export const openRoulReport = () => openModal(`Rapport du matériel roulant — ${TODAY}`, 'État par référence pour les chariots et armoires ; quantité comptée et quantité hors service pour le reste du matériel et le linge.', () => <RoulReport />);
function openRoulReportView(id) {
  const r = RAPPORTS_ROUL.find(x => x.id === id);
  openModal(`Rapport ${r.id}`, `${r.date} • envoyé le ${r.at} par ${r.by}`, () => (
    <>
      <KV pairs={[['Unités déclarées', fmt(r.units)], ['Écarts', fmt(r.ecarts)], ['Commentaire', r.note || '—']]} />
      {r.detail && r.detail.length > 0 && <><H3>Écarts</H3><ul className="list-disc pl-5">{r.detail.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
      {r.qty.length > 0 && <Table heads={['Article', '>Au système', '>Compté', '>Hors service']} rows={r.qty.map(x => [<ArtLabel code={x.code} />, fmt(x.sys), fmt(x.counted), fmt(x.hs)])} />}
    </>
  ));
}
