'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

test('desktop dispatcher and local FFmpeg compatibility playback', { timeout: 30000 }, async () => {
  const child = spawn(process.execPath, [path.join(__dirname, 'fixture-server.cjs')], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (data) => { stderr += data; });
  try {
    const url = await new Promise((resolve, reject) => {
      let output = '';
      const timeout = setTimeout(() => reject(new Error('No fixture server: ' + stderr)), 8000);
      child.stdout.on('data', (data) => {
        output += data;
        const match = /FIXTURE_URL=(http:\/\/127\.0\.0\.1:\d+)/.exec(output);
        if (match) { clearTimeout(timeout); resolve(match[1]); }
      });
      child.on('exit', (code) => { clearTimeout(timeout); reject(new Error('Fixture exit ' + code + ': ' + stderr)); });
    });
    const call = async (name, args = {}) => (await fetch(url + '/api/' + name, {
      method: 'POST', body: JSON.stringify(args)
    })).json();
    const ping = await call('ping');
    assert.equal(ping.returnValue, true);
    assert.equal(ping.relayAvailable, true);
    assert.equal((await call('unregistered')).returnValue, false);
    const resolved = await call('resolveSmooth', { contentId: 'desktop-test', forceRelay: true });
    assert.equal(resolved.returnValue, true);
    assert.equal(resolved.isRelay, true);
    assert.match(resolved.proxyPath, /^http:\/\/127\.0\.0\.1:8787\/s\//);
    const response = await fetch(resolved.proxyPath);
    assert.equal(response.status, 200);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.ok(bytes.length > 1000, 'transcoder returned a media stream');
    assert.equal(bytes.toString('ascii', 4, 8), 'ftyp');
    assert.ok(bytes.includes(Buffer.from('avc1')), 'HEVC input converted to H.264');
    assert.ok(bytes.includes(Buffer.from('mp4a')), 'AAC audio retained');
    const stop = await call('abortMedia');
    assert.equal(stop.returnValue, true);
  } finally { child.kill('SIGTERM'); }
});
