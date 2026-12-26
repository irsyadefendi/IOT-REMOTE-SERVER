export function renderDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#ffffff" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  <meta name="apple-mobile-web-app-title" content="IoT Zetta" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
  <link rel="apple-touch-icon" href="/icon-192.png" />
  <title>Kontrol IoT &mdash; Zetta 3D</title>
  <style>
    :root {
      --bg: #f6f7f9;
      --card: #ffffff;
      --card-2: #fafafa;
      --border: #e5e7eb;
      --border-strong: #d1d5db;
      --text: #1d1f24;
      --muted: #59636e;
      --orange: #f6821f;
      --orange-hover: #e5720f;
      --orange-bg: #fff4ec;
      --orange-border: #fbd0ad;
      --green: #15803d;
      --green-bg: #ecfdf3;
      --green-border: #bbf7d0;
      --red: #b91c1c;
      --red-bg: #fef2f2;
      --red-border: #fecaca;
      --amber: #b45309;
      --amber-bg: #fffbeb;
      --amber-border: #fde68a;
      --blue: #0051c3;
      --blue-bg: #eff6ff;
      --blue-border: #bfdbfe;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
      line-height: 1.45;
      border-top: 3px solid var(--orange);
      -webkit-font-smoothing: antialiased;
    }
    button, input, select { font-family: inherit; }
    .wrap { max-width: 980px; margin: 0 auto; padding: 24px 16px 48px; }
    header {
      display: flex; flex-wrap: wrap; align-items: center;
      justify-content: space-between; gap: 12px; margin-bottom: 18px;
      padding-bottom: 14px; border-bottom: 1px solid var(--border);
    }
    .title h1 { font-size: 1.32rem; font-weight: 700; letter-spacing: -0.02em; color: var(--text); }
    .title p { font-size: 0.84rem; color: var(--muted); margin-top: 2px; }
    .badge {
      display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px;
      border-radius: 999px; font-size: 0.78rem; font-weight: 600;
      border: 1px solid var(--border); background: var(--card); color: var(--muted);
    }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
    .badge.online { color: var(--green); border-color: var(--green-border); background: var(--green-bg); }
    .badge.online .dot { background: #16a34a; }
    .badge.offline { color: var(--red); border-color: var(--red-border); background: var(--red-bg); }
    .badge.offline .dot { background: #dc2626; }
    .device-bar {
      display: flex; flex-wrap: wrap; gap: 10px 20px; align-items: center;
      background: var(--card); border: 1px solid var(--border); border-radius: 8px;
      padding: 11px 14px; margin-bottom: 18px; font-size: 0.82rem; color: var(--muted);
      box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
    }
    .device-bar strong { color: var(--text); font-weight: 600; }
    .grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
      gap: 14px; margin-bottom: 16px;
    }
    .card {
      background: var(--card); border: 1px solid var(--border); border-radius: 8px;
      padding: 16px; display: flex; flex-direction: column; gap: 14px;
      box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
    }
    .card-head {
      display: flex; flex-wrap: wrap; align-items: flex-start;
      justify-content: space-between; gap: 8px;
    }
    .card-head h2 { font-size: 1.02rem; font-weight: 700; color: var(--text); }
    .card-head .sub { font-size: 0.78rem; color: var(--muted); margin-top: 2px; }
    .row {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      background: var(--card-2); border: 1px solid var(--border); border-radius: 6px;
      padding: 10px 12px;
    }
    .row-label { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .row-label .name {
      font-size: 0.9rem; font-weight: 600; display: flex; align-items: center;
      flex-wrap: wrap; gap: 4px; word-break: break-word; color: var(--text);
    }
    .row-label .meta { font-size: 0.74rem; color: var(--muted); }
    .pin-chip {
      display: inline-block; font-size: 0.69rem; font-weight: 700;
      padding: 1px 6px; border-radius: 4px;
      background: var(--orange-bg); color: #c2410c;
      border: 1px solid var(--orange-border);
      font-variant-numeric: tabular-nums; white-space: nowrap;
    }
    .btn {
      appearance: none; border: 1px solid var(--border-strong); background: #ffffff;
      color: var(--text); border-radius: 6px; padding: 7px 13px;
      font-size: 0.83rem; font-weight: 600; cursor: pointer;
      transition: background 0.14s ease, border-color 0.14s ease, transform 0.08s ease;
    }
    .btn:hover:not(:disabled) { background: #f3f4f6; border-color: #9ca3af; }
    .btn:active:not(:disabled) { transform: scale(0.98); }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-on { background: var(--green-bg); border-color: var(--green-border); color: var(--green); }
    .btn-on:hover:not(:disabled) { background: #dcfce7; border-color: #86efac; }
    .btn-off { background: var(--red-bg); border-color: var(--red-border); color: var(--red); }
    .btn-off:hover:not(:disabled) { background: #fee2e2; border-color: #fca5a5; }
    .btn-primary { background: var(--orange); border-color: var(--orange); color: #ffffff; }
    .btn-primary:hover:not(:disabled) { background: var(--orange-hover); border-color: var(--orange-hover); }
    .btn-warn { background: var(--amber-bg); border-color: var(--amber-border); color: var(--amber); }
    .btn-warn:hover:not(:disabled) { background: #fef3c7; border-color: #fcd34d; }
    .btn-ghost { background: transparent; border-color: transparent; padding: 4px 6px; font-size: 0.78rem; color: var(--muted); }
    .btn-ghost:hover:not(:disabled) { background: #f3f4f6; color: var(--text); }
    .btn-danger-ghost { color: #dc2626; }
    .btn-danger-ghost:hover:not(:disabled) { background: var(--red-bg); color: var(--red); }
    .btn-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .btn-row .btn { flex: 1 1 120px; text-align: center; }
    .state-pill {
      font-size: 0.71rem; font-weight: 700; padding: 3px 8px; border-radius: 4px;
      text-transform: uppercase; letter-spacing: 0.03em; white-space: nowrap;
      border: 1px solid transparent;
    }
    .state-on { background: var(--green-bg); color: var(--green); border-color: var(--green-border); }
    .state-off { background: #f3f4f6; color: var(--muted); border-color: var(--border); }
    .state-wait { background: var(--amber-bg); color: var(--amber); border-color: var(--amber-border); }
    .countdown {
      font-size: 0.8rem; color: var(--amber); background: var(--amber-bg);
      border: 1px solid var(--amber-border); border-radius: 6px; padding: 7px 10px;
    }
    .logs {
      max-height: 240px; overflow-y: auto; display: flex;
      flex-direction: column; gap: 6px; font-size: 0.8rem;
    }
    .log-item {
      display: flex; justify-content: space-between; gap: 10px; padding: 8px 10px;
      border-radius: 6px; background: var(--card-2); border: 1px solid var(--border);
    }
    .log-time { color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
    .login-box {
      max-width: 400px; margin: 12vh auto 0; background: var(--card);
      border: 1px solid var(--border); border-radius: 10px; padding: 28px 24px;
      display: flex; flex-direction: column; gap: 14px;
      box-shadow: 0 8px 24px rgba(16, 24, 40, 0.08);
    }
    .login-box h1 { font-size: 1.25rem; font-weight: 700; color: var(--text); }
    .login-box p { font-size: 0.85rem; color: var(--muted); }
    input[type="password"], input[type="text"], select {
      width: 100%; background: #ffffff; color: var(--text);
      border: 1px solid var(--border-strong); border-radius: 6px; padding: 9px 12px;
      font-size: 0.92rem;
    }
    input[type="password"]:focus, input[type="text"]:focus, select:focus {
      outline: none; border-color: var(--orange); box-shadow: 0 0 0 3px rgba(246, 130, 31, 0.16);
    }
    label.field { display: flex; flex-direction: column; gap: 6px; font-size: 0.84rem; color: var(--muted); }
    label.field strong { color: var(--text); font-weight: 600; }
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(17, 24, 39, 0.45);
      display: flex; align-items: center; justify-content: center;
      padding: 16px; z-index: 60; backdrop-filter: blur(2px);
    }
    .modal {
      width: 100%; max-width: 460px; background: var(--card);
      border: 1px solid var(--border); border-radius: 10px; padding: 20px;
      display: flex; flex-direction: column; gap: 14px;
      box-shadow: 0 20px 50px rgba(17, 24, 39, 0.18);
    }
    .modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
    .modal-head h3 { font-size: 1.08rem; font-weight: 700; color: var(--text); }
    .modal-head p { font-size: 0.8rem; color: var(--muted); margin-top: 2px; }
    .pin-tip {
      background: var(--blue-bg); border: 1px solid var(--blue-border);
      border-radius: 6px; padding: 10px 12px; font-size: 0.8rem; color: var(--blue);
    }
    .pin-grid {
      display: flex; flex-wrap: wrap; gap: 6px;
    }
    .pin-tag {
      font-size: 0.71rem; padding: 3px 7px; border-radius: 4px;
      border: 1px solid var(--border); background: var(--card-2); color: var(--muted);
    }
    .pin-tag.free { border-color: var(--green-border); color: var(--green); background: var(--green-bg); font-weight: 600; }
    .pin-tag.used { opacity: 0.55; text-decoration: line-through; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
    .error-msg {
      color: var(--red); background: var(--red-bg); border: 1px solid var(--red-border);
      border-radius: 6px; padding: 8px 10px; font-size: 0.82rem; display: none;
    }
    .toast {
      position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%);
      background: #1d1f24; color: #ffffff; border: 1px solid #374151;
      border-radius: 8px; padding: 9px 15px; font-size: 0.83rem; font-weight: 500;
      box-shadow: 0 10px 25px rgba(17, 24, 39, 0.22); opacity: 0; pointer-events: none;
      transition: opacity 0.2s ease; z-index: 80;
    }
    .toast.show { opacity: 1; }
    .hidden { display: none !important; }
  </style>
</head>
<body>
  <div id="loginView" class="wrap hidden">
    <form id="loginForm" class="login-box">
      <h1>Kontrol IoT Zetta 3D</h1>
      <p>Masukkan password untuk mengelola relay server &amp; perangkat elektronik.</p>
      <div id="loginError" class="error-msg"></div>
      <input id="tokenInput" type="password" placeholder="Password" autocomplete="current-password" required />
      <button type="submit" class="btn btn-primary">Masuk</button>
    </form>
  </div>

  <div id="appView" class="wrap hidden">
    <header>
      <div class="title">
        <h1>Kontrol IoT Server &amp; Elektronik</h1>
        <p>iot.zetta3dofficialstore.com &bull; ESP32 + Modul Relay</p>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button id="installAppBtn" class="btn btn-primary hidden" style="padding:5px 11px;font-size:0.78rem;">+ Install App</button>
        <span id="onlineBadge" class="badge offline"><span class="dot"></span>ESP32 Offline</span>
        <button id="logoutBtn" class="btn btn-ghost">Keluar</button>
      </div>
    </header>

    <div class="device-bar">
      <span>Terakhir sinkron: <strong id="metaSeen">-</strong></span>
      <span>Sinyal Wi-Fi: <strong id="metaRssi">-</strong></span>
      <span>IP Lokal: <strong id="metaIp">-</strong></span>
      <span>Uptime: <strong id="metaUptime">-</strong></span>
      <span>Firmware: <strong id="metaFw">-</strong></span>
    </div>

    <div class="grid" id="serverGrid"></div>

    <div class="card" style="margin-bottom:16px;">
      <div class="card-head">
        <div>
          <h2>Perangkat Elektronik</h2>
          <div class="sub" id="elecSubtitle">Pin aman ESP32 terpakai: 0 / 10 (GPIO 16-19 khusus server)</div>
        </div>
        <button id="openAddModalBtn" class="btn btn-primary">+ Tambah Perangkat</button>
      </div>
      <div class="grid" id="electronicGrid" style="margin-bottom:0;"></div>
    </div>

    <div class="card">
      <div class="card-head">
        <div>
          <h2>Riwayat Aktivitas</h2>
          <div class="sub">40 kejadian terakhir di Durable Object</div>
        </div>
        <button id="refreshBtn" class="btn btn-ghost">Segarkan</button>
      </div>
      <div id="logList" class="logs"></div>
    </div>
  </div>

  <!-- Popup Tambah Perangkat Elektronik -->
  <div id="addModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="addModalTitle">
    <form id="addDeviceForm" class="modal">
      <div class="modal-head">
        <div>
          <h3 id="addModalTitle">Tambah Perangkat Elektronik</h3>
          <p>Pilih nama perangkat dan pin GPIO aman ESP32 yang tersedia.</p>
        </div>
        <button type="button" id="closeAddModalBtn" class="btn btn-ghost" aria-label="Tutup">&times;</button>
      </div>

      <div id="addError" class="error-msg"></div>

      <label class="field">
        <strong>Nama Perangkat</strong>
        <input id="newDeviceName" type="text" maxlength="40" placeholder="Contoh: Lampu Ruang Server, Kipas Exhaust" required />
      </label>

      <label class="field">
        <strong>Pilih Pin GPIO ESP32</strong>
        <select id="newDevicePin" required></select>
      </label>

      <div id="pinTip" class="pin-tip"></div>

      <div>
        <div style="font-size:0.75rem;color:var(--muted);margin-bottom:6px;">Peta pin elektronik ESP32 DevKit V1 (hijau = kosong, dicoret = terpakai):</div>
        <div id="pinPoolTags" class="pin-grid"></div>
      </div>

      <div class="modal-actions">
        <button type="button" id="cancelAddModalBtn" class="btn">Batal</button>
        <button type="submit" id="submitAddDeviceBtn" class="btn btn-primary">Simpan Perangkat</button>
      </div>
    </form>
  </div>

  <div id="toast" class="toast"></div>

  <script>
    const loginView = document.getElementById("loginView");
    const appView = document.getElementById("appView");
    const loginForm = document.getElementById("loginForm");
    const loginError = document.getElementById("loginError");
    const tokenInput = document.getElementById("tokenInput");
    const logoutBtn = document.getElementById("logoutBtn");
    const refreshBtn = document.getElementById("refreshBtn");
    const serverGrid = document.getElementById("serverGrid");
    const electronicGrid = document.getElementById("electronicGrid");
    const elecSubtitle = document.getElementById("elecSubtitle");
    const openAddModalBtn = document.getElementById("openAddModalBtn");
    const addModal = document.getElementById("addModal");
    const addDeviceForm = document.getElementById("addDeviceForm");
    const closeAddModalBtn = document.getElementById("closeAddModalBtn");
    const cancelAddModalBtn = document.getElementById("cancelAddModalBtn");
    const newDeviceName = document.getElementById("newDeviceName");
    const newDevicePin = document.getElementById("newDevicePin");
    const pinTip = document.getElementById("pinTip");
    const pinPoolTags = document.getElementById("pinPoolTags");
    const addError = document.getElementById("addError");
    const submitAddDeviceBtn = document.getElementById("submitAddDeviceBtn");
    const logList = document.getElementById("logList");
    const onlineBadge = document.getElementById("onlineBadge");
    const toastEl = document.getElementById("toast");

    let latestState = null, pollTimer = null, toastTimer = null;

    function showToast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2800);
    }
    function escapeHtml(s) {
      return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }
    function formatTime(ts) {
      if (!ts) return "-";
      return new Date(ts).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    }
    function formatRelative(ts, now) {
      if (!ts) return "Belum pernah";
      const d = Math.max(0, Math.floor((now - ts) / 1000));
      if (d < 5) return "Baru saja";
      if (d < 60) return d + " dtk lalu";
      if (d < 3600) return Math.floor(d / 60) + " mnt lalu";
      return Math.floor(d / 3600) + " jam lalu";
    }
    function formatUptime(sec) {
      if (sec === null || sec === undefined) return "-";
      const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
      if (h > 0) return h + "j " + m + "m";
      if (m > 0) return m + "m " + s + "d";
      return s + "d";
    }
    async function api(path, options = {}) {
      const res = await fetch(path, {
        ...options,
        headers: { "Content-Type": "application/json", ...(options.headers || {}) },
        credentials: "same-origin",
      });
      if (res.status === 401) { showLogin(); throw new Error("UNAUTHORIZED"); }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Permintaan gagal (" + res.status + ")");
      return data;
    }
    function showLogin() { stopPolling(); appView.classList.add("hidden"); loginView.classList.remove("hidden"); }
    function showApp() { loginView.classList.add("hidden"); appView.classList.remove("hidden"); startPolling(); }
    function getRelay(id) { return latestState ? latestState.relays.find(r => r.id === id) || null : null; }

    function updatePinTip() {
      const opt = newDevicePin.options[newDevicePin.selectedIndex];
      if (!opt || !opt.value) {
        pinTip.innerHTML = "Semua pin GPIO aman ESP32 sudah terpakai. Hapus salah satu perangkat untuk mengosongkan pin.";
        return;
      }
      pinTip.innerHTML =
        "Hubungkan pin <strong>IN</strong> relay baru ke <strong>GPIO " +
        escapeHtml(opt.value) +
        "</strong> di ESP32. Setelah disimpan, ESP32 (firmware v1.1.0+) otomatis mengenali pin ini tanpa perlu re-flash!";
    }

    function openAddModal() {
      if (!latestState) return;
      addError.style.display = "none";
      newDeviceName.value = "";
      const pool = latestState.gpioPool || [];
      const freePins = pool.filter(g => !g.usedBy);

      newDevicePin.innerHTML = pool.map(g => {
        if (g.usedBy) {
          return '<option value="' + g.pin + '" disabled>GPIO ' + g.pin + ' &mdash; Dipakai: ' + escapeHtml(g.usedLabel || g.usedBy) + '</option>';
        }
        return '<option value="' + g.pin + '">GPIO ' + g.pin + ' &mdash; ' + escapeHtml(g.note) + '</option>';
      }).join("");

      if (freePins.length > 0) {
        newDevicePin.value = String(freePins[0].pin);
        submitAddDeviceBtn.disabled = false;
      } else {
        submitAddDeviceBtn.disabled = true;
      }

      pinPoolTags.innerHTML = pool.map(g => (
        '<span class="pin-tag ' + (g.usedBy ? "used" : "free") + '">GPIO ' + g.pin + '</span>'
      )).join("");

      updatePinTip();
      addModal.classList.remove("hidden");
      setTimeout(() => newDeviceName.focus(), 50);
    }

    function closeAddModal() {
      addModal.classList.add("hidden");
    }

    function renderState(state) {
      latestState = state;
      const dev = state.device;
      onlineBadge.className = "badge " + (dev.online ? "online" : "offline");
      onlineBadge.innerHTML = '<span class="dot"></span>' + (dev.online ? "ESP32 Online" : "ESP32 Offline");
      document.getElementById("metaSeen").textContent = formatRelative(dev.lastSeenAt, state.serverTime);
      document.getElementById("metaRssi").textContent = dev.rssi !== null ? dev.rssi + " dBm" : "-";
      document.getElementById("metaIp").textContent = dev.ip || "-";
      document.getElementById("metaUptime").textContent = formatUptime(dev.uptimeSec);
      document.getElementById("metaFw").textContent = dev.fwVersion || "-";

      const servers = [
        { key: "server1", title: "PC Server 1", pwr: "server1_power", btn: "server1_pwr_btn" },
        { key: "server2", title: "PC Server 2", pwr: "server2_power", btn: "server2_pwr_btn" },
      ];
      serverGrid.innerHTML = servers.map(s => {
        const pwr = getRelay(s.pwr);
        const btn = getRelay(s.btn);
        const pwrPin = pwr && pwr.gpioPin ? pwr.gpioPin : "-";
        const btnPin = btn && btn.gpioPin ? btn.gpioPin : "-";
        const desiredOn = pwr && pwr.desiredState === 1;
        const reportedOn = pwr && pwr.reportedState === 1;
        const syncing = pwr && pwr.desiredState !== pwr.reportedState;
        const pendingBootAt = state.pendingBoots && state.pendingBoots[s.key];
        const pendingCmd = state.pendingCommands.some(c => c.relayId === s.btn);
        const pillClass = syncing ? "state-wait" : desiredOn ? "state-on" : "state-off";
        const pillText = syncing ? (desiredOn ? "Menunggu ON" : "Menunggu OFF") : (desiredOn ? "ON" : "OFF");
        const bootHtml = pendingBootAt
          ? '<div class="countdown">Auto-boot berjalan: tombol power akan ditekan dalam ' + Math.max(1, Math.ceil((pendingBootAt - state.serverTime) / 1000)) + ' detik...</div>'
          : "";
        return (
          '<div class="card">' +
            '<div class="card-head">' +
              '<div>' +
                '<h2>' + escapeHtml(s.title) + '</h2>' +
                '<div class="sub">Listrik: <span class="pin-chip">GPIO ' + pwrPin + '</span> &nbsp; Power: <span class="pin-chip">GPIO ' + btnPin + '</span></div>' +
              '</div>' +
              '<span class="state-pill ' + pillClass + '">' + pillText + '</span>' +
            '</div>' +
            '<div class="row">' +
              '<div class="row-label">' +
                '<span class="name">' + escapeHtml(pwr ? pwr.label : "Listrik Utama") + '</span>' +
                '<span class="meta">Aktual ESP32: ' + (reportedOn ? "ON" : "OFF") + '</span>' +
              '</div>' +
              '<button class="btn ' + (desiredOn ? "btn-off" : "btn-on") + '" data-action="toggle-power" data-relay="' + s.pwr + '" data-state="' + (!desiredOn) + '">' + (desiredOn ? "Matikan Listrik" : "Nyalakan Listrik") + '</button>' +
            '</div>' +
            bootHtml +
            '<div class="btn-row">' +
              '<button class="btn btn-primary" data-action="auto-boot" data-server="' + s.key + '" ' + (pendingBootAt ? "disabled" : "") + '>Auto-Boot</button>' +
              '<button class="btn" data-action="pulse" data-relay="' + s.btn + '" data-force="false">' + (pendingCmd ? "Mengirim..." : "Tekan Power (0.5d)") + '</button>' +
              '<button class="btn btn-warn" data-action="pulse" data-relay="' + s.btn + '" data-force="true">Force Off (5d)</button>' +
            '</div>' +
          '</div>'
        );
      }).join("");

      const electronics = state.relays.filter(r => r.groupName === "electronic");
      const maxE = state.maxElectronics || 10;
      const usedE = electronics.length;
      elecSubtitle.textContent = "Pin aman ESP32 terpakai: " + usedE + " / " + maxE + " (GPIO 16, 17, 18, 19 khusus server)";
      openAddModalBtn.disabled = usedE >= maxE;
      openAddModalBtn.textContent = usedE >= maxE ? "Pin Penuh (" + usedE + "/" + maxE + ")" : "+ Tambah Perangkat";

      if (electronics.length === 0) {
        electronicGrid.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;">Belum ada perangkat elektronik. Klik <strong>+ Tambah Perangkat</strong> untuk menambahkan.</div>';
      } else {
        electronicGrid.innerHTML = electronics.map(r => {
          const desiredOn = r.desiredState === 1;
          const reportedOn = r.reportedState === 1;
          const syncing = r.desiredState !== r.reportedState;
          const pillClass = syncing ? "state-wait" : desiredOn ? "state-on" : "state-off";
          const pillText = syncing ? "Sinkron..." : desiredOn ? "ON" : "OFF";
          return (
            '<div class="row">' +
              '<div class="row-label">' +
                '<span class="name">' +
                  escapeHtml(r.label) +
                  ' <span class="pin-chip">GPIO ' + r.gpioPin + '</span>' +
                  ' <button class="btn btn-ghost" data-action="rename" data-relay="' + escapeHtml(r.id) + '" data-label="' + escapeHtml(r.label) + '" title="Ganti nama">&#9998;</button>' +
                  ' <button class="btn btn-ghost btn-danger-ghost" data-action="delete-device" data-relay="' + escapeHtml(r.id) + '" data-label="' + escapeHtml(r.label) + '" data-pin="' + r.gpioPin + '" title="Hapus perangkat">&times;</button>' +
                '</span>' +
                '<span class="meta">' + escapeHtml(r.id) + ' &bull; Aktual ESP32: ' + (reportedOn ? "ON" : "OFF") + '</span>' +
              '</div>' +
              '<div style="display:flex;align-items:center;gap:8px;">' +
                '<span class="state-pill ' + pillClass + '">' + pillText + '</span>' +
                '<button class="btn ' + (desiredOn ? "btn-off" : "btn-on") + '" data-action="toggle-latch" data-relay="' + escapeHtml(r.id) + '" data-state="' + (!desiredOn) + '">' + (desiredOn ? "OFF" : "ON") + '</button>' +
              '</div>' +
            '</div>'
          );
        }).join("");
      }

      logList.innerHTML = (!state.logs || state.logs.length === 0)
        ? '<div style="color:var(--muted);">Belum ada aktivitas.</div>'
        : state.logs.map(l => '<div class="log-item"><span><strong>' + escapeHtml(l.actor) + '</strong> &middot; ' + escapeHtml(l.detail) + '</span><span class="log-time">' + formatTime(l.ts) + '</span></div>').join("");
    }

    async function fetchState() {
      try { renderState(await api("/api/state", { method: "GET" })); }
      catch (err) { if (err.message !== "UNAUTHORIZED") console.error(err); }
    }
    async function togglePower(relayId, targetState) {
      if (!targetState && !confirm("PERINGATAN: Anda akan memutus listrik AC 220V ke PC Server.\\nPastikan OS sudah shutdown dengan aman!\\n\\nLanjutkan?")) return;
      await toggleLatch(relayId, targetState);
    }
    async function toggleLatch(relayId, targetState) {
      try {
        const data = await api("/api/relay", { method: "POST", body: JSON.stringify({ relayId, action: "set", state: targetState }) });
        renderState(data.state);
        showToast(relayId + " diset ke " + (targetState ? "ON" : "OFF"));
      } catch (err) { showToast(err.message); }
    }
    async function pulseBtn(relayId, force) {
      if (force && !confirm("PERINGATAN: Tombol power akan ditahan selama 5 detik (Force Shutdown).\\nGunakan hanya jika server hang.\\n\\nLanjutkan?")) return;
      try {
        const data = await api("/api/relay", { method: "POST", body: JSON.stringify({ relayId, action: "pulse", force }) });
        renderState(data.state);
        showToast(force ? "Perintah Force Off (5 dtk) dikirim" : "Perintah tekan tombol power dikirim");
      } catch (err) { showToast(err.message); }
    }
    async function autoBoot(server) {
      if (!confirm("Auto-Boot " + server.toUpperCase() + ":\\n1. Listrik utama dinyalakan ON.\\n2. Tunggu jeda 5 detik.\\n3. Tombol power ditekan otomatis (0.5 dtk).\\n\\nLanjutkan?")) return;
      try {
        const data = await api("/api/boot", { method: "POST", body: JSON.stringify({ server }) });
        renderState(data.state);
        showToast("Auto-boot " + server + " dimulai");
      } catch (err) { showToast(err.message); }
    }
    async function renameRelay(relayId, currentName) {
      const next = prompt("Masukkan nama baru:", currentName);
      if (!next || next.trim() === currentName) return;
      try {
        const data = await api("/api/rename", { method: "POST", body: JSON.stringify({ relayId, label: next.trim() }) });
        renderState(data.state);
        showToast("Nama berhasil diperbarui");
      } catch (err) { showToast(err.message); }
    }
    async function deleteDevice(relayId, label, pin) {
      if (!confirm('Hapus perangkat "' + label + '" (GPIO ' + pin + ')?\\nPin GPIO ' + pin + ' akan kembali tersedia.')) return;
      try {
        const data = await api("/api/devices/delete", { method: "POST", body: JSON.stringify({ relayId }) });
        renderState(data.state);
        showToast('Perangkat "' + label + '" dihapus');
      } catch (err) { showToast(err.message); }
    }

    appView.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn || btn.disabled) return;
      const a = btn.dataset.action;
      if (a === "toggle-power") togglePower(btn.dataset.relay, btn.dataset.state === "true");
      else if (a === "toggle-latch") toggleLatch(btn.dataset.relay, btn.dataset.state === "true");
      else if (a === "pulse") pulseBtn(btn.dataset.relay, btn.dataset.force === "true");
      else if (a === "auto-boot") autoBoot(btn.dataset.server);
      else if (a === "rename") renameRelay(btn.dataset.relay, btn.dataset.label || "");
      else if (a === "delete-device") deleteDevice(btn.dataset.relay, btn.dataset.label || "", btn.dataset.pin || "");
    });

    openAddModalBtn.addEventListener("click", openAddModal);
    closeAddModalBtn.addEventListener("click", closeAddModal);
    cancelAddModalBtn.addEventListener("click", closeAddModal);
    newDevicePin.addEventListener("change", updatePinTip);
    addModal.addEventListener("click", (e) => { if (e.target === addModal) closeAddModal(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !addModal.classList.contains("hidden")) closeAddModal(); });

    addDeviceForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      addError.style.display = "none";
      const label = newDeviceName.value.trim();
      const gpioPin = Number(newDevicePin.value);
      if (!label) {
        addError.textContent = "Nama perangkat wajib diisi.";
        addError.style.display = "block";
        return;
      }
      submitAddDeviceBtn.disabled = true;
      try {
        const data = await api("/api/devices/add", {
          method: "POST",
          body: JSON.stringify({ label, gpioPin }),
        });
        renderState(data.state);
        closeAddModal();
        showToast('Ditambahkan: "' + data.device.label + '" di GPIO ' + data.device.gpioPin);
      } catch (err) {
        addError.textContent = err.message;
        addError.style.display = "block";
      } finally {
        submitAddDeviceBtn.disabled = false;
      }
    });

    function startPolling() { stopPolling(); fetchState(); pollTimer = setInterval(() => { if (!document.hidden) fetchState(); }, 2500); }
    function stopPolling() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault(); loginError.style.display = "none";
      try {
        const r = await fetch("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: tokenInput.value.trim() }),
          credentials: "same-origin",
        });
        if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || "Password salah"); }
        tokenInput.value = ""; showApp();
      } catch (err) { loginError.textContent = err.message; loginError.style.display = "block"; }
    });
    logoutBtn.addEventListener("click", async () => { await fetch("/api/logout", { method: "POST", credentials: "same-origin" }); showLogin(); });
    refreshBtn.addEventListener("click", fetchState);

    // PWA Service Worker & Install App button
    const installAppBtn = document.getElementById("installAppBtn");
    let deferredInstallPrompt = null;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (installAppBtn) installAppBtn.classList.remove("hidden");
    });
    if (installAppBtn) {
      installAppBtn.addEventListener("click", async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === "accepted") {
          installAppBtn.classList.add("hidden");
          showToast("Aplikasi sedang dipasang ke layar utama");
        }
        deferredInstallPrompt = null;
      });
    }
    window.addEventListener("appinstalled", () => {
      if (installAppBtn) installAppBtn.classList.add("hidden");
      showToast("Aplikasi Kontrol IoT Zetta 3D terpasang!");
    });

    (async () => { try { renderState(await api("/api/state", { method: "GET" })); showApp(); } catch (_) { showLogin(); } })();
  </script>
</body>
</html>`;
}
