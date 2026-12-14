import type { CmsDatabaseSnapshot } from '../types.ts';

export function buildStandaloneHtmlBundle(snapshot: CmsDatabaseSnapshot): string {
  const safeSnapshotJson = JSON.stringify(snapshot).replace(/<\//g, '<\\/');
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(snapshot.settings.appTitle)} — Single-File SPA (Google Sheet CMS)</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Plus+Jakarta+Sans:wght@500;600;700&family=Public+Sans:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Public Sans', sans-serif; }
    h1, h2, h3, .font-display { font-family: 'Plus Jakarta Sans', sans-serif; }
    .font-mono, .tabular-nums { font-family: 'JetBrains Mono', monospace; font-variant-numeric: tabular-nums; }
    @keyframes marquee { 0% { transform: translate3d(0, 0, 0); } 100% { transform: translate3d(-25%, 0, 0); } }
    .marquee { display: flex; align-items: center; width: max-content; white-space: nowrap; will-change: transform; animation: marquee 24s linear infinite; }
    .marquee-wrap:hover .marquee { animation-play-state: paused; }
    @media print {
      @page { size: A4 portrait; margin: 6mm; }
      .no-print { display: none !important; }
      .print-a5-half { height: 136mm !important; page-break-inside: avoid; }
    }
  </style>
</head>
<body class="bg-slate-50 text-slate-900 min-h-screen">
  <div id="app"></div>
  <script>
    // Single-File Vanilla JS SPA synced with Google Apps Script Web App URL + localStorage
    const INITIAL_DATA = ${safeSnapshotJson};
    const STORAGE_KEY = 'bokatrans_standalone_db_v1';
    const AUTH_KEY = 'bokatrans_standalone_users_v1';

    let db = loadState(STORAGE_KEY, INITIAL_DATA);
    let users = loadState(AUTH_KEY, []);
    let currentUser = null;
    let activePage = 'dashboard';
    let sidebarOpen = true;

    function loadState(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(fallback));
      } catch {
        return JSON.parse(JSON.stringify(fallback));
      }
    }

    function saveState() {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
      localStorage.setItem(AUTH_KEY, JSON.stringify(users));
      if (db.settings.gasWebAppUrl) {
        fetch(db.settings.gasWebAppUrl, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'sync_snapshot', snapshot: db })
        }).catch(() => {});
      }
    }

    function escapeHtml(str) {
      return String(str || '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }

    function daysUntil(eta) {
      if (!eta) return null;
      const now = new Date();
      const t = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      const p = eta.split('-').map(Number);
      if (p.length !== 3) return null;
      return Math.round((Date.UTC(p[0], p[1]-1, p[2]) - t) / 86400000);
    }

    function render() {
      const root = document.getElementById('app');
      if (!users.length) {
        root.innerHTML = renderBootstrap();
        return;
      }
      if (!currentUser) {
        root.innerHTML = renderLogin();
        return;
      }
      root.innerHTML = renderShell();
    }

    function renderBootstrap() {
      return '<div class="min-h-screen flex items-center justify-center p-6 bg-slate-900">' +
        '<form onsubmit="handleBootstrap(event)" class="bg-white rounded-xl border border-slate-200 p-8 w-full max-w-md space-y-4">' +
          '<h1 class="text-xl font-bold text-slate-900">Aktivasi Awal Super Admin</h1>' +
          '<p class="text-sm text-slate-600">Buat akun Super Admin pertama untuk versi Single-File HTML SPA ini.</p>' +
          '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label><input required id="bs-name" value="Super Administrator" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"></div>' +
          '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Username</label><input required id="bs-user" value="superadmin" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"></div>' +
          '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Password</label><input required type="password" minlength="6" id="bs-pass" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Minimal 6 karakter"></div>' +
          '<button type="submit" class="w-full bg-blue-700 hover:bg-blue-800 text-white font-semibold py-2.5 rounded-lg text-sm">Aktifkan & Masuk</button>' +
        '</form></div>';
    }

    window.handleBootstrap = function(e) {
      e.preventDefault();
      const name = document.getElementById('bs-name').value.trim();
      const username = document.getElementById('bs-user').value.trim().toLowerCase();
      const password = document.getElementById('bs-pass').value;
      const sa = { id: 'u-1', name, username, password, role: 'super_admin', active: true, permissions: ['all'] };
      users.push(sa);
      currentUser = sa;
      saveState();
      render();
    };

    function renderLogin() {
      return '<div class="min-h-screen flex items-center justify-center p-6 bg-slate-900">' +
        '<form onsubmit="handleLogin(event)" class="bg-white rounded-xl border border-slate-200 p-8 w-full max-w-md space-y-4">' +
          '<h1 class="text-xl font-bold text-slate-900">' + escapeHtml(db.settings.appTitle) + '</h1>' +
          '<p class="text-sm text-slate-600">Masuk dengan User & Password Anda</p>' +
          '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Username</label><input required id="lg-user" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"></div>' +
          '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Password</label><input required type="password" id="lg-pass" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"></div>' +
          '<button type="submit" class="w-full bg-blue-700 hover:bg-blue-800 text-white font-semibold py-2.5 rounded-lg text-sm">Login</button>' +
        '</form></div>';
    }

    window.handleLogin = function(e) {
      e.preventDefault();
      const u = document.getElementById('lg-user').value.trim().toLowerCase();
      const p = document.getElementById('lg-pass').value;
      const found = users.find(x => x.username === u && x.password === p && x.active);
      if (!found) { alert('Username atau password salah.'); return; }
      currentUser = found;
      render();
    };

    window.navTo = function(p) { activePage = p; render(); };
    window.toggleSidebar = function() { sidebarOpen = !sidebarOpen; render(); };
    window.logout = function() { currentUser = null; render(); };

    function renderShell() {
      const etaAlerts = (db.shipments || []).filter(s => {
        const d = daysUntil(s.eta);
        return d !== null && d < 4 && s.status !== 'SELESAI';
      });
      const etaText = etaAlerts.length
        ? etaAlerts.map(s => 'Order ' + s.noOrder + ' · ' + s.cnee + ' · Vessel ' + s.vessel + ' · ETA ' + s.eta).join('   |   ')
        : 'Tidak ada shipment dengan ETA kurang dari 4 hari.';

      return '<div class="min-h-screen flex flex-col pb-10">' +
        '<header class="no-print h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between">' +
          '<div class="flex items-center gap-3">' +
            '<button onclick="toggleSidebar()" class="px-2.5 py-1.5 border border-slate-200 rounded-md text-xs font-medium">Menu</button>' +
            '<span class="font-display font-bold text-slate-900">' + escapeHtml(db.settings.appTitle) + '</span>' +
          '</div>' +
          '<div class="flex items-center gap-4 text-xs">' +
            '<span class="text-slate-600">' + escapeHtml(currentUser.name) + ' · ' + escapeHtml(currentUser.role) + '</span>' +
            '<button onclick="logout()" class="px-3 py-1.5 bg-slate-900 text-white rounded-md">Logout</button>' +
          '</div>' +
        '</header>' +
        '<div class="flex-1 flex">' +
          (sidebarOpen ? '<aside class="no-print w-60 bg-slate-900 text-slate-200 p-4 space-y-2 text-sm">' +
            '<button onclick="navTo(\\'dashboard\\')" class="block w-full text-left px-3 py-2 rounded hover:bg-slate-800">Dashboard Operational</button>' +
            '<button onclick="navTo(\\'shipments\\')" class="block w-full text-left px-3 py-2 rounded hover:bg-slate-800">Data Shipment (' + db.shipments.length + ')</button>' +
            '<button onclick="navTo(\\'plan\\')" class="block w-full text-left px-3 py-2 rounded hover:bg-slate-800">Plan Shipment (' + db.planShipments.length + ')</button>' +
            '<button onclick="navTo(\\'suratjalan\\')" class="block w-full text-left px-3 py-2 rounded hover:bg-slate-800">List Surat Jalan (' + db.suratJalanList.length + ')</button>' +
            '<button onclick="navTo(\\'invoices\\')" class="block w-full text-left px-3 py-2 rounded hover:bg-slate-800">List Invoice (' + db.invoices.length + ')</button>' +
          '</aside>' : '') +
          '<main class="flex-1 min-w-0 p-6 overflow-x-hidden">' + renderPageContent() + '</main>' +
        '</div>' +
        '<footer class="no-print fixed bottom-0 inset-x-0 z-30 w-full bg-slate-900 text-amber-300 text-xs h-10 flex items-center overflow-hidden marquee-wrap">' +
          '<div class="bg-amber-600 text-slate-950 font-bold px-3 h-full flex items-center shrink-0">ALERT ETA &lt; 4 HARI (' + etaAlerts.length + ')</div>' +
          '<div class="flex-1 min-w-0 overflow-hidden"><div class="marquee font-mono">' +
            '<span class="shrink-0 pr-12">' + escapeHtml(etaText) + ' &nbsp; ◆</span>' +
            '<span class="shrink-0 pr-12" aria-hidden="true">' + escapeHtml(etaText) + ' &nbsp; ◆</span>' +
            '<span class="shrink-0 pr-12" aria-hidden="true">' + escapeHtml(etaText) + ' &nbsp; ◆</span>' +
            '<span class="shrink-0 pr-12" aria-hidden="true">' + escapeHtml(etaText) + ' &nbsp; ◆</span>' +
          '</div></div>' +
        '</footer>' +
      '</div>';
    }

    function renderPageContent() {
      if (activePage === 'shipments') {
        return '<h2 class="text-lg font-bold mb-4">Database Shipment</h2>' +
          '<div class="bg-white border border-slate-200 rounded-lg overflow-x-auto"><table class="w-full text-xs text-left"><thead class="bg-slate-100"><tr><th class="p-2">No. Order</th><th class="p-2">CNEE</th><th class="p-2">No. INV</th><th class="p-2">ETA</th><th class="p-2">Status</th><th class="p-2">Vessel</th></tr></thead><tbody>' +
          db.shipments.map(s => '<tr class="border-t border-slate-100"><td class="p-2 font-mono font-semibold">' + escapeHtml(s.noOrder) + '</td><td class="p-2">' + escapeHtml(s.cnee) + '</td><td class="p-2 font-mono">' + escapeHtml(s.noInv) + '</td><td class="p-2 font-mono">' + escapeHtml(s.eta) + '</td><td class="p-2">' + escapeHtml(s.status) + '</td><td class="p-2">' + escapeHtml(s.vessel) + '</td></tr>').join('') +
          '</tbody></table></div>';
      }
      if (activePage === 'plan') {
        return '<h2 class="text-lg font-bold mb-4">Plan Shipment</h2><div class="bg-white border border-slate-200 rounded-lg overflow-x-auto"><table class="w-full text-xs text-left"><thead class="bg-slate-100"><tr><th class="p-2">No. Inv</th><th class="p-2">Importir</th><th class="p-2">POD</th><th class="p-2">ETA</th></tr></thead><tbody>' +
          db.planShipments.map(p => '<tr class="border-t border-slate-100"><td class="p-2 font-mono">' + escapeHtml(p.noInvoice) + '</td><td class="p-2">' + escapeHtml(p.namaImportir) + '</td><td class="p-2">' + escapeHtml(p.pod) + '</td><td class="p-2 font-mono">' + escapeHtml(p.eta) + '</td></tr>').join('') +
          '</tbody></table></div>';
      }
      if (activePage === 'suratjalan') {
        return '<h2 class="text-lg font-bold mb-4">List Surat Jalan</h2><div class="bg-white border border-slate-200 rounded-lg overflow-x-auto"><table class="w-full text-xs text-left"><thead class="bg-slate-100"><tr><th class="p-2">No. Surat</th><th class="p-2">Importir</th><th class="p-2">Container</th><th class="p-2">Truck</th></tr></thead><tbody>' +
          db.suratJalanList.map(sj => '<tr class="border-t border-slate-100"><td class="p-2 font-mono">' + escapeHtml(sj.noSurat) + '</td><td class="p-2">' + escapeHtml(sj.importir) + '</td><td class="p-2 font-mono">' + escapeHtml(sj.noContainer) + '</td><td class="p-2 font-mono">' + escapeHtml(sj.noPolisiTruck) + '</td></tr>').join('') +
          '</tbody></table></div>';
      }
      if (activePage === 'invoices') {
        return '<h2 class="text-lg font-bold mb-4">List Invoice</h2><div class="bg-white border border-slate-200 rounded-lg overflow-x-auto"><table class="w-full text-xs text-left"><thead class="bg-slate-100"><tr><th class="p-2">No. Invoice</th><th class="p-2">CNEE</th><th class="p-2">Grand Total</th><th class="p-2">Status</th></tr></thead><tbody>' +
          db.invoices.map(i => '<tr class="border-t border-slate-100"><td class="p-2 font-mono">' + escapeHtml(i.noInvoice) + '</td><td class="p-2">' + escapeHtml(i.cnee) + '</td><td class="p-2 font-mono">' + escapeHtml(i.currency + ' ' + i.grandTotal.toLocaleString('id-ID')) + '</td><td class="p-2">' + escapeHtml(i.status) + '</td></tr>').join('') +
          '</tbody></table></div>';
      }
      return '<h2 class="text-lg font-bold mb-4">Dashboard Operational</h2>' +
        '<div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">' +
          '<div class="bg-white border border-slate-200 rounded-lg p-4"><div class="text-xs text-slate-500">Total Shipment</div><div class="text-2xl font-bold font-mono">' + db.shipments.length + '</div></div>' +
          '<div class="bg-white border border-slate-200 rounded-lg p-4"><div class="text-xs text-slate-500">Status Selesai</div><div class="text-2xl font-bold font-mono text-emerald-700">' + db.shipments.filter(s => s.status === 'SELESAI').length + '</div></div>' +
          '<div class="bg-white border border-slate-200 rounded-lg p-4"><div class="text-xs text-slate-500">Status Invoice</div><div class="text-2xl font-bold font-mono text-amber-700">' + db.shipments.filter(s => s.status === 'INVOICE').length + '</div></div>' +
          '<div class="bg-white border border-slate-200 rounded-lg p-4"><div class="text-xs text-slate-500">Plan Shipment</div><div class="text-2xl font-bold font-mono">' + db.planShipments.length + '</div></div>' +
        '</div>' +
        '<p class="text-xs text-slate-500">Mode Single-File HTML Export terhubung ke LocalStorage & Google Apps Script Web App URL yang dikonfigurasi.</p>';
    }

    render();
  </script>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
