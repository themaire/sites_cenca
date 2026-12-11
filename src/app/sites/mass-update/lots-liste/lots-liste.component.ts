import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { DatePipe, LowerCasePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { FormsModule } from '@angular/forms';

import { CorrectionsService } from '../corrections.service';
import { ConfirmationService } from '../../../shared/services/confirmation.service';
import { SnackbarService } from '../../../shared/services/snackbar.service';
import {
  Decision, LIBELLES_STATUT_CORRECTION, LIBELLES_STATUT_LOT, LotDetail, LotResume, StatutCorrection,
} from '../corrections';
import { LotDetailComponent } from '../lot-detail/lot-detail.component';

/**
 * Liste de lots de corrections.
 * - `mes-envois` : lots de l'utilisateur (brouillons compris), soumission et retrait ;
 * - `a-valider` : lots soumis, décisions des cadres.
 */
@Component({
  selector: 'app-lots-liste',
  standalone: true,
  imports: [
    DatePipe, LowerCasePipe, FormsModule, MatExpansionModule, MatButtonModule, MatIconModule, MatTooltipModule,
    MatProgressSpinnerModule, MatButtonToggleModule, LotDetailComponent,
  ],
  templateUrl: './lots-liste.component.html',
  styleUrl: './lots-liste.component.scss',
})
export class LotsListeComponent implements OnInit {
  @Input({ required: true }) mode!: 'mes-envois' | 'a-valider' | 'mes-validations';
  /** Code salarié connecté (un cadre ne valide pas ses propres lots). */
  @Input() cdSalarie = '';
  /** Émis quand des corrections ont été appliquées, soumises ou retirées (le tableau doit être relu). */
  @Output() modifie = new EventEmitter<void>();

  private service = inject(CorrectionsService);
  private confirmation = inject(ConfirmationService);
  private snackbar = inject(SnackbarService);

  lots: LotResume[] = [];
  details: Record<string, LotDetail> = {};
  chargement = false;
  enCours: string | null = null;
  /** Filtre « Mes envois » : masquer les lots retirés / traités. */
  filtre: 'actifs' | 'tous' = 'actifs';

  libellesLot = LIBELLES_STATUT_LOT;
  libellesCorrection = LIBELLES_STATUT_CORRECTION;

  async ngOnInit(): Promise<void> {
    await this.recharger();
  }

  get lotsAffiches(): LotResume[] {
    // Un brouillon ou un lot retiré ne porte aucune décision (filet si le backend ignore `validateur`)
    if (this.mode === 'mes-validations') return this.lots.filter(l => l.statut !== 'brouillon' && l.statut !== 'abandonne');
    if (this.mode !== 'mes-envois' || this.filtre === 'tous') return this.lots;
    return this.lots.filter(l => l.statut === 'brouillon' || l.statut === 'soumis');
  }

  async recharger(): Promise<void> {
    this.chargement = true;
    try {
      const filtres = this.mode === 'mes-envois' ? { auteur: 'moi' }
        : this.mode === 'mes-validations' ? { validateur: 'moi' }
        : { statut: 'soumis' };
      this.lots = await this.service.getLots(filtres);
      this.details = {};
    } catch (e) {
      this.snackbar.error('Erreur de chargement des lots : ' + this.message(e), 'Fermer', 6000);
    } finally {
      this.chargement = false;
    }
  }

  async ouvrir(lot: LotResume): Promise<void> {
    if (this.details[lot.uuid_lot]) return;
    try {
      this.details[lot.uuid_lot] = await this.service.getLot(lot.uuid_lot);
    } catch (e) {
      this.snackbar.error('Erreur de chargement du lot : ' + this.message(e), 'Fermer', 6000);
    }
  }

  statutsCorrections(lot: LotResume): { statut: StatutCorrection; nb: number }[] {
    return Object.entries(lot.par_statut ?? {})
      .filter(([, nb]) => !!nb)
      .map(([statut, nb]) => ({ statut: statut as StatutCorrection, nb: nb as number }));
  }

  /** Retrait possible : brouillon, ou soumis tant que rien n'est décidé. */
  peutRetirer(lot: LotResume): boolean {
    if (lot.statut === 'brouillon') return true;
    if (lot.statut !== 'soumis') return false;
    return Object.entries(lot.par_statut ?? {}).every(([s, nb]) => s === 'en_attente' || !nb);
  }

  estMonLot(lot: LotResume): boolean {
    return !!this.cdSalarie && lot.auteur === this.cdSalarie;
  }

  soumettre(lot: LotResume, event: Event): void {
    event.stopPropagation();
    this.confirmation.confirm('Envoyer pour validation',
      `Envoyer ce lot de ${lot.nb_corrections} correction(s) au cadre ? Il ne sera plus modifiable.`, 'confirm')
      .subscribe(async ok => {
        if (!ok) return;
        await this.action(lot, () => this.service.soumettreLot(lot.uuid_lot), 'Lot envoyé pour validation.');
      });
  }

  retirer(lot: LotResume, event: Event): void {
    event.stopPropagation();
    this.confirmation.confirm('Retirer le lot',
      'Retirer ce lot ? Ses corrections ne seront pas appliquées (elles restent dans l\'historique).', 'delete')
      .subscribe(async ok => {
        if (!ok) return;
        await this.action(lot, () => this.service.retirerLot(lot.uuid_lot), 'Lot retiré.');
      });
  }

  async decider(lot: LotResume, body: { decisions: Decision[] } | { tout: 'valider' | 'refuser'; motif?: string }): Promise<void> {
    this.enCours = lot.uuid_lot;
    try {
      const res = await this.service.decider(lot.uuid_lot, body);
      const b = res.bilan;
      const msg = `${b.appliquee} appliquée(s), ${b.refusee} refusée(s)`
        + (b.conflit ? `, ${b.conflit} en conflit` : '') + (b.echec ? `, ${b.echec} en échec` : '');
      if (b.conflit || b.echec) this.snackbar.info(msg, 'Fermer', 8000);
      else this.snackbar.success(msg);
      if (res.lot) this.details[lot.uuid_lot] = res.lot;
      else this.details[lot.uuid_lot] = await this.service.getLot(lot.uuid_lot);
      // Met à jour le résumé (statut, compteurs) sans refermer le panneau
      const detail = this.details[lot.uuid_lot];
      Object.assign(lot, {
        statut: detail.statut ?? lot.statut,
        par_statut: detail.par_statut ?? this.compter(detail),
      });
      this.modifie.emit();
    } catch (e) {
      this.snackbar.error('Erreur lors des décisions : ' + this.message(e), 'Fermer', 8000);
    } finally {
      this.enCours = null;
    }
  }

  private compter(lot: LotDetail): Partial<Record<StatutCorrection, number>> {
    const res: Partial<Record<StatutCorrection, number>> = {};
    for (const c of lot.corrections ?? []) res[c.statut] = (res[c.statut] ?? 0) + 1;
    return res;
  }

  private async action(lot: LotResume, fn: () => Promise<any>, succes: string): Promise<void> {
    this.enCours = lot.uuid_lot;
    try {
      await fn();
      this.snackbar.success(succes);
      await this.recharger();
      this.modifie.emit();
    } catch (e) {
      this.snackbar.error(this.message(e), 'Fermer', 8000);
    } finally {
      this.enCours = null;
    }
  }

  private message(e: unknown): string {
    if (e instanceof HttpErrorResponse) {
      const msg = e.error?.message ?? e.error?.erreur ?? e.message;
      return e.error?.detail ? `${msg} (${e.error.detail})` : msg;
    }
    return String(e);
  }
}
