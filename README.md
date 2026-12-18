# 弦序

吉他练习室。源码在仓库根目录，不依赖 Next.js。通用版只内置原创练习《山间来信》，可以离线打开。

## 本地使用

需要 Node.js 22。安装依赖后生成单文件页面，用新版 Chrome 或 Edge 打开 `build/Guitar.html`。练习、曲库和转谱都在本机完成，不需要登录。

```bash
git clone https://origin.cursor.com/1007568349/xianxu.git
cd xianxu
npm ci
npm run offline
```

默认分支是 `main`。使用说明见 [START.txt](START.txt)。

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
npx tsx browser.ts build/Guitar.html
npx tsx hand.browser.ts build/Guitar.html
npx tsx pdf.browser.ts build/Guitar.html
```

`pdf.browser.ts` 自己生成测试用 PDF，仓库里没有谱例文件。

## 这段历史从哪里来

提交来自 [ignite](https://origin.cursor.com/1007568349/ignite) 的分支 `cursor/guitar-practice-44a4`，尖端是 `c57e219e3c7b225bf5c04c0f0871c4fd3ba559b1`。用 `git subtree split` 把当时的 `guitar/` 抽成仓库根目录，保留原来的 10 个提交说明、作者和日期。路径变了，所以哈希不同：ignite 的 `c57e219e3c7b` 对应这里的 `d3127fe0702fa1a3a0e17b5c439c46b1fee8b1ee`。ignite 的 `main` 和那条分支都没有改动。

`npm ci` 从「Build Xianxu as a standalone static web app without personal recordings or scores」这次提交起可用。更早的两次提交只有转谱和练习室源码，当时依赖还写在 ignite 根目录的 Next 工程里。

## 没有放进这个仓库的内容

- 晨露谷 Next.js 站点，以及根目录的 `app/`、`components/`、`lib/`、Next 配置。
- 那 10 个提交里同时改过的 ignite 根 `README.md`、根 `package.json` 和根 `package-lock.json`。吉他自己的依赖清单已经在本仓库的 `package.json`。
- 《故乡》原音、用户提供的 PDF 谱、个人曲库。这些本来就不在 git 里，构建出的通用版曲库和录音槽是空的。曲库存在浏览器里，不在 HTML 源码中。
- 密钥。源码里没有密钥，这里也没有提交。

`START.txt` 和 `build.ts` 仍会提到个人对照包的做法。那只是说明。持有自己的文件时，可以在本机重建，不要把产物提交或公开分发：

```bash
python3 reference.py "/path/to/reference.pdf" > /tmp/reference.json
npx tsx build.ts "/path/to/audio.m4a" /tmp/reference.json
```

`reference.py` 只适配那一次五页矢量谱的排版，需要本机的 PyMuPDF。它不是通用识谱器，PDF 和录音不会进入仓库。
