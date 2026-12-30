import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { environment } from '../../environments/environment';
import { Api, errorMessage } from '../core/api';
import { Session } from '../core/session';

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="auth">
      <p class="brand">ProPlanning</p>
      <h1>Créer un compte entreprise</h1>
      <form #f="ngForm" (ngSubmit)="f.valid && submit()">
        <label>Entreprise <input name="company" autocomplete="organization" required [(ngModel)]="form.companyName" /></label>
        <div class="pair">
          <label>Prénom <input name="first" autocomplete="given-name" required [(ngModel)]="form.firstName" /></label>
          <label>Nom <input name="last" autocomplete="family-name" required [(ngModel)]="form.lastName" /></label>
        </div>
        <label>E-mail <input type="email" name="email" autocomplete="username" required [(ngModel)]="form.email" /></label>
        <label>Mot de passe (8 caractères minimum)
          <input type="password" name="password" autocomplete="new-password" required minlength="8" [(ngModel)]="form.password" />
        </label>
        @if (demo) { <p class="hint">Mode démonstration : n’utilisez pas un vrai mot de passe, il est gardé en clair dans ce navigateur.</p> }
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <button class="primary" [disabled]="busy() || f.invalid">Créer le compte</button>
      </form>
      <p>Déjà inscrit ? <a routerLink="/connexion">Se connecter</a></p>
    </main>
  `,
})
export class RegisterPage {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  protected readonly demo = !!environment.demo;
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected form = { companyName: '', firstName: '', lastName: '', email: '', password: '' };

  protected async submit() {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.session.open(await this.api.register(this.form));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
