/**
 * Interfaces du contrat « Corrections en masse » (routes backend /corrections).
 * Voir documentation/from_backend/instructions_front.md
 */

export type TypeColonne = 'texte' | 'int' | 'num' | 'bool' | 'date' | 'insee';

export interface ColonneCorrection {
  nom: string;
  type: TypeColonne;
  modifiable: boolean;
  /** Colonne de la ligne qui porte la clé de l'objet modifié (uuid_site, espace ou uuid_acte). */
  cle?: string;
  /** Nom de la liste (dans `listes`) qui alimente la liste déroulante : on édite le code. */
  liste?: string;
  /** Colonne de la ligne qui contient le libellé du code. */
  colonne_libelle?: string;
  /** Explication courte (origine d'une colonne calculée…), affichée en infobulle d'en-tête. */
  explication?: string;
}

export interface ElementListe {
  code: string;
  libelle: string;
}

export type LigneCorrection = Record<string, any> & {
  uuid_site: string;
  espace: string | null;
  uuid_acte: string | null;
};

export interface CorrectionEnAttente {
  id_correction: number;
  champ: string;
  cle: string;
  uuid_site: string;
  valeur_nouvelle: any;
  lot: string;
  auteur: string;
}

export interface TableauCorrections {
  date_lecture: string;
  colonnes: ColonneCorrection[];
  listes: Record<string, ElementListe[]>;
  lignes: LigneCorrection[];
  en_attente: CorrectionEnAttente[];
}

export interface DroitsCorrections {
  cd_salarie: string;
  peut_proposer: boolean;
  peut_valider: boolean;
}

export interface FiltresTableau {
  responsable?: string;
  departement?: string;
  uuid_site?: string;
}

/** Une modification envoyée au backend. */
export interface Modification {
  champ: string;
  uuid_site: string;
  espace: string | null;
  uuid_acte: string | null;
  valeur: any;
  valeur_lue?: any;
}

export interface ErreurModification {
  index: number;
  champ: string;
  uuid_site: string;
  message: string;
}

export type StatutLot = 'brouillon' | 'soumis' | 'traite' | 'abandonne';
export type StatutCorrection = 'en_attente' | 'appliquee' | 'refusee' | 'conflit' | 'echec' | 'retiree';

export interface LotResume {
  uuid_lot: string;
  auteur: string;
  auteur_nom: string;
  date_crea: string;
  date_soumission: string | null;
  commentaire: string | null;
  statut: StatutLot;
  nb_corrections: number;
  par_statut: Partial<Record<StatutCorrection, number>>;
  /** Avec `validateur=moi` : date de ma dernière décision sur ce lot. */
  date_decision_moi?: string | null;
}

export interface CorrectionDetail {
  id_correction: number;
  champ: string;
  /** Pas garanti par le contrat : utilisé s'il est présent pour retrouver la cellule. */
  cle?: string;
  code_site: string;
  nom_site: string;
  valeur_avant: any;
  valeur_avant_libelle?: string | null;
  valeur_nouvelle: any;
  valeur_nouvelle_libelle?: string | null;
  statut: StatutCorrection;
  validateur_nom: string | null;
  date_decision: string | null;
  motif: string | null;
  valeur_base?: any;
  valeur_base_libelle?: string | null;
  conflit?: boolean;
}

export interface LotDetail extends LotResume {
  corrections: CorrectionDetail[];
}

export interface Decision {
  id_correction: number;
  decision: 'valider' | 'refuser';
  motif?: string;
}

export interface BilanDecisions {
  bilan: { appliquee: number; refusee: number; conflit: number; echec: number };
  lot: LotDetail;
}

export const LIBELLES_STATUT_LOT: Record<StatutLot, string> = {
  brouillon: 'Brouillon',
  soumis: 'Soumis',
  traite: 'Traité',
  abandonne: 'Retiré',
};

export const LIBELLES_STATUT_CORRECTION: Record<StatutCorrection, string> = {
  en_attente: 'En attente',
  appliquee: 'Appliquée',
  refusee: 'Refusée',
  conflit: 'Conflit',
  echec: 'Échec',
  retiree: 'Retirée',
};
