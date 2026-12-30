export type Role = 'MANAGER' | 'EMPLOYEE';

export interface User {
  id: string;
  role: Role;
  firstName: string;
  lastName: string;
  email: string;
  companyName: string;
  /** Renseigné uniquement pour un compte salarié. */
  employeeId: string | null;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Registration {
  companyName: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface EmployeeType {
  id: string;
  name: string;
}

export interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  typeId: string;
  archived: boolean;
}

export interface Site {
  id: string;
  name: string;
  address: string;
  color: string;
  archived: boolean;
}

/** Créneau horaire. Si endTime <= startTime, il se termine le lendemain. */
export interface TimeSlot {
  /** AAAA-MM-JJ */
  date: string;
  /** HH:mm */
  startTime: string;
  /** HH:mm */
  endTime: string;
}

export interface Shift extends TimeSlot {
  id: string;
  employeeId: string;
  siteId: string;
  note: string;
}

export type ProposalStatus = 'PENDING' | 'AVAILABLE' | 'UNAVAILABLE' | 'CONFIRMED' | 'NOT_RETAINED';
export type MissionStatus = 'OPEN' | 'FILLED' | 'CLOSED';

export interface Proposal {
  employeeId: string;
  status: ProposalStatus;
}

export interface Mission extends TimeSlot {
  id: string;
  siteId: string;
  note: string;
  slots: number;
  status: MissionStatus;
  /** Un salarié ne reçoit que sa propre proposition. */
  proposals: Proposal[];
}

export interface MissionDraft extends TimeSlot {
  siteId: string;
  note: string;
  slots: number;
  employeeIds: string[];
}

export type MailTemplateKey = 'PLANNING_CHANGE' | 'MISSION_PROPOSAL';

export interface MailTemplate {
  key: MailTemplateKey;
  enabled: boolean;
  subject: string;
  body: string;
}

export interface MailLogEntry {
  id: string;
  sentAt: string;
  to: string;
  subject: string;
  body: string;
}

export interface ShiftQuery {
  from: string;
  to: string;
  employeeId?: string;
  siteId?: string;
}

/** Ce qu'on envoie pour créer ou modifier une ressource. */
export type Draft<T> = Omit<T, 'id' | 'archived'>;
