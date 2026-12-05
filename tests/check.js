#!/usr/bin/env node
/**
 * 站点零依赖自检：node tests/check.js
 *
 * 覆盖：
 *  - content/site.json / projects.json / posts.json 必填字段
 *  - 项目与杂谈 ID 唯一、日期格式
 *  - index.html 引用的本地 CSS / JS 文件存在
 *  - CONTRACT.md 列出的 DOM ID 在 index.html 中齐全
 *  - 种子文章具备 Markdown 结构（## / 列表 / 代码块 / 引用）
 *
 * 输出 PASS / WARN / FAIL，有 FAIL 时退出码为 1。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
let passed = 0;
let warned = 0;
let failed = 0;

function pass(msg) {
  passed += 1;
  console.log('PASS  ' + msg);
}

function warn(msg) {
  warned += 1;
  console.log('WARN  ' + msg);
}

function fail(msg) {
  failed += 1;
  console.log('FAIL  ' + msg);
}

function readText(rel) {
  try {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
  } catch (err) {
    return null;
  }
}

function readJson(rel) {
  const text = readText(rel);
  if (text === null) {
    fail(rel + ' 不存在');
    return null;
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    fail(rel + ' 不是合法 JSON：' + err.message);
    return null;
  }
}

function isStr(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function isStrArray(value) {
  return Array.isArray(value) && value.every(isStr);
}

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isHttpUrl(value) {
  return isStr(value) && /^https?:\/\/[^\s]+$/i.test(value);
}

function exists(rel) {
  try {
    fs.accessSync(path.join(ROOT, rel));
    return true;
  } catch (err) {
    return false;
  }
}

function checkIdList(list, name) {
  const ids = new Set();
  list.forEach(function (id) {
    if (ids.has(id)) {
      fail(name + ' 中 ID 重复列出：' + id);
    }
    ids.add(id);
  });
}

/* ------------------------------------------------------------------ */
/* 1. site.json                                                        */
/* ------------------------------------------------------------------ */
console.log('\n# content/site.json');
{
  const site = readJson('content/site.json');
  if (site) {
    if (!site.site || typeof site.site !== 'object') {
      fail('site.site 缺失或不是对象');
    } else {
      const meta = site.site;
      ['title', 'description', 'github', 'footer'].forEach(function (key) {
        if (!isStr(meta[key])) fail('site.site.' + key + ' 必须是非空字符串');
      });
      if (!/^#[0-9a-f]{6}$/i.test(meta.accent || '')) {
        fail('site.site.accent 必须是 #RRGGBB，实际：' + meta.accent);
      } else {
        pass('site.site.accent = ' + meta.accent);
      }
      if (meta.theme !== 'light' && meta.theme !== 'dark') {
        fail('site.site.theme 必须是 light / dark');
      }
      pass('site.site 基础字段完整');
    }

    if (!site.profile || typeof site.profile !== 'object') {
      fail('site.profile 缺失或不是对象');
    } else {
      ['name', 'avatar', 'bio'].forEach(function (key) {
        if (!isStr(site.profile[key])) fail('site.profile.' + key + ' 必须是非空字符串');
      });
      if (!Array.isArray(site.profile.socials)) {
        fail('site.profile.socials 必须是数组');
      } else {
        site.profile.socials.forEach(function (social, index) {
          if (!isStr(social.label) || !isStr(social.icon) || !isStr(social.url)) {
            fail('site.profile.socials[' + index + '] 需要 label / icon / url');
          }
        });
      }
      pass('site.profile 字段完整（' + site.profile.socials.length + ' 个社交链接）');
    }

    if (!site.background || ['image', 'gradient', 'color'].indexOf(site.background.type) === -1) {
      fail('site.background.type 必须是 image / gradient / color');
    } else {
      ['image', 'gradient', 'color'].forEach(function (key) {
        if (!isStr(site.background[key])) fail('site.background.' + key + ' 必须是非空字符串');
      });
      if (!isNumber(site.background.overlay) || site.background.overlay < 0 || site.background.overlay > 1) {
        fail('site.background.overlay 必须是 0-1 的数字');
      }
      if (!isNumber(site.background.blur) || site.background.blur < 0) {
        fail('site.background.blur 必须是非负数字');
      }
      pass('site.background 字段完整（type=' + site.background.type + '）');
    }

    if (!site.music || typeof site.music !== 'object') {
      fail('site.music 缺失或不是对象');
    } else {
      if (typeof site.music.autoplay !== 'boolean') fail('site.music.autoplay 必须是布尔值');
      if (!isNumber(site.music.volume) || site.music.volume < 0 || site.music.volume > 1) {
        fail('site.music.volume 必须是 0-1 的数字');
      }
      if (!Array.isArray(site.music.playlist) || site.music.playlist.length === 0) {
        fail('site.music.playlist 必须是非空数组');
      } else {
        site.music.playlist.forEach(function (track, index) {
          ['title', 'artist', 'src'].forEach(function (key) {
            if (!isStr(track[key])) fail('site.music.playlist[' + index + '].' + key + ' 必须是非空字符串');
          });
        });
        pass('site.music 播放列表 ' + site.music.playlist.length + ' 首');
      }
    }

    if (!site.stats || typeof site.stats !== 'object') {
      fail('site.stats 缺失或不是对象');
    } else {
      ['visits', 'visitors'].forEach(function (key) {
        if (!isNumber(site.stats[key]) || site.stats[key] < 0) {
          fail('site.stats.' + key + ' 必须是非负数字');
        }
      });
    }

    if (!Array.isArray(site.categories) || site.categories.length === 0) {
      fail('site.categories 必须是非空数组');
    } else {
      site.categories.forEach(function (category, index) {
        if (!isStr(category.name) || !isNumber(category.count)) {
          fail('site.categories[' + index + '] 需要 name 与 count');
        }
      });
    }

    if (!isStrArray(site.tags) || site.tags.length === 0) {
      fail('site.tags 必须是非空字符串数组');
    }

    const localAssets = [site.profile && site.profile.avatar, site.background && site.background.image]
      .concat(((site.music && site.music.playlist) || []).map(function (track) { return track.src; }));
    localAssets.forEach(function (asset) {
      if (isStr(asset) && !/^(https?:)?\/\//i.test(asset) && !exists(asset)) {
        warn('引用的本地资源不存在：' + asset);
      }
    });
  }
}

/* ------------------------------------------------------------------ */
/* 2. projects.json                                                    */
/* ------------------------------------------------------------------ */
console.log('\n# content/projects.json');
{
  const projects = readJson('content/projects.json');
  if (projects !== null) {
    if (!Array.isArray(projects) || projects.length === 0) {
      fail('projects.json 必须是非空数组');
    } else {
      const ids = new Set();
      projects.forEach(function (project, index) {
        const where = 'projects[' + index + ']';
        ['id', 'title', 'tag', 'description', 'url', 'icon'].forEach(function (key) {
          if (!isStr(project[key])) fail(where + '.' + key + ' 必须是非空字符串');
        });
        if (typeof project.repo !== 'string') fail(where + '.repo 必须是字符串（可为空）');
        if (!isStrArray(project.highlights)) fail(where + '.highlights 必须是字符串数组');
        if (isStr(project.id)) {
          if (ids.has(project.id)) fail('项目 ID 重复：' + project.id);
          ids.add(project.id);
        }
        if (!isHttpUrl(project.url)) fail(where + '.url 必须是 http(s) 链接');
        if (project.repo && !isHttpUrl(project.repo)) fail(where + '.repo 必须为空或 http(s) 链接');
      });
      pass('projects.json：' + projects.length + ' 个项目，ID 唯一，字段完整');
    }
  }
}

/* ------------------------------------------------------------------ */
/* 3. posts.json                                                       */
/* ------------------------------------------------------------------ */
console.log('\n# content/posts.json');
{
  const posts = readJson('content/posts.json');
  if (posts !== null) {
    if (!Array.isArray(posts) || posts.length === 0) {
      fail('posts.json 必须是非空数组');
    } else {
      const ids = new Set();
      posts.forEach(function (post, index) {
        const where = 'posts[' + index + ']';
        ['id', 'title', 'date', 'summary', 'body'].forEach(function (key) {
          if (!isStr(post[key])) fail(where + '.' + key + ' 必须是非空字符串');
        });
        if (!isStrArray(post.tags)) fail(where + '.tags 必须是字符串数组');
        if (isStr(post.id)) {
          if (ids.has(post.id)) fail('杂谈 ID 重复：' + post.id);
          ids.add(post.id);
        }
        if (isStr(post.date)) {
          const validShape = /^\d{4}-\d{2}-\d{2}$/.test(post.date);
          const parsed = new Date(post.date + 'T00:00:00Z');
          const validDate = !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === post.date;
          if (!validShape || !validDate) {
            fail(where + '.date 必须是合法 YYYY-MM-DD，实际：' + post.date);
          }
        }
        if (isStr(post.body)) {
          if (post.body.length < 300) warn(where + '.body 少于 300 字符');
          if (post.body.length > 900) warn(where + '.body 超过 900 字符');
          if (post.body.indexOf('## ') === -1) fail(where + '.body 缺少 ## 小标题');
          if (!/(^|\n)[-*] /.test(post.body)) fail(where + '.body 缺少无序列表');
          if (post.body.indexOf('```') === -1) fail(where + '.body 缺少代码块');
          if (!/(^|\n)> /.test(post.body)) fail(where + '.body 缺少引用块');
        }
      });
      pass('posts.json：' + posts.length + ' 篇杂谈，ID 唯一，日期合法，Markdown 结构完整');
    }
  }
}

/* ------------------------------------------------------------------ */
/* 4. index.html 引用的本地 CSS / JS                                   */
/* ------------------------------------------------------------------ */
console.log('\n# index.html 资源引用');
const html = readText('index.html');
if (html === null) {
  fail('index.html 不存在');
} else {
  const referenced = [];
  const refPattern = /<(?:link|script)\b[^>]*(?:href|src)=["']([^"']+)["']/gi;
  let match;
  while ((match = refPattern.exec(html)) !== null) {
    const ref = match[1].split(/[?#]/)[0];
    if (/^(https?:)?\/\//i.test(ref)) continue;
    if (/\.(css|js)$/i.test(ref)) referenced.push(ref);
  }
  if (referenced.length === 0) {
    fail('index.html 中没有找到本地 CSS / JS 引用');
  }
  referenced.forEach(function (ref) {
    if (!exists(ref)) {
      fail('index.html 引用的文件不存在：' + ref);
    } else {
      pass('引用存在：' + ref);
    }
  });
}

/* ------------------------------------------------------------------ */
/* 5. CONTRACT.md 列出的 DOM ID                                        */
/* ------------------------------------------------------------------ */
console.log('\n# CONTRACT DOM ID');
const contractIds = [
  // 静态容器
  'projectGrid', 'talkList', 'trackList', 'socials', 'stats', 'sideMusic', 'neteaseBox',
  'neteaseFrame',
  // 页面与标题
  'pageProjects', 'pageTalks', 'pageMusic', 'pagePost', 'projectCount', 'talkCount',
  // 按钮
  'settingsBtn', 'uploadBtn', 'themeBtn', 'editProjectsBtn', 'githubMore', 'searchInput',
  // 播放器
  'audio', 'miniPlayer', 'miniCover', 'miniTitle', 'miniArtist', 'miniPlay', 'miniPrev',
  'miniNext', 'miniBar', 'miniProgress', 'bigCover', 'bigTitle', 'bigArtist', 'bigPlay',
  'bigPrev', 'bigNext', 'bigBar', 'miniFill', 'bigFill',
  // 弹窗
  'settingsModal', 'uploadModal', 'toast',
  // 设置表单
  'setName', 'setBio', 'setAvatarFile', 'setAvatarPreview', 'setBgType', 'setBgImageFile',
  'setBgGradient', 'setBgColor', 'setBgOverlay', 'setAccent', 'setTheme', 'setMusicList',
  'addMusicTitle', 'addMusicArtist', 'addMusicUrl', 'addMusicBtn', 'setNeteaseType',
  'setNeteaseId', 'setGhToken',
  'setGhOwner', 'setGhRepo', 'setGhBranch', 'ghTestBtn', 'ghStatus', 'settingsSave',
  'settingsClose', 'settingsReset',
  // 上传表单
  'tabProject', 'tabPost', 'uploadProjectPane', 'uploadPostPane', 'pTitle', 'pTag', 'pDesc',
  'pUrl', 'pIconFile', 'pHighlights', 'publishProject', 'qTitle', 'qDate', 'qTags',
  'qSummary', 'qBody', 'publishPost', 'publishHint'
];
checkIdList(contractIds, 'CONTRACT 列表');

if (html !== null) {
  const missing = contractIds.filter(function (id) {
    return !new RegExp('(?:^|\\s)id="' + id + '"').test(html);
  });
  if (missing.length > 0) {
    fail('index.html 缺少 CONTRACT 要求的 ID：' + missing.join(', '));
  } else {
    pass('index.html 包含 CONTRACT 全部 ' + contractIds.length + ' 个 ID');
  }

  const seen = new Set();
  const duplicate = new Set();
  const idPattern = /(?:^|\s)id="([^"]+)"/g;
  let idMatch;
  while ((idMatch = idPattern.exec(html)) !== null) {
    if (seen.has(idMatch[1])) duplicate.add(idMatch[1]);
    seen.add(idMatch[1]);
  }
  if (duplicate.size > 0) {
    warn('index.html 中 ID 重复：' + Array.from(duplicate).join(', '));
  } else {
    pass('index.html 中 ID 无重复（共 ' + seen.size + ' 个）');
  }
}

/* ------------------------------------------------------------------ */
/* 汇总                                                                */
/* ------------------------------------------------------------------ */
console.log('\n----------------------------------------');
console.log('PASS ' + passed + '  |  WARN ' + warned + '  |  FAIL ' + failed);
if (failed > 0) {
  console.log('结果：FAIL');
  process.exitCode = 1;
} else {
  console.log('结果：PASS');
  process.exitCode = 0;
}
