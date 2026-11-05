import { environment } from '../../../environments/environment';

import { Injectable } from '@angular/core';

import { ProjetTravaux } from './travaux';
import { Selector } from '../../shared/interfaces/selector';

@Injectable({
  providedIn: 'root',
})
export class TravauxService {
  private activeUrl: string = environment.apiUrl + 'sites/';

  async getData<T>(subroute: string): Promise<T> {
    // Sert à récupérer les données de l'API en fonction de la sous-route passée en paramètre
    //
    // @param subroute : la sous-route de l'API à appeler pour récupérer les données
    //
    // @return : une promesse qui résout les données récupérées de l'API (de type T)
    const url = `${this.activeUrl}${subroute}`;
    console.log(`Dans getData() avec ${url}`);

    const data = await fetch(url);
    return (await data.json()) ?? [];
  }

  async getSelectors(): Promise<Selector[]> {
    // Sert à récupérer la liste des sélecteurs pour les projets de travaux
    //
    // @return : une promesse qui résout un tableau de sélecteurs (Selector[])
    return this.getData<Selector[]>('selectors_projets');
  }

  async getProjets(subroute: string): Promise<ProjetTravaux[]> {
    // Sert à récupérer la liste des projets de travaux en fonction 
    // des critères de recherche (année, responsable, localisation, statut)
    //
    // @param subroute : la sous-route de l'API à appeler pour récupérer les projets de travaux
    //
    // @return : une promesse qui résout un tableau de projets de travaux (ProjetTravaux[])
    console.log(`Dans getProjets() avec ${subroute}`);
    return this.getData<ProjetTravaux[]>(subroute);
  }
}
