import { addMonths, clipToDay, hours, overlaps, startOfWeek, totalHours, visibleDays } from './dates';

const slot = (date: string, startTime: string, endTime: string) => ({ date, startTime, endTime });

describe('dates', () => {
  it('commence la semaine le lundi, même un dimanche', () => {
    expect(startOfWeek('2027-01-03')).toBe('2026-12-28');
    expect(startOfWeek('2026-12-28')).toBe('2026-12-28');
  });

  it('ramène au dernier jour quand le mois est plus court', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
  });

  it('complète le mois en semaines entières', () => {
    const days = visibleDays('month', '2027-01-20');
    expect(days.length).toBe(35);
    expect([days[0], days[34]]).toEqual(['2026-12-28', '2027-01-31']);
    expect(visibleDays('month', '2027-02-10').length).toBe(28);
  });

  it('gère les créneaux de nuit', () => {
    const night = slot('2027-01-04', '22:00', '06:00');
    expect(totalHours([night])).toBe(8);
    expect(hours(night)).toContain('+1 j');
    expect(clipToDay(night, '2027-01-04')).toEqual([1320, 1440]);
    expect(clipToDay(night, '2027-01-05')).toEqual([0, 360]);
    expect(overlaps(night, slot('2027-01-05', '05:00', '10:00'))).toBe(true);
    expect(overlaps(night, slot('2027-01-05', '06:00', '10:00'))).toBe(false);
  });
});
