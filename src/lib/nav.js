import { state, refresh } from '../store';
import { roleHome } from './helpers';

export function switchRole(role, view) {
  state.role = role;
  if (role === 'prestataire') state.stockStore = 'PREST_ESD';
  if (role !== 'prestataire' && state.stockStore.startsWith('PREST') && role !== 'achats') state.stockStore = 'M1';
  state.view = view || roleHome();
  state.modal = null;
  refresh();
}
export function navigate(view) {
  state.view = view; state.sidebarOpen = false; refresh();
  window.scrollTo(0, 0);
}
