'use strict';
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { _electron } = require(process.env.XUPER_PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const output = process.env.XUPER_TEST_OUTPUT || path.join(root, 'input-test-output');
  fs.mkdirSync(output, { recursive: true });
  const application = await _electron.launch({
    executablePath: process.env.XUPER_ELECTRON_BINARY || require('electron'),
    args: ['--no-sandbox', '--ozone-platform=headless', '--disable-gpu', root], timeout: 45000,
    env: { ...process.env, XDG_CONFIG_HOME: path.join(output, 'config'),
      XDG_CACHE_HOME: path.join(output, 'cache'), XDG_DATA_HOME: path.join(output, 'data') }
  });
  try {
    const page = await application.firstWindow();
    await page.waitForLoadState('load');
    const errors = [];
    page.on('pageerror', (error) => { errors.push(error.message); console.error('Renderer error:', error.message); });
    await application.evaluate(({ app }) => {
      const load = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
      const magis = load(app.getAppPath() + '/service/magis.js');
      const categories = { movies: 'pelicula', series: 'serie', featured: 'destacado', kids: 'kids', anime: 'anime', free: 'gratis' };
      magis.home = (root, done) => done(null, { items: Array.from({ length: 100 }, (_, i) => ({
        id: root + '-' + i, title: 'Prueba ' + root + ' ' + i + ' ejemplo', category: categories[root],
        type: root === 'series' ? 'teleplay' : 'movie', portal: true,
        poster: 'assets/catalog/big-buck-bunny.jpg', description: 'Fixture local'
      })) });
      magis.search = (query, done) => done(null, { items: [{ id: 'search-result', title: query, type: 'teleplay' }] });
      magis.getLiveCategories = (done) => done(null, [{ id: 1, name: 'Pruebas' }]);
      magis.getLiveChannels = (_id, _page, _size, done) => done(null,
        Array.from({ length: 100 }, (_, i) => ({ channelCode: 'channel-' + i, name: 'Canal ' + i })), false);
      magis.resolveLive = (_code, done) => done(new Error('No playback needed in pointer tests'));
      magis.ensureSession = (done) => done(null);
    });
    await page.reload();
    await page.waitForFunction(() => window.__xuper?.channels.length === 100 && window.__xuper.vod.some((item) => item.id === 'movies-99'));
    await page.locator('.live-list').hover();
    await page.mouse.wheel(0, 650);
    await page.waitForFunction(() => document.querySelector('.live-list').scrollTop > 0);
    const channels = await page.locator('.live-list').evaluate((node) => node.scrollTop);
    console.log('Series fixtures', await page.evaluate(() => ({
      items: window.__xuper.vod.filter((item) => item.kind === 'serie').length,
      portal: window.__xuper.portal,
      sample: window.__xuper.vod.filter((item) => item.id.startsWith('series-')).slice(0, 1)
    })));

    for (const tab of [2, 3]) {
      await page.evaluate((tab) => window.__xuper.selectTab(tab), tab);
      await page.waitForTimeout(400);
      const current = page.locator('.home-page.is-current');
      console.log('Scroll fixture', tab, await current.evaluate((node) => ({
        height: node.clientHeight, content: node.scrollHeight, top: node.scrollTop,
        posters: node.querySelectorAll('.poster').length, screen: window.__xuper.state.screen,
        tab: window.__xuper.state.tab
      })));
      await current.hover({ position: { x: 600, y: 300 } });
      await page.mouse.wheel(0, 700);
      await page.waitForTimeout(150);
      console.log('After wheel', tab, await current.evaluate((node) => ({ top: node.scrollTop,
        target: document.elementFromPoint(600, 370)?.className, current: node.className })));
      await page.waitForFunction(() => document.querySelector('.home-page.is-current').scrollTop > 0, null, { timeout: 5000 });
      for (let attempt = 0; attempt < 40 && !await current.locator('.desktop-more').isDisabled(); attempt++) {
        await page.mouse.wheel(0, 12000);
        await page.waitForTimeout(100);
      }
      assert.ok(await current.locator('.poster').count() > 60, 'catalog beyond the old cap is accessible');
      assert.equal(await current.locator('.desktop-more').isDisabled(), true, 'all remaining entries loaded');
      console.log('PASS: real mouse wheel and load-more in tab', tab);
    }

    await page.evaluate(() => window.__xuper.show('search'));
    const input = page.getByRole('searchbox', { name: 'Buscar películas o series' });
    await input.click();
    await page.keyboard.type('La casa de papel');
    assert.equal(await input.inputValue(), 'La casa de papel');
    assert.equal(await page.evaluate(() => window.__xuper.state.screen), 'search');
    await page.keyboard.press('Backspace');
    assert.equal(await input.inputValue(), 'La casa de pape');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('Prueba');
    assert.equal(await input.inputValue(), 'Prueba');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('X');
    assert.equal(await input.inputValue(), 'PruebXa');
    await input.fill('Prueba');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    assert.equal(await page.evaluate(() => window.__xuper.state.searchPage), 1);
    await page.getByRole('button', { name: 'Anterior', exact: true }).click();
    assert.equal(await page.evaluate(() => window.__xuper.state.searchPage), 0);
    // TV on-screen keys and clear still synchronise with the real input.
    await page.locator('.kb-action.clear').click();
    assert.equal(await input.inputValue(), '');
    await page.locator('.kb-key').filter({ hasText: /^A$/ }).first().click();
    assert.equal(await input.inputValue(), 'A');
    await input.click();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.__xuper.state.screen), 'home');
    assert.deepEqual(errors, []);
    const result = { status: 'PASS', channelsScroll: channels, checks: [
      'mouse wheel scrolls 100-channel list', 'mouse wheel scrolls movies and series',
      'catalog beyond 60 entries accessible with mouse', 'click and native keyboard typing',
      'Backspace, caret editing, Ctrl+A and Enter', 'clickable search pagination',
      'on-screen keys and clear stay in sync', 'Escape returns home'
    ], host: 'Linux x64 / Electron; Windows-specific pointer drivers not tested' };
    fs.writeFileSync(path.join(output, 'desktop-input-result.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  } finally { await application.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
