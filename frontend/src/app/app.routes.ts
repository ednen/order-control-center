import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'orders' },
  {
    path: 'orders',
    title: 'Live orders — Order Control Center',
    // Lazy: the board and its RxJS machinery stay out of the initial bundle
    loadComponent: () =>
      import('./features/orders/order-board.component').then((m) => m.OrderBoardComponent),
  },
  { path: '**', redirectTo: 'orders' },
];
