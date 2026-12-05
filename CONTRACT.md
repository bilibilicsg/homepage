# 站点实现契约（Lead 固定，勿擅改）

纯静态、零构建依赖。部署在 GitHub Pages 仓库根目录。

## 文件归属（写操作必须守边界）
- Lead：`index.html`、`CONTRACT.md`、`.github/workflows/deploy.yml`、最终集成与部署
- layout-dev：`css/**`、`assets/bg.svg`、`assets/favicon.svg`（只改样式/视觉，不改 HTML/JS）
- feature-dev：`js/**`（`js/store.js`、`js/app.js`）
- qa-content：`content/**`、`tests/**`、`README.md`

## 页面结构（已写在 index.html，选择器必须对应）
路由（hash）：
- `#/projects`（默认）→ `#pageProjects`
- `#/music` → `#pageMusic`
- `#/talks` → `#pageTalks`
- `#/talks/<postId>` → 显示 `#pagePost` 详情，返回 `#/talks`

静态容器 ID：`#projectGrid` `#talkList` `#trackList` `#socials` `#stats` `#sideMusic` `#neteaseBox` `#neteaseFrame`
页面元素：`#pageProjects` `#pageTalks` `#pageMusic` `#pagePost`（带 `.page` class，JS 用 `hidden`/`.active` 切换）
标题：`#projectCount` `#talkCount`
按钮：`#settingsBtn` `#uploadBtn` `#themeBtn` `#editProjectsBtn` `#githubMore` `#searchInput`
播放器 ID：`#audio` `#miniPlayer` `#miniCover` `#miniTitle` `#miniArtist` `#miniPlay` `#miniPrev` `#miniNext` `#miniBar` `#miniProgress`，大播放器 `#bigCover` `#bigTitle` `#bigArtist` `#bigPlay` `#bigPrev` `#bigNext` `#bigBar`，进度条 `#miniFill` `#bigFill`
弹窗：`#settingsModal` `#uploadModal`（`.modal` → 加 `.open` 显示），`#toast`
设置表单 ID：`#setName` `#setBio` `#setAvatarFile` `#setAvatarPreview` `#setBgType` `#setBgImageFile` `#setBgGradient` `#setBgColor` `#setBgOverlay` `#setAccent` `#setTheme` `#setMusicList` `#addMusicTitle` `#addMusicArtist` `#addMusicUrl` `#addMusicBtn` `#setNeteaseType` `#setNeteaseId` `#setGhToken` `#setGhOwner` `#setGhRepo` `#setGhBranch` `#ghTestBtn` `#ghStatus` `#ghLogout` `#settingsSave` `#settingsClose` `#settingsReset`
- 管理员登录：`#adminBtn` `#loginModal` `#loginToken` `#loginStatus` `#loginSubmit`；`body.owner` 时才显示设置/上传/编辑入口。
上传表单 ID：`#tabProject` `#tabPost` `#uploadProjectPane` `#uploadPostPane` `#pTitle` `#pTag` `#pDesc` `#pUrl` `#pIconFile` `#pHighlights` `#publishProject` `#qTitle` `#qDate` `#qTags` `#qSummary` `#qBody` `#publishPost` `#publishHint`

## 渲染出的 DOM 类名（CSS 依赖，必须一致）
项目卡：
```html
<article class="project-card" data-id="...">
  <div class="project-top">
    <div class="project-icon">img 或 emoji</div>
    <div class="project-name">名称</div>
    <span class="pill">标签</span>
  </div>
  <p class="project-desc">描述</p>
  <a class="project-link" href="..." target="_blank" rel="noopener">↗ Website</a>
  <button class="project-edit" data-id="...">编辑</button>
</article>
```
杂谈条目：
```html
<article class="talk-item" data-id="...">
  <div class="talk-date">2026-12-05</div>
  <div class="talk-body">
    <h3 class="talk-title"><a href="#/talks/ID">标题</a></h3>
    <p class="talk-summary">摘要</p>
    <div class="talk-tags"><span class="tag">标签</span></div>
  </div>
</article>
```
文章详情：`<article class="article-view"><div class="article-head"><h1>..</h1><div class="article-meta">..</div></div><div class="article-body">..</div></article>`
音乐列：`<div class="track-row" data-index="0"><div class="track-cover">♪</div><div class="track-info"><b class="track-title">..</b><span class="track-artist">..</span></div><button class="track-play">播放</button></div>`
分类：`<div class="cat-row"><span class="cat-name">..</span><span class="cat-count">5</span></div>`
标签：`<button class="tag-chip">..</button>`
社交：`<a class="social-btn" href=".." title="..">..</a>`

## 数据格式（content/*.json，站点 fetch 读取）
`content/site.json`:
```json
{
  "site": {"title":"厨神根","description":"...","accent":"#ff3d7f","theme":"light","github":"https://github.com/bilibilicsg","footer":"© 2026 厨神根"},
  "profile": {"name":"厨神根","avatar":"assets/avatar.png","bio":"...","socials":[{"label":"GitHub","icon":"github","url":"..."}]},
  "background": {"type":"image","image":"assets/bg.svg","gradient":"...","color":"#ece9e4","overlay":0.15,"blur":0},
  "music": {"autoplay":false,"volume":0.6,"netease":{"type":"","id":""},"playlist":[{"title":"..","artist":"..","src":"assets/music/ambient.wav","cover":""}]},
  "stats": {"visits":19415,"visitors":5954},
  "categories": [{"name":"项目","count":7}],
  "tags": ["Flutter","Android"]
}
```
`content/projects.json`: `[{"id","title","tag","description","url","repo","icon","highlights":[]}]`
`content/posts.json`: `[{"id","title","date":"YYYY-MM-DD","summary","tags":[],"body":"markdown"}]`

## Store API（js/store.js，挂 window.Store，全部 async 或同步返回值）
- `Store.init()`：并行 fetch 三份 JSON，读取 localStorage 覆盖（键 `cks.site`/`cks.projects`/`cks.posts`），返回 `{site, projects, posts}`；fetch 失败用内置默认值兜底。
- `Store.site` / `Store.projects` / `Store.posts` 属性（合并后的当前数据）。
- `Store.saveSite(patch)`：浅合并并写 localStorage、立刻重渲染。
- `Store.addProject(p)` / `Store.updateProject(id, patch)` / `Store.removeProject(id)`。
- `Store.addPost(p)` / `Store.updatePost(id, patch)` / `Store.removePost(id)`。
- `Store.slugify(text)`。
- `Store.isGitHubReady()`：token+owner+repo 齐全。
- `Store.testGitHub()`：GET repo，返回 `{ok, message}`。
- `Store.publish(path, data, message)`：有 token 时 PUT 到 GitHub Contents API（先 GET sha）；成功返回 `{ok:true}`；失败 `{ok:false,message}`。
- `Store.resetLocal()`：清三个 localStorage 键并 reload。
- GitHub 配置存 localStorage `cks.gh = {token,owner,repo,branch}`（token 绝不写进仓库/内容 JSON）。

## 行为要求
- 数据变化后 `App.renderAll()` 重渲染；上传/发布成功后 toast 提示并刷新当前页。
- 发布：先写本地（立即生效），若 GitHub 已配置则同时提交对应 content 文件；未配置则提示「已保存到本机，配置 GitHub 后可同步上线」。
- 搜索框按标题/描述/标签实时过滤项目与杂谈（简单包含匹配）。
- 主题：`document.documentElement.dataset.theme = light|dark`；accent 写入 CSS 变量 `--accent`。
- 背景：`#bg` 应用 image/gradient/color，`--bg-overlay` 控制遮罩。
- 音乐：循环播放，支持上一首/下一首/进度拖动/音量（localStorage 记忆）。
- 移动端 ≤860px：侧栏变顶部卡片，播放器变底部横条，项目卡单列。
