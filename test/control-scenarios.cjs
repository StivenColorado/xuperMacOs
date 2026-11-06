'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async function controls(application, page, mediaUrl, output) {
  const checks=[];
  const record=(text)=>{ checks.push(text); console.log('PASS:',text); };
  const audit=async(label)=>{
    const found=await page.evaluate(()=>[...document.querySelectorAll('.focusable, button')].filter(n=>{
      const r=n.getBoundingClientRect();if(!r.width||!r.height||n.offsetParent===null||n.disabled||n.getAttribute('aria-disabled')==='true')return false;
      const x=r.left+r.width/2,y=r.top+r.height/2;if(x<0||y<0||x>=innerWidth||y>=innerHeight)return false;
      const top=document.elementFromPoint(x,y);return n===top||n.contains(top);
    }).filter(n=>!(typeof n._activate==='function'||n.matches('input,textarea,#desktop-back'))).map(n=>({id:n.id,cls:n.className,text:n.textContent.slice(0,70)})));
    assert.deepEqual(found,[],label+': visible enabled controls have actions');
  };
  await application.evaluate(({app},mediaUrl)=>{
    const load=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/package.json');
    const m=load(app.getAppPath()+'/service/magis.js');
    m.mediaInfo=(_id,_series,done)=>done(null,{audio:'spa,eng',tracks:[],subtitles:[{lang:'spa',format:'vtt',url:mediaUrl+'/controls.vtt'}]});
    m.resolve=(_id,_series,_opts,done)=>done(null,{url:mediaUrl+'/controls-90.mp4',codec:'h264',mime:'video/mp4',duration:90,audio:'spa,eng',subtitles:[{lang:'spa',format:'vtt',url:mediaUrl+'/controls.vtt'}],headers:{}});
    m.detail=(_id,done)=>done(null,{item:{id:'desktop-test',title:'Controles con vídeo local',type:'movie',portal:true,duration:90},episodes:[],seasons:[]});
  },mediaUrl);
  await page.evaluate(()=>{
    window.__xuper.show('home');window.__xuper.selectTab(2);
    const item=window.__xuper.vod.find(x=>x.id==='desktop-test');delete item._detailsLoaded;item.duration=90;
  });
  await audit('home');
  await page.evaluate(()=>window.__xuper.openDetail(window.__xuper.vod.findIndex(x=>x.id==='desktop-test')));
  await page.waitForFunction(()=>window.__xuper.state.playerItem.duration===90 && document.getElementById('player-video').currentTime>.2);
  await audit('detail');
  // The mini preview itself must expand without toggling pause.
  const mini=await page.locator('#player-video').boundingBox();
  await page.mouse.click(mini.x+mini.width/2,mini.y+mini.height/2);
  await page.waitForFunction(()=>window.__xuper.state.screen==='player');
  await audit('fullscreen video');
  record('click mini preview expands the active video');
  async function reveal() { await page.mouse.move(500,220);await page.mouse.move(550,240);await page.locator('#vod-seekbar').waitFor({state:'visible'}); }
  async function seek(fraction) {
    await reveal();const box=await page.locator('#vod-seekbar').boundingBox();
    await page.mouse.click(box.x+box.width*fraction,box.y+box.height/2);
  }
  async function relayAt(target) {
    await page.waitForFunction((target)=>{const v=document.getElementById('player-video');return new URL(v.currentSrc||'http://localhost').searchParams.get('start')===String(target)&&v.readyState>=2;},target,{timeout:15000});
  }
  await seek(.60);await relayAt(54);
  await page.waitForFunction(()=>document.getElementById('player-video').currentTime>.2);
  record('click 60% seeks to 54s in a 90s relay video and playback continues');
  await reveal();let box=await page.locator('#vod-seekbar').boundingBox();
  await page.mouse.move(box.x+box.width*.60,box.y+box.height/2);await page.mouse.down();
  await page.mouse.move(box.x+box.width*.20,box.y+box.height/2,{steps:12});
  const previewTime=await page.locator('#vod-seekbar').getAttribute('aria-valuenow');assert.ok(Math.abs(Number(previewTime)-18)<=1);
  await page.screenshot({path:path.join(output,'seek-drag-preview.png')});
  await page.mouse.up();await relayAt(18);
  record('dragging previews and commits the selected time using the scaled bar');
  await reveal();await page.locator('#vod-toggle').click();await page.waitForFunction(()=>document.getElementById('player-video').paused);
  await seek(.40);await relayAt(36);assert.equal(await page.locator('#player-video').evaluate(v=>v.paused),true);
  await page.locator('#vod-forward').click();await relayAt(46);
  await page.locator('#vod-rewind').click();await relayAt(36);
  assert.equal(await page.locator('#player-video').evaluate(v=>v.paused),true);
  record('paused seek stays paused; +10s and −10s change the actual relay offset');
  await page.locator('#vod-toggle').click();await page.waitForFunction(()=>!document.getElementById('player-video').paused&&document.getElementById('player-video').currentTime>.2);
  record('play button resumes the video after a paused seek');
  await page.locator('#vod-settings').click();await page.locator('#player-playsetting-view').waitFor({state:'visible'});await audit('playback drawer');
  for(const aspect of ['cover','contain','16-9','4-3']) {
    await page.locator(`[data-aspect="${aspect}"]`).click();
    assert.equal(await page.locator('#player-video').evaluate((v,a)=>v.classList.contains('aspect-'+a),aspect),true);
  }
  record('all four aspect buttons change the video display');
  await page.locator('#psv-btn-config').click();await page.locator('#dialog-playsettings').waitFor({state:'visible'});await audit('audio and subtitle dialog');
  await page.locator('#dps-audio-options button').nth(1).click();
  await page.waitForFunction(()=>new URL(document.getElementById('player-video').currentSrc||'http://localhost').searchParams.get('a')==='1');
  await page.locator('#dps-sub-switch').click();
  await page.locator('#dps-sub-switch').click(); // return to available enabled subtitle controls
  if(!await page.locator('#dps-row-size').isVisible()) await page.locator('#dps-sub-switch').click();
  await page.locator('[data-size="big"]').click();assert.ok((await page.locator('[data-size="big"]').getAttribute('class')).includes('is-selected'));
  await page.locator('[data-style="yellow"]').click();assert.ok((await page.locator('[data-style="yellow"]').getAttribute('class')).includes('is-selected'));
  await page.locator('#dps-btn-exit').click();assert.equal(await page.locator('#dialog-playsettings').isVisible(),false);
  record('audio track, subtitle switch, size, style and close buttons work');
  await page.locator('#psv-btn-p2').click();
  await page.waitForFunction(()=>window.__xuper.state.streamMode==='normal'&&/stream\.mp4/.test(document.getElementById('player-video').currentSrc)&&document.getElementById('player-video').readyState>=2);
  await page.locator('#desktop-back').click(); // close drawer
  await seek(.70);
  await page.waitForFunction(()=>document.getElementById('player-video').currentTime>=62&&document.getElementById('player-video').currentTime<66);
  record('direct MP4 mode also supports mouse seeking');
  await application.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0];win.__fullscreenRequests=[];
    const original=win.setFullScreen.bind(win);win.setFullScreen=flag=>{win.__fullscreenRequests.push(flag);original(flag);};
  });
  await reveal();await page.locator('#vod-fullscreen').click();
  await page.locator('#vod-fullscreen').click();
  assert.deepEqual(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].__fullscreenRequests),[true,false]);
  record('fullscreen button requests enter/exit through native Electron IPC (headless window-manager effect unverified)');
  await page.locator('#desktop-back').click();await page.waitForFunction(()=>window.__xuper.state.screen==='detail');
  await page.locator('.detail-btn').filter({hasText:/^Favorito$/}).click();
  assert.equal(await page.evaluate(()=>window.__xuper.state.favs['desktop-test']),true);
  await page.locator('.detail-btn').filter({hasText:/^En favoritos$/}).click();assert.equal(await page.evaluate(()=>!!window.__xuper.state.favs['desktop-test']),false);
  await page.locator('#desktop-back').click();await page.waitForFunction(()=>window.__xuper.state.screen==='home');
  record('back returns player → detail → catalog and favorite button persists its change');
  await page.evaluate(()=>window.__xuper.show('search'));await audit('search');
  await page.locator('#desktop-back').click();assert.equal(await page.evaluate(()=>window.__xuper.state.screen),'home');
  for(let i=0;i<8;i++){await page.evaluate(i=>window.__xuper.settingsPanel(i),i);await audit('settings '+i);}
  await page.locator('#desktop-back').click();assert.equal(await page.evaluate(()=>window.__xuper.state.screen),'home');
  record('back works from search and settings; active controls audited in every settings panel');
  await page.evaluate(()=>window.__xuper.settingsPanel(4));
  for(const group of ['screen','audio','subLang','size','style','streamMode']) {
    const buttons=page.locator('.settings-panel.is-active .pb-opt');
    const index=await buttons.evaluateAll((nodes,group)=>nodes.findIndex(n=>n._group===group&&n._index===1),group);
    await buttons.nth(index).click();
    assert.equal(await page.evaluate(group=>window.__xuper.state.playback[group],group),group==='streamMode'?'smooth':1);
  }
  await page.locator('#desktop-back').click();
  record('global playback preference buttons update saved settings');
  await application.evaluate(({app},mediaUrl)=>{
    const load=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/package.json');
    const m=load(app.getAppPath()+'/service/magis.js');
    m.detail=(_id,done)=>done(null,{item:{id:'desktop-test',title:'Serie de prueba',type:'teleplay',portal:true,duration:90},
      episodes:[{id:'local-ep-1',number:1,title:'Capítulo 1',duration:90},{id:'local-ep-2',number:2,title:'Capítulo 2',duration:90}],seasons:[{id:'desktop-test',number:1}]});
  },mediaUrl);
  await page.evaluate(()=>{
    const item=window.__xuper.vod.find(x=>x.id==='desktop-test');item.type='teleplay';item.kind='serie';delete item._detailsLoaded;
    window.__xuper.openDetail(window.__xuper.vod.indexOf(item));
  });
  await page.waitForFunction(()=>window.__xuper.state.detail.episodes?.length===2);
  const seriesPreview=await page.locator('#player-video').boundingBox();await page.mouse.click(seriesPreview.x+seriesPreview.width/2,seriesPreview.y+seriesPreview.height/2);
  await page.waitForFunction(()=>window.__xuper.state.screen==='player'&&document.getElementById('player-video').readyState>=2);
  await reveal();await page.locator('#vod-episodes').click();await page.locator('#player-episodes').waitFor({state:'visible'});await audit('episode browser');
  await page.locator('.pe-ep').nth(1).click();await page.waitForFunction(()=>window.__xuper.state.playerEpisode?.id==='local-ep-2');
  record('episodes button opens the browser and clicking chapter 2 selects it');
  await page.locator('#desktop-back').click();await page.locator('#desktop-back').click();
  await application.evaluate(({app},mediaUrl)=>{
    const load=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/package.json');
    const m=load(app.getAppPath()+'/service/magis.js');
    m.getLiveCategories=done=>done(null,[{id:76182,name:'Todos'}]);
    m.getLiveChannels=(_col,_page,_size,done)=>done(null,[{channelCode:'mouse-live-1',name:'Canal local 1'},{channelCode:'mouse-live-2',name:'Canal local 2'}],false);
    m.resolveLive=(_code,done)=>done(null,{url:mediaUrl+'/fixture.m3u8',mime:'application/x-mpegURL',headers:{},name:'Canal local'});
  },mediaUrl);
  await page.reload();await page.waitForFunction(()=>window.__xuper?.channels.length===2);
  await page.evaluate(()=>{delete window.__xuper.state.favs['live:mouse-live-1']; window.__xuper.channels.forEach(ch=>{if(ch.channelCode==='mouse-live-1') ch.fav=false;}); window.__xuper.openPlayer('live');});
  await page.mouse.move(500,220);await audit('live player');
  await page.locator('.pi-act').filter({hasText:/^Canales$/}).click();await page.locator('.pc-row').nth(1).click();
  await page.waitForFunction(()=>window.__xuper.state.channel===1);
  await page.mouse.move(550,240);await page.locator('.pi-act').filter({hasText:/^Anterior$/}).click();await page.waitForFunction(()=>window.__xuper.state.channel===0);
  await page.mouse.move(500,220);await page.locator('.pi-act').filter({hasText:/^Favorito$/}).click();assert.equal(await page.evaluate(()=>window.__xuper.state.favs['live:mouse-live-1']),true);
  await page.locator('.pi-act').filter({hasText:/^Formato$/}).click();assert.equal(await page.locator('#player-video').evaluate(v=>v.classList.contains('aspect-16-9')),true);
  await page.locator('.pi-act').filter({hasText:/^Reintentar$/}).click();
  await page.locator('#desktop-back').click();assert.equal(await page.evaluate(()=>window.__xuper.state.screen),'home');
  record('live channel list, previous channel, persistent favorite, format, retry and back buttons work');
  await application.evaluate(({app},mediaUrl)=>{
    const load=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/package.json');
    load(app.getAppPath()+'/service/magis.js').fetchM3u=(_url,done)=>done(null,[{name:'Canal de lista local',streamUrl:mediaUrl+'/fixture.m3u8'}]);
  },mediaUrl);
  await page.evaluate(()=>{localStorage.setItem('xuper_m3u_addons','[]');window.__xuper.openPlayer('live');});
  await page.mouse.move(550,240);await page.locator('.pi-act').filter({hasText:/^Canales$/}).click();
  await page.locator('.pc-cat-pill').filter({hasText:/Addons/}).click();
  await page.locator('.pc-row-addon-promo').click();await page.locator('#dialog-addons').waitFor({state:'visible'});await audit('addons dialog');
  await page.locator('#da-custom-url').click();await page.locator('#da-custom-url').fill(mediaUrl+'/local.m3u');
  await page.locator('#da-btn-add-custom').click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('xuper_m3u_addons')).length===1);
  await page.locator('.da-del-btn').click();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('xuper_m3u_addons')).length),0);
  await page.locator('#da-btn-exit').click();assert.equal(await page.locator('#dialog-addons').isVisible(),false);
  await page.locator('#desktop-back').click();
  record('custom playlist input, add, delete last playlist and close buttons work');
  fs.writeFileSync(path.join(output,'desktop-controls-result.json'),JSON.stringify({status:'PASS',checks,host:'Linux Electron; Windows executable not run'},null,2));
};
