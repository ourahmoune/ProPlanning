import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { View, clipToDay, formatDate, hours, longDate, today, visibleDays } from '../core/dates';
import { Shift } from '../core/models';

export interface ScheduleRow {
  id: string;
  label: string;
  detail: string;
}
export interface Slot {
  date: string;
  rowId: string | null;
}

/** Affiche des créneaux par jour (frise 24 h), semaine (grille) ou mois (calendrier). */
@Component({
  selector: 'app-schedule',
  imports: [NgTemplateOutlet],
  templateUrl: './schedule.html',
  styleUrl: './schedule.scss',
})
export class Schedule {
  readonly view = input.required<View>();
  readonly anchor = input.required<string>();
  readonly shifts = input.required<Shift[]>();
  readonly rows = input.required<ScheduleRow[]>();
  readonly rowKey = input.required<'employeeId' | 'siteId'>();
  readonly label = input.required<(s: Shift) => string>();
  readonly color = input.required<(s: Shift) => string>();
  readonly editable = input(false);

  readonly add = output<Slot>();
  readonly edit = output<Shift>();
  readonly pickDay = output<string>();

  protected readonly days = computed(() => visibleDays(this.view(), this.anchor()));
  protected readonly ticks = [0, 4, 8, 12, 16, 20];
  protected readonly hours = hours;
  protected readonly longDate = longDate;

  private readonly byCell = computed(() => {
    const cells = new Map<string, Shift[]>();
    for (const s of this.shifts()) {
      for (const key of [s.date, `${s.date}|${s[this.rowKey()]}`]) {
        const list = cells.get(key);
        if (list) list.push(s);
        else cells.set(key, [s]);
      }
    }
    return cells;
  });

  protected cell = (day: string, rowId?: string) => this.byCell().get(rowId ? `${day}|${rowId}` : day) ?? [];
  protected isToday = (day: string) => day === today();
  protected inMonth = (day: string) => day.slice(0, 7) === this.anchor().slice(0, 7);
  protected weekday = (day: string) => formatDate(day, { weekday: 'short' });
  protected dayNumber = (day: string) => formatDate(day, { day: 'numeric' });

  /** Barres d'une ligne de la vue jour ; les créneaux simultanés sont empilés. */
  protected bars(rowId: string) {
    const lanes: number[] = [];
    return this.shifts()
      .filter((s) => s[this.rowKey()] === rowId)
      .map((shift) => ({ shift, span: clipToDay(shift, this.anchor()) }))
      .filter((b) => b.span !== null)
      .sort((a, b) => a.span![0] - b.span![0])
      .map(({ shift, span }) => {
        const [from, to] = span!;
        let lane = lanes.findIndex((end) => end <= from);
        if (lane < 0) lane = lanes.length;
        lanes[lane] = to;
        return { shift, lane, left: from / 14.4, width: (to - from) / 14.4 };
      });
  }

  protected laneCount = (bars: { lane: number }[]) => Math.max(1, ...bars.map((b) => b.lane + 1));
}
