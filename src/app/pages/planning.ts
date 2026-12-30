import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { View, addDays, clipToDay, today, visibleDays } from '../core/dates';
import { Directory } from '../core/directory';
import { Draft, Shift } from '../core/models';
import { Modal } from '../ui/modal';
import { PeriodNav } from '../ui/period-nav';
import { Schedule, ScheduleRow, Slot } from '../ui/schedule';

type Mode = 'site' | 'employee';

@Component({
  selector: 'app-planning',
  imports: [FormsModule, Modal, PeriodNav, Schedule],
  template: `
    <div class="page-head">
      <h1>Planning</h1>
      <button class="primary" type="button" (click)="create({ date: anchor(), rowId: null })">Ajouter un créneau</button>
    </div>

    <div class="filters">
      <div class="segmented" role="group" aria-label="Organiser le planning">
        <button type="button" [attr.aria-pressed]="mode() === 'site'" (click)="setMode('site')">Par site</button>
        <button type="button" [attr.aria-pressed]="mode() === 'employee'" (click)="setMode('employee')">Par salarié</button>
      </div>
      @if (mode() === 'site') {
        <select aria-label="Site" [ngModel]="selected()" (ngModelChange)="selected.set($event)">
          <option value="">Tous les sites</option>
          @for (s of dir.sites(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
        </select>
      } @else {
        <select aria-label="Salarié" [ngModel]="selected()" (ngModelChange)="selected.set($event)">
          <option value="">Tous les salariés</option>
          @for (e of dir.employees(); track e.id) { <option [value]="e.id">{{ e.firstName }} {{ e.lastName }}</option> }
        </select>
      }
    </div>

    <app-period-nav class="toolbar" [(view)]="view" [(anchor)]="anchor" />

    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (!ready()) {
      <p class="empty">Chargement du planning…</p>
    } @else if (!rows().length && view() !== 'month') {
      <p class="empty">{{ emptyText() }}</p>
    } @else {
      <app-schedule [view]="view()" [anchor]="anchor()" [shifts]="shifts()" [rows]="rows()" [rowKey]="rowKey()"
        [label]="label()" [color]="color" [editable]="true" (add)="create($event)" (edit)="open($event)" (pickDay)="showDay($event)" />
    }

    @if (draft(); as d) {
      <app-modal [heading]="editedId() ? 'Modifier le créneau' : 'Ajouter un créneau'" (closed)="draft.set(null)">
        <form #f="ngForm" (ngSubmit)="f.valid && save(d)">
          <label>Salarié
            <select name="employee" required [(ngModel)]="d.employeeId">
              <option value="" disabled>Choisir…</option>
              @for (e of dir.employees(); track e.id) { <option [value]="e.id">{{ e.firstName }} {{ e.lastName }} · {{ dir.typeName(e.typeId) }}</option> }
            </select>
          </label>
          <label>Site
            <select name="site" required [(ngModel)]="d.siteId">
              <option value="" disabled>Choisir…</option>
              @for (s of dir.sites(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
            </select>
          </label>
          <label>Date <input type="date" name="date" required [(ngModel)]="d.date" /></label>
          <div class="pair">
            <label>Début <input type="time" name="start" required [(ngModel)]="d.startTime" /></label>
            <label>Fin <input type="time" name="end" required [(ngModel)]="d.endTime" /></label>
          </div>
          @if (d.endTime && d.endTime < d.startTime) { <p class="hint">Le créneau se termine le lendemain.</p> }
          <label>Note (facultatif) <input name="note" [(ngModel)]="d.note" /></label>
          @if (formError()) { <p class="error" role="alert">{{ formError() }}</p> }
          <div class="actions">
            @if (editedId(); as id) { <button type="button" class="danger" [disabled]="busy()" (click)="remove(id)">Supprimer</button> }
            <span class="spacer"></span>
            <button type="button" (click)="draft.set(null)">Annuler</button>
            <button class="primary" [disabled]="busy() || f.invalid">Enregistrer</button>
          </div>
        </form>
      </app-modal>
    }
  `,
})
export class PlanningPage {
  private readonly api = inject(Api);
  protected readonly dir = inject(Directory);

  protected readonly mode = signal<Mode>('site');
  protected readonly selected = signal('');
  protected readonly view = signal<View>('week');
  protected readonly anchor = signal(today());
  protected readonly shifts = signal<Shift[]>([]);
  protected readonly ready = signal(false);
  protected readonly error = signal('');

  protected readonly draft = signal<Draft<Shift> | null>(null);
  protected readonly editedId = signal<string | null>(null);
  protected readonly formError = signal('');
  protected readonly busy = signal(false);

  /** Un site précis montre ses salariés en lignes ; sinon une ligne par site ou par salarié. */
  protected readonly rowKey = computed(() => (this.mode() === 'site' && !this.selected() ? 'siteId' : 'employeeId'));
  protected readonly rows = computed<ScheduleRow[]>(() => {
    const employeeRow = (id: string) => ({
      id, label: this.dir.employeeName(id), detail: this.dir.typeName(this.dir.employee(id)?.typeId),
    });
    const shown = this.shifts().filter((s) => this.view() !== 'day' || clipToDay(s, this.anchor()));
    const scheduled = new Set(shown.map((s) => s[this.rowKey()]));
    if (this.mode() === 'employee') {
      if (this.selected()) return [employeeRow(this.selected())];
      return [...new Set([...this.dir.employees().map((e) => e.id), ...scheduled])].map(employeeRow);
    }
    if (this.selected()) return [...scheduled].map(employeeRow).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
    return [...new Set([...this.dir.sites().map((s) => s.id), ...scheduled])].map((id) => ({
      id, label: this.dir.siteName(id), detail: this.dir.site(id)?.address ?? '',
    }));
  });
  protected readonly label = computed(() => {
    const { mode, selected, view } = { mode: this.mode(), selected: this.selected(), view: this.view() };
    return (s: Shift) => {
      if (mode === 'site') return selected && view !== 'month' ? '' : this.dir.employeeName(s.employeeId);
      if (view === 'month' && !selected) return `${this.dir.employeeName(s.employeeId)} · ${this.dir.siteName(s.siteId)}`;
      return this.dir.siteName(s.siteId);
    };
  });
  protected readonly color = (s: Shift) => this.dir.siteColor(s.siteId);
  protected readonly emptyText = computed(() => {
    if (this.selected()) return 'Personne n’est programmé sur ce site pour cette période.';
    return this.mode() === 'site'
      ? 'Aucun site pour le moment. Créez-en un dans la page Sites.'
      : 'Aucun salarié pour le moment. Ajoutez-en un dans la page Salariés.';
  });

  private request = 0;

  constructor() {
    const directory = this.dir.load();
    directory.catch((e) => this.error.set(errorMessage(e)));
    effect(() => {
      const query = this.query();
      directory.then(() => this.load(query), () => undefined);
    });
  }

  private readonly query = computed(() => {
    const days = visibleDays(this.view(), this.anchor());
    // La vue jour inclut la veille pour afficher la fin des créneaux de nuit.
    const from = this.view() === 'day' ? addDays(days[0], -1) : days[0];
    const filter = this.selected() ? { [this.mode() === 'site' ? 'siteId' : 'employeeId']: this.selected() } : {};
    return { from, to: days[days.length - 1], ...filter };
  });

  private async load(query = this.query()) {
    const request = ++this.request;
    try {
      const shifts = await this.api.shifts(query);
      if (request !== this.request) return;
      this.shifts.set(shifts);
      this.error.set('');
      this.ready.set(true);
    } catch (e) {
      if (request === this.request) this.error.set(errorMessage(e));
    }
  }

  protected setMode(mode: Mode) {
    if (mode === this.mode()) return;
    this.selected.set('');
    this.mode.set(mode);
  }

  protected showDay(day: string) {
    this.anchor.set(day);
    this.view.set('day');
  }

  protected create({ date, rowId }: Slot) {
    const bySite = this.mode() === 'site';
    this.show(null, {
      date, startTime: '08:00', endTime: '16:00', note: '',
      siteId: bySite ? this.selected() || rowId || '' : '',
      employeeId: bySite ? (this.selected() && rowId) || '' : rowId || this.selected(),
    });
  }

  protected open({ id, ...shift }: Shift) {
    this.show(id, shift);
  }

  private show(id: string | null, draft: Draft<Shift>) {
    this.formError.set('');
    this.editedId.set(id);
    this.draft.set(draft);
  }

  protected save = (draft: Draft<Shift>) => this.submit(() => this.api.saveShift(draft, this.editedId() ?? undefined));
  protected remove = (id: string) => this.submit(() => this.api.deleteShift(id));

  private async submit(action: () => Promise<unknown>) {
    this.busy.set(true);
    this.formError.set('');
    try {
      await action();
      this.draft.set(null);
      await this.load();
    } catch (e) {
      this.formError.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
