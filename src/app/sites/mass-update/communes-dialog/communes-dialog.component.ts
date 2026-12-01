import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { CommuneIGN, CommuneIgnService } from '../../../chiro/services/commune-ign.service';

export interface CommunesDialogData {
  /** Titre (code et nom du site). */
  titre: string;
  /** Codes INSEE actuels. */
  insee: string[];
  /** Noms connus pour ces codes (même ordre), pour l'affichage avant chargement du référentiel. */
  noms: string[];
}

/**
 * Sélecteur multiple de communes : renvoie la liste COMPLÈTE des codes INSEE voulus
 * (tableau trié), ou undefined si l'utilisateur annule.
 */
@Component({
  selector: 'app-communes-dialog',
  standalone: true,
  imports: [
    FormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatChipsModule,
    MatIconModule, MatButtonModule, MatAutocompleteModule, MatProgressSpinnerModule,
  ],
  templateUrl: './communes-dialog.component.html',
  styleUrl: './communes-dialog.component.scss',
})
export class CommunesDialogComponent implements OnInit {
  data: CommunesDialogData = inject(MAT_DIALOG_DATA);
  private dialogRef = inject(MatDialogRef<CommunesDialogComponent, string[]>);
  private communeService = inject(CommuneIgnService);

  /** Communes choisies. */
  selection: CommuneIGN[] = [];
  /** Référentiel des communes des 4 départements (mis en cache entre deux ouvertures). */
  static referentiel: CommuneIGN[] | null = null;
  referentiel: CommuneIGN[] = [];
  recherche = '';
  chargement = true;

  async ngOnInit(): Promise<void> {
    this.selection = this.data.insee.map((code, i) => ({ code, nom: this.data.noms[i] ?? code }));
    if (!CommunesDialogComponent.referentiel) {
      const parDept = await Promise.all(
        this.communeService.departements.map(d => this.communeService.getCommunesByDepartement(d.code)));
      CommunesDialogComponent.referentiel = parDept.flat().sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    }
    this.referentiel = CommunesDialogComponent.referentiel;
    // Complète les noms manquants à partir du référentiel
    this.selection = this.selection.map(c => this.referentiel.find(r => r.code === c.code) ?? c);
    this.chargement = false;
  }

  get propositions(): CommuneIGN[] {
    const q = this.normaliser(this.recherche ?? '');
    if (q.length < 2) return [];
    const deja = new Set(this.selection.map(c => c.code));
    return this.referentiel
      .filter(c => !deja.has(c.code) && (this.normaliser(c.nom).includes(q) || c.code.startsWith(q)))
      .slice(0, 30);
  }

  private normaliser(s: string): string {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }

  ajouter(event: MatAutocompleteSelectedEvent): void {
    const commune = event.option.value as CommuneIGN;
    this.selection = [...this.selection, commune];
    this.recherche = '';
  }

  retirer(commune: CommuneIGN): void {
    this.selection = this.selection.filter(c => c.code !== commune.code);
  }

  valider(): void {
    this.dialogRef.close(this.selection.map(c => c.code).sort());
  }
}
