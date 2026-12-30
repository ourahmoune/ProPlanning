import { Component, computed, effect, inject, signal } from '@angular/core';
import { Api, errorMessage } from '../core/api';
import { View, addDays, today, totalHours, visibleDays } from '../core/dates';
import { Directory } from '../core/directory';
import { Shift } from '../core/models';
import { Session } from '../core/session';
import { PeriodNav } from '../ui/period-nav';
import { Schedule } from '../ui/schedule';

@Component({
  selector: 'app-my-planning',
  imports: [PeriodNav, Schedule],
  template: `
    <div class="page-head">
      <h1>Mon planning</h1>
      @if (ready()) { <p>{{ total() }} h prévues sur la période</p> }
    </div>
    <app-period-nav class="toolbar" [(view)]="view" [(anchor)]="anchor" />
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (ready()) {
      <app-schedule [view]="view()" [anchor]="anchor()" [shifts]="shifts()" [rows]="rows()" rowKey="employeeId"
        [label]="label" [color]="color" (pickDay)="anchor.set($event); view.set('day')" />
    } @else if (!error()) { <p class="empty">Chargement du planning…</p> }
  `,
})
export class MyPlanningPage {
  private readonly api = inject(Api);
  private readonly dir = inject(Directory);
  private readonly user = inject(Session).current()!.user;

  protected readonly view = signal<View>('week');
  protected readonly anchor = signal(today());
  protected readonly shifts = signal<Shift[]>([]);
  protected readonly ready = signal(false);
  protected readonly error = signal('');
  protected readonly rows = signal([{ id: this.user.employeeId!, label: `${this.user.firstName} ${this.user.lastName}`, detail: '' }]);
  protected readonly label = (s: Shift) => this.dir.siteName(s.siteId);
  protected readonly color = (s: Shift) => this.dir.siteColor(s.siteId);

  /** Heures des créneaux qui commencent dans la période (le mois seul, sans les jours voisins affichés). */
  protected readonly total = computed(() => {
    const [view, anchor] = [this.view(), this.anchor()];
    const counted = this.shifts().filter((s) =>
      view === 'month' ? s.date.slice(0, 7) === anchor.slice(0, 7) : view === 'week' || s.date === anchor);
    return totalHours(counted).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  });

  private request = 0;

  constructor() {
    const sites = this.dir.loadSites();
    sites.catch((e) => this.error.set(errorMessage(e)));
    effect(() => {
      const days = visibleDays(this.view(), this.anchor());
      const from = this.view() === 'day' ? addDays(days[0], -1) : days[0];
      sites.then(() => this.load(from, days[days.length - 1]), () => undefined);
    });
  }

  private async load(from: string, to: string) {
    const request = ++this.request;
    try {
      const shifts = await this.api.shifts({ from, to });
      if (request !== this.request) return;
      this.shifts.set(shifts);
      this.error.set('');
      this.ready.set(true);
    } catch (e) {
      if (request === this.request) this.error.set(errorMessage(e));
    }
  }
}
