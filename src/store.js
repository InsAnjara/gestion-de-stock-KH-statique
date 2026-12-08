// État d'interface + mécanisme de rafraîchissement.
// Les données métier (src/data/db.js) sont des objets mutables : après une modification,
// on appelle refresh() et toute l'application se re-rend (comme render() du prototype).
import { useSyncExternalStore } from 'react';
import { TOMORROW, TODAY } from './data/db';

export const state = {
  sealStatus: 'Conforme — contrôlé à 06:30', tab: {}, role: 'magasinier', escale: 'NOS', view: 'dashboard',
  offline: false, tablet: false, stockStore: 'M1', stockQ: '', partType: 'Tous', volTab: 'programme',
  volDate: TOMORROW, estDate: TOMORROW, recDate: TODAY, recFlight: '', mvtQ: '', recQ: '', roulQ: '',
  // v5.6 : heure simulée (dotations H-2, départs) et accusés de réception du prévisionnel J-1
  clock: '14:30', j1Date: '', j1Ack: { [TODAY]: { by: 'Agent ESD (Prestataire)', at: '02/12/2026 18:40' } }, ucRef: 'UC-B1', seal: '#PL-8842',
  sealShown: '#PL-8842', sealAlert: false, offerDraft: null, offerEdit: null,
  // interface
  modal: null, toastMsg: null, sidebarOpen: false, ucOpen: false, sealOpen: false
};

let version = 0;
const listeners = new Set();
const subscribe = cb => { listeners.add(cb); return () => listeners.delete(cb); };
export function refresh() { version++; listeners.forEach(l => l()); }
export const useVersion = () => useSyncExternalStore(subscribe, () => version);
export function set(patch) { Object.assign(state, patch); refresh(); }
export const setTab = (v, k) => { state.tab[v] = k; refresh(); };
export const tabOf = (v, def) => state.tab[v] || def;

// ----- Modal générique : render() est réévalué à chaque rafraîchissement -----
let modalKey = 0;
export function openModal(title, sub, render) { state.modal = { key: ++modalKey, title, sub, render }; refresh(); }
export function closeModal() { state.modal = null; refresh(); }

// ----- Toast -----
let toastTimer;
export function toast(msg) {
  state.toastMsg = msg; refresh();
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { state.toastMsg = null; refresh(); }, 4500);
}
export function done(msg) { state.modal = null; toast(msg); }
