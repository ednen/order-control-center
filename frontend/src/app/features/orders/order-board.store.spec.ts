import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';

import { OrderApiService, OrderQuery } from '../../core/api/order-api.service';
import { Order } from '../../core/models/order.model';
import { OrderBoardStore } from './order-board.store';

describe('OrderBoardStore', () => {
  let scheduler: TestScheduler;
  let queries: OrderQuery[];
  let api: jasmine.SpyObj<OrderApiService>;

  const result = (reference: string): Order => ({
    id: reference,
    reference,
    customer: 'K. Yilmaz',
    warehouse: 'IZM-1',
    totalMinor: 24_900,
    currency: 'EUR',
    status: 'PENDING',
    updatedAt: '2026-08-30T09:00:00Z',
  });

  beforeEach(() => {
    queries = [];
    scheduler = new TestScheduler((actual, expected) => expect(actual).toEqual(expected));
    api = jasmine.createSpyObj<OrderApiService>('OrderApiService', ['search']);
    api.search.and.callFake((query: OrderQuery) => {
      queries.push(query);
      return of([result(query.search || 'ALL')]);
    });

    TestBed.configureTestingModule({
      providers: [OrderBoardStore, { provide: OrderApiService, useValue: api }],
    });
  });

  it('collapses a burst of keystrokes into one request', () => {
    scheduler.run(({ cold }) => {
      const store = TestBed.inject(OrderBoardStore);
      store.results$.subscribe();

      // "A", "AM", "AM-4" typed 100ms apart
      cold('a 99ms b 99ms c', { a: 'A', b: 'AM', c: 'AM-4' }).subscribe((term) =>
        store.search(term),
      );
    });

    expect(queries.map((q) => q.search)).toEqual(['AM-4']);
  });

  it('ignores a change that leaves the effective query identical', () => {
    scheduler.run(({ cold }) => {
      const store = TestBed.inject(OrderBoardStore);
      store.results$.subscribe();

      cold('a 999ms b', { a: 'AM-4', b: 'AM-4  ' }).subscribe((term) => store.search(term));
    });

    expect(queries.length).toBe(1);
  });

  it('reports a failure instead of showing an empty board', () => {
    api.search.and.returnValue(throwError(() => new Error('offline')));

    scheduler.run(({ expectObservable }) => {
      const store = TestBed.inject(OrderBoardStore);

      // debounce holds the first query until 300ms, then loading and the
      // failure land in the same frame
      expectObservable(store.results$).toBe('300ms (ab)', {
        a: { state: 'loading' },
        b: { state: 'failed', message: 'Could not reach the order service.' },
      });
    });
  });
});
