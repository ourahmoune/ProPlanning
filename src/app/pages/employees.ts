import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { Directory } from '../core/directory';
import { Draft, Employee, EmployeeType } from '../core/models';
import { Modal } from '../ui/modal';

@Component({
  selector: 'app-employees',
  imports: [FormsModule, Modal],
  template: `
    <div class="page-head">
      <h1>Salariés</h1>
      <button class="primary" type="button" [disabled]="!dir.types().length" (click)="open()">Ajouter un salarié</button>
    </div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    <div class="split">
      <section>
        <div class="filters">
          <input type="search" placeholder="Rechercher un salarié" aria-label="Rechercher un salarié"
            [ngModel]="search()" (ngModelChange)="search.set($event)" />
          <select aria-label="Filtrer par type" [ngModel]="typeFilter()" (ngModelChange)="typeFilter.set($event)">
            <option value="">Tous les types</option>
            @for (t of dir.types(); track t.id) { <option [value]="t.id">{{ t.name }}</option> }
          </select>
        </div>
        <ul class="list">
          @for (e of visible(); track e.id) {
            <li>
              <div class="grow"><strong>{{ e.firstName }} {{ e.lastName }}</strong><small>{{ e.email }}{{ e.phone ? ' · ' + e.phone : '' }}</small></div>
              <span class="tag">{{ dir.typeName(e.typeId) }}</span>
              <button type="button" [attr.aria-label]="'Modifier ' + e.firstName + ' ' + e.lastName" (click)="open(e)">Modifier</button>
              <button type="button" class="danger" [attr.aria-label]="'Supprimer ' + e.firstName + ' ' + e.lastName" (click)="removing.set(e)">Supprimer</button>
            </li>
          } @empty {
            <li class="empty">{{ !loaded() ? 'Chargement…' : dir.types().length ? 'Aucun salarié à afficher.' : 'Créez d’abord un type de salarié.' }}</li>
          }
        </ul>
      </section>

      <section class="panel">
        <h2>Types de salariés</h2>
        <ul class="list">
          @for (t of dir.types(); track t.id) {
            <li>
              <span class="grow">{{ t.name }}</span>
              <button type="button" [attr.aria-label]="'Renommer ' + t.name" (click)="editType(t)">Renommer</button>
              <button type="button" class="danger" [attr.aria-label]="'Supprimer ' + t.name" (click)="removeType(t.id)">Supprimer</button>
            </li>
          }
        </ul>
        <form (ngSubmit)="saveType()">
          <label>{{ typeId() ? 'Nouveau nom' : 'Nouveau type' }} <input name="type" required [(ngModel)]="typeName" /></label>
          @if (typeError()) { <p class="error" role="alert">{{ typeError() }}</p> }
          <div class="actions">
            <button [disabled]="!typeName.trim()">{{ typeId() ? 'Renommer' : 'Ajouter le type' }}</button>
            @if (typeId()) { <button type="button" (click)="editType()">Annuler</button> }
          </div>
        </form>
      </section>
    </div>

    @if (draft(); as d) {
      <app-modal [heading]="editedId() ? 'Modifier le salarié' : 'Ajouter un salarié'" (closed)="draft.set(null)">
        <form #f="ngForm" (ngSubmit)="f.valid && save(d)">
          <div class="pair">
            <label>Prénom <input name="first" required [(ngModel)]="d.firstName" /></label>
            <label>Nom <input name="last" required [(ngModel)]="d.lastName" /></label>
          </div>
          <label>E-mail <input type="email" name="email" required [(ngModel)]="d.email" /></label>
          <p class="hint">Cette adresse sert à se connecter et à recevoir les changements de planning.</p>
          <label>Téléphone (facultatif) <input type="tel" name="phone" [(ngModel)]="d.phone" /></label>
          <label>Type
            <select name="type" required [(ngModel)]="d.typeId">
              <option value="" disabled>Choisir…</option>
              @for (t of dir.types(); track t.id) { <option [value]="t.id">{{ t.name }}</option> }
            </select>
          </label>
          @if (formError()) { <p class="error" role="alert">{{ formError() }}</p> }
          <div class="actions">
            <span class="spacer"></span>
            <button type="button" (click)="draft.set(null)">Annuler</button>
            <button class="primary" [disabled]="busy() || f.invalid">Enregistrer</button>
          </div>
        </form>
      </app-modal>
    }

    @if (removing(); as e) {
      <app-modal heading="Supprimer ce salarié ?" (closed)="removing.set(null)">
        <p>{{ e.firstName }} {{ e.lastName }} perdra son accès, et ses créneaux à partir d’aujourd’hui seront supprimés. Ses créneaux passés restent visibles.</p>
        @if (formError()) { <p class="error" role="alert">{{ formError() }}</p> }
        <div class="actions">
          <span class="spacer"></span>
          <button type="button" (click)="removing.set(null)">Annuler</button>
          <button type="button" class="danger" [disabled]="busy()" (click)="remove(e.id)">Supprimer</button>
        </div>
      </app-modal>
    }
  `,
})
export class EmployeesPage {
  private readonly api = inject(Api);
  protected readonly dir = inject(Directory);

  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly search = signal('');
  protected readonly typeFilter = signal('');
  protected readonly visible = computed(() => {
    const text = this.search().trim().toLowerCase();
    return this.dir.employees().filter((e) =>
      (!this.typeFilter() || e.typeId === this.typeFilter()) && `${e.firstName} ${e.lastName} ${e.email}`.toLowerCase().includes(text));
  });

  protected readonly draft = signal<Draft<Employee> | null>(null);
  protected readonly editedId = signal<string | null>(null);
  protected readonly removing = signal<Employee | null>(null);
  protected readonly formError = signal('');
  protected readonly busy = signal(false);

  protected typeName = '';
  protected readonly typeId = signal<string | null>(null);
  protected readonly typeError = signal('');

  constructor() {
    this.dir.load().then(() => this.loaded.set(true), (e) => this.error.set(errorMessage(e)));
  }

  protected open(employee?: Employee) {
    this.formError.set('');
    this.editedId.set(employee?.id ?? null);
    const { firstName = '', lastName = '', email = '', phone = '', typeId = '' } = employee ?? {};
    this.draft.set({ firstName, lastName, email, phone, typeId });
  }

  protected save = (draft: Draft<Employee>) => this.submit(() => this.api.saveEmployee(draft, this.editedId() ?? undefined));
  protected remove = (id: string) => this.submit(() => this.api.deleteEmployee(id));

  private async submit(action: () => Promise<unknown>) {
    this.busy.set(true);
    this.formError.set('');
    try {
      await action();
      await this.dir.load();
      this.draft.set(null);
      this.removing.set(null);
    } catch (e) {
      this.formError.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected editType(type?: EmployeeType) {
    this.typeError.set('');
    this.typeId.set(type?.id ?? null);
    this.typeName = type?.name ?? '';
  }

  protected saveType = () => this.submitType(() => this.api.saveEmployeeType({ name: this.typeName }, this.typeId() ?? undefined));
  protected removeType = (id: string) => this.submitType(() => this.api.deleteEmployeeType(id));

  private async submitType(action: () => Promise<unknown>) {
    this.typeError.set('');
    try {
      await action();
      this.editType();
      await this.dir.load();
    } catch (e) {
      this.typeError.set(errorMessage(e));
    }
  }
}
