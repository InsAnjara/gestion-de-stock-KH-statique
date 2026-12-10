// Structure de l'application : bandeau, menu latéral, modales (générique, cas d'utilisation, plomb), toast.
import { useState } from 'react';
import { state, refresh, set, openModal, closeModal, toast } from '../store';
import { NOTIFS, USE_CASES, ESCALES, RIGHTS, SORTIES } from '../data/db';
import { ROLES, roleMenu, roleHome, deleg, can, FREEZE, frozenMsg, bellKey, isMag, myStores, now, neededCodes, requested, validatedQty, lineStatus } from '../lib/helpers';
import { BCS, OFFERS, DAS, REQ_PREST, ENVOIS, DEM_ESC, URGENTS, RECOVERIES, REGISTRE, SUGGESTED } from '../data/db';
import { recupTodo } from '../views/recup';
import { sortieTodo } from '../views/sorties';
import { navigate, switchRole } from '../lib/nav';

// ----- Bandeau supérieur -----
const ROLE_OPTS = [['magasinier', 'Magasinier (TNR M1)'], ['responsable', 'Responsable du magasin'], ['escale', "Chef d'escale"], ['prestataire', 'Prestataire restauration (ESD / Roulant)'], ['achats', 'Service des achats'], ['pab_dot', 'PAB — Responsable des dotations'], ['pab_recup', 'PAB — Intervenant de récupération après vol']];
const SEL = 'touch-target bg-white text-xs sm:text-sm font-semibold text-slate-900 rounded-md px-2.5 py-1.5 border border-slate-200 focus:outline-none cursor-pointer';
const myNotifs = () => NOTIFS.filter(n => n.to === bellKey());
function openNotifs() {
  const list = myNotifs(), unread = list.filter(n => !n.read);
  list.forEach(n => n.read = true);
  openModal('Notifications', `${unread.length} non lue(s)`, () => list.length ? (
    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
      {list.map((n, i) => { const isNew = unread.includes(n); return (
        <div key={i} className={`p-2.5 ${isNew ? 'bg-blue-50' : ''}`}><div className="text-[10px] text-slate-500">{n.date}{isNew ? ' • nouveau' : ''}</div><div className="text-slate-800">{n.text}</div></div>
      ); })}
    </div>
  ) : <div className="text-slate-400">Aucune notification.</div>);
}
export function Header() {
  const unread = myNotifs().filter(x => !x.read).length;
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button type="button" onClick={() => set({ sidebarOpen: !state.sidebarOpen })} className="touch-target p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 lg:hidden" title="Menu">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate(roleHome())}>
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs tracking-wider">MD</div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-sm text-slate-900">Commissariat &amp; Stock</span>
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">React v6.0</span>
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block">Frappe UI • Prestations à Bord</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200">
            <span className="text-[11px] font-medium text-slate-500 pl-2 hidden md:inline">Rôle :</span>
            <select value={state.role} onChange={e => switchRole(e.target.value)} className={SEL}>{ROLE_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            {state.role === 'escale' && (
              <select value={state.escale} onChange={e => { state.escale = e.target.value; state.view = roleHome(); refresh(); }} className={SEL}>
                {[...ESCALES, 'TNR'].map(e => <option key={e} value={e}>Escale {e}</option>)}
              </select>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={openNotifs} aria-label="Notifications" className="touch-target relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-100">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2a2 2 0 01-.6 1.4L4 17h5m6 0a3 3 0 11-6 0" /></svg>
            <span className="hidden md:inline">Notifications</span>
            {unread > 0 && <span className="min-w-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold text-center">{unread}</span>}
          </button>
          <button type="button" onClick={() => set({ ucOpen: true })} className="touch-target flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800"><span>Use Cases</span></button>
          <button type="button" title="Simuler coupure réseau" onClick={() => { state.offline = !state.offline; toast(state.offline ? 'Mode hors ligne : saisie sur carnets numérotés.' : 'Connexion rétablie : 3 pièces rapprochées, 1 quantité divergente à vérifier, aucun double mouvement.'); }}
            className="touch-target flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100">
            <span className={state.offline ? 'w-2 h-2 rounded-full bg-amber-500 animate-pulse' : 'w-2 h-2 rounded-full bg-emerald-500'} />
            <span className="hidden sm:inline">{state.offline ? 'Hors ligne (pièces n°)' : 'En ligne • TNR'}</span>
            <span className="font-mono text-[11px] opacity-80">{state.clock || '14:30'}</span>
          </button>
          <button type="button" onClick={() => { state.tablet = !state.tablet; toast(state.tablet ? 'Mode tablette (zones tactiles élargies).' : 'Mode bureau.'); }}
            className="touch-target flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="2" /><line x1="12" y1="18" x2="12.01" y2="18" /></svg>
            <span className="hidden md:inline">Tablette</span>
          </button>
        </div>
      </div>
    </header>
  );
}
export const OfflineBanner = () => state.offline && (
  <div id="offlineBanner" className="bg-amber-50 border-b border-amber-300 px-4 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
    <div className="flex items-center gap-2">
      <span className="font-bold px-2 py-0.5 rounded bg-amber-200 text-amber-900">MODE HORS LIGNE</span>
      <span>Saisie sur <strong>pièces papier numérotées</strong>. Rapprochement anti-doublon au retour de la connexion.</span>
    </div>
    <span className="font-mono font-semibold">3 pièces en attente</span>
  </div>
);

// ----- Menu latéral -----
function badgeFor(id) {
  const r = state.role;
  switch (id) {
    case 'achats': return r === 'achats' ? neededCodes().filter(c => requested(c) > validatedQty(c)).length + BCS.filter(b => b.status === 'Émis par le magasin').length : OFFERS.filter(o => !o.archived && o.lines.some(l => lineStatus(l) === 'En attente')).length + (r === 'responsable' ? DAS.filter(d => d.status === 'À approuver').length : 0);
    case 'reception': return BCS.filter(b => ['Commandé', 'Attente remplacement'].includes(b.status)).length;
    case 'transfert_prest': return isMag() ? REQ_PREST.filter(d => d.status === 'Nouvelle').length + ENVOIS.filter(e => e.kind === 'PREST' && e.status === 'Brouillon').length : 0;
    case 'dotation_escale': return isMag() ? DEM_ESC.filter(d => d.status === 'Non traitée').length : 0;
    case 'receptions_dest': return ENVOIS.filter(e => myStores().includes(e.dest) && ['En transit', 'Partiellement reçu'].includes(e.status)).length;
    case 'urgences': return r === 'escale' ? URGENTS.filter(u => u.escale === state.escale && u.status === 'Brouillon').length : 0;
    case 'recuperations': return RECOVERIES.filter(x => (r !== 'pab_recup' || x.site === state.escale) && recupTodo(x)).length;
    case 'sorties': return SORTIES.filter(x => (r !== 'escale' || x.store === state.escale) && sortieTodo(x)).length;
    case 'perimes': return REGISTRE.filter(x => x.status !== 'Exécuté').length;
    case 'inventaire': return isMag() ? SUGGESTED.length : 0;
    default: return 0;
  }
}
// v6.0 — menus en sections dépliables (sauf menus courts) ; une section fermée affiche la somme de ses compteurs
const MENU_COLLAPSE_MIN = 8;
const menuOpen = sec => { state.menuOpen = state.menuOpen || {}; return state.menuOpen[sec] ?? roleMenu().find(g => g.section === sec).items.some(i => i[0] === state.view); };
const toggleMenu = sec => { state.menuOpen = state.menuOpen || {}; state.menuOpen[sec] = !menuOpen(sec); refresh(); };
export function Sidebar() {
  const coll = roleMenu().reduce((t, g) => t + g.items.length, 0) >= MENU_COLLAPSE_MIN;
  return (
    <>
      {state.sidebarOpen && <div className="fixed inset-0 bg-slate-900/30 z-20 lg:hidden" onClick={() => set({ sidebarOpen: false })} />}
      <aside className={`fixed lg:static inset-y-0 left-0 z-20 w-64 bg-white border-r border-slate-200 flex flex-col justify-between transform ${state.sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 transition-transform duration-200 pt-14 lg:pt-0`}>
        <div className="p-3 overflow-y-auto">
          <nav className="space-y-1">
            {roleMenu().map(g => { const open = !coll || menuOpen(g.section), nb = g.items.reduce((t, i) => t + (badgeFor(i[0]) || 0), 0); return (
              <div key={g.section} className="pt-1">
                {coll ? (
                  <button type="button" onClick={() => toggleMenu(g.section)} className="w-full flex items-center justify-between px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-900">
                    <span>{g.section}</span>
                    <span className="flex items-center gap-1">{!open && nb > 0 && <span className="text-[9px] font-bold px-1.5 rounded-full bg-amber-100 text-amber-800 normal-case">{nb}</span>}<span>{open ? '▾' : '▸'}</span></span>
                  </button>
                ) : <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{g.section}</div>}
                <div className={`space-y-0.5 ${open ? '' : 'hidden'}`}>
                  {g.items.map(([id, label]) => {
                    const active = state.view === id, b = badgeFor(id);
                    const bc = id === 'urgences' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800';
                    return (
                      <button key={id} type="button" onClick={() => navigate(id)} className={`nav-item w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium ${active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
                        <span className="truncate pr-2 text-left">{label}</span>
                        {b > 0 && <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${active ? 'bg-white/20 text-white' : bc}`}>{b}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ); })}
          </nav>
        </div>
        <div className="p-3 border-t border-slate-200 bg-slate-50/70 space-y-2">
          <button type="button" onClick={openSealModal} className="touch-target w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-xs font-medium text-slate-800">
            <span className="flex items-center gap-2"><span className={state.sealAlert ? 'w-2 h-2 rounded-full bg-red-600 animate-ping' : 'w-2 h-2 rounded-full bg-emerald-500'} />Plomb M1 : <strong className="font-mono">{state.sealShown}</strong></span>
            <span className="text-slate-400">Contrôler</span>
          </button>
          <div className="text-[11px] text-slate-500 px-1">Heure locale Antananarivo (UTC+3)</div>
        </div>
      </aside>
    </>
  );
}

// Bandeau : gel du magasin central (inventaire annuel phase 3) + délégation du responsable
export function SuppBanner() {
  const d = deleg(), fr = FREEZE.id && ['magasinier', 'responsable', 'pab_dot', 'prestataire'].includes(state.role);
  return (
    <>
      {fr && <div className="p-2.5 rounded-lg danger-box text-xs font-semibold">{frozenMsg()}</div>}
      {d && <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs">Délégation {d.id} : {ROLES.magasinier.user} remplace <strong>{d.titulaire}</strong> (responsable du magasin) jusqu'au {d.to}. {RIGHTS.deleg_self.roles.includes('magasinier') ? 'Accès temporaire : auto-validation autorisée.' : 'Auto-validation bloquée (ses propres demandes et comptages).'} {RIGHTS.deleg_corr.roles.includes('magasinier') ? 'Accès temporaire : corrections autorisées.' : 'Corrections bloquées.'}</div>}
    </>
  );
}

// ----- Modal générique -----
export function ModalHost() {
  const m = state.modal;
  if (!m) return null;
  return (
    <div className="fixed inset-0 bg-slate-900/50 z-40 flex items-center justify-center p-2 sm:p-4">
      <div className="frappe-card max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div><h3 className="text-base font-bold text-slate-900">{m.title}</h3><p className="text-xs text-slate-500">{m.sub || ''}</p></div>
          <button type="button" onClick={closeModal} className="touch-target px-3 py-1 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 shrink-0">✕ Fermer</button>
        </div>
        <div key={m.key} className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">{m.render()}</div>
      </div>
    </div>
  );
}

// ----- Référentiel des cas d'utilisation -----
export function UcModal() {
  const [pkg, setPkg] = useState('ALL');
  const [q, setQ] = useState('');
  if (!state.ucOpen) return null;
  const ql = q.trim().toLowerCase();
  const list = USE_CASES.filter(u => (pkg === 'ALL' || u.pkg === pkg) && (!ql || (u.ref + u.title + u.actor).toLowerCase().includes(ql)));
  const a = USE_CASES.find(u => u.ref === state.ucRef) || list[0];
  const close = () => set({ ucOpen: false });
  return (
    <div className="fixed inset-0 bg-slate-900/50 z-40 flex items-center justify-center p-2 sm:p-4">
      <div className="frappe-card max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
          <div><h2 className="text-base font-bold text-slate-900">Référentiel des cas d'utilisation (paquets A → H)</h2><p className="text-xs text-slate-500">Cliquez sur un cas pour voir le scénario et l'ouvrir dans le prototype.</p></div>
          <button type="button" onClick={close} className="touch-target px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700">✕ Fermer</button>
        </div>
        <div className="p-3 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-white">
          <select value={pkg} onChange={e => setPkg(e.target.value)} className="touch-target frappe-input px-3 py-2 font-semibold">
            {[['ALL', 'Tous les paquets (A à H)'], ['A', 'A — Référentiels & accès'], ['B', 'B — Mouvements magasin'], ['C', 'C — Consultation & exports'], ['D', 'D — Inventaire & écarts'], ['E', 'E — Vols & récupérations'], ['F', 'F — Escales & prestataire'], ['G', 'G — Pilotage & achats'], ['H', 'H — Douane']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher UC-B1, acteur..." className="touch-target frappe-input px-3 py-2" />
        </div>
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="lg:col-span-6 overflow-y-auto max-h-[60vh]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500 sticky top-0"><tr><th className="p-2.5">Réf.</th><th className="p-2.5">Cas d'utilisation</th><th className="p-2.5">Acteur</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {list.map(u => (
                  <tr key={u.ref} onClick={() => set({ ucRef: u.ref })} className={`cursor-pointer ${a && a.ref === u.ref ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'}`}>
                    <td className="p-2.5 font-mono font-bold">{u.ref}</td><td className="p-2.5 font-semibold">{u.title}</td><td className="p-2.5">{u.actor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="lg:col-span-6 p-4 space-y-3 text-xs bg-white">
            {a && <>
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div><span className="font-mono font-bold text-blue-700">{a.ref}</span><h3 className="text-base font-bold text-slate-900 mt-0.5">{a.title}</h3><div className="text-slate-500 mt-0.5">Acteur : <strong>{a.actor}</strong></div></div>
                <button type="button" onClick={() => { state.ucOpen = false; switchRole(a.role, a.view); }} className="touch-target px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold shrink-0">Tester l'écran →</button>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 leading-relaxed text-slate-800">{a.desc}</div>
            </>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ----- Contrôle du plomb -----
let sealKey = 0;
export function openSealModal() { sealKey++; set({ sealOpen: true }); }
function SealBody() {
  const [v, setV] = useState(state.seal);
  const [fb, setFb] = useState(null);
  const close = () => set({ sealOpen: false });
  const verify = () => {
    const x = v.trim().toUpperCase();
    if (x === state.seal) {
      setFb({ ok: true, text: `Conforme : le plomb ${x} correspond à celui posé à la fermeture.` });
      set({ sealShown: x, sealAlert: false, sealStatus: 'Conforme — contrôlé à 14:30' });
    } else {
      setFb({ ok: false, text: `ALERTE : écart de plomb (${x} au lieu de ${state.seal}), 14:30. Signalement immédiat envoyé au responsable.` });
      NOTIFS.unshift({ to: 'M1', date: now(), text: `ALERTE plomb M1 : ${x} relevé au lieu de ${state.seal}.` });
      set({ sealShown: x + ' (!)', sealAlert: true, sealStatus: `ÉCART — ${x} relevé à 14:30` });
    }
  };
  return (
    <div className="frappe-card max-w-md w-full p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div><h3 className="text-base font-bold text-slate-900">Contrôle du plomb — Magasin central M1</h3><p className="text-xs text-slate-500">Numéro consigné à la fermeture, vérifié à l'ouverture.</p></div>
        <button type="button" onClick={close} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500">✕</button>
      </div>
      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
        <div className="flex justify-between"><span className="text-slate-500">Plomb posé à la fermeture :</span> <strong className="font-mono text-slate-900">{state.seal}</strong></div>
        <div className="flex justify-between"><span className="text-slate-500">Agent fermeture :</span> <span>Rakoto J. (Magasinier) — 02/12/2026 17:30</span></div>
      </div>
      <div className="space-y-1.5 text-xs">
        <label className="block font-semibold text-slate-700">Numéro relevé à l'ouverture :</label>
        <input type="text" value={v} onChange={e => setV(e.target.value)} className="touch-target w-full frappe-input px-3 py-2 text-sm font-mono uppercase" />
        <p className="text-[11px] text-slate-500">Un numéro différent déclenche un signalement immédiat au supérieur.</p>
      </div>
      {fb && <div className={`p-2.5 rounded-lg text-xs font-medium ${fb.ok ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'danger-box'}`}>{fb.text}</div>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={close} className="touch-target px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700">Fermer</button>
        <button type="button" onClick={verify} className="touch-target px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold">Consigner &amp; vérifier</button>
      </div>
    </div>
  );
}
export const SealModal = () => state.sealOpen && (
  <div className="fixed inset-0 bg-slate-900/50 z-40 flex items-center justify-center p-4"><SealBody key={sealKey} /></div>
);

export const Toast = () => state.toastMsg && (
  <div id="toastBox" className="fixed bottom-4 right-4 z-50 max-w-sm bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg text-xs flex items-center gap-2.5">
    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
    <span>{state.toastMsg}</span>
  </div>
);
