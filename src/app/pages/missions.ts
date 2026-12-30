import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { hours, longDate, today } from '../core/dates';
import { Directory } from '../core/directory';
import { Mission, MissionDraft, ProposalStatus } from '../core/models';
import { Modal } from '../ui/modal';

const PROPOSAL: Record<ProposalStatus, string> = {
  PENDING: 'En attente', AVAILABLE: 'Disponible', UNAVAILABLE: 'Indisponible', CONFIRMED: 'Confirmé', NOT_RETAINED: 'Non retenu',
};

@Component({
  selector: 'app-missions',
  imports: [FormsModule, Modal],
  template: `
    <div class="page-head">
      <h1>Missions</h1>
      <button class="primary" type="button" [disabled]="!dir.sites().length || !dir.employees().length" (click)="open()">Proposer une mission</button>
    </div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    @for (m of sorted(); track m.id) {
      <article class="panel mission">
        <header>
          <div class="grow">
            <h2><span class="dot" [style.background]="dir.siteColor(m.siteId)"></span> {{ dir.siteName(m.siteId) }}</h2>
            <p>{{ longDate(m.date) }}, {{ hours(m) }}</p>
            @if (m.note) { <p class="hint">{{ m.note }}</p> }
          </div>
          <span class="tag" [class.ok]="m.status === 'FILLED'">
            {{ m.status === 'CLOSED' ? 'Clôturée' : m.status === 'FILLED' ? 'Pourvue' : 'Ouverte' }} · {{ confirmed(m) }}/{{ m.slots }} {{ m.slots > 1 ? 'postes' : 'poste' }}
          </span>
        </header>
        <ul class="list">
          @for (p of m.proposals; track p.employeeId) {
            <li>
              @if (m.status === 'OPEN' && p.status === 'AVAILABLE') {
                <label class="check grow">
                  <input type="checkbox" [checked]="isChosen(m.id, p.employeeId)" (change)="toggle(m.id, p.employeeId)" /> {{ dir.employeeName(p.employeeId) }}
                </label>
              } @else { <span class="grow">{{ dir.employeeName(p.employeeId) }}</span> }
              <span class="tag" [class.ok]="p.status === 'AVAILABLE' || p.status === 'CONFIRMED'" [class.no]="p.status === 'UNAVAILABLE'">{{ status[p.status] }}</span>
            </li>
          }
        </ul>
        @if (m.status === 'OPEN') {
          @let count = chosen()[m.id]?.length ?? 0;
          @if (cardError()?.id === m.id) { <p class="error" role="alert">{{ cardError()!.text }}</p> }
          @if (count > m.slots - confirmed(m)) { <p class="hint">Trop de salariés sélectionnés : il reste {{ m.slots - confirmed(m) }} poste(s).</p> }
          <div class="actions">
            <button type="button" class="primary" [disabled]="busy() || !count || count > m.slots - confirmed(m)" (click)="confirm(m)">
              Confirmer et ajouter au planning
            </button>
            <button type="button" [disabled]="busy()" (click)="close(m)">Clôturer sans autre salarié</button>
          </div>
        }
      </article>
    } @empty { <p class="empty">{{ loaded() ? 'Aucune mission. Proposez-en une à vos salariés pour connaître leurs disponibilités.' : 'Chargement…' }}</p> }

    @if (draft(); as d) {
      <app-modal heading="Proposer une mission" (closed)="draft.set(null)">
        <form #f="ngForm" (ngSubmit)="f.valid && d.employeeIds.length && create(d)">
          <label>Site
            <select name="site" required [(ngModel)]="d.siteId">
              <option value="" disabled>Choisir…</option>
              @for (s of dir.sites(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
            </select>
          </label>
          <label>Date <input type="date" name="date" required [min]="now" [(ngModel)]="d.date" /></label>
          <div class="pair">
            <label>Début <input type="time" name="start" required [(ngModel)]="d.startTime" /></label>
            <label>Fin <input type="time" name="end" required [(ngModel)]="d.endTime" /></label>
          </div>
          <label>Nombre de postes <input type="number" name="slots" required min="1" step="1" [(ngModel)]="d.slots" /></label>
          <label>Note (facultatif) <input name="note" [(ngModel)]="d.note" /></label>
          <fieldset>
            <legend>Proposer à</legend>
            <select aria-label="Filtrer par type" name="filter" [ngModel]="typeFilter()" (ngModelChange)="typeFilter.set($event)">
              <option value="">Tous les types</option>
              @for (t of dir.types(); track t.id) { <option [value]="t.id">{{ t.name }}</option> }
            </select>
            <button type="button" (click)="selectVisible(d)">Tout sélectionner</button>
            <div class="choices">
              @for (e of candidates(); track e.id) {
                <label class="check">
                  <input type="checkbox" [checked]="d.employeeIds.includes(e.id)" (change)="toggleRecipient(d, e.id)" /> {{ e.firstName }} {{ e.lastName }}
                </label>
              }
            </div>
          </fieldset>
          @if (formError()) { <p class="error" role="alert">{{ formError() }}</p> }
          <div class="actions">
            <span class="spacer"></span>
            <button type="button" (click)="draft.set(null)">Annuler</button>
            <button class="primary" [disabled]="busy() || f.invalid || !d.employeeIds.length">Envoyer à {{ d.employeeIds.length }} salarié(s)</button>
          </div>
        </form>
      </app-modal>
    }
  `,
})
export class MissionsPage {
  private readonly api = inject(Api);
  protected readonly dir = inject(Directory);
  protected readonly status = PROPOSAL;
  protected readonly hours = hours;
  protected readonly longDate = longDate;
  protected readonly now = today();

  protected readonly missions = signal<Mission[]>([]);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  /** Salariés cochés, par mission. */
  protected readonly chosen = signal<Record<string, string[]>>({});
  protected readonly cardError = signal<{ id: string; text: string } | null>(null);

  protected readonly draft = signal<MissionDraft | null>(null);
  protected readonly formError = signal('');
  protected readonly typeFilter = signal('');
  protected readonly candidates = computed(() => this.dir.employees().filter((e) => !this.typeFilter() || e.typeId === this.typeFilter()));

  /** Ouvertes d'abord par date croissante, puis terminées de la plus récente à la plus ancienne. */
  protected readonly sorted = computed(() => {
    const open = this.missions().filter((m) => m.status === 'OPEN').sort((a, b) => a.date.localeCompare(b.date));
    const done = this.missions().filter((m) => m.status !== 'OPEN').sort((a, b) => b.date.localeCompare(a.date));
    return [...open, ...done];
  });

  constructor() {
    Promise.all([this.dir.load(), this.load()]).then(() => this.loaded.set(true), (e) => this.error.set(errorMessage(e)));
  }

  private async load() {
    this.missions.set(await this.api.missions());
  }

  protected confirmed = (m: Mission) => m.proposals.filter((p) => p.status === 'CONFIRMED').length;
  protected isChosen = (mission: string, employee: string) => !!this.chosen()[mission]?.includes(employee);

  protected toggle(mission: string, employee: string) {
    this.chosen.update((all) => ({ ...all, [mission]: flip(all[mission] ?? [], employee) }));
  }

  protected confirm = (m: Mission) => this.act(m, () => this.api.confirmMission(m.id, this.chosen()[m.id]));
  protected close = (m: Mission) => this.act(m, () => this.api.closeMission(m.id));

  private async act(m: Mission, action: () => Promise<unknown>) {
    this.busy.set(true);
    this.cardError.set(null);
    try {
      await action();
      this.chosen.update((all) => ({ ...all, [m.id]: [] }));
      await this.load();
    } catch (e) {
      this.cardError.set({ id: m.id, text: errorMessage(e) });
    } finally {
      this.busy.set(false);
    }
  }

  protected open() {
    this.formError.set('');
    this.typeFilter.set('');
    this.draft.set({ siteId: '', date: today(), startTime: '08:00', endTime: '16:00', note: '', slots: 1, employeeIds: [] });
  }

  protected toggleRecipient(d: MissionDraft, id: string) {
    d.employeeIds = flip(d.employeeIds, id);
  }

  protected selectVisible(d: MissionDraft) {
    d.employeeIds = [...new Set([...d.employeeIds, ...this.candidates().map((e) => e.id)])];
  }

  protected async create(d: MissionDraft) {
    this.busy.set(true);
    this.formError.set('');
    try {
      await this.api.createMission(d);
      this.draft.set(null);
      await this.load();
    } catch (e) {
      this.formError.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}

const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
