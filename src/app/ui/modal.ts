import { Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';

@Component({
  selector: 'app-modal',
  template: `
    <dialog #dialog [attr.aria-label]="heading()" (cancel)="$event.preventDefault(); closed.emit()">
      <h2>{{ heading() }}</h2>
      <ng-content />
    </dialog>
  `,
})
export class Modal {
  readonly heading = input.required<string>();
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }
}
