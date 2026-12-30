import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { Directory } from '../core/directory';
import { Draft, Site } from '../core/models';
import { Modal } from '../ui/modal';

@Component({
  selector: 'app-sites',
  imports: [FormsModule, Modal],
  template: `
    <div class="page-head">
      <h1>Sites</h1>
      <button class="primary" type="button" (click)="open()">Ajouter un site</button>
    </div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    <ul class="list">
      @for (s of dir.sites(); track s.id) {
        <li>
          <span class="dot" [style.background]="s.color"></span>
          <div class="grow"><strong>{{ s.name }}</strong><small>{{ s.address }}</small></div>
          <button type="button" [attr.aria-label]="'Modifier ' + s.name" (click)="open(s)">Modifier</button>
          <button type="button" class="danger" [attr.aria-label]="'Supprimer ' + s.name" (click)="ask(s)">Supprimer</button>
        </li>
      } @empty { <li class="empty">{{ loaded() ? 'Aucun site pour le moment.' : 'Chargement…' }}</li> }
    </ul>

    @if (draft(); as d) {
      <app-modal [heading]="editedId() ? 'Modifier le site' : 'Ajouter un site'" (closed)="draft.set(null)">
        <form #f="ngForm" (ngSubmit)="f.valid && save(d)">
          <label>Nom <input name="name" required [(ngModel)]="d.name" /></label>
          <label>Adresse (facultatif) <input name="address" [(ngModel)]="d.address" /></label>
          <label>Couleur dans le planning <input type="color" name="color" [(ngModel)]="d.color" /></label>
          @if (formError()) { <p class="error" role="alert">{{ formError() }}</p> }
          <div class="actions">
            <span class="spacer"></span>
            <button type="button" (click)="draft.set(null)">Annuler</button>
            <button class="primary" [disabled]="busy() || f.invalid">Enregistrer</button>
          </div>
        </form>
      </app-modal>
    }
    @if (removing(); as s) {
      <app-modal heading="Supprimer ce site ?" (closed)="removing.set(null)">
        <p>{{ s.name }} ne pourra plus être utilisé. Son historique reste visible dans le planning.</p>
        @if (formError()) { <p class="error" role="alert">{{ formError() }}</p> }
        <div class="actions">
          <span class="spacer"></span>
          <button type="button" (click)="removing.set(null)">Annuler</button>
          <button type="button" class="danger" [disabled]="busy()" (click)="remove(s.id)">Supprimer</button>
        </div>
      </app-modal>
    }
  `,
})
export class SitesPage {
  private readonly api = inject(Api);
  protected readonly dir = inject(Directory);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly draft = signal<Draft<Site> | null>(null);
  protected readonly editedId = signal<string | null>(null);
  protected readonly removing = signal<Site | null>(null);
  protected readonly formError = signal('');
  protected readonly busy = signal(false);

  constructor() {
    this.dir.load().then(() => this.loaded.set(true), (e) => this.error.set(errorMessage(e)));
  }

  protected open(site?: Site) {
    this.formError.set('');
    this.editedId.set(site?.id ?? null);
    const { name = '', address = '', color = '#0f766e' } = site ?? {};
    this.draft.set({ name, address, color });
  }

  protected ask(site: Site) {
    this.formError.set('');
    this.removing.set(site);
  }

  protected save = (draft: Draft<Site>) => this.submit(() => this.api.saveSite(draft, this.editedId() ?? undefined));
  protected remove = (id: string) => this.submit(() => this.api.deleteSite(id));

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
}
