# Order Control Center

A live operations board for a warehouse team: orders stream in as they are placed, payment failures surface immediately, and an operator can filter the board without the page ever reloading.

The frontend is Angular; it sits on top of [order-service](https://github.com/YOUR_USERNAME/order-service), a Spring Boot backend that handles the ordering domain, concurrency and idempotent payments.

**[Live demo](https://YOUR-DEMO-URL)** · seeded with demo data, no login required.

<!-- Record a 10-second screen capture of orders arriving and the connection dropping/recovering, save it as docs/demo.gif -->
![The board receiving orders in real time](docs/demo.gif)

---

## Run it

The frontend ships with a mock backend, so you do not need the Java service to try it:

```bash
cd frontend
npm install
npm run mock     # fake order-service on :8080
npm start        # dashboard on :4200
```

The mock deliberately drops the SSE connection every 20 seconds so you can watch the reconnection logic work.

```bash
npm test         # unit and marble tests
npm run build
```

---

## The interesting problem: not losing orders when the connection drops

A dashboard fed by server-sent events looks trivial until the network is unreliable. Three failures show up in that order, and each one needs a different answer.

**The connection drops.** `retry` resubscribes to a `defer`, which opens a fresh `EventSource`. The delay is capped exponential backoff with jitter — 1s, 2s, 4s … up to 30s. Without the jitter, every dashboard in the building reconnects on the same tick and a backend that was merely restarting gets a thundering herd instead.

**Events happen while you are disconnected.** Every event carries a monotonic sequence number. The service remembers the last one it applied and passes it back on the next attempt, so the server replays the gap. This is why `defer` is load-bearing rather than decorative: it re-reads the resume token on each attempt instead of capturing the value from the first one.

**The replay overlaps with what you already have.** The client keeps a high-water mark and drops anything at or below it. The fold that builds board state is keyed by order id as well, so applying the same event twice is harmless either way.

```
events$ = defer(open connection)
  → decode, discarding malformed frames
  → drop anything already applied
  → record the resume token
  → retry with backoff on failure
  → share one socket across every subscriber

orders$ = events$ → scan into a Map → sorted array → shareReplay(1)
```

`share({ resetOnRefCountZero: true })` means one socket regardless of how many components are watching, and the socket closes when the last one leaves rather than leaking.

### Testing it without a server

Reconnection is defined by *timing*, which makes it exactly the kind of thing that gets shipped untested and then breaks in production. `SSE_CONNECT` is an injection token rather than a `new EventSource(...)` buried in the service, and the jitter function is injected too. That single seam makes the behaviour testable with marble diagrams:

```ts
attempts = [
  cold('a 9ms #', { a: frame(7) }, new SseConnectionError()),
  cold('b',       { b: frame(8) }),
];

expectObservable(service.events$).toBe('a 1009ms b', { … });
expect(resumeTokens).toEqual([null, '7']);   // second attempt resumed from 7
```

The assertion is that the replacement event arrives 1010ms after the drop — not "eventually", not "within a timeout". See [`order-stream.service.spec.ts`](frontend/src/app/core/realtime/order-stream.service.spec.ts).

---

## Other decisions worth a look

**Search uses `switchMap`, not `mergeMap`.** Type `AM-40` then `AM-401` and the earlier request is cancelled. With `mergeMap`, a slow response for the abandoned query can land last and repaint the board with results nobody is looking at. Debounced at 300ms and de-duplicated so trailing whitespace does not cost a round trip. — [`order-board.store.ts`](frontend/src/app/features/orders/order-board.store.ts)

**Retries are limited to idempotent requests.** The HTTP interceptor retries `GET` and `HEAD` on transient statuses only. Replaying a failed `POST` could double-charge a customer, so payment retries carry an `Idempotency-Key` and let the backend do the deduplication instead. — [`retry.interceptor.ts`](frontend/src/app/core/interceptors/retry.interceptor.ts)

**Loading state is a counter, not a boolean.** With a boolean, the first of two overlapping requests to finish switches the indicator off while the second is still in flight.

**`RemoteData<T>` instead of parallel flags.** A discriminated union makes "loaded but empty" and "still loading" different types, so the template cannot confuse them and the compiler enforces that every case is handled.

**Strict TypeScript throughout** — `strict`, `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`, `strictTemplates`. No `any`.

---

## Design

The board is styled as an airport flight-information display: condensed signage type, tabular monospace numerals so figures align in columns, and colour reserved for operational signal rather than decoration. Rows settle into place the way a split-flap board does — an effect that switches off entirely under `prefers-reduced-motion`.

Sass is organised as tokens → base → components, with the palette and type scale as Sass maps behind accessor functions, so an unknown colour name is a build error rather than a silent fallback. No CSS framework: the visual language is specific to this product.

Copy is written from the operator's side of the screen. The board says "Awaiting payment" and "Needs action", not `PENDING` and `FAILED`.

---

## Structure

```
frontend/src/
├── app/
│   ├── core/
│   │   ├── api/             typed HTTP client
│   │   ├── interceptors/    auth, selective retry, loading
│   │   ├── models/          domain types, RemoteData, pure event fold
│   │   ├── realtime/        SSE client seam + stream service + marble tests
│   │   └── services/
│   ├── features/orders/     lazy-loaded board and its store
│   └── shared/ui/           presentational components
└── styles/
    ├── abstracts/           tokens, mixins
    ├── base/                reset, typography
    └── components/
```

## Stack

Angular 19 (standalone components, signals, `toSignal`) · RxJS 7 · TypeScript 5.6 strict · Sass · Jasmine with `TestScheduler` · Spring Boot backend · GitHub Actions

## Still to do

- Inventory and payments views beyond the orders board
- Playwright coverage for the reconnect path end to end
- Replace the mock server wiring with the real `order-service` SSE endpoint
