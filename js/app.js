/* ============================================================
 * 漫库小站 · 交互层 app.js
 * 纯 vanilla JS（ES2017+），无外部依赖。
 *
 * 职责：
 *  1. hash 路由与四页切换；
 *  2. 项目 / 杂谈 / 音乐 / 分类 / 标签 / 社交 / 统计渲染；
 *  3. 单 audio 双播放器、进度拖动、音量记忆、循环；
 *  4. 设置弹窗（资料、背景、主题、歌单、GitHub）；
 *  5. 上传弹窗（项目发布/编辑/删除、杂谈发布）＋轻量 Markdown 渲染；
 *  6. 搜索、主题、背景、toast、Esc / 遮罩关闭。
 * ============================================================ */
(function () {
  'use strict';

  var MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2MB
  var MAX_AVATAR_BYTES = 400 * 1024;     // 头像同步到仓库前压到 400KB 内
  var MAX_BG_BYTES = 900 * 1024;         // 背景图压到 900KB 内
  var DEFAULT_ACCENT = '#ff3d7f';
  var DEFAULT_BG_IMAGE = 'assets/bg.svg';

  var State = {
    route: 'projects',
    detailId: null,
    search: '',
    editMode: false,
    currentTrack: 0,
    neteaseKey: '',
    netease: { loading: false, error: '', list: [], key: '' },
    lyrics: [],
    lyricTrack: '',
    lyricIndex: -1,
    autoplayDone: false,
    autoplayArmed: false,
    avatarData: null,
    bgData: null,
    iconData: null,
    editingProjectId: null,
    busy: false,
    toastTimer: null
  };

  var els = {};
  var audio = null;

  var IDS = [
    'bg', 'brandAvatar', 'brandName', 'settingsBtn', 'uploadBtn', 'themeBtn', 'adminBtn',
    'profileAvatar', 'profileName', 'profileBio', 'socials', 'stats',
    'categories', 'tags', 'searchInput', 'pageProjects', 'projectCount',
    'editProjectsBtn', 'projectGrid', 'githubMore', 'pageTalks', 'talkCount',
    'newTalkBtn', 'talkList', 'pageMusic', 'bigCover', 'bigTitle', 'bigArtist',
    'bigBar', 'bigFill', 'bigPrev', 'bigPlay', 'bigNext', 'trackList',
    'pagePost', 'postDetail', 'footerSocial', 'footerText',
    'miniPlayer', 'miniCover', 'miniTitle', 'miniArtist', 'miniBar', 'miniFill',
    'miniPrev', 'miniPlay', 'miniNext', 'miniProgress', 'audio',
    'sideMusic', 'neteaseBox', 'neteaseFrame', 'neteaseNote',
    'lyricsBox', 'lyricsList', 'lyricsSource', 'setAutoplay',
    'settingsModal', 'setName', 'setBio', 'setAvatarFile', 'setAvatarPreview',
    'setBgType', 'setBgImageFile', 'setBgGradient', 'setBgColor', 'setBgOverlay',
    'setBgOverlayVal', 'setAccent', 'setTheme', 'setMusicList',
    'addMusicTitle', 'addMusicArtist', 'addMusicUrl', 'addMusicBtn',
    'setNeteaseType', 'setNeteaseId',
    'setGhToken', 'setGhOwner', 'setGhRepo', 'setGhBranch',
    'ghTestBtn', 'ghStatus', 'settingsSave', 'settingsClose', 'settingsReset', 'ghLogout',
    'loginModal', 'loginToken', 'loginStatus', 'loginSubmit',
    'uploadModal', 'tabProject', 'tabPost', 'uploadProjectPane', 'uploadPostPane',
    'pTitle', 'pTag', 'pDesc', 'pUrl', 'pIconFile', 'pHighlights',
    'publishProject', 'qTitle', 'qDate', 'qTags', 'qSummary', 'qBody',
    'publishPost', 'publishHint', 'toast'
  ];

  /* ============================================================
   * 基础工具
   * ============================================================ */

  function $(id) {
    return document.getElementById(id);
  }

  function cacheEls() {
    IDS.forEach(function (id) {
      els[id] = $(id);
    });
    audio = els.audio;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function escapeHtml(text) {
    return String(text == null ? '' : text).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function todayString() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function normalizeUrl(raw) {
    var value = String(raw == null ? '' : raw).trim();
    if (!value) return '';
    var scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value);
    if (scheme) {
      var protocol = scheme[1].toLowerCase();
      if (protocol === 'javascript' || protocol === 'data' || protocol === 'vbscript') return '';
      return value;
    }
    if (/^\/\//.test(value)) return 'https:' + value;
    if (/^(\/|#|\.)/.test(value)) return value;
    return 'https://' + value;
  }

  function extractNeteaseId(raw) {
    var value = String(raw == null ? '' : raw).trim();
    if (!value) return '';
    // 分享链接里的 ?id=123 / &id=123 优先，其次纯数字、/song/123 路径
    var match = /[?&]id=(\d+)/i.exec(value);
    if (match) return match[1];
    match = /^\d+$/.exec(value);
    if (match) return match[0];
    match = /\/(?:song|playlist)\/(\d+)/i.exec(value);
    if (match) return match[1];
    match = /(\d{3,})/.exec(value);
    return match ? match[1] : '';
  }

  function splitList(value) {
    return String(value || '')
      .split(/[,，、]/)
      .map(function (item) { return item.trim(); })
      .filter(Boolean);
  }

  function stripMarkdown(markdown) {
    return String(markdown || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#>*_`\[\]()!-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function toast(message, type) {
    if (!els.toast) return;
    els.toast.textContent = String(message || '');
    els.toast.className = 'toast show' + (type ? ' ' + type : '');
    if (State.toastTimer) clearTimeout(State.toastTimer);
    State.toastTimer = setTimeout(function () {
      els.toast.className = 'toast' + (type ? ' ' + type : '');
    }, 3000);
  }

  function emptyState(text, hint) {
    var box = document.createElement('div');
    box.className = 'empty-state';
    var p = document.createElement('p');
    p.textContent = text;
    box.appendChild(p);
    if (hint) {
      var span = document.createElement('span');
      span.textContent = hint;
      box.appendChild(span);
    }
    return box;
  }

  function safeImageEl(src, alt) {
    var img = document.createElement('img');
    img.alt = alt || '';
    img.loading = 'lazy';
    img.onerror = function () {
      this.onerror = null;
      this.style.display = 'none';
    };
    img.src = src;
    return img;
  }

  function setAvatar(img, src) {
    if (!img) return;
    if (!src) {
      img.style.visibility = 'hidden';
      return;
    }
    img.style.visibility = '';
    img.onerror = function () {
      this.onerror = null;
      this.style.visibility = 'hidden';
    };
    img.src = src;
  }

  function isImageValue(value) {
    return /^(data:image\/|https?:\/\/|\/|assets\/|\.\/)/i.test(String(value || ''));
  }

  /* ============================================================
   * 弹窗
   * ============================================================ */

  function openModal(modal) {
    if (!modal) return;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    if (!document.querySelector('.modal.open')) {
      document.body.classList.remove('modal-open');
    }
  }

  function closeAllModals() {
    closeModal(els.settingsModal);
    closeModal(els.uploadModal);
  }

  function isModalOpen(modal) {
    return !!(modal && modal.classList.contains('open'));
  }

  /* ============================================================
   * 图片上传：>2MB 压缩，压不动则拒绝
   * ============================================================ */

  function readFileAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(reader.error || new Error('读取失败')); };
      reader.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('图片解析失败')); };
      img.src = src;
    });
  }

  function dataUrlBytes(dataUrl) {
    var base = String(dataUrl || '').split(',')[1] || '';
    return Math.floor((base.length * 3) / 4);
  }

  function fileToDataURL(file, maxBytes) {
    if (!file) return Promise.resolve(null);
    if (!/^image\//.test(file.type)) {
      toast('请选择图片文件');
      return Promise.resolve(null);
    }
    if (file.size <= maxBytes) {
      return readFileAsDataURL(file).catch(function () {
        toast('图片读取失败，请重试');
        return null;
      });
    }
    return readFileAsDataURL(file).then(function (original) {
      return loadImage(original).then(function (img) {
        var canvas = document.createElement('canvas');
        var scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        var quality = 0.85;
        var output = canvas.toDataURL('image/jpeg', quality);
        while (dataUrlBytes(output) > maxBytes && quality > 0.4) {
          quality -= 0.1;
          output = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrlBytes(output) > maxBytes) {
          toast('图片压缩后仍超过 2MB，请换一张更小的图片');
          return null;
        }
        return output;
      });
    }).catch(function () {
      toast('图片处理失败，请换一张图片');
      return null;
    });
  }

  /* ============================================================
   * 主题 / 背景 / 目录
   * ============================================================ */

  function applyTheme(theme) {
    var next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      var background = (Store.site && Store.site.background) || {};
      meta.setAttribute('content', next === 'dark' ? '#141318' : (background.color || '#ece9e4'));
    }
  }

  function applyAccent(accent) {
    document.documentElement.style.setProperty('--accent', accent || DEFAULT_ACCENT);
  }

  function applyBackground() {
    var conf = (Store.site && Store.site.background) || {};
    var bg = els.bg;
    if (!bg) return;
    var imageEl = bg.querySelector('.bg-image');
    var gradientEl = bg.querySelector('.bg-gradient');
    var type = conf.type || 'image';
    var overlay = typeof conf.overlay === 'number' ? conf.overlay : 0.15;

    if (imageEl) {
      imageEl.style.backgroundImage =
        type === 'image' && conf.image
          ? 'url("' + String(conf.image).replace(/"/g, '%22') + '")'
          : 'none';
    }
    if (gradientEl) {
      gradientEl.style.background =
        type === 'gradient' && conf.gradient ? conf.gradient : 'none';
    }
    bg.style.backgroundColor = conf.color || '';
    document.documentElement.style.setProperty('--bg-overlay', String(clamp(overlay, 0, 1)));
    document.documentElement.style.setProperty('--bg-blur', (Number(conf.blur) || 0) + 'px');
  }

  function neteaseConfig() {
    var music = (Store.site && Store.site.music) || {};
    var conf = music.netease || {};
    var type = conf.type === 'song' || conf.type === 'playlist' ? conf.type : '';
    var id = extractNeteaseId(conf.id);
    if (!type || !id) return null;
    return { type: type, id: id };
  }

  function isNeteaseEnabled() {
    return !!neteaseConfig();
  }

  function neteaseApi(type, id) {
    return 'https://api.injahow.cn/meting/?server=netease&type=' + type + '&id=' + encodeURIComponent(id);
  }

  function neteaseOpenUrl(conf) {
    if (!conf) return 'https://music.163.com/';
    return 'https://music.163.com/' + (conf.type === 'playlist' ? 'playlist' : 'song') + '?id=' + conf.id;
  }

  function wantsAutoplay() {
    var music = (Store.site && Store.site.music) || {};
    return music.autoplay !== false;
  }

  function armAutoplay() {
    if (State.autoplayArmed) return;
    State.autoplayArmed = true;
    var start = function () {
      document.removeEventListener('pointerdown', start, true);
      document.removeEventListener('keydown', start, true);
      if (audio && audio.paused && getPlaylist().length) {
        State.autoplayDone = true;
        playAudio();
      }
    };
    document.addEventListener('pointerdown', start, true);
    document.addEventListener('keydown', start, true);
  }

  function attemptAutoplay() {
    if (State.autoplayDone || !wantsAutoplay()) return;
    if (!getPlaylist().length) return;
    State.autoplayDone = true;
    var result = playAudio();
    if (result && typeof result.catch === 'function') {
      result.catch(function (err) {
        if (err && err.name === 'NotAllowedError') armAutoplay();
      });
    }
  }

  function parseLrc(text) {
    var out = [];
    var stamp = /\[(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var times = [];
      var body = line.replace(stamp, function (_, mm, ss, frac) {
        var extra = frac ? Number('0.' + frac) : 0;
        times.push(parseInt(mm, 10) * 60 + parseInt(ss, 10) + extra);
        return '';
      });
      var content = body.trim();
      if (!times.length || !content) return;
      times.forEach(function (time) {
        out.push({ time: time, text: content });
      });
    });
    out.sort(function (a, b) { return a.time - b.time; });
    return out;
  }

  function renderLyrics(lines) {
    State.lyrics = lines || [];
    State.lyricIndex = -1;
    if (els.lyricsList) {
      els.lyricsList.innerHTML = '';
      State.lyrics.forEach(function (line) {
        var div = document.createElement('div');
        div.className = 'lyric-line';
        div.textContent = line.text;
        els.lyricsList.appendChild(div);
      });
    }
    if (els.lyricsBox) els.lyricsBox.hidden = !State.lyrics.length;
    if (els.lyricsSource) els.lyricsSource.textContent = '';
  }

  function loadLyrics(track) {
    var url = track && track.lrc ? String(track.lrc) : '';
    var key = (track && (track.src || track.title)) || '';
    if (!url) {
      State.lyricTrack = '';
      renderLyrics([]);
      return;
    }
    if (State.lyricTrack === key) return;
    State.lyricTrack = key;
    State.lyrics = [];
    State.lyricIndex = -1;
    if (els.lyricsBox) els.lyricsBox.hidden = false;
    if (els.lyricsList) els.lyricsList.innerHTML = '<div class="lyric-line">正在加载歌词…</div>';
    if (els.lyricsSource) els.lyricsSource.textContent = track.title || '';
    fetch(url, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) {
        if (State.lyricTrack !== key) return;
        var lines = parseLrc(text);
        renderLyrics(lines);
        if (els.lyricsSource) els.lyricsSource.textContent = track.title || '';
        refreshNeteaseNote();
        syncLyrics();
      })
      .catch(function () {
        if (State.lyricTrack !== key) return;
        renderLyrics([]);
        if (els.lyricsBox) els.lyricsBox.hidden = true;
      });
  }

  function syncLyrics() {
    if (!State.lyrics.length || !els.lyricsList || !audio) return;
    var now = audio.currentTime || 0;
    var index = -1;
    for (var i = 0; i < State.lyrics.length; i += 1) {
      if (State.lyrics[i].time <= now) index = i;
      else break;
    }
    if (index === State.lyricIndex) return;
    State.lyricIndex = index;
    var lines = els.lyricsList.querySelectorAll('.lyric-line');
    Array.prototype.forEach.call(lines, function (line, i) {
      line.classList.toggle('active', i === index);
    });
    var active = lines[index];
    if (active) {
      var target = active.offsetTop - els.lyricsList.clientHeight / 2 + active.offsetHeight / 2;
      els.lyricsList.scrollTop = Math.max(0, target);
    }
  }

  async function loadNetease(force) {
    var conf = neteaseConfig();
    var key = conf ? conf.type + ':' + conf.id : '';
    if (!force && State.neteaseKey === key) return;
    State.neteaseKey = key;
    if (!conf) {
      State.netease = { loading: false, error: '', list: [], key: '' };
      renderMusic();
      updatePlayerUI();
      return;
    }
    State.netease = { loading: true, error: '', list: [], key: key };
    if (audio && !audio.paused) audio.pause();
    renderMusic();
    updatePlayerUI();
    refreshNeteaseNote();
    try {
      var res = await fetch(neteaseApi(conf.type === 'song' ? 'song' : 'playlist', conf.id), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var data = await res.json();
      var items = (Array.isArray(data) ? data : [data]).filter(function (item) {
        return item && item.url;
      }).slice(0, 200);
      if (!items.length) throw new Error('没有可播放的歌曲');
      if (State.neteaseKey !== key) return;
      State.netease.list = items.map(function (item) {
        return {
          title: item.name || '未命名',
          artist: item.artist || '未知歌手',
          cover: item.pic || '',
          src: item.url,
          lrc: item.lrc || '',
          netease: true
        };
      });
      State.netease.loading = false;
      if (State.currentTrack >= State.netease.list.length) State.currentTrack = 0;
      renderMusic();
      updatePlayerUI();
      refreshNeteaseNote();
      attemptAutoplay();
    } catch (err) {
      if (State.neteaseKey !== key) return;
      State.netease.loading = false;
      State.netease.error = (err && err.message) || '加载失败';
      renderMusic();
      updatePlayerUI();
      refreshNeteaseNote();
      attemptAutoplay();
    }
  }

  function refreshNeteaseNote() {
    if (!els.neteaseNote) return;
    var conf = neteaseConfig();
    els.neteaseNote.className = 'netease-note';
    if (!conf) {
      els.neteaseNote.textContent = '';
      return;
    }
    if (State.netease.loading) {
      els.neteaseNote.textContent = '♪ 正在载入网易云…';
      return;
    }
    if (State.netease.error) {
      els.neteaseNote.className = 'netease-note error';
      els.neteaseNote.innerHTML = '网易云加载失败：' + escapeHtml(State.netease.error) +
        ' · <a href="' + neteaseOpenUrl(conf) + '" target="_blank" rel="noopener">在网易云打开</a>';
      return;
    }
    els.neteaseNote.innerHTML = '♪ 网易云模式 · 共 ' + State.netease.list.length + ' 首' +
      (State.lyrics.length ? ' · 歌词 ' + State.lyrics.length + ' 行' : '') + ' · ' +
      '<a href="' + neteaseOpenUrl(conf) + '" target="_blank" rel="noopener">在网易云打开</a>';
  }

  function applyNetease() {
    var conf = neteaseConfig();
    var enabled = !!conf;
    if (document.body) document.body.classList.toggle('netease-on', enabled);
    if (els.neteaseBox) els.neteaseBox.hidden = true;
    if (els.miniPlayer) els.miniPlayer.hidden = false;
    refreshNeteaseNote();
    if (enabled) loadNetease();
    else if (State.netease.list.length) {
      State.netease.list = [];
      renderMusic();
      refreshNeteaseNote();
    }
  }

  function applyVisuals() {
    var site = (Store.site && Store.site.site) || {};
    applyTheme(site.theme);
    applyAccent(site.accent);
    applyBackground();
    applyNetease();
  }

  /* ============================================================
   * 渲染：身份、社交、统计、分类、标签
   * ============================================================ */

  function socialGlyph(icon, label) {
    var map = {
      github: 'GH', mail: '✉', email: '✉', rss: 'RSS', twitter: 'X',
      x: 'X', bilibili: 'B', zhihu: '知', link: '↗'
    };
    var key = String(icon || '').toLowerCase();
    if (map[key]) return map[key];
    var text = String(label || '').trim();
    return text ? text.slice(0, 2) : '↗';
  }

  function renderSocials(container, socials) {
    if (!container) return;
    container.innerHTML = '';
    (socials || []).forEach(function (social) {
      if (!social || !social.url) return;
      var href = normalizeUrl(social.url);
      if (!href) return;
      var link = document.createElement('a');
      link.className = 'social-btn';
      link.href = href;
      link.title = social.label || social.icon || '链接';
      link.setAttribute('aria-label', link.title);
      if (!/^mailto:/i.test(href)) {
        link.target = '_blank';
        link.rel = 'noopener';
      }
      link.textContent = socialGlyph(social.icon, social.label);
      container.appendChild(link);
    });
  }

  function renderIdentity() {
    var site = (Store.site && Store.site.site) || {};
    var profile = (Store.site && Store.site.profile) || {};
    var name = profile.name || site.title || '厨神根';

    if (els.brandName) els.brandName.textContent = name;
    if (els.profileName) els.profileName.textContent = name;
    if (els.profileBio) els.profileBio.textContent = profile.bio || site.description || '';
    setAvatar(els.brandAvatar, profile.avatar || 'assets/avatar.png');
    setAvatar(els.profileAvatar, profile.avatar || 'assets/avatar.png');

    renderSocials(els.socials, profile.socials);
    renderSocials(els.footerSocial, profile.socials);

    if (els.footerText) {
      els.footerText.textContent = site.footer || ('© ' + new Date().getFullYear() + ' ' + name);
    }
    if (els.githubMore) {
      els.githubMore.href = normalizeUrl(site.github) || 'https://github.com/bilibilicsg';
    }
    document.title = site.title || (name + '的小站');
  }

  function renderStats() {
    var stats = (Store.site && Store.site.stats) || {};
    if (!els.stats) return;
    els.stats.innerHTML = '';
    [
      { label: '访问量', value: stats.visits },
      { label: '访客数', value: stats.visitors }
    ].forEach(function (item) {
      var box = document.createElement('div');
      box.className = 'stat';
      var num = document.createElement('b');
      num.className = 'stat-num';
      num.textContent = item.value == null ? '0' : String(item.value);
      var label = document.createElement('span');
      label.className = 'stat-label';
      label.textContent = item.label;
      box.appendChild(num);
      box.appendChild(label);
      els.stats.appendChild(box);
    });
  }

  function computedCategories() {
    // 分类只取 site.categories（项目/杂谈/音乐等固定分类），
    // 不把每个项目的 tag 追加成分类，否则会和下方「标签」重复。
    var site = (Store.site && Store.site.categories) || [];
    var projects = Store.projects || [];

    return (site || []).filter(function (category) {
      return category && category.name;
    }).map(function (category) {
      var computed = projects.filter(function (project) {
        return project.tag === category.name;
      }).length;
      if (category.name === '项目') computed = projects.length;
      return {
        name: category.name,
        count: computed || category.count || 0
      };
    });
  }

  function renderCategories() {
    if (!els.categories) return;
    els.categories.innerHTML = '';
    var list = computedCategories();
    if (!list.length) {
      els.categories.appendChild(emptyState('还没有分类'));
      return;
    }
    list.forEach(function (category) {
      var row = document.createElement('div');
      row.className = 'cat-row';
      row.dataset.name = category.name;
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      var name = document.createElement('span');
      name.className = 'cat-name';
      name.textContent = category.name;
      var count = document.createElement('span');
      count.className = 'cat-count';
      count.textContent = String(category.count == null ? 0 : category.count);
      row.appendChild(name);
      row.appendChild(count);
      els.categories.appendChild(row);
    });
  }

  function allTags() {
    var tags = [];
    var seen = {};
    function push(tag) {
      var value = String(tag || '').trim();
      if (!value || seen[value]) return;
      seen[value] = true;
      tags.push(value);
    }
    ((Store.site && Store.site.tags) || []).forEach(push);
    (Store.projects || []).forEach(function (project) { push(project.tag); });
    (Store.posts || []).forEach(function (post) {
      (post.tags || []).forEach(push);
    });
    return tags.slice(0, 24);
  }

  function renderTags() {
    if (!els.tags) return;
    els.tags.innerHTML = '';
    var tags = allTags();
    if (!tags.length) {
      els.tags.appendChild(emptyState('还没有标签'));
      return;
    }
    tags.forEach(function (tag) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'tag-chip' + (State.search === tag ? ' active' : '');
      chip.dataset.tag = tag;
      chip.textContent = tag;
      els.tags.appendChild(chip);
    });
  }

  /* ============================================================
   * 渲染：项目
   * ============================================================ */

  function matchesSearch(text, query) {
    if (!query) return true;
    return String(text || '').toLowerCase().indexOf(query) >= 0;
  }

  function projectMatches(project, query) {
    if (!query) return true;
    var haystack = [
      project.title, project.tag, project.description,
      (project.highlights || []).join(' '), project.url
    ].join(' ').toLowerCase();
    return haystack.indexOf(query) >= 0;
  }

  function renderProjects() {
    if (!els.projectGrid) return;
    var query = State.search.trim().toLowerCase();
    var projects = (Store.projects || []).filter(function (project) {
      return projectMatches(project, query);
    });

    if (els.projectCount) els.projectCount.textContent = String((Store.projects || []).length);
    els.projectGrid.innerHTML = '';
    els.projectGrid.classList.toggle('editing', !!State.editMode);

    if (!projects.length) {
      els.projectGrid.appendChild(
        query
          ? emptyState('没有找到匹配的项目', '换个关键词试试，或清空搜索')
          : emptyState('还没有项目', '点右上角的上传按钮添加第一个项目')
      );
      return;
    }

    projects.forEach(function (project) {
      els.projectGrid.appendChild(buildProjectCard(project));
    });
  }

  function buildProjectCard(project) {
    var card = document.createElement('article');
    card.className = 'project-card';
    card.dataset.id = project.id;

    var top = document.createElement('div');
    top.className = 'project-top';

    var icon = document.createElement('div');
    icon.className = 'project-icon';
    var iconValue = project.icon || '';
    if (iconValue && isImageValue(iconValue)) {
      icon.appendChild(safeImageEl(iconValue, project.title || ''));
    } else {
      icon.textContent = iconValue || '▣';
    }

    var name = document.createElement('div');
    name.className = 'project-name';
    name.textContent = project.title || '未命名项目';

    var pill = document.createElement('span');
    pill.className = 'pill';
    pill.textContent = project.tag || '项目';

    top.appendChild(icon);
    top.appendChild(name);
    top.appendChild(pill);
    card.appendChild(top);

    var desc = document.createElement('p');
    desc.className = 'project-desc';
    desc.textContent = project.description || '';
    card.appendChild(desc);

    if (project.url) {
      var href = normalizeUrl(project.url);
      if (href) {
        var link = document.createElement('a');
        link.className = 'project-link';
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = '↗ Website';
        card.appendChild(link);
      }
    }

    var edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'project-edit';
    edit.dataset.id = project.id;
    edit.setAttribute('aria-label', '编辑项目 ' + (project.title || ''));
    edit.textContent = '编辑';
    card.appendChild(edit);

    return card;
  }

  /* ============================================================
   * 渲染：杂谈
   * ============================================================ */

  function postMatches(post, query) {
    if (!query) return true;
    var haystack = [
      post.title, post.summary, post.date, (post.tags || []).join(' ')
    ].join(' ').toLowerCase();
    return haystack.indexOf(query) >= 0;
  }

  function renderTalks() {
    if (!els.talkList) return;
    var query = State.search.trim().toLowerCase();
    var posts = (Store.posts || []).filter(function (post) {
      return postMatches(post, query);
    });

    if (els.talkCount) els.talkCount.textContent = String((Store.posts || []).length);
    els.talkList.innerHTML = '';

    if (!posts.length) {
      els.talkList.appendChild(
        query
          ? emptyState('没有找到匹配的杂谈', '换个关键词试试，或清空搜索')
          : emptyState('还没有杂谈', '点「＋ 写一篇」记录第一篇')
      );
      return;
    }

    posts.forEach(function (post) {
      var item = document.createElement('article');
      item.className = 'talk-item';
      item.dataset.id = post.id;

      var date = document.createElement('div');
      date.className = 'talk-date';
      date.textContent = post.date || '';

      var body = document.createElement('div');
      body.className = 'talk-body';

      var title = document.createElement('h3');
      title.className = 'talk-title';
      var link = document.createElement('a');
      link.href = '#/talks/' + encodeURIComponent(post.id);
      link.textContent = post.title || '未命名杂谈';
      title.appendChild(link);
      body.appendChild(title);

      var summary = document.createElement('p');
      summary.className = 'talk-summary';
      summary.textContent = post.summary || '';
      body.appendChild(summary);

      var tags = document.createElement('div');
      tags.className = 'talk-tags';
      (post.tags || []).forEach(function (tag) {
        var span = document.createElement('span');
        span.className = 'tag';
        span.textContent = tag;
        tags.appendChild(span);
      });
      body.appendChild(tags);

      item.appendChild(date);
      item.appendChild(body);
      els.talkList.appendChild(item);
    });
  }

  function findPost(id) {
    var target = String(id);
    var posts = Store.posts || [];
    for (var i = 0; i < posts.length; i += 1) {
      if (String(posts[i].id) === target) return posts[i];
    }
    return null;
  }

  function renderPostDetail(id) {
    if (!els.postDetail) return;
    var post = findPost(id);
    if (!post) {
      els.postDetail.innerHTML = '';
      var missing = document.createElement('div');
      missing.className = 'empty-state';
      var p = document.createElement('p');
      p.textContent = '没有找到这篇杂谈';
      var back = document.createElement('a');
      back.className = 'back-link';
      back.href = '#/talks';
      back.textContent = '← 返回杂谈列表';
      missing.appendChild(p);
      missing.appendChild(back);
      els.postDetail.appendChild(missing);
      document.title = '未找到 · ' + ((Store.site.site && Store.site.site.title) || '小站');
      return;
    }

    var article = document.createElement('article');
    article.className = 'article-view';

    var head = document.createElement('div');
    head.className = 'article-head';

    var h1 = document.createElement('h1');
    h1.textContent = post.title || '未命名杂谈';
    head.appendChild(h1);

    var meta = document.createElement('div');
    meta.className = 'article-meta';
    var metaText = [post.date || '', (post.tags || []).join(' / ')].filter(Boolean).join(' · ');
    meta.textContent = metaText;
    head.appendChild(meta);

    var backLink = document.createElement('a');
    backLink.className = 'back-link';
    backLink.href = '#/talks';
    backLink.textContent = '← 返回杂谈';
    head.appendChild(backLink);

    var body = document.createElement('div');
    body.className = 'article-body';
    body.innerHTML = renderMarkdown(post.body || '');

    article.appendChild(head);
    article.appendChild(body);

    els.postDetail.innerHTML = '';
    els.postDetail.appendChild(article);
    document.title = (post.title || '杂谈') + ' · ' + ((Store.site.site && Store.site.site.title) || '小站');
  }

  /* ============================================================
   * 轻量 Markdown（先转义，再渲染；链接做协议白名单）
   * ============================================================ */

  function safeLinkHref(url) {
    var value = String(url || '').trim();
    if (!value) return '';
    if (/^javascript:/i.test(value) || /^data:/i.test(value) || /^vbscript:/i.test(value)) return '';
    if (/^(https?:|mailto:|tel:|\/|#|\.{1,2}\/)/i.test(value)) return value;
    return 'https://' + value;
  }

  function inlineMarkdown(escapedText) {
    var codes = [];
    var out = String(escapedText || '').replace(/`([^`]+)`/g, function (match, code) {
      codes.push('<code>' + code + '</code>');
      return '\u0000' + (codes.length - 1) + '\u0000';
    });

    out = out
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
      .replace(/~~([^~]+)~~/g, '<del>$1</del>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (match, label, url) {
        var href = safeLinkHref(url);
        if (!href) return label;
        return '<a href="' + href + '" target="_blank" rel="noopener">' + label + '</a>';
      });

    return out.replace(/\u0000(\d+)\u0000/g, function (match, index) {
      return codes[Number(index)] || '';
    });
  }

  function renderMarkdown(source) {
    var lines = String(source || '').replace(/\r\n?/g, '\n').split('\n');
    var html = [];
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];

      // 代码块
      if (/^\s*```/.test(line)) {
        var lang = line.replace(/^\s*```/, '').trim();
        i += 1;
        var codeLines = [];
        while (i < lines.length && !/^\s*```/.test(lines[i])) {
          codeLines.push(lines[i]);
          i += 1;
        }
        if (i < lines.length) i += 1;
        html.push(
          '<pre><code' +
          (lang ? ' class="language-' + escapeHtml(lang) + '"' : '') +
          '>' + escapeHtml(codeLines.join('\n')) + '</code></pre>'
        );
        continue;
      }

      // 空行
      if (/^\s*$/.test(line)) {
        i += 1;
        continue;
      }

      // 标题
      var heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        var level = heading[1].length;
        html.push(
          '<h' + level + '>' + inlineMarkdown(escapeHtml(heading[2])) +
          '</h' + level + '>'
        );
        i += 1;
        continue;
      }

      // 引用
      if (/^\s*>\s?/.test(line)) {
        var quote = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          quote.push(lines[i].replace(/^\s*>\s?/, ''));
          i += 1;
        }
        html.push('<blockquote>' + inlineMarkdown(escapeHtml(quote.join(' '))) + '</blockquote>');
        continue;
      }

      // 列表
      var ordered = /^\s*\d+[.)]\s+/.test(line);
      if (ordered || /^\s*[-*+]\s+/.test(line)) {
        var itemPattern = ordered ? /^\s*\d+[.)]\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
        var items = [];
        while (i < lines.length && itemPattern.test(lines[i])) {
          var match = lines[i].match(itemPattern);
          items.push('<li>' + inlineMarkdown(escapeHtml(match[1])) + '</li>');
          i += 1;
        }
        html.push((ordered ? '<ol>' : '<ul>') + items.join('') + (ordered ? '</ol>' : '</ul>'));
        continue;
      }

      // 段落
      var paragraph = [];
      while (
        i < lines.length &&
        !/^\s*$/.test(lines[i]) &&
        !/^\s*(#{1,6}\s|>|```|[-*+]\s+|\d+[.)]\s+)/.test(lines[i])
      ) {
        paragraph.push(lines[i]);
        i += 1;
      }
      if (paragraph.length) {
        html.push('<p>' + inlineMarkdown(escapeHtml(paragraph.join(' '))) + '</p>');
      } else {
        // 理论上不会走到这里，避免死循环
        i += 1;
      }
    }

    return html.join('\n');
  }

  /* ============================================================
   * 渲染：音乐与播放器
   * ============================================================ */

  function localPlaylist() {
    var music = (Store.site && Store.site.music) || {};
    return (music.playlist || []).filter(function (track) {
      return track && String(track.src || '').trim();
    });
  }

  function getPlaylist() {
    if (isNeteaseEnabled()) {
      if (State.netease.list.length) return State.netease.list;
      // 网易云接口失败时退回本地歌单，至少还能播；加载中则先留空避免闪一下本地歌曲
      if (State.netease.error) return localPlaylist();
      return [];
    }
    return localPlaylist();
  }

  function setCover(el, track) {
    if (!el) return;
    el.innerHTML = '';
    if (track && track.cover) {
      var img = document.createElement('img');
      img.alt = track.title || '';
      img.onerror = function () {
        this.onerror = null;
        el.textContent = '♪';
      };
      img.src = track.cover;
      el.appendChild(img);
    } else {
      el.textContent = '♪';
    }
  }

  function paintProgress() {
    var duration = audio && isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    var pct = 0;
    if (duration) {
      pct = clamp((audio.currentTime / duration) * 100, 0, 100);
    }
    if (els.miniFill) els.miniFill.style.width = pct + '%';
    if (els.bigFill) els.bigFill.style.width = pct + '%';
  }

  function currentTrack() {
    var playlist = getPlaylist();
    if (!playlist.length) return null;
    if (State.currentTrack < 0 || State.currentTrack >= playlist.length) {
      State.currentTrack = 0;
    }
    return playlist[State.currentTrack];
  }

  function updatePlayerUI() {
    var playlist = getPlaylist();
    var track = currentTrack();
    var playing = !!(audio && !audio.paused);

    if (els.miniTitle) els.miniTitle.textContent = track ? (track.title || '未命名') : '暂无音乐';
    if (els.miniArtist) els.miniArtist.textContent = track ? (track.artist || '未知歌手') : '去设置里添加歌曲';
    if (els.bigTitle) els.bigTitle.textContent = track ? (track.title || '未命名') : '暂无音乐';
    if (els.bigArtist) els.bigArtist.textContent = track ? (track.artist || '未知歌手') : '去设置里添加歌曲';

    if (els.miniPlay) {
      els.miniPlay.textContent = playing ? '❚❚' : '▶';
      els.miniPlay.disabled = !playlist.length;
      els.miniPlay.setAttribute('aria-label', playing ? '暂停' : '播放');
    }
    if (els.bigPlay) {
      els.bigPlay.textContent = playing ? '❚❚' : '▶';
      els.bigPlay.disabled = !playlist.length;
      els.bigPlay.setAttribute('aria-label', playing ? '暂停' : '播放');
    }
    [els.miniPrev, els.miniNext, els.bigPrev, els.bigNext].forEach(function (btn) {
      if (btn) btn.disabled = !playlist.length;
    });

    if (els.miniPlayer) {
      els.miniPlayer.classList.toggle('is-empty', !playlist.length);
      els.miniPlayer.classList.toggle('is-playing', playing);
    }

    setCover(els.miniCover, track);
    setCover(els.bigCover, track);

    if (els.trackList) {
      var rows = els.trackList.querySelectorAll('.track-row');
      Array.prototype.forEach.call(rows, function (row) {
        var index = Number(row.dataset.index);
        var button = row.querySelector('.track-play');
        var isCurrent = index === State.currentTrack;
        row.classList.toggle('active', isCurrent);
        row.classList.toggle('playing', isCurrent && playing);
        if (button) button.textContent = isCurrent && playing ? '暂停' : '播放';
      });
    }

    paintProgress();
  }

  function syncTrack(autoplay) {
    var playlist = getPlaylist();
    if (!playlist.length) {
      State.currentTrack = -1;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        try { audio.load(); } catch (err) { /* ignore */ }
      }
      updatePlayerUI();
      return;
    }
    if (State.currentTrack < 0 || State.currentTrack >= playlist.length) {
      State.currentTrack = 0;
    }
    var track = playlist[State.currentTrack];
    var target = String(track.src || '');
    if (audio.getAttribute('src') !== target) {
      audio.src = target;
      try { audio.load(); } catch (err) { /* ignore */ }
    }
    audio.loop = playlist.length <= 1;
    updatePlayerUI();
    loadLyrics(track);
    if (autoplay) playAudio();
  }

  function renderMusic() {
    if (!els.trackList) return;
    var playlist = getPlaylist();
    els.trackList.innerHTML = '';

    if (!playlist.length) {
      if (isNeteaseEnabled()) {
        els.trackList.appendChild(emptyState(
          State.netease.loading ? '正在载入网易云…' : '网易云暂时没有可播放的歌',
          State.netease.error || '稍等片刻，或到设置里换一个单曲 / 歌单 ID'
        ));
      } else {
        els.trackList.appendChild(emptyState('歌单还是空的', '点右上角的设置，添加歌曲音源'));
      }
      syncTrack(false);
      return;
    }

    playlist.forEach(function (track, index) {
      var row = document.createElement('div');
      row.className = 'track-row';
      row.dataset.index = String(index);

      var cover = document.createElement('div');
      cover.className = 'track-cover';
      if (track.cover) {
        cover.appendChild(safeImageEl(track.cover, track.title || ''));
      } else {
        cover.textContent = '♪';
      }

      var info = document.createElement('div');
      info.className = 'track-info';
      var title = document.createElement('b');
      title.className = 'track-title';
      title.textContent = track.title || '未命名';
      var artist = document.createElement('span');
      artist.className = 'track-artist';
      artist.textContent = track.artist || '未知歌手';
      info.appendChild(title);
      info.appendChild(artist);

      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'track-play';
      button.textContent = '播放';

      row.appendChild(cover);
      row.appendChild(info);
      row.appendChild(button);
      els.trackList.appendChild(row);
    });

    syncTrack(false);
  }

  function playAudio() {
    var playlist = getPlaylist();
    if (!playlist.length) {
      toast('还没有可播放的音乐，先去设置里添加音源');
      return;
    }
    syncTrack(false);
    var result = audio.play();
    if (result && typeof result.catch === 'function') {
      result.catch(function (err) {
        if (err && err.name === 'NotAllowedError') {
          toast('浏览器拦截了自动播放，点一下页面即可开始');
          armAutoplay();
        } else {
          toast('播放失败：' + ((err && err.message) || '音源不可用'));
        }
        updatePlayerUI();
      });
      return result;
    }
  }

  function togglePlay() {
    if (!getPlaylist().length) {
      toast('还没有可播放的音乐，先去设置里添加音源');
      return;
    }
    if (audio.paused) playAudio();
    else audio.pause();
  }

  function playTrack(index) {
    var playlist = getPlaylist();
    var next = Number(index);
    if (!isFinite(next) || next < 0 || next >= playlist.length) return;
    if (next === State.currentTrack) {
      if (audio.paused) playAudio();
      else audio.pause();
      return;
    }
    State.currentTrack = next;
    audio.src = String(playlist[next].src || '');
    try { audio.load(); } catch (err) { /* ignore */ }
    audio.loop = playlist.length <= 1;
    updatePlayerUI();
    loadLyrics(playlist[next]);
    playAudio();
  }

  function changeTrack(delta) {
    var playlist = getPlaylist();
    if (!playlist.length) {
      toast('还没有可播放的音乐，先去设置里添加音源');
      return;
    }
    var next = State.currentTrack + delta;
    if (next < 0) next = playlist.length - 1;
    if (next >= playlist.length) next = 0;
    State.currentTrack = next;
    audio.src = String(playlist[next].src || '');
    try { audio.load(); } catch (err) { /* ignore */ }
    audio.loop = playlist.length <= 1;
    updatePlayerUI();
    loadLyrics(playlist[next]);
    playAudio();
  }

  function bindSeekBar(bar) {
    if (!bar) return;
    var dragging = false;

    function ratioFromEvent(event) {
      var rect = bar.getBoundingClientRect();
      if (!rect.width) return 0;
      return clamp((event.clientX - rect.left) / rect.width, 0, 1);
    }

    function seek(event) {
      if (!isFinite(audio.duration) || audio.duration <= 0) return;
      audio.currentTime = ratioFromEvent(event) * audio.duration;
      paintProgress();
    }

    bar.addEventListener('pointerdown', function (event) {
      dragging = true;
      if (bar.setPointerCapture) {
        try { bar.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
      }
      seek(event);
      event.preventDefault();
    });
    bar.addEventListener('pointermove', function (event) {
      if (dragging) seek(event);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (name) {
      bar.addEventListener(name, function () { dragging = false; });
    });
  }

  function bindAudio() {
    if (!audio) return;

    var saved = NaN;
    try {
      saved = parseFloat(window.localStorage.getItem('cks.volume'));
    } catch (err) { /* localStorage 不可用时忽略 */ }
    if (!isFinite(saved)) {
      saved = (Store.site && Store.site.music && Store.site.music.volume) || 0.6;
    }
    audio.volume = clamp(saved, 0, 1);

    audio.addEventListener('timeupdate', function () {
      paintProgress();
      syncLyrics();
    });
    audio.addEventListener('durationchange', paintProgress);
    audio.addEventListener('play', updatePlayerUI);
    audio.addEventListener('pause', updatePlayerUI);
    audio.addEventListener('volumechange', function () {
      try {
        window.localStorage.setItem('cks.volume', String(audio.volume));
      } catch (err) { /* ignore */ }
    });
    audio.addEventListener('error', function () {
      if (!audio.getAttribute('src')) return;
      toast('音频加载失败，请检查音源地址');
      updatePlayerUI();
    });
    audio.addEventListener('ended', function () {
      var playlist = getPlaylist();
      if (playlist.length > 1) {
        changeTrack(1);
      } else {
        audio.currentTime = 0;
        playAudio();
      }
    });
  }

  /* ============================================================
   * 路由
   * ============================================================ */

  function parseRoute() {
    var hash = String(window.location.hash || '').replace(/^#\/?/, '');
    if (!hash) return { name: 'projects', id: null };
    var parts = hash.split('/');
    var name = parts[0];
    if (name === 'talks' && parts.length > 1 && parts[1]) {
      var detailId = parts.slice(1).join('/');
      try {
        detailId = decodeURIComponent(detailId);
      } catch (err) { /* 非法编码时按原样处理 */ }
      return { name: 'talks', id: detailId };
    }
    if (name === 'projects' || name === 'music' || name === 'talks') {
      return { name: name, id: null };
    }
    return { name: 'projects', id: null };
  }

  function showPage(page) {
    [els.pageProjects, els.pageTalks, els.pageMusic, els.pagePost].forEach(function (section) {
      if (!section) return;
      var visible = section === page;
      section.classList.toggle('active', visible);
      section.hidden = !visible;
    });
  }

  function updateNav(name) {
    var navName = name === 'post' ? 'talks' : name;
    var links = document.querySelectorAll('.main-nav [data-nav]');
    Array.prototype.forEach.call(links, function (link) {
      var active = link.dataset.nav === navName;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function route() {
    var parsed = parseRoute();
    State.route = parsed.name === 'talks' && parsed.id ? 'post' : parsed.name;
    State.detailId = parsed.id || null;

    if (State.route === 'post') {
      showPage(els.pagePost);
      renderPostDetail(parsed.id);
      updateNav('post');
    } else if (State.route === 'music') {
      showPage(els.pageMusic);
      renderMusic();
      updateNav('music');
    } else if (State.route === 'talks') {
      showPage(els.pageTalks);
      renderTalks();
      updateNav('talks');
    } else {
      showPage(els.pageProjects);
      renderProjects();
      updateNav('projects');
    }

    if (State.route !== 'post') {
      document.title = ((Store.site && Store.site.site && Store.site.site.title) || '小站');
    }
    window.scrollTo(0, 0);
  }

  /* ============================================================
   * 搜索 / 编辑模式 / 项目与杂谈交互
   * ============================================================ */

  function applySearch(value) {
    State.search = String(value || '');
    if (els.searchInput && els.searchInput.value !== State.search) {
      els.searchInput.value = State.search;
    }
    renderTags();
    renderProjects();
    renderTalks();
    if (State.route === 'post') {
      window.location.hash = '#/projects';
    }
  }

  function toggleEditMode() {
    State.editMode = !State.editMode;
    if (els.editProjectsBtn) {
      els.editProjectsBtn.textContent = State.editMode ? '✓ 完成' : '✎ 编辑';
      els.editProjectsBtn.classList.toggle('active', State.editMode);
    }
    renderProjects();
    toast(State.editMode ? '编辑模式：点项目卡上的「编辑」修改或删除' : '已退出编辑模式');
  }

  function findProject(id) {
    var target = String(id);
    var projects = Store.projects || [];
    for (var i = 0; i < projects.length; i += 1) {
      if (String(projects[i].id) === target) return projects[i];
    }
    return null;
  }

  function bindProjectGrid() {
    if (!els.projectGrid) return;
    els.projectGrid.addEventListener('click', function (event) {
      var editButton = event.target.closest('.project-edit');
      if (editButton) {
        event.preventDefault();
        openUpload('project', editButton.dataset.id);
        return;
      }
      if (State.editMode) {
        var card = event.target.closest('.project-card');
        if (card) openUpload('project', card.dataset.id);
      }
    });
  }

  function bindTrackList() {
    if (!els.trackList) return;
    els.trackList.addEventListener('click', function (event) {
      var row = event.target.closest('.track-row');
      if (!row) return;
      var index = Number(row.dataset.index);
      if (!isFinite(index)) return;
      playTrack(index);
    });
  }

  function bindCategoriesAndTags() {
    if (els.categories) {
      els.categories.addEventListener('click', function (event) {
        var row = event.target.closest('.cat-row');
        if (!row) return;
        var name = row.dataset.name || '';
        if (name === '项目') {
          applySearch('');
          if (State.route !== 'projects') window.location.hash = '#/projects';
        } else if (name === '杂谈') {
          applySearch('');
          window.location.hash = '#/talks';
        } else if (name === '音乐') {
          applySearch('');
          window.location.hash = '#/music';
        } else {
          applySearch(name);
          if (State.route === 'post' || State.route === 'music') {
            window.location.hash = '#/projects';
          }
        }
      });
      els.categories.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        var row = event.target.closest('.cat-row');
        if (!row) return;
        event.preventDefault();
        row.click();
      });
    }
    if (els.tags) {
      els.tags.addEventListener('click', function (event) {
        var chip = event.target.closest('.tag-chip');
        if (!chip) return;
        var tag = chip.dataset.tag || '';
        applySearch(State.search === tag ? '' : tag);
      });
    }
  }

  /* ============================================================
   * 上传弹窗：项目 / 杂谈
   * ============================================================ */

  function switchTab(tab) {
    var isProject = tab !== 'post';
    if (els.tabProject) {
      els.tabProject.classList.toggle('active', isProject);
      els.tabProject.setAttribute('aria-selected', isProject ? 'true' : 'false');
    }
    if (els.tabPost) {
      els.tabPost.classList.toggle('active', !isProject);
      els.tabPost.setAttribute('aria-selected', !isProject ? 'true' : 'false');
    }
    if (els.uploadProjectPane) {
      els.uploadProjectPane.classList.toggle('active', isProject);
      els.uploadProjectPane.hidden = !isProject;
    }
    if (els.uploadPostPane) {
      els.uploadPostPane.classList.toggle('active', !isProject);
      els.uploadPostPane.hidden = isProject;
    }
    if (!isProject && els.qDate && !els.qDate.value) {
      els.qDate.value = todayString();
    }
  }

  function updatePublishHint() {
    if (!els.publishHint) return;
    var gh = Store.getGitHub();
    if (Store.isGitHubReady()) {
      els.publishHint.textContent =
        '已配置 GitHub（' + gh.owner + '/' + gh.repo + ' · ' + (gh.branch || 'main') +
        '）：发布时会同时提交到仓库。';
    } else {
      els.publishHint.textContent =
        '未配置 GitHub：内容只保存在本机浏览器，配置后可同步上线。';
    }
  }

  function removeDeleteProjectButton() {
    var existing = $('deleteProjectBtn');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  function ensureDeleteProjectButton() {
    removeDeleteProjectButton();
    if (!els.uploadProjectPane) return;
    var actions = els.uploadProjectPane.querySelector('.publish-actions');
    if (!actions) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.id = 'deleteProjectBtn';
    button.className = 'ghost-btn danger';
    button.textContent = '删除项目';
    button.addEventListener('click', removeEditingProject);
    actions.insertBefore(button, actions.firstChild);
  }

  function resetProjectForm() {
    State.editingProjectId = null;
    State.iconData = null;
    if (els.pTitle) els.pTitle.value = '';
    if (els.pTag) els.pTag.value = '';
    if (els.pDesc) els.pDesc.value = '';
    if (els.pUrl) els.pUrl.value = '';
    if (els.pHighlights) els.pHighlights.value = '';
    if (els.pIconFile) els.pIconFile.value = '';
    if (els.publishProject) els.publishProject.textContent = '发布项目';
    removeDeleteProjectButton();
  }

  function resetPostForm() {
    if (els.qTitle) els.qTitle.value = '';
    if (els.qDate) els.qDate.value = todayString();
    if (els.qTags) els.qTags.value = '';
    if (els.qSummary) els.qSummary.value = '';
    if (els.qBody) els.qBody.value = '';
  }

  function setupEditProject(id) {
    var project = findProject(id);
    if (!project) {
      toast('没有找到这个项目');
      return false;
    }
    State.editingProjectId = String(project.id);
    State.iconData = null;
    if (els.pTitle) els.pTitle.value = project.title || '';
    if (els.pTag) els.pTag.value = project.tag || '';
    if (els.pDesc) els.pDesc.value = project.description || '';
    if (els.pUrl) els.pUrl.value = project.url || '';
    if (els.pHighlights) els.pHighlights.value = (project.highlights || []).join(', ');
    if (els.pIconFile) els.pIconFile.value = '';
    if (els.publishProject) els.publishProject.textContent = '保存修改';
    ensureDeleteProjectButton();
    return true;
  }

  function openUpload(tab, editId) {
    if (editId) {
      setupEditProject(editId);
      switchTab('project');
    } else if (tab === 'post') {
      resetProjectForm();
      switchTab('post');
    } else {
      resetProjectForm();
      switchTab('project');
    }
    if (els.qDate && !els.qDate.value) els.qDate.value = todayString();
    updatePublishHint();
    openModal(els.uploadModal);
  }

  /* ---------------- 管理模式 ---------------- */

  function isOwner() {
    return !!(window.Store && Store.isGitHubReady && Store.isGitHubReady());
  }

  function applyOwner() {
    var owner = isOwner();
    document.body.classList.toggle('owner', owner);
    if (!owner) State.editMode = false;
    return owner;
  }

  function openLogin() {
    if (isOwner()) return;
    if (els.loginToken) els.loginToken.value = '';
    if (els.loginStatus) {
      els.loginStatus.textContent = '';
      els.loginStatus.className = 'gh-status';
    }
    openModal(els.loginModal);
    setTimeout(function () {
      if (els.loginToken) els.loginToken.focus();
    }, 60);
  }

  async function submitLogin() {
    var token = els.loginToken ? els.loginToken.value.trim() : '';
    if (!token) {
      if (els.loginStatus) {
        els.loginStatus.textContent = '请填写 GitHub Token';
        els.loginStatus.className = 'gh-status error';
      }
      return;
    }
    var gh = Store.getGitHub();
    Store.setGitHub({
      token: token,
      owner: gh.owner || 'bilibilicsg',
      repo: gh.repo || 'homepage',
      branch: gh.branch || 'main'
    });
    if (els.loginStatus) {
      els.loginStatus.textContent = '正在验证…';
      els.loginStatus.className = 'gh-status';
    }
    if (els.loginSubmit) els.loginSubmit.disabled = true;

    var result;
    try {
      result = await Store.testGitHub();
    } catch (err) {
      result = { ok: false, message: (err && err.message) || '未知错误' };
    }

    if (els.loginSubmit) els.loginSubmit.disabled = false;

    if (!result.ok || result.canPush === false) {
      Store.setGitHub({ token: '' });
      if (els.loginStatus) {
        els.loginStatus.textContent = result.ok
          ? '这个 Token 只有只读权限，无法发布。请换成 Contents 读写的 Token。'
          : result.message;
        els.loginStatus.className = 'gh-status error';
      }
      return;
    }

    applyOwner();
    closeModal(els.loginModal);
    updatePublishHint();
    toast('管理模式已启用，现在可以修改并发布');
  }

  function logoutOwner() {
    if (!window.confirm('退出管理模式？本机保存的 Token 会被清除，编辑入口将隐藏。')) return;
    Store.setGitHub({ token: '' });
    applyOwner();
    closeModal(els.settingsModal);
    renderAll();
    toast('已退出管理，编辑入口已隐藏');
  }

  function dataUrlParts(dataUrl) {
    var match = /^data:([^;,]+);base64,(.+)$/.exec(String(dataUrl || ''));
    if (!match) return null;
    var mime = match[1].toLowerCase();
    var ext = mime === 'image/png' ? 'png'
      : mime === 'image/webp' ? 'webp'
        : mime === 'image/gif' ? 'gif' : 'jpg';
    return { base64: match[2], ext: ext };
  }

  async function uploadImage(dataUrl, prefix) {
    var parts = dataUrlParts(dataUrl);
    if (!parts) throw new Error('图片格式无法上传，请重新选择');
    var path = 'assets/uploads/' + prefix + '-' + Date.now() + '.' + parts.ext;
    var result = await Store.publishBase64(path, parts.base64, 'Update ' + prefix + ' via web');
    if (!result.ok) throw new Error(result.message);
    return path;
  }

  function openSettings() {
    var site = (Store.site && Store.site.site) || {};
    var profile = (Store.site && Store.site.profile) || {};
    var background = (Store.site && Store.site.background) || {};
    var music = (Store.site && Store.site.music) || {};
    var netease = music.netease || {};
    var gh = Store.getGitHub();

    State.avatarData = null;
    State.bgData = null;
    State.iconData = null;
    if (els.setAvatarFile) els.setAvatarFile.value = '';
    if (els.setBgImageFile) els.setBgImageFile.value = '';
    if (els.pIconFile) els.pIconFile.value = '';

    if (els.setName) els.setName.value = profile.name || site.title || '';
    if (els.setBio) els.setBio.value = profile.bio || '';
    if (els.setAvatarPreview) els.setAvatarPreview.src = profile.avatar || 'assets/avatar.png';
    if (els.setBgType) els.setBgType.value = background.type || 'image';
    if (els.setBgGradient) els.setBgGradient.value = background.gradient || '';
    if (els.setBgColor) els.setBgColor.value = background.color || '#ece9e4';
    if (els.setBgOverlay) {
      els.setBgOverlay.value = String(typeof background.overlay === 'number' ? background.overlay : 0.15);
    }
    updateOverlayLabel();
    if (els.setAccent) {
      els.setAccent.value = /^#[0-9a-f]{6}$/i.test(site.accent || '') ? site.accent : DEFAULT_ACCENT;
    }
    if (els.setTheme) els.setTheme.value = site.theme === 'dark' ? 'dark' : 'light';
    if (els.setNeteaseType) {
      els.setNeteaseType.value = netease.type === 'song' || netease.type === 'playlist'
        ? netease.type
        : '';
    }
    if (els.setNeteaseId) els.setNeteaseId.value = netease.id == null ? '' : String(netease.id);
    if (els.setAutoplay) els.setAutoplay.checked = music.autoplay !== false;

    renderMusicEditor();

    if (els.setGhToken) els.setGhToken.value = gh.token || '';
    if (els.setGhOwner) els.setGhOwner.value = gh.owner || '';
    if (els.setGhRepo) els.setGhRepo.value = gh.repo || '';
    if (els.setGhBranch) els.setGhBranch.value = gh.branch || 'main';
    if (els.ghStatus) {
      els.ghStatus.textContent = '';
      els.ghStatus.className = 'gh-status';
    }
    updatePublishHint();
    if (els.settingsSave) {
      els.settingsSave.disabled = false;
      els.settingsSave.textContent = isOwner() ? '保存并同步' : '保存设置';
    }
    // 记录打开设置时的初值：保存时只提交真正改过的字段，避免旧标签页用默认值覆盖线上
    State.settingsInit = {
      name: els.setName ? els.setName.value : '',
      bio: els.setBio ? els.setBio.value : '',
      avatar: (els.setAvatarPreview && els.setAvatarPreview.getAttribute('src')) || '',
      bgType: els.setBgType ? els.setBgType.value : 'image',
      bgImage: background.image || '',
      bgGradient: els.setBgGradient ? els.setBgGradient.value : '',
      bgColor: els.setBgColor ? els.setBgColor.value : '#ece9e4',
      overlay: (els.setBgOverlay && parseFloat(els.setBgOverlay.value)) || 0.15,
      theme: els.setTheme ? els.setTheme.value : 'light',
      accent: els.setAccent ? els.setAccent.value : DEFAULT_ACCENT
    };
    openModal(els.settingsModal);
  }

  function renderMusicEditor() {
    if (!els.setMusicList) return;
    els.setMusicList.innerHTML = '';
    var playlist = (Store.site && Store.site.music && Store.site.music.playlist) || [];
    if (!playlist.length) {
      var hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = '还没有歌曲，在下面添加歌名和音频 URL。';
      els.setMusicList.appendChild(hint);
      return;
    }
    playlist.forEach(function (track) {
      appendMusicRow(track);
    });
  }

  function appendMusicRow(track) {
    if (!els.setMusicList) return;
    var hint = els.setMusicList.querySelector('.hint');
    if (hint && hint.parentNode) hint.parentNode.removeChild(hint);
    var row = document.createElement('div');
    row.className = 'music-edit-row';
    row.dataset.cover = (track && track.cover) || '';

    var title = document.createElement('input');
    title.type = 'text';
    title.className = 'mi-title';
    title.placeholder = '歌名';
    title.value = track.title || '';

    var artist = document.createElement('input');
    artist.type = 'text';
    artist.className = 'mi-artist';
    artist.placeholder = '歌手';
    artist.value = track.artist || '';

    var src = document.createElement('input');
    src.type = 'url';
    src.className = 'mi-src';
    src.placeholder = '音频 URL';
    src.value = track.src || '';

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'mi-del';
    remove.textContent = '删除';
    remove.addEventListener('click', function () {
      if (row.parentNode) row.parentNode.removeChild(row);
    });

    row.appendChild(title);
    row.appendChild(artist);
    row.appendChild(src);
    row.appendChild(remove);
    els.setMusicList.appendChild(row);
  }

  function collectMusicDraft() {
    if (!els.setMusicList) return [];
    var rows = els.setMusicList.querySelectorAll('.music-edit-row');
    var playlist = [];
    Array.prototype.forEach.call(rows, function (row) {
      var title = row.querySelector('.mi-title');
      var artist = row.querySelector('.mi-artist');
      var src = row.querySelector('.mi-src');
      var srcValue = src ? src.value.trim() : '';
      var titleValue = title ? title.value.trim() : '';
      if (!srcValue && !titleValue) return;
      playlist.push({
        title: titleValue || '未命名',
        artist: artist ? artist.value.trim() : '',
        src: srcValue,
        cover: row.dataset.cover || ''
      });
    });
    return playlist;
  }

  function updateOverlayLabel() {
    if (!els.setBgOverlay || !els.setBgOverlayVal) return;
    var value = parseFloat(els.setBgOverlay.value);
    els.setBgOverlayVal.textContent = String(isFinite(value) ? value : 0.15);
  }

  async function fetchFreshJSON(path) {
    try {
      var res = await fetch(path + '?v=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return null;
      var data = await res.json();
      return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
    } catch (err) {
      return null;
    }
  }

  async function saveSettings() {
    var name = els.setName ? els.setName.value.trim() : '';
    if (!name) {
      toast('昵称不能为空');
      if (els.setName) els.setName.focus();
      return;
    }

    var bio = els.setBio ? els.setBio.value.trim() : '';
    var overlayValue = els.setBgOverlay ? parseFloat(els.setBgOverlay.value) : 0.15;
    if (!isFinite(overlayValue)) overlayValue = 0.15;
    overlayValue = clamp(overlayValue, 0, 1);

    var accent = els.setAccent ? els.setAccent.value : DEFAULT_ACCENT;
    var theme = els.setTheme ? els.setTheme.value : 'light';
    var neteaseType = els.setNeteaseType ? els.setNeteaseType.value : '';
    if (neteaseType !== 'song' && neteaseType !== 'playlist') neteaseType = '';
    var neteaseId = extractNeteaseId(els.setNeteaseId ? els.setNeteaseId.value : '');
    if (neteaseType && !neteaseId) {
      toast('请填写网易云歌曲/歌单 ID');
      if (els.setNeteaseId) els.setNeteaseId.focus();
      return;
    }

    var existingBackground = (Store.site && Store.site.background) || {};
    var avatar = State.avatarData ||
      (els.setAvatarPreview && els.setAvatarPreview.getAttribute('src')) ||
      (Store.site.profile && Store.site.profile.avatar) || '';
    var backgroundImage = State.bgData || existingBackground.image || DEFAULT_BG_IMAGE;
    var bgType = els.setBgType ? els.setBgType.value : 'image';
    var bgGradient = els.setBgGradient ? els.setBgGradient.value.trim() : (existingBackground.gradient || '');
    var bgColor = (els.setBgColor && els.setBgColor.value.trim()) || existingBackground.color || '#ece9e4';

    var init = State.settingsInit || null;
    function changed(key, value) {
      return !init ? true : init[key] !== value;
    }

    Store.setGitHub({
      token: els.setGhToken ? els.setGhToken.value.trim() : '',
      owner: els.setGhOwner ? els.setGhOwner.value.trim() : '',
      repo: els.setGhRepo ? els.setGhRepo.value.trim() : '',
      branch: (els.setGhBranch && els.setGhBranch.value.trim()) || 'main'
    });
    var ghReady = Store.isGitHubReady();

    var saveBtn = els.settingsSave;
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = ghReady ? '同步中…' : '保存中…';
    }

    try {
      // 以线上最新版本为基准，只覆盖本次真正改动的字段
      var remote = (await fetchFreshJSON('content/site.json')) || JSON.parse(JSON.stringify(Store.site || {}));
      var next = remote;
      next.site = next.site || {};
      next.profile = next.profile || {};
      next.background = next.background || {};
      next.music = next.music || {};

      if (changed('name', name)) {
        next.site.title = name;
        next.profile.name = name;
      }
      if (changed('bio', bio)) next.profile.bio = bio;

      var avatarChanged = !!State.avatarData || changed('avatar', avatar);
      var bgChanged = !!State.bgData || changed('bgImage', backgroundImage);
      if (avatarChanged) {
        var nextAvatar = avatar;
        if (/^data:image\//i.test(nextAvatar)) nextAvatar = await uploadImage(nextAvatar, 'avatar');
        next.profile.avatar = nextAvatar;
      }
      if (bgChanged) {
        var nextBg = backgroundImage;
        if (/^data:image\//i.test(nextBg)) nextBg = await uploadImage(nextBg, 'background');
        next.background.image = nextBg;
      }
      if (changed('bgType', bgType) || changed('bgGradient', bgGradient) ||
          changed('bgColor', bgColor) || changed('overlay', overlayValue)) {
        next.background.type = bgType;
        next.background.gradient = bgGradient;
        next.background.color = bgColor;
        next.background.overlay = overlayValue;
      }
      if (changed('theme', theme)) next.site.theme = theme;
      if (changed('accent', accent)) next.site.accent = accent;

      // 音乐面板是本次显式编辑的内容，总是提交
      next.music = Object.assign({}, next.music, {
        autoplay: els.setAutoplay ? !!els.setAutoplay.checked : true,
        playlist: collectMusicDraft(),
        netease: {
          type: neteaseType,
          id: neteaseType ? neteaseId : ''
        }
      });

      Store.site = next;
      Store.saveSite({});
      State.avatarData = null;
      State.bgData = null;
      applyVisuals();
      updatePublishHint();

      if (!ghReady) {
        closeModal(els.settingsModal);
        toast('设置已保存到本机。别人看不到本机修改；管理员登录后保存才会同步上线');
        return;
      }

      toast('设置已保存，正在同步上线…');
      var payload = JSON.parse(JSON.stringify(next));
      var result = await Store.publish('content/site.json', payload, 'Update site settings via web');
      if (!result.ok) throw new Error(result.message);

      closeModal(els.settingsModal);
      toast('设置已同步上线，约 1 分钟后全站生效');
    } catch (err) {
      toast('设置已保存到本机，但同步失败：' + ((err && err.message) || '未知错误'));
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = isOwner() ? '保存并同步' : '保存设置';
      }
    }
  }

  async function publishProject() {
    if (State.busy) return;
    var title = els.pTitle ? els.pTitle.value.trim() : '';
    if (!title) {
      toast('请填写项目名称');
      if (els.pTitle) els.pTitle.focus();
      return;
    }

    var rawUrl = els.pUrl ? els.pUrl.value.trim() : '';
    var url = normalizeUrl(rawUrl);
    if (rawUrl && !url) {
      toast('链接格式不正确，请检查');
      return;
    }

    var projectData = {
      title: title,
      tag: (els.pTag && els.pTag.value.trim()) || '项目',
      description: els.pDesc ? els.pDesc.value.trim() : '',
      url: url,
      highlights: splitList(els.pHighlights ? els.pHighlights.value : '')
    };
    if (State.iconData) projectData.icon = State.iconData;

    State.busy = true;
    if (els.publishProject) els.publishProject.disabled = true;
    try {
      // 先取线上最新列表再合并，避免用旧标签页的项目数组整份覆盖别人新增的项目
      var remote = await fetchFreshJSON('content/projects.json');
      if (Array.isArray(remote)) Store.projects = remote;

      var localMessage;
      var id = State.editingProjectId;
      var updated = id ? Store.updateProject(id, projectData) : null;
      if (updated) {
        localMessage = '已更新项目「' + title + '」';
      } else {
        projectData.id = '';
        projectData.repo = '';
        Store.addProject(projectData);
        localMessage = '已发布项目「' + title + '」';
      }

      var snapshot = JSON.parse(JSON.stringify(Store.projects || []));

      resetProjectForm();
      closeModal(els.uploadModal);
      renderAll();
      toast(localMessage);

      syncToGitHub('content/projects.json', snapshot, localMessage);
    } catch (err) {
      toast('发布失败：' + ((err && err.message) || '未知错误'));
    } finally {
      if (els.publishProject) els.publishProject.disabled = false;
      State.busy = false;
    }
  }

  async function publishPost() {
    if (State.busy) return;
    var title = els.qTitle ? els.qTitle.value.trim() : '';
    var body = els.qBody ? els.qBody.value : '';
    if (!title) {
      toast('请填写杂谈标题');
      if (els.qTitle) els.qTitle.focus();
      return;
    }
    if (!String(body).trim()) {
      toast('正文不能为空');
      if (els.qBody) els.qBody.focus();
      return;
    }

    var summary = els.qSummary ? els.qSummary.value.trim() : '';
    if (!summary) summary = stripMarkdown(body).slice(0, 80);

    var post = {
      title: title,
      date: (els.qDate && els.qDate.value) || todayString(),
      summary: summary,
      tags: splitList(els.qTags ? els.qTags.value : ''),
      body: body
    };

    State.busy = true;
    if (els.publishPost) els.publishPost.disabled = true;
    try {
      var remote = await fetchFreshJSON('content/posts.json');
      if (Array.isArray(remote)) Store.posts = remote;

      Store.addPost(post);
      var snapshot = JSON.parse(JSON.stringify(Store.posts || []));
      var localMessage = '已发布杂谈「' + title + '」';

      resetPostForm();
      closeModal(els.uploadModal);
      renderAll();
      if (State.route === 'post') window.location.hash = '#/talks';
      toast(localMessage);

      syncToGitHub('content/posts.json', snapshot, localMessage);
    } catch (err) {
      toast('发布失败：' + ((err && err.message) || '未知错误'));
    } finally {
      if (els.publishPost) els.publishPost.disabled = false;
      State.busy = false;
    }
  }

  function syncToGitHub(path, snapshot, localMessage) {
    if (!Store.isGitHubReady()) {
      toast(localMessage + '，已保存到本机，配置 GitHub 后可同步上线');
      return;
    }
    toast(localMessage + '，正在同步 GitHub…');
    Store.publish(path, snapshot, 'Update ' + path + ' via web').then(function (result) {
      if (result.ok) {
        toast(localMessage + '，已同步到 GitHub');
      } else {
        toast(localMessage + '，但 GitHub 同步失败：' + result.message);
      }
    }, function (err) {
      toast(localMessage + '，但 GitHub 同步失败：' + ((err && err.message) || '未知错误'));
    });
  }

  async function removeEditingProject() {
    var id = State.editingProjectId;
    if (!id) return;
    var project = findProject(id);
    if (!project) return;
    var ok = window.confirm('确定删除项目「' + (project.title || '') + '」吗？本机会立即删除。');
    if (!ok) return;

    try {
      var remote = await fetchFreshJSON('content/projects.json');
      if (Array.isArray(remote)) Store.projects = remote;
      Store.removeProject(id);
      var snapshot = JSON.parse(JSON.stringify(Store.projects || []));
      var message = '已删除项目「' + (project.title || '') + '」';

      resetProjectForm();
      closeModal(els.uploadModal);
      renderAll();
      toast(message);
      syncToGitHub('content/projects.json', snapshot, message);
    } catch (err) {
      toast('删除失败：' + ((err && err.message) || '未知错误'));
    }
  }

  function testGitHub() {
    Store.setGitHub({
      token: els.setGhToken ? els.setGhToken.value.trim() : '',
      owner: els.setGhOwner ? els.setGhOwner.value.trim() : '',
      repo: els.setGhRepo ? els.setGhRepo.value.trim() : '',
      branch: (els.setGhBranch && els.setGhBranch.value.trim()) || 'main'
    });
    if (!els.ghStatus) return;
    if (!Store.isGitHubReady()) {
      els.ghStatus.textContent = '请先填写 Token、owner 和 repo';
      els.ghStatus.className = 'gh-status error';
      return;
    }
    els.ghStatus.textContent = '测试中…';
    els.ghStatus.className = 'gh-status';
    if (els.ghTestBtn) els.ghTestBtn.disabled = true;

    Store.testGitHub().then(function (result) {
      if (els.ghStatus) {
        els.ghStatus.textContent = result.message;
        els.ghStatus.className = 'gh-status ' + (result.ok ? 'ok' : 'error');
      }
      if (els.ghTestBtn) els.ghTestBtn.disabled = false;
      updatePublishHint();
    }, function (err) {
      if (els.ghStatus) {
        els.ghStatus.textContent = '测试失败：' + ((err && err.message) || '未知错误');
        els.ghStatus.className = 'gh-status error';
      }
      if (els.ghTestBtn) els.ghTestBtn.disabled = false;
    });
  }

  /* ============================================================
   * 渲染入口
   * ============================================================ */

  function renderAll() {
    renderIdentity();
    renderStats();
    renderCategories();
    renderTags();
    renderProjects();
    renderTalks();
    renderMusic();
    applyVisuals();
    if (els.editProjectsBtn) {
      els.editProjectsBtn.textContent = State.editMode ? '✓ 完成' : '✎ 编辑';
      els.editProjectsBtn.classList.toggle('active', !!State.editMode);
    }
  }

  /* ============================================================
   * 事件绑定与启动
   * ============================================================ */

  function bindEvents() {
    if (els.settingsBtn) els.settingsBtn.addEventListener('click', openSettings);
    if (els.uploadBtn) els.uploadBtn.addEventListener('click', function () { openUpload('project'); });
    if (els.newTalkBtn) els.newTalkBtn.addEventListener('click', function () { openUpload('post'); });
    if (els.editProjectsBtn) els.editProjectsBtn.addEventListener('click', toggleEditMode);

    if (els.themeBtn) {
      els.themeBtn.addEventListener('click', function () {
        var current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
        var next = current === 'dark' ? 'light' : 'dark';
        Store.saveSite({ site: { theme: next } });
        applyTheme(next);
        toast(next === 'dark' ? '已切换为深色模式' : '已切换为浅色模式');
      });
    }

    if (els.searchInput) {
      els.searchInput.addEventListener('input', function () {
        applySearch(els.searchInput.value);
      });
    }

    // 弹窗关闭：× / 取消按钮 / 遮罩 / Esc
    document.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      var closer = target.closest('[data-close]');
      if (closer) {
        closeModal($(closer.getAttribute('data-close')));
      }
    });
    [els.settingsModal, els.uploadModal].forEach(function (modal) {
      if (!modal) return;
      modal.addEventListener('click', function (event) {
        if (event.target === modal) closeModal(modal);
      });
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' || event.key === 'Esc') {
        if (isModalOpen(els.settingsModal) || isModalOpen(els.uploadModal)) {
          event.preventDefault();
          closeAllModals();
        }
      }
    });

    // 上传弹窗 tab
    if (els.tabProject) {
      els.tabProject.addEventListener('click', function () { switchTab('project'); });
    }
    if (els.tabPost) {
      els.tabPost.addEventListener('click', function () { switchTab('post'); });
    }

    // 设置弹窗
    if (els.settingsSave) els.settingsSave.addEventListener('click', saveSettings);
    if (els.settingsReset) {
      els.settingsReset.addEventListener('click', function () {
        var ok = window.confirm('确定清除本机保存的全部站点修改吗？这会恢复到仓库里的默认内容。');
        if (ok) Store.resetLocal();
      });
    }
    if (els.ghTestBtn) els.ghTestBtn.addEventListener('click', testGitHub);
    if (els.ghLogout) els.ghLogout.addEventListener('click', logoutOwner);
    if (els.setBgOverlay) els.setBgOverlay.addEventListener('input', updateOverlayLabel);

    // 管理员登录
    if (els.adminBtn) els.adminBtn.addEventListener('click', openLogin);
    if (els.loginSubmit) els.loginSubmit.addEventListener('click', submitLogin);
    if (els.loginToken) {
      els.loginToken.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          submitLogin();
        }
      });
    }

    if (els.addMusicBtn) {
      els.addMusicBtn.addEventListener('click', function () {
        var title = els.addMusicTitle ? els.addMusicTitle.value.trim() : '';
        var src = els.addMusicUrl ? els.addMusicUrl.value.trim() : '';
        if (!title && !src) {
          toast('请填写歌名或音频 URL');
          return;
        }
        appendMusicRow({
          title: title || '未命名',
          artist: els.addMusicArtist ? els.addMusicArtist.value.trim() : '',
          src: src
        });
        if (els.addMusicTitle) els.addMusicTitle.value = '';
        if (els.addMusicArtist) els.addMusicArtist.value = '';
        if (els.addMusicUrl) els.addMusicUrl.value = '';
      });
    }

    if (els.setAvatarFile) {
      els.setAvatarFile.addEventListener('change', function () {
        var file = els.setAvatarFile.files && els.setAvatarFile.files[0];
        if (!file) return;
        fileToDataURL(file, MAX_AVATAR_BYTES).then(function (dataUrl) {
          if (!dataUrl) return;
          State.avatarData = dataUrl;
          if (els.setAvatarPreview) els.setAvatarPreview.src = dataUrl;
          toast('头像已选择，保存后生效');
        });
      });
    }

    if (els.setBgImageFile) {
      els.setBgImageFile.addEventListener('change', function () {
        var file = els.setBgImageFile.files && els.setBgImageFile.files[0];
        if (!file) return;
        fileToDataURL(file, MAX_BG_BYTES).then(function (dataUrl) {
          if (!dataUrl) return;
          State.bgData = dataUrl;
          if (els.setBgType) els.setBgType.value = 'image';
          toast('背景图片已选择，保存后生效');
        });
      });
    }

    if (els.pIconFile) {
      els.pIconFile.addEventListener('change', function () {
        var file = els.pIconFile.files && els.pIconFile.files[0];
        if (!file) return;
        fileToDataURL(file, MAX_IMAGE_BYTES).then(function (dataUrl) {
          if (!dataUrl) return;
          State.iconData = dataUrl;
          toast('项目图标已选择');
        });
      });
    }

    if (els.publishProject) els.publishProject.addEventListener('click', publishProject);
    if (els.publishPost) els.publishPost.addEventListener('click', publishPost);

    // 播放器
    if (els.miniPlay) els.miniPlay.addEventListener('click', togglePlay);
    if (els.bigPlay) els.bigPlay.addEventListener('click', togglePlay);
    if (els.miniPrev) els.miniPrev.addEventListener('click', function () { changeTrack(-1); });
    if (els.bigPrev) els.bigPrev.addEventListener('click', function () { changeTrack(-1); });
    if (els.miniNext) els.miniNext.addEventListener('click', function () { changeTrack(1); });
    if (els.bigNext) els.bigNext.addEventListener('click', function () { changeTrack(1); });

    bindSeekBar(els.miniBar);
    bindSeekBar(els.bigBar);
    bindSeekBar(els.miniProgress);

    bindProjectGrid();
    bindTrackList();
    bindCategoriesAndTags();

    window.addEventListener('hashchange', route);
  }

  async function boot() {
    cacheEls();
    await Store.init().catch(function (err) {
      console.warn('[App] Store.init 失败，使用当前内存数据：', err);
    });

    if (els.qDate && !els.qDate.value) els.qDate.value = todayString();

    applyOwner();
    bindEvents();
    bindAudio();
    renderAll();

    if (!window.location.hash) {
      try {
        window.history.replaceState(null, '', '#/projects');
      } catch (err) {
        window.location.hash = '#/projects';
      }
    }
    route();

    if (!isNeteaseEnabled()) attemptAutoplay();
  }

  var App = {
    state: State,
    renderAll: renderAll,
    renderMarkdown: renderMarkdown,
    applyTheme: applyTheme,
    applyBackground: applyBackground,
    applyVisuals: applyVisuals,
    applyNetease: applyNetease,
    route: route,
    toast: toast,
    openUpload: openUpload,
    openSettings: openSettings
  };
  window.App = App;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
