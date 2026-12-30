import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { environment } from '../../environments/environment';
import { Api, errorMessage } from '../core/api';
import { Session } from '../core/session';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="auth">
      <p class="brand">ProPlanning</p>
      <h1>Connexion</h1>
      <form (ngSubmit)="submit()">
        <label>E-mail <input type="email" name="email" autocomplete="username" required [(ngModel)]="form.email" /></label>
        <label>Mot de passe <input type="password" name="password" autocomplete="current-password" required [(ngModel)]="form.password" /></label>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <button class="primary" [disabled]="busy()">Se connecter</button>
      </form>
      <p>Vous gérez une entreprise ? <a routerLink="/inscription">Créer un compte</a></p>
      @if (demo; as d) {
        <section class="demo">
          <h2>Mode démonstration</h2>
          <p>Aucun serveur n’est branché : les données restent dans ce navigateur.</p>
          @for (a of d.accounts; track a.email) {
            <button type="button" (click)="use(a)">{{ a.label }}</button>
          }
          <button type="button" (click)="reset()">Réinitialiser les données</button>
          @if (wasReset()) { <p role="status">Données réinitialisées.</p> }
        </section>
      }
    </main>
  `,
})
export class LoginPage {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  protected readonly demo = environment.demo;
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly wasReset = signal(false);
  protected form = { email: '', password: '' };

  protected use(account: { email: string; password: string }) {
    this.form = { email: account.email, password: account.password };
    return this.submit();
  }

  protected reset() {
    this.demo?.reset();
    this.wasReset.set(true);
  }

  protected async submit() {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.session.open(await this.api.login(this.form.email, this.form.password));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
