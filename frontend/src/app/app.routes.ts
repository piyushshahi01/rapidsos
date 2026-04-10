import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/landing/landing.component').then(m => m.LandingComponent) },
  { path: 'auth', loadComponent: () => import('./pages/auth/auth.component').then(m => m.AuthComponent) },
  { path: 'shelters', loadComponent: () => import('./pages/shelters/shelters.component').then(m => m.SheltersComponent) },
  { path: 'user', loadComponent: () => import('./pages/user/user-panel.component').then(m => m.UserPanelComponent) },
  { path: 'responder', loadComponent: () => import('./pages/responder/responder-panel.component').then(m => m.ResponderPanelComponent) },
  { path: 'admin', loadComponent: () => import('./pages/admin/admin-panel.component').then(m => m.AdminPanelComponent) },
  { path: '**', redirectTo: '' }
];
