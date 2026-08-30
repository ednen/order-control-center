/**
 * Stand-in for the Spring Boot order-service so the frontend runs on its own.
 *
 * It deliberately drops the SSE connection every 20 seconds. That is not a bug:
 * it is how you watch the reconnect-and-resume logic work in the browser.
 *
 *   node mock-server/server.js
 */
const http = require('node:http');

const PORT = 8080;
const STATUSES = ['PENDING', 'PAID', 'FULFILLED', 'FAILED'];
const NAMES = ['K. Yilmaz', 'M. Demir', 'A. Kaya', 'S. Arslan', 'E. Sahin', 'B. Ozturk'];
const WAREHOUSES = ['IZM-1', 'IST-3', 'ANK-2'];

const log = [];
let seq = 0;

function nextEvent() {
  const id = `ord_${String(seq).padStart(5, '0')}`;
  const event = {
    kind: 'placed',
    seq: seq++,
    order: {
      id,
      reference: `AM-${1000 + Math.floor(Math.random() * 8999)}`,
      customer: NAMES[Math.floor(Math.random() * NAMES.length)],
      warehouse: WAREHOUSES[Math.floor(Math.random() * WAREHOUSES.length)],
      totalMinor: 1500 + Math.floor(Math.random() * 90000),
      currency: 'EUR',
      status: STATUSES[Math.floor(Math.random() * STATUSES.length)],
      updatedAt: new Date().toISOString(),
    },
  };
  log.push(event);
  return event;
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Idempotency-Key',
};

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);

    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors).end();
      return;
    }

    if (url.pathname === '/api/orders/stream') {
      res.writeHead(200, {
        ...cors,
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });

      const send = (event) => {
        res.write(`id: ${event.seq}\nevent: order\ndata: ${JSON.stringify(event)}\n\n`);
      };

      // Replay whatever the client missed while it was disconnected
      const resumeFrom = Number(url.searchParams.get('lastEventId'));
      if (Number.isInteger(resumeFrom)) {
        for (const event of log.filter((e) => e.seq > resumeFrom)) send(event);
        console.log(`client resumed from ${resumeFrom}`);
      } else {
        for (const event of log.slice(-15)) send(event);
        console.log('client connected fresh');
      }

      const ticker = setInterval(() => send(nextEvent()), 2500);
      const drop = setTimeout(() => {
        console.log('dropping connection on purpose — watch it come back');
        res.destroy();
      }, 20_000);

      req.on('close', () => {
        clearInterval(ticker);
        clearTimeout(drop);
      });
      return;
    }

    if (url.pathname === '/api/orders') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const statuses = url.searchParams.getAll('status');
      const orders = log
        .map((e) => e.order)
        .filter((o) => !q || o.reference.toLowerCase().includes(q) || o.customer.toLowerCase().includes(q))
        .filter((o) => statuses.length === 0 || statuses.includes(o.status));

      res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
      res.end(JSON.stringify(orders.slice(0, 50)));
      return;
    }

    res.writeHead(404, cors).end();
  })
  .listen(PORT, () => console.log(`mock order-service on http://localhost:${PORT}`));
