'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
let count = 0;
function check(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'bin') continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) check(file);
    else if (/\.(?:js|cjs)$/.test(file)) {
      const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      if (result.status !== 0) throw new Error(file + '\n' + result.stderr);
      count++;
    }
  }
}
check(root);
const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const ui = source('ui/js/app.js');
const service = source('service/index.js');
const proxy = source('service/proxy.js');
const dns = source('service/dnsx.js');
for (const [label, condition] of [
  ['smooth UI routing', ui.includes("params.forceRelay ? 'resolveSmooth' : 'resolve'")],
  ['smooth service route', service.includes("service.register('resolveSmooth'") && service.includes('relay.register(stream')],
  ['normal proxy route', service.includes("proxy.baseUrl() + '/media/'")],
  ['loopback-only media proxy', proxy.includes("server.listen(0, '127.0.0.1'")],
  ['desktop FFmpeg selection', source('service/ffmpeg-path.js').includes('XUPER_FFMPEG_PATH')],
  ['DNS resolver retained', dns.includes('resolve') && dns.includes('1.1.1.1')],
  ['isolated renderer', source('desktop/main.cjs').includes('contextIsolation: true, sandbox: true, nodeIntegration: false')]
]) if (!condition) throw new Error('Failed: ' + label);
console.log('PASS: syntax in ' + count + ' files; desktop integration and playback contracts');
