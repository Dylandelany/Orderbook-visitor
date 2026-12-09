// api/orderbook.js

// Nilai rahasia TIDAK ditulis di kode. Diisi lewat Environment Variables di Vercel.
const WORKSPACE = process.env.COUNTERAPI_WORKSPACE || 'dylandelany';
const KEY = process.env.COUNTERAPI_COUNTER || 'orderbook-visits';
const API_KEY = process.env.COUNTERAPI_KEY; // JANGAN di-hardcode / di-commit
const MAX_ROWS = 5; // Batas maksimal baris SVG
const TIMEOUT_MS = 2500;

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

function randomWalletAddress() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789';
  const part = (len) =>
    Array.from({ length: len }, () => chars[randInt(0, chars.length - 1)]).join('');
  return `${part(4)}...${part(4)}`;
}

function fmtMoney(n) {
  return `$${n.toFixed(n < 1 ? 3 : 0)}`;
}

function generateRow() {
  const isProfit = Math.random() > 0.45;
  const solBal = rand(0.05, 3.5);
  const bought = rand(0.5, 100);
  const boughtMC = randInt(100, 500);
  const sold = rand(0.5, 100);
  const soldMC = randInt(100, 500);
  const pnlPct = isProfit ? rand(0.5, 120) : -rand(0.5, 60);
  const pnlUsd = (pnlPct / 100) * bought;

  return {
    wallet: randomWalletAddress(),
    solBal: solBal.toFixed(3),
    lastActive: `${randInt(1, 59)}m`,
    bought: fmtMoney(bought),
    boughtMC: `$${boughtMC}K`,
    sold: fmtMoney(sold),
    soldMC: `$${soldMC}K`,
    pnlUsd: `${pnlUsd >= 0 ? '+' : ''}${fmtMoney(Math.abs(pnlUsd))}`,
    pnlPct: `${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%`,
    positive: pnlPct >= 0,
  };
}

function escapeXml(str) {
  return String(str).replace(/[<>&'"]/g, (c) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;',
  }[c]));
}

function buildSvg(rows, totalVisits) {
  const width = 900;
  const rowHeight = 32;
  const headerHeight = 58; // Ditingkatkan dari 48 ke 58 agar ada jarak lega ke header tabel
  const height = headerHeight + rows.length * rowHeight + 20;

  // 1. Mengubah label SOL BAL menjadi DYL BAL
  const cols = [
    { key: 'wallet', label: 'WALLET', x: 20 },
    { key: 'solBal', label: 'DYL BAL', x: 220 },
    { key: 'bought', label: 'BOUGHT', x: 330 },
    { key: 'sold', label: 'SOLD', x: 460 },
    { key: 'pnlUsd', label: 'PNL', x: 590 },
    { key: 'pnlPct', label: 'PNL %', x: 720 },
  ];

  let rowsSvg = '';
  rows.forEach((row, i) => {
    const y = headerHeight + i * rowHeight + 22;
    const color = row.positive ? '#3fb950' : '#f85149';
    rowsSvg += `<rect x="0" y="${headerHeight + i * rowHeight}" width="${width}" height="${rowHeight}" fill="${
      i % 2 === 0 ? '#0d1117' : '#0a0d12'
    }" />`;
    rowsSvg += `<text x="${cols[0].x}" y="${y}" fill="#c9d1d9" font-family="Consolas, monospace" font-size="13">${escapeXml(
      row.wallet
    )}</text>`;
    rowsSvg += `<text x="${cols[1].x}" y="${y}" fill="#c9d1d9" font-family="Consolas, monospace" font-size="13">${row.solBal} (${row.lastActive})</text>`;
    rowsSvg += `<text x="${cols[2].x}" y="${y}" fill="#3fb950" font-family="Consolas, monospace" font-size="13">${row.bought} / ${row.boughtMC}</text>`;
    rowsSvg += `<text x="${cols[3].x}" y="${y}" fill="#f85149" font-family="Consolas, monospace" font-size="13">${row.sold} / ${row.soldMC}</text>`;
    
    // 2. Memperbaiki Bug PNL: Mengganti fill="#color" menjadi fill="${color}"
    rowsSvg += `<text x="${cols[4].x}" y="${y}" fill="${color}" font-family="Consolas, monospace" font-size="13">${row.pnlUsd}</text>`;
    rowsSvg += `<text x="${cols[5].x}" y="${y}" fill="${color}" font-family="Consolas, monospace" font-size="13">${row.pnlPct}</text>`;
  });

  // Mengatur posisi y header WALLET, DYL BAL, dst. agar berjarak dari judul atas
  const headerSvg = cols
    .map(
      (c) =>
        `<text x="${c.x}" y="42" fill="#8b949e" font-family="Consolas, monospace" font-size="12" font-weight="bold">${c.label}</text>`
    )
    .join('');

  // 3. Mengubah warna TOTAL VISITS menjadi Oranye (#f97316) & memisahkan elemennya
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <rect width="${width}" height="${height}" fill="#0d1117" rx="6" />
  <rect width="${width}" height="${headerHeight}" fill="#161b22" />
  
  <!-- Title Top Header -->
  <text x="20" y="20" font-family="Consolas, monospace" font-size="11">
    <tspan fill="#58a6ff">LIVE ORDERBOOK</tspan>
    <tspan fill="#8b949e"> · </tspan>
    <tspan fill="#f97316" font-weight="bold">TOTAL VISITS: ${totalVisits}</tspan>
  </text>
  
  ${headerSvg}
  ${rowsSvg}
</svg>`;
}

// CounterAPI V2 (V1 sudah dimatikan 7 Agustus 2026, makanya counter nyangkut di 1)
async function getVisitCount() {
  if (!API_KEY) {
    console.error('COUNTERAPI_KEY belum di-set di Environment Variables Vercel');
    return 1;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(
      `https://api.counterapi.dev/v2/${encodeURIComponent(WORKSPACE)}/${encodeURIComponent(KEY)}/up`,
      {
        signal: controller.signal,
        headers: { Authorization: `Bearer ${API_KEY}` },
      }
    );
    if (!res.ok) {
      console.error('Counter API status:', res.status);
      return 1;
    }
    const json = await res.json();
    const d = json && json.data ? json.data : json;
    const count =
      typeof d.up_count === 'number'
        ? d.up_count - (d.down_count || 0)
        : typeof d.value === 'number'
        ? d.value
        : d.count;
    if (typeof count === 'number') return count;
    console.error('Format respons tak dikenal:', JSON.stringify(json).slice(0, 200));
  } catch (e) {
    console.error('Counter API error:', e.message);
  } finally {
    clearTimeout(timeout);
  }

  return 1;
}

module.exports = async (req, res) => {
  const totalVisits = await getVisitCount();

  const rowCount = Math.min(totalVisits, MAX_ROWS);
  const rows = Array.from({ length: rowCount }, generateRow);

  const svg = buildSvg(rows, totalVisits);

  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.status(200).send(svg);
};
