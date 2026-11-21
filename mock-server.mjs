import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const demoDir = resolve(here);
const distDir = resolve(here, '..', 'dist');
const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 4310;

const MIN_AMOUNT = 100;
const MAX_AMOUNT = 20000;
const INSTALMENTS = 4;
const PUBLIC_KEY_RE = /^pk_test_[A-Za-z0-9]+$/;
const AMOUNT_RE = /^\d{1,9}(\.\d{1,2})?$/;

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.sri': 'text/plain; charset=utf-8',
};

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'X-Public-Key, Accept');
  res.setHeader('Access-Control-Max-Age', '600');
}

function json(res, status, body) {
  cors(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function plans(req, res, url) {
  const key = req.headers['x-public-key'];
  if (typeof key !== 'string' || !PUBLIC_KEY_RE.test(key)) {
    return json(res, 401, { success: false, code: 'INVALID_PUBLIC_KEY', data: null });
  }
  const rawAmount = url.searchParams.get('amount') ?? '';
  const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'ar';
  if (!AMOUNT_RE.test(rawAmount) || url.searchParams.get('currency') !== 'SAR') {
    return json(res, 400, { success: false, code: 'VALIDATION_ERROR', data: null });
  }
  const totalHalalas = Math.round(Number(rawAmount) * 100);
  const amount = totalHalalas / 100;
  const data = {
    merchantName: lang === 'ar' ? 'متجر تجريبي' : 'Demo Store',
    currency: 'SAR',
    minAmount: MIN_AMOUNT,
    maxAmount: MAX_AMOUNT,
    plans: [],
  };
  if (amount >= MIN_AMOUNT && amount <= MAX_AMOUNT) {
    const base = Math.round(totalHalalas / INSTALMENTS);
    const last = totalHalalas - base * (INSTALMENTS - 1);
    data.plans.push({
      instalments: INSTALMENTS,
      frequency: 'monthly',
      instalmentAmount: base / 100,
      firstInstalmentAmount: base / 100,
      lastInstalmentAmount: last / 100,
      feesIncludingVat: 0,
      totalPayable: amount,
      shariaCompliant: true,
    });
  }
  setTimeout(() => json(res, 200, { success: true, code: 'OK', data }), 120);
}

function serveFile(res, file) {
  if (!existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('not found');
  }
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`);
  if (url.pathname === '/api/v1/widget/plans') {
    if (req.method === 'OPTIONS') {
      cors(res);
      res.writeHead(204);
      return res.end();
    }
    if (req.method !== 'GET') return json(res, 405, { success: false, code: 'METHOD_NOT_ALLOWED', data: null });
    return plans(req, res, url);
  }
  if (url.pathname === '/qasimha-widget.js' || url.pathname === '/qasimha-widget.js.sri') {
    return serveFile(res, join(distDir, url.pathname.slice(1)));
  }
  const relative = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  const file = resolve(demoDir, relative);
  if (!file.startsWith(demoDir + '/') && file !== demoDir) {
    res.writeHead(403);
    return res.end();
  }
  serveFile(res, file);
});

server.listen(PORT, HOST, () => {
  console.log(`Qasimha widget demo: http://${HOST}:${PORT}`);
});
