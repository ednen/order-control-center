import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { LoadingService } from './core/services/loading.service';

@Component({
  selector: 'occ-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet],
  template: `
    <div class="shell">
      <header class="masthead">
        <h1>Order Control Center</h1>
        <p class="masthead__sub">İzmir fulfilment · live feed</p>
      </header>

      @if (loading.isLoading()) {
        <div class="progress" role="status" aria-label="Loading"></div>
      }

      <main><router-outlet /></main>
    </div>
  `,
  styles: [
    `
      @use 'abstracts/tokens' as *;
      @use 'abstracts/mixins' as *;

      .shell {
        max-width: 1180px;
        margin: 0 auto;
        padding: s(7) s(5) s(8);
      }

      .masthead {
        display: flex;
        align-items: baseline;
        gap: s(4);
        flex-wrap: wrap;
        padding-bottom: s(4);
        margin-bottom: s(5);
        border-bottom: $rule;
      }

      .masthead__sub {
        @include eyebrow;
        color: c('ink-muted');
      }

      .progress {
        height: 2px;
        margin-bottom: s(4);
        background: c('signal-live');

        @include motion-safe {
          animation: sweep 900ms linear infinite;
          transform-origin: left center;
        }
      }

      @keyframes sweep {
        0% { transform: scaleX(0); }
        100% { transform: scaleX(1); }
      }
    `,
  ],
})
export class AppComponent {
  protected readonly loading = inject(LoadingService);
}
