import { Component, OnInit, ViewChild, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { MatTabsModule } from '@angular/material/tabs';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';

import { CorrectionsService } from './corrections.service';
import { DroitsCorrections } from './corrections';
import { CorrectionsTableauComponent } from './corrections-tableau/corrections-tableau.component';
import { LotsListeComponent } from './lots-liste/lots-liste.component';

/**
 * Page « Corrections en masse » des sites (route /site/mass_update).
 * Version web de l'export « Extraction base » : un salarié corrige des cellules et les envoie par lot,
 * un cadre valide ou refuse ; seules les corrections validées sont écrites en base.
 * Contrat backend : documentation/from_backend/instructions_front.md
 */
@Component({
  selector: 'app-mass-update',
  standalone: true,
  imports: [MatTabsModule, MatIconModule, MatProgressSpinnerModule, MatButtonModule, MatTooltipModule, RouterLink, CorrectionsTableauComponent, LotsListeComponent],
  templateUrl: './mass-update.component.html',
  styleUrl: './mass-update.component.scss',
})
export class MassUpdateComponent implements OnInit {
  private service = inject(CorrectionsService);

  droits: DroitsCorrections | null = null;
  erreur: string | null = null;

  @ViewChild(CorrectionsTableauComponent) tableau?: CorrectionsTableauComponent;

  async ngOnInit(): Promise<void> {
    try {
      this.droits = await this.service.getDroits();
    } catch (e) {
      this.erreur = e instanceof HttpErrorResponse
        ? (e.error?.message ?? `${e.status} ${e.statusText}`)
        : String(e);
    }
  }

  /** Un lot a changé depuis un autre onglet : le tableau doit le savoir. */
  lotsModifies(): void {
    this.tableau?.signalerChangement();
  }
}
