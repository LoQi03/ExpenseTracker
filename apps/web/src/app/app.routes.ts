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
    // Story 2.3: bejelentkezés nélkül is megnyitható (mutatja a háztartás nevét, belépésre / regisztrációra visz).
    path: 'meghivo/:token',
    title: 'Meghívó – ExpenseTracker',
    loadComponent: () => import('./features/meghivo/invite-page').then((m) => m.InvitePage),
  },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'kiadasok' },
      {
        path: 'haztartasok',
        title: 'Háztartásaim – ExpenseTracker',
        loadComponent: () => import('./features/haztartas/households-page').then((m) => m.HouseholdsPage),
      },
      {
        path: 'haztartasok/:id',
        title: 'Háztartás – ExpenseTracker',
        loadComponent: () => import('./features/haztartas/household-settings-page').then((m) => m.HouseholdSettingsPage),
      },
      {
        path: 'kiadasok',
        title: 'Kiadások – ExpenseTracker',
        loadComponent: () => import('./features/kiadasok/expenses-page').then((m) => m.ExpensesPage),
      },
      {
        path: 'kiadasok/uj',
        title: 'Új kiadás – ExpenseTracker',
        loadComponent: () => import('./features/kiadasok/expense-form-page').then((m) => m.ExpenseFormPage),
      },
      {
        path: 'kiadasok/elofizetesek',
        title: 'Előfizetések – ExpenseTracker',
        loadComponent: () => import('./features/elofizetesek/subscriptions-page').then((m) => m.SubscriptionsPage),
      },
      {
        path: 'kiadasok/elofizetesek/uj',
        title: 'Új előfizetés – ExpenseTracker',
        loadComponent: () => import('./features/elofizetesek/subscription-form-page').then((m) => m.SubscriptionFormPage),
      },
      {
        path: 'kiadasok/elofizetesek/:id',
        title: 'Előfizetés – ExpenseTracker',
        loadComponent: () => import('./features/elofizetesek/subscription-form-page').then((m) => m.SubscriptionFormPage),
      },
      {
        path: 'kiadasok/:id',
        title: 'Kiadás – ExpenseTracker',
        loadComponent: () => import('./features/kiadasok/expense-form-page').then((m) => m.ExpenseFormPage),
      },
      {
        path: 'szemelyes',
        title: 'Személyes – ExpenseTracker',
        loadComponent: () => import('./features/szemelyes/personal-page').then((m) => m.PersonalPage),
      },
      {
        path: 'szemelyes/uj',
        title: 'Új tétel – ExpenseTracker',
        loadComponent: () => import('./features/szemelyes/transaction-form-page').then((m) => m.TransactionFormPage),
      },
      {
        path: 'szemelyes/:id',
        title: 'Tétel – ExpenseTracker',
        loadComponent: () => import('./features/szemelyes/transaction-form-page').then((m) => m.TransactionFormPage),
      },
      {
        path: 'kimutatas',
        title: 'Kimutatás – ExpenseTracker',
        loadComponent: () => import('./features/kimutatas/report-page').then((m) => m.ReportPage),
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
