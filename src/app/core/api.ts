import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  AuthResponse, Draft, Employee, EmployeeType, MailLogEntry, MailTemplate, Mission, MissionDraft,
  Registration, Shift, ShiftQuery, Site,
} from './models';

/** Seul point de contact avec le backend. Contrat décrit dans docs/api.md. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  login = (email: string, password: string) => this.post<AuthResponse>('/auth/login', { email, password });
  register = (data: Registration) => this.post<AuthResponse>('/auth/register', data);

  employees = () => this.get<Employee[]>('/employees');
  saveEmployee = (data: Draft<Employee>, id?: string) => this.save<Employee>('/employees', data, id);
  deleteEmployee = (id: string) => this.delete(`/employees/${id}`);

  employeeTypes = () => this.get<EmployeeType[]>('/employee-types');
  saveEmployeeType = (data: Draft<EmployeeType>, id?: string) => this.save<EmployeeType>('/employee-types', data, id);
  deleteEmployeeType = (id: string) => this.delete(`/employee-types/${id}`);

  sites = () => this.get<Site[]>('/sites');
  saveSite = (data: Draft<Site>, id?: string) => this.save<Site>('/sites', data, id);
  deleteSite = (id: string) => this.delete(`/sites/${id}`);

  shifts = (query: ShiftQuery) => this.get<Shift[]>('/shifts', { ...query });
  saveShift = (data: Draft<Shift>, id?: string) => this.save<Shift>('/shifts', data, id);
  deleteShift = (id: string) => this.delete(`/shifts/${id}`);

  missions = () => this.get<Mission[]>('/missions');
  createMission = (data: MissionDraft) => this.post<Mission>('/missions', data);
  respondToMission = (id: string, available: boolean) => this.post<Mission>(`/missions/${id}/response`, { available });
  confirmMission = (id: string, employeeIds: string[]) => this.post<Mission>(`/missions/${id}/confirm`, { employeeIds });
  closeMission = (id: string) => this.post<Mission>(`/missions/${id}/close`, {});

  mailTemplates = () => this.get<MailTemplate[]>('/mail-templates');
  saveMailTemplate = (t: MailTemplate) => firstValueFrom(this.http.put<MailTemplate>(this.url(`/mail-templates/${t.key}`), t));
  mailLog = () => this.get<MailLogEntry[]>('/mail-log');

  private url = (path: string) => environment.apiUrl + path;
  private get<T>(path: string, params: Record<string, string> = {}) {
    return firstValueFrom(this.http.get<T>(this.url(path), { params }));
  }
  private post<T>(path: string, body: unknown) {
    return firstValueFrom(this.http.post<T>(this.url(path), body));
  }
  private save<T>(path: string, body: unknown, id?: string) {
    return id ? firstValueFrom(this.http.put<T>(this.url(`${path}/${id}`), body)) : this.post<T>(path, body);
  }
  private delete(path: string) {
    return firstValueFrom(this.http.delete<void>(this.url(path)));
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (typeof e.error?.message === 'string') return e.error.message;
    if (e.status === 0) return 'Serveur injoignable. Vérifiez votre connexion puis réessayez.';
  }
  return 'Une erreur est survenue. Réessayez.';
}
