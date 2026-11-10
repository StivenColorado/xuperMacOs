(function () {
  'use strict';
  // The TV layout is scaled from a 1920px canvas and includes clipped lists.
  // Route wheel/trackpad gestures to the list under the pointer in CSS units.
  document.addEventListener('wheel', function (event) {
    if (event.ctrlKey || event.defaultPrevented) return;
    var node = event.target instanceof Element ? event.target : null;
    var candidates = [];
    while (node && node !== document.body) {
      if (node.matches('.scrollable, .pc-list, .live-list, .hs-filter-list')) candidates.push(node);
      node = node.parentElement;
    }
    var current = document.querySelector('#screen-home.is-active .home-page.is-current');
    if (current && candidates.indexOf(current) === -1 && !event.target.closest('.home-tabs, .hs-filter-pop')) candidates.push(current);
    for (var i = 0; i < candidates.length; i++) {
      var box = candidates[i];
      var scale = box.offsetWidth ? box.getBoundingClientRect().width / box.offsetWidth : 1;
      scale = Math.max(0.2, scale || 1);
      var unit = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? box.clientHeight : 1;
      var horizontal = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
      var delta = (horizontal ? (event.deltaX || event.deltaY) : event.deltaY) * unit / scale;
      var maximum = horizontal ? box.scrollWidth - box.clientWidth : box.scrollHeight - box.clientHeight;
      var position = horizontal ? box.scrollLeft : box.scrollTop;
      if (maximum <= 1 || !delta || (delta < 0 && position <= 0) || (delta > 0 && position >= maximum - 1)) continue;
      if (horizontal) box.scrollLeft = Math.max(0, Math.min(maximum, position + delta));
      else box.scrollTop = Math.max(0, Math.min(maximum, position + delta));
      event.preventDefault();
      return;
    }
  }, { passive: false });
})();
