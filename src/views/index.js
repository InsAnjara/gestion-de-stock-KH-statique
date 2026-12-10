// Table des écrans : clé de navigation → composant.
import { Dashboard, Stocks, StocksEscales, EscaleHome } from './stock';
import { Articles, Partenaires } from './articles';
import { Roulant } from './roulant';
import { Achats, Reception } from './achats';
import { TransfertPrest, VolsEscale, DotationEscale, ReceptionsDest } from './envois';
import { Urgences } from './urgences';
import { Sorties } from './sorties';
import { Vols } from './vols';
import { Recuperations, Recuperables } from './recup';
import { ParamDot } from './paramdot';
import { Calendrier } from './calendrier';
import { Perimes, Inventaire, Mouvements } from './controle';
import { Pertes, Rapprochement, Comptes } from './supervision';
import { Tdb } from './tdb';
import { Sofitrans } from './sofitrans';
import { Plombs, RapportRoul } from './plombs';

export const VIEWS = {
  dashboard: Dashboard, stocks: Stocks, stocks_escales: StocksEscales, escale_home: EscaleHome,
  articles: Articles, roulant: Roulant, partenaires: Partenaires,
  achats: Achats, reception: Reception,
  transfert_prest: TransfertPrest, vols_escale: VolsEscale, dotation_escale: DotationEscale, receptions_dest: ReceptionsDest, urgences: Urgences, sorties: Sorties,
  vols: Vols, recuperations: Recuperations, recuperables: Recuperables, param_dot: ParamDot, calendrier: Calendrier,
  perimes: Perimes, inventaire: Inventaire, mouvements: Mouvements,
  pertes: Pertes, rapprochement: Rapprochement, comptes: Comptes,
  tdb: Tdb, sofitrans: Sofitrans, plombs: Plombs, rapport_roul: RapportRoul
};
