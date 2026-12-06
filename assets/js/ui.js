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
  const TABS = ['stills', 'film', 'creative-direction', 'design'];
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
  function selectTab(work, name) {
    if (!TABS.includes(name)) name = 'stills';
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
    if (TABS.includes(h)) {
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
      selectTab(work, 'stills');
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
  const probing = new Set();
  async function probeYouTube(ids, done) {
    let YT;
    try { YT = await loadYT(); } catch (e) { return; }
    for (const id of ids) {
      if (probing.has(id)) continue;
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
    });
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

  function initUI() {
    bindTheme();
    syncHeader();
    syncHero();
    initWork();
    initRows();
  }

  window.initUI = initUI;
  initUI();
})();
