import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, Subject, defer, timer } from 'rxjs';
import { filter, map, retry, scan, share, shareReplay, tap } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ConnectionStatus, Order, OrderEvent, applyEvent } from '../models/order.model';
import { BACKOFF_POLICY, SSE_CONNECT, SseMessage } from './sse-client';

/**
 * The live order feed.
 *
 * Three problems this solves, and how:
 *
 *  1. The connection drops. `retry` resubscribes to the `defer`, which opens a
 *     fresh EventSource after an exponential backoff so a restarting backend
 *     does not get hammered by every open dashboard at once.
 *
 *  2. Events are missed while disconnected. Every event carries a sequence
 *     number; we remember the last one and hand it back on reconnect so the
 *     server replays the gap. That is why `defer` is required — it re-reads
 *     `lastEventId` on each attempt instead of capturing the original value.
 *
 *  3. The replay contains events we already applied. `seq` is monotonic, so
 *     anything at or below the high-water mark is dropped. Reducing the
 *     survivors into a Map keyed by id makes the fold idempotent regardless.
 */
@Injectable({ providedIn: 'root' })
export class OrderStreamService {
  private readonly connect = inject(SSE_CONNECT);
  private readonly backoff = inject(BACKOFF_POLICY);

  private readonly connectionStatus = new BehaviorSubject<ConnectionStatus>('idle');
  private lastEventId: string | null = null;
  private highWaterMark = -1;

  readonly status$: Observable<ConnectionStatus> = this.connectionStatus.asObservable();

  readonly events$: Observable<OrderEvent> = defer(() => {
    this.connectionStatus.next(this.lastEventId === null ? 'connecting' : 'reconnecting');
    return this.connect(environment.streamUrl, this.lastEventId);
  }).pipe(
    tap(() => {
      if (this.connectionStatus.value !== 'live') this.connectionStatus.next('live');
    }),
    map((message) => this.decode(message)),
    filter((event): event is OrderEvent => event !== null),
    filter((event) => event.seq > this.highWaterMark),
    tap((event) => {
      this.highWaterMark = event.seq;
      this.lastEventId = String(event.seq);
    }),
    retry({
      delay: (_error, attempt) => {
        this.connectionStatus.next('reconnecting');
        return timer(this.delayFor(attempt));
      },
    }),
    // One socket no matter how many components subscribe. `resetOnRefCountZero`
    // closes it when the last one leaves rather than leaking a connection.
    share({ connector: () => new Subject<OrderEvent>(), resetOnRefCountZero: true }),
  );

  /** Current orders, newest activity first. Late subscribers get the latest fold. */
  readonly orders$: Observable<readonly Order[]> = this.events$.pipe(
    scan(applyEvent, new Map<string, Order>() as ReadonlyMap<string, Order>),
    map((byId) =>
      [...byId.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  /** Full jitter capped exponential backoff: 1s, 2s, 4s … 30s. */
  private delayFor(attempt: number): number {
    const exponential = Math.min(
      this.backoff.initialDelayMs * 2 ** (attempt - 1),
      this.backoff.maxDelayMs,
    );
    return Math.round(exponential * (0.5 + 0.5 * this.backoff.jitter()));
  }

  /** A malformed frame should skip one row, not tear down the dashboard. */
  private decode(message: SseMessage): OrderEvent | null {
    try {
      return JSON.parse(message.data) as OrderEvent;
    } catch {
      return null;
    }
  }
}
