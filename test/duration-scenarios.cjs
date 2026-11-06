'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
module.exports=async function durationScenarios(application,page,mediaUrl,output){
  const checks=[];
  await application.evaluate(({app},mediaUrl)=>{
    const load=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/package.json');
    const m=load(app.getAppPath()+'/service/magis.js');
    const duration=load(app.getAppPath()+'/service/media-duration.js');
    globalThis.__durationFixtures={original:{detail:m.detail,resolve:m.resolve,mediaInfo:m.mediaInfo},get:duration.get};
    m.detail=(_id,done)=>done(null,{item:{id:'desktop-test',title:'Duración ausente del catálogo',type:'movie',portal:true,duration:0},episodes:[],seasons:[]});
    m.resolve=(_id,_series,_opts,done)=>done(null,{url:mediaUrl+'/controls-90.mp4',mime:'video/mp4',codec:'h264',duration:0,audio:'spa',headers:{},subtitles:[]});
    m.mediaInfo=(_id,_series,done)=>done(null,{audio:'spa',subtitles:[],tracks:[],duration:0});
  },mediaUrl);
  async function start(){
    await page.evaluate(()=>{
      const a=window.__xuper;a.settingsPanel(4);
      const opt=[...document.querySelectorAll('.pb-opt')].find(x=>x._group==='streamMode'&&x._index===1);opt._activate.call(opt);
      a.show('home');const i=a.vod.findIndex(x=>x.id==='desktop-test'),item=a.vod[i];
      item.duration=0;delete item._sourceDuration;item.type='movie';item.kind='película';item._portal=true;item.episodes=[];item.seasons=[];item._detailsLoaded=true;
      a.openPlayer('vod',i);
    });
    await page.waitForFunction(()=>document.getElementById('player-video').currentTime>.2&&document.getElementById('player-video').videoWidth>0,null,{timeout:15000});
  }
  async function showControls(){await page.mouse.move(500,220);await page.mouse.move(550,240);await page.locator('#vod-seekbar').waitFor({state:'visible'});}
  try{
    await start();
    await page.waitForFunction(()=>{const d=Number(document.getElementById('vod-seekbar').getAttribute('aria-valuemax'));return d>=89&&d<=91;},null,{timeout:12000});
    assert.ok(await page.locator('#vod-duration-note').evaluate(n=>n.hidden));
    await showControls();const bar=await page.locator('#vod-seekbar').boundingBox();await page.mouse.click(bar.x+bar.width*.5,bar.y+bar.height/2);
    await page.waitForFunction(()=>new URL(document.getElementById('player-video').currentSrc||'http://localhost').searchParams.get('start')==='45'&&document.getElementById('player-video').currentTime>.2&&document.getElementById('player-video').videoWidth>0,null,{timeout:15000});
    checks.push('missing catalog/portal duration recovered from real FFmpeg source metadata, then 50% seek targets 45s');console.log('PASS:',checks.at(-1));
    await application.evaluate(({app})=>{
      const load=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/package.json');
      load(app.getAppPath()+'/service/media-duration.js').get=(_id,done)=>done(null,{duration:0,available:false});
    });
    await start();await showControls();
    assert.equal(await page.locator('#vod-time-total').textContent(),'--:--:--');
    assert.equal(await page.locator('#vod-forward').isDisabled(),false);assert.equal(await page.locator('#vod-rewind').isDisabled(),false);
    const before=await page.locator('#player-video').evaluate(v=>v.currentTime);
    await page.locator('#vod-forward').click();
    await page.waitForFunction(before=>{const v=document.getElementById('player-video');const start=Number(new URL(v.currentSrc||'http://localhost').searchParams.get('start'));return start>=Math.floor(before)+9&&start<=Math.floor(before)+12&&v.readyState>=2;},before,{timeout:15000});
    checks.push('unknown full duration is shown honestly and +10s remains usable without metadata');console.log('PASS:',checks.at(-1));
    await showControls();await page.locator('#vod-toggle').click();await page.waitForFunction(()=>document.getElementById('player-video').paused);
    const unknown=await page.locator('#vod-seekbar').boundingBox();await page.mouse.click(unknown.x+unknown.width*.6,unknown.y+unknown.height/2);
    await page.waitForTimeout(31000);
    assert.equal(await page.locator('#player-video').evaluate(v=>v.paused),true);
    assert.equal(await page.evaluate(()=>window.__xuper.state.streamError),'');
    assert.equal(await page.locator('#desktop-playback-message').isVisible(),false);
    checks.push('clicking unknown-duration timeline does not start a spinner or false 30s playback failure');console.log('PASS:',checks.at(-1));
  }finally{
    await page.evaluate(()=>window.__xuper.show('home'));
    await application.evaluate(({app})=>{
      const load=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/package.json');
      Object.assign(load(app.getAppPath()+'/service/magis.js'),globalThis.__durationFixtures.original);
      load(app.getAppPath()+'/service/media-duration.js').get=globalThis.__durationFixtures.get;
      delete globalThis.__durationFixtures;
    });
  }
  const result={status:'PASS',checks,host:'Linux Electron / real bundled-path FFmpeg integration; external service not used'};
  fs.writeFileSync(path.join(output,'duration-regression-result.json'),JSON.stringify(result,null,2));return result;
};
