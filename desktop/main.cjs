'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, net, protocol, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');

protocol.registerSchemesAsPrivileged([{ scheme: 'xuper', privileges: {
  standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true
} }]);

const info = require('../package.json');
const { createService } = require('./service.cjs');
const iconFile = path.join(__dirname, '..', 'build', 'icon.png');
let windowRef;
let service;
let quitting = false;
let fullscreenRequested = false;
let glassActive = false;
const appearanceFile = () => path.join(app.getPath('userData'), 'appearance.json');
const readGlass = () => { try { return JSON.parse(fs.readFileSync(appearanceFile(), 'utf8')).glass === true; } catch { return false; } };
const pipFile = () => path.join(app.getPath('userData'), 'pip.json');
let autoPip = true;
const pip = (mode) => windowRef?.webContents.executeJavaScript('window.__xuperPip&&window.__xuperPip(' + JSON.stringify(mode) + ')', true)
  .then((reason) => { if (reason) try { fs.appendFileSync(path.join(app.getPath('userData'), 'pip.log'), new Date().toISOString() + ' ' + reason + '\n'); } catch { /* diagnostic only */ } })
  .catch(() => {});
const mac = process.platform === 'darwin';
// Acrylic needs Windows 11 (build 22000+); older Windows keeps the solid window.
const glassSupported = mac || (process.platform === 'win32' && Number(require('node:os').release().split('.')[2]) >= 22000);
function toggleFullscreen() {
  if (!windowRef) return;
  fullscreenRequested = !fullscreenRequested;
  windowRef.setFullScreen(fullscreenRequested);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.setName('Xuper Desktop');
  if (process.platform === 'win32') app.setAppUserModelId('Xuper.Desktop');
  app.setPath('userData', path.join(app.getPath('appData'), 'XuperDesktop'));
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  app.commandLine.appendSwitch('enable-low-end-device-mode');
  app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess');
  app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256');
  app.on('second-instance', () => {
    if (windowRef) { if (windowRef.isMinimized()) windowRef.restore(); windowRef.focus(); }
  });
  app.whenReady().then(start).catch((error) => {
    dialog.showErrorBox('No se pudo abrir Xuper Desktop', error.message);
    app.quit();
  });
}

async function start() {
  process.env.XUPER_FFMPEG_PATH = require('../service/ffmpeg-path.js')();
  process.env.XUPER_DESKTOP_TRANSCODE = '1';

  const root = path.resolve(app.getAppPath(), 'ui');
  protocol.handle('xuper', (request) => {
    const url = new URL(request.url);
    if (url.hostname !== 'app') return new Response('Not found', { status: 404 });
    let file;
    try { file = path.resolve(root, '.' + decodeURIComponent(url.pathname || '/index.html')); }
    catch { return new Response('Bad path', { status: 400 }); }
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return new Response('Not found', { status: 404 });
    }
    return net.fetch(pathToFileURL(file).href);
  });

  service = createService();
  const trusted = (event) => event.sender === windowRef?.webContents &&
    event.senderFrame?.url?.startsWith('xuper://app/');

  ipcMain.handle('desktop:service', (event, method, parameters) => {
    if (!trusted(event) || typeof method !== 'string' || !service.methods.includes(method)) {
      return { returnValue: false, errorText: 'Operación no permitida' };
    }
    if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters) ||
        JSON.stringify(parameters).length > 65536) parameters = {};
    return service.call(method, parameters);
  });
  ipcMain.handle('desktop:fullscreen', (event) => {
    if (trusted(event)) toggleFullscreen();
  });
  // A translucent window can only be created as such, so the choice applies on the next start.
  ipcMain.handle('desktop:glass', (event, on) => {
    if (!trusted(event)) return false;
    try { fs.writeFileSync(appearanceFile(), JSON.stringify({ glass: on === true })); } catch { /* best effort */ }
    return (on === true) !== glassActive;
  });
  ipcMain.handle('desktop:info', (event) => trusted(event) ? {
    version: info.version, platform: process.platform, arch: process.arch,
    independent: true, upstream: info.upstream.commit, glass: glassActive, glassSupported
  } : null);

  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => callback(permission === 'fullscreen'));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'fullscreen');

  if (process.platform === 'darwin' && fs.existsSync(iconFile)) app.dock.setIcon(iconFile);
  glassActive = glassSupported && readGlass();
  if (glassActive) nativeTheme.themeSource = 'dark';
  const glassOptions = process.platform === 'darwin'
    ? { backgroundColor: '#00000000', vibrancy: 'under-window', visualEffectState: 'active' }
    : { backgroundColor: '#00000000', backgroundMaterial: 'acrylic' };
  windowRef = new BrowserWindow({
    title: 'Xuper Desktop', width: 1360, height: 840, minWidth: 960, minHeight: 600,
    backgroundColor: '#0e1016', ...(glassActive ? glassOptions : {}), show: false, icon: iconFile,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      // Keep the decoder and playback timers active while the user minimizes
      // the window or switches to another app. Closing still shuts media down.
      backgroundThrottling: false,
      spellcheck: false, webSecurity: true, allowRunningInsecureContent: false
    }
  });
  app.on('web-contents-created', (_e, contents) => contents.on('will-attach-webview', (event) => event.preventDefault()));
  windowRef.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  windowRef.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('xuper://app/')) event.preventDefault();
  });
  try { autoPip = JSON.parse(fs.readFileSync(pipFile(), 'utf8')).auto !== false; } catch { /* default on */ }
  windowRef.on('blur', () => { if (autoPip) pip('enter'); });
  windowRef.on('focus', () => pip('leave'));
  windowRef.once('ready-to-show', () => { windowRef.maximize(); windowRef.show(); });
  // The green button or Esc on macOS leaves fullscreen without our toggle.
  windowRef.on('enter-full-screen', () => { fullscreenRequested = true; });
  windowRef.on('leave-full-screen', () => { fullscreenRequested = false; });
  windowRef.on('closed', () => { windowRef = null; app.quit(); });

  const action = (name) => windowRef?.webContents.send('desktop:action', name);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Xuper Desktop', submenu: [
      { label: 'Inicio', accelerator: 'CmdOrCtrl+H', click: () => action('home') },
      { label: 'Buscar', accelerator: 'CmdOrCtrl+F', click: () => action('search') },
      { label: 'Ajustes', click: () => action('settings') },
      { type: 'separator' }, { label: 'Salir', accelerator: mac ? 'Cmd+Q' : 'Alt+F4', role: 'quit' }
    ] },
    { label: 'Editar', submenu: [
      { role: 'undo', label: 'Deshacer' }, { role: 'redo', label: 'Rehacer' },
      { type: 'separator' }, { role: 'cut', label: 'Cortar' },
      { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Pegar' },
      { role: 'selectAll', label: 'Seleccionar todo' }
    ] },
    { label: 'Ver', submenu: [
      { label: 'Pantalla completa', accelerator: mac ? 'Ctrl+Cmd+F' : 'F11', click: toggleFullscreen },
      { label: 'Imagen en imagen', accelerator: 'CmdOrCtrl+Shift+P', click: () => pip('toggle') },
      { label: 'Imagen en imagen automática al cambiar de aplicación', type: 'checkbox', checked: autoPip, click: (item) => {
        autoPip = item.checked;
        try { fs.writeFileSync(pipFile(), JSON.stringify({ auto: autoPip })); } catch { /* best effort */ }
      } },
      { label: 'Volver', accelerator: 'Alt+Left', click: () => action('back') },
      { label: 'Recargar', accelerator: 'CmdOrCtrl+R', click: () => windowRef.reload() }
    ] },
    { label: 'Ayuda', submenu: [{ label: 'Acerca de esta versión', click: () => dialog.showMessageBox(windowRef, {
      type: 'info', title: 'Xuper Desktop', message: 'Xuper Desktop ' + info.version,
      detail: 'Adaptación independiente para Windows y macOS.\n\nNo es una conversión de la APK 6.8.1. Cuenta y compras del servicio original no están implementadas. La disponibilidad del catálogo depende del servicio remoto.\n\nTeclado: flechas y Enter; Esc para volver; ' + (mac ? 'Ctrl+Cmd+F' : 'F11') + ' para pantalla completa.'
    }) }] }
  ]));

  try {
    await windowRef.loadURL('xuper://app/index.html?screen=home');
  } catch (error) {
    // A user reload can replace the first navigation before its load completes.
    if (error.code !== 'ERR_ABORTED' && error.errno !== -3) throw error;
  }
}

app.on('before-quit', () => {
  if (quitting) return;
  quitting = true;
  try { service?.close(); } catch { /* shutdown continues */ }
});
app.on('window-all-closed', () => app.quit());
