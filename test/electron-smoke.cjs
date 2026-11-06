'use strict';
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const assert = require('node:assert/strict');
const { _electron } = require(process.env.XUPER_PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const mediaRoot = path.join(__dirname, 'media');
  const output = process.env.XUPER_TEST_OUTPUT || path.join(root, 'test-output');
  fs.mkdirSync(output, { recursive: true });
  const electronPath = process.env.XUPER_ELECTRON_BINARY || require('electron');
  const media = http.createServer((req, res) => {
    const file = path.join(mediaRoot, path.basename(new URL(req.url, 'http://localhost').pathname));
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', file.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => media.listen(0, '127.0.0.1', resolve));
  const mediaUrl = 'http://127.0.0.1:' + media.address().port;
  let application;
  try {
    application = await _electron.launch({
      executablePath: electronPath,
      args: ['--no-sandbox', '--ozone-platform=headless', '--disable-gpu', root], timeout: 45000,
      env: { ...process.env, XDG_CONFIG_HOME: path.join(output, 'config'),
        XDG_CACHE_HOME: path.join(output, 'cache'),
        XDG_DATA_HOME: path.join(output, 'data') }
    });
    application.process().stdout.on('data', (chunk) => fs.appendFileSync(path.join(output, 'electron-process.log'), chunk));
    application.process().stderr.on('data', (chunk) => fs.appendFileSync(path.join(output, 'electron-process.log'), chunk));
    const page = await application.firstWindow();
    console.log('First window:', page.url());
    await page.waitForLoadState('load');
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // Replace only network-facing portal methods for deterministic local tests.
    await application.evaluate(({ app }, mediaUrl) => {
      const load = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
      const magis = load(app.getAppPath() + '/service/magis.js');
      const item = () => ({ id: 'desktop-test', title: 'Vídeo de prueba local', type: 'movie',
        portal: true, section: 'Película', duration: 12, year: '2026',
        poster: 'assets/catalog/big-buck-bunny.jpg', description: 'Prueba local sintética' });
      magis.home = (_root, done) => done(null, { items: [item()] });
      magis.search = (_query, done) => done(null, { items: [item()], total: 1 });
      magis.detail = (_id, done) => done(null, { item: item(), episodes: [], seasons: [] });
      magis.mediaInfo = (_id, _series, done) => done(null, { audio: 'spa', subtitles: [], tracks: [] });
      magis.resolve = (_id, _series, _opts, done) => done(null, {
        url: mediaUrl + '/fixture-hevc.ts', codec: 'hevc', mime: 'video/mp2t', duration: 12,
        headers: {}, subtitles: [], audio: 'spa'
      });
      magis.ensureSession = (done) => done(null);
      magis.getLiveCategories = (done) => done(null, []);
      magis.getLiveChannels = (_col, _page, _size, done) => done(null, [], false);
    }, mediaUrl);
    await page.reload();
    await page.waitForFunction(() => !!window.__xuper, { timeout: 15000 });
    const boundary = await page.evaluate(async () => ({
      requireType: typeof require, processType: typeof process,
      info: await window.desktop.info(), ping: await window.desktop.service('ping', {})
    }));
    assert.equal(boundary.requireType, 'undefined');
    assert.equal(boundary.processType, 'undefined');
    assert.equal(boundary.ping.returnValue, true);
    assert.equal(boundary.ping.relayAvailable, true);
    await page.waitForFunction(() => window.__xuper.vod.some((item) => item.id === 'desktop-test'), { timeout: 15000 });
    await page.evaluate(() => window.__xuper.show('search'));
    assert.equal(await page.evaluate(() => window.__xuper.state.screen), 'search');
    await page.evaluate(() => window.__xuper.show('settings'));
    assert.equal(await page.evaluate(() => window.__xuper.state.screen), 'settings');
    await page.evaluate(() => {
      localStorage.setItem('desktop-persistence-check', 'retained');
      window.__xuper.show('home');
    });
    await page.reload();
    await page.waitForFunction(() => !!window.__xuper);
    assert.equal(await page.evaluate(() => localStorage.getItem('desktop-persistence-check')), 'retained');
    await page.waitForFunction(() => window.__xuper.vod.some((item) => item.id === 'desktop-test'));
    await page.evaluate(() => window.__xuper.openPlayer('vod', window.__xuper.vod.findIndex((item) => item.id === 'desktop-test')));
    await page.waitForFunction(() => {
      const video = document.getElementById('player-video');
      return video && video.currentTime > 0.5 && video.videoWidth > 0;
    }, { timeout: 25000 });
    const vod = await page.evaluate(() => {
      const video = document.getElementById('player-video');
      return { width: video.videoWidth, height: video.videoHeight, time: video.currentTime, source: video.currentSrc };
    });
    assert.match(vod.source, /127\.0\.0\.1:8787/);
    await page.evaluate((url) => {
      const video = document.getElementById('player-video');
      video.pause(); video.removeAttribute('src'); video.replaceChildren(); video.load();
      const source = document.createElement('source');
      source.src = url + '/fixture.m3u8'; source.type = 'application/vnd.apple.mpegurl';
      video.appendChild(source); video.load(); video.play().catch(() => {});
    }, mediaUrl);
    await page.waitForFunction(() => {
      const video = document.getElementById('player-video');
      return video.currentSrc.startsWith('blob:') && video.currentTime > 0.5 && video.videoWidth > 0;
    }, { timeout: 20000 });
    const hls = await page.evaluate(() => ({ time: document.getElementById('player-video').currentTime,
      width: document.getElementById('player-video').videoWidth }));
    await page.evaluate(() => { window.__xuper.show('home'); window.__xuper.selectTab(2); });
    await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(output, 'desktop-preview.png') });
    assert.deepEqual(errors, [], 'renderer JavaScript exceptions');
    await application.close();
    application = await _electron.launch({
      executablePath: electronPath,
      args: ['--no-sandbox', '--ozone-platform=headless', '--disable-gpu', root], timeout: 45000,
      env: { ...process.env, XDG_CONFIG_HOME: path.join(output, 'config'),
        XDG_CACHE_HOME: path.join(output, 'cache'), XDG_DATA_HOME: path.join(output, 'data') }
    });
    const reopened = await application.firstWindow();
    await reopened.waitForLoadState('load');
    assert.equal(await reopened.evaluate(() => localStorage.getItem('desktop-persistence-check')), 'retained');
    const result = { status: 'PASS', host: 'Linux x64, Electron 45.2.1 (Windows binary not executed)',
      checks: ['isolated renderer and IPC', 'local service ping', 'home/search/settings navigation',
        'preferences survive reload and full application restart', 'HEVC TS -> FFmpeg H.264/AAC playback', 'HLS.js playback'],
      vod: { ...vod, source: 'local FFmpeg relay' }, hls };
    fs.writeFileSync(path.join(output, 'electron-smoke-result.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  } finally {
    if (application) await application.close();
    media.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
