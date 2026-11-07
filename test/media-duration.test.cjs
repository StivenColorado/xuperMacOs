'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

function fixture(cachedAddresses = {}) {
  const requests=[], timers=new Map();let serial=0;
  const context=vm.createContext({ module:{exports:{}}, exports:{}, __dirname:path.resolve(__dirname,'../service'),
    process:{env:{XUPER_FFMPEG_PATH:'/synthetic/ffmpeg'},platform:'win32'},
    require(name){
      if(name==='./dnsx')return {cached(host){return cachedAddresses[host] ? {ips:cachedAddresses[host]} : null;},ffmpegTlsArgs(){return ['-tls_verify','1'];},isCacheFlyIp(ip){return /^66\.225\./.test(ip);}};
      if(name==='./ffmpeg-path')return ()=>process.env.XUPER_FFMPEG_PATH||'/usr/bin/ffmpeg';
      if(name==='child_process')return {spawn(binary,args,options){const child=new EventEmitter();child.stderr=new EventEmitter();child.kills=[];child.kill=signal=>child.kills.push(signal);requests.push({binary,args,options,child});return child;}};
      return require(name);
    },
    setTimeout(fn,ms){const id=++serial;timers.set(id,{fn,ms});return id;},clearTimeout(id){timers.delete(id);}
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../service/media-duration.js'),'utf8'),context);
  return {api:context.module.exports,requests,timers,expire(){const list=[...timers.values()];timers.clear();list.forEach(x=>x.fn());}};
}

test('duration units, clocks, decimal seconds and milliseconds are normalized',()=>{
  const {api}=fixture();
  for(const [input,expected] of [[90,90],['900000',900],['01:25:10.5',5110.5],['25:10',1510],['25:10.5',1510.5],['1h25m',5100],['1 h 25 min',5100],['2 horas 5 minutos 10 segundos',7510],['1.5 hours',5400],['90 sec',90],['00:00:00.00',0],['01:75:00',0],['N/A',0],['—',0],[Infinity,0],[-5,0]])assert.equal(api.seconds(input),expected,String(input));
});

test('explicitly verified metadata skips subprocess and stream credentials never leave the module',()=>{
  const {api,requests}=fixture();const id=api.register({url:'https://example.invalid/private?token=secret',headers:{Authorization:'secret'},duration:'01:00:00',durationVerified:true});let result;
  api.get(id,(error,value)=>{assert.equal(error,null);result=value});
  assert.equal(result.duration,3600);assert.equal(result.available,true);assert.equal(result.verified,true);assert.equal(requests.length,0);assert.ok(!JSON.stringify(result).includes('secret'));
});

test('positive provisional metadata is verified once and a longer source duration wins',()=>{
  const {api,requests}=fixture();const stream={url:'https://example.invalid/movie.mp4',duration:12};const id=api.register(stream);const answers=[];
  api.get(id,(error,result)=>{assert.equal(error,null);answers.push(result)});
  assert.equal(requests.length,1);assert.equal(answers.length,0);
  requests[0].child.stderr.emit('data','Duration: 00:01:30.00, start: 0.0\n');
  assert.equal(answers.length,1);assert.equal(answers[0].duration,90);assert.equal(answers[0].verified,true);
  api.get(id,(error,result)=>{assert.equal(result.duration,90);assert.equal(result.verified,true)});
  assert.equal(requests.length,1);assert.equal(stream.duration,12,'the provisional caller record was not mutated');
});

test('unavailable source duration preserves provisional metadata without marking it verified',()=>{
  const f=fixture();const id=f.api.register({url:'https://example.invalid/movie.mp4',duration:12});const answers=[];
  f.api.get(id,(error,result)=>{assert.equal(error,null);answers.push(result)});f.expire();
  assert.equal(answers.length,1);assert.equal(answers[0].duration,12);assert.equal(answers[0].available,true);assert.equal(answers[0].verified,false);
  f.api.get(id,(error,result)=>assert.equal(result.verified,false));assert.equal(f.requests.length,1);
});

test('concurrent requests share one bounded FFmpeg process and recover split Duration output',()=>{
  const {api,requests,timers}=fixture();const id=api.register({url:'https://example.invalid/private?token=secret',headers:{Authorization:'secret','User-Agent':'Synthetic'}});const results=[];
  api.get(id,(error,result)=>results.push({error,result}));api.get(id,(error,result)=>results.push({error,result}));
  assert.equal(requests.length,1);const probe=requests[0];assert.equal(probe.options.windowsHide,true);assert.ok(probe.args.includes('-tls_verify'));assert.ok(probe.args.includes('Authorization: secret\r\n'));
  probe.child.stderr.emit('data','Input #0: test\n  Dura');probe.child.stderr.emit('data','tion: 00:01:30.00, start: 0, bitrate: 50 kb/s\n');
  assert.equal(results.length,2);for(const answer of results){assert.equal(answer.error,null);assert.equal(answer.result.duration,90);assert.equal(answer.result.available,true);assert.equal(answer.result.verified,true)}
  assert.equal(timers.size,0);assert.deepEqual(probe.child.kills,['SIGKILL']);probe.child.emit('close',1);assert.equal(results.length,2);
  api.get(id,(error,result)=>assert.equal(result.duration,90));assert.equal(requests.length,1);
});

test('a stalled input times out once without an error overlay or credential disclosure',()=>{
  const f=fixture();const id=f.api.register({url:'https://example.invalid/never?token=secret'});const answers=[];
  f.api.get(id,(error,result)=>answers.push({error,result}));assert.equal([...f.timers.values()][0].ms,8000);f.expire();
  assert.equal(answers.length,1);assert.equal(answers[0].error,null);assert.equal(answers[0].result.duration,0);assert.equal(answers[0].result.available,false);
  assert.equal(answers[0].result.verified,false);
  f.requests[0].child.emit('error',Error('private token=secret'));f.requests[0].child.emit('close',1);assert.equal(answers.length,1);assert.ok(!JSON.stringify(answers).includes('secret'));
});

test('registry is bounded and close cancels pending probes',()=>{
  const f=fixture();const first=f.api.register({url:'https://example.invalid/a'});for(let i=0;i<100;i++)f.api.register({url:'https://example.invalid/'+i});
  f.api.get(first,error=>assert.match(error.message,/no disponible/));
  const id=f.api.register({url:'https://example.invalid/probe'});let called=0;f.api.get(id,(error,result)=>{called++;assert.equal(result.available,false)});f.api.close();assert.equal(called,1);assert.equal(f.timers.size,0);assert.equal(f.requests[0].child.kills.length,1);
});

test('HTTP probing reuses cached DNS with the original Host and HTTPS retains TLS hostname',()=>{
  const f=fixture({'media.example.invalid':['203.0.113.17'],'localhost':['203.0.113.18']});
  const http=f.api.register({url:'http://media.example.invalid:8080/video.mp4?token=secret',headers:{host:'obsolete.invalid',Authorization:'secret'}});
  f.api.get(http,()=>{});
  const httpArgs=f.requests[0].args;
  assert.equal(httpArgs[httpArgs.indexOf('-i')+1],'http://203.0.113.17:8080/video.mp4?token=secret');
  const headers=httpArgs[httpArgs.indexOf('-headers')+1];
  assert.ok(headers.includes('Host: media.example.invalid:8080\r\n'));assert.ok(headers.includes('Authorization: secret\r\n'));assert.ok(!headers.includes('obsolete.invalid'));
  f.requests[0].child.emit('close',1);
  const https=f.api.register({url:'https://media.example.invalid/video.mp4'});f.api.get(https,()=>{});
  const httpsArgs=f.requests[1].args;
  assert.equal(httpsArgs[httpsArgs.indexOf('-i')+1],'https://media.example.invalid/video.mp4');
  assert.equal(httpsArgs[httpsArgs.indexOf('-tls_verify')+1],'1');
  f.requests[1].child.emit('close',1);
  const localhost=f.api.register({url:'http://localhost/video.mp4'});f.api.get(localhost,()=>{});
  const localArgs=f.requests[2].args;assert.equal(localArgs[localArgs.indexOf('-i')+1],'http://localhost/video.mp4');
  f.api.close();
});

test('HTTPS to a cached CacheFly address is probed by IP with the portal Host',()=>{
  const f=fixture({'cdn.example.invalid':['66.225.197.106']});
  const id=f.api.register({url:'https://cdn.example.invalid/vod/a.ts'});f.api.get(id,()=>{});
  const args=f.requests[0].args;
  assert.equal(args[args.indexOf('-i')+1],'https://66.225.197.106/vod/a.ts');
  assert.ok(args[args.indexOf('-headers')+1].includes('Host: cdn.example.invalid\r\n'));
});
