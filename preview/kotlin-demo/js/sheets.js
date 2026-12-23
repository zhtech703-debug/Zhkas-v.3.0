/* Bottom sheets, capture simulation, confirm modal.
   Liquid Glass (Rajo Glass) + Wabi aesthetic. Uses global `state` from core.js. */

function makeDraft(opts = {}) {
  const type = opts.type || 'expense';
  let account = opts.account || 'later';
  let toAccount = opts.toAccount || '';
  if (type === 'transfer') {
    if (!getAccount(account)) account = state.accounts[0]?.id || 'bca';
    if (!getAccount(toAccount) || toAccount === account) toAccount = (state.accounts.find((a) => a.id !== account) || {}).id || '';
  }
  return {
    mode: 'add',
    id: null,
    type,
    digits: opts.digits || '',
    name: opts.name || '',
    category: opts.category || (type === 'income' ? 'pemasukan' : type === 'transfer' ? 'transfer' : 'makan'),
    account,
    toAccount,
    route: opts.route || 'hutang',
    note: opts.note || '',
    debtId: opts.debtId || null,
    capture: null,
    result: null
  };
}

function makeDraftFromTx(tx) {
  const route = tx.type === 'income' && tx.category === 'hutang' ? 'piutang' : 'hutang';
  let account = tx.account || 'later';
  let toAccount = tx.toAccount || '';
  if (tx.type === 'transfer') {
    if (!getAccount(account)) account = state.accounts[0]?.id || 'bca';
    if (!getAccount(toAccount) || toAccount === account) toAccount = (state.accounts.find((a) => a.id !== account) || {}).id || '';
  }
  return {
    mode: 'edit',
    id: tx.id,
    type: tx.type === 'income' && tx.category === 'hutang' ? 'expense' : tx.type,
    digits: String(tx.amount),
    name: tx.name,
    category: tx.category,
    account,
    toAccount,
    route,
    note: tx.note || '',
    debtId: tx.debtId || null,
    capture: null,
    result: null
  };
}

function openSheet(type, opts = {}) {
  state.sheet = { type, open: false, ...opts };
  mountSheet(true);
}

function updateSheet() {
  if (state.sheet) mountSheet(false);
}

function closeSheet() {
  clearTimeout(state.captureTimer);
  const root = $('#sheetRoot');
  if (!root) { state.sheet = null; return; }
  root.classList.remove('show', 'dragging');
  state.sheet = null;
  setTimeout(() => { if (!state.sheet) root.innerHTML = ''; }, 560);
}

function mountSheet(animate) {
  const root = $('#sheetRoot');
  if (!root) return;
  if (!state.sheet) { root.innerHTML = ''; root.classList.remove('show', 'dragging'); return; }
  root.innerHTML = `<div class="sheet-backdrop" data-action="close-sheet"></div>${sheetHTML()}`;
  bindSheetDrag();
  if (animate) {
    root.classList.remove('show');
    requestAnimationFrame(() => requestAnimationFrame(() => { if (state.sheet) root.classList.add('show'); }));
  } else {
    root.classList.add('show');
  }
  const body = root.querySelector('.sheet-body');
  if (body && state.sheet.scrollTop) body.scrollTop = state.sheet.scrollTop;
}

function bindSheetDrag() {
  const root = $('#sheetRoot');
  const handle = root?.querySelector('.sheet-handle');
  const head = root?.querySelector('.sheet-head');
  const sheet = root?.querySelector('.sheet');
  if (!handle || !sheet) return;
  let startY = 0, lastY = 0, lastT = 0, dy = 0, vel = 0, dragging = false, active = false, zone = null;
  const start = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest?.('button, input, textarea, select, a, label')) return;
    active = true; zone = e.currentTarget; startY = lastY = e.clientY; lastT = performance.now(); dy = 0; vel = 0;
    try { zone.setPointerCapture(e.pointerId); } catch (_) { /* opsional */ }
  };
  const move = (e) => {
    if (!active) return;
    const raw = e.clientY - startY;
    dy = raw > 0 ? raw : raw * 0.18; // tarik ke atas pakai redaman karet
    const now = performance.now();
    const dt = Math.max(1, now - lastT);
    vel = 0.7 * ((e.clientY - lastY) / dt) + 0.3 * vel;
    lastY = e.clientY; lastT = now;
    if (Math.abs(dy) > 6) {
      dragging = true;
      root.classList.add('dragging');
      root.style.setProperty('--drag', String(Math.min(1, Math.max(0, dy / 320))));
      sheet.style.transform = `translateY(${Math.max(-10, dy)}px) scale(${(1 - Math.min(0.04, Math.max(0, dy) / 3000)).toFixed(4)})`;
    }
  };
  const finish = () => {
    if (!active) return; active = false;
    const shouldClose = dragging && dy > 0 && (dy > 96 || vel > 0.65);
    root.classList.remove('dragging');
    root.style.removeProperty('--drag');
    if (shouldClose) {
      sheet.style.transform = '';
      closeSheet();
    } else {
      sheet.style.transform = '';
    }
    dragging = false; dy = 0; vel = 0;
  };
  [handle, head].filter(Boolean).forEach((z) => {
    z.addEventListener('pointerdown', start);
    z.addEventListener('pointermove', move);
    z.addEventListener('pointerup', finish);
    z.addEventListener('pointercancel', finish);
  });
}

function sheetHead(title, sub) {
  return `<div class="sheet-handle"><i></i></div>
  <div class="sheet-head">
    <div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>
    <button class="icon-btn glass-btn" data-action="close-sheet" aria-label="Tutup">${icon('close')}</button>
  </div>`;
}

function sheetHTML() {
  const s = state.sheet;
  switch (s.type) {
    case 'add': return addSheetHTML();
    case 'detail': return detailSheetHTML();
    case 'cloud': return cloudSheetHTML();
    case 'notif': return notifSheetHTML();
    case 'budget': return budgetSheetHTML();
    case 'account': return accountSheetHTML();
    case 'privacy': return privacySheetHTML();
    case 'about': return aboutSheetHTML();
    case 'debt': return debtSheetHTML();
    case 'budget-edit': return budgetEditSheetHTML();
    case 'profile': return profileSheetHTML();
    case 'templates': return templatesSheetHTML();
    case 'subs': return subsSheetHTML();
    case 'export': return exportSheetHTML();
    case 'import': return importSheetHTML();
    case 'account-add': return accountAddSheetHTML();
    default: return '';
  }
}

/* ------------------------------- ADD / EDIT ------------------------------- */

function addSheetHTML() {
  const s = state.sheet;
  const d = s.draft;
  const isEdit = d.mode === 'edit';

  if (d.capture) {
    const scanning = d.capture === 'scan';
    return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="${scanning ? 'Memindai struk' : 'Mencatat suara'}">
      ${sheetHead(scanning ? 'Scan Struk' : 'Catat Suara', scanning ? 'ML Kit OCR · diproses di perangkat' : 'Pengenalan suara perangkat · parser lokal')}
      <div class="sheet-body">
        ${scanning
          ? `<div class="capture-stage">
              <span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>
              <div class="receipt"><i></i><i></i><i></i><i></i><b>Rp 47.300</b></div>
              <div class="scanline"></div>
            </div>
            <div class="capture-status"><span class="spin"></span> Membaca struk di perangkat...</div>
            <div class="hint-card glass-card">${icon('shield')}<div><b>Tanpa unggah foto.</b> Teks struk dibaca lokal dengan ML Kit (fallback Tesseract), lalu hasilnya masuk ke form untuk kamu periksa.</div></div>`
          : `<div class="voice-stage">
              <div class="voice-ripple"></div><div class="voice-ripple r2"></div><div class="voice-ripple r3"></div>
              <div class="voice-orb"></div>
            </div>
            <div class="capture-status"><span class="spin"></span> Mendengarkan "beli kopi susu 25 ribu"...</div>
            <div class="hint-card glass-card">${icon('mic')}<div><b>Di build Kotlin:</b> memakai SpeechRecognizer bawaan Android (bisa online/offline sesuai layanan perangkat) dan parser nominal lokal. Tidak ada audio yang dikirim ke server ZhKas.</div></div>`}
      </div>
    </div>`;
  }

  const typeIdx = d.type === 'expense' ? 0 : d.type === 'income' ? 1 : 2;
  const showCats = d.type === 'expense';
  const isTransfer = d.type === 'transfer';
  const amountText = d.digits ? Number(d.digits).toLocaleString('id-ID') : '0';
  const activeCat = d.category === 'hutang' && d.route === 'piutang' ? 'piutang' : d.category;
  const catsHtml = showCats ? `
      <div class="field" style="margin-bottom:6px"><label>Kategori</label></div>
      <div class="cat-grid glass-card" style="padding:10px;border-radius:18px;margin-bottom:12px">
        ${PICKER_CATS.map((key) => {
          const c = CATS[key];
          return `<button class="cat-cell ${activeCat === key ? 'on' : ''}" style="--c:${c.color}" data-action="cat" data-cat="${key}">
            <span class="cat-ico" style="--c:${c.color}">${icon(c.icon)}</span><span>${c.label}</span>
          </button>`;
        }).join('')}
      </div>
    ${d.category === 'hutang' ? `<div class="debt-route glass-card">
      <p>${icon('handCoins')} Routing pinjaman — pilih arah uang</p>
      <button class="chip ${d.route === 'hutang' ? 'on' : ''}" data-action="route" data-route="hutang">Hutang (keluar)</button>
      <button class="chip ${d.route === 'piutang' ? 'on' : ''}" data-action="route" data-route="piutang">Piutang (kembali)</button>
    </div>` : ''}` : isTransfer ? `
    <div class="transfer-route">
      <div class="field" style="margin-bottom:6px"><label>Dari akun</label></div>
      <div class="acct-row" style="margin-bottom:10px">
        ${state.accounts.map((a) => `<button class="acct-chip ${d.account === a.id ? 'on' : ''}" data-action="account" data-account="${a.id}"><i style="--c:${WALLET_DOT[a.id] || '#94a3b8'}"></i>${esc(a.name)}</button>`).join('')}
      </div>
      <div class="field" style="margin-bottom:6px"><label>Ke akun</label></div>
      <div class="acct-row" style="margin-bottom:8px">
        ${state.accounts.filter((a) => a.id !== d.account).map((a) => `<button class="acct-chip ${d.toAccount === a.id ? 'on' : ''}" data-action="to-account" data-account="${a.id}"><i style="--c:${WALLET_DOT[a.id] || '#94a3b8'}"></i>${esc(a.name)}</button>`).join('')}
      </div>
      <div class="hint-card glass-card">${icon('swap')}<div><b>${esc(accountName(d.account))} → ${esc(accountName(d.toAccount))}</b> Saldo asal berkurang dan saldo tujuan bertambah. Transfer tercatat di riwayat kedua rekening, tidak dihitung sebagai pengeluaran.</div></div>
    </div>` : `
    <div class="hint-card glass-card" style="margin-bottom:12px">${icon('arrowDown')}<div><b>Pemasukan.</b> Kategori otomatis "Pemasukan"; bisa diubah nanti di detail transaksi.</div></div>`;

  const sourcePicker = isTransfer ? '' : `
      <div class="field" style="margin-bottom:6px"><label>Sumber dana <span style="text-transform:none;letter-spacing:0;color:var(--faint)">· opsional</span></label></div>
      <div class="acct-row">
        ${state.accounts.map((a) => `<button class="acct-chip ${d.account === a.id ? 'on' : ''}" data-action="account" data-account="${a.id}"><i style="--c:${WALLET_DOT[a.id] || '#94a3b8'}"></i>${esc(a.name)}</button>`).join('')}
        <button class="acct-chip later ${d.account === 'later' ? 'on' : ''}" data-action="account" data-account="later">Diatur nanti</button>
      </div>`;

  const footer = isEdit
    ? `<div class="sheet-foot">
        <button class="btn danger glass-btn danger" data-action="delete-tx" data-id="${d.id}" aria-label="Hapus transaksi" style="padding:0 12px;height:40px;border-radius:14px;font-size:12px">${icon('trash')} Hapus</button>
        <button class="btn primary glass-btn primary grow" data-action="save-tx" style="height:40px;border-radius:14px">${icon('check')} Simpan Perubahan</button>
      </div>`
    : `<div class="sheet-foot">
        <button class="btn primary glass-btn primary grow" data-action="save-tx">${icon('check')} ${isTransfer ? 'Simpan Transfer' : 'Simpan Transaksi'}</button>
      </div>`;

  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="${isEdit ? 'Edit transaksi' : 'Catat transaksi baru'}">
    ${sheetHead(isEdit ? 'Edit Transaksi' : 'Catat Transaksi', isEdit ? 'Perbarui nominal, akun, atau kategori' : 'Pilih jenis lalu isi nominal')}
    <div class="sheet-body">
      <div class="seg type-seg" style="--n:3;--idx:${typeIdx}">
        <div class="seg-thumb"></div>
        <button class="${d.type === 'expense' ? 'on' : ''}" data-action="set-type" data-type="expense">Pengeluaran</button>
        <button class="${d.type === 'income' ? 'on' : ''}" data-action="set-type" data-type="income">Pemasukan</button>
        <button class="${d.type === 'transfer' ? 'on' : ''}" data-action="set-type" data-type="transfer">Transfer</button>
      </div>

      <div class="amount-box glass-card">
        <span>Nominal</span>
        ${d.digits ? `<button type="button" class="amt-clear" data-action="key" data-k="clear">Reset</button>` : ''}
        <div class="amount-display num" id="amountDisplay">Rp ${amountText}</div>
        <small>${d.digits ? 'Ketuk Simpan bila sudah benar' : 'Masukkan nominal dengan keypad'}</small>
      </div>

      <div class="keypad" role="group" aria-label="Keypad nominal">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="key num glass-btn" data-action="key" data-k="${n}">${n}</button>`).join('')}
        <button class="key glass-btn" data-action="key" data-k="del" aria-label="Hapus digit">${icon('backspace')}</button>
        <button class="key num glass-btn" data-action="key" data-k="000">000</button>
        <button class="key num glass-btn" data-action="key" data-k="0">0</button>
      </div>

      ${d.result ? `<div class="result-card glass-card"><span class="ri">${icon(d.result.kind === 'scan' ? 'scan' : 'mic')}</span><div><b>${esc(d.result.title)}</b><span>${esc(d.result.detail)}</span></div></div>` : ''}
      ${d.debtId ? `<div class="result-card debt-link glass-card"><span class="ri">${icon('handCoins')}</span><div><b>Tautan pembayaran hutang</b><span>Nominal akan mengurangi sisa ${esc(getDebt(d.debtId)?.name || 'catatan')} dan bisa diedit dari halaman Akun.</span></div></div>` : ''}

      <div class="sec-line"><span class="field-label">Template Pos</span><button class="link-mini" data-action="open-templates">Kelola</button></div>
      <div class="templates">
        ${state.templates.length ? state.templates.map((t, i) => `<button class="tpl glass-btn" data-action="tpl" data-i="${i}"><b>${esc(t.name)}</b><span>${CATS[t.category]?.label || 'Lain-lain'} · ${t.amount ? fmt(Number(t.amount)) : 'Isi nominal'}</span></button>`).join('') : `<span class="templates-empty">Belum ada template. Ketuk Kelola untuk menambah.</span>`}
      </div>

      <div class="field"><label>Nama / merchant</label><input class="input" id="txName" type="text" placeholder="${d.type === 'income' ? 'Contoh: Gaji, bonus, freelance' : isTransfer ? 'Contoh: Pindah dana ke blu' : 'Contoh: Warung Bu Sri'}" value="${esc(d.name)}" autocomplete="off" /></div>

      ${catsHtml}

      ${sourcePicker}

      <div class="tool-row">
        <button class="tool-btn glass-btn" data-action="quick-scan"><span class="ti">${icon('scan')}</span><div><b>Scan Struk</b><span>ML Kit · offline</span></div></button>
        <button class="tool-btn voice glass-btn" data-action="quick-voice"><span class="ti">${icon('mic')}</span><div><b>Catat Suara</b><span>Parser lokal</span></div></button>
      </div>

      <div class="field" style="margin-bottom:4px"><label>Catatan</label><input class="input" id="txNote" type="text" placeholder="Opsional — mis. 3 item, kopi kenangan" value="${esc(d.note)}" autocomplete="off" /></div>
    </div>
    ${footer}
  </div>`;
}

/* ------------------------------- CAPTURE SIMULATION ------------------------------- */

function startCapture(kind) {
  if (!state.sheet || state.sheet.type !== 'add') return;
  const d = state.sheet.draft;
  d.capture = kind;
  d.result = null;
  updateSheet();
  clearTimeout(state.captureTimer);
  state.captureTimer = setTimeout(() => {
    if (!state.sheet || state.sheet.type !== 'add') return;
    const dd = state.sheet.draft;
    dd.capture = null;
    if (kind === 'scan') {
      dd.name = dd.name || 'Indomaret Sudirman';
      dd.digits = dd.digits || '47300';
      dd.category = 'makan';
      dd.result = { kind: 'scan', title: 'Struk terbaca · 3 item', detail: 'Indomaret Sudirman · Rp 47.300 · ML Kit on-device' };
    } else {
      dd.name = dd.name || 'Kopi susu';
      dd.digits = dd.digits || '25000';
      dd.category = 'makan';
      dd.result = { kind: 'voice', title: '"beli kopi susu 25 ribu"', detail: 'Parser lokal: nominal 25.000 · merchant Kopi Susu' };
    }
    updateSheet();
    showToast(kind === 'scan' ? 'Struk terbaca — periksa hasilnya' : 'Suara dikenali — periksa hasilnya');
  }, 2200);
}

/* ------------------------------- DETAIL ------------------------------- */

function detailSheetHTML() {
  const tx = state.sheet.draft || {};
  const amount = tx.digits ? Number(tx.digits) : (tx.amount || 0);
  const info = CATS[tx.category] || CATS.lainnya;
  const isTrf = tx.type === 'transfer';
  const typeLabel = isTrf ? 'Transfer' : tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran';
  const typeColor = isTrf ? 'var(--accent)' : tx.type === 'income' ? 'var(--pos)' : 'var(--neg)';
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Detail Transaksi">
    ${sheetHead('Detail Transaksi', 'Lihat semua detail transaksi')}
    <div class="sheet-body" style="display:grid;gap:14px">
      <div class="glass-card" style="padding:20px;border-radius:28px;text-align:center">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;color:var(--mut);margin-bottom:6px;text-transform:uppercase">${typeLabel}</div>
        <div class="amount-display num" style="font-size:42px;font-weight:800;letter-spacing:-0.03em;color:${typeColor}">${fmt(amount)}</div>
        ${tx.name ? `<div style="margin-top:8px;font-size:14px;color:var(--txt-2);font-weight:500">${esc(tx.name)}</div>` : ''}
      </div>

      <div class="glass-card" style="padding:16px;border-radius:24px">
        <div class="info-grid" style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">
          <div class="info-item">
            <span class="info-label">Kategori</span>
            <div style="display:flex;align-items:center;gap:8px;color:${info.color};font-weight:600">
              <i class="cat-ico sm" style="--c:${info.color};box-shadow:none;width:24px;height:24px">${icon(info.icon)}</i>
              <span>${info.label}</span>
            </div>
          </div>
          <div class="info-item">
            <span class="info-label">Tanggal</span>
            <div style="font-weight:600;color:var(--txt)">${esc(tx.day === 'today' ? 'Hari ini' : tx.day === 'yesterday' ? 'Kemarin' : 'Baru saja')} · ${esc(tx.time || 'Baru saja')}</div>
          </div>
          <div class="info-item">
            <span class="info-label">${isTrf ? 'Dari akun' : 'Sumber Dana'}</span>
            <div style="font-weight:600;color:var(--txt);display:flex;align-items:center;gap:8px">
              <span class="wallet-dot" style="background:${WALLET_DOT[tx.account] || '#94a3b8'}"></span>
              ${esc(accountName(tx.account))}
            </div>
          </div>
          ${isTrf ? `<div class="info-item">
            <span class="info-label">Ke akun</span>
            <div style="font-weight:600;color:var(--txt);display:flex;align-items:center;gap:8px">
              <span class="wallet-dot" style="background:${WALLET_DOT[tx.toAccount] || '#94a3b8'}"></span>
              ${esc(accountName(tx.toAccount))}
            </div>
          </div>` : ''}
          <div class="info-item" style="${isTrf ? 'grid-column:span 2' : ''}">
            <span class="info-label">Catatan</span>
            <div style="font-weight:500;color:var(--txt-2);white-space:pre-wrap">${esc(tx.note || '—')}</div>
          </div>
          ${isTrf ? `<div class="info-item" style="grid-column:span 2;padding-top:8px;border-top:1px solid var(--stroke)">
            <span class="info-label">Catatan Khusus</span>
            <div style="font-weight:600;color:var(--accent);display:flex;align-items:center;gap:8px">${icon('info')}<span><b>Bukan pengeluaran</b> · Transfer hanya memindahkan saldo antar rekening, tidak masuk statistik pengeluaran</span></div>
          </div>` : ''}
        </div>
      </div>
    </div>
    <div class="sheet-foot">
      <button class="btn danger glass-btn danger" data-action="delete-tx" data-id="${tx.id}" aria-label="Hapus transaksi">${icon('trash')} Hapus</button>
      <button class="btn primary glass-btn primary grow" data-action="edit-tx" data-id="${tx.id}">${icon('edit')} Edit Transaksi</button>
    </div>
  </div>`;
}

/* ------------------------------- CLOUD ------------------------------- */

function cloudSheetHTML() {
  const s = state.settings;
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Backup & Sinkronisasi">
    ${sheetHead('Backup & Sinkronisasi', 'Google Drive & setelan lokal')}
    <div class="sheet-body" style="display:grid;gap:9px">
      <div class="sync-hero glass-card">
        <span class="sh-ic">${icon('shield')}</span>
        <div><b>Backup Terenkripsi</b><p>Data kamu diamankan dengan AES-256-GCM sebelum diunggah ke Google Drive.</p></div>
      </div>
      <div class="set-group glass-card" style="margin:0">
        <div class="sync-row"><span class="sr-ic">${icon('cloud')}</span><div class="sr-t"><b>raka@gmail.com</b><span>appDataFolder</span></div><span class="pill pos">Terhubung</span></div>
        <div class="sync-row"><span class="sr-ic">${icon('refresh')}</span><div class="sr-t"><b>Sinkron terakhir</b><span>${esc(state.lastSync)}</span></div></div>
        <div class="set-row">
          <span class="si">${icon('refresh')}</span>
          <span class="st"><b>Sinkron otomatis</b><span>Gabung per transaksi</span></span>
          <button class="switch ${s.autoSync ? 'on' : ''}" data-action="toggle" data-key="autoSync" role="switch" aria-checked="${s.autoSync}"></button>
        </div>
      </div>
      <button class="btn primary glass-btn primary" style="width:100%" data-action="sync-now" ${state.syncing ? 'disabled' : ''}>
        ${state.syncing ? '<span class="spin"></span> Mencadangkan...' : `${icon('refresh')} Sinkronkan Sekarang`}
      </button>
    </div>
    <div class="sheet-foot"><button class="btn primary glass-btn primary grow" data-action="close-sheet">${icon('check')} Selesai</button></div>
  </div>`;
}

/* ------------------------------- NOTIF ------------------------------- */

function notifSheetHTML() {
  const n = state.notifications;
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Kotak Notifikasi">
    ${sheetHead('Kotak Notifikasi', 'Kandidat transaksi dari SMS & notifikasi app')}
    <div class="sheet-body" style="display:grid;gap:14px">
      <div class="glass-card notif-shield-card" style="padding:16px;border-radius:24px">
        <div style="display:flex;align-items:center;gap:12px">
          <div class="notif-shield" style="width:44px;height:44px;border-radius:16px;background:rgba(var(--accent-rgb),0.18);border:1px solid rgba(var(--accent-rgb),0.35);color:var(--accent);display:grid;place-items:center">${icon('shield')}</div>
          <div style="flex:1;min-width:0">
            <div style="font-size:13px;font-weight:700;color:var(--txt)">Penyaringan Native Aktif</div>
            <div style="font-size:11px;color:var(--mut);margin-top:2px">OTP, kode verifikasi, promo, & spam disaring otomatis di perangkat</div>
          </div>
          <div style="text-align:right;flex:none">
            <div class="blocked-count" style="font-size:20px;font-weight:800;color:var(--accent);font-variant-numeric:tabular-nums">${state.blockedOtp}</div>
            <div style="font-size:10px;color:var(--faint)">Diblokir</div>
          </div>
        </div>
      </div>

      ${n.length ? n.map((notif) => {
        const c = CATS[notif.category] || CATS.lainnya;
        const isExpense = notif.type === 'expense';
        const amountColor = isExpense ? 'var(--neg)' : 'var(--pos)';
        const amountSign = isExpense ? '−' : '+';
        return `<div class="notif-item glass-card" style="padding:16px;border-radius:24px;transition:transform 0.2s,box-shadow 0.2s">
          <div style="display:flex;align-items:flex-start;gap:12px;margin-bottom:10px">
            <div class="notif-ico" style="width:40px;height:40px;border-radius:14px;background:${c.color}22;display:grid;place-items:center;flex:none">${icon(c.icon)}</div>
            <div style="flex:1;min-width:0">
              <div style="font-size:14px;font-weight:600;color:var(--txt);line-height:1.3">${esc(notif.title)}</div>
              <div style="font-size:11px;color:var(--faint);margin-top:2px">${esc(notif.time)} · ${esc(notif.app || 'Notifikasi sistem')}</div>
            </div>
            <button class="icon-btn glass-btn" data-action="notif-dismiss" data-id="${notif.id}" aria-label="Hapus" style="flex:none">${icon('close')}</button>
          </div>
          <div class="notif-text" style="font-size:12px;line-height:1.55;color:var(--txt-2);padding:12px;border-radius:14px;border:1px dashed var(--stroke);margin-bottom:14px">
            ${esc(notif.text)}
          </div>
          <div class="notif-actions" style="display:flex;gap:10px">
            <button class="btn soft glass-btn" data-action="notif-dismiss" data-id="${notif.id}" style="flex:1">${icon('close')} Abaikan</button>
            <button class="btn primary glass-btn primary" data-action="notif-accept" data-id="${notif.id}" style="flex:1.5;display:flex;align-items:center;justify-content:center;gap:8px">
              ${icon('check')}
              <span>Catat</span>
              <span style="font-weight:700;color:inherit">${amountSign}${fmtCompact(notif.amount)}</span>
            </button>
          </div>
        </div>`;
      }).join('') : `<div class="empty-state glass-card" style="padding:48px 20px;text-align:center;border-radius:24px;border:1px dashed var(--stroke)">
        <div class="empty-ico" style="width:56px;height:56px;border-radius:50%;background:rgba(var(--accent-rgb),0.12);display:inline-grid;place-items:center;margin-bottom:14px">${icon('bell')}</div>
        <div style="font-size:16px;font-weight:700;color:var(--txt);margin-bottom:6px">Kotak Notifikasi Bersih</div>
        <div style="font-size:12px;color:var(--faint);line-height:1.5">Belum ada kandidat transaksi baru yang lolos penyaringan.</div>
      </div>`}

      <div class="hint-card glass-card" style="margin-top:4px;border-left:3px solid var(--accent)">${icon('info')}<div><b>Sumber dikenali:</b> BCA, blu, Mandiri, BRI, BNI, BSI, CIMB Niaga, Permata, Jago, SeaBank, Krom, Jenius, Neo, Allo, GoPay, OVO, DANA, ShopeePay, Shopee, LinkAja, AstraPay, Flip. Kandidat disimpan sementara maks. 24 jam di perangkat lalu dihapus otomatis.</div></div>
    </div>
    <div class="sheet-foot">
      <button class="btn primary glass-btn primary grow" data-action="close-sheet">${icon('check')} Selesai</button>
    </div>
  </div>`;
}

/* ------------------------------- BUDGET ------------------------------- */

function budgetSheetHTML() {
  const spent = budgetSpentTotal();
  const total = budgetTotal();
  const salary = state.budget.salary;
  const remaining = Math.max(0, total - spent);
  const savings = Math.round((salary * state.budget.savingsPct) / 100);
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Budget bulan ini">
    ${sheetHead('Budget Bulan Ini', 'Gaji dulu, baru alokasi pengeluaran')}
    <div class="sheet-body">
      <div class="budget-summary">
        <div class="bs glass-card"><span>Gaji bulan ini</span><b>${fmt(salary)}</b></div>
        <div class="bs glass-card"><span>Sisa budget</span><b>${fmt(remaining)}</b></div>
        <div class="bs glass-card"><span>Target tabungan ${state.budget.savingsPct}%</span><b>${fmt(savings)}</b></div>
      </div>
      <div class="hint-card glass-card" style="margin-bottom:12px">${icon('info')}<div><b>Hanya perencanaan.</b> Budget tidak pernah otomatis membuat transaksi. Alokasi ${fmt(total)} dari gaji ${fmt(salary)}, gajian tiap tanggal ${state.budget.payday}.</div></div>
      <div class="glass-card" style="padding:4px 12px;border-radius:22px">
        ${BUDGET_KEYS.map((k) => {
          const c = CATS[k];
          const used = spentForCat(k);
          const limit = state.budget.limits[k] || 0;
          const p = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
          return `<div class="budget-cat">
            <div class="bc-top">
              <span class="cat-ico sm" style="--c:${c.color};box-shadow:none">${icon(c.icon)}</span>
              <span>${c.label}</span>
              <b class="num">${fmt(used)}</b><em>/ ${fmtCompact(limit)}</em>
            </div>
            <div class="bc-bar"><i style="--c:${c.color};width:${p}%"></i></div>
          </div>`;
        }).join('')}
      </div>
    </div>
    <div class="sheet-foot">
      <button class="btn soft glass-btn" data-action="open-budget-edit">${icon('edit')} Ubah</button>
      <button class="btn primary glass-btn primary grow" data-action="close-sheet">${icon('check')} Selesai</button>
    </div>
  </div>`;
}

/* ------------------------------- ACCOUNT DETAIL ------------------------------- */

function accountSheetHTML() {
  const a = getAccount(state.sheet.id);
  if (!a) return '';
  const recent = accountTx(a.id).slice(0, 3);
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Detail akun ${esc(a.name)}">
    ${sheetHead('Detail Akun', 'Saldo dan mutasi rekening ini')}
    <div class="sheet-body">
      ${walletCardHTML(a, false)}
      <div class="sec-line"><span class="field-label">Mutasi terbaru</span><button class="link-mini" data-action="account-history" data-id="${a.id}">Lihat semua</button></div>
      <div class="tx-list box glass-card">${recent.length ? recent.map(txRow).join('') : '<div class="empty-inline">Belum ada mutasi.</div>'}</div>
      <button class="btn soft glass-btn" data-action="account-history" data-id="${a.id}">${icon('receipt')} Riwayat</button>
      <button class="btn primary glass-btn primary grow" data-action="add-for-account" data-account="${a.id}">${icon('plus')} Catat Transaksi</button>
    </div>
    <div class="sheet-foot">
      <button class="btn soft glass-btn" data-action="close-sheet">Batal</button>
      <button class="btn primary glass-btn primary grow" data-action="close-sheet">${icon('check')} Selesai</button>
    </div>
  </div>`;
}

/* ------------------------------- DEBT ------------------------------- */

function debtSheetHTML() {
  const s = state.sheet;
  const d = s.draft || {};
  const dir = d.direction || s.direction || 'hutang';
  const editing = !!s.id;
  const debt = editing ? getDebt(s.id) : null;
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="${editing ? 'Edit catatan hutang' : 'Catat hutang atau piutang'}">
    ${sheetHead(editing ? 'Edit Catatan' : 'Catat Hutang / Piutang', editing && debt ? `Sudah dibayar ${fmt(debt.paid)} dari ${fmt(debt.total)}` : 'Catat pinjaman agar sisa dan jatuh tempo terpantau')}
    <div class="sheet-body">
      <div class="seg" style="--n:2;--idx:${dir === 'piutang' ? 1 : 0};margin-bottom:12px">
        <div class="seg-thumb"></div>
        <button class="${dir === 'hutang' ? 'on' : ''}" data-action="set-debt-dir" data-direction="hutang">Hutang (saya pinjam)</button>
        <button class="${dir === 'piutang' ? 'on' : ''}" data-action="set-debt-dir" data-direction="piutang">Piutang (orang pinjam)</button>
      </div>
      <div class="field"><label>Nama catatan</label><input class="input" id="debtName" type="text" placeholder="Contoh: Cicilan Laptop" value="${esc(d.name || '')}" autocomplete="off" /></div>
      <div class="row-2">
        <div class="field"><label>Kontak</label><input class="input" id="debtContact" type="text" placeholder="Nama orang / toko" value="${esc(d.contact || '')}" autocomplete="off" /></div>
        <div class="field"><label>Jatuh tempo</label><input class="input" id="debtDue" type="text" placeholder="mis. Jan 2027" value="${esc(d.due || '')}" autocomplete="off" /></div>
      </div>
      <div class="field"><label>Total nominal</label><input class="input" id="debtTotal" type="text" inputmode="numeric" placeholder="mis. 1200000" value="${esc(d.total || '')}" autocomplete="off" /></div>
      <div class="hint-card glass-card">${icon('info')}<div>Pembayaran dicatat lewat tombol <b>Catat pembayaran</b> di kartu ini. Hutang mengurangi saldo sebagai pengeluaran; piutang kembali dicatat sebagai pemasukan.</div></div>
    </div>
    <div class="sheet-foot">
      ${editing ? `<button class="btn danger glass-btn danger" data-action="delete-debt-ask" data-id="${s.id}" aria-label="Hapus catatan">${icon('trash')}</button>` : ''}
      <button class="btn primary glass-btn primary grow" data-action="save-debt">${icon('check')} ${editing ? 'Simpan Perubahan' : 'Simpan Catatan'}</button>
    </div>
  </div>`;
}

/* ------------------------------- BUDGET EDIT ------------------------------- */

function budgetEditSheetHTML() {
  const b = state.budget;
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Ubah budget bulanan">
    ${sheetHead('Ubah Budget', 'Mulai dari gaji, lalu bagi sisanya per kategori')}
    <div class="sheet-body">
      <div class="row-2">
        <div class="field"><label>Gaji bulanan</label><input class="input" id="budgetSalary" type="text" inputmode="numeric" value="${b.salary}" /></div>
        <div class="field"><label>Target tabungan (%)</label><input class="input" id="budgetSavings" type="text" inputmode="numeric" value="${b.savingsPct}" /></div>
      </div>
      <div class="field"><label>Tanggal gajian</label><input class="input" id="budgetPayday" type="text" inputmode="numeric" value="${b.payday}" /></div>
      <div class="sec-line"><span class="field-label">Batas pengeluaran per kategori</span><button class="link-mini" data-action="suggest-budget">Saran 50/30/20</button></div>
      <div class="limit-grid">
        ${BUDGET_KEYS.map((k) => `<div class="limit-row">
          <span class="cat-ico sm" style="--c:${CATS[k].color};box-shadow:none">${icon(CATS[k].icon)}</span>
          <label for="limit-${k}">${CATS[k].label}</label>
          <input class="input" id="limit-${k}" type="text" inputmode="numeric" value="${b.limits[k] || 0}" />
        </div>`).join('')}
      </div>
      <div class="hint-card glass-card">${icon('info')}<div><b>Rencana saja.</b> Menyimpan budget tidak membuat transaksi apa pun. Total alokasi tidak boleh melebihi gaji bulanan.</div></div>
    </div>
    <div class="sheet-foot">
      <button class="btn soft glass-btn" data-action="close-sheet">Batal</button>
      <button class="btn primary glass-btn primary grow" data-action="save-budget">${icon('check')} Simpan Budget</button>
    </div>
  </div>`;
}

/* ------------------------------- PROFILE ------------------------------- */

function profileSheetHTML() {
  const p = state.profile;
  const pct = p.emergencyTarget ? Math.min(100, Math.round((p.emergencyCurrent / p.emergencyTarget) * 100)) : 0;
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Profil dan target">
    ${sheetHead('Profil & Target', 'Dipakai untuk sapaan dan perencanaan di perangkat')}
    <div class="sheet-body">
      <div class="field"><label>Nama panggilan</label><input class="input" id="profileName" type="text" value="${esc(p.name)}" autocomplete="off" /></div>
      <div class="row-2">
        <div class="field"><label>Target pendapatan</label><input class="input" id="profileIncome" type="text" inputmode="numeric" value="${p.incomeTarget}" /></div>
        <div class="field"><label>Target tabungan (%)</label><input class="input" id="profileSavings" type="text" inputmode="numeric" value="${p.savingsTarget}" /></div>
      </div>
      <div class="field"><label>Target dana darurat</label><input class="input" id="profileEmergency" type="text" inputmode="numeric" value="${p.emergencyTarget}" /></div>
      <div class="glass-card" style="padding:12px 14px;border-radius:20px;margin-bottom:11px">
        <div class="sec-line" style="margin:0 0 7px"><span class="field-label">Dana darurat terkumpul</span><b class="num" style="font-size:12px">${fmt(p.emergencyCurrent)} · ${pct}%</b></div>
        <div class="rank-bar"><i style="--c:var(--accent);width:${pct}%"></i></div>
      </div>
      <div class="hint-card glass-card">${icon('info')}<div>Target hanya panduan. Tidak ada transaksi otomatis dari target pendapatan, tabungan, maupun dana darurat.</div></div>
    </div>
    <div class="sheet-foot">
      <button class="btn soft glass-btn" data-action="close-sheet">Batal</button>
      <button class="btn primary glass-btn primary grow" data-action="save-profile">${icon('check')} Simpan Profil</button>
    </div>
  </div>`;
}

/* ------------------------------- TEMPLATES ------------------------------- */

function templatesSheetHTML() {
  const opts = PICKER_CATS.map((k) => `<option value="${k}">${CATS[k].label}</option>`).join('');
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Template Pos">
    ${sheetHead('Template Pos', 'Sekali ketuk untuk mengisi nama, kategori, dan nominal')}
    <div class="sheet-body">
      <div class="mini-form glass-card">
        <div class="field"><label>Nama template</label><input class="input" id="tplName" type="text" placeholder="mis. Makan siang" autocomplete="off" /></div>
        <div class="row-2">
          <div class="field"><label>Kategori</label><select class="input" id="tplCat">${opts}</select></div>
          <div class="field"><label>Nominal (opsional)</label><input class="input" id="tplAmount" type="text" inputmode="numeric" placeholder="35000" /></div>
        </div>
        <button class="btn soft glass-btn" style="width:100%" data-action="save-template">${icon('plus')} Tambah Template</button>
      </div>
      <div class="field-label" style="margin:2px 2px 7px">Tersimpan (${state.templates.length})</div>
      <div class="glass-card" style="padding:4px 8px;border-radius:20px">
        ${state.templates.length ? state.templates.map((t, i) => `<div class="manage-row">
          <span class="cat-ico sm" style="--c:${CATS[t.category]?.color || CATS.lainnya.color};box-shadow:none">${icon(CATS[t.category]?.icon || 'sparkle')}</span>
          <div class="mr-t"><b>${esc(t.name)}</b><span>${CATS[t.category]?.label || 'Lain-lain'}${t.amount ? ' · ' + fmt(Number(t.amount)) : ' · isi nominal manual'}</span></div>
          <button class="mini-btn mut glass-btn" data-action="del-template" data-i="${i}" aria-label="Hapus template ${esc(t.name)}">${icon('trash')}</button>
        </div>`).join('') : `<div class="empty-inline">Belum ada template.</div>`}
      </div>
    </div>
    <div class="sheet-foot"><button class="btn primary glass-btn primary grow" data-action="close-sheet">${icon('check')} Selesai</button></div>
  </div>`;
}

/* ------------------------------- SUBS ------------------------------- */

function subsSheetHTML() {
  const rows = state.sheet.draft || [];
  const acctOpts = (sel) => state.accounts.map((a) => `<option value="${a.id}" ${sel === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('') + `<option value="later" ${sel === 'later' ? 'selected' : ''}>Diatur nanti</option>`;
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Langganan dan tagihan rutin">
    ${sheetHead('Langganan Rutin', 'Pengingat tagihan berulang · tidak menagih otomatis')}
    <div class="sheet-body">
      <div class="subs-edit-list">
        ${rows.length ? rows.map((r, i) => `<div class="sub-edit-row glass-card" data-id="${esc(r.id || '')}">
          <div class="row-2">
            <div class="field"><label>Nama</label><input class="input sub-name" type="text" value="${esc(r.name || '')}" placeholder="Netflix" /></div>
            <div class="field"><label>Nominal</label><input class="input sub-amount" type="text" inputmode="numeric" value="${r.amount || ''}" placeholder="54000" /></div>
          </div>
          <div class="row-2">
            <div class="field"><label>Tanggal</label><input class="input sub-day" type="text" inputmode="numeric" value="${r.day || 1}" /></div>
            <div class="field"><label>Sumber dana</label><select class="input sub-acct">${acctOpts(r.account)}</select></div>
          </div>
          <button class="mini-btn mut glass-btn" data-action="del-sub-row" data-i="${i}">${icon('trash')} Hapus baris</button>
        </div>`).join('') : `<div class="empty-inline">Belum ada langganan. Tambah baris untuk mulai.</div>`}
      </div>
      <button class="btn soft glass-btn" style="width:100%" data-action="add-sub-row">${icon('plus')} Tambah Langganan</button>
      <div class="hint-card glass-card" style="margin-top:10px">${icon('info')}<div>Daftar ini hanya pengingat dan bahan budget bulanan. ZhKas tidak memotong saldo atau membuat transaksi otomatis dari sini.</div></div>
    </div>
    <div class="sheet-foot">
      <button class="btn soft glass-btn" data-action="close-sheet">Batal</button>
      <button class="btn primary glass-btn primary grow" data-action="save-subs">${icon('check')} Simpan Langganan</button>
    </div>
  </div>`;
}

/* ------------------------------- EXPORT ------------------------------- */

function exportSheetHTML() {
  const variants = [
    { id: 'mutasi', title: 'Mutasi transaksi', desc: 'Semua transaksi: tanggal, judul, kategori, pemasukan, pengeluaran, keterangan.' },
    { id: 'rekap', title: 'Rekap bulanan', desc: 'Ringkasan per kategori dan arus kas tiap bulan.' },
    { id: 'hutang', title: 'Buku hutang', desc: 'Posisi hutang/piutang, sisa, dan riwayat pelunasan.' }
  ];
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Ekspor data">
    ${sheetHead('Ekspor Data', 'File dibuat di perangkat lalu dibagikan lewat share sheet')}
    <div class="sheet-body">
      ${variants.map((v) => `<div class="export-card glass-card">
        <b>${v.title}</b><p>${v.desc}</p>
        <div class="fmt-row">
          <button class="mini-btn glass-btn" data-action="do-export" data-variant="${v.id}" data-kind="excel">Excel (.xlsx)</button>
          <button class="mini-btn glass-btn" data-action="do-export" data-variant="${v.id}" data-kind="word">Word (.docx)</button>
          <button class="mini-btn glass-btn" data-action="do-export" data-variant="${v.id}" data-kind="pdf">PDF</button>
        </div>
      </div>`).join('')}
      <div class="hint-card glass-card">${icon('info')}<div>Di build Kotlin, file ditulis ke cache aplikasi lalu dibagikan lewat <b>FileProvider</b> — tidak perlu izin penyimpanan. Demo ini hanya menampilkan konfirmasi.</div></div>
    </div>
    <div class="sheet-foot"><button class="btn primary glass-btn primary grow" data-action="close-sheet">${icon('check')} Tutup</button></div>
  </div>`;
}

/* ------------------------------- IMPORT ------------------------------- */

function importSheetHTML() {
  const mode = state.sheet.mode || 'csv';
  const idx = mode === 'csv' ? 0 : mode === 'excel' ? 1 : mode === 'rekap' ? 2 : 3;
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Impor data">
    ${sheetHead('Impor Data', 'Excel (.xlsx), CSV, rekap, atau backup')}
    <div class="sheet-body">
      <div class="seg" style="--n:4;--idx:${idx};margin-bottom:14px">
        <div class="seg-thumb"></div>
        <button class="${mode === 'csv' ? 'on' : ''}" data-action="set-import-mode" data-mode="csv">CSV</button>
        <button class="${mode === 'excel' ? 'on' : ''}" data-action="set-import-mode" data-mode="excel">Excel</button>
        <button class="${mode === 'rekap' ? 'on' : ''}" data-action="set-import-mode" data-mode="rekap">Rekap</button>
        <button class="${mode === 'backup' ? 'on' : ''}" data-action="set-import-mode" data-mode="backup">Backup</button>
      </div>
      ${mode === 'csv' ? `<div class="hint-card glass-card" style="margin-bottom:12px">${icon('file')}<div><b>CSV mutasi bank/e-wallet.</b> Kolom dikenali otomatis: tanggal, keterangan, nominal, tipe, kategori, akun.</div></div>
        <div class="glass-card code-sample">tanggal,keterangan,nominal,tipe,kategori,akun<br/>2026-12-22,Warung Bu Sri,32000,pengeluaran,makan,bca</div>
        <button class="btn primary glass-btn primary" style="width:100%" data-action="import-sample">${icon('upload')} Impor contoh CSV</button>` : ''}
      ${mode === 'excel' ? `<div class="hint-card glass-card" style="margin-bottom:12px">${icon('sheet')}<div><b>Impor Excel (.xlsx).</b> Membaca lembar kerja Excel dengan struktur kolom transaksi secara lokal di perangkat.</div></div>
        <div class="glass-card code-sample" style="padding:20px;text-align:center"><b style="color:var(--txt)">Pilih file .xlsx</b><div style="font-size:10px;color:var(--faint);margin-top:2px">Storage Access Framework / File Picker</div></div>
        <button class="btn primary glass-btn primary" style="width:100%" data-action="import-sample">${icon('upload')} Pilih & Impor File Excel (.xlsx)</button>` : ''}
      ${mode === 'rekap' ? `<div class="hint-card glass-card" style="margin-bottom:12px">${icon('sheet')}<div><b>Rekap kas 6 kolom.</b> Header: TANGGAL · JUDUL · KATEGORI · PEMASUKAN · PENGELUARAN · KETERANGAN.</div></div>
        <div class="glass-card code-sample">TANGGAL | JUDUL | KATEGORI | PEMASUKAN | PENGELUARAN | KETERANGAN<br/>22/12/2026 | Penjualan | Lain-lain | 350000 | | Harian</div>
        <button class="btn primary glass-btn primary" style="width:100%" data-action="import-sample">${icon('upload')} Impor contoh rekap</button>` : ''}
      ${mode === 'backup' ? `<div class="hint-card glass-card" style="margin-bottom:12px">${icon('shield')}<div><b>Backup ZhKas.</b> File <code>.zhkas</code> terenkripsi digabung per transaksi.</div></div>
        <div class="glass-card code-sample">zhkas-backup-v1.zhkas</div>
        <button class="btn primary glass-btn primary" style="width:100%" data-action="import-backup-demo">${icon('upload')} Pulihkan backup</button>` : ''}
    </div>
    <div class="sheet-foot"><button class="btn primary glass-btn primary grow" data-action="close-sheet">${icon('check')} Selesai</button></div>
  </div>`;
}

/* ------------------------------- ACCOUNT ADD ------------------------------- */

function accountAddSheetHTML() {
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Tambah akun">
    ${sheetHead('Tambah Akun', 'Bank, e-wallet, tunai, atau kartu kredit')}
    <div class="sheet-body">
      <div class="field"><label>Nama akun</label><input class="input" id="accName" type="text" placeholder="mis. SeaBank / Dompet Tunai" autocomplete="off" /></div>
      <div class="row-2">
        <div class="field"><label>Jenis</label><select class="input" id="accKind"><option>Bank</option><option>Dompet digital</option><option>Tunai</option><option>Kartu kredit</option></select></div>
        <div class="field"><label>Saldo awal</label><input class="input" id="accBalance" type="text" inputmode="numeric" placeholder="0" /></div>
      </div>
      <div class="hint-card glass-card">${icon('info')}<div>Saldo awal adalah titik mulai. Transaksi yang kamu catat setelah ini yang mengubah saldo akun baru.</div></div>
    </div>
    <div class="sheet-foot">
      <button class="btn soft glass-btn" data-action="close-sheet">Batal</button>
      <button class="btn primary glass-btn primary grow" data-action="save-account">${icon('plus')} Tambah Akun</button>
    </div>
  </div>`;
}

/* ------------------------------- PRIVACY / ABOUT ------------------------------- */

function privacySheetHTML() {
  const cards = [
    ['shield', 'Penyimpanan lokal', 'Room (SQLite) dengan WAL & transaksi atomik. Gagal baca tidak pernah menimpa data kosong; salinan darurat dibuat sebelum migrasi.'],
    ['cloud', 'Backup Google Drive', 'Payload dienkripsi AES-256-GCM di perangkat sebelum diunggah. Passphrase tidak pernah keluar dari Android Keystore. Metadata file jujur, tidak mengklaim enkripsi palsu.'],
    ['bell', 'Notifikasi bank & e-wallet', 'Allowlist paket eksplisit. Filter OTP/promo di native. Kandidat disimpan sementara 24 jam di penyimpanan terenkripsi dan hanya dicatat bila kamu pilih.'],
    ['lock', 'Kunci aplikasi', 'PIN + biometrik saat membuka aplikasi, opsi FLAG_SECURE untuk mencegah screenshot pratinjau tugas.'],
    ['mic', 'Kamera & mikrofon', 'Kamera hanya saat scan struk (ML Kit on-device, tanpa unggah foto). Mikrofon hanya saat catat suara lewat layanan bawaan Android, bisa online sesuai perangkat.'],
    ['cloud', 'Izin internet', 'Hanya untuk Google Drive (opsional) dan layanan suara perangkat. Tidak ada iklan, analytics, atau pelacak pihak ketiga.']
  ];
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Privasi & Keamanan">
    ${sheetHead('Privasi & Keamanan', 'Cara build Kotlin menutup celah versi web')}
    <div class="sheet-body" style="display:grid;gap:9px">
      ${cards.map(([ic, t, d]) => `<div class="hint-card glass-card">${icon(ic)}<div><b>${t}.</b> ${d}</div></div>`).join('')}
    </div>
    <div class="sheet-foot"><button class="btn primary glass-btn primary grow" data-action="close-sheet">${icon('check')} Mengerti</button></div>
  </div>`;
}

function aboutSheetHTML() {
  return `<div class="sheet glass-panel" role="dialog" aria-modal="true" aria-label="Tentang ZhKas Native">
    ${sheetHead('Tentang ZhKas Native', 'Demo preview — belum final')}
    <div class="sheet-body">
      <div class="sync-hero glass-card">
        <span class="sh-ic">${icon('sparkle')}</span>
        <div><b>ZhKas Liquid · Kotlin + Jetpack Compose</b><p>Prototipe interaktif ini mensimulasikan UI, gerak, dan alur versi Android native. Implementasi final menyusul setelah persetujuan.</p></div>
      </div>
      <div class="kv-list glass-card">
        <div class="kv"><span>Versi demo</span><b>0.1-preview</b></div>
        <div class="kv"><span>Target</span><b>Android 8+ (minSdk 26) · target 36</b></div>
        <div class="kv"><span>UI</span><b>Compose · Material 3 Expressive</b></div>
        <div class="kv"><span>Data</span><b>Room · DataStore · WorkManager</b></div>
        <div class="kv"><span>Motion</span><b>spring(damping 0.62, stiffness 420)</b></div>
        <div class="kv"><span>Referensi</span><b>nazrielnr/aol-mobile · @ui_shawon</b></div>
      </div>
    </div>
    <div class="sheet-foot"><button class="btn primary glass-btn primary grow" data-action="close-sheet">${icon('check')} Tutup</button></div>
  </div>`;
}

/* ------------------------------- CONFIRM MODAL ------------------------------- */

function openModal(opts = {}) {
  state.modal = { ...opts };
  const root = $('#modalRoot');
  if (!root) return;
  root.innerHTML = `<div class="modal-backdrop" data-action="modal-close"></div>
    <div class="modal glass-panel" role="alertdialog" aria-modal="true" aria-label="${esc(opts.title || 'Konfirmasi')}">
      <div class="modal-ico ${opts.danger ? 'danger' : ''}">${icon(opts.icon || 'info')}</div>
      <h2>${esc(opts.title || 'Konfirmasi')}</h2>
      <p>${opts.body || ''}</p>
      <div class="modal-foot">
        <button class="btn soft glass-btn" data-action="modal-close">Batal</button>
        <button class="btn ${opts.danger ? 'danger' : 'primary'} glass-btn ${opts.danger ? 'danger' : 'primary'}" data-action="modal-confirm">${esc(opts.confirmLabel || 'Lanjut')}</button>
      </div>
    </div>`;
  requestAnimationFrame(() => root.classList.add('show'));
}

function closeModal() {
  const root = $('#modalRoot');
  state.modal = null;
  if (!root) return;
  root.classList.remove('show');
  setTimeout(() => { if (!state.modal) root.innerHTML = ''; }, 260);
}
