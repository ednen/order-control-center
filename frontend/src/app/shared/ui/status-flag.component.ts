import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { OrderStatus } from '../../core/models/order.model';

/** The remarks column of the board. Colour is the signal; the word carries it. */
@Component({
  selector: 'occ-status-flag',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="flag" [attr.data-status]="status()">{{ label() }}</span>`,
  styles: [
    `
      @use 'abstracts/tokens' as *;
      @use 'abstracts/mixins' as *;

      .flag {
        @include eyebrow;
        display: inline-block;
        padding: s(1) s(2);
        border: 1px solid currentColor;
        border-radius: $radius;
        white-space: nowrap;
      }

      .flag[data-status='PENDING'] { color: c('signal-hold'); }
      .flag[data-status='PAID'],
      .flag[data-status='FULFILLED'] { color: c('signal-cleared'); }
      .flag[data-status='FAILED'] {
        color: #fff;
        background: c('signal-alert');
        border-color: c('signal-alert');
      }
    `,
  ],
})
export class StatusFlagComponent {
  readonly status = input.required<OrderStatus>();

  protected label(): string {
    // operator vocabulary, not database vocabulary
    switch (this.status()) {
      case 'PENDING': return 'Awaiting payment';
      case 'PAID': return 'Cleared';
      case 'FULFILLED': return 'Shipped';
      case 'FAILED': return 'Needs action';
    }
  }
}
