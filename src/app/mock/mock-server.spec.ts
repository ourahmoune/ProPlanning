import { addDays, today } from '../core/dates';
import { AuthResponse, Mission } from '../core/models';
import { MockServer } from './mock-server';

describe('MockServer', () => {
  let server: MockServer;
  const manager = 'mock.u0';
  const camille = 'mock.u-e1';
  const sarah = 'mock.u-e3';
  const date = addDays(today(), 40);
  const call = <T = any>(token: string | null, method: string, path: string, body: unknown = {}, query = {}) =>
    server.handle(method, path, query, body, token) as T;
  const shift = (over = {}) => ({ employeeId: 'e1', siteId: 's1', date, startTime: '08:00', endTime: '16:00', note: '', ...over });
  const mission = (over = {}) =>
    call<Mission>(manager, 'POST', '/missions', { siteId: 's1', date, startTime: '08:00', endTime: '12:00', note: '', slots: 1, employeeIds: ['e1', 'e3'], ...over });

  beforeEach(() => (server = new MockServer()));

  it('refuse deux créneaux qui se chevauchent et envoie un e-mail par changement', () => {
    const saved = call(manager, 'POST', '/shifts', shift());
    expect(() => call(manager, 'POST', '/shifts', shift({ siteId: 's2', startTime: '15:00', endTime: '18:00' }))).toThrow(/travaille déjà/);
    call(manager, 'PUT', `/shifts/${saved.id}`, shift({ employeeId: 'e2' }));
    call(manager, 'DELETE', `/shifts/${saved.id}`);
    expect(server.db.mails.map((m) => [m.to, /(Ajout|Suppression)/.exec(m.body)![0]])).toEqual([
      ['camille@demo.fr', 'Ajout'], ['camille@demo.fr', 'Suppression'], ['yanis@demo.fr', 'Ajout'], ['yanis@demo.fr', 'Suppression'],
    ]);
  });

  it('n’envoie rien si le modèle est désactivé', () => {
    call(manager, 'PUT', '/mail-templates/PLANNING_CHANGE', { enabled: false, subject: 'a', body: 'b' });
    call(manager, 'POST', '/shifts', shift());
    expect(server.db.mails).toEqual([]);
  });

  it('place la mission au planning seulement après confirmation du responsable', () => {
    const m = mission();
    const mine = () => call(camille, 'GET', '/shifts', {}, { from: date, to: date });
    expect(() => call(manager, 'POST', `/missions/${m.id}/confirm`, { employeeIds: ['e1'] })).toThrow(/disponibles/);
    call(camille, 'POST', `/missions/${m.id}/response`, { available: true });
    call(sarah, 'POST', `/missions/${m.id}/response`, { available: true });
    expect(mine()).toEqual([]);
    expect(() => call(manager, 'POST', `/missions/${m.id}/confirm`, { employeeIds: ['e1', 'e3'] })).toThrow(/reste/);
    const done = call<Mission>(manager, 'POST', `/missions/${m.id}/confirm`, { employeeIds: ['e1'] });
    expect(done.status).toBe('FILLED');
    expect(done.proposals.map((p) => p.status)).toEqual(['CONFIRMED', 'NOT_RETAINED']);
    expect(mine().length).toBe(1);
    expect(() => call(sarah, 'POST', `/missions/${m.id}/response`, { available: true })).toThrow(/terminée/);
  });

  it('refuse de confirmer un salarié déjà occupé', () => {
    const m = mission();
    call(camille, 'POST', `/missions/${m.id}/response`, { available: true });
    call(manager, 'POST', '/shifts', shift());
    expect(() => call(manager, 'POST', `/missions/${m.id}/confirm`, { employeeIds: ['e1'] })).toThrow(/travaille déjà/);
  });

  it('limite un salarié à ses propres données', () => {
    const shifts = call(camille, 'GET', '/shifts', {}, { from: '2000-01-01', to: '2100-01-01', employeeId: 'e2' });
    expect(new Set(shifts.map((s: { employeeId: string }) => s.employeeId))).toEqual(new Set(['e1']));
    expect(call<Mission[]>(camille, 'GET', '/missions')[0].proposals.map((p) => p.employeeId)).toEqual(['e1']);
    expect(() => call(camille, 'POST', '/shifts', shift())).toThrow(/réservée/);
  });

  it('isole les entreprises', () => {
    const { token } = call<AuthResponse>(null, 'POST', '/auth/register', {
      companyName: 'Autre', firstName: 'A', lastName: 'B', email: 'a@b.fr', password: 'motdepasse',
    });
    expect(call(token, 'GET', '/employees')).toEqual([]);
    expect(() => call(token, 'POST', '/shifts', shift())).toThrow(/introuvable/);
    expect(() => call(token, 'DELETE', '/employees/e1')).toThrow(/introuvable/);
  });

  it('retire l’accès et le planning futur d’un salarié supprimé', () => {
    call(manager, 'POST', '/shifts', shift());
    call(manager, 'DELETE', '/employees/e1');
    expect(() => call(camille, 'GET', '/shifts')).toThrow(/Session/);
    expect(server.db.shifts.some((s) => s.employeeId === 'e1' && s.date >= today())).toBe(false);
    expect(() => call(manager, 'DELETE', '/employee-types/t1')).toThrow(/encore attribué/);
  });
});
