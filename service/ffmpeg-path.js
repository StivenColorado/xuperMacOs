'use strict';
var fs = require('fs');
var path = require('path');

/* Orden: variable de entorno, ffmpeg empaquetado en bin/, rutas habituales
   por sistema y, al final, el PATH. */
function resolveFfmpeg() {
  if (process.env.XUPER_FFMPEG_PATH) return process.env.XUPER_FFMPEG_PATH;
  var exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  var candidates = [path.join(__dirname, '..', 'bin', exe)];
  if (process.platform === 'darwin') candidates.push('/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg');
  else if (process.platform !== 'win32') candidates.push('/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg');
  for (var i = 0; i < candidates.length; i++) {
    if (fs.existsSync(candidates[i])) return candidates[i];
  }
  return exe;
}

module.exports = resolveFfmpeg;
