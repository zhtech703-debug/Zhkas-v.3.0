/* Actions & mutation logic for the demo preview */

function syncDraftInputs() {
  const d = state.sheet?.draft;
  if (!d) return;
  const n = $('#txName'); if (n) d.name = n.value;
  const nt = $('#txNote'); if (nt) d.note = nt.value;
}

function saveDraft() {
  if (!state.sheet || state.sheet.type !== 'add') return;
  syncDraftInputs();
  const d = state.sheet.draft;
  const old = d.mode === 'edit' && d.id ? getTx(d.id) : null;
  const amount = Number(d.digits || 0);
  if (!amount || amount <= 0) { showToast('Masukkan nominal dulu', 'info'); return; }
  let type = d.type;
  let category = d.category;

  if (type === 'transfer') {
    if (!d.account || d.account === 'later' || !getAccount(d.account)) { showToast('Pilih rekening asal transfer', 'info'); return; }
    if (!d.toAccount || !getAccount(d.toAccount)) { showToast('Pilih rekening tujuan transfer', 'info'); return; }
    if (d.account === d.toAccount) { showToast('Rekening asal dan tujuan harus berbeda', 'info'); return; }
    category = 'transfer';
  } else {
    if (type === 'income') category = 'pemasukan';
    if (type === 'expense' && category === 'hutang' && d.route === 'piutang') type = 'income';
    if (d.debtId) {
      const debt = getDebt(d.debtId);
      if (!debt) { showToast('Catatan hutang tidak ditemukan', 'info'); return; }
      const already = old && old.debtId === debt.id ? old.amount : 0;
      const max = debt.total - debt.paid + already;
      if (amount > max) {
        showToast(`Nominal melebihi sisa ${debt.direction === 'piutang' ? 'piutang' : 'hutang'} (${fmt(max)})`, 'info');
        return;
      }
    }
  }

  const fallbackName = type === 'income' ? 'Pemasukan' : type === 'transfer' ? `Transfer ${accountName(d.account)} → ${accountName(d.toAccount)}` : (CATS[category]?.label || 'Transaksi');
  const name = (d.name || '').trim() || fallbackName;
  const payload = { name, amount, type, category, account: d.account || 'later', note: (d.note || '').trim() };
  if (type === 'transfer') payload.toAccount = d.toAccount;
  if (type !== 'transfer' && d.debtId) payload.debtId = d.debtId;

  if (old) {
    applyTxEffect(old, -1);
    Object.assign(old, payload);
    if (payload.toAccount === undefined) delete old.toAccount;
    if (payload.debtId === undefined) delete old.debtId;
    applyTxEffect(old, 1);
    if (type === 'transfer') showToast(`Transfer diperbarui · ${transferRoute(old)}`);
    else showToast('Perubahan transaksi tersimpan');
  } else {
    const tx = addTransaction(payload);
    if (type === 'transfer') showToast(`Transfer dicatat · ${transferRoute(tx)}`);
    else if (payload.debtId) {
      const debt = getDebt(payload.debtId);
      showToast(debt && debtOutstanding(debt) === 0 ? `${debt.name} lunas` : (type === 'income' ? 'Pembayaran piutang dicatat' : 'Pembayaran hutang dicatat'));
    }
    else if (category === 'hutang') showToast(d.route === 'piutang' ? 'Piutang kembali dicatat sebagai pemasukan' : 'Dicatat & dirutekan ke Hutang/Piutang');
    else if (type === 'income') showToast('Pemasukan dicatat');
    else showToast('Transaksi disimpan');
  }
  closeSheet();
  renderApp();
}

function restoreDemoState() {
  state.accounts = SEED_ACCOUNTS.map((a) => ({ ...a }));
  state.transactions = SEED_TX.map((t) => ({ ...t }));
  state.notifications = SEED_NOTIFS.map((n) => ({ ...n }));
  state.debts = SEED_DEBTS.map((d) => ({ ...d }));
  state.templates = TEMPLATES.map((t) => ({ ...t }));
  state.subscriptions = SEED_SUBS.map((s) => ({ ...s }));
  state.blockedOtp = 2;
  state.hideBalance = false;
  state.search = '';
  state.filter = 'all';
  state.accountFilter = null;
  state.statsPeriod = 'month';
  state.tab = 'home';
  state.view = null;
  state.sheet = null;
  state.modal = null;
  state.settings = { appLock: true, hideOnOpen: false, autoSync: true };
  state.profile = { name: 'Raka Pratama', incomeTarget: 8400000, savingsTarget: 20, emergencyTarget: 15000000, emergencyCurrent: 6200000 };
  state.budget = { salary: 8400000, savingsPct: 20, payday: 25, limits: { ...BUDGET_LIMITS } };
  state.lastSync = 'Hari ini · 09:41';
  state.theme = 'dark';
  state.accent = 'moss';
  state.android = 13;
  state.cardDesign = 'kaca';
  state.calOpen = true;
  state.calDay = null;
}

function runModalAction(action, payload = {}) {
  if (action === 'delete') {
    const tx = getTx(payload.id);
    if (tx) {
      applyTxEffect(tx, -1);
      state.transactions = state.transactions.filter((t) => t.id !== payload.id);
      showToast('Transaksi dihapus');
    }
    closeSheet();
    renderApp();
  } else if (action === 'restore') {
    state.lastSync = 'Baru saja · ' + nowTime();
    showToast(payload.mode === 'merge' ? 'Backup dipulihkan & digabung per transaksi' : 'Data lokal diganti dari backup terenkripsi');
    updateSheet();
    renderApp();
  } else if (action === 'reset') {
    restoreDemoState();
    applyTheme();
    closeSheet();
    renderApp();
    showToast('Data demo direset — build final mulai kosong tanpa data contoh');
  } else if (action === 'delete-debt') {
    state.debts = state.debts.filter((d) => d.id !== payload.id);
    state.transactions.forEach((t) => { if (t.debtId === payload.id) delete t.debtId; });
    closeSheet();
    renderApp();
    showToast('Catatan hutang dihapus');
  }
}

function readSubRows() {
  return $$('.sub-edit-row', $('#sheetRoot')).map((row) => ({
    id: row.dataset.id || ('s' + Date.now() + Math.floor(Math.random() * 1000)),
    name: row.querySelector('.sub-name')?.value.trim() || '',
    amount: Number((row.querySelector('.sub-amount')?.value || '').replace(/\D/g, '')) || 0,
    day: Math.min(28, Math.max(1, Number(row.querySelector('.sub-day')?.value) || 1)),
    account: row.querySelector('.sub-acct')?.value || 'later'
  })).filter((r) => r.name && r.amount > 0);
}

function goBack() {
  if (state.modal) { closeModal(); return; }
  if (state.sheet) { closeSheet(); return; }
  if (state.view) { state.view = null; renderApp(); return; }
  if (state.tab !== 'home') { state.tab = 'home'; renderApp(); return; }
}

function handleAction(action, el) {
  const ds = el?.dataset || {};
  switch (action) {
    case 'tab': {
      const sc = $('#screen');
      if (sc) sc.scrollTop = 0;
      state.tab = ds.tab; state.view = null; state.calDay = null; renderApp(); tactilePop(ds.tab);
      break;
    }
    case 'skin': {
      const skin = ds.skin || 'wabi';
      state.skin = skin;
      if (skin === 'washi') { state.theme = 'light'; state.accent = 'moss'; }
      else if (skin === 'glacier') { state.theme = 'dark'; state.accent = 'glacier'; }
      else if (skin === 'neumorph') { state.theme = 'dark'; state.accent = 'clay'; }
      else if (skin === 'liquid') { state.theme = 'dark'; state.accent = 'aurora'; }
      else { state.theme = 'dark'; state.accent = 'moss'; }
      applyTheme();
      renderApp();
      $$('.skin-btn[data-skin]').forEach((b) => b.classList.toggle('on', b.dataset.skin === skin));
      break;
    }
    case 'feel': {
      state.dockFeel = ds.feel === 'drop' ? 'drop' : 'rajo';
      applyTheme();
      renderApp();
      $$('.skin-btn[data-feel]').forEach((b) => b.classList.toggle('on', b.dataset.feel === state.dockFeel));
      break;
    }
    case 'open-settings':
      state.view = 'settings'; renderApp();
      break;
    case 'back':
      goBack();
      break;
    case 'open-sheet':
      if (ds.sheet === 'account') openSheet('account', { id: ds.id });
      else openSheet(ds.sheet);
      break;
    case 'open-detail': {
      const tx = getTx(ds.id);
      if (tx) {
        openSheet('detail', { id: tx.id, draft: makeDraftFromTx(tx) });
      } else {
        openSheet('detail');
      }
      break;
    }
    case 'open-add': {
      const draft = makeDraft({
        type: ds.type || 'expense',
        category: ds.category,
        account: ds.account || 'later',
        route: ds.route || 'hutang',
        name: ds.name || ''
      });
      openSheet('add', { draft });
      if (ds.scan) startCapture('scan');
      if (ds.voice) startCapture('voice');
      break;
    }
    case 'quick-scan':
      syncDraftInputs(); startCapture('scan');
      break;
    case 'quick-voice':
      syncDraftInputs(); startCapture('voice');
      break;
    case 'set-type': {
      syncDraftInputs();
      const d = state.sheet.draft;
      d.type = ds.type;
      if (d.type === 'income') d.category = 'pemasukan';
      else if (d.type === 'transfer') {
        d.category = 'transfer';
        if (!d.account || d.account === 'later') d.account = state.accounts[0].id;
        if (!d.toAccount || d.toAccount === d.account) d.toAccount = (state.accounts.find((a) => a.id !== d.account) || state.accounts[0]).id;
      } else if (!PICKER_CATS.includes(d.category)) d.category = 'makan';
      d.result = null;
      updateSheet();
      break;
    }
    case 'key': {
      syncDraftInputs();
      const d = state.sheet.draft;
      const k = ds.k;
      if (k === 'del') d.digits = d.digits.slice(0, -1);
      else if (k === 'clear') d.digits = '';
      else if (k === '000' || k === '00') { if (d.digits) d.digits = (d.digits + k).slice(0, 13); }
      else {
        if (d.digits.length >= 13) break;
        d.digits = d.digits === '' || d.digits === '0' ? k : d.digits + k;
      }
      updateSheet();
      const disp = $('#amountDisplay');
      if (disp) { disp.classList.remove('bump'); void disp.offsetWidth; disp.classList.add('bump'); }
      break;
    }
    case 'cat': {
      syncDraftInputs();
      state.sheet.draft.category = ds.cat;
      updateSheet();
      break;
    }
    case 'route': {
      syncDraftInputs();
      state.sheet.draft.route = ds.route;
      updateSheet();
      break;
    }
    case 'account': {
      syncDraftInputs();
      const d = state.sheet.draft;
      const nextAcc = ds.account;
      if (d.type === 'transfer') {
        if (nextAcc === 'later') break;
        if (nextAcc === d.toAccount) d.toAccount = d.account;
        d.account = nextAcc;
      } else {
        d.account = nextAcc;
      }
      updateSheet();
      break;
    }
    case 'to-account': {
      syncDraftInputs();
      const d = state.sheet.draft;
      if (d.type === 'transfer' && ds.account && ds.account !== d.account) d.toAccount = ds.account;
      updateSheet();
      break;
    }
    case 'tpl': {
      syncDraftInputs();
      const d = state.sheet.draft;
      const tpl = state.templates[Number(ds.i)];
      if (tpl) {
        d.name = tpl.name; d.category = tpl.category; d.account = d.account || 'later';
        if (tpl.amount) d.digits = tpl.amount;
        d.type = 'expense'; d.result = null; delete d.debtId;
        updateSheet();
        showToast(`Template “${tpl.name}” dipakai`);
      }
      break;
    }
    case 'save-tx':
      saveDraft();
      break;
    case 'edit-tx': {
      const tx = getTx(ds.id);
      if (tx) openSheet('add', { draft: makeDraftFromTx(tx) });
      break;
    }
    case 'delete-tx': {
      const tx = getTx(ds.id);
      if (tx) openModal({
        danger: true, icon: 'trash', title: 'Hapus transaksi?',
        body: `“${esc(tx.name)}” sebesar ${fmt(tx.amount)} akan dihapus dari buku kas dan saldo akun disesuaikan. Tindakan ini tidak bisa dibatalkan.`,
        confirmLabel: 'Hapus', action: 'delete', payload: { id: tx.id }
      });
      break;
    }
    case 'detail-cat': {
      const tx = getTx(ds.id);
      if (tx && tx.type !== 'transfer') {
        tx.category = ds.cat;
        updateSheet(); renderApp();
        showToast(`Kategori diubah ke ${CATS[ds.cat].label}`);
      }
      break;
    }
    case 'clear-account-filter':
      state.accountFilter = null;
      renderApp();
      break;
    case 'add-for-account': {
      closeSheet();
      const draft = makeDraft({ account: ds.account, type: 'expense' });
      setTimeout(() => openSheet('add', { draft }), 60);
      break;
    }
    case 'account-history': {
      const a = getAccount(ds.id);
      closeSheet();
      if (a) {
        state.tab = 'activity'; state.view = null; state.filter = 'all'; state.search = ''; state.accountFilter = a.id;
        renderApp();
        showToast(`Menampilkan riwayat ${a.name}`);
      }
      break;
    }
    case 'pay-debt': {
      const debt = getDebt(ds.id);
      if (debt) {
        const recv = debt.direction === 'piutang';
        const draft = makeDraft({
          type: 'expense', category: 'hutang', route: recv ? 'piutang' : 'hutang',
          name: `Pembayaran ${debt.name}`,
          digits: String(debtOutstanding(debt)),
          debtId: debt.id
        });
        openSheet('add', { draft });
        showToast(recv ? 'Piutang kembali — dicatat sebagai uang masuk' : 'Hutang — dicatat sebagai uang keluar');
      }
      break;
    }
    case 'open-debt': {
      const debt = ds.id ? getDebt(ds.id) : null;
      openSheet('debt', debt
        ? { id: debt.id, direction: debt.direction, draft: { name: debt.name, contact: debt.contact, due: debt.due, total: debt.total, direction: debt.direction } }
        : { direction: 'hutang', draft: {} });
      break;
    }
    case 'save-debt': {
      const s = state.sheet;
      if (!s || s.type !== 'debt') break;
      const edit = s.id ? getDebt(s.id) : null;
      const name = ($('#debtName')?.value || '').trim();
      const contact = ($('#debtContact')?.value || '').trim();
      const due = ($('#debtDue')?.value || '').trim();
      const total = Number(($('#debtTotal')?.value || '').replace(/\D/g, ''));
      if (!name) { showToast('Isi nama hutang atau piutang', 'info'); break; }
      if (!total || total <= 0) { showToast('Isi nominal total', 'info'); break; }
      if (edit) {
        const alreadyPaid = edit.paid;
        Object.assign(edit, { name, contact: contact || 'Tanpa kontak', due: due || '—', direction: s.direction || 'hutang', total });
        edit.paid = Math.min(alreadyPaid, total);
        showToast('Catatan hutang diperbarui');
      } else {
        const direction = s.direction || 'hutang';
        state.debts.push({ id: 'd' + Date.now(), name, contact: contact || 'Tanpa kontak', due: due || '—', direction, total, paid: 0 });
        showToast(direction === 'piutang' ? 'Piutang baru dicatat' : 'Hutang baru dicatat');
      }
      closeSheet();
      renderApp();
      break;
    }
    case 'delete-debt-ask': {
      const d = getDebt(ds.id);
      if (d) openModal({
        danger: true, icon: 'trash', title: 'Hapus catatan hutang?',
        body: `“${esc(d.name)}” akan dihapus. Transaksi pembayaran yang sudah tercatat tetap ada di buku kas.`,
        confirmLabel: 'Hapus', action: 'delete-debt', payload: { id: d.id }
      });
      break;
    }
    case 'set-debt-dir': {
      if (state.sheet?.type === 'debt') {
        const draft = state.sheet.draft || (state.sheet.draft = {});
        draft.name = $('#debtName')?.value ?? draft.name ?? '';
        draft.contact = $('#debtContact')?.value ?? draft.contact ?? '';
        draft.due = $('#debtDue')?.value ?? draft.due ?? '';
        draft.total = $('#debtTotal')?.value ?? draft.total ?? '';
        draft.direction = ds.direction;
        state.sheet.direction = ds.direction;
        updateSheet();
      }
      break;
    }
    case 'toggle-debt-paid': {
      const debt = getDebt(ds.id);
      if (debt) {
        debt.paid = debtOutstanding(debt) === 0 ? 0 : debt.total;
        renderApp();
        showToast(debtOutstanding(debt) === 0 ? `${debt.name} ditandai lunas` : `${debt.name} dibuka kembali`);
      }
      break;
    }
    case 'open-budget-edit':
      openSheet('budget-edit');
      break;
    case 'save-budget': {
      const salary = Number(($('#budgetSalary')?.value || '').replace(/\D/g, ''));
      const savingsPct = Math.min(100, Math.max(0, Number(($('#budgetSavings')?.value || '').replace(/\D/g, ''))));
      const payday = Math.min(28, Math.max(1, Number(($('#budgetPayday')?.value || '').replace(/\D/g, '')) || 1));
      if (!salary || salary <= 0) { showToast('Isi gaji bulanan dulu', 'info'); break; }
      const limits = {};
      let total = 0;
      for (const k of BUDGET_KEYS) {
        const v = Number(($('#limit-' + k)?.value || '').replace(/\D/g, '')) || 0;
        limits[k] = v; total += v;
      }
      if (total > salary) { showToast('Total alokasi melebihi gaji bulanan', 'info'); break; }
      state.budget = { salary, savingsPct, payday, limits };
      state.profile.incomeTarget = salary;
      state.profile.savingsTarget = savingsPct;
      closeSheet();
      renderApp();
      showToast('Budget tersimpan — hanya rencana, tidak membuat transaksi');
      break;
    }
    case 'save-profile': {
      const name = ($('#profileName')?.value || '').trim();
      const income = Number(($('#profileIncome')?.value || '').replace(/\D/g, '')) || 0;
      const savings = Math.min(100, Math.max(0, Number(($('#profileSavings')?.value || '').replace(/\D/g, '')) || 0));
      const emergency = Number(($('#profileEmergency')?.value || '').replace(/\D/g, '')) || 0;
      if (!name) { showToast('Nama tidak boleh kosong', 'info'); break; }
      state.profile = { ...state.profile, name, incomeTarget: income, savingsTarget: savings, emergencyTarget: emergency };
      closeSheet();
      renderApp();
      showToast('Profil keuangan disimpan');
      break;
    }
    case 'open-templates':
      openSheet('templates');
      break;
    case 'save-template': {
      const name = ($('#tplName')?.value || '').trim();
      const category = $('#tplCat')?.value || 'makan';
      const amount = ($('#tplAmount')?.value || '').replace(/\D/g, '');
      if (!name) { showToast('Isi nama template', 'info'); break; }
      state.templates.push({ name, category, amount });
      updateSheet(); renderApp();
      showToast(`Template “${name}” ditambahkan`);
      break;
    }
    case 'del-template': {
      const tpl = state.templates[Number(ds.i)];
      if (tpl) {
        state.templates.splice(Number(ds.i), 1);
        updateSheet(); renderApp();
        showToast(`Template “${tpl.name}” dihapus`);
      }
      break;
    }
    case 'open-subs':
      openSheet('subs', { draft: state.subscriptions.map((s) => ({ ...s })) });
      break;
    case 'save-subs': {
      const s = state.sheet;
      if (!s || s.type !== 'subs') break;
      const rows = readSubRows();
      state.subscriptions = rows;
      closeSheet(); renderApp();
      showToast(`Langganan disimpan (${rows.length} item)`);
      break;
    }
    case 'del-sub-row': {
      const s = state.sheet;
      if (!s || s.type !== 'subs') break;
      const rows = readSubRows();
      rows.splice(Number(ds.i), 1);
      s.draft = rows;
      updateSheet();
      break;
    }
    case 'add-sub-row': {
      const s = state.sheet;
      if (!s || s.type !== 'subs') break;
      s.draft = [...readSubRows(), { id: '', name: '', amount: 0, day: 1, account: 'bca' }];
      updateSheet();
      break;
    }
    case 'suggest-budget': {
      const salary = Number(($('#budgetSalary')?.value || '').replace(/\D/g, '')) || state.budget.salary;
      const savRaw = $('#budgetSavings')?.value;
      const savingsPct = Math.min(100, Math.max(0, savRaw === undefined ? state.budget.savingsPct : Number(String(savRaw).replace(/\D/g, '')) || 0));
      const avail = salary * (1 - savingsPct / 100);
      const plan = {
        makan: avail * 0.5 * 0.4, transport: avail * 0.5 * 0.25, tagihan: avail * 0.5 * 0.2, kesehatan: avail * 0.5 * 0.15,
        belanja: avail * 0.3 * 0.4, hiburan: avail * 0.3 * 0.25, lainnya: avail * 0.3 * 0.35, hutang: avail * 0.2
      };
      BUDGET_KEYS.forEach((k) => {
        const el = $('#limit-' + k);
        if (el) el.value = String(Math.max(0, Math.round(plan[k] / 1000) * 1000));
      });
      showToast('Saran 50/30/20 diisi — periksa lalu simpan');
      break;
    }
    case 'import-backup-demo': {
      const sample = [{ name: 'Nasi Goreng Kambing', amount: 38000, type: 'expense', category: 'makan', account: 'bca', note: 'Dari backup .zhkas' }];
      let added = 0;
      sample.forEach((row) => {
        const dup = state.transactions.some((t) => t.name === row.name && t.amount === row.amount && t.account === row.account);
        if (!dup) { addTransaction(row); added++; }
      });
      closeSheet(); renderApp();
      showToast(added ? `Backup contoh dipulihkan · ${added} transaksi digabung` : 'Transaksi backup sudah ada · duplikat dilewati');
      break;
    }
    case 'save-account': {
      const name = ($('#accName')?.value || '').trim();
      const kind = $('#accKind')?.value || 'Bank';
      const balance = Number(($('#accBalance')?.value || '').replace(/\D/g, '')) || 0;
      if (!name) { showToast('Isi nama akun dulu', 'info'); break; }
      state.accounts.push({
        id: 'acc' + Date.now(), name, holder: 'Pribadi', kind,
        number: '•••• ' + String(Math.floor(1000 + Math.random() * 9000)),
        brand: kind === 'Dompet digital' ? 'QRIS' : kind === 'Kartu kredit' ? 'VISA' : 'GPN',
        balance
      });
      closeSheet(); renderApp();
      showToast(`Akun ${name} ditambahkan`);
      break;
    }
    case 'set-import-mode':
      if (state.sheet?.type === 'import') { state.sheet.mode = ds.mode; updateSheet(); }
      break;
    case 'import-sample': {
      const s = state.sheet;
      const mode = s?.mode || 'csv';
      let sample = [];
      if (mode === 'csv') {
        sample = [
          { name: 'Warung Bu Sri', amount: 32000, type: 'expense', category: 'makan', account: 'bca', note: 'Impor CSV mutasi' },
          { name: 'Gaji Freelance', amount: 750000, type: 'income', category: 'pemasukan', account: 'mandiri', note: 'Impor CSV mutasi' }
        ];
      } else if (mode === 'rekap') {
        sample = [
          { name: 'Penjualan kopi', amount: 350000, type: 'income', category: 'pemasukan', account: 'blu', note: 'Impor rekap kas' },
          { name: 'Beli gas', amount: 22000, type: 'expense', category: 'lainnya', account: 'blu', note: 'Impor rekap kas' }
        ];
      } else if (mode === 'excel') {
        sample = [
          { name: 'Saldo Awal Excel', amount: 1000000, type: 'income', category: 'pemasukan', account: 'bca', note: 'Impor Excel .xlsx' },
          { name: 'Biaya Admin Excel', amount: 5000, type: 'expense', category: 'lainnya', account: 'bca', note: 'Impor Excel .xlsx' }
        ];
      }
      let added = 0, skipped = 0;
      sample.forEach((row) => {
        const dup = state.transactions.some((t) => t.name === row.name && t.amount === row.amount && t.account === row.account);
        if (dup) { skipped++; return; }
        addTransaction(row); added++;
      });
      closeSheet(); renderApp();
      showToast(skipped ? `${added} transaksi diimpor · ${skipped} duplikat dilewati` : `${added} transaksi diimpor dari file contoh`);
      break;
    }
    case 'do-export': {
      const label = ds.kind === 'excel' ? 'Excel (.xlsx)' : ds.kind === 'word' ? 'Word (.docx)' : ds.kind === 'pdf' ? 'PDF' : 'CSV';
      const variants = { mutasi: 'Mutasi transaksi', rekap: 'Rekap bulanan', hutang: 'Buku hutang' };
      showToast(`${variants[ds.variant || 'mutasi']} · ${label} siap dibagikan (simulasi demo)`);
      break;
    }
    case 'toggle': {
      const key = ds.key;
      if (key === 'hideBalance') {
        state.hideBalance = !state.hideBalance;
        renderApp();
        if (state.sheet) updateSheet();
      } else if (key in state.settings) {
        state.settings[key] = !state.settings[key];
        if (state.view) renderApp();
        if (state.sheet) updateSheet();
        if (key === 'appLock') showToast(state.settings.appLock ? 'Kunci aplikasi aktif — PIN/biometrik saat buka' : 'Kunci aplikasi dimatikan');
        if (key === 'autoSync') showToast(state.settings.autoSync ? 'Sinkron otomatis aktif (WorkManager)' : 'Sinkron otomatis dijeda');
      }
      break;
    }
    case 'set-theme':
      state.theme = ds.theme; applyTheme(); renderApp();
      showToast(ds.theme === 'light' ? 'Tema terang aktif' : 'Tema gelap aktif');
      break;
    case 'set-accent':
      state.accent = ds.accent; applyTheme(); renderApp();
      break;
    case 'set-android': {
      const v = Number(ds.android) || 13;
      state.android = v;
      applyTheme();
      renderApp();
      if (state.view) renderApp();
      showToast(v >= 13 ? 'Kaca penuh · refraksi tepi, frost, rim' : v >= 12 ? 'Kaca Android 12 · frost + rim tanpa refraksi' : 'Kaca Android 7–11 · tint + rim tanpa blur');
      break;
    }
    case 'set-period':
      state.statsPeriod = ds.period; renderApp();
      break;
    case 'filter':
      state.filter = ds.filter; renderApp();
      break;
    case 'set-card-design': {
      const design = ['kaca', 'sumi', 'washi'].includes(ds.design) ? ds.design : 'kaca';
      state.cardDesign = design;
      applyTheme();
      renderApp();
      showToast(design === 'sumi' ? 'Kartu dompet · Sumi gelap' : design === 'washi' ? 'Kartu dompet · Washi terang' : 'Kartu dompet · Kaca');
      break;
    }
    case 'cal-toggle':
      state.calOpen = !state.calOpen;
      syncCalUI();
      break;
    case 'cal-day': {
      const day = Number(ds.day);
      state.calDay = state.calDay === day ? null : day;
      syncCalUI();
      updateActivityList();
      break;
    }
    case 'clear-cal-day':
      state.calDay = null;
      syncCalUI();
      updateActivityList();
      break;
    case 'sync-now': {
      if (state.syncing) break;
      state.syncing = true; updateSheet();
      setTimeout(() => {
        state.syncing = false;
        state.lastSync = 'Baru saja · ' + nowTime();
        if (state.sheet) updateSheet();
        renderApp();
        showToast('Backup terenkripsi AES-256-GCM terunggah');
      }, 1500);
      break;
    }
    case 'restore-ask': {
      const merge = ds.mode === 'merge';
      openModal({
        danger: !merge, icon: 'cloud',
        title: merge ? 'Pulihkan & gabungkan?' : 'Ganti semua data lokal?',
        body: merge
          ? 'Backup terenkripsi didekripsi di perangkat lalu digabung per transaksi. Transaksi lokal yang belum ada di backup tetap aman; duplikat dikenali dari fingerprint.'
          : 'Seluruh data lokal (transaksi, akun, hutang, pengaturan) akan diganti dengan isi backup. Sebaiknya ekspor dulu bila ragu.',
        confirmLabel: merge ? 'Gabungkan' : 'Ganti Semua',
        action: 'restore', payload: { mode: ds.mode, id: ds.id }
      });
      break;
    }
    case 'notif-accept': {
      const n = getNotif(ds.id);
      if (n) {
        addTransaction({ name: `${n.app} — ${n.title}`, amount: n.amount, type: n.type, category: n.category, account: n.account, note: 'Dari notifikasi' });
        state.notifications = state.notifications.filter((x) => x.id !== ds.id);
        updateSheet(); renderApp();
        showToast('Kandidat dicatat ke buku kas');
      }
      break;
    }
    case 'notif-dismiss': {
      state.notifications = state.notifications.filter((x) => x.id !== ds.id);
      updateSheet(); renderApp();
      showToast('Kandidat diabaikan & dihapus');
      break;
    }
    case 'export':
      showToast(ds.kind === 'csv' ? 'Ekspor CSV disiapkan (simulasi demo)' : 'Laporan PDF bulanan disiapkan (simulasi demo)');
      break;
    case 'import':
      showToast('Pilih file backup .zhkas terenkripsi (simulasi demo)', 'info');
      break;
    case 'add-account':
      showToast('Tambah akun bank/e-wallet/tunai ada di build Kotlin', 'info');
      break;
    case 'reset-ask':
      openModal({
        danger: true, icon: 'refresh', title: 'Reset data?',
        body: 'Semua transaksi, akun, dan pengaturan dikembalikan ke state awal demo. Di build final, reset menghasilkan aplikasi kosong tanpa data contoh.',
        confirmLabel: 'Reset', action: 'reset'
      });
      break;
    case 'close-sheet':
      closeSheet();
      break;
    case 'modal-close':
      closeModal();
      break;
    case 'modal-confirm': {
      const m = state.modal;
      if (!m) break;
      const act = m.action, payload = m.payload || {};
      closeModal();
      runModalAction(act, payload);
      break;
    }
    case 'replay-intro': {
      const screen = $('#screen');
      if (screen) { screen.scrollTop = 0; }
      renderApp();
      showToast('Animasi masuk diputar ulang');
      break;
    }
    default:
      break;
  }
}
