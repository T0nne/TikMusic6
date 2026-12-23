// TikMusic — v4: export/import, busca, auto-resume, offline indicator
(function () {
  'use strict';

  const K_LIB = 'tikmusic:library:v4';
  const K_PL = 'tikmusic:playlists:v1';
  const K_ONB = 'tikmusic:onboarding:v2';
  const K_THEME = 'tikmusic:theme:v1';
  const K_SHUFFLE = 'tikmusic:shuffle:v1';
  const K_REPEAT = 'tikmusic:repeat:v1';
  const K_RECENT = 'tikmusic:recent:v1';

  const $ = (id) => document.getElementById(id);

  // refs
  const audioEl = $('audio');
  const newPlaylistBtn = $('new-playlist-btn');
  const settingsOpen = $('settings-open');
  const tabs = $('tabs');
  const viewHome = $('view-home');
  const viewLibrary = $('view-library');
  const viewPlaylists = $('view-playlists');
  const viewFavorites = $('view-favorites');
  const homeRecent = $('home-recent');
  const homeFavorites = $('home-favorites');
  const homePlaylists = $('home-playlists');
  const homeAll = $('home-all');
  const searchInput = $('search-input');
  const searchClear = $('search-clear');
  const urlInput = $('url-input');
  const addBtn = $('add-btn');
  const queueBox = $('queue-box');
  const queueTitle = $('queue-title');
  const queueList = $('queue-list');
  const queueClear = $('queue-clear');
  const queueRun = $('queue-run');
  const libTitle = $('lib-title');
  const listEl = $('list');
  const playlistsList = $('playlists-list');
  const playlistDetail = $('playlist-detail');
  const playlistDetailTitle = $('playlist-detail-title');
  const playlistDetailList = $('playlist-detail-list');
  const playlistBackBtn = $('playlist-back-btn');
  const favTitle = $('fav-title');
  const favList = $('fav-list');
  const mini = $('player');
  const miniBar = $('pl-bar');
  const miniProgress = $('pl-progress');
  const miniCover = $('pl-cover');
  const miniTitle = $('pl-title');
  const miniArtist = $('pl-artist');
  const miniFav = $('pl-fav-mini');
  const miniToggle = $('pl-toggle');
  const miniNext = $('pl-next');
  const fs = $('player-fullscreen');
  const fsBg = $('pl-bg');
  const fsCover = $('pl-cover-big');
  const fsTitle = $('pl-title-big');
  const fsArtist = $('pl-artist-big');
  const fsBar = $('pl-bar-big');
  const fsProgress = $('pl-progress-big');
  const fsTimeCur = $('pl-time-cur');
  const fsTimeTotal = $('pl-time-total');
  const fsClose = $('pl-close-full');
  const fsCtxFrom = $('pl-ctx-from');
  const fsFav = $('pl-fav-full');
  const fsAddPl = $('pl-addplaylist-full');
  const fsShuffle = $('pl-shuffle-full');
  const fsPrev = $('pl-prev-full');
  const fsToggle = $('pl-toggle-full');
  const fsNext = $('pl-next-full');
  const fsRepeat = $('pl-repeat-full');
  const modalSettings = $('settings');
  const settingsClose = $('settings-close');
  const replayOnb = $('replay-onboarding');
  const clearAll = $('clear-all');
  const exportBtn = $('export-btn');
  const importInput = $('import-input');
  const modalPlaylist = $('modal-playlist');
  const modalPlaylistClose = $('modal-playlist-close');
  const playlistNameInput = $('playlist-name-input');
  const playlistCreateBtn = $('playlist-create-btn');
  const modalAddPl = $('modal-add-to-playlist');
  const modalAddPlClose = $('modal-addpl-close');
  const addToPlaylistList = $('add-to-playlist-list');
  const addToPlaylistNew = $('add-to-playlist-new');
  const onboarding = $('onboarding');
  const onboardingGo = $('onboarding-go');
  const toastEl = $('toast');

  // estado
  let library = load(K_LIB, []);
  let playlists = load(K_PL, []);
  let recent = load(K_RECENT, []);
  let currentId = null;
  let currentCtx = 'library';
  let shuffle = load(K_SHUFFLE, false);
  let repeat = load(K_REPEAT, 'off');
  let tab = 'home';
  let queue = [];
  let queueRunning = false;
  let toastTimer = null;
  let searchTerm = '';
  let wantPlay = false;
  let userPaused = false;
  let resumeTimer = null;
  let endedCheckTimer = null;
  let skipTimer = null;
  const scheduleSkip = () => { clearTimeout(skipTimer); skipTimer = setTimeout(nextTrack, 900); };

  // helpers
  function load(k, def) { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : def; } catch { return def; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  const saveLib = () => save(K_LIB, library);
  const savePl = () => save(K_PL, playlists);
  const saveRecent = () => save(K_RECENT, recent);
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function fmt(s) { if (!isFinite(s) || s < 0) return '0:00'; s = Math.floor(s); const m = Math.floor(s / 60), ss = s % 60; return `${m}:${ss < 10 ? '0' : ''}${ss}`; }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function toast(msg, ms = 2400) { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), ms); }
  function findById(id) { return library.find((v) => v.id === id); }
  function getCtxList() {
    if (currentCtx === 'library') return library;
    if (currentCtx === 'favorites') return library.filter((v) => v.fav);
    const pl = playlists.find((p) => p.id === currentCtx);
    if (!pl) return library;
    return pl.items.map(findById).filter(Boolean);
  }
  function ctxLabel() {
    if (currentCtx === 'library') return 'Biblioteca';
    if (currentCtx === 'favorites') return 'Favoritas';
    const pl = playlists.find((p) => p.id === currentCtx);
    return pl ? pl.name : 'Biblioteca';
  }
  function filterBySearch(list) {
    if (!searchTerm.trim()) return list;
    const q = norm(searchTerm);
    return list.filter((v) => norm(v.title).includes(q) || norm(v.author).includes(q));
  }

  // tema
  function applyTheme(name) {
    const t = name || 'green';
    document.documentElement.setAttribute('data-theme', t);
    save(K_THEME, t);
    document.querySelectorAll('.theme-btn').forEach((b) => b.classList.toggle('selected', b.dataset.theme === t));
  }
  function loadTheme() { applyTheme(load(K_THEME, 'green')); }

  // shuffle/repeat
  function applyShuffleUI() { fsShuffle.classList.toggle('off', !shuffle); save(K_SHUFFLE, shuffle); }
  function applyRepeatUI() {
    fsRepeat.classList.remove('off', 'repeat-one');
    if (repeat === 'off') fsRepeat.classList.add('off');
    else if (repeat === 'one') fsRepeat.classList.add('repeat-one');
    save(K_REPEAT, repeat);
  }

  // cards
  function trackCard(item, ctx) {
    const active = item.id === currentId;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'track' + (active ? ' active' : '');
    el.innerHTML = `
      <img class="track-cover" alt="" src="${esc(item.cover || '')}" loading="lazy">
      <span class="track-meta">
        <span class="track-title">${esc(item.title || 'Sem título')}</span>
        <span class="track-sub">${esc(item.author || '@tiktok')}</span>
      </span>
      <span class="track-fav${item.fav ? ' favorited' : ''}" role="button" aria-label="Favoritar">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
          <path class="heart-outline" d="M12 20.5s-7.5-4.6-9.6-9.4A5.2 5.2 0 0 1 12 6.6a5.2 5.2 0 0 1 9.6 4.5c-2.1 4.8-9.6 9.4-9.6 9.4z"/>
          <path class="heart-filled" d="M12 20.5s-7.5-4.6-9.6-9.4A5.2 5.2 0 0 1 12 6.6a5.2 5.2 0 0 1 9.6 4.5c-2.1 4.8-9.6 9.4-9.6 9.4z" fill="currentColor" stroke="none"/>
        </svg>
      </span>
      <span class="track-more" role="button" aria-label="Mais opções">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/>
        </svg>
      </span>
    `;
    el.querySelector('.track-fav').addEventListener('click', (e) => { e.stopPropagation(); toggleFav(item.id); });
    el.querySelector('.track-more').addEventListener('click', (e) => { e.stopPropagation(); openAddToPlaylist(item); });
    el.addEventListener('click', () => {
      if (ctx) currentCtx = ctx;
      playItem(item, false);
    });
    return el;
  }

  function cardH(item, ctx) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'card-h';
    el.innerHTML = `
      <img class="card-h-cover" alt="" src="${esc(item.cover || '')}" loading="lazy">
      <span class="card-h-title">${esc(item.title || 'Sem título')}</span>
      <span class="card-h-sub">${esc(item.author || '@tiktok')}</span>
    `;
    el.addEventListener('click', () => {
      if (ctx) currentCtx = ctx;
      playItem(item, false);
    });
    return el;
  }

  function plCardH(pl) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'card-h';
    const firstCover = pl.items.map(findById).filter(Boolean).find((v) => v.cover)?.cover || '';
    el.innerHTML = `
      <div class="card-h-cover" style="display:grid;place-items:center;color:var(--text-dim);">
        ${firstCover
          ? `<img src="${esc(firstCover)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:8px">`
          : `<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="18" cy="16" r="3" fill="currentColor"/></svg>`}
      </div>
      <span class="card-h-title">${esc(pl.name)}</span>
      <span class="card-h-sub">${pl.items.length} ${pl.items.length === 1 ? 'música' : 'músicas'}</span>
    `;
    el.addEventListener('click', () => { switchTab('playlists'); openPlaylist(pl.id); });
    return el;
  }

  // favoritos
  function toggleFav(id) {
    const v = findById(id);
    if (!v) return;
    v.fav = !v.fav;
    saveLib();
    renderAll();
    if (currentId === id) syncFavIcons();
  }
  function syncFavIcons() {
    const v = currentId ? findById(currentId) : null;
    const fav = !!(v && v.fav);
    miniFav.classList.toggle('favorited', fav);
    fsFav.classList.toggle('favorited', fav);
  }

  // render biblioteca
  function renderLibrary() {
    const filtered = filterBySearch(library);
    const total = library.length;
    if (searchTerm.trim()) libTitle.textContent = `Resultados · ${filtered.length} de ${total}`;
    else libTitle.textContent = total ? `Sua biblioteca · ${total}` : 'Sua biblioteca';
    if (!filtered.length) {
      listEl.innerHTML = searchTerm.trim()
        ? `<div style="text-align:center;padding:40px 0;color:var(--text-dim)">Nada encontrado para "${esc(searchTerm)}".</div>`
        : `<div style="text-align:center;padding:40px 0;color:var(--text-dim)"><div style="font-size:44px;margin-bottom:10px;opacity:.5">♫</div><div>Nenhuma música ainda.<br>Cole o link de um TikTok no campo acima.</div></div>`;
      return;
    }
    listEl.innerHTML = '';
    filtered.forEach((item) => listEl.appendChild(trackCard(item, 'library')));
  }

  function renderHome() {
    homeRecent.innerHTML = '';
    const recentItems = recent.map(findById).filter(Boolean).slice(0, 10);
    if (!recentItems.length) homeRecent.innerHTML = `<div style="padding:8px 0;color:var(--text-dim);font-size:13px">Nada tocado ainda.</div>`;
    else recentItems.forEach((v) => homeRecent.appendChild(cardH(v, 'library')));

    homeFavorites.innerHTML = '';
    const favItems = library.filter((v) => v.fav);
    if (!favItems.length) homeFavorites.innerHTML = `<div style="padding:8px 0;color:var(--text-dim);font-size:13px">Sem favoritas ainda.</div>`;
    else favItems.forEach((v) => homeFavorites.appendChild(cardH(v, 'favorites')));

    homePlaylists.innerHTML = '';
    if (!playlists.length) homePlaylists.innerHTML = `<div style="padding:8px 0;color:var(--text-dim);font-size:13px">Sem playlists ainda.</div>`;
    else playlists.forEach((pl) => homePlaylists.appendChild(plCardH(pl)));

    homeAll.innerHTML = '';
    if (!library.length) homeAll.innerHTML = `<div style="padding:8px 0;color:var(--text-dim);font-size:13px">Sua biblioteca está vazia.</div>`;
    else library.forEach((item) => homeAll.appendChild(trackCard(item, 'library')));
  }

  function renderPlaylists() {
    if (!playlists.length) {
      playlistsList.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:40px 0;color:var(--text-dim)"><div style="font-size:44px;margin-bottom:10px;opacity:.5">🎵</div><div>Nenhuma playlist ainda.<br>Toque no + acima pra criar.</div></div>`;
      return;
    }
    playlistsList.innerHTML = '';
    playlists.forEach((pl) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'pl-card';
      el.innerHTML = `
        <div class="pl-card-cover" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="18" cy="16" r="3" fill="currentColor"/></svg>
        </div>
        <div class="pl-card-name">${esc(pl.name)}</div>
        <div class="pl-card-count">${pl.items.length} ${pl.items.length === 1 ? 'música' : 'músicas'}</div>
      `;
      el.addEventListener('click', () => openPlaylist(pl.id));
      playlistsList.appendChild(el);
    });
  }

  function openPlaylist(id) {
    const pl = playlists.find((p) => p.id === id);
    if (!pl) return;
    playlistDetailTitle.textContent = pl.name;
    playlistsList.style.display = 'none';
    playlistDetail.style.display = 'block';
    const items = pl.items.map(findById).filter(Boolean);
    if (!items.length) {
      playlistDetailList.innerHTML = `<div style="text-align:center;padding:30px 0;color:var(--text-dim)">Playlist vazia.<br>Use o ⋮ de uma música pra adicionar.</div>`;
      return;
    }
    playlistDetailList.innerHTML = '';
    items.forEach((item) => playlistDetailList.appendChild(trackCard(item, pl.id)));
  }

  function closePlaylist() { playlistDetail.style.display = 'none'; playlistsList.style.display = ''; }

  function renderFavorites() {
    const favs = library.filter((v) => v.fav);
    favTitle.innerHTML = `Favoritas <span class="count">${favs.length}</span>`;
    if (!favs.length) {
      favList.innerHTML = `<div style="text-align:center;padding:40px 0;color:var(--text-dim)"><div style="font-size:44px;margin-bottom:10px;opacity:.5">♥</div><div>Nenhuma favorita ainda.<br>Toque no ♥ de uma música pra salvar aqui.</div></div>`;
      return;
    }
    favList.innerHTML = '';
    favs.forEach((item) => favList.appendChild(trackCard(item, 'favorites')));
  }

  function renderAll() {
    renderHome();
    renderLibrary();
    renderPlaylists();
    renderFavorites();
  }

  // fila
  function renderQueue() {
    if (!queue.length) { queueBox.style.display = 'none'; return; }
    queueBox.style.display = '';
    queueTitle.textContent = `Fila · ${queue.length}`;
    queueList.innerHTML = '';
    queue.forEach((q, i) => {
      const el = document.createElement('div');
      el.className = 'q-item';
      const status = q.status === 'idle' ? 'pendente' : q.status === 'working' ? 'processando' : q.status === 'done' ? '✓' : 'erro';
      const statusCls = q.status === 'working' ? 'working' : q.status === 'done' ? 'done' : q.status === 'error' ? 'error' : '';
      el.innerHTML = `<span class="q-url">${esc(q.url)}</span><span class="q-status ${statusCls}">${status}</span><button class="q-remove" aria-label="Remover">✕</button>`;
      el.querySelector('.q-remove').addEventListener('click', () => { if (queueRunning) return; queue.splice(i, 1); renderQueue(); });
      queueList.appendChild(el);
    });
    queueRun.disabled = queueRunning;
  }

  function addLinkToQueue() {
    const url = urlInput.value.trim();
    if (!url) return;
    if (!/tiktok\.com/i.test(url)) { toast('Cola um link do TikTok'); return; }
    if (queue.some((q) => q.url === url)) { toast('Esse link já está na fila'); return; }
    queue.push({ url, status: 'idle' });
    urlInput.value = '';
    renderQueue();
  }

  async function processQueue() {
    if (queueRunning) return;
    const pending = queue.filter((q) => q.status === 'idle' || q.status === 'error');
    if (!pending.length) { toast('Nada pra processar'); return; }
    queueRunning = true;
    renderQueue();
    let ok = 0, fail = 0;
    for (let i = 0; i < queue.length; i++) {
      const q = queue[i];
      if (q.status === 'done') continue;
      q.status = 'working';
      renderQueue();
      try {
        const res = await fetch(`/api/extract?url=${encodeURIComponent(q.url)}`);
        const data = await res.json();
        if (!res.ok || !data.audioUrl) throw new Error(data.error || 'falha');
        library.unshift({ id: uid(), url: q.url, audioUrl: data.audioUrl, title: data.title || 'Sem título', author: data.author || '@tiktok', cover: data.cover || '', fav: false });
        saveLib();
        q.status = 'done';
        ok++;
      } catch { q.status = 'error'; fail++; }
      renderQueue();
    }
    queueRunning = false;
    renderAll();
    renderQueue();
    toast(`${ok} adicionada${ok === 1 ? '' : 's'}${fail ? ` · ${fail} falha${fail === 1 ? '' : 's'}` : ''}`);
    setTimeout(() => { queue = queue.filter((q) => q.status !== 'done'); renderQueue(); }, 3000);
  }

  // player
  async function playItem(item, openFull, retried = false) {
    clearTimeout(skipTimer); clearTimeout(resumeTimer); clearTimeout(endedCheckTimer);
    currentId = item.id;
    recent = [item.id, ...recent.filter((id) => id !== item.id)].slice(0, 40);
    saveRecent();
    wantPlay = true;
    userPaused = false;
    syncPlayers(item);
    syncFavIcons();
    try {
      audioEl.src = item.audioUrl;
      audioEl.currentTime = 0;
      await audioEl.play();
      updateMediaSession(item);
      if (openFull) openFullscreen();
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (!navigator.onLine) {
        toast('Offline — essa música não foi baixada ainda');
        scheduleSkip();
        return;
      }
      // URLs do tikwm/CDN expiram (músicas importadas de backup, por ex.): re-resolve uma vez
      if (!retried && item.url) {
        try {
          const r = await fetch(`/api/extract?url=${encodeURIComponent(item.url)}&t=${Date.now()}`);
          const d = await r.json();
          if (r.ok && d.audioUrl) {
            item.audioUrl = d.audioUrl;
            saveLib();
            if (currentId !== item.id) return;
            return playItem(item, openFull, true);
          }
        } catch {}
      }
      toast('Erro ao tocar: ' + err.message);
      scheduleSkip();
    }
  }

  function syncPlayers(item) {
    const cover = item.cover || '';
    const title = item.title || 'Sem título';
    const artist = item.author || '@tiktok';
    mini.classList.add('on');
    miniCover.src = cover;
    miniTitle.textContent = title;
    miniArtist.textContent = artist;
    fsCover.src = cover;
    fsTitle.textContent = title;
    fsArtist.textContent = artist;
    fsCtxFrom.textContent = ctxLabel();
    if (cover) fsBg.style.backgroundImage = `url("${cover}")`;
    else fsBg.style.backgroundImage = 'none';
    miniToggle.innerHTML = pauseSvg();
    fsToggle.innerHTML = pauseSvg();
    renderAll();
  }

  const playSvg = () => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;
  const pauseSvg = () => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>`;

  function togglePlay() {
    if (!audioEl.src) return;
    if (audioEl.paused) { wantPlay = true; userPaused = false; audioEl.play().catch((e) => { if (e.name !== 'AbortError') toast('Erro: ' + e.message); }); }
    else { wantPlay = false; userPaused = true; audioEl.pause(); }
  }

  function nextTrack() {
    const list = getCtxList();
    if (!list.length) return;
    if (repeat === 'one') { audioEl.currentTime = 0; audioEl.play().catch(() => {}); return; }
    if (shuffle) {
      const pool = list.filter((v) => v.id !== currentId);
      const arr = pool.length ? pool : list;
      return playItem(arr[Math.floor(Math.random() * arr.length)], false);
    }
    const idx = list.findIndex((v) => v.id === currentId);
    const nxt = idx + 1;
    if (nxt < list.length) return playItem(list[nxt], false);
    if (repeat === 'all') return playItem(list[0], false);
    miniToggle.innerHTML = playSvg();
    fsToggle.innerHTML = playSvg();
  }

  function prevTrack() {
    const list = getCtxList();
    if (!list.length) return;
    if (audioEl.currentTime > 3) { audioEl.currentTime = 0; return; }
    const idx = list.findIndex((v) => v.id === currentId);
    const p = idx - 1;
    if (p >= 0) playItem(list[p], false);
    else playItem(list[list.length - 1], false);
  }

  function updateMediaSession(item) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: item.title || 'Sem título',
        artist: item.author || '@tiktok',
        album: ctxLabel(),
        artwork: item.cover ? [{ src: item.cover, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
      navigator.mediaSession.setActionHandler('play', () => { wantPlay = true; userPaused = false; audioEl.play().catch(() => {}); });
      navigator.mediaSession.setActionHandler('pause', () => { wantPlay = false; userPaused = true; audioEl.pause(); });
      navigator.mediaSession.setActionHandler('previoustrack', prevTrack);
      navigator.mediaSession.setActionHandler('nexttrack', nextTrack);
      navigator.mediaSession.setActionHandler('seekto', (d) => { if (typeof d.seekTime === 'number') audioEl.currentTime = d.seekTime; });
    } catch {}
  }

  function openFullscreen() { fsCtxFrom.textContent = ctxLabel(); fs.classList.add('on'); }
  function closeFullscreen() { fs.classList.remove('on'); }

  // eventos do áudio
  audioEl.addEventListener('play', () => {
    userPaused = false;
    miniToggle.innerHTML = pauseSvg();
    fsToggle.innerHTML = pauseSvg();
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
    try { window.TokifyNative?.postMessage?.(JSON.stringify({ t: 'playing', on: true })); } catch {}
  });
  audioEl.addEventListener('pause', () => {
    miniToggle.innerHTML = playSvg();
    fsToggle.innerHTML = playSvg();
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
    try { window.TokifyNative?.postMessage?.(JSON.stringify({ t: 'playing', on: false })); } catch {}
    if (wantPlay && !userPaused && !audioEl.ended) {
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        resumeTimer = null;
        if (wantPlay && !userPaused && audioEl.paused && !audioEl.ended) {
          audioEl.play().catch(() => {
            setTimeout(() => {
              if (wantPlay && !userPaused && audioEl.paused && !audioEl.ended) audioEl.play().catch(() => {});
            }, 1000);
          });
        }
      }, 150);
    }
  });
  audioEl.addEventListener('timeupdate', () => {
    if (!audioEl.duration || !isFinite(audioEl.duration)) return;
    const pct = (audioEl.currentTime / audioEl.duration) * 100;
    miniProgress.style.width = pct + '%';
    fsProgress.style.width = pct + '%';
    fsTimeCur.textContent = fmt(audioEl.currentTime);
    fsTimeTotal.textContent = fmt(audioEl.duration);
    miniBar.setAttribute('aria-valuenow', Math.round(pct));
    fsBar.setAttribute('aria-valuenow', Math.round(pct));
    if ('mediaSession' in navigator && navigator.mediaSession.setPositionState) {
      try { navigator.mediaSession.setPositionState({ duration: audioEl.duration, position: audioEl.currentTime, playbackRate: 1 }); } catch {}
    }
    const remaining = audioEl.duration - audioEl.currentTime;
    if (remaining < 0.3 && audioEl.paused && !audioEl.ended && wantPlay) {
      if (endedCheckTimer) clearTimeout(endedCheckTimer);
      endedCheckTimer = setTimeout(() => {
        if (wantPlay && !userPaused) {
          if (repeat === 'one') { audioEl.currentTime = 0; audioEl.play().catch(() => {}); }
          else nextTrack();
        }
      }, 200);
    }
  });
  audioEl.addEventListener('loadedmetadata', () => { fsTimeTotal.textContent = fmt(audioEl.duration); });
  audioEl.addEventListener('ended', () => { if (repeat === 'one') { audioEl.currentTime = 0; audioEl.play().catch(() => {}); } else nextTrack(); });
  audioEl.addEventListener('error', () => { toast('Erro ao tocar, pulando…'); scheduleSkip(); });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && wantPlay && !userPaused && audioEl.paused && !audioEl.ended) audioEl.play().catch(() => {});
  });

  // seek
  function seekFromEvent(bar, e) {
    if (!audioEl.duration) return;
    const r = bar.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    const pct = Math.max(0, Math.min(1, x / r.width));
    audioEl.currentTime = pct * audioEl.duration;
  }
  miniBar.addEventListener('click', (e) => seekFromEvent(miniBar, e));
  fsBar.addEventListener('click', (e) => seekFromEvent(fsBar, e));

  // add-to-playlist
  function openAddToPlaylist(item) {
    if (!playlists.length) {
      addToPlaylistList.innerHTML = `<div style="text-align:center;padding:16px 0;color:var(--text-dim);font-size:14px">Nenhuma playlist ainda.</div>`;
    } else {
      addToPlaylistList.innerHTML = '';
      playlists.forEach((pl) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'atp-item';
        el.innerHTML = `<span style="display:grid;place-items:center;width:24px;height:24px;color:var(--text-dim)"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="18" cy="16" r="3" fill="currentColor"/></svg></span><span class="atp-name">${esc(pl.name)}</span><span style="color:var(--text-dim);font-size:13px">${pl.items.length}</span>`;
        el.addEventListener('click', () => {
          if (!pl.items.includes(item.id)) { pl.items.push(item.id); savePl(); toast(`Adicionada a "${pl.name}"`); }
          else toast('Já está nessa playlist');
          closeModal(modalAddPl);
        });
        addToPlaylistList.appendChild(el);
      });
    }
    openModal(modalAddPl);
  }

  function openModal(el) { el.classList.add('on'); }
  function closeModal(el) { el.classList.remove('on'); }

  function switchTab(name) {
    tab = name;
    document.querySelectorAll('.tab').forEach((t) => {
      const active = t.dataset.tab === name;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    viewHome.style.display = name === 'home' ? 'block' : 'none';
    viewLibrary.style.display = name === 'library' ? 'block' : 'none';
    viewPlaylists.style.display = name === 'playlists' ? 'block' : 'none';
    viewFavorites.style.display = name === 'favorites' ? 'block' : 'none';
    if (name === 'playlists') { closePlaylist(); renderPlaylists(); }
    if (name === 'favorites') renderFavorites();
    if (name === 'library') renderLibrary();
    if (name === 'home') renderHome();
  }

  // search
  function onSearchInput() {
    searchTerm = searchInput.value;
    searchClear.hidden = !searchTerm;
    renderLibrary();
  }
  function onSearchClear() {
    searchInput.value = '';
    searchTerm = '';
    searchClear.hidden = true;
    renderLibrary();
  }

  // export/import
  function exportLibrary() {
    const backup = { app: 'TikMusic', version: 1, exportedAt: new Date().toISOString(), library, playlists, recent };
    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `tikmusic-backup-${date}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast(`Backup exportado (${library.length} músicas)`);
  }

  async function importLibrary(file) {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.library)) throw new Error('Arquivo inválido — não parece ser um backup do TikMusic');
      const validTracks = data.library.filter((v) => v && typeof v.id === 'string' && typeof v.url === 'string' && typeof v.audioUrl === 'string');
      if (!validTracks.length) throw new Error('Nenhuma música válida no arquivo');
      const existingIds = new Set(library.map((v) => v.id));
      const existingUrls = new Set(library.map((v) => v.url));
      let added = 0, skipped = 0;
      validTracks.forEach((v) => {
        if (existingIds.has(v.id) || existingUrls.has(v.url)) { skipped++; return; }
        library.unshift({ id: v.id, url: v.url, audioUrl: v.audioUrl, title: v.title || 'Sem título', author: v.author || '@tiktok', cover: v.cover || '', fav: v.fav === true || v.fav === 'true' });
        existingIds.add(v.id); existingUrls.add(v.url);
        added++;
      });
      let plAdded = 0;
      if (Array.isArray(data.playlists)) {
        const existingPlIds = new Set(playlists.map((p) => p.id));
        const existingPlNames = new Set(playlists.map((p) => p.name));
        data.playlists.forEach((pl) => {
          if (!pl || typeof pl.name !== 'string' || !Array.isArray(pl.items)) return;
          if (existingPlIds.has(pl.id) || existingPlNames.has(pl.name)) return;
          playlists.push({ id: pl.id || uid(), name: pl.name, items: pl.items.filter((id) => existingIds.has(id)) });
          plAdded++;
        });
      }
      saveLib(); savePl(); renderAll();
      toast(`Importado: ${added} nova${added === 1 ? '' : 's'}${skipped ? ` · ${skipped} já tinha` : ''}${plAdded ? ` · ${plAdded} playlist${plAdded === 1 ? '' : 's'}` : ''}`);
    } catch (err) { toast('Erro ao importar: ' + err.message); }
  }

  // offline indicator
  function updateOnlineStatus() {
    const offline = !navigator.onLine;
    let chip = document.getElementById('offline-chip');
    if (offline && !chip) {
      chip = document.createElement('span');
      chip.id = 'offline-chip';
      chip.textContent = 'OFFLINE';
      chip.style.cssText = 'position:fixed;top:calc(8px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:60;background:#eab308;color:#000;font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;font-family:-apple-system,sans-serif;letter-spacing:0.5px;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,0.4);';
      document.body.appendChild(chip);
    } else if (!offline && chip) {
      chip.remove();
    }
  }
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);

  // listeners
  addBtn.addEventListener('click', addLinkToQueue);
  urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addLinkToQueue(); } });
  queueClear.addEventListener('click', () => { if (queueRunning) { toast('Espera terminar'); return; } queue = []; renderQueue(); });
  queueRun.addEventListener('click', processQueue);
  searchInput.addEventListener('input', onSearchInput);
  searchClear.addEventListener('click', onSearchClear);

  miniToggle.addEventListener('click', togglePlay);
  miniNext.addEventListener('click', nextTrack);
  miniFav.addEventListener('click', () => { if (currentId) toggleFav(currentId); });
  mini.querySelector('.pl-meta').addEventListener('click', openFullscreen);
  miniCover.addEventListener('click', openFullscreen);

  fsToggle.addEventListener('click', togglePlay);
  fsNext.addEventListener('click', nextTrack);
  fsPrev.addEventListener('click', prevTrack);
  fsClose.addEventListener('click', closeFullscreen);
  fsFav.addEventListener('click', () => { if (currentId) toggleFav(currentId); });
  fsAddPl.addEventListener('click', () => { const v = currentId ? findById(currentId) : null; if (v) openAddToPlaylist(v); });
  fsShuffle.addEventListener('click', () => { shuffle = !shuffle; applyShuffleUI(); });
  fsRepeat.addEventListener('click', () => { repeat = repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off'; applyRepeatUI(); });

  tabs.addEventListener('click', (e) => { const btn = e.target.closest('.tab'); if (btn) switchTab(btn.dataset.tab); });
  playlistBackBtn.addEventListener('click', closePlaylist);

  settingsOpen.addEventListener('click', () => openModal(modalSettings));
  settingsClose.addEventListener('click', () => closeModal(modalSettings));
  modalSettings.addEventListener('click', (e) => { if (e.target === modalSettings) closeModal(modalSettings); });
  document.querySelectorAll('.theme-btn').forEach((b) => b.addEventListener('click', () => applyTheme(b.dataset.theme)));
  replayOnb.addEventListener('click', () => { closeModal(modalSettings); onboarding.classList.add('on'); });
  exportBtn.addEventListener('click', exportLibrary);
  importInput.addEventListener('change', async (e) => { const file = e.target.files?.[0]; if (file) await importLibrary(file); e.target.value = ''; });
  clearAll.addEventListener('click', () => {
    if (!confirm('Apagar todas as músicas da biblioteca? Essa ação não pode ser desfeita.')) return;
    library = []; recent = []; currentId = null; currentCtx = 'library';
    wantPlay = false; userPaused = false;
    audioEl.pause(); audioEl.src = '';
    mini.classList.remove('on');
    closeFullscreen();
    saveLib(); saveRecent();
    renderAll();
    toast('Biblioteca apagada');
    closeModal(modalSettings);
  });

  newPlaylistBtn.addEventListener('click', () => { playlistNameInput.value = ''; openModal(modalPlaylist); setTimeout(() => playlistNameInput.focus(), 120); });
  modalPlaylistClose.addEventListener('click', () => closeModal(modalPlaylist));
  modalPlaylist.addEventListener('click', (e) => { if (e.target === modalPlaylist) closeModal(modalPlaylist); });
  playlistCreateBtn.addEventListener('click', () => {
    const name = playlistNameInput.value.trim();
    if (!name) { toast('Digite um nome'); return; }
    playlists.push({ id: uid(), name, items: [] });
    savePl(); closeModal(modalPlaylist); toast(`Playlist "${name}" criada`);
    renderAll(); if (tab === 'playlists') renderPlaylists();
  });
  playlistNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') playlistCreateBtn.click(); });

  modalAddPlClose.addEventListener('click', () => closeModal(modalAddPl));
  modalAddPl.addEventListener('click', (e) => { if (e.target === modalAddPl) closeModal(modalAddPl); });
  addToPlaylistNew.addEventListener('click', () => { closeModal(modalAddPl); playlistNameInput.value = ''; openModal(modalPlaylist); });

  onboardingGo.addEventListener('click', () => { onboarding.classList.remove('on'); save(K_ONB, '1'); });

  // PWA
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }

  // init
  loadTheme();
  applyShuffleUI();
  applyRepeatUI();
  renderAll();
  renderQueue();
  updateOnlineStatus();

  let onboarded = false;
  try { onboarded = localStorage.getItem(K_ONB) === '1'; } catch {}
  if (!onboarded) setTimeout(() => onboarding.classList.add('on'), 1200);
})();
