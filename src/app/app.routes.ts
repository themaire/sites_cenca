import { Routes } from '@angular/router';
import { NotFoundComponent } from './not-found/not-found.component';
import { HomeComponent } from './home/home.component';
import { LoginComponent } from './login/login.component';
import { MenuItemResolver } from './resolvers/menu-item.resolver'; // Import du Resolver qui donne les elements du menu au travers de la route
import { isLoggedInGuard } from './guards/is-logged-in.guard';
import { isChiroGuard } from './guards/is-chiro.guard';
import { AideComponent } from './aide/aide.component';
import { WipComponent } from './wip/wip.component';
import { IdeaBoxComponent } from './idea-box/idea-box.component';
import { environment } from '../environments/environment';
import { Route } from '@angular/router';

const docplanRoute: Route = environment.fonctionnalites.plansGestion
  ? { path: 'docplan', loadChildren: () => import('./sites/docplan/docplan.routes').then((mod) => mod.TRAVAUX_ROUTES) }
  : { path: 'docplan', component: WipComponent };

export const routes: Routes = [
  {
    path: '',
    component: HomeComponent,
    resolve: {
      menuItems: MenuItemResolver, // Association du resolver à cette route
    },
    canActivate: [isLoggedInGuard],
  },

  {
    path: 'login',
    component: LoginComponent,
  },
  {
    path: 'reset-password',
    component: LoginComponent
  },

  {
    path: 'sites',
    loadChildren: () =>
      import('./sites/sites.routes').then((mod) => mod.SITES_ROUTES),
    // canActivate: [isLoggedInGuard], // Désactivé temporairement
  },

  // Corrections en masse des sites (doit précéder 'site/:id', sinon « mass_update » serait pris pour un code site)
  {
    path: 'site/mass_update',
    loadComponent: () =>
      import('./sites/mass-update/mass-update.component').then((mod) => mod.MassUpdateComponent),
    canActivate: [isLoggedInGuard],
  },

  // Permalien d'une fiche site : /site/52134 ou /site/<uuid> (liens partagés, liens de Sonneur)
  {
    path: 'site/:id', // code du site (ex. 52134) ou uuid
    loadComponent: () =>
      import('./sites/site-permalien/site-permalien.component').then((mod) => mod.SitePermalienComponent),
    canActivate: [isLoggedInGuard],
  },

  // Lazy-load
  {
    path: 'foncier',
    loadChildren: () =>
      import('./sites/foncier/foncier.routes').then((mod) => mod.FONCIER_ROUTES),
  },
  {
    path: 'fonciers',
    redirectTo: 'foncier',
    pathMatch: 'full',
  },

  // Lazy-load
  {
    path: 'travaux',
    loadChildren: () =>
      import('./sites/travaux/travaux.routes').then((mod) => mod.TRAVAUX_ROUTES),
  },

  docplanRoute,

  // Lazy-load
  {
    path: 'chiro',
    loadChildren: () =>
      import('./chiro/chiro.routes').then((mod) => mod.CHIRO_ROUTES),
    canActivate: [isChiroGuard],
  },

  // Lazy-load
  {
    path: 'parametres',
    loadChildren: () =>
      import('./admin/admin.routes').then((mod) => mod.ADMIN_ROUTES),
    canActivate: [isLoggedInGuard],
  },

  // Lazy-load
  {
    path: 'annuaire',
    loadChildren: () =>
      import('./annuaire/annuaire.routes').then((mod) => mod.ANNUAIRE_ROUTES),
    canActivate: [isLoggedInGuard],
  },
  // Routes d'aide - version publique (sans authentification)
  {
    path: 'aide',
    component: AideComponent,
  },
  {
    path: 'aide/:section',
    component: AideComponent,
  },

  {
    path: 'idea_box',
    component: IdeaBoxComponent,
    canActivate: [isLoggedInGuard],
  },
    // Redirection ajoutée pour accepter l'URL /fonciers

  {
    path: '**',
    component: NotFoundComponent, // Créez un composant pour afficher une page 404
  },
];
