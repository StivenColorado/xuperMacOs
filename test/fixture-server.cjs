'use strict';
// Local, synthetic fixtures only. No request is sent to the upstream portal.
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const fixtureRoot = path.resolve(__dirname, 'media');
process.env.XUPER_FFMPEG_PATH = require('../service/ffmpeg-path.js')();
const magis = require('../service/magis.js');
let port;
const fixture = () => ({ id: 'desktop-test', title: 'Vídeo de prueba local', type: 'movie',
  portal: true, year: '2026', duration: 12, section: 'Película',
  poster: '/assets/catalog/big-buck-bunny.jpg', description: 'Señal sintética generada para comprobar el reproductor.' });
magis.home = (_root, done) => done(null, { items: [fixture()] });
magis.search = (_q, done) => done(null, { items: [fixture()], total: 1 });
magis.detail = (_id, done) => done(null, { item: fixture(), episodes: [], seasons: [] });
magis.mediaInfo = (_id, _series, done) => done(null, { audio: 'spa', subtitles: [], tracks: [] });
magis.resolve = (_id, _series, _options, done) => done(null, {
  url: 'http://127.0.0.1:' + port + '/media/fixture-hevc.ts', codec: 'hevc',
  mime: 'video/mp2t', duration: 12, headers: {}, subtitles: [], audio: 'spa'
});
magis.ensureSession = (done) => done(null);
magis.getLiveCategories = (done) => done(null, [{ id: 'fixture', title: 'Pruebas locales' }]);
magis.getLiveChannels = (_id, _page, _size, done) => done(null, [], false);
const { createService } = require('../desktop/service.cjs');
const service = createService();
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.ts': 'video/mp2t', '.m3u8': 'application/vnd.apple.mpegurl' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname.startsWith('/api/')) {
    let body = '';
    for await (const chunk of req) body += chunk;
    let payload = {}; try { payload = JSON.parse(body || '{}'); } catch {}
    const result = await service.call(url.pathname.split('/').pop(), payload, 10000);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(result));
  }
  const base = url.pathname.startsWith('/media/') ? fixtureRoot : path.join(root, 'ui');
  const relative = url.pathname.startsWith('/media/') ? url.pathname.slice(6) : url.pathname;
  const file = path.resolve(base, '.' + (relative === '/' ? '/index.html' : relative));
  if (!file.startsWith(base + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); return res.end('not found');
  }
  const size = fs.statSync(file).size;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  const start = range ? Number(range[1]) : 0;
  const end = range && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  const headers = { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
    'Content-Length': end - start + 1, 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes' };
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  res.writeHead(range ? 206 : 200, headers);
  fs.createReadStream(file, { start, end }).pipe(res);
});
server.listen(0, '127.0.0.1', () => {
  port = server.address().port;
  console.log('FIXTURE_URL=http://127.0.0.1:' + port);
});
process.on('SIGTERM', () => { service.close(); server.close(); process.exit(0); });
