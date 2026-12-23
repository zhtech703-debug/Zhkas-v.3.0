/* Screen renderers (preview state -> phone frame). All figures are derived from state.
   Liquid Glass (Rajo Glass) + Wabi aesthetic. Uses global `state` from core.js. */

function renderApp() {
  const screen = $('#screen');
  if (!screen) return;
  const view = state.view || state.tab;
  const builders = { home: screenHome, activity: screenActivity, stats: screenStats, pinjaman: screenPinjaman, account: screenAccount, settings: screenSettings };
  const html = (builders[view] || screenHome)();
  const order = ['home', 'activity', 'stats', 'pinjaman', 'account'];
  const prev = renderApp._lastTab;
  let motion = 'enter-up';
  if (!state.view && order.includes(view) && prev && prev !== view && order.includes(prev)) {
    motion = order.indexOf(view) > order.indexOf(prev) ? 'enter-right' : 'enter-left';
  }
  renderApp._lastTab = state.view ? null : state.tab;
  screen.innerHTML = `<div class="screen-inner ${motion} screen-${esc(view)}">${html}</div>`;
  applyTheme();
  syncFoldLayout();
  renderDock();
  bindScreenDynamic();
  requestAnimationFrame(positionDockLiquid);
}

/* Foldable breakpoint (~680dp expanded width, mirrors WindowSizeClass in Compose).
   Cover/closed -> bottom dock + single column; unfolded -> side rail + two columns. */
function syncFoldLayout() {
  const screen = $('#phoneScreen');
  const phone = $('#phone');
  if (!screen || !phone) return;
  const was = screen.dataset.fold;
  // Tombol "Terbuka" memaksa rail samping walau jendela host lebih sempit dari 680px,
  // agar mode perangkat lipat selalu bisa didemokan; selebihnya mengikuti breakpoint 680px.
  const now = phone.dataset.device === 'unfolded' || screen.clientWidth >= 680 ? 'unfolded' : 'folded';
  screen.dataset.fold = now;
  if (was && was !== now) screen.classList.add('fold-settling');
  clearTimeout(syncFoldLayout._t);
  syncFoldLayout._t = setTimeout(() => screen.classList.remove('fold-settling'), 620);
  $$('.dev-btn').forEach((b) => b.classList.toggle('on', b.dataset.device === phone.dataset.device));
  positionDockLiquid();
}

function setDevice(device) {
  const phone = $('#phone');
  const screen = $('#phoneScreen');
  if (!phone || !screen) return;
  phone.dataset.device = device;
  syncFoldLayout();
}

function renderDock() {
  const dock = $('#dock');
  if (!dock) return;
  const on = (tab) => (!state.view && state.tab === tab ? 'on' : '');
  const tactile = (tab) => {
    if (tab === 'home') return '<span class="nav-tactile nt-arc" aria-hidden="true"></span>';
    if (tab === 'activity') return '<span class="nav-tactile nt-domino" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
    if (tab === 'stats') return '<span class="nav-tactile nt-sweep" aria-hidden="true"></span>';
    if (tab === 'account') return '<span class="nav-tactile nt-dial" aria-hidden="true"></span>';
    return '';
  };
  const tabBtn = (tab, label, ico) => `<button class="nav-item ${on(tab)}" data-action="tab" data-tab="${tab}" aria-label="${label}" ${on(tab) ? 'aria-current="page"' : ''}>${icon(ico)}<span>${label}</span>${tactile(tab)}</button>`;
  dock.className = 'dock';
  dock.setAttribute('role', 'navigation');
  dock.setAttribute('aria-label', 'Navigasi utama');
  dock.innerHTML = `
    <div class="dock-bar" id="dockBar">
      <div class="dock-tail" id="dockTail" aria-hidden="true"></div>
      <div class="dock-liquid" id="dockLiquid" aria-hidden="true"></div>
      ${tabBtn('home', 'Beranda', 'home')}
      ${tabBtn('activity', 'Aktivitas', 'activity')}
      ${tabBtn('stats', 'Statistik', 'stats')}
      ${tabBtn('pinjaman', 'Pinjaman', 'handCoins')}
      ${tabBtn('account', 'Akun', 'wallet')}
      <div class="dock-accent" id="dockAccent" aria-hidden="true">
        <span class="accent-item">${icon('home')}</span>
        <span class="accent-item">${icon('activity')}</span>
        <span class="accent-item">${icon('stats')}</span>
        <span class="accent-item">${icon('handCoins')}</span>
        <span class="accent-item">${icon('wallet')}</span>
      </div>
    </div>
    <button class="fab" data-action="open-add" aria-label="Catat transaksi" title="Catat transaksi" aria-haspopup="dialog"><span class="fab-ico">${icon('plus')}</span><span class="fab-lbl">Catat</span></button>`;
  window.__lgDockGen = (window.__lgDockGen || 0) + 1;
  const barEl = dock.querySelector('#dockBar');
  if (barEl) barEl.dataset.lgGen = String(window.__lgDockGen);
  bindDockLens();
  positionDockLiquid();
}

/* Rajo Glass / iOS 26 clear loupe tab bar: lensa kaca bening terangkat dari slotnya
   saat ditekan, lalu mengikuti jari bebas 2D (bisa ditarik lepas dari bar) dengan
   pegas-damper 320/28, swell, regangan kecepatan, dan rubber-band di ujung daftar.
   Dekat bar, tab terdekat menyala sebagai target drop; dilepas -> snap & pilih tab.
   Mode gerak dikurangi tetap bisa men-drag, tanpa swell/spring/animasi snap. */
/* Geometri istirahat lensa untuk tab ke-i, relatif ke padding box bar. Dipakai
   bersama oleh bindDockLens dan positionDockLiquid agar tidak ada dua rumus. */
function dockRestGeom(i) {
  const bar = $('#dockBar');
  const screen = $('#phoneScreen');
  if (!bar) return { x: 0, y: 0, w: 48, h: 48 };
  const its = Array.from(bar.querySelectorAll('.nav-item'));
  const it = its[Math.max(0, Math.min(i, its.length - 1))];
  if (!it) return { x: 0, y: 0, w: 48, h: 48 };
  const rail = screen?.dataset.fold === 'unfolded';
  if (rail) {
    const w = Math.max(44, bar.clientWidth - 14);
    const h = Math.max(42, Math.min(44, it.offsetHeight - 10));
    return { x: (bar.clientWidth - w) / 2, y: it.offsetTop + (it.offsetHeight - h) / 2, w, h };
  }
  const w = Math.max(48, it.offsetWidth - 8);
  const h = Math.max(40, bar.clientHeight - 18);
  return { x: it.offsetLeft + (it.offsetWidth - w) / 2, y: 9, w, h };
}

/* Rajo Glass / iOS 26 clear loupe: tetesan kaca bening mengikuti jari di sepanjang
   bar (horizontal di dock, vertikal di rail) dengan pegas-damper, swell, regangan
   kecepatan, rubber-band, proximity ikon, dan snap saat dilepas. Posisi selalu
   dikurung di dalam bar. Mode gerak dikurangi mengikuti jari 1:1 tanpa pegas. */
/* Rajo Glass / iOS 26 clear loupe, diport dari GlassTabBar resmi (@rajolabs/glass):
   posisi critically damped (k 1000 / c 63), stretch "jelly" dua tahap
   (pace 1000/63 -> speed 300/17), lensa terangkat 78/56, flick saat dilepas.
   Gerakan tetap di sepanjang sumbu bar; swell boleh melewati tepi bar. */
function bindDockLens() {
  const dock = $('#dock');
  const bar = $('#dockBar');
  const liquid = $('#dockLiquid');
  if (!dock || !bar || !liquid) return;
  if (bindDockLens._raf) { cancelAnimationFrame(bindDockLens._raf); bindDockLens._raf = 0; }

  const reduce = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const isRail = () => $('#phoneScreen')?.dataset.fold === 'unfolded';
  const items = () => Array.from(bar.querySelectorAll('.nav-item'));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const centers = () => items().map((it) => (isRail()
    ? it.offsetTop + it.offsetHeight / 2
    : it.offsetLeft + it.offsetWidth / 2));

  const localPoint = (e) => {
    const r = bar.getBoundingClientRect();
    return { x: e.clientX - r.left - bar.clientLeft, y: e.clientY - r.top - bar.clientTop };
  };

  const LIFT = 78 / 56;
  const GIVE = 0.00036;

  const drag = {
    on: false, id: null, moved: false, reduce: false,
    downIdx: 0, homeIdx: 0, startX: 0, startY: 0,
    lastX: 0, lastT: 0, vx: 0,
    place: 0, pace: 0, at: 0, speed: 0, target: 0,
    lift: 0, liftV: 0,
    sx: 1, sy: 1, hoverIdx: -1, lastFrame: 0,
  };

  const setProx = (pos) => {
    const l = Math.max(0, items().length - 1);
    const p0 = clamp(pos, 0, l);
    items().forEach((it, i) => {
      const t = clamp(1 - Math.abs(p0 - i), 0, 1);
      it.style.setProperty('--prox', (t * t * (3 - 2 * t)).toFixed(3));
    });
  };
  const clearProx = () => items().forEach((it) => it.style.removeProperty('--prox'));
  const clearHover = () => {
    items().forEach((it) => {
      it.style.removeProperty('--prox');
      it.classList.remove('lg-drop');
    });
    dock.classList.remove('has-drop');
  };

  const hoverAt = (lx, ly) => {
    const cs = centers();
    const l = cs.length - 1;
    if (l < 0) return { idx: -1 };
    const along = isRail() ? ly : lx;
    const edge = l > 0 ? Math.abs(cs[1] - cs[0]) / 2 : 28;
    if (along < cs[0] - edge - 6 || along > cs[l] + edge + 6) return { idx: -1 };
    let pos = 0;
    if (l > 0) {
      if (along <= cs[0]) pos = 0;
      else if (along >= cs[l]) pos = l;
      else {
        let i = 0;
        while (i < l - 1 && along > cs[i + 1]) i++;
        pos = i + (along - cs[i]) / ((cs[i + 1] - cs[i]) || 1);
      }
    }
    return { idx: clamp(Math.round(pos), 0, l) };
  };

  const applyHover = (lx, ly) => {
    const h = hoverAt(lx, ly);
    const prev = drag.hoverIdx;
    drag.hoverIdx = h.idx;
    items().forEach((it, i) => it.classList.toggle('lg-drop', i === h.idx));
    dock.classList.toggle('has-drop', h.idx >= 0);
    if (h.idx !== prev && h.idx >= 0 && typeof navigator.vibrate === 'function' && !reduce()) {
      try { navigator.vibrate(5); } catch (_) { /* opsional */ }
    }
  };

  const paint = () => {
    const cs = centers();
    if (!cs.length) return;
    const end = cs[cs.length - 1];
    const tabW = cs.length > 1 ? Math.abs(cs[1] - cs[0]) : 70;
    const place = clamp(drag.place, 0, end);
    const room = Math.min(place, end - place);
    // Di ujung bar lensa menahan lebarnya agar tidak tumbuh keluar layar.
    const most = 0.2 * Math.max(0.3, Math.min(1, room / (tabW / 4)));
    const at = clamp(drag.at, -0.2, most);
    const wideS = 1 / (1 - at);
    const tallS = 1 - clamp(drag.at / 3, -0.07, 0.07);
    const lift = clamp(drag.lift, 0, 1.1);
    const base = 1 / LIFT + (1 - 1 / LIFT) * Math.min(1, lift);

    const P = Math.max(70, Math.min(70, tabW * 1.2));
    const H = Math.max(48, bar.offsetHeight - 8);
    const lw = P * LIFT;
    const lh = H * LIFT;
    const x = place - lw / 2;
    const y = (bar.clientHeight - lh) / 2;

    const swell = drag.on ? 1 + 16 / (bar.offsetWidth || 344) : 1;
    drag.sx = (base * wideS) / (drag.on ? swell : 1);
    drag.sy = base * tallS;
    const rajo = $('#phoneScreen')?.dataset.dock === 'rajo';
    liquid.style.width = `${lw.toFixed(1)}px`;
    liquid.style.height = `${lh.toFixed(1)}px`;
    liquid.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${drag.sx.toFixed(3)}, ${drag.sy.toFixed(3)})`;
    liquid.style.opacity = rajo ? '1' : String(clamp(lift * 1.8, 0, 1));
    dock.style.setProperty('--press', lift.toFixed(3));
    bar.style.transform = drag.on ? `scaleX(${swell.toFixed(4)})` : '';
    const anchor = cs[clamp(drag.homeIdx, 0, cs.length - 1)] || 0;
    const leanF = clamp((place - anchor) / ((tabW * cs.length) || 1), -1, 1);
    const lean = 4 * Math.sign(leanF) * (1 - (1 - Math.abs(leanF)) ** 2);
    bar.style.setProperty('--lean', drag.on ? `${lean.toFixed(2)}px` : '0px');

    // Salinan aksen yang hanya terlihat di dalam lensa (accent copy ala Rajo).
    const accentRow = document.getElementById('dockAccent');
    if (accentRow) {
      const showAccent = rajo && drag.on;
      accentRow.style.opacity = showAccent ? '1' : '0';
      if (showAccent) {
        const vw = lw * drag.sx;
        const vh = lh * drag.sy;
        const left = clamp(place - vw / 2, 0, bar.clientWidth);
        const right = clamp(place + vw / 2, 0, bar.clientWidth);
        const top = clamp((bar.clientHeight - vh) / 2, 0, bar.clientHeight);
        const bottom = clamp((bar.clientHeight + vh) / 2, 0, bar.clientHeight);
        accentRow.style.clipPath = `inset(${top.toFixed(1)}px ${(bar.clientWidth - right).toFixed(1)}px ${(bar.clientHeight - bottom).toFixed(1)}px ${left.toFixed(1)}px round 50%)`;
      }
    }
    liquid.style.setProperty('--lg-hx', (isRail() ? 50 : 50 - clamp(drag.pace * 0.02, -20, 20)).toFixed(1) + '%');
    liquid.style.setProperty('--lg-hy', (isRail() ? 24 - clamp(drag.pace * 0.02, -14, 14) : 24).toFixed(1) + '%');

    if (drag.on || lift > 0.02) setProx(tabW ? (place - tabW / 2) / tabW : 0);
    else clearProx();

    const tail = document.getElementById('dockTail');
    if (tail) {
      const dir = drag.pace >= 0 ? 1 : -1;
      const dist = Math.min(14, Math.abs(drag.pace) * 0.012);
      const ox = isRail() ? 0 : dir * dist;
      const oy = isRail() ? dir * dist : 0;
      tail.style.transform = `translate3d(${(place - ox - 17).toFixed(1)}px, ${(bar.clientHeight / 2 - oy - 13).toFixed(1)}px, 0) scale(${(0.8 + Math.min(0.18, Math.abs(drag.pace) / 9000)).toFixed(2)})`;
      tail.style.opacity = String(Math.min(0.38, Math.abs(drag.pace) / 3000));
    }
  };

  const step = (now) => {
    const dt = drag.lastFrame ? clamp((now - drag.lastFrame) / 1000, 0.001, 0.032) : 1 / 60;
    drag.lastFrame = now;
    const h = dt / 4;
    for (let i = 0; i < 4; i++) {
      drag.pace += (1000 * (drag.target - drag.place) - 63 * drag.pace) * h;
      drag.place += drag.pace * h;
      const want = drag.on ? drag.pace * GIVE : 0;
      drag.speed += (300 * (want - drag.at) - 17 * drag.speed) * h;
      drag.at += drag.speed * h;
    }
    drag.liftV += ((drag.on ? 1 : 0) - drag.lift) * 250 * dt - drag.liftV * 20 * dt;
    drag.lift += drag.liftV * dt;
    paint();
    bindDockLens._raf = requestAnimationFrame(step);
  };

  const startLoop = () => {
    if (bindDockLens._raf) return;
    drag.lastFrame = 0;
    bindDockLens._raf = requestAnimationFrame(step);
  };
  const stopLoop = () => {
    if (bindDockLens._raf) { cancelAnimationFrame(bindDockLens._raf); bindDockLens._raf = 0; }
    drag.lastFrame = 0;
  };

  bar.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const its = items();
    if (!its.length) return;
    e.preventDefault();
    const cs = centers();
    const lp = localPoint(e);
    const along = isRail() ? lp.y : lp.x;
    let idx = 0, best = Infinity;
    cs.forEach((c, i) => { const d = Math.abs(c - along); if (d < best) { best = d; idx = i; } });
    const active = Math.max(0, its.findIndex((it) => it.classList.contains('on')));

    drag.on = true; drag.id = e.pointerId; drag.moved = false;
    drag.reduce = reduce(); drag.downIdx = idx; drag.homeIdx = active;
    drag.startX = e.clientX; drag.startY = e.clientY;
    drag.lastX = along; drag.lastT = performance.now(); drag.vx = 0;
    drag.place = cs[idx] ?? 0; drag.target = drag.place;
    drag.pace = 0; drag.at = 0; drag.speed = 0; drag.liftV = 0;
    drag.hoverIdx = -1;
    dock.classList.add('lensing');
    try { bar.setPointerCapture(e.pointerId); } catch (_) { /* opsional */ }
    if (drag.reduce) { drag.place = drag.target; drag.lift = 1; paint(); }
    else startLoop();
  });

  bar.addEventListener('pointermove', (e) => {
    if (!drag.on || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
      drag.moved = true;
      dock.classList.add('detached');
    }
    const cs = centers();
    const end = cs[cs.length - 1] || 0;
    const lp = localPoint(e);
    const along = isRail() ? lp.y : lp.x;
    const now = performance.now();
    const dt = Math.max(8, now - drag.lastT);
    drag.vx = (along - drag.lastX) / dt;
    drag.lastX = along;
    drag.lastT = now;
    // Rajo: posisi jari dipetakan langsung, tanpa keluar dari bar.
    drag.target = clamp(along, 0, end);
    applyHover(lp.x, lp.y);
    if (drag.reduce) { drag.place = drag.target; paint(); }
  });

  const finish = (e, cancelled) => {
    if (!drag.on || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
    drag.on = false;
    stopLoop();
    bar.style.setProperty('--lean', '0px');
    bar.style.transform = '';
    dock.style.setProperty('--press', '0');
    const accentRow = document.getElementById('dockAccent');
    if (accentRow) accentRow.style.opacity = '0';
    try { bar.releasePointerCapture?.(e.pointerId); } catch (_) { /* opsional */ }
    const its = items();
    const cs = centers();
    const l = Math.max(0, its.length - 1);
    const tabW = cs.length > 1 ? Math.abs(cs[1] - cs[0]) : 70;
    if (cancelled) {
      window.__lgLensFrom = null;
      dock.classList.remove('lensing', 'detached');
      clearHover();
      positionDockLiquid();
      return;
    }
    // Flick: lanjut ke tab berikutnya bila dilepas dengan kecepatan (hanya bila
    // gerakan terakhir masih segar dan lensa tidak berhenti tepat di tengah tab).
    const fresh = performance.now() - drag.lastT < 90;
    const nearest = clamp(Math.round(drag.target / (tabW || 1)), 0, l);
    const centered = Math.abs(drag.target - nearest * tabW) < tabW * 0.18;
    const ahead = drag.moved
      ? drag.target + (fresh && !centered ? drag.vx * 120 : 0)
      : (cs[drag.downIdx] ?? 0);
    const idx = clamp(Math.round(ahead / tabW), 0, l);
    if (drag.moved) {
      window.__lgLensFrom = {
        axis: isRail() ? 'y' : 'x',
        gen: Number(bar.dataset.lgGen) || 0,
        c: drag.place,
        w: parseFloat(liquid.style.width) || 58,
        h: parseFloat(liquid.style.height) || 44,
        sx: drag.sx || 1, sy: drag.sy || 1,
        ts: Date.now(),
      };
    } else {
      window.__lgLensFrom = null;
    }
    dock.classList.remove('lensing', 'detached');
    clearHover();
    const target = its[idx];
    if (target) target.click();
  };
  bar.addEventListener('pointerup', (e) => finish(e, false));
  bar.addEventListener('pointercancel', (e) => finish(e, true));

  bar.addEventListener('keydown', (e) => {
    const its = items();
    const i = its.indexOf(document.activeElement);
    if (i < 0) return;
    const fwd = e.key === 'ArrowRight' || e.key === 'ArrowDown';
    const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
    let next = null;
    if (fwd) next = Math.min(its.length - 1, i + 1);
    else if (back) next = Math.max(0, i - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = its.length - 1;
    if (next === null || next === i) return;
    e.preventDefault();
    its[next].focus();
  });

  bar.addEventListener('lostpointercapture', () => {
    if (!drag.on) return;
    drag.on = false;
    stopLoop();
    window.__lgLensFrom = null;
    dock.classList.remove('lensing', 'detached');
    clearHover();
    positionDockLiquid();
  });
}

/* Tempatkan droplet di tab aktif. Jika baru dilepas dari scrub, droplet meluncur
   dari posisi lepas (tetap di dalam bar) ke tab tujuan lewat WAAPI. */
function positionDockLiquid() {
  const bar = $('#dockBar');
  const liquid = $('#dockLiquid');
  const screen = $('#phoneScreen');
  if (!bar || !liquid) return;
  const active = bar.querySelector('.nav-item.on');
  if (!active) { liquid.style.opacity = '0'; return; }
  const rail = screen?.dataset.fold === 'unfolded';
  const dock = $('#dock');
  if (dock) dock.classList.remove('lensing', 'detached', 'has-drop');
  bar.querySelectorAll('.nav-item').forEach((it) => {
    it.style.removeProperty('--prox');
    if (!dock?.classList.contains('detached')) it.classList.remove('lg-drop');
  });
  liquid.style.removeProperty('--lg-hx');
  liquid.style.removeProperty('--lg-hy');
  const activeIdx = Array.from(bar.querySelectorAll('.nav-item')).indexOf(active);
  const geom = dockRestGeom(activeIdx);
  const rajo = screen?.dataset.dock === 'rajo' && !rail;
  let w = geom.w, h = geom.h;
  let x = Math.round(geom.x), y = Math.round(geom.y);
  if (rajo) {
    // Pil istirahat Rajo: satu tab lebar (min 70) setinggi PILL (bar - 8).
    w = 70;
    h = Math.max(48, bar.offsetHeight - 8);
    x = Math.round(geom.x + geom.w / 2 - w / 2);
    y = Math.round((bar.clientHeight - h) / 2);
  }
  const finalT = `translate3d(${x}px, ${y}px, 0)`;
  const prev = window.__lgLensFrom;
  const reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const fresh = !reduce && prev && Date.now() - prev.ts < 750 && prev.axis === (rail ? 'y' : 'x')
    && prev.gen !== (Number(bar.dataset.lgGen) || 0);
  if (fresh && typeof liquid.animate === 'function') {
    window.__lgLensFrom = null;
    liquid.classList.add('lg-snap');
    if (dock) dock.classList.add('snapping');
    const cw = prev.w || w;
    const ch = prev.h || h;
    const targetC = rail ? geom.y + geom.h / 2 : geom.x + geom.w / 2;
    const fromX = rail ? geom.x : prev.c - cw / 2;
    const fromY = rail ? prev.c - ch / 2 : (bar.clientHeight - ch) / 2;
    const toX = rajo ? x + (w - cw) / 2 : (rail ? geom.x : targetC - cw / 2);
    const toY = rajo ? y + (h - ch) / 2 : (rail ? targetC - ch / 2 : geom.y);
    liquid.style.width = cw + 'px';
    liquid.style.height = ch + 'px';
    liquid.style.opacity = '1';
    const anim = liquid.animate(
      [
        { transform: `translate3d(${fromX.toFixed(2)}px, ${fromY.toFixed(2)}px, 0) scale(${prev.sx.toFixed(3)}, ${prev.sy.toFixed(3)})`, opacity: 1 },
        { transform: `translate3d(${toX.toFixed(2)}px, ${toY.toFixed(2)}px, 0) scale(${rajo ? 1 : 0.7}, ${rajo ? 1 : 0.7})`, opacity: rajo ? 1 : 0 },
      ],
      { duration: 420, easing: 'cubic-bezier(0.2, 1.15, 0.3, 1)' }
    );
    const done = () => {
      liquid.classList.remove('lg-snap');
      liquid.style.width = w + 'px';
      liquid.style.height = h + 'px';
      liquid.style.transform = finalT;
      liquid.style.opacity = rajo ? '1' : '0';
      const tail = document.getElementById('dockTail');
      if (tail) tail.style.opacity = '0';
      if (dock) dock.classList.remove('snapping');
    };
    anim.onfinish = done;
    anim.oncancel = done;
  } else {
    if (prev && (reduce || Date.now() - prev.ts >= 750)) window.__lgLensFrom = null;
    liquid.style.width = w + 'px';
    liquid.style.height = h + 'px';
    liquid.style.transform = finalT;
    liquid.style.opacity = rajo ? '1' : '0';
    const tail = document.getElementById('dockTail');
    if (tail) tail.style.opacity = '0';
  }
}

/* Micro-animation taktil pasca-sentuh (~700ms spring overshoot) pada ikon tab:
   arc Timer di Beranda, domino Routines di Aktivitas, jarum Clock di Statistik,
   dial bergerigi Settings di Akun. Diputar ulang walau tab yang sama diketuk. */
function tactilePop(tab) {
  const run = () => {
    const el = document.querySelector(`#dockBar .nav-item[data-tab="${tab}"]`);
    if (!el) return;
    el.classList.remove('tactile-pop');
    void el.offsetWidth;
    el.classList.add('tactile-pop');
    clearTimeout(tactilePop._t);
    tactilePop._t = setTimeout(() => el.classList.remove('tactile-pop'), 780);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
  else run();
}

function bindScreenDynamic() {
  const screen = $('#screen');
  if (!screen) return;
  const hero = screen.querySelector('.hero-card');
  if (hero) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      hero.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
      hero.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
      hero.style.transform = `perspective(700px) rotateX(${((0.5 - py) * 5).toFixed(2)}deg) rotateY(${((px - 0.5) * 6).toFixed(2)}deg)`;
    });
    hero.addEventListener('pointerleave', () => { hero.style.transform = ''; hero.style.setProperty('--gx', '80%'); hero.style.setProperty('--gy', '0%'); });
  }
}

/* Gerak kaca iOS: sheen mengikuti jari/kursor pada permukaan kaca, plus geser antar tab
   (swipe kiri/kanan) khusus sentuhan. Didaftarkan sekali di #phoneScreen. */
function initLiquidGlass() {
  const screen = $('#phoneScreen');
  if (!screen || screen.dataset.lgInit) return;
  screen.dataset.lgInit = '1';
  let raf = 0;
  let lastEvt = null;
  let prevTarget = null;
  const applySheen = () => {
    raf = 0;
    const e = lastEvt;
    if (!e) return;
    const target = e.target.closest?.('.glass-card, .glass, .dock-bar, .quick-btn, .btn.primary, .modal');
    if (prevTarget && prevTarget !== target) {
      prevTarget.style.removeProperty('--px');
      prevTarget.style.removeProperty('--py');
    }
    prevTarget = target && screen.contains(target) ? target : null;
    if (!prevTarget) return;
    const r = prevTarget.getBoundingClientRect();
    if (!r.width || !r.height) return;
    prevTarget.style.setProperty('--px', (((e.clientX - r.left) / r.width) * 100).toFixed(1) + '%');
    prevTarget.style.setProperty('--py', (((e.clientY - r.top) / r.height) * 100).toFixed(1) + '%');
  };
  screen.addEventListener('pointermove', (e) => {
    lastEvt = e;
    if (!raf) raf = requestAnimationFrame(applySheen);
  }, { passive: true });
  screen.addEventListener('pointerleave', () => {
    if (prevTarget) { prevTarget.style.removeProperty('--px'); prevTarget.style.removeProperty('--py'); }
    prevTarget = null;
  }, { passive: true });

  // Swipe kiri/kanan antar tab di area konten (khusus sentuhan, tidak mengganggu scroll/teks).
  const sc = $('#screen');
  if (sc) {
    let sw = null;
    sc.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || state.sheet || state.modal || state.view) return;
      if (e.target.closest?.('input, textarea, select, button, a, .cal-card, .debt-card')) return;
      sw = { x: e.clientX, y: e.clientY, t: performance.now() };
    }, { passive: true });
    sc.addEventListener('pointerup', (e) => {
      if (!sw || e.pointerType !== 'touch') return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y, dt = performance.now() - sw.t;
      sw = null;
      if (dt > 650 || Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      const order = ['home', 'activity', 'stats', 'pinjaman', 'account'];
      const next = order[order.indexOf(state.tab) + (dx < 0 ? 1 : -1)];
      if (!next) return;
      state.tab = next; state.view = null;
      sc.scrollTop = 0;
      renderApp();
    }, { passive: true });
  }
}

/* ------------------------------- transaction row ------------------------------- */
function txSubline(t) {
  if (t.type === 'transfer') return `Transfer · ${accountName(t.account)} → ${accountName(t.toAccount)}`;
  if (t.category === 'hutang' && t.type === 'income') return `Piutang kembali · ${accountName(t.account)}`;
  return `${catInfo(t).label} · ${accountName(t.account)}`;
}

function txRow(t) {
  const info = catInfo(t);
  const trf = t.type === 'transfer';
  const cls = t.type === 'income' ? 'pos' : trf ? 'trf' : 'neg';
  const sign = trf ? '' : t.type === 'income' ? '+' : '−';
  const isDebt = t.category === 'hutang' && t.type === 'income';
  return `<button class="tx-row pressable" data-action="open-detail" data-id="${t.id}">
    <span class="cat-ico" style="--c:${info.color}">${icon(isDebt ? 'handCoins' : info.icon)}</span>
    <span class="tx-main"><b>${esc(t.name)}</b><span>${esc(txSubline(t))}</span></span>
    <span class="tx-amt"><b class="${cls} num">${sign}${fmt(t.amount)}</b><span>${esc(t.time || '')}</span></span>
  </button>`;
}

/* ------------------------------- HOME ------------------------------- */
function screenHome() {
  const total = totalBalance();
  const whole = Math.round(total).toLocaleString('id-ID');
  const notifCount = state.notifications.length;
  const spent = budgetSpentTotal();
  const bTotal = budgetTotal();
  const pct = budgetPct();
  const over = spent > bTotal;
  const remaining = Math.max(0, bTotal - spent);
  const recent = state.transactions.slice(0, 4);
  const last30 = state.transactions.filter((t) => txInWindow(t, 0, 30));
  const net30 = sumFlow(last30, 'income') - sumFlow(last30, 'expense');
  const budgetBars = BUDGET_KEYS.map((k, i) => {
    const w = ((state.budget.limits[k] || 0) / Math.max(1, bTotal)) * 100;
    return `<i style="width:${w.toFixed(1)}%;opacity:${(0.9 - i * 0.085).toFixed(2)}"></i>`;
  }).join('');
  const firstName = (state.profile.name || 'Pengguna').split(' ')[0];

  return `
  <div class="topbar">
    <div class="hello"><span>${greetingWord()},</span><b>${esc(firstName)}</b></div>
    <div class="tools">
      <button class="icon-btn" data-action="open-sheet" data-sheet="notif" aria-label="Kotak notifikasi">${icon('bell')}${notifCount ? `<span class="dot">${notifCount}</span>` : ''}</button>
      <button class="icon-btn" data-action="open-settings" aria-label="Pengaturan">${icon('gear')}</button>
    </div>
  </div>

  <div class="home-layout">
    <div class="home-main">
      <section class="hero-card glass" aria-label="Ringkasan saldo">
        <div class="hero-art" aria-hidden="true">
          <svg class="enso" viewBox="0 0 140 140"><path d="M107 30C90 13 60 12 40 29 18 48 14 82 32 103c17 20 50 24 73 9 21-14 29-40 18-61-6-13-17-23-30-28"/></svg>
        </div>
        <div class="hero-top">
          <span class="lbl">${icon('wallet')} Total saldo</span>
          <button class="eye" data-action="toggle" data-key="hideBalance" aria-label="${state.hideBalance ? 'Tampilkan saldo' : 'Sembunyikan saldo'}">${icon(state.hideBalance ? 'eyeOff' : 'eye')}</button>
        </div>
        ${state.hideBalance
          ? `<div class="balance hidden-val"><span class="cur">Rp</span>••••••</div>`
          : `<div class="balance"><span class="cur">Rp</span>${whole}</div>`}
        <div class="balance-sub"><span class="pill ${net30 >= 0 ? 'pos' : 'neg'}">${icon(net30 >= 0 ? 'arrowDown' : 'arrowUp')} ${state.hideBalance ? '••••' : fmtSigned(net30)}</span><span>arus bersih 30 hari · ${state.accounts.length} akun</span></div>
        <div class="hero-stats">
          <div class="hero-stat in"><span>${icon('arrowDown')} Masuk · 30 hari</span><b class="num">${state.hideBalance ? '••••••' : '+' + fmtCompact(monthIncome())}</b></div>
          <div class="hero-stat out"><span>${icon('arrowUp')} Keluar · 30 hari</span><b class="num">${state.hideBalance ? '••••••' : '−' + fmtCompact(monthExpense())}</b></div>
        </div>
      </section>

      <div class="quick-grid">
        <button class="quick-btn" data-action="open-add" data-scan="1"><span class="qi">${icon('scan')}</span>Scan Struk</button>
        <button class="quick-btn" data-action="open-add" data-voice="1"><span class="qi">${icon('mic')}</span>Catat Suara</button>
        <button class="quick-btn" data-action="open-sheet" data-sheet="notif"><span class="qi">${icon('bell')}</span>Notifikasi${notifCount ? `<span class="qbadge">${notifCount}</span>` : ''}</button>
        <button class="quick-btn" data-action="open-add" data-type="transfer"><span class="qi">${icon('transfer')}</span>Transfer</button>
      </div>

      <section class="budget-card glass">
        <div class="ring" style="--p:${pct}"><b>${pct}%</b></div>
        <div class="budget-main">
          <div class="bt"><h3>Budget bulan ini</h3><button class="link-mini" data-action="open-sheet" data-sheet="budget">Kelola</button></div>
          <div class="b-rem num ${over ? 'neg' : ''}">${over ? 'Lewat ' + fmt(spent - bTotal) : 'Sisa ' + fmt(remaining)}</div>
          <div class="b-sub">Terpakai ${fmt(spent)} dari ${fmt(bTotal)} · gaji ${fmt(state.budget.salary)}</div>
          <div class="cat-bars" aria-hidden="true">${budgetBars}</div>
          <div class="budget-note">${icon('info')} Rencana saja — tanpa transaksi otomatis</div>
        </div>
      </section>
    </div>

    <div class="home-side">
      <div class="sec-head"><h2>Transaksi Terakhir</h2><button class="link" data-action="tab" data-tab="activity">Lihat semua ${icon('chevronRight')}</button></div>
      <div class="tx-list box glass">${recent.map(txRow).join('')}</div>

      <div class="sec-head"><h2>Akun & Dompet</h2><button class="link" data-action="tab" data-tab="account">Kelola ${icon('chevronRight')}</button></div>
      <div class="mini-wallets">
        ${state.accounts.map((a) => `<button class="mini-wallet ${WALLET_CLASS[a.id] || 'wallet-default'}" data-action="open-sheet" data-sheet="account" data-id="${a.id}">
          <span>${esc(a.kind)} · ${esc(a.brand)}</span><b>${esc(a.name)}</b><em class="num">${state.hideBalance ? '••••••' : fmt(a.balance)}</em>
        </button>`).join('')}
      </div>
    </div>
  </div>`;
}

/* ------------------------------- ACTIVITY ------------------------------- */
function filteredTransactions() {
  const q = state.search.trim().toLowerCase();
  return state.transactions.filter((t) => {
    if (state.accountFilter) {
      if (t.account !== state.accountFilter && t.toAccount !== state.accountFilter) return false;
    }
    if (state.filter !== 'all' && t.type !== state.filter) return false;
    if (state.calDay != null) {
      const d = txDate(t);
      const now = new Date();
      if (d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth() || d.getDate() !== state.calDay) return false;
    }
    if (!q) return true;
    const hay = [t.name, catInfo(t).label, accountName(t.account), t.toAccount ? accountName(t.toAccount) : '', t.note || ''].join(' ').toLowerCase();
    return hay.includes(q);
  });
}

function txGroupsHTML() {
  const list = filteredTransactions();
  if (!list.length) {
    return `<div class="empty-state">${icon('search')}<div>Belum ada transaksi yang cocok.<br/>Coba kata kunci lain atau ubah filter.</div></div>`;
  }
  const groups = [
    { key: 'today', label: 'Hari ini' },
    { key: 'yesterday', label: 'Kemarin' },
    { key: 'earlier', label: 'Lebih lama' }
  ];
  return groups.map((g) => {
    const items = list.filter((t) => t.day === g.key);
    if (!items.length) return '';
    const counted = items.filter((t) => t.type !== 'transfer');
    const net = sumFlow(counted, 'income') - sumFlow(counted, 'expense');
    const trfCount = items.length - counted.length;
    return `<div class="day-group">
      <div class="day-head"><b>${g.label}</b><span>${items.length} transaksi${counted.length ? ' · net ' + fmtSigned(net) : ''}${trfCount ? ' · ' + trfCount + ' transfer' : ''}</span></div>
      <div class="tx-list box glass">${items.map(txRow).join('')}</div>
    </div>`;
  }).join('');
}

function screenActivity() {
  const filters = [['all', 'Semua'], ['expense', 'Pengeluaran'], ['income', 'Pemasukan'], ['transfer', 'Transfer']];
  const acc = state.accountFilter ? getAccount(state.accountFilter) : null;
  const shown = filteredTransactions().length;
  return `
  <div class="page-title page-title-row">
    <div><h1>Aktivitas</h1><p class="activity-sub">${activitySubtitle()}</p></div>
    <button class="icon-btn" data-action="open-settings" aria-label="Pengaturan">${icon('gear')}</button>
  </div>
  <div class="activity-layout">
    <div class="activity-controls">
      ${calendarHTML()}
      <div class="search-box">${icon('search')}<input id="txSearch" type="search" placeholder="Cari transaksi, kategori, akun tujuan..." value="${esc(state.search)}" autocomplete="off" /></div>
      <div class="chips-row">${filters.map(([k, l]) => `<button class="chip ${state.filter === k ? 'on' : ''}" data-action="filter" data-filter="${k}">${l}</button>`).join('')}</div>
      <div id="calBanner">${calBannerHTML()}</div>
      ${acc ? `<button class="filter-banner glass" data-action="clear-account-filter">${icon('wallet')}<span>Riwayat rekening <b>${esc(acc.name)}</b> · termasuk transfer masuk & keluar</span>${icon('close')}</button>` : ''}
    </div>
    <div id="txGroups" class="day-groups" style="display:flex;flex-direction:column;gap:14px">${txGroupsHTML()}</div>
  </div>`;
}

/* Kalender transaksi (pola Artha Tracker: bisa dilipat jadi satu minggu + titik arus kas harian). */
function activityCalendarData() {
  const now = new Date();
  const year = now.getFullYear(), month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7;
  const weeks = Math.ceil((firstDow + daysInMonth) / 7);
  const map = {};
  state.transactions.forEach((t) => {
    const dt = txDate(t);
    if (dt.getFullYear() !== year || dt.getMonth() !== month) return;
    const m = map[dt.getDate()] || (map[dt.getDate()] = { income: 0, expense: 0 });
    if (t.type === 'income') m.income += t.amount;
    else if (t.type === 'expense') m.expense += t.amount;
  });
  return { now, year, month, daysInMonth, firstDow, weeks, map };
}

function calendarFocusWeek(cal) {
  const day = state.calDay || cal.now.getDate();
  return Math.floor((cal.firstDow + day - 1) / 7);
}

function calendarHTML() {
  const cal = activityCalendarData();
  const monthLabel = cal.now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  const focus = calendarFocusWeek(cal);
  const weekdays = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  let weeksHTML = '';
  for (let w = 0; w < cal.weeks; w++) {
    let cells = '';
    for (let c = 0; c < 7; c++) {
      const day = w * 7 + c - cal.firstDow + 1;
      if (day < 1 || day > cal.daysInMonth) { cells += `<span class="cal-day empty" aria-hidden="true"></span>`; continue; }
      const m = cal.map[day];
      const on = state.calDay === day;
      const today = day === cal.now.getDate();
      const dots = `${m?.income ? '<b class="in"></b>' : ''}${m?.expense ? '<b class="out"></b>' : ''}`;
      cells += `<button class="cal-day ${on ? 'on' : ''} ${today ? 'today' : ''}" data-action="cal-day" data-day="${day}" aria-pressed="${on}" aria-label="${day} ${monthLabel}${m ? `, masuk ${fmt(m.income)}, keluar ${fmt(m.expense)}` : ', tanpa transaksi'}"><span>${day}</span><i class="cal-dots">${dots}</i></button>`;
    }
    weeksHTML += `<div class="cal-week ${w === focus ? 'focus' : ''}">${cells}</div>`;
  }
  return `<section class="cal-card glass-card ${state.calOpen ? '' : 'folded'}" id="calCard" data-first="${cal.firstDow}" data-today="${cal.now.getDate()}" data-month="${monthLabel}" data-weeks="${cal.weeks}" style="--cal-focus:${focus};--cal-weeks:${cal.weeks}" aria-label="Kalender transaksi ${monthLabel}">
    <div class="cal-head">
      <div><b>${monthLabel}</b><span class="cal-sub">${state.calDay ? `Tanggal ${state.calDay} dipilih` : 'Kalender transaksi'}</span></div>
      <button class="cal-fold" data-action="cal-toggle" aria-expanded="${state.calOpen}" aria-controls="calGrid">${state.calOpen ? 'Lipat' : 'Bentang'} ${icon(state.calOpen ? 'chevronUp' : 'chevronDown')}</button>
    </div>
    <div class="cal-weekdays" aria-hidden="true">${weekdays.map((d) => `<span>${d}</span>`).join('')}</div>
    <div class="cal-viewport" id="calGrid"><div class="cal-grid">${weeksHTML}</div></div>
  </section>`;
}

function calBannerHTML() {
  if (state.calDay == null) return '';
  const now = new Date();
  const monthLabel = now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  return `<button class="filter-banner glass" data-action="clear-cal-day">${icon('calendar')}<span>Tanggal <b>${state.calDay} ${monthLabel}</b> · hanya transaksi hari itu</span>${icon('close')}</button>`;
}

function activitySubtitle() {
  const acc = state.accountFilter && getAccount(state.accountFilter) ? ' · ' + getAccount(state.accountFilter).name : '';
  const day = state.calDay != null ? ` · tgl ${state.calDay}` : '';
  return `${state.transactions.length} transaksi · ${filteredTransactions().length} tampil${acc}${day}`;
}

function updateActivityList() {
  const box = $('#txGroups');
  if (box) box.innerHTML = txGroupsHTML();
  const sub = $('.activity-sub');
  if (sub) sub.textContent = activitySubtitle();
  const banner = $('#calBanner');
  if (banner) banner.innerHTML = calBannerHTML();
}

/* Sinkronkan tampilan kalender (lipat/fokus minggu/pilihan tanggal) tanpa render ulang layar. */
function syncCalUI() {
  const card = $('#calCard');
  if (!card) return;
  const cal = activityCalendarData();
  const focus = calendarFocusWeek(cal);
  card.style.setProperty('--cal-focus', focus);
  card.classList.toggle('folded', !state.calOpen);
  const fold = card.querySelector('.cal-fold');
  if (fold) {
    fold.setAttribute('aria-expanded', String(state.calOpen));
    fold.innerHTML = `${state.calOpen ? 'Lipat' : 'Bentang'} ${icon(state.calOpen ? 'chevronUp' : 'chevronDown')}`;
  }
  const sub = card.querySelector('.cal-sub');
  if (sub) sub.textContent = state.calDay ? `Tanggal ${state.calDay} dipilih` : 'Kalender transaksi';
  $$('.cal-week', card).forEach((w, i) => w.classList.toggle('focus', i === focus));
  $$('.cal-day[data-day]', card).forEach((b) => {
    const on = Number(b.dataset.day) === state.calDay;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

/* ------------------------------- STATS ------------------------------- */
function statsBuckets(period) {
  const dayMs = 86400000;
  const now = Date.now();
  const out = [];
  if (period === 'week') {
    const names = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    for (let i = 0; i < 7; i++) {
      const ago = 6 - i;
      out.push({ label: names[new Date(now - ago * dayMs).getDay()], lo: ago, hi: ago + 1 });
    }
  } else if (period === 'month') {
    for (let i = 0; i < 6; i++) {
      const lo = (5 - i) * 5;
      out.push({ label: `${lo + 1}–${lo + 5}`, lo, hi: lo + 5 });
    }
  } else {
    for (let i = 0; i < 6; i++) {
      const lo = (5 - i) * 61;
      const d = new Date(now - (lo + 30) * dayMs);
      out.push({ label: d.toLocaleDateString('id-ID', { month: 'short' }), lo, hi: lo + 61 });
    }
  }
  return out.map((b) => {
    const list = state.transactions.filter((t) => txInWindow(t, b.lo, b.hi));
    return { label: b.label, inflow: sumFlow(list, 'income'), outflow: sumFlow(list, 'expense') };
  });
}

function screenStats() {
  const period = state.statsPeriod;
  const cfg = {
    week: { win: [0, 7], prev: [7, 14], label: '7 hari terakhir', flowLabel: 'Arus kas harian · 7 hari terakhir' },
    month: { win: [0, 30], prev: [30, 60], label: '30 hari terakhir', flowLabel: 'Arus kas per 5 hari · 30 hari terakhir' },
    year: { win: [0, 365], prev: [365, 730], label: '1 tahun terakhir', flowLabel: 'Arus kas per 2 bulan · 1 tahun terakhir' }
  }[period];

  const periodTx = state.transactions.filter((t) => txInWindow(t, cfg.win[0], cfg.win[1]));
  const total = sumFlow(periodTx, 'expense');
  const prevTotal = sumFlow(state.transactions.filter((t) => txInWindow(t, cfg.prev[0], cfg.prev[1])), 'expense');
  const delta = prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 100) : null;
  const transferCount = periodTx.filter((t) => t.type === 'transfer').length;

  const spending = spendingByCat(periodTx);
  const rows = Object.entries(spending)
    .map(([key, val]) => ({ key, val, info: CATS[key] || CATS.lainnya }))
    .sort((a, b) => b.val - a.val);
  const donutRows = rows.slice(0, 5);
  const maxRow = Math.max(1, ...rows.map((r) => r.val));
  const C = 2 * Math.PI * 42;
  let offset = 0;
  const donut = donutRows.map((r) => {
    const frac = r.val / Math.max(1, total);
    const len = C * frac;
    const seg = `<circle cx="56" cy="56" r="42" stroke="${r.info.color}" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-offset}" opacity=".95"/>`;
    offset += len;
    return seg;
  }).join('');

  const buckets = statsBuckets(period);
  const maxFlow = Math.max(1, ...buckets.map((b) => Math.max(b.inflow, b.outflow)));

  let insightText;
  if (!rows.length) {
    insightText = 'Belum ada pengeluaran pada periode ini. Catat transaksi atau pilih periode lain untuk melihat pola.';
  } else {
    const top = rows[0];
    const share = Math.round((top.val / Math.max(1, total)) * 100);
    const overCats = BUDGET_KEYS.filter((k) => (state.budget.limits[k] || 0) > 0 && spentForCat(k) > state.budget.limits[k]);
    insightText = `${top.info.label} jadi pos terbesar (${fmt(top.val)}, ${share}% dari pengeluaran periode ini). `
      + (overCats.length
        ? `${overCats.length} kategori sudah melewati batas budget bulanan: ${overCats.map((k) => CATS[k].label).join(', ')}.`
        : 'Semua kategori masih di bawah batas budget bulanan.');
  }

  let deltaLine;
  if (delta === null) deltaLine = 'Belum ada pengeluaran di periode sebelumnya sebagai pembanding';
  else if (delta === 0) deltaLine = `Sama dengan periode sebelumnya (${fmt(prevTotal)})`;
  else deltaLine = `${delta > 0 ? 'Naik' : 'Turun'} ${Math.abs(delta)}% · ${fmt(prevTotal)} → ${fmt(total)} vs periode sebelumnya`;

  return `
  <div class="page-title page-title-row">
    <div><h1>Statistik</h1><p>Dihitung dari transaksi di perangkat · transfer tidak dihitung pengeluaran</p></div>
    <button class="icon-btn" data-action="open-settings" aria-label="Pengaturan">${icon('gear')}</button>
  </div>
  <div class="seg" style="--n:3;--idx:${period === 'week' ? 0 : period === 'month' ? 1 : 2}">
    <div class="seg-thumb"></div>
    ${[['week', 'Minggu'], ['month', 'Bulan'], ['year', 'Tahun']].map(([k, l]) => `<button class="${period === k ? 'on' : ''}" data-action="set-period" data-period="${k}">${l}</button>`).join('')}
  </div>

  <div class="stats-layout">
    <div class="stats-main">
      <section class="stats-top glass">
        <div class="st-lbl"><span>Total pengeluaran · ${cfg.label}</span><span class="pill ${delta === null ? 'mut' : delta > 0 ? 'neg' : 'pos'}">${delta === null ? 'baru' : (delta > 0 ? '+' : '') + delta + '%'}</span></div>
        <div class="st-total num">${fmt(total)}</div>
        <div class="st-delta">${icon(delta !== null && delta > 0 ? 'arrowUp' : 'arrowDown')} <span>${deltaLine}</span></div>
      </section>

      <section class="glass" style="padding:15px 16px">
        <div class="sec-head" style="margin-bottom:12px"><h2>Ke mana uang pergi?</h2><span class="pill accent">Top ${donutRows.length} dari ${rows.length}</span></div>
        ${rows.length ? `<div class="donut-wrap">
          <svg class="donut" viewBox="0 0 112 112" aria-hidden="true">
            <circle cx="56" cy="56" r="42" stroke="var(--track)" stroke-dasharray="${C} 0"/>
            ${donut}
          </svg>
          <div class="legend">
            ${donutRows.map((r) => `<div class="legend-row"><i style="--c:${r.info.color}"></i><span>${r.info.label}</span><b class="num">${fmtCompact(r.val)}</b><em>${Math.round((r.val / Math.max(1, total)) * 100)}%</em></div>`).join('')}
          </div>
        </div>` : `<div class="empty-inline">Belum ada pengeluaran di periode ini.</div>`}
        <div class="stats-note">${icon('info')} ${transferCount ? `${transferCount} transfer antar rekening tidak dihitung sebagai pengeluaran.` : 'Transfer antar rekening tidak dihitung sebagai pengeluaran.'}</div>
      </section>

      <section class="glass cat-rank">
        <div class="sec-head" style="margin-bottom:2px"><h2>Rincian Kategori</h2><span class="muted tiny">termasuk Lain-lain</span></div>
        ${rows.length ? rows.map((r) => `<div class="rank-row">
          <div class="rr-top"><span class="cat-ico sm" style="--c:${r.info.color};box-shadow:none">${icon(r.info.icon)}</span><span>${r.info.label}</span><b class="num">${fmt(r.val)}</b><em>${Math.round((r.val / maxRow) * 100)}%</em></div>
          <div class="rank-bar"><i style="--c:${r.info.color};width:${Math.round((r.val / maxRow) * 100)}%"></i></div>
        </div>`).join('') : `<div class="empty-inline">Belum ada kategori pengeluaran untuk ditampilkan.</div>`}
      </section>
    </div>

    <div class="stats-side">
      <section class="glass" style="padding-bottom:4px">
        <div class="sec-head" style="padding:14px 16px 0"><h2>Arus Kas</h2><div class="flow-legend"><span><i class="lg-in"></i>Masuk</span><span><i class="lg-out"></i>Keluar</span></div></div>
        <div class="flow-caption">${cfg.flowLabel}</div>
        <div class="flow-chart">
          ${buckets.map((b) => `<div class="flow-col" title="${b.label}: masuk ${fmt(b.inflow)}, keluar ${fmt(b.outflow)}">
            <div class="flow-bars">
              <i class="in" style="height:${Math.round((b.inflow / maxFlow) * 100)}%"></i>
              <i class="out" style="height:${Math.round((b.outflow / maxFlow) * 100)}%"></i>
            </div>
            <small>${b.label}</small>
          </div>`).join('')}
        </div>
      </section>

      <div class="insight">
        <span class="ii">${icon('spark')}</span>
        <div><b>Insight dari data kamu</b><p>${insightText}</p></div>
      </div>
    </div>
  </div>`;
}

/* ------------------------------- ACCOUNTS ------------------------------- */
function walletCardHTML(a, clickable = true) {
  const tag = clickable ? 'button' : 'div';
  const attrs = clickable ? `data-action="open-sheet" data-sheet="account" data-id="${a.id}"` : '';
  return `<${tag} class="wallet-card ${WALLET_CLASS[a.id] || 'wallet-default'} ${clickable ? 'pressable' : ''}" ${attrs} style="width:100%">
    <div class="wc-top"><span class="wc-kind">${esc(a.kind)}</span><span class="wc-brand">${esc(a.brand)}</span></div>
    <div class="wc-name">${esc(a.name)} · ${esc(a.holder)}</div>
    <div class="wc-num">${esc(a.number)}</div>
    <div class="wc-bottom">
      <div class="wc-bal"><span>Saldo tersedia</span><b class="num">${state.hideBalance ? '••••••' : fmt(a.balance)}</b></div>
      ${clickable ? `<span class="wc-open">Detail ${icon('chevronRight')}</span>` : ''}
    </div>
  </${tag}>`;
}

function debtCardsHTML() {
  if (!state.debts.length) return `<div class="empty-inline">Belum ada catatan hutang atau piutang.</div>`;
  return state.debts.map((d) => {
    const prog = d.total ? Math.round((d.paid / d.total) * 100) : 0;
    const recv = d.direction === 'piutang';
    const sisa = debtOutstanding(d);
    return `<article class="debt-card glass-card" aria-label="${recv ? 'Piutang' : 'Hutang'} ${esc(d.name)}">
      <div class="debt-top">
        <div class="dm"><b>${esc(d.name)}</b><span>${esc(d.contact)}</span><em class="due">tempo ${esc(d.due)}</em></div>
        <div class="da"><b class="num">${fmt(sisa)}</b><span>sisa dari ${fmt(d.total)}</span></div>
      </div>
      <div class="debt-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${prog}" aria-label="${prog}% lunas"><i style="width:${prog}%"></i></div>
      <div class="debt-foot">
        <span class="debt-meta">${recv ? 'Piutang' : 'Hutang'} · ${prog}% lunas</span>
        <div class="debt-actions">
          <button class="mini-btn mut" data-action="open-debt" data-id="${d.id}" aria-label="Edit ${esc(d.name)}">Edit</button>
          ${sisa > 0 ? `<button class="mini-btn" data-action="pay-debt" data-id="${d.id}" aria-label="Catat pembayaran ${esc(d.name)}">Catat bayar</button>` : `<span class="debt-paid">${icon('check')} Lunas</span>`}
        </div>
      </div>
    </article>`;
  }).join('');
}

/* Tab Pinjaman: ringkasan & daftar hutang/piutang yang sama dengan kartu di Akun. */
function screenPinjaman() {
  const totals = debtTotals();
  const net = totals.piutang - totals.hutang;
  const lunas = state.debts.filter((d) => debtOutstanding(d) <= 0).length;
  return `
  <div class="page-title page-title-row">
    <div><h1>Pinjaman</h1><p>Hutang & piutang · ${state.debts.length} catatan · ${lunas} lunas</p></div>
    <div class="title-tools">
      <button class="link-mini" data-action="open-debt">${icon('plus')} Tambah</button>
      <button class="icon-btn" data-action="open-settings" aria-label="Pengaturan">${icon('gear')}</button>
    </div>
  </div>
  <div class="account-layout">
    <div class="account-main">
      <div class="acct-grid">
        <div class="mini-stat glass"><span>${icon('arrowUp')} Total hutang</span><b class="neg num">${fmt(totals.hutang)}</b></div>
        <div class="mini-stat glass"><span>${icon('arrowDown')} Total piutang</span><b class="pos num">${fmt(totals.piutang)}</b></div>
      </div>
      <div class="mini-stat glass loan-net">
        <span>${icon('handCoins')} Selisih bersih</span>
        <b class="num ${net >= 0 ? 'pos' : 'neg'}">${fmtSigned(net)}</b>
      </div>
      <div class="hint-card glass-card">${icon('info')}<div><b>Pembayaran tercatat.</b> Tombol <b>Catat bayar</b> membuat transaksi masuk/keluar dari rekening yang dipilih, lalu sisa pinjaman berkurang otomatis.</div></div>
    </div>
    <div class="account-side">
      <div class="sec-head"><h2>Daftar Pinjaman</h2><div class="sec-tools"><span class="sec-count">${state.debts.length} catatan</span></div></div>
      <div class="debt-list">${debtCardsHTML()}</div>
    </div>
  </div>`;
}

function screenAccount() {
  const totals = debtTotals();
  const subsTotal = state.subscriptions.reduce((s, x) => s + x.amount, 0);
  return `
  <div class="page-title page-title-row">
    <div><h1>Akun & Dompet</h1><p>${state.accounts.length} akun aktif · ketuk kartu untuk detail</p></div>
    <div class="title-tools">
      <button class="pill accent pressable" data-action="open-sheet" data-sheet="cloud" style="padding:8px 11px;font-size:10px;min-height:44px">${icon('shield')} Drive aman</button>
    </div>
  </div>

  <div class="account-layout">
    <div class="account-main">
      <div class="wallet-stack">
        ${state.accounts.map((a) => walletCardHTML(a)).join('')}
        <button class="wallet-card wallet-later pressable" data-action="open-sheet" data-sheet="account-add" style="width:100%;text-align:left">
          <div class="wc-top"><span class="wc-kind">Opsional</span><span class="wc-brand">＋</span></div>
          <div class="wc-name" style="margin-top:8px">Tambah akun / tunai</div>
          <div class="wc-num" style="letter-spacing:0;text-transform:none;font-size:10.5px">Atau biarkan transaksi memakai “Diatur nanti”.</div>
          <div class="wc-bottom"><div class="wc-bal"><span>Jenis</span><b style="font-size:13px">Bank, e-wallet, tunai</b></div><span class="wc-open">Tambah ${icon('plus')}</span></div>
        </button>
      </div>
      <div class="acct-grid">
        <div class="mini-stat glass"><span>${icon('arrowUp')} Total hutang</span><b class="neg num">${fmt(totals.hutang)}</b></div>
        <div class="mini-stat glass"><span>${icon('arrowDown')} Total piutang</span><b class="pos num">${fmt(totals.piutang)}</b></div>
      </div>
    </div>

    <div class="account-side">
      <div class="sec-head"><h2>Hutang & Piutang</h2><div class="sec-tools"><span class="sec-count">${state.debts.length} catatan</span><button class="link-mini" data-action="open-debt">${icon('plus')} Tambah</button></div></div>
      <div class="debt-list">
        ${debtCardsHTML()}
      </div>

      <div class="sec-head" style="margin-top:4px"><h2>Langganan</h2><div class="sec-tools"><span class="sec-count">${fmt(subsTotal)}/bln</span><button class="link-mini" data-action="open-subs">Kelola</button></div></div>
      <div class="glass sub-list" style="padding:6px 12px">
        ${state.subscriptions.length ? state.subscriptions.map((s, i) => `<div class="sub-row" ${i ? 'style="border-top:1px solid var(--stroke)"' : ''}>
          <span class="si" style="background:rgba(var(--accent-rgb),.14);color:var(--accent-ink)">${esc((s.name || '?').charAt(0).toUpperCase())}</span>
          <div class="sm"><b>${esc(s.name)}</b><span>Setiap tanggal ${s.day} · ${esc(accountName(s.account))}</span></div>
          <span class="sa num">${fmt(s.amount)}</span>
        </div>`).join('') : `<div class="empty-inline">Belum ada langganan rutin.</div>`}
      </div>
    </div>
  </div>`;
}

/* ------------------------------- SETTINGS ------------------------------- */
function screenSettings() {
  const s = state.settings;
  const p = state.profile;
  const sw = (key, label, sub) => `<div class="set-row">
      <span class="si">${icon(key === 'appLock' ? 'lock' : key === 'hideOnOpen' ? 'eyeOff' : key === 'autoSync' ? 'refresh' : 'bell')}</span>
      <span class="st"><b>${label}</b><span>${sub}</span></span>
      <button class="switch ${s[key] ? 'on' : ''}" data-action="toggle" data-key="${key}" role="switch" aria-checked="${s[key]}" aria-label="${label}"></button>
    </div>`;
  const initial = (p.name || 'Z').trim().charAt(0).toUpperCase();
  return `
  <div class="settings-head">
    <button class="icon-btn" data-action="back" aria-label="Kembali">${icon('chevronLeft')}</button>
    <h1>Pengaturan</h1>
    <span class="pill accent" style="margin-left:auto">Demo</span>
  </div>

  <button class="profile-card glass pressable" data-action="open-sheet" data-sheet="profile" style="width:100%;text-align:left">
    <div class="avatar">${esc(initial)}</div>
    <div class="pm"><b>${esc(p.name)}</b><span>Target pendapatan ${fmtCompact(p.incomeTarget)} · tabungan ${p.savingsTarget}%</span></div>
    <span class="pill mut">${icon('edit')} Edit</span>
  </button>

  <div class="settings-grid">
    <div class="set-col">
      <div class="set-group glass">
        <div class="grp-lbl">Keamanan & Privasi</div>
        ${sw('appLock', 'Kunci aplikasi', 'PIN / biometrik saat membuka aplikasi')}
        ${sw('hideOnOpen', 'Samarkan saldo saat dibuka', 'Tampilkan saldo setelah verifikasi')}
        <button class="set-row" data-action="open-sheet" data-sheet="privacy">
          <span class="si">${icon('shield')}</span>
          <span class="st"><b>Privasi data</b><span>Enkripsi backup, filter notifikasi, izin</span></span>
          ${icon('chevronRight', 'class="chev"')}
        </button>
      </div>

      <div class="set-group glass">
        <div class="grp-lbl">Sinkronisasi</div>
        <button class="set-row" data-action="open-sheet" data-sheet="cloud">
          <span class="si">${icon('cloud')}</span>
          <span class="st"><b>Google Drive</b><span>Backup terenkripsi · ${esc(state.lastSync)}</span></span>
          <span class="pill pos">${icon('lock')} AES-256</span>
          ${icon('chevronRight', 'class="chev"')}
        </button>
        ${sw('autoSync', 'Sinkron otomatis', 'WorkManager · gabung per transaksi')}
      </div>

      <div class="set-group glass">
        <div class="grp-lbl">Notifikasi & Struk</div>
        <button class="set-row" data-action="open-sheet" data-sheet="notif">
          <span class="si">${icon('bell')}</span>
          <span class="st"><b>Kotak notifikasi</b><span>OTP & promo disaring sebelum disimpan</span></span>
          <span class="val">${state.notifications.length} kandidat</span>
          ${icon('chevronRight', 'class="chev"')}
        </button>
        <div class="set-row">
          <span class="si">${icon('scan')}</span>
          <span class="st"><b>OCR struk</b><span>ML Kit on-device · tanpa unggah foto</span></span>
          <span class="pill pos">Offline</span>
        </div>
      </div>
    </div>

    <div class="set-col">
      <div class="set-group glass">
        <div class="grp-lbl">Perencanaan</div>
        <button class="set-row" data-action="open-sheet" data-sheet="budget">
          <span class="si">${icon('stats')}</span>
          <span class="st"><b>Budget bulanan</b><span>Gaji ${fmtCompact(state.budget.salary)} · alokasi ${fmtCompact(budgetTotal())}</span></span>
          ${icon('chevronRight', 'class="chev"')}
        </button>
        <button class="set-row" data-action="open-sheet" data-sheet="templates">
          <span class="si">${icon('file')}</span>
          <span class="st"><b>Template Pos</b><span>${state.templates.length} template siap pakai</span></span>
          ${icon('chevronRight', 'class="chev"')}
        </button>
        <button class="set-row" data-action="open-subs">
          <span class="si">${icon('repeat')}</span>
          <span class="st"><b>Langganan & tagihan rutin</b><span>${state.subscriptions.length} item · pengingat, bukan auto-charge</span></span>
          ${icon('chevronRight', 'class="chev"')}
        </button>
      </div>

      <div class="set-group glass">
        <div class="grp-lbl">Data</div>
        <button class="set-row" data-action="open-sheet" data-sheet="export">
          <span class="si">${icon('download')}</span>
          <span class="st"><b>Ekspor data</b><span>Excel, Word, PDF · mutasi, rekap, buku hutang</span></span>
          ${icon('chevronRight', 'class="chev"')}
        </button>
        <button class="set-row" data-action="open-sheet" data-sheet="import">
          <span class="si">${icon('upload')}</span>
          <span class="st"><b>Impor data</b><span>CSV mutasi, rekap 6 kolom, atau backup</span></span>
          ${icon('chevronRight', 'class="chev"')}
        </button>
        <button class="set-row danger" data-action="reset-ask">
          <span class="si">${icon('trash')}</span>
          <span class="st"><b>Reset data</b><span>Mulai ulang dari state awal (dengan konfirmasi)</span></span>
          ${icon('chevronRight', 'class="chev"')}
        </button>
      </div>

      <div class="set-group glass">
        <div class="grp-lbl">Tampilan</div>
        <div class="set-row" style="padding-bottom:6px">
          <span class="si">${icon('eye')}</span>
          <span class="st"><b>Tema</b><span>Sumi gelap atau washi terang</span></span>
        </div>
        <div class="theme-row">
          <button class="chip ${state.theme === 'dark' ? 'on' : ''}" data-action="set-theme" data-theme="dark">Gelap</button>
          <button class="chip ${state.theme === 'light' ? 'on' : ''}" data-action="set-theme" data-theme="light">Terang</button>
        </div>
        <div class="set-row" style="padding-bottom:4px">
          <span class="si">${icon('palette')}</span>
          <span class="st"><b>Warna aksen</b><span>${(ACCENTS[state.accent] || ACCENTS.moss).label}</span></span>
        </div>
        <div class="swatches">
          ${Object.entries(ACCENTS).map(([k, a]) => `<button class="swatch ${state.accent === k ? 'on' : ''}" data-action="set-accent" data-accent="${k}" aria-label="Aksen ${a.label}" aria-pressed="${state.accent === k}" style="--sw:${a.color}"></button>`).join('')}
        </div>
        <div class="set-row" style="padding-bottom:4px">
          <span class="si">${icon('spark')}</span>
          <span class="st"><b>Level kaca Android</b><span>${state.android >= 13 ? 'Android 13+ · refraksi tepi, frost, rim' : state.android >= 12 ? 'Android 12 · frost, rim, tanpa refraksi' : 'Android 7–11 · tint + rim tanpa blur'}</span></span>
        </div>
        <div class="theme-row android-row" role="group" aria-label="Level kaca Android">
          ${[[13, '13+'], [12, '12'], [11, '7–11']].map(([v, l]) => `<button class="chip android-btn ${state.android === v ? 'on' : ''}" data-action="set-android" data-android="${v}" aria-pressed="${state.android === v}" aria-label="Kaca Android ${l}">${l}</button>`).join('')}
        </div>
        <div class="set-row" style="padding-bottom:4px">
          <span class="si">${icon('wallet')}</span>
          <span class="st"><b>Desain kartu dompet</b><span>${state.cardDesign === 'sumi' ? 'Sumi gelap · tinta & rim hangat' : state.cardDesign === 'washi' ? 'Washi terang · kertas & tinta' : 'Kaca · mengikuti tema'}</span></span>
        </div>
        <div class="theme-row card-row" role="group" aria-label="Desain kartu dompet">
          ${[['kaca', 'Kaca'], ['sumi', 'Sumi'], ['washi', 'Washi']].map(([k, l]) => `<button class="chip card-design-btn ${state.cardDesign === k ? 'on' : ''}" data-action="set-card-design" data-design="${k}" aria-pressed="${state.cardDesign === k}">${l}</button>`).join('')}
        </div>
      </div>

      <div class="set-group glass">
        <div class="grp-lbl">Tentang</div>
        <button class="set-row" data-action="open-sheet" data-sheet="about">
          <span class="si">${icon('info')}</span>
          <span class="st"><b>ZhKas Native</b><span>Demo preview · target Kotlin + Jetpack Compose</span></span>
          ${icon('chevronRight', 'class="chev"')}
        </button>
      </div>
    </div>
  </div>`;
}
