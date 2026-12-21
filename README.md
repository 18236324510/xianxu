# 弦序

吉他练习室。源码按职责放在 `src/`、`scripts/` 和 `tests/` 中，不依赖 Next.js。通用版只内置原创练习《山间来信》，可以离线打开。

## 工程目录

- `src/`：练习室 UI、样式、音频与乐谱引擎、曲库及分享解析。
- `scripts/`：离线/托管构建、本地服务和个人参考谱工具。
- `tests/`：单元测试、浏览器回归测试及合成测试数据。
- `api/`：Vercel API 入口，保留 `/api/share` 路由。
- `docs/`：使用说明。
- `build/`、`public/`：生成目录，不提交到 Git。

这次整理只移动文件并同步引用，不变更业务逻辑、依赖版本、存储键和构建产物路径。所有命令仍从仓库根目录执行。

## 本地使用

需要 Node.js 22。安装依赖后生成单文件页面，用新版 Chrome 或 Edge 打开 `build/Guitar.html`。练习、曲库和转谱都在本机完成，不需要登录。

```bash
git clone https://github.com/18236324510/xianxu.git
cd xianxu
npm ci
npm run offline
```

默认分支是 `main`。使用说明见 [START.txt](docs/START.txt)。

网页版在本机同时提供静态页和分享查询：

```bash
npm run build
npm start
```

浏览器打开 http://127.0.0.1:8182/ 。`npm run build` 拒绝传入私人音频或谱例。分享链接只在点击制谱后联网。

```bash
npm test
```

浏览器测试需要本机 Google Chrome，以及未写入依赖清单的 Playwright。在仓库根目录执行：

```bash
npm install --no-save playwright
npx tsx tests/browser.ts build/Guitar.html
npx tsx tests/hand.browser.ts build/Guitar.html
npx tsx tests/pdf.browser.ts build/Guitar.html
```

也可执行 `npm run test:browser` 顺序运行上述三个测试；先执行 `npm run offline` 生成页面。

`tests/pdf.browser.ts` 自己生成测试用 PDF，仓库里没有谱例文件。

## 这段历史从哪里来

提交来自 [ignite](https://origin.cursor.com/1007568349/ignite) 的分支 `cursor/guitar-practice-44a4`，尖端是 `c57e219e3c7b225bf5c04c0f0871c4fd3ba559b1`。用 `git subtree split` 把当时的 `guitar/` 抽成仓库根目录，保留原来的 10 个提交说明、作者和日期。路径变了，所以哈希不同：ignite 的 `c57e219e3c7b` 对应这里的 `d3127fe0702fa1a3a0e17b5c439c46b1fee8b1ee`。ignite 的 `main` 和那条分支都没有改动。

`npm ci` 从「Build Xianxu as a standalone static web app without personal recordings or scores」这次提交起可用。更早的两次提交只有转谱和练习室源码，当时依赖还写在 ignite 根目录的 Next 工程里。

## 没有放进这个仓库的内容

- 晨露谷 Next.js 站点，以及根目录的 `app/`、`components/`、`lib/`、Next 配置。
- 那 10 个提交里同时改过的 ignite 根 `README.md`、根 `package.json` 和根 `package-lock.json`。吉他自己的依赖清单已经在本仓库的 `package.json`。
- 《故乡》原音、用户提供的 PDF 谱、个人曲库。这些本来就不在 git 里，构建出的通用版曲库和录音槽是空的。曲库存在浏览器里，不在 HTML 源码中。
- 密钥。源码里没有密钥，这里也没有提交。

`docs/START.txt` 和 `scripts/build.ts` 仍会提到个人对照包的做法。那只是说明。持有自己的文件时，可以在本机重建，不要把产物提交或公开分发：

```bash
python3 scripts/reference.py "/path/to/reference.pdf" > /tmp/reference.json
npx tsx scripts/build.ts "/path/to/audio.m4a" /tmp/reference.json
```

`reference.py` 只适配那一次五页矢量谱的排版，需要本机的 PyMuPDF。它不是通用识谱器，PDF 和录音不会进入仓库。

## 在线部署

- Vercel：前端和 `/api/share` 后端，生产分支为 `release-vercel`。
- GitHub Pages：静态前端，同一发布分支由 `.github/workflows/pages.yml` 自动构建并发布；分享解析调用 Vercel。
- Pages 构建：`npx tsx scripts/build.ts --pages`，输出仍为 `public/index.html`。此模式不接受个人素材。
- Pages 与 Vercel 是不同站点来源，浏览器内的曲库不会自动共享；切换前请按需导出备份。

Pages 的后端仅放行 `https://18236324510.github.io`，不启用任意来源跨域。
