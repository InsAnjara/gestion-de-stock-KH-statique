// v6.0 — Planification & demande d'achat : point de commande, stock de sécurité et couverture au magasin du prestataire ESD.
// La consommation moyenne se voit au prestataire (dotations des vols) ; le magasin central le réapprovisionne.
import { openModal, toast, refresh, closeModal } from '../store';
import { TODAY, NOTIFS, COVER_SIGNALS } from '../data/db';
import { A, STORE, fmt, avail, me, nowT, isResp, planZone, openDaFor, coverDays, PLAN_STORE } from '../lib/helpers';
import { KV, Pill, Mono, Btn, Field, Input, H3, Actions } from '../components/ui';
import { useForm } from '../components/ui';
import { openDaForm } from './achats';
import { openArticleHistory } from './articles';

const ZONE = { sous: <span className="text-red-700 font-bold">Sous le stock de sécurité</span>, entre: <span className="text-amber-700 font-bold">Entre les deux repères</span>, ok: <span className="text-emerald-700 font-bold">Au-dessus du point de commande</span>, na: '—' };

function PlanDetail({ code }) {
  const a = A(code), z = planZone(a), da = openDaFor(code), cd = coverDays(a), ed = isResp();
  const [v, bind] = useForm({ cmd: a.cmdPoint, sec: a.minStock, avg: a.avgDaily });
  const sig = COVER_SIGNALS.filter(s => s.code === code);
  const save = () => {
    const cmd = Math.max(0, +v.cmd || 0), sec = Math.max(0, +v.sec || 0), avg = Math.max(0, +v.avg || 0);
    if (sec > cmd) return toast('Le stock de sécurité doit être inférieur ou égal au point de commande.');
    a.history.unshift(`${TODAY} — Repères ESD modifiés par ${me()} : point de commande ${a.cmdPoint} → ${cmd}, sécurité ${a.minStock} → ${sec}, conso ${a.avgDaily} → ${avg}`);
    Object.assign(a, { cmdPoint: cmd, minStock: sec, avgDaily: avg }); openPlanDetail(code); toast('Repères enregistrés.');
  };
  const daBtn = <Btn k={z === 'entre' ? 'pri' : 'sec'} on={() => { closeModal(); openDaForm(code); }}>Créer une demande d'achat</Btn>;
  return (
    <>
      <KV pairs={[['Situation', ZONE[z]], ['Disponible ESD', `${fmt(avail(a, PLAN_STORE))} ${a.unit}`], ['Consommation moyenne / jour (ESD)', fmt(a.avgDaily)], ['Couverture', cd == null ? 'couverture non calculable' : `${cd} jour(s)`], ['Point de commande (ESD)', fmt(a.cmdPoint)], ['Stock de sécurité (ESD)', fmt(a.minStock)], ['Disponible magasin central', fmt(avail(a, 'M1'))], ["Demande d'achat en cours", da.length ? da.map(d => <span key={d.id} className="mr-1"><Mono>{d.id}</Mono> <Pill>{d.status}</Pill></span>) : 'aucune']]} />
      {sig.length > 0 && <div className="text-[11px] text-slate-500">Couverture déjà signalée aux achats : {sig.map(s => `${s.at} (${s.days} j)`).join(', ')}.</div>}
      {ed && <>
        <H3>Repères de planification (responsable du magasin)</H3>
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Point de commande (ESD)"><Input type="number" {...bind('cmd')} /></Field>
          <Field label="Stock de sécurité (ESD)"><Input type="number" {...bind('sec')} /></Field>
          <Field label="Consommation moyenne / jour"><Input type="number" {...bind('avg')} /></Field>
        </div>
      </>}
      <Actions>
        {ed && <Btn on={save}>Enregistrer les repères</Btn>}
        <Btn on={() => openArticleHistory(code)}>Historique</Btn>
        {z === 'entre' && (!da.length ? daBtn : <Btn k="red" on={() => confirmSignal(code)}>Signaler la couverture aux achats</Btn>)}
        {z === 'sous' && <>{!da.length && daBtn}<Btn k="red" on={() => signalCover(code)}>Signaler la couverture aux achats</Btn></>}
      </Actions>
    </>
  );
}
export function openPlanDetail(code) {
  const a = A(code);
  openModal(`${a.code} — ${a.name}`, `Planification au ${STORE(PLAN_STORE).label} (consommation des dotations des vols) • réapprovisionné par le magasin central`, () => <PlanDetail code={code} />);
}
function confirmSignal(code) {
  const a = A(code);
  openModal('Signaler la couverture aux achats ?', `${a.name} : le stock de sécurité n'est pas encore atteint (${fmt(avail(a, PLAN_STORE))} disponibles ESD, sécurité ${fmt(a.minStock)}). Une demande d'achat est déjà en cours.`,
    () => <Actions><Btn on={() => openPlanDetail(code)}>Annuler</Btn><Btn k="red" on={() => signalCover(code)}>Signaler quand même</Btn></Actions>);
}
function signalCover(code) {
  const a = A(code), d = coverDays(a), da = openDaFor(code);
  COVER_SIGNALS.unshift({ code, at: nowT(), days: d, by: me() });
  NOTIFS.unshift({ to: 'ACHATS', date: nowT(), text: `Couverture signalée par le magasin : ${a.name} — ${d == null ? 'non calculable' : d + ' jour(s)'} au rythme de ${a.avgDaily}/jour (ESD ${fmt(avail(a, PLAN_STORE))}, sécurité ${fmt(a.minStock)})${da.length ? `, demande ${da[0].id} en cours` : ''}.` });
  closeModal(); refresh(); toast(`Couverture de ${a.name} signalée au service des achats (${d == null ? 'non calculable' : d + ' j'}).`);
}
