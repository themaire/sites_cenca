import { Component, OnInit, ChangeDetectorRef, inject, Inject, signal, OnDestroy, Input, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';

// import { ApiResponse } from '../../../../shared/interfaces/api';
import { ProjetLite, Projet } from '../projets';
import { Credo, CREDO_NEUTRE, credoDuTypeProjet } from '../credos-projets';
import { OperationLite } from './operation/operations';
import { Objectif } from './objectif/objectifs';
import { SelectValue } from '../../../../shared/interfaces/formValues';
import { Localisation } from '../../../../shared/interfaces/localisation';

import { ProjetService, DeleteItemTypeEnum } from '../projets.service';
import { SitesService } from '../../../sites.service';
import { FormService } from '../../../../shared/services/form.service';
import { ConfirmationService } from '../../../../shared/services/confirmation.service';

// import { DetailGestionComponent } from '../../detail-gestion/detail-gestion.component'; 
import { FormButtonsComponent } from '../../../../shared/form-buttons/form-buttons.component';

import { MatDialogRef, MatDialogModule, MatDialogTitle, MatDialogContent, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { 
        MatTooltipModule,
          // TooltipPosition 
        } from '@angular/material/tooltip';

import { MatFormFieldModule } from '@angular/material/form-field';

import { MatIconModule } from '@angular/material/icon';
import { MatStepperModule, StepperOrientation } from '@angular/material/stepper';
import { STEPPER_GLOBAL_OPTIONS } from '@angular/cdk/stepper';

import { MatInputModule } from '@angular/material/input'; 
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { MatDatepickerIntl, MatDatepickerModule} from '@angular/material/datepicker';
import { MatNativeDateModule, MAT_DATE_LOCALE, DateAdapter, MAT_DATE_FORMATS } from '@angular/material/core';
import { MomentDateAdapter } from '@angular/material-moment-adapter';

import { provideMomentDateAdapter } from '@angular/material-moment-adapter';

import { MatSnackBar } from '@angular/material/snack-bar'; // Importer MatSnackBar

import { AsyncPipe } from '@angular/common';
import { map, finalize } from 'rxjs/operators';
import { Observable, firstValueFrom } from 'rxjs';
import { BreakpointObserver } from '@angular/cdk/layout';

import { ObjectifComponent } from './objectif/objectif.component';
import { OperationComponent } from './operation/operation.component';
import { MapComponent } from '../../../../map/map.component';
import { ProjetMediasComponent } from './medias/projet-medias.component';
import { ActionAutreComponent } from '../action-autre/action-autre.component';
import { Localisant } from '../action-autre/projets-autres';

// import { Projection } from 'leaflet';
// NE PAS oublier de décommenter la
import { Subscription } from 'rxjs';

import { LoginService } from '../../../../login/login.service';

// Configuration des formats de date
export const MY_DATE_FORMATS = {
  parse: {
    dateInput: 'DD/MM/YYYY',
  },
  display: {
    dateInput: 'DD/MM/YYYY',
    monthYearLabel: 'MMM YYYY',
    dateA11yLabel: 'DD/MM/YYYY',
    monthYearA11yLabel: 'MMMM YYYY',
  },
};

@Component({
  selector: 'app-action-travaux',
  standalone: true,
  providers: [
      {provide: MAT_DATE_LOCALE, useValue: 'fr-FR'},
      { provide: DateAdapter, useClass: MomentDateAdapter, deps: [MAT_DATE_LOCALE] },
      { provide: MAT_DATE_FORMATS, useValue: MY_DATE_FORMATS },
  
      // Moment can be provided globally to your app by adding `provideMomentDateAdapter`
      // to your app config. We provide it at the component level here, due to limitations
      // of our example generation script.
      provideMomentDateAdapter(),
  
      {
        provide: STEPPER_GLOBAL_OPTIONS,
        useValue: {displayDefaultIndicatorType: false},
      },
    ],
  imports: [
    FormButtonsComponent,
    // DetailGestionComponent,
    CommonModule,
    MapComponent,
    ProjetMediasComponent,
    MatSlideToggleModule,
    MatDialogModule,
    // MatDialogTitle,
    MatTooltipModule,
    MatDialogContent,
    MatIconModule,
    MatStepperModule,
    FormsModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    AsyncPipe, // Ajouté pour le spinner
    ObjectifComponent,
    OperationComponent,
    ActionAutreComponent
],
  templateUrl: './action_travaux.component.html',
  styleUrls: ['./action_travaux.component.scss', '../../detail-infos/detail-infos.component.scss'], // Correct 'styleUrl' to 'styleUrls'
})
export class ActionTravauxComponent implements OnInit, OnDestroy  { // Implements OnInit to use the lifecycle method
  private readonly _adapter = inject<DateAdapter<unknown, unknown>>(DateAdapter);
  private readonly _intl = inject(MatDatepickerIntl);
  private readonly _locale = signal(inject<unknown>(MAT_DATE_LOCALE));
  readonly dateFormatString = this._locale() === 'fr';

  projetLite: ProjetLite;
  projet!: Projet;
  objectifs_bilan: Objectif[] = [];
  operations_bilan: OperationLite[] = [];
  localisations_operations_projet: Localisation[] = [];
  isDownloadingFiche: boolean = false;
  isLoading: boolean = true;  // Initialisation à 'true' pour activer le spinner
  loadingDelay: number = 400;

  objectif_ope: string = ''; // Objectif du projet provenant du composant objectif
  
  newProjet: boolean = false;
  isEditProjet: boolean = false;
  @ViewChild(ProjetMediasComponent) projetMedias?: ProjetMediasComponent;
  //
  isEditOperation: boolean = false; // Si on doit cacher le stepper pour voir le composant operation
  isAddOperation: boolean = false; // Si on doit cacher le stepper pour voir le composant operation
  //
  isEditObjectif: boolean = false; // Si on doit cacher le stepper pour voir le composant objectif
  isAddObjectif: boolean = false; // Si on doit cacher le stepper pour voir le composant objectif

  projetForm!: FormGroup;
  isFormValid: boolean = false;
  initialFormValues!: FormGroup; // Propriété pour stocker les valeurs initiales du formulaire principal
  private formStatusSubscription: Subscription | null = null;
  
  // Listes de choix du formulaire
  projectTypes!: SelectValue[];
  selectedProjetType: string = '';
  /** Crédo du projet « autre » calculé par app-action-autre une fois chargé (le type est absent de ProjetLite) */
  credoAutre?: Credo;
  
  // projectTypes: SelectValue[] = [
  //   {value: 'TRV', viewValue: 'Travaux'},
  //   {value: 'ETU', viewValue: 'Etude scientifique'},
  //   {value: 'FON', viewValue: 'Foncier'},
  //   {value: 'PAR', viewValue: 'Partenariat et Ancrage territorial'},
  //   {value: 'SEN', viewValue: 'Sensibilisation et Communication'},
  // ];

  statusTypes: SelectValue[] = [
    {cd_type: 'En cours', libelle: 'En cours'},
    {cd_type: 'Terminé', libelle: 'Terminé'},
    {cd_type: 'Annulé', libelle: 'Annulé'},
  ];

  stepperOrientation: Observable<StepperOrientation>;
  
  constructor(
    private dialogRef: MatDialogRef<ActionTravauxComponent>,
    private projetService: ProjetService,
    private formService: FormService,
    private confirmationService: ConfirmationService,
    private cdr: ChangeDetectorRef,
    private fb: FormBuilder,
    private snackBar: MatSnackBar,
    private loginService: LoginService, // Inject LoginService
    private sitesService: SitesService,
    @Inject(MAT_DIALOG_DATA) public data: ProjetLite, // Inject MAT_DIALOG_DATA to access the passed data
    ) {
      // Données en entrée provenant de la liste simple des projets tous confondus
      this.projetLite = data;
      console.log("ProjetLite reçu dans le composant projet :", this.projetLite);

      // Sert pour le stepper
      const breakpointObserver = inject(BreakpointObserver);
      this.stepperOrientation = breakpointObserver.observe('(min-width: 800px)').pipe(map(({matches}) => (matches ? 'horizontal' : 'vertical')));

      // console.log("this.projetLite dans le dialog :", this.projetLite);
    }

  get isEditAllowed(): boolean {
    return this.loginService.isEdit();
  }

  /**
   * Projet « autre » (hors travaux, schéma opeautres) : projet existant de génération 1_AUT,
   * ou projet neuf dont le type choisi n'est pas TRV. Il s'affiche avec app-action-autre
   * à la place du stepper des travaux.
   */
  get isAutre(): boolean {
    if (!this.newProjet) return this.projetLite?.generation === '1_AUT';
    return !!this.selectedProjetType && this.selectedProjetType !== 'TRV' && this.selectedProjetType !== 'NR';
  }

  /**
   * Crédo du bandeau : travaux → Gérer ; projet « autre » → celui calculé par app-action-autre, ou le type choisi en création.
   * Neutre tant qu'il n'est pas connu : projet « autre » pas encore chargé, projet neuf sans type choisi.
   */
  get credo(): Credo | typeof CREDO_NEUTRE {
    if (this.newProjet && !this.selectedProjetType) return CREDO_NEUTRE;
    if (!this.isAutre) return credoDuTypeProjet('TRV');
    if (this.credoAutre) return this.credoAutre;
    return this.newProjet ? credoDuTypeProjet(this.selectedProjetType) : CREDO_NEUTRE;
  }

  /** Le lieu d'où l'on vient (site, ou projet MFU), comme localisation des opérations « autres » */
  get siteLocalisant(): Localisant | null {
    if (!this.projetLite?.uuid_espace) return null;
    return {
      cd_localisation: this.projetLite.uuid_espace,
      libelle: this.projetLite.nom || 'Site',
      code: this.projetLite.code,
      cat: this.projetLite.localisant_cat ?? 'SITE CENCA',
    };
  }

  fermer(): void {
    this.dialogRef.close();
  }

  /** Retour au type travaux depuis la création d'un projet « autre » */
  onTypeProjetAutreChange(typ_projet: string): void {
    this.selectedProjetType = typ_projet;
    this.step1Form?.patchValue({ typ_projet });
  }


  getTypeInterv(generation: string): string {
    // Renvoie le type d'intervention en fonction de son code : "gestion" ou "autre"
    // @param : typ_interve : correspond au champ "generation" de la vue "ope.synthesesites"
    let type = '';
    if (generation === '1_TVX') {
      type = 'gestion';
    } else if (generation === '1_AUT') {
      type = 'autre';
    }
    return type;
  }

  /**
   * Complète les infos du site du projetLite (nom, code, communes, département, localisation)
   * quand le parent ne les a pas fournies (ex. projet ouvert depuis la liste Travaux).
   * Seuls les champs vides sont remplis. En cas d'erreur, le projet s'ouvre quand même.
   */
  private async completerInfosSite(uuid_site: string): Promise<void> {
    try {
      const [site, communes] = await Promise.all([
        this.sitesService.getSiteUUID('uuid=' + uuid_site),
        firstValueFrom(this.sitesService.getCommunesSite(uuid_site))
      ]);

      if (!this.projetLite.uuid_site) this.projetLite.uuid_site = uuid_site;
      if (!this.projetLite.nom) this.projetLite.nom = site.nom;
      if (!this.projetLite.code) this.projetLite.code = site.code;
      if (!this.projetLite.communes?.length) this.projetLite.communes = communes as ProjetLite['communes'];
      if (!this.projetLite.departement) {
        const departements = [...new Set(communes.map(c => c.departement).filter(Boolean))];
        this.projetLite.departement = departements.join(', ');
      }
      if (!this.projetLite.localisation_site) this.projetLite.localisation_site = site.localisation;
    } catch (error) {
      console.error('Erreur lors de la récupération des infos du site', error);
    }
  }

  async fetch(table: 'projets' | 'operations' | 'objectifs', uuid_proj: String, type?: String): Promise<Projet | OperationLite[] | Objectif[] | undefined> {
    // Récupérer les données d'un projet à partir de son UUID
    // @param : gestion ou autre pour que le back sache quelle table interroger
    // !! Le backend ne fera pas la meme requete SQL si on est en gestion ou autre
    // Il s'agira de deux schémas different où les données sont stockées
    if (table === 'projets') {
      const subroute = `projets/uuid=${uuid_proj}/full?type=${type}&webapp=1`; // Full puisque UN SEUL projet
      
      // console.log("subroute dans fetch : " + subroute);
      // console.log("Récupération des données du projet avec l'UUID du projet :" + uuid_proj);
      
      const projet = await this.projetService.getProjet(subroute);
      if (projet.typ_projet) this.selectedProjetType = projet.typ_projet; // Assigner le type de projet sélectionné à la variable
      
      return projet as Projet; // Retourner l'objet Projet complet
    } else if (table === 'operations') {
      const subroute = `operations/uuid=${uuid_proj}/lite`;
      return this.projetService.getOperations(subroute).then(
        (operations) => {
          this.operations_bilan = operations; // Les operations lite sont de type OperationLite[]
          if (this.operations_bilan.length > 0) {
            return this.operations_bilan; // Retourner les opérations récupérées
          }
          return [] as OperationLite[]; // Retourner un tableau vide si aucune opération n'est trouvée
        }
      ).catch(
        (error) => {
          console.error('Erreur lors de la récupération des opérations', error);
          return [] as OperationLite[]; // Retourner un tableau vide en cas d'erreur
        }
      );
    } else if (table === 'objectifs') {
      const subroute = `objectifs/uuid=${uuid_proj}/lite`;
      return this.projetService.getObjectifs(subroute).then(
        (objectifs) => {
          if (objectifs.length > 0) {
            return objectifs; // Retourner les objectifs récupérés
          }
          return [] as Objectif[]; // Retourner un tableau vide si aucun objectif n'est trouvé
        }
      ).catch(
        (error) => {
          console.error('Erreur lors de la récupération des objectifs', error);
          return [] as Objectif[]; // Retourner un tableau vide en cas d'erreur
        }
      );
    }
    // Ajout d'un return par défaut pour satisfaire le compilateur TypeScript
    return undefined; // Si le paramètre 'table' ne correspond pas à 'projets' ou 'operations', retourner undefined
  }

  get step1Form(): FormGroup {
    return this.projetForm.get('step1') as FormGroup;
  }

  get step2Form(): FormGroup {
    return this.projetForm.get('step2') as FormGroup;
  }

  async ngOnInit() {
    // Initialiser les valeurs du formulaire principal quand le composant a fini de s'initialiser
    
    const cd_salarie = this.loginService.user()?.cd_salarie || null;

    // Récupérer les données d'un projet ou créer un nouveau projet
    // this.projetLite est assigné dans le constructeur et vient de data (fenetre de dialogue)
    if (this.projetLite?.uuid_proj && this.isAutre) {
      // Projet « autre » : app-action-autre charge lui-même ses données (routes sites/autres)
      this.isLoading = false;
    } else if (this.projetLite?.uuid_proj) {
      // Quand un UUID est passé en paramètre
      try {
        // Simuler un délai artificiel
        setTimeout(async () => {
          // Accéder aux données du projet (va prendre dans le schema opegerer ou opeautre)

          // Accéder données du projet
          // Assigner l'objet projet directement et forcer le type Projet
          this.projet = await this.fetch('projets', this.projetLite.uuid_proj, this.getTypeInterv(this.projetLite.generation)) as Projet;
          // Ouvert sans les infos du site (ex. depuis la liste Travaux) : on les complète
          if (!this.projetLite.nom && this.projet?.site) {
            await this.completerInfosSite(this.projet.site);
          }
          this.operations_bilan = await this.fetch('operations', this.projetLite.uuid_proj) as OperationLite[];
          this.localisations_operations_projet = await this.projetService.getOperationsGeoJson(this.projetLite.uuid_proj);

          this.objectifs_bilan = await this.fetch('objectifs', this.projetLite.uuid_proj) as Objectif[];
          console.log('Objectifs_bilan après extraction :', this.objectifs_bilan);

          console.log('Projet après extraction :', this.projet);

          // Défini un formulaire pour le projet
          this.projetForm = this.formService.newProjetForm(this.projet, undefined, this.projet.pro_webapp);

          // Faire une copie des valeurs initiales du formulaire pour la comparaison ultérieure
          this.initialFormValues = this.projetForm.value;

          // Souscrire aux changements du statut du formulaire principal (projetForm)
          this.formStatusSubscription = this.projetForm.statusChanges.subscribe(status => {
            this.isFormValid = this.projetForm.valid;  // Mettre à jour isFormValid en temps réel
            // console.log('Statut du formulaire principal :', status);
            // console.log("this.isFormValid = this.projetForm.valid :");
            // console.log(this.isFormValid + " = " + this.projetForm.valid);
            // console.log("isFormValid passé à l'enfant:", this.isFormValid);
            this.cdr.detectChanges();  // Forcer la détection des changements dans le parent
          });

          this.isLoading = false;  // Le chargement est terminé
            
          
        }, this.loadingDelay);
      } catch (error) {
        console.error('Erreur lors de la récupération des données du projet', error);
        this.isLoading = false;  // Même en cas d'erreur, arrêter le spinner
        this.cdr.detectChanges();
      }
    } else {
      // Projet neuf à créer
      console.log("Nous avons visiblement un projet neuf à créer. Pas de uuid_proj dans this.projetLite.");
      console.log(this.projetLite);
      try {
        this.newProjet = true;
        // Passer directement en mode edition
        this.isEditProjet = true; // On est en mode édition
        
        // Créer un formulaire vide (sans site : création depuis une fiche projet MFU, projets « autres » seulement)
        if (this.projetLite.uuid_site || this.projetLite.uuid_espace) {
          // Le form_group correspondant aux projet neuf à créer 
          this.projetForm = this.formService.newProjetForm(undefined, this.projetLite.uuid_site, true);

          // Définir les valeurs par défaut pour créateur et responsable
          this.projetForm.patchValue({
            step1: {
              responsable: cd_salarie,
              createur: cd_salarie,
            }
          });

          console.log('Formulaire de projet créé avec succès :', this.projetForm.value);

          // Souscrire aux changements du statut du formulaire principal (projetForm)
          this.formStatusSubscription = this.projetForm.statusChanges.subscribe(status => {
            this.isFormValid = this.projetForm.valid;  // Mettre à jour isFormValid en temps réel
            // console.log('Statut du formulaire principal :', status);
            // console.log("this.isFormValid = this.projetForm.valid :");
            // console.log(this.isFormValid + " = " + this.projetForm.valid);
            // console.log("isFormValid passé à l'enfant:", this.isFormValid);
            this.cdr.detectChanges();  // Forcer la détection des changements dans le parent
          });

          this.isLoading = false;  // Le chargement est terminé
          
        }
      } catch (error) {
        console.error('Erreur lors de la création du formulaire du nouveau projet.', error);
        this.isLoading = false;  // Même en cas d'erreur, arrêter le spinner
        this.cdr.detectChanges();
      }
    }

    // Récupérer les listes de choix
    const subrouteTypes = `sites/selectvalues=${'ope.typ_projets'}`;
    this.formService.getSelectValues$(subrouteTypes).subscribe(
      (selectValues: SelectValue[] | undefined) => {
        console.log('Liste de choix type de projets récupérées avec succès :');
        
        // Sans site (création depuis un projet MFU), un projet de travaux n'est pas possible
        this.projectTypes = (selectValues || []).filter(
          t => !!this.projetLite?.uuid_site || !['TRV', 'NR'].includes(String(t.cd_type)));
        console.log("this.projectTypes : ");
        console.log(this.projectTypes);
      },
      (error) => {
        console.error('Erreur lors de la récupération de la liste de choix', error);
      }
    );
  }

  ngOnDestroy(): void {
    // Désabonnement lors de la destruction du composant
    if (this.formStatusSubscription) {
      this.formStatusSubscription.unsubscribe();
    }
    console.log('Destruction du composant, on se désabonne.');
  }

  public formatFinanceurs(financeurs: string[] | undefined, financeurDescription: string | undefined): string {
    return (financeurs?.join(' / ') ?? '')
      .replace(/_/g, ' ')
      .replace('Autre (préciser dans Description)', financeurDescription || '');
  }

  public getLibelle(cd_type: string, list: SelectValue[] | undefined): string {
    if (!list) {
      console.warn('La liste est undefined ou null dans getLibelleFromCd.');
      return '';
    }
    const libelle = list.find(type => type.cd_type === cd_type);
    return libelle ? libelle.libelle : '';
  }

  toggleEditProjet(): void {
    this.isEditProjet = this.formService.simpleToggle(this.isEditProjet); // Changer le mode du booleen
    this.formService.toggleFormState(this.projetForm, this.isEditProjet, this.initialFormValues); // Changer l'état du formulaire
    this.cdr.detectChanges(); // Forcer la détection des changements
  }

  handleEditObjectifChange(isEdit: boolean): void {
    // console.log('État de l\'édition reçu du composant enfant:', isEdit);
    this.isEditObjectif = isEdit;
  }

  handleAddObjectifChange(isAdd: boolean): void {
    // console.log('État de l\'ajout reçu du composant enfant:', isAdd);
    this.isAddObjectif = isAdd;
  }

  handleEditOperationChange(isEdit: boolean): void {
    // console.log('État de l\'édition reçu du composant enfant:', isEdit);
    this.isEditOperation = isEdit;
  }

  handleAddOperationChange(isAdd: boolean): void {
    // console.log('État de l\'ajout reçu du composant enfant:', isAdd);
    this.isAddOperation = isAdd;
  }

  getInvalidFields(): string[] {
    return this.formService.getInvalidFields(this.projetForm);
  }


  // Désabonnement lors de la destruction du composant
  unsubForm(): void {
    if (this.formStatusSubscription) {
      this.formStatusSubscription.unsubscribe();
      console.log('On se désabonne.');
    }
    
  }

  onSubmit(): void {
    // Mettre à jour le formulaire
    // console.log("Mise à jour d'un formulaire de projet via onSubmit().");

    if(!this.newProjet){
      console.log("Modification d'un projet existant. this.newProjet = " + this.newProjet);
      
      let uuid_proj: string = '';
      if (this.projetLite.uuid_proj !== undefined) {
        uuid_proj = this.projetLite.uuid_proj;
      }else if (this.projetForm.get(uuid_proj) !== undefined) {
        uuid_proj = this.projet.uuid_proj;
      }

      // Les photos déposées dans le step Médias sont envoyées avec la sauvegarde du projet
      const mediasEnvoyes = this.projetMedias?.uploadPending() ?? false;

      const submitObservable = this.formService.putBdd('update', 'projets', this.projetForm, this.isEditProjet, this.snackBar, uuid_proj, this.initialFormValues);

      // S'abonner à l'observable
      if (submitObservable) {
        submitObservable.subscribe({
          next: (result) => {
            this.isEditProjet = result.isEditMode;
            this.initialFormValues = result.formValue;
            if (result.skipped === true) {
              // Le formulaire n'a pas été modifié, on n'appelle pas le backend, on fait rien
              // (si des photos sont parties, c'est leur message de confirmation qui s'affichera)
              if (!mediasEnvoyes) this.snackBar.open('Aucune donnée modifiée', 'Fermer', {
                duration: 3000,
                panelClass: ['snackbar-info'],
              });
              this.isEditProjet = result.isEditMode;
            } else {
              this.snackBar.open('Modifications enregistrées avec succès', 'Fermer', {
                duration: 3000,
                panelClass: ['snackbar-success'],
              });
              console.log('Projet mis à jour avec succès:', result.formValue);
            }
              
          },
          error: (error) => {
            console.error('Erreur lors de la mise à jour du formulaire', error);
          }
        });
      }
    }else if (this.newProjet){
      console.log("Création d'un nouveau projet dans la BDD. this.newProjet = " + this.newProjet);

      const submitObservable = this.formService.putBdd('insert', 'projets', this.projetForm, this.isEditProjet, this.snackBar);
      
      // S'abonner à l'observable
      if (submitObservable) {
        submitObservable.subscribe({
          next: (result) => {
            this.isEditProjet = result.isEditMode;
            this.initialFormValues = result.formValue;
            this.newProjet = false; // On n'est plus en mode création, donc maintenant le formulaire s'affiche normalement
            // Les steps du stepper sont affichés et apparaissent comme en mode consultation (edition)
            this.projet = result.formValue;
            // La liste des projets dans le composant parent sera mise à jour au moment de fermer la fenêtre de dialogue
            console.log('Nouveau projet enregistré avec succès:', result.formValue);
          },
          error: (error) => {
            console.error('Erreur lors de la mise à jour du formulaire', error);
          }
        });
      }
    }
  }

  /**
  * Configuration de la boîte de dialogue de confirmation pour la suppression
  * d'une opération ou d'une localisation.
  */
  dialogConfig = {
    // minWidth: '20vw',
    // maxWidth: '95vw',
    width: '580px',
    height: '220px',
    // maxHeight: '90vh',
    hasBackdrop: true, // Activer le fond
    backdropClass: 'custom-backdrop-delete', // Classe personnalisé
    enterAnimationDuration: '3000ms',
    exitAnimationDuration: '300ms'
  };

  /**
   * Affiche une boîte de dialogue de confirmation pour la suppression d'une opération ou d'une localisation.
   * Récupère le libellé de l'opération à partir du formulaire, puis ouvre une boîte de dialogue
   * demandant à l'utilisateur de confirmer la suppression. Si l'utilisateur confirme,
   * la méthode `deleteItem` contenue dans projetService.ts est appelée pour supprimer l'élément.
   *
   * @remarks
   * Cette action est irréversible. La boîte de dialogue utilise un fond personnalisé
   * et des animations d'entrée/sortie.
   */
  deleteItemConfirm(): void {
    if (!this.isEditAllowed) {
      return;
    }
    // Fabriquer le libellé du projet
    // let libelle = '';
    // if (type == 'operation') {
    //   if (this.step1Form.get('action_2') !== undefined) {
    //     const value = this.step1Form.get('action_2')?.value;
    //     libelle = "opération de type " + this.getLibelleByCdType(
    //       value,
    //       this.operationTypesMeca,
    //       this.operationTypesPat,
    //       this.operationTypesAme,
    //       this.operationTypesHydro,
    //       this.operationTypesDech
    //     ) || "";
    //   }
    // } else if (type == 'localisation') {
    //   if (this.localisations && this.localisations.length > 0) {
    //     libelle = type;
    //   }
    // }

    // const message = `Voulez-vous vraiment supprimer cette ${libelle}?\n<strong>Cette action est irréversible.</strong>`
    const message = `Voulez-vous vraiment supprimer ce projet?\n<strong>Cette action est irréversible.</strong>`
    
    // Appel de la boîte de dialogue de confirmation
    this.confirmationService.confirm('Confirmation de suppression', message, 'delete').subscribe(result => {
      if (result) {
        // L'utilisateur a confirmé la suppression
        // Utiliser le service projetService pour supprimer l'élément
        this.projetService.deleteItem(DeleteItemTypeEnum.projet, undefined, undefined, this.projet).subscribe(success => {
          if (success) {
            // success === true ici si la suppression a réussi on ferme la fenetre de dialogue
            this.isEditProjet = false;
            this.dialogRef.close(); // Ferme la boîte de dialogue
          } else {
            // success === false ici si la suppression a échoué
            // On ne fait rien le service a déjà géré l'erreur en affichant un message snackbar d'erreur
          }
        });;
      }
    });

  }

  /**
   * Affiche une boîte de dialogue de confirmation pour la duplication d'un projet.
   * Récupère l'UUID du projet actuellement ouvert, puis ouvre une boîte de dialogue
   * demandant à l'utilisateur de confirmer la duplication. La duplication porte sur
   * le projet et toutes ses opérations enfant (route backend `projet_complet/clone`).
   */
  duplicateProjetConfirm(): void {
    if (!this.isEditAllowed) {
      return;
    }
    if (!this.projet) {
      console.error('Aucun projet sélectionné par l\'utilisateur pour la duplication.');
      return;
    }
    const proj2duplicate: string = this.projet.uuid_proj;
    const message = `Voulez-vous vraiment dupliquer ce projet ainsi que toutes ses opérations ?`;

    // Sauvegarder les modifications en cours avant de dupliquer
    this.onSubmit();

    // Appel de la boîte de dialogue de confirmation
    // Le bouton dupliquer de la boite de dialogue ( result ) va appeler le service projetService.duplicate()
    this.confirmationService.confirm('Confirmation de duplication', message, 'duplicate', 'projet').subscribe(result => {

      // La boite de dialogue renvoie dans result :
      // false si l'utilisateur annule la duplication
      // ou une liste des champs à exclure de la duplication si l'utilisateur confirme
      console.log('Champs à exclure de la duplication :', result);

      if (result === false) {
        // Annulation de la duplication
        return;
      }
      if (Array.isArray(result)) {
        // L'utilisateur a confirmé la duplication
        this.projetService.duplicate('projet', proj2duplicate, result).subscribe(success => {
          if (success) {
            // success === true ici si la duplication a réussi, on ferme la fenêtre de dialogue
            // (le projet dupliqué apparaîtra dans la liste des projets au rafraîchissement du parent)
            this.isEditProjet = false;
            this.dialogRef.close();
          } else {
            // success === false ici si la duplication a échoué
            // On ne fait rien le service a déjà géré l'erreur en affichant un message snackbar d'erreur
          }
        });
      }
    });
  }

  /**
   * Pour remplir la variable objectif_ope provenant du composant objectif
   * @param obj_ope : Objectif opérationnel
   */
  onObjectifOperationnelChange(obj_ope: string) {
    this.objectif_ope = obj_ope;
    // console.log('Objectif operationnel reçu du composant objectif :', obj_ope);
  }

  downloadFicheTravaux(uuid: string, obj_ope: string, nom_site: string, code_site?: string) {
    this.isDownloadingFiche = true;
    this.projetService.downloadFicheTravaux(uuid, obj_ope, nom_site, code_site)
      .pipe(finalize(() => this.isDownloadingFiche = false))
      .subscribe();
  }

}
