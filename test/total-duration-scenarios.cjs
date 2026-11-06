'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
module.exports=async function totalDuration(application,page,mediaUrl,output){
  const checks=[];const observations=[];
  async function openHls(known){
    await page.evaluate(({url,known})=>{
      const a=window.__xuper;a.show('home');const i=a.vod.findIndex(x=>x.id==='desktop-test');const item=a.vod[i];
      item._portal=false;item.streamUrl=url;item.type='movie';item.kind='película';item.episodes=[];item.seasons=[];item.duration=known;
      delete item._sourceDuration;delete item._durationProbe;item._detailsLoaded=true;
      a.openPlayer('vod',i);
    },{url:mediaUrl+'/partial-total.m3u8?case='+Date.now(),known});
    await page.waitForFunction(()=>{const v=document.getElementById('player-video');return v.currentTime>.1&&v.videoWidth>0&&v._xuperTimeline?.kind==='hls';},null,{timeout:15000});
  }
  try{
    await openHls(12);
    let early=await page.evaluate(()=>{const v=document.getElementById('player-video');return {native:v.duration,current:v.currentTime,timeline:v._xuperTimeline,label:document.getElementById('vod-time-total').textContent,max:document.getElementById('vod-seekbar').getAttribute('aria-valuemax')};});
    observations.push(early);assert.equal(early.timeline.complete,false);assert.ok(early.native>0&&early.native<12,'actual MediaSource reports only the first partial playlist');
    assert.equal(early.label,'00:00:12');assert.equal(early.max,'12');
    await page.waitForFunction(()=>document.getElementById('player-video')._xuperTimeline?.complete===true,null,{timeout:16000});
    assert.equal(await page.locator('#vod-time-total').textContent(),'00:00:12');
    checks.push('real growing HLS starts with a short native duration, but title total stays12 from first playback through ENDLIST');console.log('PASS:',checks.at(-1));
    await page.evaluate(()=>window.__xuper.show('home'));
    assert.equal(await page.locator('#player-video').evaluate(v=>v._xuperTimeline.kind),'none');
    await openHls(0);
    assert.equal(await page.locator('#vod-time-total').textContent(),'--:--:--');
    await page.waitForFunction(()=>document.getElementById('player-video')._xuperTimeline?.complete===true,null,{timeout:16000});
    await page.waitForFunction(()=>document.getElementById('vod-time-total').textContent==='00:00:12');
    checks.push('unknown progressive HLS total is not replaced by buffer end; complete manifest reveals true total before video end');console.log('PASS:',checks.at(-1));
    await application.evaluate(({app},mediaUrl)=>{
      const load=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/package.json');const m=load(app.getAppPath()+'/service/magis.js');
      globalThis.__totalOriginal={resolve:m.resolve,mediaInfo:m.mediaInfo};
      m.resolve=(_id,_series,_opts,done)=>done(null,{url:mediaUrl+'/controls-90.mp4',mime:'video/mp4',codec:'h264',duration:12,audio:'spa',headers:{},subtitles:[]});
      m.mediaInfo=(_id,_series,done)=>done(null,{audio:'spa',duration:12,tracks:[],subtitles:[]});
    },mediaUrl);
    await page.evaluate(()=>{
      const a=window.__xuper;a.show('home');a.settingsPanel(4);
      const choice=[...document.querySelectorAll('.pb-opt')].find(n=>n._group==='streamMode'&&n._index===1);choice._activate.call(choice);a.show('home');
      const i=a.vod.findIndex(x=>x.id==='desktop-test'),item=a.vod[i];item._portal=true;item.duration=12;item._detailsLoaded=true;delete item._sourceDuration;
      a.openPlayer('vod',i);
    });
    await page.waitForFunction(()=>window.__xuper.state.playerItem._sourceDuration>=89&&document.getElementById('vod-time-total').textContent==='00:01:30',null,{timeout:12000});
    const position=await page.locator('#player-video').evaluate(v=>v.currentTime);assert.ok(position<12,'correct total must arrive before provisional duration is reached');
    await page.mouse.move(500,220);await page.mouse.move(550,240);const bar=await page.locator('#vod-seekbar').boundingBox();
    await page.mouse.click(bar.x+bar.width*.5,bar.y+bar.height/2);
    await page.waitForFunction(()=>new URL(document.getElementById('player-video').currentSrc||'http://localhost').searchParams.get('start')==='45',null,{timeout:15000});
    checks.push('positive but short catalog12 is verified against source90 immediately, and midpoint seek targets45 rather than6');console.log('PASS:',checks.at(-1));
  }finally{
    await page.evaluate(()=>window.__xuper.show('home'));
    await application.evaluate(({app})=>{if(globalThis.__totalOriginal){const load=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/package.json');Object.assign(load(app.getAppPath()+'/service/magis.js'),globalThis.__totalOriginal);delete globalThis.__totalOriginal;}});
  }
  const result={status:'PASS',checks,observations,host:'Linux Electron; real HLS MediaSource and FFmpeg fixtures; external service not used'};
  fs.writeFileSync(path.join(output,'total-duration-result.json'),JSON.stringify(result,null,2));return result;
};
