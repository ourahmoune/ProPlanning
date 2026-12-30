import { addDays, hours, longDate, overlaps, startOfWeek, today } from '../core/dates';
import { renderMail } from '../core/mail';
import {
  AuthResponse, Draft, Employee, EmployeeType, MailLogEntry, MailTemplate, MailTemplateKey, Mission,
  MissionDraft, Registration, Role, Shift, Site, TimeSlot,
} from '../core/models';

type Owned<T> = T & { companyId: string };
interface Account {
  id: string; companyId: string; role: Role; email: string; password: string;
  firstName: string; lastName: string; employeeId: string | null;
}
export interface MockDb {
  companies: { id: string; name: string }[];
  accounts: Account[];
  types: Owned<EmployeeType>[];
  employees: Owned<Employee>[];
  sites: Owned<Site>[];
  shifts: Owned<Shift>[];
  missions: Owned<Mission>[];
  templates: Owned<MailTemplate>[];
  mails: Owned<MailLogEntry>[];
}

export class MockError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const id = () => crypto.randomUUID();
const fail = (status: number, message: string): never => {
  throw new MockError(status, message);
};
const strip = <T extends { companyId: string }>({ companyId: _, ...rest }: T) => rest;

const defaultTemplates = (companyId: string): Owned<MailTemplate>[] => [
  {
    companyId, key: 'PLANNING_CHANGE', enabled: true,
    subject: 'Votre planning a changé : {{date}}',
    body: 'Bonjour {{prenom}},\n\n{{changement}} dans votre planning :\n\nSite : {{site}}\nDate : {{date}}\nHoraire : {{horaire}}\n\nConsultez votre planning complet sur ProPlanning.\n\n{{entreprise}}',
  },
  {
    companyId, key: 'MISSION_PROPOSAL', enabled: true,
    subject: 'Mission proposée le {{date}}',
    body: 'Bonjour {{prenom}},\n\nUne mission vous est proposée :\n\nSite : {{site}}\nDate : {{date}}\nHoraire : {{horaire}}\n\nIndiquez votre disponibilité sur ProPlanning.\n\n{{entreprise}}',
  },
];

/** Backend simulé : applique les mêmes règles que celles attendues du vrai (docs/api.md). */
export class MockServer {
  constructor(readonly db: MockDb = seed()) {}

  handle(method: string, path: string, query: Record<string, string>, body: any, token: string | null): unknown {
    const [resource, key, action] = path.split('/').filter(Boolean);
    if (resource === 'auth') return key === 'login' ? this.login(body) : this.register(body);

    const me = this.db.accounts.find((a) => 'mock.' + a.id === token) ?? fail(401, 'Session expirée.');
    const mine = <T extends { companyId: string }>(rows: T[]) => rows.filter((r) => r.companyId === me.companyId);

    if (me.role === 'EMPLOYEE') {
      if (method === 'GET' && resource === 'sites') return mine(this.db.sites).map(strip);
      if (method === 'GET' && resource === 'shifts') return this.listShifts(me, { ...query, employeeId: me.employeeId! });
      if (method === 'GET' && resource === 'missions') {
        return mine(this.db.missions).map((m) => this.missionFor(m, me)).filter((m) => m.proposals.length);
      }
      if (method === 'POST' && resource === 'missions' && action === 'response') return this.respond(me, key, body.available);
      return fail(403, 'Action réservée au responsable.');
    }

    switch (`${method} ${resource}${action ? '/' + action : ''}`) {
      case 'GET employees': return mine(this.db.employees).map(strip);
      case 'POST employees':
      case 'PUT employees': return this.saveEmployee(me, body, key);
      case 'DELETE employees': return this.archiveEmployee(me, key);

      case 'GET employee-types': return mine(this.db.types).map(strip);
      case 'POST employee-types':
      case 'PUT employee-types': return this.saveType(me, body, key);
      case 'DELETE employee-types': {
        const type = this.find(this.db.types, me, key);
        if (mine(this.db.employees).some((e) => e.typeId === key && !e.archived)) {
          fail(409, 'Ce type est encore attribué à des salariés.');
        }
        this.db.types = this.db.types.filter((t) => t !== type);
        return null;
      }

      case 'GET sites': return mine(this.db.sites).map(strip);
      case 'POST sites':
      case 'PUT sites': {
        const data = { name: this.text(body.name, 'Le nom'), address: body.address ?? '', color: body.color };
        return this.upsert(this.db.sites, me, key, data, { archived: false });
      }
      case 'DELETE sites': return this.archiveSite(me, key);

      case 'GET shifts': return this.listShifts(me, query);
      case 'POST shifts':
      case 'PUT shifts': return this.saveShift(me, body, key);
      case 'DELETE shifts': {
        const shift = this.find(this.db.shifts, me, key);
        this.db.shifts = this.db.shifts.filter((s) => s !== shift);
        this.mail(me, 'PLANNING_CHANGE', shift.employeeId, shift, 'Suppression');
        return null;
      }

      case 'GET missions': return mine(this.db.missions).map(strip);
      case 'POST missions': return this.createMission(me, body);
      case 'POST missions/confirm': return this.confirm(me, key, body.employeeIds);
      case 'POST missions/close': {
        const mission = this.openMission(me, key);
        this.finish(mission, 'CLOSED');
        return strip(mission);
      }

      case 'GET mail-templates': return mine(this.db.templates).map(strip);
      case 'PUT mail-templates': {
        const template = mine(this.db.templates).find((t) => t.key === key) ?? fail(404, 'Modèle introuvable.');
        Object.assign(template, {
          enabled: !!body.enabled, subject: this.text(body.subject, "L'objet"), body: this.text(body.body, 'Le message'),
        });
        return strip(template);
      }
      case 'GET mail-log': return mine(this.db.mails).slice(-50).reverse().map(strip);
    }
    return fail(404, 'Ressource introuvable.');
  }

  // --- Comptes

  private login({ email, password }: { email: string; password: string }): AuthResponse {
    const account = this.db.accounts.find((a) => a.email === this.email(email) && a.password === password);
    return this.auth(account ?? fail(401, 'E-mail ou mot de passe incorrect.'));
  }

  private register(data: Registration): AuthResponse {
    const email = this.email(data.email);
    this.freeEmail(email);
    const company = { id: id(), name: this.text(data.companyName, "Le nom de l'entreprise") };
    const account: Account = {
      id: id(), companyId: company.id, role: 'MANAGER', email, password: this.text(data.password, 'Le mot de passe'),
      firstName: this.text(data.firstName, 'Le prénom'), lastName: this.text(data.lastName, 'Le nom'), employeeId: null,
    };
    this.db.companies.push(company);
    this.db.accounts.push(account);
    this.db.templates.push(...defaultTemplates(company.id));
    return this.auth(account);
  }

  private auth(a: Account): AuthResponse {
    const { id, role, firstName, lastName, email, employeeId } = a;
    return { token: 'mock.' + id, user: { id, role, firstName, lastName, email, employeeId, companyName: this.company(a) } };
  }

  // --- Salariés, types, sites

  private saveEmployee(me: Account, body: Draft<Employee>, key?: string) {
    const email = this.email(body.email);
    const account = key ? this.db.accounts.find((a) => a.employeeId === key) : undefined;
    this.freeEmail(email, account?.id);
    this.find(this.db.types, me, body.typeId);
    const data = {
      firstName: this.text(body.firstName, 'Le prénom'), lastName: this.text(body.lastName, 'Le nom'),
      email, phone: body.phone ?? '', typeId: body.typeId,
    };
    const saved = this.upsert(this.db.employees, me, key, data, { archived: false });
    const identity = { firstName: data.firstName, lastName: data.lastName, email };
    if (account) Object.assign(account, identity);
    else {
      this.db.accounts.push({
        ...identity, id: id(), companyId: me.companyId, role: 'EMPLOYEE', password: 'demo', employeeId: saved.id,
      });
    }
    return saved;
  }

  private archiveEmployee(me: Account, key: string) {
    this.find(this.db.employees, me, key).archived = true;
    this.db.accounts = this.db.accounts.filter((a) => a.employeeId !== key);
    this.db.shifts = this.db.shifts.filter((s) => s.employeeId !== key || s.date < today());
    for (const m of this.db.missions) {
      if (m.status === 'OPEN') m.proposals = m.proposals.filter((p) => p.employeeId !== key || p.status === 'CONFIRMED');
    }
    return null;
  }

  private saveType(me: Account, body: Draft<EmployeeType>, key?: string) {
    const name = this.text(body.name, 'Le nom');
    const same = (t: Owned<EmployeeType>) => t.companyId === me.companyId && t.id !== key;
    if (this.db.types.some((t) => same(t) && t.name.toLowerCase() === name.toLowerCase())) fail(409, 'Ce type existe déjà.');
    return this.upsert(this.db.types, me, key, { name }, {});
  }

  private archiveSite(me: Account, key: string) {
    const site = this.find(this.db.sites, me, key);
    if (this.db.shifts.some((s) => s.siteId === key && s.date >= today())) {
      fail(409, 'Des créneaux sont encore prévus sur ce site. Supprimez-les ou déplacez-les d’abord.');
    }
    if (this.db.missions.some((m) => m.siteId === key && m.status === 'OPEN')) {
      fail(409, 'Une mission est encore ouverte sur ce site. Clôturez-la d’abord.');
    }
    site.archived = true;
    return null;
  }

  // --- Planning

  private listShifts(me: Account, q: Record<string, string>) {
    return this.db.shifts
      .filter((s) => s.companyId === me.companyId && s.date >= q['from'] && s.date <= q['to']
        && (!q['employeeId'] || s.employeeId === q['employeeId']) && (!q['siteId'] || s.siteId === q['siteId']))
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
      .map(strip);
  }

  private saveShift(me: Account, body: Draft<Shift>, key?: string) {
    const before = key ? { ...this.find(this.db.shifts, me, key) } : null;
    this.active(this.db.employees, me, body.employeeId);
    if (before?.siteId !== body.siteId) this.active(this.db.sites, me, body.siteId);
    const data = { ...this.slot(body), employeeId: body.employeeId, siteId: body.siteId, note: body.note ?? '' };
    this.checkFree(data.employeeId, data, key);
    const saved = this.upsert(this.db.shifts, me, key, data, {});
    if (!before) this.mail(me, 'PLANNING_CHANGE', saved.employeeId, saved, 'Ajout');
    else if (before.employeeId !== saved.employeeId) {
      this.mail(me, 'PLANNING_CHANGE', before.employeeId, before, 'Suppression');
      this.mail(me, 'PLANNING_CHANGE', saved.employeeId, saved, 'Ajout');
    } else this.mail(me, 'PLANNING_CHANGE', saved.employeeId, saved, 'Modification');
    return saved;
  }

  private checkFree(employeeId: string, slot: TimeSlot, ignoredId?: string) {
    const clash = this.db.shifts.find((s) => s.employeeId === employeeId && s.id !== ignoredId && overlaps(s, slot));
    if (clash) {
      const e = this.db.employees.find((x) => x.id === employeeId)!;
      const site = this.db.sites.find((s) => s.id === clash.siteId)?.name;
      fail(409, `${e.firstName} ${e.lastName} travaille déjà le ${longDate(clash.date)}, ${hours(clash)} (${site}).`);
    }
  }

  // --- Missions

  private createMission(me: Account, body: MissionDraft) {
    this.active(this.db.sites, me, body.siteId);
    const recipients = [...new Set(body.employeeIds)];
    recipients.forEach((e) => this.active(this.db.employees, me, e));
    if (!recipients.length) fail(400, 'Choisissez au moins un salarié.');
    if (!Number.isInteger(body.slots) || body.slots < 1) fail(400, 'Le nombre de postes doit être au moins 1.');
    if (body.date < today()) fail(400, 'La date de la mission est déjà passée.');
    const mission: Owned<Mission> = {
      ...this.slot(body), id: id(), companyId: me.companyId, siteId: body.siteId, note: body.note ?? '', slots: body.slots,
      status: 'OPEN', proposals: recipients.map((employeeId) => ({ employeeId, status: 'PENDING' })),
    };
    this.db.missions.push(mission);
    recipients.forEach((e) => this.mail(me, 'MISSION_PROPOSAL', e, mission, 'Proposition'));
    return strip(mission);
  }

  private respond(me: Account, key: string, available: boolean) {
    const mission = this.openMission(me, key);
    const proposal = mission.proposals.find((p) => p.employeeId === me.employeeId) ?? fail(404, 'Mission introuvable.');
    if (proposal.status === 'CONFIRMED') fail(409, 'Cette mission est déjà dans votre planning. Contactez votre responsable.');
    proposal.status = available ? 'AVAILABLE' : 'UNAVAILABLE';
    return this.missionFor(mission, me);
  }

  private confirm(me: Account, key: string, employeeIds: string[]) {
    const mission = this.openMission(me, key);
    this.active(this.db.sites, me, mission.siteId);
    const chosen = mission.proposals.filter((p) => employeeIds.includes(p.employeeId));
    if (!chosen.length || chosen.some((p) => p.status !== 'AVAILABLE')) fail(400, 'Choisissez des salariés disponibles.');
    const taken = mission.proposals.filter((p) => p.status === 'CONFIRMED').length;
    if (taken + chosen.length > mission.slots) fail(400, `Il ne reste que ${mission.slots - taken} poste(s) à pourvoir.`);
    chosen.forEach((p) => this.checkFree(p.employeeId, mission));

    for (const p of chosen) {
      p.status = 'CONFIRMED';
      const { date, startTime, endTime, siteId, note } = mission;
      this.db.shifts.push({ id: id(), companyId: me.companyId, employeeId: p.employeeId, siteId, date, startTime, endTime, note });
      this.mail(me, 'PLANNING_CHANGE', p.employeeId, mission, 'Ajout');
    }
    if (taken + chosen.length === mission.slots) this.finish(mission, 'FILLED');
    return strip(mission);
  }

  private finish(mission: Mission, status: 'FILLED' | 'CLOSED') {
    mission.status = status;
    for (const p of mission.proposals) {
      if (p.status === 'PENDING' || p.status === 'AVAILABLE') p.status = 'NOT_RETAINED';
    }
  }

  private openMission(me: Account, key: string) {
    const mission = this.find(this.db.missions, me, key);
    if (mission.status !== 'OPEN') fail(409, 'Cette mission est terminée.');
    return mission;
  }

  private missionFor(m: Owned<Mission>, me: Account): Mission {
    return { ...strip(m), proposals: m.proposals.filter((p) => p.employeeId === me.employeeId) };
  }

  // --- Outils

  private mail(me: Account, key: MailTemplateKey, employeeId: string, slot: TimeSlot & { siteId: string }, changement: string) {
    const template = this.db.templates.find((t) => t.companyId === me.companyId && t.key === key);
    const employee = this.db.employees.find((e) => e.id === employeeId);
    if (!template?.enabled || !employee || employee.archived) return;
    const values = {
      prenom: employee.firstName, nom: employee.lastName, entreprise: this.company(me), changement,
      site: this.db.sites.find((s) => s.id === slot.siteId)?.name ?? '', date: longDate(slot.date), horaire: hours(slot),
    };
    this.db.mails.push({
      id: id(), companyId: me.companyId, sentAt: new Date().toISOString(), to: employee.email,
      subject: renderMail(template.subject, values), body: renderMail(template.body, values),
    });
  }

  private company = (a: Account) => this.db.companies.find((c) => c.id === a.companyId)!.name;

  private find<T extends { id: string; companyId: string }>(rows: T[], me: Account, key: string): T {
    return rows.find((r) => r.id === key && r.companyId === me.companyId) ?? fail(404, 'Élément introuvable.');
  }

  private active<T extends { id: string; companyId: string; archived: boolean }>(rows: T[], me: Account, key: string) {
    if (this.find(rows, me, key).archived) fail(409, 'Cet élément a été supprimé.');
  }

  private upsert<T extends { id: string; companyId: string }>(
    rows: T[], me: Account, key: string | undefined, data: Partial<T>, initial: Partial<T>,
  ) {
    if (key) return strip(Object.assign(this.find(rows, me, key), data));
    const row = { ...initial, ...data, id: id(), companyId: me.companyId } as T;
    rows.push(row);
    return strip(row);
  }

  private slot({ date, startTime, endTime }: TimeSlot): TimeSlot {
    const time = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !time.test(startTime) || !time.test(endTime)) {
      fail(400, 'Renseignez une date, une heure de début et une heure de fin.');
    }
    if (startTime === endTime) fail(400, 'Le début et la fin doivent être différents.');
    return { date, startTime, endTime };
  }

  private text(value: string | undefined, label: string): string {
    return value?.trim() || fail(400, `${label} est obligatoire.`);
  }

  private email(value: string): string {
    const email = (value ?? '').trim().toLowerCase();
    return /^\S+@\S+\.\S+$/.test(email) ? email : fail(400, 'Adresse e-mail invalide.');
  }

  private freeEmail(email: string, ignoredAccount?: string) {
    if (this.db.accounts.some((a) => a.email === email && a.id !== ignoredAccount)) fail(409, 'Cette adresse e-mail est déjà utilisée.');
  }
}

export function seed(): MockDb {
  const companyId = 'demo';
  const row = <T extends object>(id: string, data: T) => ({ id, companyId, ...data });
  const employee = (key: string, firstName: string, lastName: string, typeId: string) =>
    row(key, { firstName, lastName, typeId, email: `${firstName.toLowerCase()}@demo.fr`, phone: '', archived: false });
  const employees = [
    employee('e1', 'Camille', 'Martin', 't1'), employee('e2', 'Yanis', 'Benali', 't1'),
    employee('e3', 'Sarah', 'Lopez', 't2'), employee('e4', 'Thomas', 'Girard', 't2'),
    employee('e5', 'Lina', 'Moreau', 't3'), employee('e6', 'Hugo', 'Petit', 't3'),
  ];
  const monday = startOfWeek(today());
  const plans: [string, string, string, string, number[]][] = [
    ['e1', 's1', '08:00', '16:00', [0, 1, 2, 3, 4]], ['e2', 's1', '14:00', '22:00', [0, 1, 3, 4]],
    ['e3', 's2', '09:00', '17:00', [0, 2, 3, 4]], ['e4', 's2', '10:00', '18:00', [1, 2, 4, 5]],
    ['e5', 's3', '22:00', '06:00', [0, 1, 2]], ['e6', 's3', '06:00', '14:00', [2, 3, 4, 5]],
  ];
  const shifts = [-7, 0, 7].flatMap((week) => plans.flatMap(([employeeId, siteId, startTime, endTime, days]) =>
    days.map((d) => row(`p${week}-${employeeId}-${d}`, {
      employeeId, siteId, startTime, endTime, date: addDays(monday, week + d), note: '',
    }))));
  return {
    companies: [{ id: companyId, name: 'Entreprise Démo' }],
    accounts: [
      { id: 'u0', companyId, role: 'MANAGER', email: 'responsable@demo.fr', password: 'demo', firstName: 'Alex', lastName: 'Durand', employeeId: null },
      ...employees.map((e): Account => ({
        id: 'u-' + e.id, companyId, role: 'EMPLOYEE', email: e.email, password: 'demo',
        firstName: e.firstName, lastName: e.lastName, employeeId: e.id,
      })),
    ],
    types: [row('t1', { name: 'Agent logistique' }), row('t2', { name: 'Hôte d’accueil' }), row('t3', { name: 'Agent de sécurité' })],
    employees,
    sites: [
      row('s1', { name: 'Entrepôt Nord', address: '12 rue des Docks, Lille', color: '#2563eb', archived: false }),
      row('s2', { name: 'Siège social', address: '4 place de la Bourse, Paris', color: '#b45309', archived: false }),
      row('s3', { name: 'Centre commercial', address: '80 avenue du Parc, Lyon', color: '#9333ea', archived: false }),
    ],
    shifts,
    missions: [row('m1', {
      siteId: 's2', date: addDays(monday, 13), startTime: '09:00', endTime: '13:00', note: 'Accueil salon professionnel',
      slots: 1, status: 'OPEN' as const,
      proposals: [{ employeeId: 'e1', status: 'PENDING' as const }, { employeeId: 'e3', status: 'AVAILABLE' as const }],
    })],
    templates: defaultTemplates(companyId),
    mails: [],
  };
}
