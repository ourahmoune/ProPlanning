import { Injectable, computed, inject, signal } from '@angular/core';
import { Api } from './api';
import { Employee, EmployeeType, Site } from './models';

/** Salariés, types et sites partagés par les pages. Les archivés servent à afficher l'historique. */
@Injectable({ providedIn: 'root' })
export class Directory {
  private readonly api = inject(Api);

  private readonly allEmployees = signal<Employee[]>([]);
  private readonly allSites = signal<Site[]>([]);
  readonly types = signal<EmployeeType[]>([]);

  readonly employees = computed(() => this.allEmployees().filter((e) => !e.archived));
  readonly sites = computed(() => this.allSites().filter((s) => !s.archived));

  async load() {
    const [employees, sites, types] = await Promise.all([
      this.api.employees(), this.api.sites(), this.api.employeeTypes(),
    ]);
    this.allEmployees.set(employees.sort((a, b) => a.lastName.localeCompare(b.lastName, 'fr')));
    this.allSites.set(sites.sort((a, b) => a.name.localeCompare(b.name, 'fr')));
    this.types.set(types.sort((a, b) => a.name.localeCompare(b.name, 'fr')));
  }

  async loadSites() {
    this.allSites.set(await this.api.sites());
  }

  site = (id: string) => this.allSites().find((s) => s.id === id);
  siteName = (id: string) => this.site(id)?.name ?? 'Site inconnu';
  siteColor = (id: string) => this.site(id)?.color ?? '#64748b';
  employee = (id: string) => this.allEmployees().find((e) => e.id === id);
  employeeName = (id: string) => {
    const e = this.employee(id);
    return e ? `${e.firstName} ${e.lastName}` : 'Salarié inconnu';
  };
  typeName = (id: string | undefined) => this.types().find((t) => t.id === id)?.name ?? '';
}
