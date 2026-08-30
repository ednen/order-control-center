import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';

import { Order, OrderEvent } from '../models/order.model';
import { OrderStreamService } from './order-stream.service';
import { BACKOFF_POLICY, SseConnectionError, SseMessage, SSE_CONNECT } from './sse-client';

/**
 * Reconnection is the one behaviour that is genuinely hard to verify by hand:
 * it only happens when the network fails, and it is defined by *timing*.
 * Marble tests let us assert the timing exactly, in milliseconds, without a
 * server and without a flaky `setTimeout` in the test.
 */
describe('OrderStreamService', () => {
  let scheduler: TestScheduler;
  let attempts: Array<Observable<SseMessage>>;
  let resumeTokens: Array<string | null>;

  const order = (id: string): Order => ({
    id,
    reference: `AM-${id}`,
    customer: 'K. Yilmaz',
    warehouse: 'IZM-1',
    totalMinor: 24_900,
    currency: 'EUR',
    status: 'PENDING',
    updatedAt: '2026-08-30T09:00:00Z',
  });

  const frame = (seq: number, id: string): SseMessage => ({
    id: String(seq),
    data: JSON.stringify({ kind: 'placed', seq, order: order(id) } satisfies OrderEvent),
  });

  beforeEach(() => {
    attempts = [];
    resumeTokens = [];
    scheduler = new TestScheduler((actual, expected) => expect(actual).toEqual(expected));

    TestBed.configureTestingModule({
      providers: [
        {
          provide: SSE_CONNECT,
          useValue: (_url: string, lastEventId: string | null) => {
            resumeTokens.push(lastEventId);
            const next = attempts.shift();
            if (!next) throw new Error('More connection attempts than the test provided');
            return next;
          },
        },
        {
          // jitter pinned to 1 so the delay is exactly the exponential value
          provide: BACKOFF_POLICY,
          useValue: { initialDelayMs: 1_000, maxDelayMs: 30_000, jitter: () => 1 },
        },
      ],
    });
  });

  it('reconnects one second after the first drop', () => {
    scheduler.run(({ cold, expectObservable }) => {
      attempts = [
        cold('a 9ms #', { a: frame(0, 'o1') }, new SseConnectionError()),
        cold('b', { b: frame(1, 'o2') }),
      ];
      const service = TestBed.inject(OrderStreamService);

      // drop at 10ms, backoff 1000ms, so the replacement frame lands at 1010ms
      expectObservable(service.events$).toBe('a 1009ms b', {
        a: jasmine.objectContaining({ seq: 0 }),
        b: jasmine.objectContaining({ seq: 1 }),
      });
    });
  });

  it('doubles the delay on each consecutive failure', () => {
    scheduler.run(({ cold, expectObservable }) => {
      attempts = [
        cold('#', {}, new SseConnectionError()),        // fails at 0ms
        cold('#', {}, new SseConnectionError()),        // retried at 1000ms
        cold('a', { a: frame(0, 'o1') }),               // retried at 3000ms
      ];
      const service = TestBed.inject(OrderStreamService);

      expectObservable(service.events$).toBe('2999ms a', {
        a: jasmine.objectContaining({ seq: 0 }),
      });
    });
  });

  it('resumes from the last sequence it saw, so nothing is silently lost', () => {
    scheduler.run(({ cold, expectObservable }) => {
      attempts = [
        cold('a 9ms #', { a: frame(7, 'o1') }, new SseConnectionError()),
        cold('b', { b: frame(8, 'o2') }),
      ];
      const service = TestBed.inject(OrderStreamService);
      expectObservable(service.events$).toBe('a 1009ms b', {
        a: jasmine.objectContaining({ seq: 7 }),
        b: jasmine.objectContaining({ seq: 8 }),
      });
    });

    // first attempt is a fresh connection, second asks the server to replay
    expect(resumeTokens).toEqual([null, '7']);
  });

  it('drops events the server replays that were already applied', () => {
    scheduler.run(({ cold, expectObservable }) => {
      attempts = [
        cold('ab 9ms #', { a: frame(0, 'o1'), b: frame(1, 'o2') }, new SseConnectionError()),
        // replay overlaps: seq 1 was already applied, only seq 2 is new
        cold('cd', { c: frame(1, 'o2'), d: frame(2, 'o3') }),
      ];
      const service = TestBed.inject(OrderStreamService);

      expectObservable(service.events$).toBe('ab 1009ms -d', {
        a: jasmine.objectContaining({ seq: 0 }),
        b: jasmine.objectContaining({ seq: 1 }),
        d: jasmine.objectContaining({ seq: 2 }),
      });
    });
  });

  it('opens one connection no matter how many components are watching', () => {
    scheduler.run(({ cold, expectObservable }) => {
      attempts = [cold('a', { a: frame(0, 'o1') })];
      const service = TestBed.inject(OrderStreamService);

      expectObservable(service.events$).toBe('a', { a: jasmine.objectContaining({ seq: 0 }) });
      expectObservable(service.orders$).toBe('a', { a: [jasmine.objectContaining({ id: 'o1' })] });
    });

    expect(resumeTokens.length).toBe(1);
  });

  it('skips a malformed frame instead of tearing down the board', () => {
    scheduler.run(({ cold, expectObservable }) => {
      attempts = [cold('ab', { a: { id: '0', data: 'not json' }, b: frame(1, 'o2') })];
      const service = TestBed.inject(OrderStreamService);

      expectObservable(service.events$).toBe('-b', { b: jasmine.objectContaining({ seq: 1 }) });
    });
  });
});
