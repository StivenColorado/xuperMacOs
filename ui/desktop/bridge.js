(function () {
  'use strict';
  window.XUPER_DESKTOP = true;
  // A stable xuper://app origin keeps favourites and progress across launches.
  // The preload exposes only registered service calls, not Node or filesystem APIs.
  if (window.desktop) {
    window.PalmServiceBridge = function () { this.cancelled = false; };
    window.PalmServiceBridge.prototype.call = function (uri, body) {
      var self = this;
      var method = uri.replace(/\/$/, '').split('/').pop();
      var payload;
      try { payload = JSON.parse(body || '{}'); } catch (_) { payload = {}; }
      window.desktop.service(method, payload).then(function (result) {
        if (!self.cancelled && self.onservicecallback) self.onservicecallback(JSON.stringify(result));
      }).catch(function () {
        if (!self.cancelled && self.onservicecallback) self.onservicecallback(JSON.stringify({
          returnValue: false, errorText: 'No se pudo contactar con el servicio local de la aplicación'
        }));
      });
    };
    window.PalmServiceBridge.prototype.cancel = function () { this.cancelled = true; };
    window.desktop.onAction(function (action) {
      if (!window.__xuper) return;
      if (action === 'back') window.__xuper.key(27);
      else window.__xuper.show(action);
    });
  }
  // Called by the main process on window blur/focus and from the View menu (it runs with a user gesture).
  var pipAuto = false;
  window.__xuperPip = function (mode) {
    var video = document.getElementById('player-video');
    var fail = function (e) { return mode + ': ' + (e && e.name ? e.name + ' ' + (e.message || '') : 'rechazado'); };
    if (!video || !document.pictureInPictureEnabled) return Promise.resolve(mode + ': no disponible');
    if (mode === 'leave') {
      var was = pipAuto && document.pictureInPictureElement;
      pipAuto = false;
      return was ? document.exitPictureInPicture().then(function () { return ''; }, fail) : Promise.resolve('');
    }
    if (document.pictureInPictureElement) {
      return mode === 'toggle' ? document.exitPictureInPicture().then(function () { return ''; }, fail) : Promise.resolve('');
    }
    if (video.readyState < 1 || (mode === 'enter' && (video.paused || video.ended))) {
      return Promise.resolve(mode === 'enter' ? '' : mode + ': sin vídeo cargado (estado ' + video.readyState + ')');
    }
    return video.requestPictureInPicture().then(function () { pipAuto = mode === 'enter'; return ''; }, fail);
  };
  // Default to the integrated compatibility player, preserving a later user choice.
  try {
    if (!localStorage.getItem('xuper_global_playback_v1')) {
      localStorage.setItem('xuper_global_playback_v1', JSON.stringify({ streamMode: 'smooth', screen: 0,
        audio: 0, subLang: 0, size: 0, style: 0, subtitle: true }));
    }
  } catch (_) { /* storage may be disabled by the host */ }
  document.addEventListener('DOMContentLoaded', function () {
    document.body.classList.add('desktop');
    window.desktop.info().then(function (info) {
      var names = { win32: 'WINDOWS', darwin: 'macOS', linux: 'LINUX' };
      var label = document.getElementById('platform-name');
      if (info && label) label.textContent = names[info.platform] || info.platform;
      if (info) document.documentElement.classList.add('platform-' + info.platform);
    });
    var badge = document.createElement('div');
    badge.id = 'desktop-status';
    badge.textContent = 'Catálogo guardado · conectando con el servicio…';
    document.body.appendChild(badge);
    var playback = document.createElement('div');
    playback.id = 'desktop-playback-message';
    playback.setAttribute('role', 'status');
    playback.setAttribute('aria-live', 'polite');
    playback.hidden = true;
    document.body.appendChild(playback);
    document.addEventListener('xuper:player-status', function (event) {
      var info = event.detail || {};
      var app = window.__xuper;
      var st = document.querySelector('#screen-player.is-mini .player-stage');
      var off = !st || st.getBoundingClientRect().bottom < 80;
      var visible = info.mode === 'vod' && info.text && (!app || app.state.screen === 'detail') && off;
      playback.hidden = !visible;
      playback.textContent = visible ? info.text : '';
      playback.classList.toggle('is-error', !!info.error);
    });
    document.addEventListener('playing', function (event) {
      if (event.target && event.target.id === 'player-video') {
        playback.hidden = true;
      }
    }, true);
    setInterval(function () {
      var app = window.__xuper;
      if (!app) return;
      if (app.state.screen !== 'player' && app.state.screen !== 'detail') playback.hidden = true;
      badge.hidden = app.state.screen === 'player';
      if (app.portal && app.portal.error) badge.textContent = 'Catálogo guardado · no se pudo actualizar desde el servicio';
      else if (app.portal && app.portal.lastSync) badge.textContent = 'Xuper Desktop · catálogo actualizado';
      else badge.textContent = 'Catálogo guardado · conexión pendiente';
    }, 1200);
  });
})();
