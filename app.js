// TikMusic — player de áudio do TikTok com playlists, shuffle, repeat e import em massa
(function () {
  'use strict';

  const STORAGE_LIB = 'tikmusic:library:v3';
  const STORAGE_PL = 'tikmusic:playlists:v1';
  const STORAGE_ONB = 'tikmusic:onboarding:v1';
  const STORAGE_THEME = 'tikmusic:theme:v1';
  const STORAGE_SHUFFLE = 'tikmusic:shuffle:v1';
  const STORAGE_REPEAT = 'tikmusic:repeat:v1';

  const $ = (id) => document.getElementById(id);

  // elementos
  const urlInput = $('url-input');
  const addBtn = $('add-btn');
  const listEl = $('list');
  const libTitle = $('lib-title');
  const audioEl = $('audio');

  const player = $('player');
  const plCover = $('pl-cover');
  const plTitle = $('pl-title');
  const plArtist = $('pl-artist');
  const plProgress = $('pl-progress');
  const plBar = $('pl-bar');
  const plToggle = $('pl-toggle');
  const plPrev = $('pl-prev');
  const plNext = $('pl-next');
  const plClose = $('pl-close');
  const plShuffle = $('pl-shuffle');
  const plRepeat = $('pl-repeat');

  const onboarding = $('onboarding');
  const onboardingGo = $('onboarding-go');
  const settings = $('settings');
  const settingsOpen = $('settings-open');
  const settingsClose = $('settings-close');
  const replayOnb = $('replay-onboarding');
  const clearAll = $('clear-all');

  const tabs = $('tabs');
  const viewLibrary = $('view-library');
  const viewPlaylists = $('view-playlists');
  const playlistsList = $('playlists-list');
  const playlistDetail = $('playlist-detail');
  const playlistDetailTitle = $('playlist-detail-title');
  const playlistDetailList = $('playlist-detail-list');
  const playlistBackBtn = $('playlist-back-btn');

  const newPlaylistBtn = $('new-playlist-btn');
  const modalPlaylist = $('modal-playlist');
  const modalPlaylistClose = $('modal-playlist-close');
  const playlistNameInput = $('playlist-name-input');
  const playlistCreateBtn = $('playlist-create-btn');

  const modalAddPl = $('modal-add-to-playlist');
  const modalAddPlClose = $('modal-addpl-close');
  const addToPlaylistList = $('add-to-playlist-list');
  const addToPlaylistNew = $('add-to-playlist-new');

  const toastEl = $('toast');

  // estado
  let library = load(STORAGE_LIB, []);
  let playlists = load(STORAGE_PL, []);
  let currentIndex = -1;
  let currentPlaylistContext = null; // id da playlist ou null se biblioteca
  let shuffle = load(STORAGE_SHUFFLE, false);
  let repeatMode = load(STORAGE_REPEAT, 'off'); // off | all | one
  let currentTab = 'library';
  let currentPlaylistId = null;
  let addModalTargetItem = null;
  let toastTimer = null;
  let playOrder = []; // fila quando shuffle ativo
  let playOrderPos = 0;
  let recentlyPlayed = [];

  // ---------- helpers ----------
  function load(k, def) {
    try { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : def; }
    catch { return def; }
  }
  function save(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
  }
  function saveLib() { save(STORAGE_LIB, library); }
  function savePl() { save(STORAGE_PL, playlists); }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function toast(msg, ms = 2500) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), ms);
  }

  // ---------- tema ----------
  function applyTheme(theme) {
    const t = theme || 'green';
    document.documentElement.setAttribute('data-theme', t);
    save(STORAGE_THEME, t);
    document.querySelectorAll('.theme-btn').forEach((b) => {
      b.classList.toggle('selected', b.dataset.theme === t);
    });
  }
  function loadTheme() {
    applyTheme(load(STORAGE_THEME, 'green'));
  }

  // ---------- shuffle / repeat ----------
  function applyShuffleUI() {
    plShuffle.classList.toggle('on', shuffle);
    plShuffle.classList.toggle('off', !shuffle);
    save(STORAGE_SHUFFLE, shuffle);
  }
  function applyRepeatUI() {
    plRepeat.classList.remove('off', 'on', 'repeat-one');
    if (repeatMode === 'off') plRepeat.classList.add('off');
    else if (repeatMode === 'all') plRepeat.classList.add('on');
    else if (repeatMode === 'one') { plRepeat.classList.add('on', 'repeat-one'); }
    save(STORAGE_REPEAT, repeatMode);
  }
  function cycleRepeat() {
    repeatMode = repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off';
    applyRepeatUI();
  }
  function toggleShuffle() {
    shuffle = !shuffle;
    applyShuffleUI();
  }

  // ---------- biblioteca ----------
  function getCurrentContextList() {
    if (currentPlaylistContext) {
      const pl = playlists.find((p) => p.id === currentPlaylistContext);
      if (pl) return pl.items.map((id) => library.find((v) => v.id === id)).filter(Boolean);
    }
    return library;
  }

  function renderList() {
    const list = getCurrentContextList();
    libTitle.textContent = list.length
      ? `Sua biblioteca (${list.length})`
      : 'Sua biblioteca';

    if (!list.length) {
      listEl.innerHTML = `
        <div class="empty">
          <div class="big">♫</div>
          <div class="hint">Nenhuma música ainda.<br>Cole o link de um TikTok no campo acima.</div>
        </div>`;
      return;
    }

    listEl.innerHTML = '';
    list.forEach((item, i) => {
      const card = document.createElement('div');
      card.className = 'card' + (currentIndex === i && !currentPlaylistContext ? ' active' : '');

      const cover = document.createElement('img');
      cover.className = 'cover';
      cover.alt = '';
      if (item.cover) cover.src = item.cover;

      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.innerHTML = `<b>${escapeHtml(item.title || 'Sem título')}</b><span>${escapeHtml(item.author || '@tiktok')}</span>`;

      const more = document.createElement('button');
      more.className = 'more';
      more.textContent = '⋮';
      more.addEventListener('click', (e) => {
        e.stopPropagation();
        openAddToPlaylist(item);
      });

      card.appendChild(cover);
      card.appendChild(meta);
      card.appendChild(more);
      card.addEventListener('click', () => playIndex(i, false));
      listEl.appendChild(card);
    });
  }

  // ---------- playlists ----------
  function renderPlaylists() {
    if (!playlists.length) {
      playlistsList.innerHTML = `
        <div class="empty">
          <div class="big">🎵</div>
          <div class="hint">Nenhuma playlist ainda.<br>Toque no + acima pra criar uma.</div>
        </div>`;
      return;
    }
    playlistsList.innerHTML = '';
    playlists.forEach((pl) => {
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `
        <div class="cover" style="display:grid;place-items:center;font-size:24px;">🎵</div>
        <div class="meta">
          <b>${escapeHtml(pl.name)}</b>
          <span>${pl.items.length} ${pl.items.length === 1 ? 'música' : 'músicas'}</span>
        </div>
      `;
      const del = document.createElement('button');
      del.className = 'del';
      del.style.background = 'none';
      del.style.border = 'none';
      del.style.color = 'var(--dim)';
      del.style.fontSize = '20px';
      del.style.padding = '10px';
      del.textContent = '✕';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        if (confirm(`Apagar playlist "${pl.name}"?`)) {
          playlists = playlists.filter((p) => p.id !== pl.id);
          savePl();
          renderPlaylists();
          toast('Playlist apagada');
        }
      });
      card.appendChild(del);
      card.addEventListener('click', () => openPlaylist(pl.id));
      playlistsList.appendChild(card);
    });
  }

  function openPlaylist(id) {
    const pl = playlists.find((p) => p.id === id);
    if (!pl) return;
    currentPlaylistId = id;
    playlistDetailTitle.textContent = pl.name;
    playlistsList.parentElement.style.display = 'none';
    playlistDetail.style.display = 'block';

    const items = pl.items.map((vid) => library.find((v) => v.id === vid)).filter(Boolean);
    if (!items.length) {
      playlistDetailList.innerHTML = `<div class="empty"><div class="hint">Playlist vazia.<br>Toque no ⋮ de uma música e escolha "Adicionar à playlist".</div></div>`;
      return;
    }
    playlistDetailList.innerHTML = '';
    items.forEach((item, i) => {
      const card = document.createElement('div');
      card.className = 'card';
      const cover = document.createElement('img');
      cover.className = 'cover'; cover.alt = '';
      if (item.cover) cover.src = item.cover;
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.innerHTML = `<b>${escapeHtml(item.title)}</b><span>${escapeHtml(item.author)}</span>`;
      const del = document.createElement('button');
      del.className = 'del';
      del.style.background = 'none'; del.style.border = 'none';
      del.style.color = 'var(--dim)'; del.style.fontSize = '20px'; del.style.padding = '10px';
      del.textContent = '✕';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        pl.items = pl.items.filter((vid) => vid !== item.id);
        savePl();
        openPlaylist(id);
      });
      card.appendChild(cover);
      card.appendChild(meta);
      card.appendChild(del);
      card.addEventListener('click', () => {
        // toca no contexto da playlist
        currentPlaylistContext = pl.id;
        playIndex(i, true);
      });
      playlistDetailList.appendChild(card);
    });
  }

  function closePlaylist() {
    currentPlaylistId = null;
    playlistDetail.style.display = 'none';
    playlistsList.parentElement.style.display = 'block';
  }

  // ---------- adicionar música ----------
  async function addFromUrls() {
    const raw = urlInput.value.trim();
    if (!raw) return;

    const urls = raw.split(/\s+/).map((u) => u.trim()).filter((u) => /tiktok\.com/i.test(u));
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
        const item = {
          id: uid(),
          url: urls[i],
          audioUrl: data.audioUrl,
          title: data.title || 'Sem título',
          author: data.author || '@tiktok',
          cover: data.cover || '',
        };
        library.unshift(item);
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

  // ---------- player ----------
  async function playIndex(i, fromPlaylist) {
    const list = getCurrentContextList();
    if (i < 0 || i >= list.length) return;
    currentIndex = i;
    const item = list[i];

    player.classList.add('on');
    plCover.src = item.cover || '';
    plTitle.textContent = item.title || 'Sem título';
    plArtist.textContent = item.author || '@tiktok';
    plToggle.textContent = '⏸';
    renderList();

    try {
      audioEl.src = item.audioUrl;
      audioEl.currentTime = 0;
      await audioEl.play();
      updateMediaSession(item);
      recentlyPlayed.push(item.id);
      if (recentlyPlayed.length > 50) recentlyPlayed.shift();
    } catch (err) {
      toast('Erro ao tocar: ' + err.message);
      plToggle.textContent = '▶';
    }
  }

  function togglePlay() {
    if (!audioEl.src) return;
    if (audioEl.paused) audioEl.play().catch((e) => toast('Erro: ' + e.message));
    else audioEl.pause();
  }

  function nextTrack() {
    const list = getCurrentContextList();
    if (!list.length) return;

    if (repeatMode === 'one') {
      audioEl.currentTime = 0;
      audioEl.play();
      return;
    }

    if (shuffle) {
      // escolhe uma música não-recente
      const pool = list.filter((v) => !recentlyPlayed.slice(-Math.min(5, list.length - 1)).includes(v.id));
      const pool2 = pool.length ? pool : list;
      const pick = pool2[Math.floor(Math.random() * pool2.length)];
      const idx = list.findIndex((v) => v.id === pick.id);
      if (idx >= 0) playIndex(idx, true);
      return;
    }

    const next = currentIndex + 1;
    if (next < list.length) playIndex(next, true);
    else if (repeatMode === 'all') playIndex(0, true);
    else {
      // fim da fila
      plToggle.textContent = '▶';
    }
  }

  function prevTrack() {
    const list = getCurrentContextList();
    if (!list.length) return;
    if (audioEl.currentTime > 3) {
      audioEl.currentTime = 0;
      return;
    }
    const prev = currentIndex - 1;
    if (prev >= 0) playIndex(prev, true);
    else playIndex(list.length - 1, true);
  }

  // ---------- media session ----------
  function updateMediaSession(item) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: item.title || 'Sem título',
        artist: item.author || '@tiktok',
        album: currentPlaylistContext
          ? (playlists.find((p) => p.id === currentPlaylistContext)?.name || 'TikMusic')
          : 'TikMusic',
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

  // ---------- eventos do áudio ----------
  audioEl.addEventListener('play', () => {
    plToggle.textContent = '⏸';
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
  });
  audioEl.addEventListener('pause', () => {
    plToggle.textContent = '▶';
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
  });
  audioEl.addEventListener('timeupdate', () => {
    if (audioEl.duration && isFinite(audioEl.duration)) {
      plProgress.style.width = ((audioEl.currentTime / audioEl.duration) * 100) + '%';
      if ('mediaSession' in navigator && navigator.mediaSession.setPositionState) {
        try {
          navigator.mediaSession.setPositionState({
            duration: audioEl.duration,
            position: audioEl.currentTime,
            playbackRate: 1,
          });
        } catch {}
      }
    }
  });
  audioEl.addEventListener('ended', () => {
    if (repeatMode === 'one') {
      audioEl.currentTime = 0;
      audioEl.play();
    } else {
      nextTrack();
    }
  });
  audioEl.addEventListener('error', () => {
    toast('Erro ao tocar, pulando…');
    setTimeout(nextTrack, 1000);
  });

  // ---------- playlist picker ----------
  function openAddToPlaylist(item) {
    addModalTargetItem = item;
    if (!playlists.length) {
      addToPlaylistList.innerHTML = `<div class="empty"><div class="hint">Nenhuma playlist ainda.<br>Crie uma abaixo.</div></div>`;
    } else {
      addToPlaylistList.innerHTML = '';
      playlists.forEach((pl) => {
        const div = document.createElement('div');
        div.className = 'pl-item';
        div.innerHTML = `<div class="ico">🎵</div><b>${escapeHtml(pl.name)}</b>`;
        div.addEventListener('click', () => {
          if (!pl.items.includes(item.id)) {
            pl.items.push(item.id);
            savePl();
            toast(`Adicionada a "${pl.name}"`);
          } else {
            toast('Já está na playlist');
          }
          closeModal(modalAddPl);
        });
        addToPlaylistList.appendChild(div);
      });
    }
    openModal(modalAddPl);
  }

  // ---------- modais ----------
  function openModal(el) { el.classList.add('on'); }
  function closeModal(el) { el.classList.remove('on'); }

  // ---------- tabs ----------
  function switchTab(name) {
    currentTab = name;
    document.querySelectorAll('.tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.tab === name);
    });
    viewLibrary.style.display = name === 'library' ? 'block' : 'none';
    viewPlaylists.style.display = name === 'playlists' ? 'block' : 'none';
    if (name === 'playlists') {
      closePlaylist();
      renderPlaylists();
    }
  }

  // ---------- botões ----------
  addBtn.addEventListener('click', addFromUrls);
  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addFromUrls();
  });
  plToggle.addEventListener('click', togglePlay);
  plNext.addEventListener('click', nextTrack);
  plPrev.addEventListener('click', prevTrack);
  plClose.addEventListener('click', () => {
    audioEl.pause();
    player.classList.remove('on');
    currentIndex = -1;
    currentPlaylistContext = null;
    renderList();
  });
  plShuffle.addEventListener('click', toggleShuffle);
  plRepeat.addEventListener('click', cycleRepeat);
  plBar.addEventListener('click', (e) => {
    if (!audioEl.duration) return;
    const rect = plBar.getBoundingClientRect();
    const pct = (e.clientX - rect.left) / rect.width;
    audioEl.currentTime = pct * audioEl.duration;
  });

  tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (btn) switchTab(btn.dataset.tab);
  });

  playlistBackBtn.addEventListener('click', closePlaylist);

  // ---------- onboarding ----------
  function showOnboarding() { onboarding.classList.add('on'); }
  function hideOnboarding() {
    onboarding.classList.remove('on');
    save(STORAGE_ONB, '1');
  }
  onboardingGo.addEventListener('click', hideOnboarding);

  // ---------- settings ----------
  settingsOpen.addEventListener('click', () => openModal(settings));
  settingsClose.addEventListener('click', () => closeModal(settings));
  settings.addEventListener('click', (e) => { if (e.target === settings) closeModal(settings); });
  document.querySelectorAll('.theme-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.theme));
  });
  replayOnb.addEventListener('click', () => {
    closeModal(settings);
    showOnboarding();
  });
  clearAll.addEventListener('click', () => {
    if (!confirm('Apagar todas as músicas da biblioteca?')) return;
    library = [];
    currentIndex = -1;
    currentPlaylistContext = null;
    audioEl.pause(); audioEl.src = '';
    player.classList.remove('on');
    saveLib();
    renderList();
    toast('Biblioteca apagada');
    closeModal(settings);
  });

  // ---------- nova playlist ----------
  newPlaylistBtn.addEventListener('click', () => {
    playlistNameInput.value = '';
    openModal(modalPlaylist);
    setTimeout(() => playlistNameInput.focus(), 100);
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
    if (currentTab === 'playlists') renderPlaylists();
  });
  playlistNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') playlistCreateBtn.click();
  });

  // ---------- modal add-to-playlist ----------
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
  try { onboarded = localStorage.getItem(STORAGE_ONB) === '1'; } catch {}
  if (!onboarded) showOnboarding();

})();
