import { Component, computed, input, model } from '@angular/core';
import { View, periodLabel, step, today } from '../core/dates';

@Component({
  selector: 'app-period-nav',
  template: `
    <div class="segmented" role="group" aria-label="Affichage">
      @for (v of views; track v.id) {
        <button type="button" [attr.aria-pressed]="view() === v.id" (click)="view.set(v.id)">{{ v.label }}</button>
      }
    </div>
    <div class="period">
      <button type="button" aria-label="Période précédente" (click)="move(-1)">‹</button>
      <button type="button" (click)="anchor.set(now())">Aujourd’hui</button>
      <button type="button" aria-label="Période suivante" (click)="move(1)">›</button>
      <h2 aria-live="polite">{{ label() }}</h2>
    </div>
  `,
})
export class PeriodNav {
  readonly view = model.required<View>();
  readonly anchor = model.required<string>();
  protected readonly now = today;
  protected readonly views = [
    { id: 'day', label: 'Jour' }, { id: 'week', label: 'Semaine' }, { id: 'month', label: 'Mois' },
  ] as const;
  protected readonly label = computed(() => periodLabel(this.view(), this.anchor()));

  protected move(direction: 1 | -1) {
    this.anchor.set(step(this.view(), this.anchor(), direction));
  }
}
