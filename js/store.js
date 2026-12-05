/* ============================================================
 * 漫库小站 · 数据层 store.js
 * 纯 vanilla JS（ES2017+），无外部依赖。
 *
 * 职责：
 *  1. 并行 fetch content/{site,projects,posts}.json，失败用内置默认值兜底；
 *  2. localStorage 覆盖合并（cks.site / cks.projects / cks.posts）；
 *  3. 站点数据的增删改与持久化；
 *  4. GitHub Contents API 发布（token 只存本机 cks.gh，绝不写进内容文件）。
 * ============================================================ */
(function () {
  'use strict';

  var LS = {
    site: 'cks.site',
    projects: 'cks.projects',
    posts: 'cks.posts',
    gh: 'cks.gh',
    theme: 'cks.theme',
    volume: 'cks.volume'
  };

  var GH_API = 'https://api.github.com';
  var GH_HEADERS = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };

  /* ---------------- 内置默认数据（fetch 失败时兜底） ---------------- */

  var DEFAULT_SITE = {
    site: {
      title: '厨神根',
      description: '写代码，也写漫画 App。',
      accent: '#ff3d7f',
      theme: 'light',
      github: 'https://github.com/bilibilicsg',
      footer: '© 2026 厨神根'
    },
    profile: {
      name: '厨神根',
      avatar: 'assets/avatar.png',
      bio: '写代码，也写漫画 App。',
      socials: [
        { label: 'GitHub', icon: 'github', url: 'https://github.com/bilibilicsg' },
        { label: 'Email', icon: 'mail', url: 'mailto:hi@example.com' }
      ]
    },
    background: {
      type: 'image',
      image: 'assets/bg.svg',
      gradient: 'linear-gradient(135deg,#ffe3ef 0%,#ece9e4 45%,#dfe8ff 100%)',
      color: '#ece9e4',
      overlay: 0.15,
      blur: 0
    },
    music: {
      autoplay: false,
      volume: 0.6,
      playlist: [
        { title: 'Ambient', artist: '厨神根', src: 'assets/music/ambient.wav', cover: '' }
      ]
    },
    stats: { visits: 19415, visitors: 5954 },
    categories: [
      { name: '项目', count: 8 },
      { name: 'App', count: 3 },
      { name: '工具', count: 3 },
      { name: '网站', count: 2 }
    ],
    tags: ['Flutter', 'Android', 'Vue', 'Node', 'Web', 'Tool']
  };

  var DEFAULT_PROJECTS = [
    {
      id: 'manku',
      title: '漫库',
      tag: 'App',
      description: '清爽的 Flutter 漫画阅读器，支持翻页 / 条漫双模式。',
      url: 'https://github.com/bilibilicsg/manku',
      repo: 'https://github.com/bilibilicsg/manku',
      icon: '📚',
      highlights: ['翻页 / 条漫双模式', '离线缓存', '自动签到']
    },
    {
      id: 'flywing',
      title: '飞翼',
      tag: 'App',
      description: '一个轻巧的下载与资源管理工具。',
      url: 'https://github.com/bilibilicsg/flywing',
      repo: 'https://github.com/bilibilicsg/flywing',
      icon: '🪽',
      highlights: ['多线程下载', '简洁界面']
    },
    {
      id: 'blog',
      title: '博客',
      tag: '网站',
      description: '基于纯静态 HTML/CSS/JS 的个人小站，就是你现在看到的这个。',
      url: 'https://bilibilicsg.github.io',
      repo: 'https://github.com/bilibilicsg/homepage',
      icon: '🏠',
      highlights: ['零构建依赖', 'GitHub Pages']
    },
    {
      id: 'imgbed',
      title: 'ImgBed',
      tag: '工具',
      description: '给 Markdown 用的图床小工具，拖拽上传即可拿链接。',
      url: 'https://github.com/bilibilicsg/imgbed',
      repo: 'https://github.com/bilibilicsg/imgbed',
      icon: '🖼️',
      highlights: ['拖拽上传', '直链生成']
    },
    {
      id: 'openlist',
      title: 'OpenList',
      tag: '工具',
      description: '把网盘挂载成统一的文件列表。',
      url: 'https://github.com/OpenListTeam/OpenList',
      repo: 'https://github.com/OpenListTeam/OpenList',
      icon: '📂',
      highlights: ['多网盘聚合', 'WebDAV']
    },
    {
      id: 'libretv',
      title: 'LibreTV',
      tag: '网站',
      description: '开箱即用的在线影音聚合页。',
      url: 'https://github.com/LibreSpark/LibreTV',
      repo: 'https://github.com/LibreSpark/LibreTV',
      icon: '📺',
      highlights: ['多源聚合', '无广告']
    },
    {
      id: 'moontv',
      title: 'MoonTV',
      tag: '网站',
      description: '轻盈的影视聚合站点，支持自定义源。',
      url: 'https://github.com/MoonTechLab/LunaTV',
      repo: 'https://github.com/MoonTechLab/LunaTV',
      icon: '🌙',
      highlights: ['自定义源', '响应式']
    },
    {
      id: 'picbed',
      title: 'PicBed',
      tag: '工具',
      description: '极简图床，专注把图片变成可用的外链。',
      url: 'https://github.com/bilibilicsg/picbed',
      repo: 'https://github.com/bilibilicsg/picbed',
      icon: '🧰',
      highlights: ['GitHub 存储', 'CDN 加速']
    }
  ];

  var DEFAULT_POSTS = [
    {
      id: 'manku-0-7-4',
      title: '漫库 0.7.4 发布记录',
      date: '2026-12-01',
      summary: '修了图床 403、重做阅读器翻页手感，顺手补了自动签到。',
      tags: ['Flutter', '漫库'],
      body: [
        '## 这次更新了什么',
        '',
        '漫库 **0.7.4** 主要是稳定性和阅读体验的修补：',
        '',
        '- 阅读器支持翻页 / 条漫两种模式',
        '- 图片请求统一带浏览器 UA，解决图床 `403 error 1010`',
        '- 自动签到改成幂等，失败会重试一次',
        '',
        '## 一个踩坑',
        '',
        '图床会校验 `User-Agent`，Flutter 默认的 `Dart/3.x` 直接被拦：',
        '',
        '```dart',
        'headers: {\'User-Agent\': \'Mozilla/5.0 ...\'}',
        '```',
        '',
        '> 结论：所有图片请求都走 repository.fetchImage，不要绕过。',
        '',
        '接下来想把离线缓存做扎实一点。'
      ].join('\n')
    },
    {
      id: 'static-blog-notes',
      title: '用纯静态 HTML 搭一个个人小站',
      date: '2026-11-20',
      summary: '没有构建、没有框架，只有一个 index.html 和两个 JS 文件。',
      tags: ['Web', '记录'],
      body: [
        '## 为什么不用框架',
        '',
        '内容不多的时候，框架带来的复杂度远大于收益。直接写 HTML/CSS/JS：',
        '',
        '- 改完就刷新，没有编译等待',
        '- GitHub Pages 直接托管',
        '- 数据放在 `content/*.json`，随时可替换',
        '',
        '## 数据流',
        '',
        '页面加载时并行 fetch 三份 JSON，再用 localStorage 覆盖：',
        '',
        '1. `site.json` 管个人信息与主题',
        '2. `projects.json` 管项目卡',
        '3. `posts.json` 管杂谈',
        '',
        '> 没有后端也能编辑，上传弹窗会把改动写进 localStorage。',
        '',
        '配置 GitHub Token 后，发布还能顺手提交回仓库。'
      ].join('\n')
    },
    {
      id: 'flutter-gotchas',
      title: '三个 Flutter 小坑',
      date: '2026-11-08',
      summary: '图片缓存、返回手势、以及一个很隐蔽的 async gap。',
      tags: ['Flutter', '踩坑'],
      body: [
        '## 1. Image.network 的缓存',
        '',
        '默认缓存策略在频繁切换页面时并不够用，配合 `CachedNetworkImage` 更稳。',
        '',
        '## 2. 返回手势和 WebView',
        '',
        '`PopScope` 里处理返回比 `WillPopScope` 更符合现在的 API。',
        '',
        '## 3. async gap 后用 context',
        '',
        '```dart',
        'if (!mounted) return;',
        'Navigator.of(context).pop();',
        '```',
        '',
        '> `use_build_context_synchronously` 这条 lint 真的值得开。'
      ].join('\n')
    }
  ];

  /* ---------------- 小工具 ---------------- */

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function deepMerge(base, patch) {
    if (!isPlainObject(base) || !isPlainObject(patch)) return patch;
    var out = Object.assign({}, base);
    Object.keys(patch).forEach(function (key) {
      var next = patch[key];
      out[key] = isPlainObject(next) && isPlainObject(out[key])
        ? deepMerge(out[key], next)
        : next;
    });
    return out;
  }

  function readJSON(key) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      return null;
    }
  }

  function writeJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn('[Store] localStorage 写入失败：', err);
      return false;
    }
  }

  function removeKey(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (err) {
      /* ignore */
    }
  }

  function clone(value) {
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (err) {
      return value;
    }
  }

  function today() {
    var d = new Date();
    var month = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + month + '-' + day;
  }

  function uniqueId(base, list, fallback) {
    var seed = base || fallback || ('item-' + Date.now());
    var id = seed;
    var n = 2;
    var taken = {};
    (list || []).forEach(function (item) {
      if (item && item.id != null) taken[String(item.id)] = true;
    });
    while (taken[id]) {
      id = seed + '-' + n;
      n += 1;
    }
    return id;
  }

  function normalizeList(value) {
    return Array.isArray(value) ? value.filter(function (v) { return v != null; }) : [];
  }

  function ghHeaders(token) {
    return Object.assign({}, GH_HEADERS, {
      Authorization: 'Bearer ' + token
    });
  }

  function safeJSON(res) {
    return res.json().catch(function () { return null; });
  }

  function utf8ToBase64(text) {
    var bytes = new TextEncoder().encode(String(text));
    var binary = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return window.btoa(binary);
  }

  function notify() {
    if (window.App && typeof window.App.renderAll === 'function') {
      try {
        window.App.renderAll();
      } catch (err) {
        console.warn('[Store] App.renderAll 失败：', err);
      }
    }
  }

  /* ---------------- Store ---------------- */

  var Store = {
    site: clone(DEFAULT_SITE),
    projects: clone(DEFAULT_PROJECTS),
    posts: clone(DEFAULT_POSTS),
    gh: {},

    /** 拉取三份 JSON，合并 localStorage 覆盖，返回当前数据 */
    init: async function init() {
      var results = await Promise.all([
        fetchJSON('content/site.json'),
        fetchJSON('content/projects.json'),
        fetchJSON('content/posts.json')
      ]);

      var fetchedSite = isPlainObject(results[0]) ? results[0] : clone(DEFAULT_SITE);
      var storedProjects = readJSON(LS.projects);
      var storedPosts = readJSON(LS.posts);
      var storedSite = readJSON(LS.site);

      // 线上内容是唯一事实来源：localStorage 只保留访客的浅色/深色与强调色偏好。
      // 旧版曾让本地覆盖线上，导致过期标签页保存时把别人的修改整份覆盖掉。
      Store.site = mergeSite(fetchedSite, null);
      if (isPlainObject(storedSite)) {
        if (storedSite.site && typeof storedSite.site.theme === 'string') {
          Store.site.site.theme = storedSite.site.theme;
        }
        if (storedSite.site && /^#[0-9a-f]{6}$/i.test(storedSite.site.accent || '')) {
          Store.site.site.accent = storedSite.site.accent;
        }
      }
      Store.projects = Array.isArray(results[1])
        ? normalizeList(results[1])
        : (Array.isArray(storedProjects) ? normalizeList(storedProjects) : clone(DEFAULT_PROJECTS));
      Store.posts = Array.isArray(results[2])
        ? normalizeList(results[2])
        : (Array.isArray(storedPosts) ? normalizeList(storedPosts) : clone(DEFAULT_POSTS));
      Store.gh = isPlainObject(readJSON(LS.gh)) ? readJSON(LS.gh) : {};

      // 兜底：fetch 失败且本地也没有覆盖数据时使用内置默认值
      if (!Array.isArray(storedProjects) && !Array.isArray(results[1])) {
        Store.projects = clone(DEFAULT_PROJECTS);
      }
      if (!Array.isArray(storedPosts) && !Array.isArray(results[2])) {
        Store.posts = clone(DEFAULT_POSTS);
      }

      return { site: Store.site, projects: Store.projects, posts: Store.posts };
    },

    /** 站点级设置浅合并（支持嵌套对象局部更新）并持久化 */
    saveSite: function saveSite(patch) {
      Store.site = deepMerge(Store.site, patch || {});
      writeJSON(LS.site, Store.site);
      notify();
      return Store.site;
    },

    addProject: function addProject(project) {
      var item = Object.assign({}, project || {});
      item.title = String(item.title || '未命名项目').trim();
      item.id = uniqueId(
        item.id || Store.slugify(item.title),
        Store.projects,
        'project-' + Date.now()
      );
      item.highlights = normalizeList(item.highlights);
      Store.projects = [item].concat(Store.projects);
      writeJSON(LS.projects, Store.projects);
      notify();
      return item;
    },

    updateProject: function updateProject(id, patch) {
      var changed = null;
      Store.projects = Store.projects.map(function (project) {
        if (String(project.id) !== String(id)) return project;
        changed = Object.assign({}, project, patch || {});
        if (changed.highlights) changed.highlights = normalizeList(changed.highlights);
        return changed;
      });
      if (changed) {
        writeJSON(LS.projects, Store.projects);
        notify();
      }
      return changed;
    },

    removeProject: function removeProject(id) {
      var before = Store.projects.length;
      Store.projects = Store.projects.filter(function (project) {
        return String(project.id) !== String(id);
      });
      if (Store.projects.length !== before) {
        writeJSON(LS.projects, Store.projects);
        notify();
      }
      return Store.projects.length !== before;
    },

    addPost: function addPost(post) {
      var item = Object.assign({}, post || {});
      item.title = String(item.title || '未命名杂谈').trim();
      item.id = uniqueId(
        item.id || Store.slugify(item.title),
        Store.posts,
        'post-' + Date.now()
      );
      item.date = item.date || today();
      item.summary = String(item.summary || '').trim();
      item.tags = normalizeList(item.tags);
      item.body = String(item.body || '');
      Store.posts = [item].concat(Store.posts);
      writeJSON(LS.posts, Store.posts);
      notify();
      return item;
    },

    updatePost: function updatePost(id, patch) {
      var changed = null;
      Store.posts = Store.posts.map(function (post) {
        if (String(post.id) !== String(id)) return post;
        changed = Object.assign({}, post, patch || {});
        if (changed.tags) changed.tags = normalizeList(changed.tags);
        return changed;
      });
      if (changed) {
        writeJSON(LS.posts, Store.posts);
        notify();
      }
      return changed;
    },

    removePost: function removePost(id) {
      var before = Store.posts.length;
      Store.posts = Store.posts.filter(function (post) {
        return String(post.id) !== String(id);
      });
      if (Store.posts.length !== before) {
        writeJSON(LS.posts, Store.posts);
        notify();
      }
      return Store.posts.length !== before;
    },

    /** 把标题转成 URL 安全的 id（保留中文） */
    slugify: function slugify(text) {
      var value = String(text == null ? '' : text)
        .trim()
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60);
      return value || 'item-' + Date.now();
    },

    /* ---------------- GitHub ---------------- */

    getGitHub: function getGitHub() {
      var config = Store.gh;
      if (!isPlainObject(config)) config = readJSON(LS.gh);
      return isPlainObject(config) ? config : {};
    },

    setGitHub: function setGitHub(config) {
      var next = Object.assign({}, Store.getGitHub(), config || {});
      ['token', 'owner', 'repo', 'branch'].forEach(function (key) {
        if (next[key] != null) next[key] = String(next[key]).trim();
      });
      Store.gh = next;
      writeJSON(LS.gh, next);
      return next;
    },

    isGitHubReady: function isGitHubReady() {
      var gh = Store.getGitHub();
      return !!(gh.token && gh.owner && gh.repo);
    },

    /** GET repo：测试 token / owner / repo 是否可用 */
    testGitHub: async function testGitHub() {
      var gh = Store.getGitHub();
      if (!gh.token || !gh.owner || !gh.repo) {
        return { ok: false, message: '请先填写 Token、owner 和 repo' };
      }
      var url = GH_API + '/repos/' + encodeURIComponent(gh.owner) + '/' + encodeURIComponent(gh.repo);
      try {
        var res = await fetch(url, { headers: ghHeaders(gh.token), cache: 'no-store' });
        var data = await safeJSON(res);
        if (res.ok) {
          var suffix = '';
          if (data && data.permissions) {
            suffix = data.permissions.push ? '（可写）' : '（只读）';
          }
          return {
            ok: true,
            canPush: data && data.permissions ? !!data.permissions.push : null,
            message: '连接成功：' + ((data && data.full_name) || (gh.owner + '/' + gh.repo)) + suffix
          };
        }
        if (res.status === 401) return { ok: false, message: 'Token 无效或已过期（401）' };
        if (res.status === 403) return { ok: false, message: '权限不足或触发限流（403）' };
        if (res.status === 404) return { ok: false, message: '仓库不存在或无权访问（404）' };
        return { ok: false, message: '连接失败：HTTP ' + res.status };
      } catch (err) {
        return { ok: false, message: '网络错误：' + (err && err.message ? err.message : '未知错误') };
      }
    },

    /**
     * 发布一份 JSON 到仓库。
     * @param {string} path 例如 content/projects.json
     * @param {*} data 要序列化的数据
     * @param {string} message commit message
     * @returns {{ok:boolean,message:string}}
     */
    publish: async function publish(path, data, message) {
      var gh = Store.getGitHub();
      if (!gh.token || !gh.owner || !gh.repo) {
        return { ok: false, message: '未配置 GitHub' };
      }
      var branch = gh.branch || 'main';
      var cleanPath = String(path).replace(/^\/+/, '');
      var url = GH_API + '/repos/' + encodeURIComponent(gh.owner) + '/' +
        encodeURIComponent(gh.repo) + '/contents/' +
        cleanPath.split('/').map(encodeURIComponent).join('/');

      try {
        // 1) 先取当前文件的 sha（文件不存在时 404，仍然可以新建）
        var getRes = await fetch(url + '?ref=' + encodeURIComponent(branch), {
          headers: ghHeaders(gh.token),
          cache: 'no-store'
        });
        var sha = null;
        if (getRes.status === 200) {
          var meta = await safeJSON(getRes);
          sha = meta && meta.sha;
        } else if (getRes.status !== 404) {
          var getErr = await safeJSON(getRes);
          return {
            ok: false,
            message: '读取远端文件失败：' + ((getErr && getErr.message) || ('HTTP ' + getRes.status))
          };
        }

        // 2) PUT 新内容（base64）
        var body = {
          message: message || ('Update ' + cleanPath),
          content: utf8ToBase64(JSON.stringify(data, null, 2) + '\n'),
          branch: branch
        };
        if (sha) body.sha = sha;

        var putRes = await fetch(url, {
          method: 'PUT',
          headers: Object.assign(ghHeaders(gh.token), { 'Content-Type': 'application/json' }),
          body: JSON.stringify(body)
        });
        if (putRes.ok) {
          return { ok: true, message: '已同步到 GitHub（' + branch + '）' };
        }
        var putErr = await safeJSON(putRes);
        return {
          ok: false,
          message: '提交失败：' + ((putErr && putErr.message) || ('HTTP ' + putRes.status))
        };
      } catch (err) {
        return { ok: false, message: '网络错误：' + (err && err.message ? err.message : '未知错误') };
      }
    },

    /**
     * 发布一张图片（base64，不带 data: 前缀）到仓库。
     * @param {string} path 例如 assets/uploads/avatar-123.jpg
     * @param {string} base64 纯 base64
     * @param {string} message commit message
     */
    publishBase64: async function publishBase64(path, base64, message) {
      var gh = Store.getGitHub();
      if (!gh.token || !gh.owner || !gh.repo) {
        return { ok: false, message: '未配置 GitHub' };
      }
      var branch = gh.branch || 'main';
      var cleanPath = String(path).replace(/^\/+/, '');
      var url = GH_API + '/repos/' + encodeURIComponent(gh.owner) + '/' +
        encodeURIComponent(gh.repo) + '/contents/' +
        cleanPath.split('/').map(encodeURIComponent).join('/');

      try {
        var getRes = await fetch(url + '?ref=' + encodeURIComponent(branch), {
          headers: ghHeaders(gh.token),
          cache: 'no-store'
        });
        var sha = null;
        if (getRes.status === 200) {
          var meta = await safeJSON(getRes);
          sha = meta && meta.sha;
        } else if (getRes.status !== 404) {
          var getErr = await safeJSON(getRes);
          return {
            ok: false,
            message: '读取远端文件失败：' + ((getErr && getErr.message) || ('HTTP ' + getRes.status))
          };
        }

        var body = {
          message: message || ('Upload ' + cleanPath),
          content: String(base64 || ''),
          branch: branch
        };
        if (sha) body.sha = sha;

        var putRes = await fetch(url, {
          method: 'PUT',
          headers: Object.assign(ghHeaders(gh.token), { 'Content-Type': 'application/json' }),
          body: JSON.stringify(body)
        });
        if (putRes.ok) {
          return { ok: true, message: '已上传（' + cleanPath + '）' };
        }
        var putErr = await safeJSON(putRes);
        return {
          ok: false,
          message: '上传失败：' + ((putErr && putErr.message) || ('HTTP ' + putRes.status))
        };
      } catch (err) {
        return { ok: false, message: '网络错误：' + (err && err.message ? err.message : '未知错误') };
      }
    },

    /** 清空三份本地覆盖数据并刷新页面 */
    resetLocal: function resetLocal() {
      removeKey(LS.site);
      removeKey(LS.projects);
      removeKey(LS.posts);
      window.location.reload();
    }
  };

  /* ---------------- 内部辅助 ---------------- */

  function fetchJSON(path) {
    return fetch(path + '?v=' + Date.now(), { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status + ' @ ' + path);
        return res.json();
      })
      .catch(function (err) {
        console.warn('[Store] 读取失败，使用内置默认值：' + path, err);
        return null;
      });
  }

  function mergeSite(base, stored) {
    if (!isPlainObject(base)) base = clone(DEFAULT_SITE);
    if (!isPlainObject(stored)) return base;
    return deepMerge(base, stored);
  }

  Store.today = today;
  window.Store = Store;
})();
