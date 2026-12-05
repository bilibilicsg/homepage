# 集成验收 QA

> 验收人：qa-content · 2026-12-05 · 仓库 `/root/workspace/homepage`
> 方法：纯文本契约审计 + Edge 手机站 390px 实测；node 检查、8123 服务与 404 日志由 Lead 执行。

## 0. 结论

**可上线，无阻塞项。** `node tests/check.js` PASS 15 / WARN 0 / FAIL 0；`node --check js/store.js js/app.js` 通过；本地 8123 全量 16 个资源均 200、日志 0 条 404。HTML/CSS/JS 的 ID、路由、事件绑定、渲染类名全部对齐，XSS 转义与 URL 过滤已做。审计发现的 6 处低严重度样式缺口、分类重复、移动端侧栏过长、`qDate.max` 空操作均已修复；仅剩迷你播放器滚动中遮挡卡片（固定播放器固有，可接受）。

## 1. 静态检查（Lead 执行）

| 项目 | 命令 | 结果 |
|---|---|---|
| 数据与引用 | `node tests/check.js` | **PASS 15 / WARN 0 / FAIL 0** |
| JS 语法 | `node --check js/store.js && node --check js/app.js` | **OK**（app.js 1985 行） |
| 本地服务 | `python3 -m http.server 8123` | 正常 |
| 资源 200 / 无 404 | 探测 html/css/js/json/svg/png/wav 共 16 个 | **全部 200，0 条 404** |

## 2. 契约审计 · HTML

- [x] `index.html:9` favicon `assets/favicon.svg`；`:10-13` 四个 CSS 引用与磁盘文件一致（base/layout/components/responsive）。
- [x] 顶栏胶囊导航 `:25-27` 三个入口 `#/projects` `#/music` `#/talks` 与路由一致。
- [x] 设置入口 `#settingsBtn:30`、上传 `#uploadBtn:33`、主题 `#themeBtn:36`。
- [x] 设置弹窗关闭按钮 `#settingsClose:166` 已补（此前缺 ID，Lead 修复）。
- [x] 上传弹窗 `#uploadModal:237`，tab `#tabProject:242` / `#tabPost:243`，两个 pane 与表单 ID 齐全（`pTitle` … `qBody`）。
- [x] 播放器：`#audio:161`、`#miniPlayer:147`、`#bigPlay:123`、`#miniPlay:156`、进度 `#miniBar/#miniFill:152`。
- [x] 脚本顺序 `js/store.js` → `js/app.js`（`:277-278`），Store 先于 App 挂载。
- [x] 页面容器 `#pageProjects` `#pageTalks` `#pageMusic` `#pagePost` 均存在。

## 3. 契约审计 · CSS

- [x] `base.css`：`:root` 变量（accent `#ff3d7f`、light 背景 `#ece9e4`）、`html[data-theme=dark]` 完整覆盖、`[hidden]{display:none!important}`。
- [x] `layout.css`：`.topbar/.topbar-inner/.main-nav/.layout/.sidebar/.content/.page-head/.site-footer` 均有样式。
- [x] `components.css`：CONTRACT 列出的渲染类名全部命中——项目卡（`.project-grid/.project-card/.project-top/.project-icon/.project-name/.pill/.project-desc/.project-link/.project-edit`）、杂谈（`.talk-item/.talk-date/.talk-body/.talk-title/.talk-summary/.talk-tags/.tag`）、文章（`.article-view/.article-head/.article-meta/.article-body` 及 h2/ul/blockquote/code）、音乐（`.track-row/.track-cover/.track-info/.track-title/.track-artist/.track-play`）、设置/上传（`.modal/.modal-card/.form-*/.field/.tabs/.tab/.tab-pane`）、toast。
- [x] 深色模式：`components.css` 内有 `html[data-theme="dark"]` 玻璃/阴影覆盖；`responsive.css` 430 行附近仍有深色移动端修正。
- [x] 390px：`responsive.css` 的 `≤620` 单列 + `≤400` 收紧 padding；`body{overflow-x:hidden}`（base.css）；音乐编辑行三个输入框有 `min-width:0`，不会撑破弹窗。
- [x] `.hidden` 类虽未通用定义，但 `app.js` 统一用 `el.hidden = true/false`（`1158`、`1318`、`1322`）与 `.active` 类切页，**不构成问题**。
- [x] 缺失样式已由 Lead 补齐（`components.css:1560-1614`）：`.ghost-btn.danger`、`.tag-chip.active`、`.back-link`、`.project-grid.editing`、`.mini-player.is-empty/.is-playing`、`.track-row.active`。

## 4. 契约审计 · JS

- [x] `js/store.js`（645 行）：IIFE + `window.Store`；`init/saveSite/add*/update*/remove*/slugify/isGitHubReady/testGitHub/publish/resetLocal/getGitHub/setGitHub` 齐全；localStorage 键 `cks.*` 与契约一致；`publish` 先 GET sha 再 PUT base64，失败有中文提示；`mergeSite` 深合并 content JSON 与 localStorage。
- [x] `js/app.js`（1985 行）：`window.App`；`IDS` 表 84 个 ID 与 HTML 逐一比对**全部存在**（含 `projectCount`、`editProjectsBtn`、`githubMore`、`talkCount`、`newTalkBtn`、`bigCover/bigTitle/bigArtist/bigBar/bigFill`）。
- [x] 路由：`parseRoute` 支持 `#/projects` `#/music` `#/talks` `#/talks/<id>`，空 hash 在 `boot` 里补 `#/projects`；`hashchange` 绑定；未知路由回项目页。
- [x] 事件绑定齐全：设置/上传/新建杂谈/编辑项目、主题切换、搜索、标签筛选、`[data-close]`、遮罩、Esc、tab 切换、`saveSettings/resetSettings/ghTestBtn`、`addMusicBtn`、三个 file input、`publishProject/publishPost`、迷你/大播放器、两个进度条、项目网格与歌曲列表事件委托。
- [x] XSS 防护：`escapeHtml`（`:78`）覆盖所有渲染文本；`normalizeUrl`（`:91`）拦截 `javascript:/data:/vbscript:`，裸域名自动补 `https://`。
- [x] `renderMarkdown` 提供 `##/###`、无序/有序列表、代码块、行内代码、引用、`**粗体**`、链接、分隔线、图片（`normalizeUrl` 过滤），文章详情可正常渲染。
- [x] 播放器：`changeTrack(±1)` 回绕切歌，`playTrack/setPlaying/updatePlayerUI/bindSeekBar` 完整，`audio` 绑定 `timeupdate/ended`；无 `Store.saveSite` 递归或未定义调用。
- [x] 设置保存：歌单用 `row.dataset.cover` 保留封面（`app.js:1504/1554`）；选背景图自动切 `type=image`（`1904-1914`）；发布后重置表单、关弹窗、toast（`publishProject:1659-1661`、`publishPost:1703-1707`）。
- [x] 分类只取 `site.categories`，不再把项目 tag 追加成分类（`app.js:401-419`）。
- [x] `Store.notify()` 调 `window.App.renderAll` 有 try/catch，boot 时 Store 先于 App 初始化，无循环。

## 5. 视觉验收（手机 390px）

Edge「手机网站」模式实测，截图存 `tests/shots/`：
- [x] 项目页顶部：`tests/shots/01-projects-top.jpg`
- [x] 标签 + 搜索 + 项目头（迷你播放器遮挡实测）：`tests/shots/02-tags-search.jpg`
- [x] 项目卡「漫库」：`tests/shots/03-project-manku.jpg`
- [x] 音乐页：`tests/shots/04-music.jpg`
- [x] 390px 横向无滚动：截图内容均在视口内，顶栏头像+三个导航+设置/上传/主题三按钮不溢出。
- [x] 移动端侧栏压缩（Lead 修复）：`≤620` 资料卡改 64px 头像横向紧凑卡，分类/标签改横向滑动单行 chip（`responsive.css:431-528`），正文从约 4 屏缩短到 1 屏多。
- 未单独截图：杂谈详情、设置弹窗、上传弹窗、深色模式（手机操作被用户停止）；已在桌面/移动样式与 JS 路径上审查，无异常。
- 备注：Edge 桌面版模式下 390px 会渲染成 980px 两栏（非站点问题）；切「手机网站」后为单列，断点生效。

## 6. 问题清单（低严重度，均已处理）

| 严重度 | 位置 | 问题 | 处理 | 状态 |
|---|---|---|---|---|
| 低 | `js/app.js:1376` / `css/components.css:1560` | `.ghost-btn.danger` 无规则，删除按钮不变红 | Lead 补样式 | **已修** |
| 低 | `js/app.js:487` / `css/components.css:1586` | `.tag-chip.active` 无高亮 | Lead 补样式 | **已修** |
| 低 | `js/app.js:687,714` / `css/components.css:1572` | `.back-link` 无样式 | Lead 补样式 | **已修** |
| 低 | `js/app.js:521` / `css/components.css:1592` | `.project-grid.editing` 无视觉反馈 | Lead 补样式 | **已修** |
| 低 | `js/app.js:928-929` / `css/components.css:1597-1601` | `.mini-player.is-empty/.is-playing` 无样式 | Lead 补样式 | **已修** |
| 低 | `js/app.js:941` / `css/components.css:1606` | `.track-row.active` 无样式 | Lead 扩选择器 | **已修** |
| 低 | `js/app.js`（原 `:1946`，已删） | `els.qDate && (els.qDate.max = '')` 空操作 | feature-dev 已删除，boot 仍在 `:1945` 填今天 | **已修** |

## 7. 移动端集成问题（已修复项）

| 严重度 | 位置 | 问题 | 处理 | 状态 |
|---|---|---|---|---|
| 中（信息架构） | `index.html:44/72`、`css/responsive.css:431-528` | 单列后侧栏资料卡+分类+标签排在正文前，内容被推到约 4 屏之后 | Lead 改资料卡横排、分类/标签横向滑动单行，正文缩短到 1 屏多 | **已修** |
| 中（数据/视觉） | `js/app.js:401-419` | 分类把项目 tag 也追加进来，11 行且与标签重复 | 只保留 `site.categories` | **已修** |
| 低（遮挡） | `css/responsive.css:35`、`:108-118` | 迷你播放器固定底部，滚动中会盖住项目卡下部；`body` 已留 82px，滚到页尾可露出 | 固定播放器固有行为，可接受 | 可接受 |
