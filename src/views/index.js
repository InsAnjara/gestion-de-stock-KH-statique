// Table des écrans : clé de navigation → composant.
import { Dashboard, Stocks, StocksEscales, EscaleHome } from './stock';
import { Articles, Roulant, Partenaires } from './articles';
import { Achats, Reception } from './achats';
import { TransfertPrest, VolsEscale, DotationEscale, ReceptionsDest, Urgences } from './envois';
import { Vols, Recuperations } from './vols';
import { Perimes, Inventaire, Mouvements } from './controle';
import { Pertes, Rapprochement, Comptes } from './supervision';
import { Tdb } from './tdb';

export const VIEWS = {
  dashboard: Dashboard, stocks: Stocks, stocks_escales: StocksEscales, escale_home: EscaleHome,
  articles: Articles, roulant: Roulant, partenaires: Partenaires,
  achats: Achats, reception: Reception,
  transfert_prest: TransfertPrest, vols_escale: VolsEscale, dotation_escale: DotationEscale, receptions_dest: ReceptionsDest, urgences: Urgences,
  vols: Vols, recuperations: Recuperations,
  perimes: Perimes, inventaire: Inventaire, mouvements: Mouvements,
  pertes: Pertes, rapprochement: Rapprochement, comptes: Comptes,
  tdb: Tdb
};
