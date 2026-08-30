import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule, FormControl } from '@angular/forms';

import { OrderStreamService } from '../../core/realtime/order-stream.service';
import { ORDER_STATUSES, Order, OrderStatus } from '../../core/models/order.model';
import { ConnectionLampComponent } from '../../shared/ui/connection-lamp.component';
import { StatusFlagComponent } from '../../shared/ui/status-flag.component';
import { OrderBoardStore } from './order-board.store';

@Component({
  selector: 'occ-order-board',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [OrderBoardStore],
  imports: [ReactiveFormsModule, StatusFlagComponent, ConnectionLampComponent],
  templateUrl: './order-board.component.html',
  styleUrl: './order-board.component.scss',
})
export class OrderBoardComponent {
  private readonly stream = inject(OrderStreamService);
  private readonly store = inject(OrderBoardStore);

  protected readonly statuses = ORDER_STATUSES;
  protected readonly search = new FormControl('', { nonNullable: true });

  /**
   * `toSignal` bridges the RxJS pipeline into the template. The subscription is
   * tied to the component's injector, so there is no manual teardown to forget.
   */
  protected readonly orders = toSignal(this.stream.orders$, { initialValue: [] as readonly Order[] });
  protected readonly connection = toSignal(this.stream.status$, { initialValue: 'idle' as const });

  constructor() {
    this.search.valueChanges.subscribe((term) => this.store.search(term));
  }

  protected onFilter(status: OrderStatus, checked: boolean): void {
    const current = this.active;
    this.active = checked ? [...current, status] : current.filter((s) => s !== status);
    this.store.filterBy(this.active);
  }

  private active: readonly OrderStatus[] = [];

  protected money(order: Order): string {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency: order.currency,
    }).format(order.totalMinor / 100);
  }

  protected clock(iso: string): string {
    return new Date(iso).toISOString().slice(11, 16);
  }

  protected trackById = (_: number, order: Order): string => order.id;
}
