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
  const partialLists = new Map();
  const media = http.createServer((req, res) => {
    if (req.url.startsWith('/partial-total.m3u8')) {
      if (!partialLists.has(req.url)) partialLists.set(req.url,Date.now());
      const complete=Date.now()-partialLists.get(req.url)>8000;
      const lines=['#EXTM3U','#EXT-X-VERSION:3','#EXT-X-PLAYLIST-TYPE:VOD','#EXT-X-TARGETDURATION:2','#EXT-X-MEDIA-SEQUENCE:0'];
      for(let i=0;i<(complete?6:2);i++)lines.push('#EXTINF:2.000,','fixture'+i+'.ts');
      if(complete)lines.push('#EXT-X-ENDLIST');
      res.writeHead(200,{'Content-Type':'application/vnd.apple.mpegurl','Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});return res.end(lines.join('\n')+'\n');
    }
    const file = path.join(mediaRoot, path.basename(new URL(req.url, 'http://localhost').pathname));
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', file.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : file.endsWith('.mp4') ? 'video/mp4' : file.endsWith('.vtt') ? 'text/vtt' : 'video/mp2t');
    const size=fs.statSync(file).size;res.setHeader('Accept-Ranges','bytes');
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
    const start=range?Number(range[1]):0,end=range&&range[2]?Math.min(size-1,Number(range[2])):size-1;
    if(start>=size){res.writeHead(416);return res.end();}
    if(range){res.statusCode=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);}
    res.setHeader('Content-Length',end-start+1);
    fs.createReadStream(file,{start,end}).pipe(res);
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
    page.on('pageerror', (error) => { errors.push(error.message); console.error('RENDERER ERROR:', error.stack); });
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
    await page.evaluate(() => window.__xuper.selectTab(2));
    await page.locator('.home-page.is-current .bento').first().click();
    console.log('MOVIE CLICK STATE', await page.evaluate(() => ({screen:window.__xuper.state.screen, mode:window.__xuper.state.playerMode, error:window.__xuper.state.streamError, status:document.getElementById('player-status')?.textContent})));
    await page.waitForFunction(() => { const v=document.getElementById('player-video'); return v && v.currentTime > 0.5 && v.videoWidth > 0; }, null, {timeout:15000});
    console.log('PASS: movie card click starts preview video');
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
    try {
      await require('./total-duration-scenarios.cjs')(application,page,mediaUrl,output);
      await require('./background-scenarios.cjs')(application, page, mediaUrl, output);
      await require('./duration-scenarios.cjs')(application, page, mediaUrl, output);
      await require('./control-scenarios.cjs')(application, page, mediaUrl, output);
    } catch(error) {
      console.log('CONTROLS FAILURE STATE',await page.evaluate(()=>({screen:window.__xuper.state.screen, mode:window.__xuper.state.streamMode,error:window.__xuper.state.streamError,item:window.__xuper.state.playerItem?.id,duration:window.__xuper.state.playerItem?.duration,current:document.getElementById('player-video').currentTime,videoDuration:document.getElementById('player-video').duration,source:document.getElementById('player-video').currentSrc,status:document.getElementById('player-status').textContent})));
      await page.screenshot({path:path.join(output,'controls-failure.png')});throw error;
    }
    // Failures before a video URL exists must remain visible in the detail view.
    await application.evaluate(({ app }) => {
      const load = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
      load(app.getAppPath() + '/service/magis.js').detail = (_id, done) => done(new Error('synthetic activation denied'));
    });
    await page.evaluate(() => {
      window.__xuper.show('home'); window.__xuper.selectTab(2);
      window.__xuper.vod.forEach(item => { delete item._detailsLoaded; });
      window.__xuper.state.playerEpisode = { id: 'obsolete-episode' };
    });
    await page.locator('.home-page.is-current .bento').first().click();
    await page.waitForFunction(() => document.getElementById('desktop-playback-message').textContent.includes('synthetic activation denied'));
    assert.equal(await page.locator('#desktop-playback-message').isVisible(), true);
    assert.equal(await page.evaluate(() => window.__xuper.state.playerMode), 'vod');
    assert.equal(await page.evaluate(() => window.__xuper.state.playerEpisode), null);
    console.log('PASS: detail/activation error is visible before any video URL exists');
    await application.evaluate(({ app }) => {
      const load = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
      const magis = load(app.getAppPath() + '/service/magis.js');
      magis.detail = (_id, done) => done(null, { item: { id: 'desktop-test', title: 'Local test', type: 'movie' }, episodes: [], seasons: [] });
      magis.resolve = (_id, _series, _opts, done) => done(null, { url: '' });
    });
    await page.evaluate(() => { window.__xuper.show('home'); window.__xuper.selectTab(2); });
    await page.locator('.home-page.is-current .bento').first().click();
    await page.waitForFunction(() => window.__xuper.state.streamError.includes('el enlace de vídeo'));
    assert.equal(await page.locator('#desktop-playback-message').isVisible(), true);
    console.log('PASS: empty stream resolution shows an actionable error');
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
        'preferences survive reload and full application restart', 'HEVC TS -> FFmpeg H.264/AAC playback', 'HLS.js playback', 'movie card starts mini preview', 'detail errors shown visibly', 'empty stream URLs shown visibly'],
      vod: { ...vod, source: 'local FFmpeg relay' }, hls };
    fs.writeFileSync(path.join(output, 'electron-smoke-result.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
    await application.close(); application = null;
    await new Promise((resolve,reject)=>{
      require('node:child_process').execFile(process.execPath,[path.join(__dirname,'desktop-input.cjs')],
        {env:{...process.env,XUPER_TEST_OUTPUT:path.join(output,'input-regression')},timeout:90000,maxBuffer:1024*1024},
        (error,stdout,stderr)=>{console.log(stdout);if(error) reject(new Error(stderr||stdout||error.message));else resolve();});
    });
  } finally {
    if (application) await application.close();
    media.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
