import { Component, EventEmitter, HostListener, Input, OnInit, Output, ViewChild, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatPaginator, MatPaginatorIntl, MatPaginatorModule } from '@angular/material/paginator';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { RouterLink } from '@angular/router';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';

import { CustomMatPaginatorIntl } from '../../../shared/costomMaterial/custom-matpaginator-intl';
import { ConfirmationService } from '../../../shared/services/confirmation.service';
import { SnackbarService } from '../../../shared/services/snackbar.service';
import { CommuneIgnService } from '../../../chiro/services/commune-ign.service';
import { CorrectionsService } from '../corrections.service';
import {
  ColonneCorrection, CorrectionEnAttente, DroitsCorrections, ElementListe, ErreurModification,
  LigneCorrection, Modification, TableauCorrections,
} from '../corrections';
import { CommunesDialogComponent, CommunesDialogData } from '../communes-dialog/communes-dialog.component';

/** Une cellule modifiée localement. */
interface Edition {
  champ: string;
  /** Valeur de la clé de l'objet modifié (uuid_site, espace ou uuid_acte). */
  cle: string;
  /** Ligne d'origine (fournit les trois clés et la valeur lue). */
  ligne: LigneCorrection;
  colonne: ColonneCorrection;
  /** Valeur saisie, normalisée en texte ('' = vider). */
  valeur: string;
  /** Texte affiché pour les communes (noms). */
  affichage?: string;
  /** Enregistrée dans le brouillon courant. */
  enregistre: boolean;
  /** id_correction dans le brouillon, pour pouvoir la retirer. */
  idCorrection?: number;
  erreur?: string;
}

const COLONNES_CLES = ['uuid_site', 'espace', 'uuid_acte'];

/** Colonne épinglée à gauche : elle ne se déplace pas. */
const COLONNE_FIXE = 'code';

/**
 * Origine des colonnes non modifiables ici (calculées ou gérées ailleurs),
 * affichée en infobulle d'en-tête. Prioritaire sur `colonne.explication` du backend.
 */
const EXPLICATIONS_COLONNES: Record<string, string> = {
  departement: 'Déduit des communes du site : modifiez la colonne Insee.',
  fin_site: 'Déduite des dates de fin des actes MFU du site : modifiez Fin acte.',
  surface_acte: 'Somme des surfaces des parcelles de l’acte : modifiez les parcelles dans la fiche du site.',
  nb_milieux: 'Nombre de milieux du site (fiche du site).',
  alerte_fin: 'Calculée à partir de la fin d’acte.',
  communes: 'Noms des communes : modifiez la colonne Insee.',
  lien_acte: 'Acte principal ou secondaire (acte multi-sites).',
};
/** Ordre des colonnes choisi par l'utilisateur (confort personnel, dans son navigateur). */
const CLE_ORDRE_COLONNES = 'corrections-masse.ordre-colonnes';

/** typ_site « Projet MFU » : le site devient un projet MFU à la validation (supprimé ou invalidé). */
const TYP_SITE_PMFU = 'PMFU';
/** Libellé de cette option : c'est une action (transfert), pas un type de site. */
const LIBELLE_VERS_PMFU = 'Vers projet MFU';
/** Seul un « Autre site » peut devenir un projet MFU. */
const TYP_SITE_AUTRE = '4';
const AVERTISSEMENT_PMFU = 'À la validation, ce site deviendra un projet MFU : il sera supprimé, '
  + 'ou invalidé s’il a un historique d’actions.';

/**
 * Tableau « Extraction base » éditable : une ligne par couple (site, acte).
 * Les cellules modifiées sont surlignées puis envoyées par lot (brouillon ou soumis au cadre).
 */
@Component({
  selector: 'app-corrections-tableau',
  standalone: true,
  imports: [
    DatePipe, FormsModule, MatTableModule, MatSortModule, MatPaginatorModule, MatFormFieldModule,
    MatInputModule, MatSelectModule, MatIconModule, MatTooltipModule, MatButtonModule,
    MatSlideToggleModule, MatProgressSpinnerModule, MatDialogModule, RouterLink, DragDropModule,
  ],
  templateUrl: './corrections-tableau.component.html',
  styleUrl: './corrections-tableau.component.scss',
  providers: [{ provide: MatPaginatorIntl, useClass: CustomMatPaginatorIntl }],
})
export class CorrectionsTableauComponent implements OnInit {
  @Input({ required: true }) droits!: DroitsCorrections;
  /** Émis après un enregistrement ou un envoi (les listes de lots doivent être relues). */
  @Output() modifie = new EventEmitter<void>();

  private service = inject(CorrectionsService);
  private confirmation = inject(ConfirmationService);
  private snackbar = inject(SnackbarService);
  private dialog = inject(MatDialog);
  departements = inject(CommuneIgnService).departements;

  // ── Données ────────────────────────────────────────────────────────────────
  tableau: TableauCorrections | null = null;
  colonnes: ColonneCorrection[] = [];
  displayedColumns: string[] = [];
  dataSource = new MatTableDataSource<LigneCorrection>([]);
  private libelles: Record<string, Map<string, string>> = {};
  private libellesAmbigus: Record<string, Set<string>> = {};
  private attente = new Map<string, CorrectionEnAttente[]>();
  private texteLignes = new WeakMap<LigneCorrection, string>();

  // ── Filtres ────────────────────────────────────────────────────────────────
  responsable = '';
  departement = '';
  recherche = '';
  seulementModifiees = false;
  seulementEnAttente = false;
  /** Codes de type de site retenus (vide = tous). */
  typesSite: string[] = [];

  // ── Édition ────────────────────────────────────────────────────────────────
  editions = new Map<string, Edition>();
  /** id_correction du brouillon à retirer au prochain enregistrement. */
  private aRetirer = new Set<number>();
  enEdition: { ligne: LigneCorrection; colonne: ColonneCorrection } | null = null;
  erreursEnvoi: { message: string; cle?: string }[] = [];

  // ── Lot ────────────────────────────────────────────────────────────────────
  brouillon: string | null = null;
  /** Corrections du brouillon qui ne sont pas dans le tableau affiché. */
  brouillonHorsTableau = 0;
  commentaire = '';

  chargement = false;
  envoi = false;
  /** Des lots ont changé ailleurs (onglets) : proposer de relire le tableau. */
  aRelire = false;

  @ViewChild(MatSort) set sort(s: MatSort) {
    if (s) this.dataSource.sort = s;
  }
  @ViewChild(MatPaginator) set paginator(p: MatPaginator) {
    if (p) this.dataSource.paginator = p;
  }

  async ngOnInit(): Promise<void> {
    this.responsable = this.droits?.cd_salarie ?? '';
    this.dataSource.sortingDataAccessor = (ligne, nom) => this.valeurTri(ligne, nom);
    this.dataSource.filterPredicate = (ligne, filtre) => this.filtrer(ligne, filtre);
    await this.charger();
  }

  @HostListener('window:beforeunload', ['$event'])
  avantDeQuitter(event: BeforeUnloadEvent): void {
    if (this.nbNonEnregistrees) event.preventDefault();
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Chargement
  // ════════════════════════════════════════════════════════════════════════════

  /** Charge (ou recharge) le tableau ; demande confirmation s'il y a des modifications non enregistrées. */
  async recharger(): Promise<void> {
    if (this.nbNonEnregistrees) {
      const ok = await firstValueFrom(this.confirmation.confirm('Recharger le tableau',
        `${this.nbNonEnregistrees} modification(s) non enregistrée(s) seront perdues. Continuer ?`, 'confirm'));
      if (!ok) return;
    }
    await this.charger();
  }

  private async charger(): Promise<void> {
    this.chargement = true;
    this.enEdition = null;
    this.erreursEnvoi = [];
    this.aRelire = false;
    try {
      const tableau = await this.service.getTableau({
        responsable: this.responsable.trim() || undefined,
        departement: this.departement || undefined,
      });
      this.preparer(tableau);
      this.editions = new Map();
      this.aRetirer.clear();
      if (this.droits.peut_proposer) await this.reprendreBrouillon();
      this.appliquerFiltre();
    } catch (e) {
      this.snackbar.error('Erreur de chargement du tableau : ' + this.message(e), 'Fermer', 8000);
    } finally {
      this.chargement = false;
    }
  }

  private preparer(tableau: TableauCorrections): void {
    this.tableau = tableau;
    const libellesCols = new Set(tableau.colonnes.map(c => c.colonne_libelle).filter(Boolean));
    this.colonnes = tableau.colonnes.filter(c => !COLONNES_CLES.includes(c.nom) && !libellesCols.has(c.nom));
    this.displayedColumns = this.ordonner(this.colonnes.map(c => c.nom));

    this.libelles = {};
    this.libellesAmbigus = {};
    for (const [nom, elements] of Object.entries(tableau.listes ?? {})) {
      this.libelles[nom] = new Map((elements ?? []).map(e => [String(e.code), e.libelle]));
      const vus = new Set<string>();
      const ambigus = new Set<string>();
      for (const e of elements ?? []) (vus.has(e.libelle) ? ambigus : vus).add(e.libelle);
      this.libellesAmbigus[nom] = ambigus;
    }

    this.attente = new Map();
    for (const c of tableau.en_attente ?? []) {
      const cle = `${c.champ}|${c.cle}`;
      this.attente.set(cle, [...(this.attente.get(cle) ?? []), c]);
    }

    this.texteLignes = new WeakMap();
    this.dataSource.data = tableau.lignes ?? [];
  }

  /** Reprend le dernier brouillon de l'utilisateur (ses corrections réapparaissent dans le tableau). */
  private async reprendreBrouillon(): Promise<void> {
    this.brouillon = null;
    this.brouillonHorsTableau = 0;
    this.commentaire = '';
    try {
      const lots = (await this.service.getLots({ auteur: 'moi' })).filter(l => l.statut === 'brouillon');
      if (!lots.length) return;
      lots.sort((a, b) => b.date_crea.localeCompare(a.date_crea));
      const lot = await this.service.getLot(lots[0].uuid_lot);
      this.brouillon = lot.uuid_lot;
      this.commentaire = lot.commentaire ?? '';
      for (const c of lot.corrections ?? []) {
        if (c.statut !== 'en_attente') continue;
        const colonne = this.colonnes.find(col => col.nom === c.champ);
        const ligne = colonne ? this.trouverLigne(colonne, c.cle, c.code_site) : undefined;
        if (!colonne || !ligne) {
          this.brouillonHorsTableau++;
          continue;
        }
        const valeur = this.normaliser(c.valeur_nouvelle, colonne);
        const cle = String(ligne[colonne.cle!]);
        this.editions.set(`${colonne.nom}|${cle}`, {
          champ: colonne.nom, cle, ligne, colonne, valeur, enregistre: true, idCorrection: c.id_correction,
          affichage: colonne.type === 'insee' ? (c.valeur_nouvelle_libelle ?? valeur.split('|').join(', ')) : undefined,
        });
      }
    } catch (e) {
      console.error('[CorrectionsTableau] reprise du brouillon impossible', e);
    }
  }

  /**
   * Retrouve la ligne d'une correction : par la clé si le backend la fournit,
   * sinon par le code du site (seulement pour les champs site / espace, un acte n'étant pas identifiable ainsi).
   */
  private trouverLigne(colonne: ColonneCorrection, cle: string | undefined, codeSite: string): LigneCorrection | undefined {
    const lignes = this.dataSource.data;
    if (cle) return lignes.find(l => String(l[colonne.cle!]) === String(cle));
    if (colonne.cle === 'uuid_acte') return undefined;
    return lignes.find(l => String(l['code']) === String(codeSite));
  }

  /** Appelé par la page quand des lots ont changé dans un autre onglet. */
  async signalerChangement(): Promise<void> {
    this.aRelire = true;
    if (!this.brouillon) return;
    try {
      const lot = await this.service.getLot(this.brouillon);
      if (lot.statut !== 'brouillon') {
        // Le brouillon a été soumis ou retiré depuis « Mes envois »
        for (const [cle, ed] of this.editions) if (ed.enregistre) this.editions.delete(cle);
        this.brouillon = null;
        this.brouillonHorsTableau = 0;
        this.aRetirer.clear();
        this.appliquerFiltre();
      }
    } catch { /* sans incidence */ }
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Filtres et tri
  // ════════════════════════════════════════════════════════════════════════════

  // ── Ordre des colonnes (glisser-déposer des en-têtes) ──────────────────────

  /** Applique l'ordre mémorisé : colonnes connues dans cet ordre, nouvelles colonnes à la fin. */
  private ordonner(noms: string[]): string[] {
    let memorise: string[] = [];
    try {
      memorise = JSON.parse(localStorage.getItem(CLE_ORDRE_COLONNES) ?? '[]');
    } catch { /* stockage indisponible : ordre par défaut */ }
    if (!Array.isArray(memorise) || !memorise.length) return noms;
    const ordre = memorise.filter(n => noms.includes(n));
    const reste = noms.filter(n => !ordre.includes(n));
    const resultat = [...ordre, ...reste];
    // La colonne fixe reste en tête
    return resultat.includes(COLONNE_FIXE)
      ? [COLONNE_FIXE, ...resultat.filter(n => n !== COLONNE_FIXE)]
      : resultat;
  }

  deplacerColonne(event: CdkDragDrop<string[]>): void {
    const debut = this.displayedColumns[0] === COLONNE_FIXE ? 1 : 0;
    const cible = Math.max(event.currentIndex, debut);
    if (event.previousIndex === cible) return;
    const colonnes = [...this.displayedColumns];
    moveItemInArray(colonnes, event.previousIndex, cible);
    this.displayedColumns = colonnes;
    try {
      localStorage.setItem(CLE_ORDRE_COLONNES, JSON.stringify(colonnes));
    } catch { /* stockage indisponible : l'ordre vaut pour cette visite */ }
  }

  get ordreModifie(): boolean {
    const defaut = this.colonnes.map(c => c.nom);
    return this.displayedColumns.some((n, i) => n !== defaut[i]);
  }

  reinitialiserOrdre(): void {
    this.displayedColumns = this.colonnes.map(c => c.nom);
    try {
      localStorage.removeItem(CLE_ORDRE_COLONNES);
    } catch { /* sans incidence */ }
  }

  appliquerFiltre(): void {
    this.dataSource.filter = JSON.stringify({
      t: this.normaliserTexte(this.recherche), m: this.seulementModifiees, a: this.seulementEnAttente, ts: this.typesSite,
    });
    this.dataSource.paginator?.firstPage();
  }

  /** Types de site proposés dans le filtre (liste typ_sites du tableau). */
  /** Types de site proposés dans le filtre : sans « Projet MFU », qui est une action et non un type. */
  get listeTypesSite(): ElementListe[] {
    return (this.tableau?.listes?.['typ_sites'] ?? []).filter(t => String(t.code) !== TYP_SITE_PMFU);
  }

  effacerRecherche(): void {
    this.recherche = '';
    this.appliquerFiltre();
  }

  private filtrer(ligne: LigneCorrection, filtre: string): boolean {
    const { t, m, a, ts } = JSON.parse(filtre);
    if (ts?.length) {
      // Valeur courante (y compris une modification en cours) de la colonne typ_site
      const colonne = this.colonnes.find(c => c.nom === 'typ_site');
      const code = colonne ? this.valeur(ligne, colonne) : String(ligne['typ_site'] ?? '');
      if (!ts.includes(code)) return false;
    }
    if (m && !this.colonnes.some(c => this.edition(ligne, c))) return false;
    if (a && !this.colonnes.some(c => this.enAttente(ligne, c))) return false;
    if (!t) return true;
    let texte = this.texteLignes.get(ligne);
    if (texte === undefined) {
      texte = this.normaliserTexte(this.colonnes.map(c => `${ligne[c.nom] ?? ''} ${this.affichage(ligne, c)}`).join(' '));
      this.texteLignes.set(ligne, texte);
    }
    return texte.includes(t);
  }

  private valeurTri(ligne: LigneCorrection, nom: string): string | number {
    const colonne = this.colonnes.find(c => c.nom === nom);
    if (!colonne) return '';
    const v = this.valeur(ligne, colonne);
    if ((colonne.type === 'int' || colonne.type === 'num') && v !== '' && !isNaN(Number(v))) return Number(v);
    return this.normaliserTexte(this.affichage(ligne, colonne));
  }

  private normaliserTexte(s: string): string {
    return (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Valeurs et affichage des cellules
  // ════════════════════════════════════════════════════════════════════════════

  private cleEdition(ligne: LigneCorrection, colonne: ColonneCorrection): string | null {
    const cle = colonne.cle ? ligne[colonne.cle] : null;
    return cle === null || cle === undefined || cle === '' ? null : `${colonne.nom}|${cle}`;
  }

  edition(ligne: LigneCorrection, colonne: ColonneCorrection): Edition | undefined {
    if (!colonne.modifiable) return undefined;
    const cle = this.cleEdition(ligne, colonne);
    return cle ? this.editions.get(cle) : undefined;
  }

  enAttente(ligne: LigneCorrection, colonne: ColonneCorrection): CorrectionEnAttente[] | undefined {
    if (!colonne.modifiable) return undefined;
    const cle = this.cleEdition(ligne, colonne);
    return cle ? this.attente.get(cle) : undefined;
  }

  /** Valeur normalisée en texte : '' (vide), 'true'/'false', 'AAAA-MM-JJ', codes INSEE joints par '|'. */
  normaliser(v: any, colonne: ColonneCorrection): string {
    if (v === null || v === undefined) return '';
    if (colonne.type === 'bool') return v === true || v === 'true' || v === 't' ? 'true' : v === '' ? '' : 'false';
    if (colonne.type === 'insee') return Array.isArray(v) ? [...v].sort().join('|') : String(v);
    if (colonne.type === 'date') return String(v).substring(0, 10);
    return String(v);
  }

  /** Valeur courante (modifiée ou d'origine), normalisée. */
  valeur(ligne: LigneCorrection, colonne: ColonneCorrection): string {
    return this.edition(ligne, colonne)?.valeur ?? this.normaliser(ligne[colonne.nom], colonne);
  }

  affichage(ligne: LigneCorrection, colonne: ColonneCorrection): string {
    if (colonne.nom === 'departement') {
      const deduit = this.departementDeduit(ligne);
      if (deduit !== null) return deduit;
    }
    const ed = this.edition(ligne, colonne);
    const v = ed?.valeur ?? this.normaliser(ligne[colonne.nom], colonne);
    if (v === '') return '';
    if (colonne.nom === 'typ_site' && v === TYP_SITE_PMFU) return LIBELLE_VERS_PMFU;
    if (colonne.liste) {
      if (!ed && colonne.colonne_libelle && ligne[colonne.colonne_libelle]) {
        return this.libelleCode(colonne.liste, v, ligne[colonne.colonne_libelle]);
      }
      return this.libelleCode(colonne.liste, v);
    }
    switch (colonne.type) {
      case 'bool': return v === 'true' ? 'Oui' : 'Non';
      case 'date': {
        const [a, m, j] = v.split('-');
        return j ? `${j}/${m}/${a}` : v;
      }
      case 'insee': return ed ? (ed.affichage ?? v.split('|').join(', ')) : (ligne['communes'] ?? v.split('|').join(', '));
      default: return v;
    }
  }

  /** Libellé d'un code ; « code - libellé » quand le libellé est partagé par plusieurs codes. */
  libelleCode(liste: string, code: string, libelle?: string): string {
    const lib = libelle ?? this.libelles[liste]?.get(code);
    if (!lib) return code;
    return this.libellesAmbigus[liste]?.has(lib) ? `${code} - ${lib}` : lib;
  }

  elementsListe(colonne: ColonneCorrection): ElementListe[] {
    return colonne.liste ? (this.tableau?.listes?.[colonne.liste] ?? []) : [];
  }

  /**
   * Choix proposés dans la liste déroulante d'une cellule.
   * « Projet MFU » n'est proposé que sur un « Autre site » (le backend refuse sinon).
   */
  optionsListe(ligne: LigneCorrection, colonne: ColonneCorrection): ElementListe[] {
    const elements = this.elementsListe(colonne);
    if (colonne.nom !== 'typ_site') return elements;
    const origine = this.normaliser(ligne['typ_site'], colonne);
    if (origine !== TYP_SITE_AUTRE) return elements.filter(e => String(e.code) !== TYP_SITE_PMFU);
    return elements.map(e => String(e.code) === TYP_SITE_PMFU ? { ...e, libelle: LIBELLE_VERS_PMFU } : e);
  }

  /** Vrai si la modification transforme le site en projet MFU. */
  private estPassageEnPmfu(ed: Edition): boolean {
    return ed.champ === 'typ_site' && ed.valeur === TYP_SITE_PMFU;
  }

  get nbPassagesEnPmfu(): number {
    let n = 0;
    for (const ed of this.editions.values()) if (this.estPassageEnPmfu(ed)) n++;
    return n;
  }

  /** Vrai si la cellule peut être modifiée par l'utilisateur. */
  modifiable(ligne: LigneCorrection, colonne: ColonneCorrection): boolean {
    if (!this.droits?.peut_proposer || !colonne.modifiable || this.envoi) return false;
    if (!this.cleEdition(ligne, colonne)) return false; // ex. colonnes d'acte d'un site sans acte
    if (colonne.nom === 'milieu_principal' && Number(ligne['nb_milieux']) > 1) return false;
    return true;
  }

  /** Grisée : colonne modifiable mais cellule verrouillée. */
  verrouillee(ligne: LigneCorrection, colonne: ColonneCorrection): boolean {
    return colonne.modifiable && !!this.droits?.peut_proposer && !this.modifiable(ligne, colonne) && !this.envoi;
  }

  /**
   * Départements déduits des communes modifiées de la ligne (2 premiers caractères des codes INSEE),
   * ou null si les communes n'ont pas été modifiées. Affichage seulement : rien n'est envoyé.
   */
  departementDeduit(ligne: LigneCorrection): string | null {
    const colonneInsee = this.colonnes.find(c => c.type === 'insee');
    const ed = colonneInsee ? this.edition(ligne, colonneInsee) : undefined;
    if (!ed) return null;
    const depts = [...new Set(ed.valeur.split('|').filter(Boolean).map(c => c.substring(0, 2)))].sort();
    return depts.join(', ');
  }

  /** Infobulle d'en-tête : origine d'une colonne non modifiable. */
  explicationColonne(colonne: ColonneCorrection): string {
    return EXPLICATIONS_COLONNES[colonne.nom] ?? colonne.explication ?? '';
  }

  infobulle(ligne: LigneCorrection, colonne: ColonneCorrection): string {
    const lignes: string[] = [];
    if (colonne.nom === 'departement' && this.departementDeduit(ligne) !== null) {
      lignes.push('Recalculé à partir des communes modifiées (en base : ' + (ligne['departement'] ?? '∅') + ')');
    }
    if (colonne.modifiable && this.droits?.peut_proposer && !this.cleEdition(ligne, colonne)) {
      lignes.push(colonne.cle === 'uuid_acte' ? 'Ce site n’a pas d’acte MFU' : 'Rien à modifier sur cette ligne');
    }
    const ed = this.edition(ligne, colonne);
    if (ed?.erreur) lignes.push('⚠ ' + ed.erreur);
    if (ed && this.estPassageEnPmfu(ed)) lignes.push('⚠ ' + AVERTISSEMENT_PMFU);
    if (ed) {
      const origine = this.normaliser(ligne[colonne.nom], colonne);
      const avant = origine === '' ? '∅' : (colonne.type === 'insee' ? (ligne['communes'] || origine) : origine);
      lignes.push(`Valeur en base : ${avant}` + (ed.enregistre ? ' (modification enregistrée dans le brouillon)' : ''));
    }
    for (const a of this.enAttente(ligne, colonne) ?? []) {
      lignes.push(`En attente de validation (${a.auteur}) : ${this.normaliser(a.valeur_nouvelle, colonne) || '∅'}`);
    }
    if (colonne.nom === 'milieu_principal' && Number(ligne['nb_milieux']) > 1) {
      lignes.push('Plusieurs milieux : à modifier dans la fiche du site');
    }
    return lignes.join('\n');
  }

  libelleColonne(colonne: ColonneCorrection): string {
    return colonne.nom.replace(/_/g, ' ');
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Édition des cellules
  // ════════════════════════════════════════════════════════════════════════════

  estEnEdition(ligne: LigneCorrection, colonne: ColonneCorrection): boolean {
    return this.enEdition?.ligne === ligne && this.enEdition?.colonne === colonne;
  }

  ouvrir(ligne: LigneCorrection, colonne: ColonneCorrection): void {
    if (!this.modifiable(ligne, colonne) || this.estEnEdition(ligne, colonne)) return;
    if (colonne.type === 'insee') {
      this.ouvrirCommunes(ligne, colonne);
      return;
    }
    this.enEdition = { ligne, colonne };
    setTimeout(() => {
      const el = document.getElementById('editeur-cellule') as HTMLInputElement | HTMLSelectElement | null;
      el?.focus();
      if (el instanceof HTMLInputElement && el.type === 'text') el.select();
    });
  }

  annuler(): void {
    this.enEdition = null;
  }

  /** Valide la saisie de la cellule en cours (Entrée, perte du focus, choix dans la liste). */
  valider(valeurSaisie: string): void {
    if (!this.enEdition) return;
    const { ligne, colonne } = this.enEdition;
    this.enEdition = null;
    let v = (valeurSaisie ?? '').trim();
    if ((colonne.type === 'num' || colonne.type === 'int') && v !== '') v = v.replace(',', '.');
    this.definir(ligne, colonne, v);
  }

  private definir(ligne: LigneCorrection, colonne: ColonneCorrection, valeur: string, affichage?: string): void {
    const cle = this.cleEdition(ligne, colonne);
    if (!cle) return;
    const precedente = this.editions.get(cle);
    if (precedente && precedente.valeur === valeur) return;
    if (valeur === this.normaliser(ligne[colonne.nom], colonne)) {
      // Retour à la valeur de la base
      if (precedente?.idCorrection) this.aRetirer.add(precedente.idCorrection);
      this.editions.delete(cle);
    } else {
      this.editions.set(cle, {
        champ: colonne.nom, cle: cle.substring(colonne.nom.length + 1), ligne, colonne, valeur, affichage,
        enregistre: false, idCorrection: precedente?.idCorrection,
      });
    }
    this.editions = new Map(this.editions);
    if (this.seulementModifiees) this.appliquerFiltre();
  }

  /** Annule la modification d'une cellule (retour à la valeur de la base). */
  restaurer(ligne: LigneCorrection, colonne: ColonneCorrection, event: Event): void {
    event.stopPropagation();
    this.definir(ligne, colonne, this.normaliser(ligne[colonne.nom], colonne));
  }

  private ouvrirCommunes(ligne: LigneCorrection, colonne: ColonneCorrection): void {
    const ed = this.edition(ligne, colonne);
    const insee = this.valeur(ligne, colonne).split('|').filter(Boolean);
    const noms = ed
      ? (ed.affichage ?? '').split(', ')
      : String(ligne['communes'] ?? '').split(/\s*[|,]\s*/);
    const data: CommunesDialogData = { titre: `${ligne['code'] ?? ''} ${ligne['nom'] ?? ''}`.trim(), insee, noms };
    this.dialog.open(CommunesDialogComponent, { data, width: '640px', maxWidth: '95vw' })
      .afterClosed().subscribe((codes?: string[]) => {
        if (!codes) return;
        const instance = codes.join('|');
        const ref = CommunesDialogComponent.referentiel;
        const affichage = codes.map(c => ref?.find(r => r.code === c)?.nom ?? c).join(', ');
        this.definir(ligne, colonne, instance, affichage);
      });
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Envoi
  // ════════════════════════════════════════════════════════════════════════════

  get nbModifications(): number {
    return this.editions.size;
  }

  get nbNonEnregistrees(): number {
    let n = this.aRetirer.size;
    for (const ed of this.editions.values()) if (!ed.enregistre) n++;
    return n;
  }

  get nbErreurs(): number {
    let n = 0;
    for (const ed of this.editions.values()) if (ed.erreur) n++;
    return n;
  }

  /** Convertit une valeur normalisée vers ce qu'attend le backend. */
  private valeurEnvoyee(ed: Edition): any {
    if (ed.colonne.type === 'insee') return ed.valeur ? ed.valeur.split('|') : [];
    if (ed.valeur === '') return null;
    if (ed.colonne.type === 'bool') return ed.valeur === 'true';
    return ed.valeur;
  }

  private construire(): { modifications: Modification[]; editions: Edition[] } {
    const editions = [...this.editions.values()];
    const modifications = editions.map(ed => ({
      champ: ed.champ,
      uuid_site: ed.ligne.uuid_site,
      espace: ed.ligne.espace ?? null,
      uuid_acte: ed.ligne.uuid_acte ?? null,
      valeur: this.valeurEnvoyee(ed),
      valeur_lue: ed.ligne[ed.champ] ?? null,
    }));
    return { modifications, editions };
  }

  async enregistrerBrouillon(): Promise<void> {
    await this.envoyer(false);
  }

  async envoyerPourValidation(): Promise<void> {
    let message = `Envoyer ${this.nbModifications} correction(s) au cadre ? Le lot ne sera plus modifiable.`;
    if (this.nbPassagesEnPmfu) {
      message += `<br><br><strong>${this.nbPassagesEnPmfu} site(s) passe(nt) « vers projet MFU ».</strong> ${AVERTISSEMENT_PMFU}`;
    }
    const ok = await firstValueFrom(this.confirmation.confirm('Envoyer pour validation', message, 'confirm'));
    if (ok) await this.envoyer(true);
  }

  private async envoyer(soumettre: boolean): Promise<void> {
    this.enEdition = null;
    if (!this.nbModifications && !this.aRetirer.size && !(soumettre && this.brouillon)) return;
    const { modifications, editions } = this.construire();
    for (const ed of editions) ed.erreur = undefined;
    this.erreursEnvoi = [];
    this.envoi = true;
    try {
      let ignorees: any[] = [];
      const commentaire = this.commentaire.trim() || undefined;
      if (!this.brouillon) {
        const res = await this.service.creerLot(modifications, commentaire, soumettre);
        ignorees = res.ignorees ?? [];
        if (!soumettre) this.brouillon = res.uuid_lot;
      } else {
        const res = await this.service.modifierLot(this.brouillon, {
          commentaire, modifications, retirer: this.aRetirer.size ? [...this.aRetirer] : undefined,
        });
        ignorees = res.ignorees ?? [];
        if (soumettre) await this.service.soumettreLot(this.brouillon);
      }
      this.aRetirer.clear();
      const msgIgnorees = ignorees.length ? ` (${ignorees.length} identique(s) à la base, ignorée(s))` : '';

      if (soumettre) {
        this.snackbar.success('Corrections envoyées pour validation' + msgIgnorees, 'Fermer', 5000);
        this.brouillon = null;
        this.commentaire = '';
        this.editions = new Map();
        await this.charger(); // les corrections apparaissent « en attente »
      } else {
        this.snackbar.success('Brouillon enregistré' + msgIgnorees, 'Fermer', 4000);
        await this.synchroniserBrouillon();
      }
      this.modifie.emit();
    } catch (e) {
      this.traiterErreur(e, editions);
    } finally {
      this.envoi = false;
    }
  }

  /** Après enregistrement : marque les cellules enregistrées et récupère leurs id_correction. */
  private async synchroniserBrouillon(): Promise<void> {
    if (!this.brouillon) return;
    for (const ed of this.editions.values()) ed.enregistre = true;
    try {
      const lot = await this.service.getLot(this.brouillon);
      for (const c of lot.corrections ?? []) {
        if (c.statut !== 'en_attente') continue;
        const ed = c.cle
          ? this.editions.get(`${c.champ}|${c.cle}`)
          : [...this.editions.values()].find(e => e.champ === c.champ && String(e.ligne['code']) === String(c.code_site)
              && !e.idCorrection);
        if (ed) ed.idCorrection = c.id_correction;
      }
    } catch (e) {
      console.error('[CorrectionsTableau] relecture du brouillon impossible', e);
    }
    this.editions = new Map(this.editions);
  }

  /** 400 tout-ou-rien : place chaque message sur la cellule `modifications[index]`. */
  private traiterErreur(e: unknown, editions: Edition[]): void {
    const erreurs: ErreurModification[] | undefined =
      e instanceof HttpErrorResponse && e.status === 400 ? e.error?.erreurs : undefined;
    if (erreurs?.length) {
      for (const err of erreurs) {
        const ed = editions[err.index];
        if (ed) ed.erreur = err.message;
        this.erreursEnvoi.push({
          message: `${ed?.ligne['code'] ?? err.uuid_site} · ${err.champ} : ${err.message}`,
          cle: ed ? `${ed.champ}|${ed.cle}` : undefined,
        });
      }
      this.editions = new Map(this.editions);
      this.snackbar.error(`${erreurs.length} modification(s) refusée(s) : rien n'a été enregistré.`, 'Fermer', 6000);
    } else {
      this.snackbar.error('Erreur lors de l\'envoi : ' + this.message(e), 'Fermer', 8000);
    }
  }

  /** Affiche la ligne d'une cellule en erreur (filtre sur le code du site). */
  allerA(cle?: string): void {
    const ed = cle ? this.editions.get(cle) : undefined;
    if (!ed) return;
    this.recherche = String(ed.ligne['code'] ?? '');
    this.seulementModifiees = true;
    this.appliquerFiltre();
  }

  async abandonnerModifications(): Promise<void> {
    const ok = await firstValueFrom(this.confirmation.confirm('Annuler les modifications',
      'Annuler les modifications non enregistrées ?', 'confirm'));
    if (!ok) return;
    for (const [cle, ed] of this.editions) if (!ed.enregistre) this.editions.delete(cle);
    // Les retraits non enregistrés concernaient des corrections du brouillon : on les recharge
    if (this.aRetirer.size) await this.charger();
    this.editions = new Map(this.editions);
    this.appliquerFiltre();
  }

  private message(e: unknown): string {
    if (e instanceof HttpErrorResponse) {
      const msg = e.error?.message ?? e.error?.erreur ?? e.message;
      return e.error?.detail ? `${msg} (${e.error.detail})` : msg;
    }
    return String(e);
  }
}
