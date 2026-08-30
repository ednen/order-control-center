import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { ConnectionStatus } from '../../core/models/order.model';

@Component({
  selector: 'occ-connection-lamp',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="lamp" [attr.data-state]="status()">
      <span class="lamp__dot" aria-hidden="true"></span>
      <span>{{ label() }}</span>
    </p>
  `,
  styles: [
    `
      @use 'abstracts/tokens' as *;
      @use 'abstracts/mixins' as *;

      .lamp {
        @include eyebrow;
        display: flex;
        align-items: center;
        gap: s(2);
        color: c('board-dim');
      }

      .lamp__dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: currentColor;
      }

      .lamp[data-state='live'] { color: c('signal-live'); }
      .lamp[data-state='reconnecting'] { color: c('signal-hold'); }

      @include motion-safe {
        .lamp[data-state='reconnecting'] .lamp__dot {
          animation: pulse 1.1s ease-in-out infinite;
        }
      }

      @keyframes pulse {
        50% { opacity: 0.25; }
      }
    `,
  ],
})
export class ConnectionLampComponent {
  readonly status = input.required<ConnectionStatus>();

  protected label(): string {
    switch (this.status()) {
      case 'idle': return 'Not connected';
      case 'connecting': return 'Connecting';
      case 'live': return 'Live';
      case 'reconnecting': return 'Reconnecting';
    }
  }
}
