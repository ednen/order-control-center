import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';

export interface SseMessage {
  readonly id: string | null;
  readonly data: string;
}

export class SseConnectionError extends Error {
  constructor(message = 'SSE connection dropped') {
    super(message);
    this.name = 'SseConnectionError';
  }
}

/**
 * A connection attempt. Returns a cold Observable: subscribing opens the
 * socket, unsubscribing closes it, an error terminates it so `retry` upstream
 * can decide when to try again.
 */
export type SseConnect = (url: string, lastEventId: string | null) => Observable<SseMessage>;

export const browserSseConnect: SseConnect = (url, lastEventId) =>
  new Observable<SseMessage>((subscriber) => {
    // The browser sends Last-Event-ID automatically on its own reconnects, but
    // we manage reconnection ourselves, so we pass it explicitly.
    const target = lastEventId
      ? `${url}?lastEventId=${encodeURIComponent(lastEventId)}`
      : url;
    const source = new EventSource(target);

    source.addEventListener('order', (event) => {
      const message = event as MessageEvent<string>;
      subscriber.next({ id: message.lastEventId || null, data: message.data });
    });

    source.onerror = () => subscriber.error(new SseConnectionError());

    return () => source.close();
  });

/**
 * Injected rather than constructed inline. This single seam is what lets the
 * reconnection logic be tested with marble diagrams instead of a real server.
 */
export const SSE_CONNECT = new InjectionToken<SseConnect>('SSE_CONNECT', {
  providedIn: 'root',
  factory: () => browserSseConnect,
});

export interface BackoffPolicy {
  readonly initialDelayMs: number;
  readonly maxDelayMs: number;
  /** Returns 0..1. Injected so tests can make backoff deterministic. */
  readonly jitter: () => number;
}

export const BACKOFF_POLICY = new InjectionToken<BackoffPolicy>('BACKOFF_POLICY', {
  providedIn: 'root',
  factory: () => ({ initialDelayMs: 1_000, maxDelayMs: 30_000, jitter: Math.random }),
});
