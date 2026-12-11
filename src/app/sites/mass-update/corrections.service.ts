import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  BilanDecisions,
  Decision,
  DroitsCorrections,
  FiltresTableau,
  LotDetail,
  LotResume,
  Modification,
  TableauCorrections,
} from './corrections';

/**
 * Accès aux routes /corrections (corrections en masse des sites).
 * Passe par HttpClient (et non fetch) pour que l'intercepteur ajoute le JWT,
 * exigé par toutes ces routes.
 */
@Injectable({ providedIn: 'root' })
export class CorrectionsService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl + 'corrections/';

  getDroits(): Promise<DroitsCorrections> {
    return firstValueFrom(this.http.get<DroitsCorrections>(this.baseUrl + 'droits'));
  }

  getTableau(filtres: FiltresTableau = {}): Promise<TableauCorrections> {
    let params = new HttpParams();
    if (filtres.responsable) params = params.set('responsable', filtres.responsable);
    if (filtres.departement) params = params.set('departement', filtres.departement);
    if (filtres.uuid_site) params = params.set('uuid_site', filtres.uuid_site);
    return firstValueFrom(this.http.get<TableauCorrections>(this.baseUrl + 'tableau', { params }));
  }

  /** Crée un lot (brouillon, ou soumis directement si `soumettre`). */
  creerLot(modifications: Modification[], commentaire?: string, soumettre = false):
    Promise<{ uuid_lot: string; lot: LotDetail; ignorees: any[] }> {
    return firstValueFrom(this.http.post<{ uuid_lot: string; lot: LotDetail; ignorees: any[] }>(
      this.baseUrl + 'lots', { commentaire, soumettre, modifications }));
  }

  /** Complète ou corrige un brouillon (une modification sur un champ déjà présent la remplace). */
  modifierLot(uuid: string, body: { commentaire?: string; modifications?: Modification[]; retirer?: number[] }):
    Promise<{ lot: LotDetail; ignorees?: any[] }> {
    return firstValueFrom(this.http.put<{ lot: LotDetail; ignorees?: any[] }>(this.baseUrl + 'lots/' + uuid, body));
  }

  soumettreLot(uuid: string): Promise<any> {
    return firstValueFrom(this.http.post(this.baseUrl + 'lots/' + uuid + '/soumettre', {}));
  }

  retirerLot(uuid: string): Promise<any> {
    return firstValueFrom(this.http.delete(this.baseUrl + 'lots/' + uuid));
  }

  /** `statut=soumis` pour les cadres, `auteur=moi` pour « Mes envois ». */
  getLots(filtres: { statut?: string; auteur?: string; validateur?: string } = {}): Promise<LotResume[]> {
    let params = new HttpParams();
    if (filtres.statut) params = params.set('statut', filtres.statut);
    if (filtres.auteur) params = params.set('auteur', filtres.auteur);
    // `validateur=moi` : lots dont l'utilisateur a décidé au moins une correction (« Mes validations »)
    if (filtres.validateur) params = params.set('validateur', filtres.validateur);
    return firstValueFrom(this.http.get<{ lots: LotResume[] }>(this.baseUrl + 'lots', { params }))
      .then(r => r?.lots ?? []);
  }

  getLot(uuid: string): Promise<LotDetail> {
    return firstValueFrom(this.http.get<{ lot: LotDetail }>(this.baseUrl + 'lots/' + uuid)).then(r => r.lot);
  }

  decider(uuid: string, body: { decisions: Decision[] } | { tout: 'valider' | 'refuser'; motif?: string }):
    Promise<BilanDecisions> {
    return firstValueFrom(this.http.post<BilanDecisions>(this.baseUrl + 'lots/' + uuid + '/decisions', body));
  }
}
