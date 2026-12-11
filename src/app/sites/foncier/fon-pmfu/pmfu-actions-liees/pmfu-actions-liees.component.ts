import { Component, Input, OnChanges, ViewChild, inject } from '@angular/core';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog } from '@angular/material/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { firstValueFrom } from 'rxjs';
import { RouterLink } from '@angular/router';

import { ProjetsAutresService } from '../../../site-detail/detail-actions/action-autre/projets-autres.service';
import { ProjetAutreLite } from '../../../site-detail/detail-actions/action-autre/projets-autres';
import { ProjetLite } from '../../../site-detail/detail-actions/projets';
import { LoginService } from '../../../../login/login.service';

/** Catégorie des lieux « projet MFU » (GET sites/autres/localisants?cat=PROJET MFU). */
const CAT_PROJET_MFU = 'PROJET MFU';

/**
 * Actions (projets « autres ») liées à un projet MFU :
 * opérations localisées sur PMFU_<id>, ou sur l'espace d'un ancien site relié au projet
 * (historique d'animation foncière). Permet aussi d'en créer une, localisée sur le projet MFU.
 */
@Component({
  selector: 'app-pmfu-actions-liees',
  standalone: true,
  imports: [
    MatTableModule, MatSortModule, MatFormFieldModule, MatInputModule, MatIconModule,
    MatButtonModule, MatTooltipModule, MatProgressSpinnerModule, RouterLink,
  ],
  templateUrl: './pmfu-actions-liees.component.html',
  styleUrl: './pmfu-actions-liees.component.scss',
})
export class PmfuActionsLieesComponent implements OnChanges {
  @Input({ required: true }) pmfuId!: number;
  @Input() pmfuNom = '';

  private service = inject(ProjetsAutresService);
  private loginService = inject(LoginService);
  private dialog = inject(MatDialog);
  private overlay = inject(Overlay);

  dataSource = new MatTableDataSource<ProjetAutreLite>([]);
  displayedColumns = ['nom', 'typ_projet_libelle', 'annee', 'statut', 'responsable_str', 'nb_ope'];
  chargement = false;
  erreur = false;

  @ViewChild(MatSort) set sort(s: MatSort) {
    if (s) this.dataSource.sort = s;
  }

  get isEditAllowed(): boolean {
    return this.loginService.isEdit();
  }

  ngOnChanges(): void {
    if (this.pmfuId) this.charger();
  }

  async charger(): Promise<void> {
    this.chargement = true;
    this.erreur = false;
    try {
      this.dataSource.data = await firstValueFrom(this.service.getProjets({ pmfu_id: this.pmfuId, limite: 2000 }));
    } catch (e) {
      console.error('[PmfuActionsLiees] chargement impossible', e);
      this.erreur = true;
    } finally {
      this.chargement = false;
    }
  }

  applyFilter(event: Event): void {
    this.dataSource.filter = (event.target as HTMLInputElement).value.trim().toLowerCase();
  }

  /** Nom sur une ligne (les retours à la ligne sont stockés « | »). */
  nomLigne(nom: string): string {
    return (nom ?? '').split('|').map(s => s.trim()).filter(Boolean).join(' – ');
  }

  /** Le projet MFU comme lieu pré-rempli des opérations, à la manière d'une fiche site. */
  private lieu(): Partial<ProjetLite> {
    return {
      uuid_espace: `PMFU_${this.pmfuId}`,
      localisant_cat: CAT_PROJET_MFU,
      nom: this.pmfuNom || `Projet MFU n° ${this.pmfuId}`,
      code: String(this.pmfuId),
    };
  }

  ouvrir(projet: ProjetAutreLite): void {
    this.ouvrirFiche({ ...this.lieu(), uuid_proj: projet.uuid_proj, generation: '1_AUT', typ_projet: projet.typ_projet });
  }

  nouveauProjet(): void {
    if (this.isEditAllowed) this.ouvrirFiche(this.lieu());
  }

  /** Même fiche projet que depuis une fiche site (chargée à la demande). */
  private async ouvrirFiche(projetLite: Partial<ProjetLite>): Promise<void> {
    const { ActionTravauxComponent } = await import(
      '../../../site-detail/detail-actions/action_travaux/action_travaux.component');
    this.dialog.open(ActionTravauxComponent, {
      data: projetLite as ProjetLite,
      minWidth: '50vw',
      maxWidth: '95vw',
      height: '70vh',
      maxHeight: '90vh',
      hasBackdrop: true,
      backdropClass: 'custom-backdrop-neutre',
      enterAnimationDuration: '400ms',
      exitAnimationDuration: '300ms',
      scrollStrategy: this.overlay.scrollStrategies.noop(),
    }).afterClosed().subscribe(() => this.charger());
  }
}
