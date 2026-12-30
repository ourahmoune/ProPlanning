import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { environment } from '../../environments/environment';
import { Api, errorMessage } from '../core/api';
import { MAIL_VARIABLES, renderMail } from '../core/mail';
import { MailLogEntry, MailTemplate, MailTemplateKey } from '../core/models';

@Component({
  selector: 'app-mails',
  imports: [FormsModule, DatePipe],
  template: `
    <div class="page-head"><h1>E-mails aux salariés</h1></div>
    <div class="filters">
      <div class="segmented" role="group" aria-label="Modèle">
        @for (t of tabs; track t.key) {
          <button type="button" [attr.aria-pressed]="key() === t.key" (click)="select(t.key)">{{ t.label }}</button>
        }
      </div>
    </div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    @if (current(); as t) {
      <div class="split even">
        <form #f="ngForm" (ngSubmit)="f.valid && save(t)">
          <label class="check">
            <input type="checkbox" name="enabled" [ngModel]="t.enabled" (ngModelChange)="patch({ enabled: $event })" /> Envoyer cet e-mail automatiquement
          </label>
          <label>Objet <input name="subject" required [ngModel]="t.subject" (ngModelChange)="patch({ subject: $event })" /></label>
          <label>Message <textarea #body name="body" rows="13" required [ngModel]="t.body" (ngModelChange)="patch({ body: $event })"></textarea></label>
          <fieldset>
            <legend>Insérer une information dans le message</legend>
            @for (v of variables; track v.name) {
              <button type="button" class="tag" (click)="insert(body, v.name)">{{ v.name }}</button>
            }
          </fieldset>
          <div class="actions">
            <button class="primary" [disabled]="busy() || f.invalid">Enregistrer le modèle</button>
            @if (saved()) { <span role="status">Modèle enregistré.</span> }
          </div>
        </form>
        <section class="panel">
          <h2>Aperçu</h2>
          <p><strong>{{ preview().subject }}</strong></p>
          <p class="mail">{{ preview().body }}</p>
        </section>
      </div>
    }

    <section class="log">
      <h2>Derniers envois</h2>
      @if (demo) { <p class="hint">Mode démonstration : ces e-mails sont générés mais pas réellement envoyés.</p> }
      @for (m of log(); track m.id) {
        <details>
          <summary>{{ m.sentAt | date: 'dd/MM/yyyy HH:mm' }} · {{ m.to }} · {{ m.subject }}</summary>
          <p class="mail">{{ m.body }}</p>
        </details>
      } @empty { <p class="hint">Aucun e-mail pour le moment.</p> }
    </section>
  `,
})
export class MailsPage {
  private readonly api = inject(Api);
  protected readonly demo = !!environment.demo;
  protected readonly variables = MAIL_VARIABLES;
  protected readonly tabs: { key: MailTemplateKey; label: string }[] = [
    { key: 'PLANNING_CHANGE', label: 'Changement de planning' }, { key: 'MISSION_PROPOSAL', label: 'Proposition de mission' },
  ];
  protected readonly key = signal<MailTemplateKey>('PLANNING_CHANGE');
  protected readonly templates = signal<MailTemplate[]>([]);
  protected readonly log = signal<MailLogEntry[]>([]);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly saved = signal(false);

  protected readonly current = computed(() => this.templates().find((t) => t.key === this.key()));
  protected readonly preview = computed(() => {
    const values: Record<string, string> = Object.fromEntries(MAIL_VARIABLES.map((v) => [v.name, v.example]));
    if (this.key() === 'MISSION_PROPOSAL') values['changement'] = 'Proposition';
    const t = this.current();
    return { subject: renderMail(t?.subject ?? '', values), body: renderMail(t?.body ?? '', values) };
  });

  constructor() {
    Promise.all([this.api.mailTemplates(), this.api.mailLog()]).then(
      ([templates, log]) => {
        this.templates.set(templates);
        this.log.set(log);
      },
      (e) => this.error.set(errorMessage(e)),
    );
  }

  protected select(key: MailTemplateKey) {
    this.saved.set(false);
    this.key.set(key);
  }

  protected patch(change: Partial<MailTemplate>) {
    this.saved.set(false);
    this.templates.update((all) => all.map((t) => (t.key === this.key() ? { ...t, ...change } : t)));
  }

  protected insert(area: HTMLTextAreaElement, name: string) {
    area.setRangeText(`{{${name}}}`, area.selectionStart, area.selectionEnd, 'end');
    this.patch({ body: area.value });
    area.focus();
  }

  protected async save(template: MailTemplate) {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.saveMailTemplate(template);
      this.saved.set(true);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
