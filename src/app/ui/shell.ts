import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Session } from '../core/session';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="topbar">
      <span class="brand">ProPlanning</span>
      <nav aria-label="Navigation principale">
        @for (l of links(); track l.path) {
          <a [routerLink]="l.path" routerLinkActive="active" ariaCurrentWhenActive="page">{{ l.label }}</a>
        }
      </nav>
      @if (session.current(); as s) {
        <div class="who">
          <span><strong>{{ s.user.firstName }} {{ s.user.lastName }}</strong><small>{{ s.user.companyName }}</small></span>
          <button type="button" (click)="session.close()">Se déconnecter</button>
        </div>
      }
    </header>
    <main><router-outlet /></main>
  `,
})
export class Shell {
  protected readonly session = inject(Session);
  protected readonly links = computed(() =>
    this.session.current()?.user.role === 'EMPLOYEE'
      ? [{ path: '/mon-planning', label: 'Mon planning' }, { path: '/mes-propositions', label: 'Propositions' }]
      : [
          { path: '/planning', label: 'Planning' }, { path: '/missions', label: 'Missions' },
          { path: '/salaries', label: 'Salariés' }, { path: '/sites', label: 'Sites' }, { path: '/mails', label: 'E-mails' },
        ],
  );
}
