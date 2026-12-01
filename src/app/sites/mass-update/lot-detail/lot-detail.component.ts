import { Component, EventEmitter, Input, OnChanges, Output, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import {
  CorrectionDetail, Decision, LIBELLES_STATUT_CORRECTION, LotDetail,
} from '../corrections';

type Choix = 'valider' | 'refuser' | null;

/**
 * Détail d'un lot de corrections (avant → après, statut de chaque correction).
 * En mode `decision` (cadres), chaque correction en attente peut être validée ou refusée (+ motif).
 */
@Component({
  selector: 'app-lot-detail',
  standalone: true,
  imports: [
    DatePipe, FormsModule, MatButtonModule, MatButtonToggleModule, MatIconModule,
    MatTooltipModule, MatFormFieldModule, MatInputModule,
  ],
  templateUrl: './lot-detail.component.html',
  styleUrl: './lot-detail.component.scss',
})
export class LotDetailComponent implements OnChanges {
  @Input({ required: true }) lot!: LotDetail;
  @Input() mode: 'lecture' | 'decision' = 'lecture';
  @Input() enCours = false;

  /** Décisions correction par correction. */
  @Output() decider = new EventEmitter<{ decisions: Decision[] }>();
  /** Décision globale (« tout valider » / « tout refuser »). */
  @Output() deciderTout = new EventEmitter<{ tout: 'valider' | 'refuser'; motif?: string }>();

  private dialog = inject(MatDialog);
  private overlay = inject(Overlay);

  libellesStatut = LIBELLES_STATUT_CORRECTION;
  choix: Record<number, Choix> = {};
  motifs: Record<number, string> = {};
  motifGlobal = '';

  ngOnChanges(): void {
    this.choix = {};
    this.motifs = {};
    this.motifGlobal = '';
  }

  get enAttente(): CorrectionDetail[] {
    return (this.lot?.corrections ?? []).filter(c => c.statut === 'en_attente');
  }

  get nbConflits(): number {
    return this.enAttente.filter(c => c.conflit).length;
  }

  get decisions(): Decision[] {
    return Object.entries(this.choix)
      .filter(([, d]) => !!d)
      .map(([id, d]) => {
        const decision: Decision = { id_correction: Number(id), decision: d! };
        if (d === 'refuser' && this.motifs[Number(id)]?.trim()) decision.motif = this.motifs[Number(id)].trim();
        return decision;
      });
  }

  choisirPourTous(d: Choix): void {
    for (const c of this.enAttente) this.choix[c.id_correction] = d;
  }

  envoyerDecisions(): void {
    if (this.decisions.length) this.decider.emit({ decisions: this.decisions });
  }

  toutValider(): void {
    this.deciderTout.emit({ tout: 'valider' });
  }

  toutRefuser(): void {
    this.deciderTout.emit({ tout: 'refuser', motif: this.motifGlobal.trim() || undefined });
  }

  /**
   * Numéro du projet MFU créé par une correction appliquée
   * (le motif contient par exemple « projet MFU n° 197 créé ; site … »).
   */
  numeroPmfu(c: CorrectionDetail): number | null {
    if (c.statut !== 'appliquee' || !c.motif) return null;
    const m = /n° (\d+)/.exec(c.motif);
    return m ? Number(m[1]) : null;
  }

  /** Ouvre la fiche du projet MFU (chargée à la demande pour ne pas alourdir la page). */
  async ouvrirPmfu(pmfuId: number): Promise<void> {
    const { DetailPmfuComponent } = await import('../../foncier/fon-pmfu/detail-pmfu/detail-pmfu.component');
    this.dialog.open(DetailPmfuComponent, {
      data: { pmfu_id: pmfuId },
      width: '90vw',
      height: '85vh',
      hasBackdrop: true,
      backdropClass: 'custom-backdrop-gerer',
      enterAnimationDuration: '400ms',
      exitAnimationDuration: '300ms',
      scrollStrategy: this.overlay.scrollStrategies.noop(),
    });
  }

  /** Mise en forme d'une valeur (libellé s'il existe, sinon valeur brute). */
  afficher(valeur: any, libelle?: string | null): string {
    if (valeur === null || valeur === undefined || valeur === '') return '∅';
    if (Array.isArray(valeur)) valeur = valeur.join(', ');
    if (valeur === true) return 'Oui';
    if (valeur === false) return 'Non';
    const v = String(valeur);
    return libelle && libelle !== v ? `${v} - ${libelle}` : v;
  }
}
