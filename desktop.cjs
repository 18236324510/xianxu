const { app, BrowserWindow, Menu, session, dialog, shell, systemPreferences } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const isMac = process.platform === 'darwin'
app.setName('弦序')
const page = path.join(__dirname, 'index.html')
const url = pathToFileURL(page).href
let win
function create() {
  win = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 900,
    minHeight: 665,
    backgroundColor: '#f6f6f4',
    title: '弦序 · 吉他练习室',
    show: false,
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: !isMac,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())
  win.once('ready-to-show', () => win.show())
  win.on('closed', () => {
    win = null
  })
  win.loadFile(page)
}
app.whenReady().then(() => {
  const ses = session.defaultSession
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_, cb) =>
    cb({ cancel: true })
  )
  ses.setPermissionCheckHandler(
    (wc, permission, origin, details) =>
      permission === 'media' && wc?.getURL() === url && details.mediaType === 'audio'
  )
  ses.setPermissionRequestHandler(async (wc, permission, cb, details) => {
    if (
      permission !== 'media' ||
      wc.getURL() !== url ||
      !details.mediaTypes?.includes('audio') ||
      details.mediaTypes.includes('video')
    )
      return cb(false)
    try {
      cb(!isMac || (await systemPreferences.askForMediaAccess('microphone')))
    } catch {
      cb(false)
    }
  })
  ses.on('will-download', (e, item, wc) => {
    if (
      wc.getURL() !== url ||
      !item.getURL().startsWith('blob:') ||
      !/[.](mid|musicxml)$/i.test(item.getFilename())
    )
      return e.preventDefault()
    item.setSaveDialogOptions({
      title: '导出吉他谱',
      defaultPath: path.join(app.getPath('downloads'), path.basename(item.getFilename())),
    })
  })
  const action = (label, selector, accelerator) => ({
    label,
    accelerator,
    click() {
      win?.webContents.executeJavaScript('document.querySelector(\'[data-act="' + selector + '"]\')?.click()')
    },
  })
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(isMac
        ? [
            {
              label: '弦序',
              submenu: [
                { role: 'about', label: '关于弦序' },
                { type: 'separator' },
                { role: 'hide', label: '隐藏弦序' },
                { role: 'quit', label: '退出弦序' },
              ],
            },
          ]
        : []),
      {
        label: '文件',
        submenu: [
          action('导入音频', 'import', 'CmdOrCtrl+O'),
          action('导出', 'export', 'CmdOrCtrl+E'),
          { role: 'close', label: '关闭窗口' },
        ],
      },
      {
        label: '编辑',
        submenu: ['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].map((role, i) => ({
          role,
          label: ['撤销', '重做', '剪切', '拷贝', '粘贴', '全选'][i],
        })),
      },
      {
        label: '窗口',
        submenu: [
          { role: 'minimize', label: '最小化' },
          { role: 'togglefullscreen', label: '切换全屏' },
        ],
      },
      { label: '帮助', submenu: [action('读谱指南', 'guide'), action('快捷键', 'keys')] },
    ])
  )
  create()
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) create()
  })
})
app.on('window-all-closed', () => {
  if (!isMac) app.quit()
})
