import { Component, computed, inject, signal } from '@angular/core';
import { Api, errorMessage } from '../core/api';
import { hours, longDate } from '../core/dates';
import { Directory } from '../core/directory';
import { Mission, ProposalStatus } from '../core/models';

const STATUS: Record<ProposalStatus, string> = {
  PENDING: 'Réponse attendue', AVAILABLE: 'Disponible, en attente de confirmation', UNAVAILABLE: 'Indisponible',
  CONFIRMED: 'Confirmée, ajoutée à votre planning', NOT_RETAINED: 'Mission attribuée ou clôturée',
};

@Component({
  selector: 'app-my-proposals',
  template: `
    <div class="page-head"><h1>Missions proposées</h1></div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @for (m of sorted(); track m.id) {
      @let state = m.proposals[0].status;
      <article class="panel mission">
        <header>
          <div class="grow">
            <h2><span class="dot" [style.background]="dir.siteColor(m.siteId)"></span> {{ dir.siteName(m.siteId) }}</h2>
            <p>{{ longDate(m.date) }}, {{ hours(m) }}</p>
            @if (dir.site(m.siteId)?.address; as address) { <p class="hint">{{ address }}</p> }
            @if (m.note) { <p class="hint">{{ m.note }}</p> }
          </div>
          <span class="tag" [class.ok]="state === 'AVAILABLE' || state === 'CONFIRMED'" [class.no]="state === 'UNAVAILABLE'">{{ status[state] }}</span>
        </header>
        @if (m.status === 'OPEN' && state !== 'CONFIRMED') {
          <div class="actions">
            @if (state !== 'AVAILABLE') { <button type="button" class="primary" [disabled]="busy()" (click)="respond(m, true)">Je suis disponible</button> }
            @if (state !== 'UNAVAILABLE') { <button type="button" [disabled]="busy()" (click)="respond(m, false)">Je ne suis pas disponible</button> }
          </div>
        }
      </article>
    } @empty { <p class="empty">{{ loaded() ? 'Aucune mission ne vous est proposée pour le moment.' : 'Chargement…' }}</p> }
  `,
})
export class MyProposalsPage {
  private readonly api = inject(Api);
  protected readonly dir = inject(Directory);
  protected readonly status = STATUS;
  protected readonly hours = hours;
  protected readonly longDate = longDate;
  protected readonly missions = signal<Mission[]>([]);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly sorted = computed(() =>
    [...this.missions()].sort((a, b) => Number(b.status === 'OPEN') - Number(a.status === 'OPEN') || a.date.localeCompare(b.date)));

  constructor() {
    Promise.all([this.dir.loadSites(), this.load()]).then(() => this.loaded.set(true), (e) => this.error.set(errorMessage(e)));
  }

  private async load() {
    this.missions.set(await this.api.missions());
  }

  protected async respond(m: Mission, available: boolean) {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.respondToMission(m.id, available);
      await this.load();
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
