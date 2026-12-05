# 厨神根的小站

纯静态个人主页：项目、音乐和杂谈。没有构建步骤，没有后端，改完推上 GitHub 就发布。

## 目录结构

```text
homepage/
├─ index.html            页面骨架（ID / 选择器与 CONTRACT.md 对应）
├─ css/                  样式：base / layout / components / responsive
├─ js/
│  ├─ store.js           数据读取、localStorage 覆盖、GitHub Contents API
│  └─ app.js             路由、渲染、播放器、弹窗与表单
├─ content/
│  ├─ site.json          站点信息、个人资料、背景、音乐、统计
│  ├─ projects.json      项目列表
│  └─ posts.json         杂谈文章（Markdown 正文）
├─ assets/               头像、背景、音频、图标
├─ tests/check.js        零依赖数据与页面校验
└─ CONTRACT.md           页面结构、数据格式与 Store API 契约
```

## 本地预览

在本目录起一个静态服务器（不要直接双击 `index.html`，`fetch` 会被 `file://` 拦住）：

```bash
python3 -m http.server 8000
```

然后打开 <http://127.0.0.1:8000/>。改完文件刷新即可，无需重新构建。

## 在站内上传

右上角 **↑ 上传内容** 可以发布项目或杂谈：

1. 选择「上传项目」或「发布杂谈」，填好表单后点发布。
2. 内容先写入浏览器 localStorage 并立即出现在页面上，刷新不会丢。
3. 在 **设置 → GitHub 同步** 里填好 token / owner / repo / branch 后，发布会同时通过 GitHub Contents API 提交到 `content/` 下的 JSON，Actions 随后自动部署上线。
4. 没有配置 GitHub 时只会保存在本机，页面会提示「已保存到本机，配置 GitHub 后可同步上线」。

> 设置里的「清除本地修改」会清掉 localStorage 覆盖，恢复成仓库里的 `content/*.json`。

## 音乐与网易云

- 左侧栏顶部的「音乐」卡片就是播放器：桌面端固定在左栏，手机端变成底部横条。
- 默认播放 `assets/music/` 里的本地音频，歌单可在 **设置 → 背景音乐** 里增删。
- 想听网易云：**设置 → 网易云音乐**，类型选「单曲」或「歌单」，把分享链接或数字 ID 粘进去保存。站点会使用网易云官方外链播放器，直接放在左栏里。
- 网易云模式开启后，本地迷你播放器和音乐页的本地歌单会自动隐藏，避免两路声音叠在一起；VIP / 版权受限的歌曲可能无法播放。
- 网易云配置存在 `content/site.json` 的 `music.netease`，也可以手动写入。

## GitHub Pages 部署

仓库：`bilibilicsg/homepage`，默认分支 `main`。

1. 把本目录推到仓库根目录。
2. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
3. `.github/workflows/deploy.yml` 会在每次推送到 `main` 时自动发布静态文件。
4. 发布完成后访问 <https://bilibilicsg.github.io/homepage/>。

## 设置里的 GitHub Token

- 类型：Fine-grained personal access token（不是 classic token）。
- 仓库访问：只选 `bilibilicsg/homepage`。
- 权限：**Contents → Read and write**（读取 sha 与提交 JSON 都需要）。
- Token 只保存在当前浏览器的 localStorage（键 `cks.gh`），不会写进网页、`content/*.json` 或仓库。
- 公共电脑用完请在设置里清空并保存；站内「清除本地修改」也会清掉它。

## 数据放在哪

| 内容 | 文件 | 浏览器覆盖键 |
| --- | --- | --- |
| 站点/个人资料/背景/音乐 | `content/site.json` | `cks.site` |
| 项目 | `content/projects.json` | `cks.projects` |
| 杂谈 | `content/posts.json` | `cks.posts` |
| GitHub 配置 | — | `cks.gh` |

渲染时以 `content/*.json` 为底，localStorage 里的修改优先；两者合并后由 `Store` 统一提供给页面。

## 自检

```bash
node tests/check.js
```

校验三份 JSON 的必填字段、ID 唯一性与日期格式，`index.html` 引用的 CSS/JS 是否存在，以及契约要求的 DOM ID 是否齐全。全部通过时退出码为 0。
