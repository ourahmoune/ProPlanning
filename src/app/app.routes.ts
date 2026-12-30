import { Routes } from '@angular/router';
import { requireRole } from './core/session';

export const routes: Routes = [
  { path: 'connexion', title: 'Connexion', loadComponent: () => import('./pages/login').then((m) => m.LoginPage) },
  { path: 'inscription', title: 'Créer un compte', loadComponent: () => import('./pages/register').then((m) => m.RegisterPage) },
  {
    path: '',
    loadComponent: () => import('./ui/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'planning' },
      {
        path: '',
        canActivate: [requireRole('MANAGER')],
        children: [
          { path: 'planning', title: 'Planning', loadComponent: () => import('./pages/planning').then((m) => m.PlanningPage) },
          { path: 'missions', title: 'Missions', loadComponent: () => import('./pages/missions').then((m) => m.MissionsPage) },
          { path: 'salaries', title: 'Salariés', loadComponent: () => import('./pages/employees').then((m) => m.EmployeesPage) },
          { path: 'sites', title: 'Sites', loadComponent: () => import('./pages/sites').then((m) => m.SitesPage) },
          { path: 'mails', title: 'E-mails', loadComponent: () => import('./pages/mails').then((m) => m.MailsPage) },
        ],
      },
      {
        path: '',
        canActivate: [requireRole('EMPLOYEE')],
        children: [
          { path: 'mon-planning', title: 'Mon planning', loadComponent: () => import('./pages/my-planning').then((m) => m.MyPlanningPage) },
          { path: 'mes-propositions', title: 'Mes propositions', loadComponent: () => import('./pages/my-proposals').then((m) => m.MyProposalsPage) },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
