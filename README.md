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

## 管理员模式与站内上传

站点是纯静态页，写操作全部走你自己的 GitHub Token，所以**访客看不到设置/上传/编辑入口，也无法写入仓库**：

1. 首次使用点右上角 **锁图标**，粘贴 GitHub Token，验证有写权限后启用管理模式；Token 只存在这台设备的浏览器（`cks.gh`）。
2. 进入管理后才会出现 **⚙ 设置**、**↑ 上传内容** 和项目卡片的 **编辑**。点 **设置 → 退出管理** 可清除本机 Token，编辑入口立即隐藏。
3. 上传项目/杂谈：内容先写入 localStorage 并在页面立即出现，同时通过 GitHub Contents API 提交到 `content/*.json`，Actions 自动部署，约 1 分钟后所有人可见。
4. **头像、背景、简介、音乐等设置**保存时也会同步：图片会先压到 400KB/900KB 内传到 `assets/uploads/`，再提交 `content/site.json`，所以别人刷新就能看到，不再只是本机效果。
5. 没有 Token 或同步失败时只会保存在本机，页面会明确提示「仅本机 / 同步失败」；本机修改可用设置里的「清除本地修改」还原成仓库版本。

> 说明：访客看不到编辑按钮是界面层；真正的防线是 GitHub 权限——没有该仓库 Contents 写权限的 Token 无法提交。不要把自己的 Token 发到聊天或截图里。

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

- 类型：Fine-grained personal access token（不是 classic token），或带 `repo` 权限的 classic token。
- 仓库访问：只选 `bilibilicsg/homepage`。
- 权限：**Contents → Read and write**（读取 sha、上传图片、提交 JSON 都需要）。
- Token 只保存在当前浏览器的 localStorage（键 `cks.gh`），不会写进网页、`content/*.json` 或仓库。
- 公共电脑用完请在 **设置 → 退出管理** 里清除；站内「清除本地修改」也会清掉它。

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
