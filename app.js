// TikMusic — player de áudio do TikTok, PWA, background com Media Session
(function () {
  'use strict';

  const STORAGE_KEY = 'tikmusic:library:v1';
  const $ = (id) => document.getElementById(id);

  const urlInput = $('url-input');
  const addBtn = $('add-btn');
  const listEl = $('list');
  const countBadge = $('count-badge');
  const audioEl = $('audio');

  const player = $('player');
  const plCover = $('pl-cover');
  const plTitle = $('pl-title');
  const plArtist = $('pl-artist');
  const plProgress = $('pl-progress');
  const plToggle = $('pl-toggle');
  const plPrev = $('pl-prev');
  const plNext = $('pl-next');
  const plClose = $('pl-close');
  const toastEl = $('toast');

  let library = load();
  let currentIndex = -1;
  let currentAudioUrl = null;
  let toastTimer = null;

  // ---------- storage ----------
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(library)); } catch {}
  }

  // ---------- toast ----------
  function toast(msg, ms = 2500) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), ms);
  }

  // ---------- render biblioteca ----------
  function renderList() {
    countBadge.textContent = `${library.length} ${library.length === 1 ? 'música' : 'músicas'}`;
    if (!library.length) {
      listEl.innerHTML = '<div class="empty">Nenhuma música ainda. Cole um link do TikTok acima.</div>';
      return;
    }
    listEl.innerHTML = '';
    library.forEach((item, i) => {
      const card = document.createElement('div');
      card.className = 'card' + (i === currentIndex ? ' active' : '');
      card.dataset.index = i;

      const cover = document.createElement('img');
      cover.className = 'cover';
      cover.alt = '';
      if (item.cover) cover.src = item.cover;

      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.innerHTML = `<b>${escapeHtml(item.title || 'Sem título')}</b><span>${escapeHtml(item.author || '@tiktok')}</span>`;

      const del = document.createElement('button');
      del.className = 'del';
      del.textContent = '✕';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        removeItem(i);
      });

      card.appendChild(cover);
      card.appendChild(meta);
      card.appendChild(del);
      card.addEventListener('click', () => playIndex(i));
      listEl.appendChild(card);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ---------- adicionar ----------
  async function addFromUrl() {
    const url = urlInput.value.trim();
    if (!url) return;
    if (!/tiktok\.com/i.test(url)) {
      toast('Cola um link do TikTok');
      return;
    }

    addBtn.disabled = true;
    addBtn.textContent = '…';

    try {
      const res = await fetch(`/api/extract?url=${encodeURIComponent(url)}`);
      const data = await res.json();
      if (!res.ok || !data.audioUrl) {
        throw new Error(data.error || 'Falha ao extrair');
      }

      const item = {
        id: Date.now().toString(36),
        url,
        audioUrl: data.audioUrl,
        title: data.title || 'Sem título',
        author: data.author || '@tiktok',
        cover: data.cover || '',
      };
      library.unshift(item);
      save();
      urlInput.value = '';
      renderList();
      toast('Adicionado à biblioteca');
    } catch (err) {
      toast('Erro: ' + err.message);
    } finally {
      addBtn.disabled = false;
      addBtn.textContent = '+';
    }
  }

  // ---------- tocar ----------
  async function playIndex(i) {
    if (i < 0 || i >= library.length) return;
    currentIndex = i;
    const item = library[i];

    // Atualiza UI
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
    } catch (err) {
      toast('Erro ao tocar: ' + err.message);
      plToggle.textContent = '▶';
    }
  }

  function togglePlay() {
    if (!audioEl.src) return;
    if (audioEl.paused) {
      audioEl.play().catch((e) => toast('Erro: ' + e.message));
    } else {
      audioEl.pause();
    }
  }

  function nextTrack() {
    if (!library.length) return;
    const next = (currentIndex + 1) % library.length;
    playIndex(next);
  }

  function prevTrack() {
    if (!library.length) return;
    const prev = (currentIndex - 1 + library.length) % library.length;
    playIndex(prev);
  }

  function removeItem(i) {
    if (i === currentIndex) {
      audioEl.pause();
      audioEl.src = '';
      player.classList.remove('on');
      currentIndex = -1;
    } else if (i < currentIndex) {
      currentIndex--;
    }
    library.splice(i, 1);
    save();
    renderList();
    toast('Removido');
  }

  // ---------- media session ----------
  function updateMediaSession(item) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: item.title || 'Sem título',
        artist: item.author || '@tiktok',
        album: 'TikMusic',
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
      const pct = (audioEl.currentTime / audioEl.duration) * 100;
      plProgress.style.width = pct + '%';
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
  audioEl.addEventListener('ended', nextTrack);
  audioEl.addEventListener('error', () => {
    toast('Erro ao tocar, pulando…');
    setTimeout(nextTrack, 1000);
  });

  // ---------- botões ----------
  addBtn.addEventListener('click', addFromUrl);
  urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addFromUrl(); });
  plToggle.addEventListener('click', togglePlay);
  plNext.addEventListener('click', nextTrack);
  plPrev.addEventListener('click', prevTrack);
  plClose.addEventListener('click', () => {
    audioEl.pause();
    player.classList.remove('on');
    currentIndex = -1;
    renderList();
  });

  // ---------- PWA: registro do service worker ----------
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // ---------- init ----------
  renderList();
})();
