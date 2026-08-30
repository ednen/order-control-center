/** Domain types mirroring the Spring Boot order-service. */

export const ORDER_STATUSES = ['PENDING', 'PAID', 'FULFILLED', 'FAILED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface Order {
  readonly id: string;
  readonly reference: string;
  readonly customer: string;
  readonly warehouse: string;
  readonly totalMinor: number;
  readonly currency: string;
  readonly status: OrderStatus;
  readonly updatedAt: string;
}

/**
 * Discriminated union rather than a boolean pair. The compiler then refuses
 * to let a template read `order.status` while the stream is still connecting.
 */
export type OrderEvent =
  | { readonly kind: 'placed'; readonly seq: number; readonly order: Order }
  | { readonly kind: 'status-changed'; readonly seq: number; readonly orderId: string; readonly status: OrderStatus; readonly at: string }
  | { readonly kind: 'snapshot'; readonly seq: number; readonly orders: readonly Order[] };

export type ConnectionStatus = 'idle' | 'connecting' | 'live' | 'reconnecting';

/** Reduce the event log into current state. Pure — trivially unit testable. */
export function applyEvent(state: ReadonlyMap<string, Order>, event: OrderEvent): ReadonlyMap<string, Order> {
  const next = new Map(state);
  switch (event.kind) {
    case 'snapshot':
      return new Map(event.orders.map((o) => [o.id, o]));
    case 'placed':
      next.set(event.order.id, event.order);
      return next;
    case 'status-changed': {
      const existing = next.get(event.orderId);
      if (!existing) return state; // event for an order we never saw; ignore
      next.set(event.orderId, { ...existing, status: event.status, updatedAt: event.at });
      return next;
    }
  }
}
