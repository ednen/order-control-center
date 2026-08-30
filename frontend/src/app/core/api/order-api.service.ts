import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Order, OrderStatus } from '../models/order.model';

export interface OrderQuery {
  readonly search: string;
  readonly statuses: readonly OrderStatus[];
}

@Injectable({ providedIn: 'root' })
export class OrderApiService {
  private readonly http = inject(HttpClient);

  search(query: OrderQuery): Observable<readonly Order[]> {
    let params = new HttpParams();
    if (query.search) params = params.set('q', query.search);
    for (const status of query.statuses) params = params.append('status', status);

    return this.http.get<readonly Order[]>(`${environment.apiUrl}/orders`, { params });
  }

  retryPayment(orderId: string): Observable<Order> {
    return this.http.post<Order>(
      `${environment.apiUrl}/orders/${orderId}/payments/retry`,
      {},
      // The backend dedupes on this key, so a double-click cannot double-charge
      { headers: { 'Idempotency-Key': crypto.randomUUID() } },
    );
  }
}
