import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, combineLatest, of } from 'rxjs';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  shareReplay,
  startWith,
  switchMap,
} from 'rxjs/operators';

import { OrderApiService } from '../../core/api/order-api.service';
import { Order, OrderStatus } from '../../core/models/order.model';
import { RemoteData, failed, loaded, loading } from '../../core/models/remote-data';

/**
 * Search state for the board.
 *
 * `switchMap` is the load-bearing choice: if the operator types "AM-40" and
 * then "AM-401", the request for the shorter term is cancelled. With `mergeMap`
 * the slower earlier response could arrive last and overwrite the board with
 * results for a query nobody is looking at any more.
 */
@Injectable()
export class OrderBoardStore {
  private readonly api = inject(OrderApiService);

  private readonly searchTerm = new BehaviorSubject<string>('');
  private readonly statusFilter = new BehaviorSubject<readonly OrderStatus[]>([]);

  readonly results$: Observable<RemoteData<readonly Order[]>> = combineLatest([
    this.searchTerm.pipe(
      debounceTime(300),
      map((term) => term.trim()),
      distinctUntilChanged(), // trailing whitespace should not cost a request
    ),
    this.statusFilter.pipe(distinctUntilChanged(sameStatuses)),
  ]).pipe(
    switchMap(([search, statuses]) =>
      this.api.search({ search, statuses }).pipe(
        map((orders) => loaded(orders)),
        catchError(() => of(failed<readonly Order[]>('Could not reach the order service.'))),
        startWith(loading<readonly Order[]>()),
      ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  search(term: string): void {
    this.searchTerm.next(term);
  }

  filterBy(statuses: readonly OrderStatus[]): void {
    this.statusFilter.next(statuses);
  }
}

const sameStatuses = (a: readonly OrderStatus[], b: readonly OrderStatus[]): boolean =>
  a.length === b.length && a.every((status, i) => status === b[i]);
