/* ============================================================
   DOOOQQQQ — interface
   - day / night theme (moon button), remembered per visitor
   - header pill: marks the current page
   - home: loads the 3D logo, scroll cue, WORK tabs
   - Film / Creative Direction rows: click a row to open its video
     underneath, click again to close it
   window.initUI() is re-run by nav.js after each in-page navigation.
   ============================================================ */

(function () {
  const root = document.documentElement;
  const THEME_KEY = 'dq_theme';
  const DUR_KEY = 'dq_yt_durations';
  const scriptSrc = (document.currentScript && document.currentScript.src) || new URL('assets/js/ui.js', location.href).href;

  /* ---------------- theme ---------------- */
  const currentTheme = () => (root.getAttribute('data-theme') === 'light' ? 'light' : 'dark');

  function applyTheme(t) {
    if (t === 'light') root.setAttribute('data-theme', 'light');
    else root.removeAttribute('data-theme');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#ffffff' : '#000000');
    const btn = document.querySelector('.theme-toggle');
    if (btn) {
      btn.setAttribute('aria-pressed', String(t === 'light'));
      btn.setAttribute('aria-label', t === 'light' ? 'Switch to night mode' : 'Switch to day mode');
    }
  }

  function bindTheme() {
    const btn = document.querySelector('.theme-toggle');
    if (!btn || btn.dataset.bound) return;
    btn.dataset.bound = '1';
    applyTheme(currentTheme());
    btn.addEventListener('click', () => {
      const next = currentTheme() === 'light' ? 'dark' : 'light';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    });
  }

  /* ---------------- header: current page ---------------- */
  function pageName(pathname) {
    const last = pathname.split('/').pop() || 'index';
    return last.replace(/\.html$/, '') || 'index';
  }
  function syncHeader() {
    const page = pageName(location.pathname);
    document.querySelectorAll('.nav-pill__item').forEach((a) => {
      const target = pageName(new URL(a.getAttribute('href'), location.href).pathname);
      const on = target === page;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  /* ---------------- 3D hero ---------------- */
  function syncHero() {
    if (window.DQHero) { window.DQHero.sync(); return; }
    if (!document.getElementById('hero3d') || document.querySelector('script[data-hero3d]')) return;
    // Loaded as a module only where there is a hero, so other pages skip three.js.
    const s = document.createElement('script');
    s.type = 'module';
    s.src = new URL('hero3d.js', scriptSrc).href;
    s.dataset.hero3d = '1';
    document.head.appendChild(s);
  }

  /* ---------------- WORK tabs ---------------- */
  // The tabs come from the page: home has four, Corporate two.
  const tabNames = (work) => Array.from(work.querySelectorAll('.tab')).map((t) => t.dataset.tab);
  function selectTab(work, name) {
    const names = tabNames(work);
    if (!names.includes(name)) name = work.dataset.defaultTab || names[0];
    work.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    let active = null;
    work.querySelectorAll('.work__panel').forEach((p) => {
      const on = p.dataset.panel === name;
      p.classList.toggle('is-active', on);
      p.hidden = !on;
      if (on) active = p;
      else p.querySelectorAll('.row.is-open').forEach(closeRow);
    });
    const count = work.querySelector('.work__count');
    if (count && active) {
      const n = active.querySelectorAll('.item, .row').length;
      count.textContent = '[' + String(n).padStart(2, '0') + ']';
    }
    if (active) loadDurations(active);
    return name;
  }

  function handleHash(scroll) {
    const work = document.getElementById('work');
    if (!work) return;
    const h = decodeURIComponent(location.hash.slice(1));
    if (tabNames(work).includes(h)) {
      selectTab(work, h);
      if (scroll) work.scrollIntoView({ behavior: 'auto' });
    } else if (h === 'work' && scroll) {
      work.scrollIntoView({ behavior: 'auto' });
    }
  }

  function initWork() {
    const work = document.getElementById('work');
    if (!work) return;
    if (!work.dataset.bound) {
      work.dataset.bound = '1';
      const tabs = Array.from(work.querySelectorAll('.tab'));
      tabs.forEach((t, i) => {
        t.addEventListener('click', () => {
          // Deep in a long grid? Bring the tabs back to the top first, so the
          // shorter panel doesn't make the page jump (and wake the hero).
          const bar = t.parentElement.getBoundingClientRect();
          const headerH = 72;
          if (bar.top < headerH) window.scrollBy({ top: bar.top - headerH - 12, behavior: 'auto' });
          const name = selectTab(work, t.dataset.tab);
          try { history.replaceState(history.state, '', '#' + name); } catch (e) {}
        });
        t.addEventListener('keydown', (e) => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          e.preventDefault();
          const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
          next.focus();
          next.click();
        });
      });
      selectTab(work, work.dataset.defaultTab);
    }
    handleHash(true);
  }

  /* ---------------- rows (Film / Creative Direction) ---------------- */
  function ytEmbed(id) {
    const wrap = document.createElement('div');
    wrap.className = 'row__embed';
    const ifr = document.createElement('iframe');
    ifr.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&modestbranding=1&iv_load_policy=3&playsinline=1';
    ifr.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
    ifr.allowFullscreen = true;
    ifr.title = 'Video';
    wrap.appendChild(ifr);
    return wrap;
  }

  const ICON_PREV = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M8.8 2.5 4.3 7l4.5 4.5"/></svg>';
  const ICON_NEXT = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M5.2 2.5 9.7 7l-4.5 4.5"/></svg>';

  // Several videos in one row (e.g. the 2-part campaign): one at a time,
  // with previous / next under it.
  function buildReel(player, ids) {
    let i = 0;
    const stage = document.createElement('div');
    const bar = document.createElement('div');
    bar.className = 'reel__bar';
    const count = document.createElement('span');
    count.className = 'reel__count';
    const nav = document.createElement('div');
    nav.className = 'reel__nav';
    const mk = (label, svg, d) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'reel__btn';
      b.setAttribute('aria-label', label);
      b.innerHTML = svg;
      b.addEventListener('click', () => show(i + d));
      return b;
    };
    function show(n) {
      i = (n + ids.length) % ids.length;
      stage.innerHTML = '';
      stage.appendChild(ytEmbed(ids[i]));
      count.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(ids.length).padStart(2, '0');
    }
    nav.append(mk('Previous video', ICON_PREV, -1), mk('Next video', ICON_NEXT, 1));
    bar.append(count, nav);
    player.append(stage, bar);
    show(0);
  }

  function openRow(row) {
    const list = row.closest('.rows');
    if (list) list.querySelectorAll('.row.is-open').forEach((r) => { if (r !== row) closeRow(r); });
    const player = row.querySelector('.row__player');
    clearTimeout(row._clearTimer);
    player.innerHTML = '';
    if (row.dataset.yt) {
      const ids = row.dataset.yt.split('|').filter(Boolean);
      if (ids.length > 1) buildReel(player, ids);
      else player.appendChild(ytEmbed(ids[0]));
    } else if (row.dataset.video) {
      const v = document.createElement('video');
      v.controls = true;
      v.playsInline = true;
      v.preload = 'auto';
      if (row.dataset.poster) v.poster = row.dataset.poster;
      v.src = row.dataset.video;
      player.appendChild(v);
      const p = v.play();
      if (p && p.catch) p.catch(() => {});
    }
    row.classList.add('is-open');
    row.querySelector('.row__head').setAttribute('aria-expanded', 'true');
    // keep the opened video in view
    setTimeout(() => {
      if (!row.classList.contains('is-open')) return;
      const r = row.getBoundingClientRect();
      if (r.bottom > window.innerHeight) row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 600);
  }

  function closeRow(row) {
    row.classList.remove('is-open');
    const head = row.querySelector('.row__head');
    if (head) head.setAttribute('aria-expanded', 'false');
    const player = row.querySelector('.row__player');
    if (!player) return;
    // stop the sound now, remove the player once the row has collapsed
    player.querySelectorAll('video').forEach((v) => v.pause());
    player.querySelectorAll('iframe').forEach((f) => { f.src = 'about:blank'; });
    clearTimeout(row._clearTimer);
    row._clearTimer = setTimeout(() => { if (!row.classList.contains('is-open')) player.innerHTML = ''; }, 600);
  }

  function initRows() {
    document.querySelectorAll('.row').forEach((row) => {
      if (row.dataset.bound) return;
      row.dataset.bound = '1';
      row.querySelector('.row__head').addEventListener('click', () => {
        if (row.classList.contains('is-open')) closeRow(row); else openRow(row);
      });
    });
  }

  /* ---------------- YouTube durations ----------------
     Rows whose duration isn't written in the HTML get it from YouTube
     itself (read once per visitor, then cached). */
  const fmtDur = (s) => {
    s = Math.round(s);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  };
  let ytApi = null;
  function loadYT() {
    if (ytApi) return ytApi;
    ytApi = new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) { resolve(window.YT); return; }
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prev === 'function') { try { prev(); } catch (e) {} }
        resolve(window.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => reject(new Error('yt api'));
      document.head.appendChild(s);
      setTimeout(() => reject(new Error('yt api timeout')), 15000);
    }).catch((e) => { ytApi = null; throw e; });
    return ytApi;
  }
  // Reading a duration means loading a hidden YouTube player — heavy on a
  // phone. So it only happens when the visitor is idle: 2.5 s after the last
  // scroll / touch / click, in an idle slot, one video at a time, and it
  // stops as soon as they leave the tab or start watching a video.
  let lastInput = 0;
  ['scroll', 'wheel', 'pointerdown', 'touchstart', 'keydown'].forEach((ev) =>
    window.addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true, capture: true }));
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 200));
  function whenQuiet() {
    return new Promise((resolve) => {
      const check = () => {
        const wait = 2500 - (performance.now() - lastInput);
        if (wait > 0) setTimeout(check, wait + 50);
        else idle(resolve);
      };
      setTimeout(check, 1200);
    });
  }
  const probing = new Set();
  async function probeYouTube(ids, done, keepGoing) {
    let YT = null;
    for (const id of ids) {
      if (probing.has(id)) continue;
      await whenQuiet();
      if (!keepGoing()) return;
      if (!YT) { try { YT = await loadYT(); } catch (e) { return; } }
      if (!keepGoing()) return;
      probing.add(id);
      await new Promise((resolve) => {
        const host = document.createElement('div');
        host.setAttribute('aria-hidden', 'true');
        host.style.cssText = 'position:fixed;left:-10000px;top:0;width:320px;height:180px;opacity:0;pointer-events:none;';
        const inner = document.createElement('div');
        host.appendChild(inner);
        document.body.appendChild(host);
        let player = null, finished = false, poll = 0;
        const finish = (secs) => {
          if (finished) return;
          finished = true;
          clearInterval(poll);
          if (secs > 0) done(id, secs); else probing.delete(id);
          try { if (player) player.destroy(); } catch (e) {}
          host.remove();
          resolve();
        };
        setTimeout(() => finish(0), 12000);
        try {
          player = new YT.Player(inner, {
            videoId: id,
            host: 'https://www.youtube-nocookie.com',
            playerVars: { autoplay: 0, controls: 0, mute: 1, playsinline: 1, rel: 0 },
            events: {
              onReady: () => {
                let tries = 0;
                poll = setInterval(() => {
                  const d = player.getDuration ? player.getDuration() : 0;
                  if (d > 0 || ++tries > 25) finish(d);
                }, 150);
              },
              onError: () => finish(0),
            },
          });
        } catch (e) { finish(0); }
      });
    }
  }
  function loadDurations(panel) {
    const rows = Array.from(panel.querySelectorAll('.row[data-yt]'))
      .filter((r) => !r.querySelector('.row__dur').textContent.trim());
    if (!rows.length) return;
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem(DUR_KEY) || '{}') || {}; } catch (e) {}
    const fill = () => rows.forEach((r) => {
      const ids = r.dataset.yt.split('|').filter(Boolean);
      if (ids.every((id) => cache[id] > 0)) {
        r.querySelector('.row__dur').textContent = fmtDur(ids.reduce((sum, id) => sum + cache[id], 0));
      }
    });
    fill();
    const missing = [];
    rows.forEach((r) => r.dataset.yt.split('|').forEach((id) => {
      if (id && !(cache[id] > 0) && !missing.includes(id)) missing.push(id);
    }));
    if (!missing.length) return;
    probeYouTube(missing, (id, secs) => {
      cache[id] = secs;
      try { localStorage.setItem(DUR_KEY, JSON.stringify(cache)); } catch (e) {}
      fill();
    }, () => panel.isConnected && panel.classList.contains('is-active') && !panel.querySelector('.row.is-open'));
  }

  /* ---------------- hero: living dot field ----------------
     A faint grid of dots behind the 3D logo (home screen only). Dots
     around the cursor light up and leave a short trail; every click or
     touch — e.g. the finger that starts a scroll on a phone — sends a
     ripple through them; a slow shimmer keeps it moving otherwise. */
  function initHeroFx() {
    const hero = document.querySelector('.hero');
    if (!hero || hero.dataset.fx) return;
    hero.dataset.fx = '1';
    const canvas = document.createElement('canvas');
    canvas.className = 'hero__fx';
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    hero.insertBefore(canvas, hero.firstChild);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let w = 0, h = 0, S = 20, cols = 0, rows = 0, ox = 0, oy = 0;
    let energy = new Float32Array(0);
    let rgb = '245,245,247';
    function readColor() {
      const m = getComputedStyle(root).getPropertyValue('--fg').trim().match(/^#([0-9a-f]{6})$/i);
      rgb = m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).join(',')
              : (currentTheme() === 'light' ? '29,29,31' : '245,245,247');
    }
    readColor();

    function resize() {
      const r = hero.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      S = w < 700 ? 17 : 21;
      cols = Math.floor(w / S) + 1;
      rows = Math.floor(h / S) + 1;
      ox = (w - (cols - 1) * S) / 2;
      oy = (h - (rows - 1) * S) / 2;
      energy = new Float32Array(cols * rows);
      kick();
    }

    const pointer = { x: -1e4, y: -1e4, on: false };
    const ripples = [];
    const local = (cx, cy) => { const r = hero.getBoundingClientRect(); return [cx - r.left, cy - r.top]; };
    function move(cx, cy) {
      [pointer.x, pointer.y] = local(cx, cy);
      pointer.on = true;
      kick();
    }
    function ripple(cx, cy) {
      if (still) return;
      const [x, y] = local(cx, cy);
      ripples.push({ x, y, t: performance.now() });
      if (ripples.length > 5) ripples.shift();
      kick();
    }
    const isMouse = (e) => e.pointerType === 'mouse' || e.pointerType === 'pen';
    hero.addEventListener('pointermove', (e) => { if (isMouse(e)) move(e.clientX, e.clientY); });
    hero.addEventListener('pointerdown', (e) => { if (isMouse(e)) ripple(e.clientX, e.clientY); });
    hero.addEventListener('pointerleave', (e) => { if (isMouse(e)) pointer.on = false; });
    hero.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      if (t) { ripple(t.clientX, t.clientY); move(t.clientX, t.clientY); }
    }, { passive: true });
    hero.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) move(t.clientX, t.clientY); }, { passive: true });
    hero.addEventListener('touchend', () => { pointer.on = false; }, { passive: true });
    hero.addEventListener('touchcancel', () => { pointer.on = false; }, { passive: true });

    const LEVELS = 16;
    const TAU = Math.PI * 2;
    let raf = 0, last = 0, tick = 0, visible = true;

    function draw(now) {
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      const t = now / 1000;
      const decay = Math.exp(-dt * 1.8);
      const R = w < 700 ? 95 : 160;
      const R2 = R * R;
      for (let i = ripples.length - 1; i >= 0; i--) if (now - ripples[i].t > 1600) ripples.splice(i, 1);

      const paths = new Array(LEVELS);
      let peak = 0;
      for (let j = 0; j < rows; j++) {
        const y = oy + j * S;
        for (let i = 0; i < cols; i++) {
          const k = j * cols + i;
          const x = ox + i * S;
          let e = energy[k] * decay;
          if (pointer.on) {
            const dx = x - pointer.x, dy = y - pointer.y, d2 = dx * dx + dy * dy;
            if (d2 < R2) { const f = 1 - Math.sqrt(d2) / R; const v = f * f; if (v > e) e = v; }
          }
          energy[k] = e;
          if (e > peak) peak = e;
          // ripples: a thin ring of light travelling outwards (no afterglow)
          let ring = 0;
          for (let r = 0; r < ripples.length; r++) {
            const rp = ripples[r];
            const age = (now - rp.t) / 1000;
            const band = 1 - Math.abs(Math.hypot(x - rp.x, y - rp.y) - age * 460) / 26;
            if (band > 0) { const v = band * band * (1 - age / 1.6) * 0.7; if (v > ring) ring = v; }
          }
          if (ring > e) e = ring;
          // slow drifting patches of slightly brighter dots
          const sh = still ? 0 : Math.max(0, Math.sin(x * 0.0105 + t * 0.5) * Math.sin(y * 0.013 - t * 0.36) * Math.sin((x + y) * 0.0042 + t * 0.2));
          const a = Math.min(1, 0.055 + sh * 0.2 + e * 0.8);
          const lvl = Math.min(LEVELS - 1, Math.floor(a * LEVELS));
          const rad = 0.75 + e * 1.45;
          const p = paths[lvl] || (paths[lvl] = new Path2D());
          p.moveTo(x + rad, y);
          p.arc(x, y, rad, 0, TAU);
        }
      }
      ctx.clearRect(0, 0, w, h);
      for (let l = 0; l < LEVELS; l++) {
        if (!paths[l]) continue;
        ctx.fillStyle = 'rgba(' + rgb + ',' + ((l + 0.5) / LEVELS).toFixed(3) + ')';
        ctx.fill(paths[l]);
      }
      return peak;
    }

    function loop(now) {
      raf = 0;
      if (!hero.isConnected) { teardown(); return; }
      if (!visible || document.hidden) return;
      const busy = pointer.on || ripples.length;
      // nothing happening but the shimmer: 30 fps is plenty
      if (!busy && (tick++ & 1)) { raf = requestAnimationFrame(loop); return; }
      const peak = draw(now);
      if (still && !busy && peak < 0.01) return;      // reduced motion: draw, then rest
      raf = requestAnimationFrame(loop);
    }
    function kick() {
      if (!raf && visible && !document.hidden && hero.isConnected) { last = 0; raf = requestAnimationFrame(loop); }
    }

    const io = new IntersectionObserver((entries) => {
      visible = entries.some((en) => en.isIntersecting);
      if (visible) kick();
    });
    io.observe(hero);
    const ro = new ResizeObserver(resize);
    ro.observe(hero);
    const mo = new MutationObserver(() => { readColor(); kick(); });
    mo.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    const onVis = () => kick();
    document.addEventListener('visibilitychange', onVis);
    function teardown() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      io.disconnect(); ro.disconnect(); mo.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    }
    resize();
  }

  /* ---------------- scroll cue ---------------- */
  document.addEventListener('click', (e) => {
    const cue = e.target.closest && e.target.closest('.scroll-cue');
    if (!cue) return;
    const work = document.getElementById('work');
    if (!work) return;
    e.preventDefault();
    work.scrollIntoView({ behavior: 'smooth' });
  });

  window.addEventListener('hashchange', () => handleHash(true));

  /* ---------------- Corporate ----------------
     Opening Corporate switches the site to day mode (as if the moon had
     been pressed); if it is already in day mode nothing changes. */
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[data-corporate]');
    if (!a || currentTheme() === 'light') return;
    applyTheme('light');
    try { localStorage.setItem(THEME_KEY, 'light'); } catch (err) {}
  }, true);
  function syncCorporate() {
    if (!document.querySelector('[data-page="corporate"]') || currentTheme() === 'light') return;
    applyTheme('light');
    try { localStorage.setItem(THEME_KEY, 'light'); } catch (e) {}
  }

  function initUI() {
    syncCorporate();
    bindTheme();
    syncHeader();
    syncHero();
    initHeroFx();
    initWork();
    initRows();
  }

  window.initUI = initUI;
  initUI();
})();
