// Supervision : indicateurs de perte, états du lundi du prestataire, comptes & suppléants.
import { state, openModal, toast, done, refresh } from '../store';
import { TODAY, PERTES, ETATS, SIGNALEMENTS, ARTICLES, LAST_COUNT, NOTIFS, USERS, DELEGATIONS, VALO_DATE } from '../data/db';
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
  return (
    <>
      <PageHead crumb="Paramètres › Utilisateurs & rôles" title="Comptes, droits & suppléants" sub="Compte personnel par agent. Le magasinier et le responsable ont chacun un suppléant aux droits réduits, qui valide à leur place uniquement pendant une délégation datée. Chaque validation porte la mention « pour le compte de »."
        actions={adm && <Btn k="pri" on={openDelegForm}>+ Nouvelle délégation</Btn>} />
      <Card title="Comptes">
        <Table heads={['Nom', 'Rôle', 'Périmètre', 'Suppléant de', 'Statut', '']} rows={USERS.map(u => [<strong>{u.name}</strong>, u.role, u.sites, u.replaces || '—', <Pill>{u.active ? 'Actif' : 'Inactif'}</Pill>,
          adm ? <Mini on={() => { u.active = !u.active; refresh(); }}>{u.active ? 'Désactiver' : 'Activer'}</Mini> : ''])} />
      </Card>
      <Card title="Délégations (absences, congés)">
        <Table heads={['N°', 'Fonction', 'Titulaire', 'Suppléant', 'Du', 'Au', 'Motif', 'Statut']} rows={DELEGATIONS.map(d => [<Mono>{d.id}</Mono>, d.fonction, d.titulaire, d.suppleant, d.from, d.to, d.motif,
          <Pill>{delegFor(d.fonction) === d ? 'Active' : parseFr(d.from) > parseFr(TODAY) ? 'Prévue' : 'Terminée'}</Pill>])} />
      </Card>
      <Card title="Droits des suppléants">
        <Table heads={['Le suppléant peut (délégation active)', 'Le suppléant ne peut pas']} rows={[
          ['Réceptions, envois, sorties, comptages, réceptions et validations à la place du titulaire', 'Créer ou modifier des articles, des seuils ou des partenaires'],
          ["Responsable suppléant : valider les urgences, approuver les demandes d'achat, valider les échantillons, créer un bon de commande", 'Corriger une opération validée, ajuster un inventaire par PV, gérer les comptes et les délégations']]} />
      </Card>
    </>
  );
}
function DelegForm() {
  const [v, bind] = useForm({ f: 'Magasinier', m: 'Congés', from: TODAY, to: addDays(TODAY, 7) });
  const save = () => {
    const { f, from, to } = v;
    if (!DATE_RE.test(from) || !DATE_RE.test(to) || parseFr(to) < parseFr(from)) return toast('Dates invalides (JJ/MM/AAAA, fin après début).');
    if (DELEGATIONS.some(d => d.fonction === f && parseFr(d.from) <= parseFr(to) && parseFr(from) <= parseFr(d.to))) return toast('Une délégation existe déjà sur cette période pour cette fonction.');
    const [tit, sup] = f === 'Magasinier' ? ['Rakoto J.', 'Rasoa M.'] : ['Rabe H.', 'Andriamanana T.'];
    DELEGATIONS.push({ id: `DEL-2026-0${DELEGATIONS.length + 1}`, fonction: f, titulaire: tit, suppleant: sup, from, to, motif: v.m });
    done(`Délégation enregistrée : ${sup} remplace ${tit} du ${from} au ${to}.`);
  };
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Fonction"><Select {...bind('f')} opts={[['Magasinier', 'Magasinier (titulaire Rakoto J. → suppléante Rasoa M.)'], ['Responsable du magasin', 'Responsable (titulaire Rabe H. → suppléant Andriamanana T.)']]} /></Field>
        <Field label="Motif"><Select {...bind('m')} opts={['Congés', 'Maladie', 'Mission', 'Formation', 'Autre']} /></Field>
        <Field label="Du"><Input {...bind('from')} /></Field>
        <Field label="Au"><Input {...bind('to')} /></Field>
      </div>
      <Foot><Btn k="pri" on={save}>Enregistrer la délégation</Btn></Foot>
    </>
  );
}
const openDelegForm = () => openModal('Nouvelle délégation', 'Le suppléant valide pour le compte du titulaire pendant la période indiquée.', () => <DelegForm />);
