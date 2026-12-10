// v6.0 — SOFITRANS (prestataire et fournisseur) : commande directe au J-1 et facture enregistrée pour justifier l'entrée
import { useState } from 'react';
import { state, openModal, toast, done } from '../store';
import { TODAY, TOMORROW, FLIGHTS, ARTICLES, NOTIFS, SOFI } from '../data/db';
import { A, fmt, sum, avail, me, nowT, newId, addStock, logMove, transitTo, dotationFor, PLAN_STORE } from '../lib/helpers';
import { PageHead, Table, Btn, Mini, Pill, Mono, ArtLabel, LinesTxt, KV, Field, Input, FileInput, Foot, Box, LineEditor, useLines, useForm, ART_QTY, INP } from '../components/ui';
import { sumLines } from './dotation';

export function Sofitrans() {
  const pab = state.role === 'pab_dot';
  return (
    <>
      <PageHead crumb="Prestations à bord › Commande directe Sofitrans" title="Commandes directes Sofitrans (J-1)"
        sub="Sofitrans est à la fois le prestataire (magasin ESD) et un fournisseur. Lors de la préparation J-1, le responsable des dotations peut lui commander directement ce qui manque pour les dotations du lendemain (par exemple du café) ; Sofitrans complète. La facture de Sofitrans est enregistrée pour justifier l'entrée des articles au magasin ESD, puis transmise au service des achats."
        actions={pab && <Btn k="pri" on={() => openSofiForm()}>+ Commande directe</Btn>} />
      <Table heads={['N°', 'Commandée le', 'Pour les dotations du', 'Articles', 'Facture', '>Montant (MGA)', 'Statut', '']} empty="Aucune commande directe."
        rows={SOFI.map(c => ({ on: () => openSofi(c.id), c: [<Mono>{c.id}</Mono>, c.date, c.for, <LinesTxt lines={c.lines} />, c.invoice ? <Mono>{c.invoice.num}</Mono> : '—', c.invoice ? fmt(c.invoice.amount) : '—', <Pill>{c.status}</Pill>,
          pab && c.status === 'Commandée' ? <Mini on={() => openSofiInvoice(c.id)}>Enregistrer la facture</Mini> : ''] }))} />
    </>
  );
}
function sofiNeeds(d) {
  const fl = FLIGHTS.filter(f => f.date === d && f.load && !f.cancelled), tot = sumLines(fl.flatMap(f => dotationFor(f)));
  return tot.filter(l => !A(l.code).reuse).map(l => ({ code: l.code, qty: Math.max(0, l.qty - avail(A(l.code), PLAN_STORE) - transitTo(l.code, PLAN_STORE)) })).filter(l => l.qty > 0);
}
function SofiForm({ pre }) {
  const cols = ART_QTY(ARTICLES.filter(a => a.active && !a.reuse).map(a => a.code));
  const [lines, setLines, read] = useLines(cols, pre.length ? pre : [{}]);
  const save = () => {
    const ls = read().filter(l => l.qty > 0); if (!ls.length) return toast('Ajoutez au moins un article.');
    const c = { id: newId('CDS'), date: nowT(), for: TOMORROW, by: me(), status: 'Commandée', lines: ls }; SOFI.unshift(c);
    NOTIFS.unshift({ to: 'PREST', date: nowT(), text: `Commande directe ${c.id} du service PAB pour les dotations du ${TOMORROW} : ${ls.map(l => `${l.qty} × ${A(l.code).name}`).join(', ')}.` });
    done(`${c.id} passée à Sofitrans. Enregistrez la facture à la livraison.`);
  };
  return (
    <>
      {!pre.length && <Box className="bg-emerald-50 border-emerald-200 text-emerald-900">Aucun manque calculé pour demain : ajoutez les articles à commander si besoin.</Box>}
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot><Btn k="pri" on={save}>Passer la commande</Btn></Foot>
    </>
  );
}
export const openSofiForm = () => openModal('Commande directe à Sofitrans', `Pour les dotations du ${TOMORROW}. Préremplie avec ce qui manque au magasin ESD par rapport au prévisionnel J-1 (modifiable).`, () => <SofiForm pre={sofiNeeds(TOMORROW)} />);

function SofiInvoice({ c }) {
  const [v, bind] = useForm({ num: 'FAC-SOF-', date: TODAY, amt: String(sum(c.lines, l => l.qty * A(l.code).price)), file: '' });
  const [del, setDel] = useState(() => c.lines.map(l => String(l.qty)));
  const save = () => {
    const num = v.num.trim();
    if (num.length < 9) return toast('Saisissez le numéro de facture.');
    if (!v.file) return toast("Joignez la facture : elle justifie l'entrée des articles.");
    c.lines.forEach((l, i) => { l.delivered = Math.max(0, +del[i] || 0); if (!l.delivered) return; const a = A(l.code); addStock(a, PLAN_STORE, l.delivered, { lot: `SOF-${num.slice(-4)}`, expiry: a.perishable ? '2027-06-30' : '' }); logMove(c.id, `Entrée ESD — commande directe Sofitrans, facture ${num}`, l.code, PLAN_STORE, l.delivered); });
    c.invoice = { num, date: v.date, amount: +v.amt || 0, file: v.file, at: nowT() }; c.status = 'Facture transmise aux achats';
    NOTIFS.unshift({ to: 'ACHATS', date: nowT(), text: `Facture Sofitrans ${num} (${fmt(c.invoice.amount)} MGA) transmise par le service PAB — commande directe ${c.id} du J-1.` });
    done(`Facture ${num} enregistrée : articles entrés au magasin ESD, facture transmise au service des achats.`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="N° de facture"><Input {...bind('num')} /></Field>
        <Field label="Date de facture"><Input {...bind('date')} /></Field>
        <Field label="Montant TTC (MGA)"><Input type="number" {...bind('amt')} /></Field>
        <Field label="Facture (fichier)"><FileInput onChange={bind('file').onChange} /></Field>
      </div>
      <Table heads={['Article', '>Commandé', 'Livré']} rows={c.lines.map((l, i) => [<ArtLabel code={l.code} />, fmt(l.qty),
        <input type="number" min="0" value={del[i]} onChange={e => setDel(s => s.map((x, j) => j === i ? e.target.value : x))} className={`${INP} w-24 text-right`} />])} />
      <Foot><Btn k="pri" on={save}>Enregistrer la facture & entrer en stock ESD</Btn></Foot>
    </>
  );
}
export function openSofiInvoice(id) {
  const c = SOFI.find(x => x.id === id);
  openModal(`Facture Sofitrans — ${c.id}`, 'Les articles livrés entrent au magasin ESD avec cette facture comme justificatif ; la facture est transmise au service des achats.', () => <SofiInvoice c={c} />);
}
export function openSofi(id) {
  const c = SOFI.find(x => x.id === id);
  openModal(`Commande directe ${c.id}`, `Pour les dotations du ${c.for} • ${c.by}`, () => (
    <>
      <KV pairs={[['Statut', <Pill>{c.status}</Pill>], ['Commandée le', c.date], ['Facture', c.invoice ? <><Mono>{c.invoice.num}</Mono> du {c.invoice.date} — {fmt(c.invoice.amount)} MGA ({c.invoice.file})</> : '—']]} />
      <Table heads={['Article', '>Commandé', '>Livré']} rows={c.lines.map(l => [<ArtLabel code={l.code} />, fmt(l.qty), l.delivered != null ? fmt(l.delivered) : '—'])} />
    </>
  ));
}
