import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/guards';
import { Shell } from './core/layout/shell';

export const routes: Routes = [
  {
    path: 'belepes',
    title: 'Belépés – ExpenseTracker',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'regisztracio',
    title: 'Regisztráció – ExpenseTracker',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register-page').then((m) => m.RegisterPage),
  },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'kiadasok' },
      {
        path: 'kiadasok',
        title: 'Kiadások – ExpenseTracker',
        data: { title: 'Háztartási kiadások', epic: 'a háztartások és a közös kiadások (2–3. epic)' },
        loadComponent: () => import('./features/placeholder/coming-soon-page').then((m) => m.ComingSoonPage),
      },
      {
        path: 'szemelyes',
        title: 'Személyes – ExpenseTracker',
        data: { title: 'Személyes bevétel és kiadás', epic: 'a személyes bevétel és kiadás (4. epic)' },
        loadComponent: () => import('./features/placeholder/coming-soon-page').then((m) => m.ComingSoonPage),
      },
      {
        path: 'kimutatas',
        title: 'Kimutatás – ExpenseTracker',
        data: { title: 'Havi kimutatás', epic: 'a havi kimutatás (6. epic)' },
        loadComponent: () => import('./features/placeholder/coming-soon-page').then((m) => m.ComingSoonPage),
      },
      {
        path: 'profil',
        title: 'Profil – ExpenseTracker',
        loadComponent: () => import('./features/profil/profile-page').then((m) => m.ProfilePage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
