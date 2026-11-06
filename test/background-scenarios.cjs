'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Run inside the Electron integration suite with its local, ranged MP4 fixture.
// No upstream service or account is used by these playback checks.
module.exports = async function backgroundPlayback(application, page, mediaUrl, output) {
  const checks = [];
  const windowStates = [];
  const preferences = await application.evaluate(({ BrowserWindow }) => {
    const contents = BrowserWindow.getAllWindows()[0].webContents;
    return { ...contents.getLastWebPreferences(),
      backgroundThrottling: contents.getBackgroundThrottling() };
  });
  assert.equal(preferences.backgroundThrottling, false);
  assert.equal(preferences.contextIsolation, true);
  assert.equal(preferences.sandbox, true);
  assert.equal(preferences.nodeIntegration, false);

  await application.evaluate(({ app }, mediaUrl) => {
    const load = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
    const magis = load(app.getAppPath() + '/service/magis.js');
    globalThis.__xuperBackgroundFixture = {
      original: { detail: magis.detail, resolve: magis.resolve, mediaInfo: magis.mediaInfo },
      resolves: 0
    };
    magis.detail = (_id, done) => done(null, { item: { id: 'desktop-test', title: 'Vídeo local en segundo plano',
      type: 'movie', portal: true, duration: 90 }, episodes: [], seasons: [] });
    magis.mediaInfo = (_id, _series, done) => done(null, { audio: 'spa', tracks: [], subtitles: [], duration: 90 });
    magis.resolve = (_id, _series, _opts, done) => {
      globalThis.__xuperBackgroundFixture.resolves++;
      done(null, { url: mediaUrl + '/controls-90.mp4', codec: 'h264', mime: 'video/mp4', duration: 90,
        audio: 'spa', headers: {}, subtitles: [] });
    };
  }, mediaUrl);

  const readPlayback = () => page.evaluate(() => {
    const video = document.getElementById('player-video');
    return { current: video.currentTime, source: video.currentSrc, paused: video.paused,
      width: video.videoWidth, error: video.error && video.error.code };
  });
  const resolves = () => application.evaluate(() => globalThis.__xuperBackgroundFixture.resolves);
  async function visibility(hidden) {
    await page.evaluate((hidden) => {
      // Electron disables Page Visibility changes together with throttling.
      // Exercise the cleanup listener explicitly too, so future refactoring
      // cannot reintroduce the old "hidden means stopPlayerVideo" behavior.
      const previous = Object.getOwnPropertyDescriptor(document, 'hidden');
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
      if (previous) Object.defineProperty(document, 'hidden', previous);
      else delete document.hidden;
    }, hidden);
  }
  async function minimize() {
    return application.evaluate(async ({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0];
      window.minimize();
      await new Promise(resolve => setTimeout(resolve, 200));
      const minimized = window.isMinimized();
      // The headless Linux platform has no window manager. Hiding still
      // exercises a native hidden window; report that verification limit.
      if (!minimized) window.hide();
      return { minimized, hidden: !window.isVisible() };
    });
  }
  async function restore() {
    await application.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0];
      if (window.isMinimized()) window.restore();
      window.show(); window.focus();
    });
    await visibility(false);
  }

  try {
    for (const mode of ['smooth', 'normal']) {
      await page.evaluate((mode) => {
        const api = window.__xuper;
        api.settingsPanel(4);
        const choice = [...document.querySelectorAll('.pb-opt')].find(node =>
          node._group === 'streamMode' && node._index === (mode === 'smooth' ? 1 : 0));
        choice._activate.call(choice);
        api.show('home');
        const index = api.vod.findIndex(item => item.id === 'desktop-test');
        const item = api.vod[index];
        item.duration = 90; item.type = 'movie'; item.kind = 'película'; item._portal = true;
        item._detailsLoaded = true; item.episodes = []; item.seasons = [];
        api.openPlayer('vod', index);
      }, mode);
      await page.waitForFunction(() => {
        const video = document.getElementById('player-video');
        return video && !video.paused && video.currentTime > .2 && video.videoWidth > 0;
      }, null, { timeout: 15000, polling: 100 });
      const before = await readPlayback();
      const resolveCount = await resolves();
      await visibility(true);
      const nativeState = await minimize();
      windowStates.push({ mode, ...nativeState });
      await page.waitForTimeout(1300);
      await page.waitForFunction((position) => {
        const video = document.getElementById('player-video');
        return !video.paused && video.currentTime > position + .7;
      }, before.current, { timeout: 10000, polling: 100 });
      const hidden = await readPlayback();
      assert.equal(hidden.source, before.source, mode + ': visibility must retain the original media source');
      assert.equal(hidden.error, null);
      assert.equal(await resolves(), resolveCount, mode + ': minimizing must not obtain a new session');
      await restore();
      await page.waitForFunction((position) => document.getElementById('player-video').currentTime > position + .4,
        hidden.current, { timeout: 10000, polling: 100 });
      assert.equal((await readPlayback()).source, before.source);
      checks.push(mode + ': video advances with a hidden/minimized window and resumes visible without reloading');
      console.log('PASS:', checks[checks.length - 1]);

      await page.evaluate(() => document.getElementById('player-video').pause());
      const paused = await readPlayback();
      await visibility(true);
      await minimize();
      await page.waitForTimeout(500);
      await restore();
      const returned = await readPlayback();
      assert.equal(returned.paused, true, mode + ': an intentional pause must remain paused');
      assert.ok(Math.abs(returned.current - paused.current) < .2);
      assert.equal(returned.source, paused.source);
      checks.push(mode + ': a manually paused video remains paused after minimizing and restoring');
      console.log('PASS:', checks[checks.length - 1]);
      await page.evaluate(() => window.__xuper.show('home'));
    }
  } finally {
    await restore();
    await application.evaluate(({ app }) => {
      const load = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
      const magis = load(app.getAppPath() + '/service/magis.js');
      Object.assign(magis, globalThis.__xuperBackgroundFixture.original);
      delete globalThis.__xuperBackgroundFixture;
    });
  }
  const result = { status: 'PASS', checks, windowStates,
    host: 'Linux Electron; native Windows minimize/occlusion requires destination verification' };
  fs.writeFileSync(path.join(output, 'background-playback-result.json'), JSON.stringify(result, null, 2));
  return result;
};
