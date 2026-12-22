// TikMusic — player de áudio do TikTok com playlists, shuffle, repeat, mini player e fullscreen
(function () {
  'use strict';

  const K_LIB = 'tikmusic:library:v3';
  const K_PL = 'tikmusic:playlists:v1';
  const K_ONB = 'tikmusic:onboarding:v1';
  const K_THEME = 'tikmusic:theme:v1';
  const K_SHUFFLE = 'tikmusic:shuffle:v1';
  const K_REPEAT = 'tikmusic:repeat:v1';

  const $ = (id) => document.getElementById(id);

  // elementos (todos existem no HTML do Claude)
  const urlInput = $('url-input');
  const addBtn = $('add-btn');
  const listEl = $('list');
  const libTitle = $('lib-title');
  const audioEl = $('audio');

  // mini player
  const mini = $('player');
  const miniBar = $('pl-bar');
  const miniProgress = $('pl-progress');
  const miniCover = $('pl-cover');
  const miniTitle = $('pl-title');
  const miniArtist = $('pl-artist');
  const miniToggle = $('pl-toggle');
  const miniNext = $('pl-next');

  // player expandido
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
  const fsShuffle = $('pl-shuffle-full');
  const fsPrev = $('pl-prev-full');
  const fsToggle = $('pl-toggle-full');
  const fsNext = $('pl-next-full');
  const fsRepeat = $('pl-repeat-full');

  // onboarding
  const onboarding = $('onboarding');
  const onboardingGo = $('onboarding-go');

  // settings
  const settings = $('settings');
  const settingsOpen = $('settings-open');
  const settingsClose = $('settings-close');
  const replayOnb = $('replay-onboarding');
  const clearAll = $('clear-all');

  // playlist modals
  const newPlaylistBtn = $('new-playlist-btn');
  const modalPlaylist = $('modal-playlist');
  const modalPlaylistClose = $('modal-playlist-close');
  const playlistNameInput = $('playlist-name-input');
  const playlistCreateBtn = $('playlist-create-btn');

  const modalAddPl = $('modal-add-to-playlist');
  const modalAddPlClose = $('modal-addpl-close');
  const addToPlaylistList = $('add-to-playlist-list');
  const addToPlaylistNew = $('add-to-playlist-new');

  // tabs + views
  const tabs = $('tabs');
  const viewLibrary = $('view-library');
  const viewPlaylists = $('view-playlists');
  const playlistsList = $('playlists-list');
  const playlistDetail = $('playlist-detail');
  const playlistDetailTitle = $('playlist-detail-title');
  const playlistDetailList = $('playlist-detail-list');
  const playlistBackBtn = $('playlist-back-btn');

  const toastEl = $('toast');

  // ---------- estado ----------
  let library = load(K_LIB, []);
  let playlists = load(K_PL, []);
  let currentId = null;          // id da faixa atual
  let currentIndex = -1;         // índice dentro do contexto atual
  let currentCtx = 'library';    // 'library' | playlistId
  let shuffle = load(K_SHUFFLE, false);
  let repeat = load(K_REPEAT, 'off'); // off | all | one
  let recentIds = [];
  let tab = 'library';
  let addModalTargetId = null;
  let toastTimer = null;

  // ---------- helpers ----------
  function load(k, def) {
    try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : def; }
    catch { return def; }
  }
  function save(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
  }
  const saveLib = () => save(K_LIB, library);
  const savePl = () => save(K_PL, playlists);

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
    );
  }

  function fmt(s) {
    if (!isFinite(s) || s < 0) return '0:00';
    s = Math.floor(s);
    const m = Math.floor(s / 60);
    const ss = s % 60;
    return `${m}:${ss < 10 ? '0' : ''}${ss}`;
  }

  function toast(msg, ms = 2400) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), ms);
  }

  function getCtxList() {
    if (currentCtx === 'library') return library;
    const pl = playlists.find((p) => p.id === currentCtx);
    if (!pl) return library;
    return pl.items.map((id) => library.find((v) => v.id === id)).filter(Boolean);
  }

  function findById(id) {
    return library.find((v) => v.id === id);
  }

  // ---------- tema ----------
  function applyTheme(name) {
    const t = name || 'green';
    document.documentElement.setAttribute('data-theme', t);
    save(K_THEME, t);
    document.querySelectorAll('.theme-btn').forEach((b) => {
      b.classList.toggle('selected', b.dataset.theme === t);
    });
  }
  function loadTheme() {
    applyTheme(load(K_THEME, 'green'));
  }

  // ---------- shuffle / repeat ----------
  function applyShuffleUI() {
    fsShuffle.classList.toggle('off', !shuffle);
    save(K_SHUFFLE, shuffle);
  }
  function applyRepeatUI() {
    fsRepeat.classList.remove('off', 'repeat-one');
    if (repeat === 'off') fsRepeat.classList.add('off');
    else if (repeat === 'one') fsRepeat.classList.add('repeat-one');
    // repeat === 'all' → fica sem classe extra (só o accent de ativo via CSS)
    save(K_REPEAT, repeat);
  }

  // ---------- render biblioteca ----------
  function renderList() {
    const ctx = currentCtx === 'library' ? library : null;
    if (ctx) {
      libTitle.textContent = ctx.length
        ? `Sua biblioteca · ${ctx.length}`
        : 'Sua biblioteca';
    }

    if (!library.length) {
      listEl.innerHTML = `
        <div style="text-align:center;padding:40px 0;color:var(--text-dim)">
          <div style="font-size:44px;margin-bottom:10px;opacity:.5">♫</div>
          <div>Nenhuma música ainda.<br>Cole o link de um TikTok no campo acima.</div>
        </div>`;
      return;
    }

    listEl.innerHTML = '';
    library.forEach((item) => {
      const isActive = item.id === currentId;
      const el = document.createElement('button');
      el.className = 'track' + (isActive ? ' active' : '');
      el.type = 'button';
      el.innerHTML = `
        <img class="track-cover" alt="" src="${esc(item.cover || '')}" loading="lazy">
        <span class="track-meta">
          <span class="track-title">${esc(item.title || 'Sem título')}</span>
          <span class="track-sub">${esc(item.author || '@tiktok')}</span>
        </span>
        <span class="track-more" role="button" aria-label="Mais opções">⋮</span>
      `;
      el.querySelector('.track-more').addEventListener('click', (e) => {
        e.stopPropagation();
        openAddToPlaylist(item);
      });
      el.addEventListener('click', () => {
        currentCtx = 'library';
        playItem(item, true);
      });
      listEl.appendChild(el);
    });
  }

  // ---------- render playlists ----------
  function renderPlaylists() {
    if (!playlists.length) {
      playlistsList.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:40px 0;color:var(--text-dim)">
          <div style="font-size:44px;margin-bottom:10px;opacity:.5">🎵</div>
          <div>Nenhuma playlist ainda.<br>Toque no + acima pra criar.</div>
        </div>`;
      return;
    }
    playlistsList.innerHTML = '';
    playlists.forEach((pl) => {
      const el = document.createElement('button');
      el.className = 'pl-card';
      el.type = 'button';
      el.innerHTML = `
        <div class="pl-card-cover" aria-hidden="true">♫</div>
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
      playlistDetailList.innerHTML = `
        <div style="text-align:center;padding:30px 0;color:var(--text-dim)">
          Playlist vazia.<br>Toque no ⋮ de uma música na Biblioteca pra adicionar.
        </div>`;
      return;
    }
    playlistDetailList.innerHTML = '';
    items.forEach((item) => {
      const el = document.createElement('button');
      el.className = 'track' + (item.id === currentId ? ' active' : '');
      el.type = 'button';
      el.innerHTML = `
        <img class="track-cover" alt="" src="${esc(item.cover || '')}" loading="lazy">
        <span class="track-meta">
          <span class="track-title">${esc(item.title || 'Sem título')}</span>
          <span class="track-sub">${esc(item.author || '@tiktok')}</span>
        </span>
      `;
      el.addEventListener('click', () => {
        currentCtx = pl.id;
        playItem(item, true);
      });
      playlistDetailList.appendChild(el);
    });
  }

  function closePlaylist() {
    playlistDetail.style.display = 'none';
    playlistsList.style.display = '';
  }

  // ---------- adicionar links (um ou vários) ----------
  async function addFromLinks() {
    const raw = urlInput.value.trim();
    if (!raw) return;

    const urls = raw
      .split(/\s+/)
      .map((u) => u.trim())
      .filter((u) => /tiktok\.com/i.test(u));

    if (!urls.length) {
      toast('Cola um link do TikTok');
      return;
    }

    addBtn.disabled = true;
    let ok = 0, fail = 0;

    for (let i = 0; i < urls.length; i++) {
      addBtn.textContent = `${i + 1}/${urls.length}`;
      try {
        const res = await fetch(`/api/extract?url=${encodeURIComponent(urls[i])}`);
        const data = await res.json();
        if (!res.ok || !data.audioUrl) throw new Error(data.error || 'falha');
        library.unshift({
          id: uid(),
          url: urls[i],
          audioUrl: data.audioUrl,
          title: data.title || 'Sem título',
          author: data.author || '@tiktok',
          cover: data.cover || '',
        });
        ok++;
      } catch { fail++; }
    }

    saveLib();
    urlInput.value = '';
    renderList();
    toast(`${ok} adicionada${ok === 1 ? '' : 's'}${fail ? ` · ${fail} falha${fail === 1 ? '' : 's'}` : ''}`);
    addBtn.disabled = false;
    addBtn.textContent = '+';
  }

  // ---------- tocar ----------
  async function playItem(item, openFull) {
    currentId = item.id;
    recentIds.push(item.id);
    if (recentIds.length > 40) recentIds.shift();

    // sync de todos os players
    syncPlayers(item);

    try {
      audioEl.src = item.audioUrl;
      audioEl.currentTime = 0;
      await audioEl.play();
      updateMediaSession(item);
      if (openFull) openFullscreen();
    } catch (err) {
      toast('Erro ao tocar: ' + err.message);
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
    if (cover) {
      fsBg.style.backgroundImage = `url("${cover}")`;
    } else {
      fsBg.style.backgroundImage = 'none';
    }

    miniToggle.textContent = '⏸';
    fsToggle.textContent = '⏸';

    renderList();
  }

  function togglePlay() {
    if (!audioEl.src) return;
    if (audioEl.paused) audioEl.play().catch((e) => toast('Erro: ' + e.message));
    else audioEl.pause();
  }

  function nextTrack() {
    const list = getCtxList();
    if (!list.length) return;

    if (repeat === 'one') {
      audioEl.currentTime = 0;
      audioEl.play();
      return;
    }

    if (shuffle) {
      const recent = recentIds.slice(-Math.min(5, list.length));
      const pool = list.filter((v) => !recent.includes(v.id));
      const pick = (pool.length ? pool : list)[Math.floor(Math.random() * (pool.length ? pool.length : list.length))];
      return playItem(pick, false);
    }

    const idx = list.findIndex((v) => v.id === currentId);
    const nextIdx = idx + 1;
    if (nextIdx < list.length) return playItem(list[nextIdx], false);
    if (repeat === 'all') return playItem(list[0], false);
    // fim da fila
    miniToggle.textContent = '▶';
    fsToggle.textContent = '▶';
  }

  function prevTrack() {
    const list = getCtxList();
    if (!list.length) return;
    if (audioEl.currentTime > 3) {
      audioEl.currentTime = 0;
      return;
    }
    const idx = list.findIndex((v) => v.id === currentId);
    const prevIdx = idx - 1;
    if (prevIdx >= 0) playItem(list[prevIdx], false);
    else playItem(list[list.length - 1], false);
  }

  // ---------- media session ----------
  function updateMediaSession(item) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: item.title || 'Sem título',
        artist: item.author || '@tiktok',
        album: currentCtx === 'library'
          ? 'TikMusic'
          : (playlists.find((p) => p.id === currentCtx)?.name || 'TikMusic'),
        artwork: item.cover ? [{ src: item.cover, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
      navigator.mediaSession.setActionHandler('play', () => audioEl.play());
      navigator.mediaSession.setActionHandler('pause', () => audioEl.pause());
      navigator.mediaSession.setActionHandler('previoustrack', prevTrack);
      navigator.mediaSession.setActionHandler('nexttrack', nextTrack);
      navigator.mediaSession.setActionHandler('seekto', (d) => {
        if (typeof d.seekTime === 'number') audioEl.currentTime = d.seekTime;
      });
    } catch {}
  }

  // ---------- fullscreen ----------
  function openFullscreen() {
    fs.classList.add('on');
    document.body.style.overflow = 'hidden';
  }
  function closeFullscreen() {
    fs.classList.remove('on');
    document.body.style.overflow = '';
  }

  // ---------- events do áudio ----------
  audioEl.addEventListener('play', () => {
    miniToggle.textContent = '⏸';
    fsToggle.textContent = '⏸';
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
  });
  audioEl.addEventListener('pause', () => {
    miniToggle.textContent = '▶';
    fsToggle.textContent = '▶';
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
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
      try {
        navigator.mediaSession.setPositionState({
          duration: audioEl.duration,
          position: audioEl.currentTime,
          playbackRate: 1,
        });
      } catch {}
    }
  });
  audioEl.addEventListener('loadedmetadata', () => {
    fsTimeTotal.textContent = fmt(audioEl.duration);
  });
  audioEl.addEventListener('ended', () => {
    if (repeat === 'one') {
      audioEl.currentTime = 0;
      audioEl.play();
    } else {
      nextTrack();
    }
  });
  audioEl.addEventListener('error', () => {
    toast('Erro ao tocar, pulando…');
    setTimeout(nextTrack, 900);
  });

  // ---------- seek nas barras ----------
  function seekFromEvent(bar, e) {
    if (!audioEl.duration) return;
    const r = bar.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    const pct = Math.max(0, Math.min(1, x / r.width));
    audioEl.currentTime = pct * audioEl.duration;
  }
  miniBar.addEventListener('click', (e) => seekFromEvent(miniBar, e));
  fsBar.addEventListener('click', (e) => seekFromEvent(fsBar, e));

  // ---------- playlists: modal add-to-playlist ----------
  function openAddToPlaylist(item) {
    addModalTargetId = item.id;
    if (!playlists.length) {
      addToPlaylistList.innerHTML = `
        <div style="text-align:center;padding:16px 0;color:var(--text-dim);font-size:14px">
          Nenhuma playlist ainda.
        </div>`;
    } else {
      addToPlaylistList.innerHTML = '';
      playlists.forEach((pl) => {
        const el = document.createElement('button');
        el.className = 'atp-item';
        el.type = 'button';
        el.innerHTML = `
          <span style="font-size:20px">🎵</span>
          <span class="atp-name">${esc(pl.name)}</span>
          <span>${pl.items.length}</span>
        `;
        el.addEventListener('click', () => {
          if (!pl.items.includes(item.id)) {
            pl.items.push(item.id);
            savePl();
            toast(`Adicionada a "${pl.name}"`);
          } else {
            toast('Já está nessa playlist');
          }
          closeModal(modalAddPl);
        });
        addToPlaylistList.appendChild(el);
      });
    }
    openModal(modalAddPl);
  }

  // ---------- modais ----------
  function openModal(el) { el.classList.add('on'); }
  function closeModal(el) { el.classList.remove('on'); }

  // ---------- tabs ----------
  function switchTab(name) {
    tab = name;
    document.querySelectorAll('.tab').forEach((t) => {
      const isActive = t.dataset.tab === name;
      t.classList.toggle('active', isActive);
      t.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    viewLibrary.style.display = name === 'library' ? '' : 'none';
    viewPlaylists.style.display = name === 'playlists' ? '' : 'none';
    if (name === 'playlists') {
      closePlaylist();
      renderPlaylists();
    } else {
      renderList();
    }
  }

  // ---------- botões ----------
  addBtn.addEventListener('click', addFromLinks);
  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      addFromLinks();
    }
  });

  // mini player
  miniToggle.addEventListener('click', togglePlay);
  miniNext.addEventListener('click', nextTrack);
  mini.querySelector('.pl-meta').addEventListener('click', openFullscreen);
  miniCover.addEventListener('click', openFullscreen);

  // fullscreen
  fsToggle.addEventListener('click', togglePlay);
  fsNext.addEventListener('click', nextTrack);
  fsPrev.addEventListener('click', prevTrack);
  fsClose.addEventListener('click', closeFullscreen);
  fsShuffle.addEventListener('click', () => { shuffle = !shuffle; applyShuffleUI(); });
  fsRepeat.addEventListener('click', () => {
    repeat = repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off';
    applyRepeatUI();
  });

  // tabs
  tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (btn) switchTab(btn.dataset.tab);
  });
  playlistBackBtn.addEventListener('click', closePlaylist);

  // onboarding
  onboardingGo.addEventListener('click', () => {
    onboarding.classList.remove('on');
    save(K_ONB, '1');
  });

  // settings
  settingsOpen.addEventListener('click', () => openModal(settings));
  settingsClose.addEventListener('click', () => closeModal(settings));
  settings.addEventListener('click', (e) => { if (e.target === settings) closeModal(settings); });
  document.querySelectorAll('.theme-btn').forEach((b) => {
    b.addEventListener('click', () => applyTheme(b.dataset.theme));
  });
  replayOnb.addEventListener('click', () => {
    closeModal(settings);
    onboarding.classList.add('on');
  });
  clearAll.addEventListener('click', () => {
    if (!confirm('Apagar todas as músicas da biblioteca? Essa ação não pode ser desfeita.')) return;
    library = [];
    currentId = null;
    currentCtx = 'library';
    audioEl.pause();
    audioEl.src = '';
    mini.classList.remove('on');
    closeFullscreen();
    saveLib();
    renderList();
    toast('Biblioteca apagada');
    closeModal(settings);
  });

  // criar playlist
  newPlaylistBtn.addEventListener('click', () => {
    playlistNameInput.value = '';
    openModal(modalPlaylist);
    setTimeout(() => playlistNameInput.focus(), 120);
  });
  modalPlaylistClose.addEventListener('click', () => closeModal(modalPlaylist));
  modalPlaylist.addEventListener('click', (e) => { if (e.target === modalPlaylist) closeModal(modalPlaylist); });
  playlistCreateBtn.addEventListener('click', () => {
    const name = playlistNameInput.value.trim();
    if (!name) { toast('Digite um nome'); return; }
    playlists.push({ id: uid(), name, items: [] });
    savePl();
    closeModal(modalPlaylist);
    toast(`Playlist "${name}" criada`);
    if (tab === 'playlists') renderPlaylists();
  });
  playlistNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') playlistCreateBtn.click();
  });

  // modal add-to-playlist
  modalAddPlClose.addEventListener('click', () => closeModal(modalAddPl));
  modalAddPl.addEventListener('click', (e) => { if (e.target === modalAddPl) closeModal(modalAddPl); });
  addToPlaylistNew.addEventListener('click', () => {
    closeModal(modalAddPl);
    playlistNameInput.value = '';
    openModal(modalPlaylist);
  });

  // ---------- PWA ----------
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // ---------- init ----------
  loadTheme();
  applyShuffleUI();
  applyRepeatUI();
  renderList();
  renderPlaylists();

  let onboarded = false;
  try { onboarded = localStorage.getItem(K_ONB) === '1'; } catch {}
  if (!onboarded) onboarding.classList.add('on');
})();
