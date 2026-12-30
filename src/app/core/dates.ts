import { TimeSlot } from './models';

export type View = 'day' | 'week' | 'month';

// Les dates sont manipulées en texte AAAA-MM-JJ et calculées en UTC,
// pour ne jamais dépendre du fuseau ni des changements d'heure.
const DAY = 86_400_000;
const toMs = (iso: string) => Date.parse(iso + 'T00:00:00Z');
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function today(): string {
  const d = new Date();
  return toIso(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export const addDays = (iso: string, n: number) => toIso(toMs(iso) + n * DAY);

/** Lundi de la semaine. */
export function startOfWeek(iso: string): string {
  return addDays(iso, -((new Date(toMs(iso)).getUTCDay() + 6) % 7));
}

/** Même jour n mois plus tard, ramené au dernier jour si le mois est plus court. */
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return toIso(Date.UTC(y, m - 1 + n, Math.min(d, last)));
}

/** Jours affichés pour une vue ; le mois est complété en semaines entières. */
export function visibleDays(view: View, anchor: string): string[] {
  if (view === 'day') return [anchor];
  let from = startOfWeek(anchor);
  let count = 7;
  if (view === 'month') {
    const first = anchor.slice(0, 8) + '01';
    const last = addDays(addMonths(first, 1), -1);
    from = startOfWeek(first);
    count = (toMs(startOfWeek(last)) - toMs(from)) / DAY + 7;
  }
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

export function step(view: View, anchor: string, direction: 1 | -1): string {
  if (view === 'month') return addMonths(anchor, direction);
  return addDays(anchor, direction * (view === 'week' ? 7 : 1));
}

export function formatDate(iso: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' }).format(toMs(iso));
}

export const longDate = (iso: string) =>
  formatDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export function periodLabel(view: View, anchor: string): string {
  if (view === 'day') return longDate(anchor);
  if (view === 'month') return formatDate(anchor, { month: 'long', year: 'numeric' });
  const days = visibleDays('week', anchor);
  return `${formatDate(days[0], { day: 'numeric', month: 'short' })} – ${formatDate(days[6], { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

export const isOvernight = (s: TimeSlot) => minutes(s.endTime) <= minutes(s.startTime);

/** Début et fin en minutes absolues. */
export function interval(s: TimeSlot): [number, number] {
  const base = toMs(s.date) / 60_000;
  return [base + minutes(s.startTime), base + minutes(s.endTime) + (isOvernight(s) ? 1440 : 0)];
}

export function overlaps(a: TimeSlot, b: TimeSlot): boolean {
  const [a0, a1] = interval(a);
  const [b0, b1] = interval(b);
  return a0 < b1 && b0 < a1;
}

/** Partie du créneau visible un jour donné, en minutes depuis minuit ; null si aucune. */
export function clipToDay(s: TimeSlot, day: string): [number, number] | null {
  const base = toMs(day) / 60_000;
  const [a, b] = interval(s);
  const start = Math.max(a - base, 0);
  const end = Math.min(b - base, 1440);
  return start < end ? [start, end] : null;
}

export const hours = (s: TimeSlot) => `${s.startTime}–${s.endTime}${isOvernight(s) ? ' (+1 j)' : ''}`;

export const totalHours = (slots: TimeSlot[]) =>
  slots.reduce((sum, s) => sum + (interval(s)[1] - interval(s)[0]) / 60, 0);
