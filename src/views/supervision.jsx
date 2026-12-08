// Supervision : indicateurs de perte, états du lundi du prestataire, comptes, rôles & droits.
import { state, openModal, toast, done, refresh } from '../store';
import { TODAY, PERTES, ETATS, SIGNALEMENTS, ARTICLES, LAST_COUNT, NOTIFS, USERS, DELEGATIONS, VALO_DATE, RIGHTS, ROLE_COLS } from '../data/db';
import { A, P, STORE, fmt, sum, mga, now, parseFr, addDays, delegFor, DATE_RE } from '../lib/helpers';
import { downloadCsv } from '../lib/files';
import { PageHead, Card, Table, Btn, Mini, Pill, Mono, ArtLabel, Kpi, Field, Input, Select, Foot, Danger, LineEditor, useLines, useForm } from '../components/ui';

// =========================================================================
// INDICATEURS DE PERTE
// =========================================================================
const Pct = ({ x }) => <span className={`font-bold ${x >= 5 ? 'text-red-600' : x >= 2 ? 'text-amber-700' : 'text-emerald-700'}`}>{x.toFixed(1)} %</span>;
export function Pertes() {
  const tc = sum(PERTES, p => p.recu + p.refuse + p.manquant), tl = sum(PERTES, p => p.refuse + p.manquant), ta = sum(PERTES, p => p.abord), te = sum(PERTES, p => p.ecarte);
  return (
    <>
      <PageHead crumb="Achats › Rapport : taux de perte" title="Indicateurs de perte — novembre 2026" sub="Pertes à la réception des lots (refus + manquants) et articles écartés après vol, sur le mois précédent. Aide à la décision d'achat : choix du fournisseur et quantités à commander."
        actions={<Btn on={exportPertes}>Exporter</Btn>} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Kpi label="Perte à la réception" val={(tl / tc * 100).toFixed(1) + ' %'} sub={`${fmt(tl)} sur ${fmt(tc)} commandés`} color="text-amber-700" />
        <Kpi label="Perte après vol" val={(te / ta * 100).toFixed(1) + ' %'} sub={`${fmt(te)} écartés sur ${fmt(ta)} mis à bord`} color="text-amber-700" />
        <Kpi label="Valeur totale perdue" val={mga(sum(PERTES, p => (p.refuse + p.manquant + p.ecarte) * A(p.code).pricePrev))} sub={`${fmt(tl + te)} unités • PMP au ${VALO_DATE}`} color="text-red-700" />
      </div>
      <Table heads={['Article', 'Fournisseur', '>Commandé', '>Refusé', '>Manquant', '>% perte réception', '>Valeur (MGA)', '>Mis à bord', '>Écarté après vol', '>% perte après vol', '>Valeur (MGA)']}
        rows={PERTES.map(p => { const c = p.recu + p.refuse + p.manquant, pr = A(p.code).pricePrev; return [<ArtLabel code={p.code} />, P(p.supplier).name, fmt(c), fmt(p.refuse), fmt(p.manquant), <Pct x={(p.refuse + p.manquant) / c * 100} />, fmt((p.refuse + p.manquant) * pr), fmt(p.abord), fmt(p.ecarte), <Pct x={p.ecarte / p.abord * 100} />, fmt(p.ecarte * pr)]; })} />
    </>
  );
}
function exportPertes() { downloadCsv('pertes_2026-11.csv', [['Article', 'Fournisseur', 'Commandé', 'Refusé', 'Manquant', 'Mis à bord', 'Écarté'], ...PERTES.map(p => [A(p.code).name, P(p.supplier).name, p.recu + p.refuse + p.manquant, p.refuse, p.manquant, p.abord, p.ecarte])]); }

// =========================================================================
// ÉTATS DU LUNDI DU PRESTATAIRE
// =========================================================================
export function Rapprochement() {
  return (
    <>
      <PageHead crumb="Stock › État du lundi prestataire" title="États du lundi du prestataire" sub="Chaque état est rapproché des pièces et des comptages. Un état reçu ne crée aucune entrée en stock. Un état non reçu apparaît comme « information attendue »." />
      {ETATS.map(e => e.status === 'Information attendue'
        ? <Card key={e.store} title={STORE(e.store).label} extra={<Pill>{e.status}</Pill>}><Danger>Information attendue — dernier état reçu le <strong>{e.last}</strong>.</Danger></Card>
        : <Card key={e.store} title={`${STORE(e.store).label} — état du ${e.date}`} extra={<><Pill>{e.status}</Pill>{e.status !== 'Rapproché' && <Mini on={() => markRapproche(e.store)}>Marquer rapproché (aucune entrée créée)</Mini>}</>}>
          <Table heads={['Article', '>Déclaré', '>Système', '>Écart']} rows={e.lines.map(l => { const s = A(l.code).stocks[e.store] || 0; return [<ArtLabel code={l.code} />, fmt(l.qty), fmt(s), <span className={`font-bold ${l.qty !== s ? 'text-red-600' : 'text-emerald-700'}`}>{l.qty - s}</span>]; })} />
        </Card>)}
      <Card title="Signalements du prestataire">
        {SIGNALEMENTS.map((s, i) => <div key={i} className="p-2.5 rounded-lg bg-amber-50 border border-amber-200"><strong>{s.date} — {s.from} :</strong> {s.text}</div>)}
      </Card>
    </>
  );
}
function markRapproche(store) { ETATS.find(e => e.store === store).status = 'Rapproché'; toast('État rapproché avec les pièces : aucune entrée créée.'); }
function EtatForm({ store }) {
  const codes = ARTICLES.filter(a => a.active && (store === 'PREST_ROUL' ? a.reuse : !a.reuse)).map(a => a.code);
  const cols = [{ k: 'code', type: 'art', span: 8, label: 'Article', codes }, { k: 'qty', span: 3, label: 'Quantité déclarée' }];
  const [v, bind] = useForm({ date: '30/11/2026' });
  const [lines, setLines, read] = useLines(cols, codes.map(c => ({ code: c, qty: A(c).stocks[store] || 0 })));
  const submit = () => {
    const date = v.date, ls = read();
    const ex = ETATS.find(e => e.store === store);
    if (ex && ex.date === date && ex.status !== 'Information attendue') return toast(`Doublon : un état ${STORE(store).short} du ${date} a déjà été reçu. Transmission rejetée.`);
    const e = { store, date, status: 'Reçu', lines: ls };
    const i = ETATS.findIndex(x => x.store === store); if (i >= 0) ETATS.splice(i, 1);
    ETATS.push(e);
    LAST_COUNT[store] = `${date} (état du lundi)`;
    NOTIFS.unshift({ to: 'M1', date: now(), text: `État du lundi ${STORE(store).short} du ${date} reçu.` });
    done("État du lundi transmis au responsable du magasin central.");
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Magasin"><Select value={store} onChange={openEtatForm} opts={[['PREST_ESD', 'ESD'], ['PREST_ROUL', 'Magasin roulant']]} /></Field>
        <Field label="Date de situation"><Input {...bind('date')} /></Field>
      </div>
      <LineEditor cols={cols} rows={lines} setRows={setLines} />
      <Foot><Btn k="pri" on={submit}>Transmettre l'état</Btn></Foot>
    </>
  );
}
export const openEtatForm = store => openModal("Transmettre l'état du lundi", 'État informatif : il ne crée aucune entrée en stock.', () => <EtatForm store={store} />);

// =========================================================================
// COMPTES, DROITS & SUPPLÉANTS
// =========================================================================
export function Comptes() {
  const adm = state.role === 'responsable';
  const toggleRight = (k, r) => { const L = RIGHTS[k].roles, i = L.indexOf(r); if (i >= 0) L.splice(i, 1); else L.push(r); refresh(); toast(`Droit « ${RIGHTS[k].label} » ${i >= 0 ? 'retiré à' : 'donné à'} ${ROLE_COLS.find(x => x[0] === r)[1]}.`); };
  const dst = d => parseFr(d.from) <= parseFr(TODAY) && parseFr(TODAY) <= parseFr(d.to) ? 'Active' : parseFr(d.from) > parseFr(TODAY) ? 'Prévue' : 'Terminée';
  return (
    <>
      <PageHead crumb="Paramètres › Utilisateurs & rôles" title="Comptes, rôles & droits" sub="Compte personnel par agent. Il y a plusieurs magasiniers (toujours quelqu'un sur place) : le suppléant du responsable est un magasinier, pendant une délégation datée. Pendant la délégation, l'auto-validation (ses propres demandes et comptages) et les corrections sont bloquées, sauf accès temporaire donné ci-dessous. Chaque validation porte la mention « pour le compte de »."
        actions={adm && <Btn k="pri" on={openDelegForm}>+ Nouvelle délégation</Btn>} />
      <Card title="Comptes">
        <Table heads={['Nom', 'Rôle', 'Périmètre', 'Statut', '']} rows={USERS.map(u => [<strong>{u.name}</strong>, u.role, u.sites, <Pill>{u.active ? 'Actif' : 'Inactif'}</Pill>,
          adm ? <Mini on={() => { u.active = !u.active; refresh(); }}>{u.active ? 'Désactiver' : 'Activer'}</Mini> : ''])} />
      </Card>
      <Card title="Délégations du responsable du magasin">
        <Table heads={['N°', 'Titulaire', 'Suppléant (magasinier)', 'Du', 'Au', 'Motif', 'Statut']} rows={DELEGATIONS.map(d => [<Mono>{d.id}</Mono>, d.titulaire, d.suppleant, d.from, d.to, d.motif, <Pill>{dst(d)}</Pill>])} />
      </Card>
      <Card title="Gestion des rôles & droits">
        <div className="border border-slate-200 rounded-lg overflow-x-auto bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500"><tr><th className="p-2.5">Droit</th>{ROLE_COLS.map(([k, l]) => <th key={k} className="p-2.5 text-center">{l}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {Object.entries(RIGHTS).map(([k, r]) => (
                <tr key={k}><td className="p-2.5">{r.label}</td>{ROLE_COLS.map(([rk]) => <td key={rk} className="p-2.5 text-center">{adm
                  ? <input type="checkbox" aria-label={`${r.label} — ${rk}`} checked={r.roles.includes(rk)} onChange={() => toggleRight(k, rk)} />
                  : r.roles.includes(rk) ? '✓' : <span className="text-slate-300">—</span>}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-500">Les deux dernières lignes donnent un accès temporaire au magasinier suppléant pendant une délégation. Matrice indicative pour la proposition : à reprendre dans les rôles ERPNext (Role Permission Manager).</p>
      </Card>
    </>
  );
}
function DelegForm() {
  const mags = USERS.filter(u => u.role === 'Magasinier' && u.active).map(u => u.name);
  const [v, bind] = useForm({ s: mags[0] || '', m: 'Congés', from: addDays(TODAY, 7), to: addDays(TODAY, 14) });
  const save = () => {
    const { from, to } = v;
    if (!DATE_RE.test(from) || !DATE_RE.test(to) || parseFr(to) < parseFr(from)) return toast('Dates invalides (JJ/MM/AAAA, fin après début).');
    if (DELEGATIONS.some(d => parseFr(d.from) <= parseFr(to) && parseFr(from) <= parseFr(d.to))) return toast('Une délégation existe déjà sur cette période.');
    if (!v.s) return toast('Aucun magasinier actif disponible comme suppléant.');
    DELEGATIONS.push({ id: `DEL-2026-0${DELEGATIONS.length + 1}`, fonction: 'Responsable du magasin', titulaire: 'Rabe H.', suppleant: v.s, from, to, motif: v.m });
    done(`Délégation enregistrée : ${v.s} remplace Rabe H. du ${from} au ${to}.`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Suppléant (magasinier)"><Select {...bind('s')} opts={mags} /></Field>
        <Field label="Motif"><Select {...bind('m')} opts={['Congés', 'Maladie', 'Mission', 'Formation', 'Autre']} /></Field>
        <Field label="Du"><Input {...bind('from')} /></Field>
        <Field label="Au"><Input {...bind('to')} /></Field>
      </div>
      <Foot><Btn k="pri" on={save}>Enregistrer la délégation</Btn></Foot>
    </>
  );
}
const openDelegForm = () => openModal('Nouvelle délégation', 'Un magasinier remplace le responsable du magasin pendant la période indiquée.', () => <DelegForm />);
