import { Injectable, computed, signal } from '@angular/core';

/**
 * A counter, not a boolean. With a boolean, two overlapping requests mean the
 * first one to finish switches the indicator off while the second is still
 * running.
 */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly inFlight = signal(0);
  readonly isLoading = computed(() => this.inFlight() > 0);

  start(): void {
    this.inFlight.update((n) => n + 1);
  }

  stop(): void {
    this.inFlight.update((n) => Math.max(0, n - 1));
  }
}
