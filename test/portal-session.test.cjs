'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function client() {
  const timers = new Map(); let clock = 0; let serial = 0;
  const context = vm.createContext({ module: { exports: {} }, exports: {}, Buffer, __dirname: '/nonexistent',
    require(id) { if (id === './dnsx') return {}; if (id === './media-duration') return require('../service/media-duration.js'); if (/^(crypto|https|http|url|fs|os|path)$/.test(id)) return require(id); throw Error(id); },
    console: { log() {} }, setTimeout(fn, delay) { const id = ++serial; timers.set(id, { at: clock + delay, fn }); return id; },
    clearTimeout(id) { timers.delete(id); }, Date: class extends Date { static now() { return clock; } }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../service/magis.js'), 'utf8') +
    '\nmodule.exports.test = {setCall: function(fn){call=fn},setPost: function(fn){post=fn},setRescue: function(fn){rescueSeed=fn},call:call,session:session};', context);
  context.module.exports.test.setRescue((tried, done) => done(new Error('sin semillas disponibles')));
  return { ...context.module.exports, tick(ms) {
    const target = clock + ms;
    while (true) { const next = [...timers].filter(([, t]) => t.at <= target).sort((a,b)=>a[1].at-b[1].at)[0];
      if (!next) break; clock=next[1].at; timers.delete(next[0]); next[1].fn(); }
    clock = target;
  }};
}

test('concurrent catalog and detail share one device activation', () => {
  const c=client(); const requests=[]; const answers=[];
  c.test.setCall((route, body, opts, done) => requests.push({route, done}));
  for(let i=0;i<8;i++) c.ensureSession((err, session)=>answers.push({err,session}));
  assert.equal(requests.length,1);
  requests[0].done(null,{snToken:'synthetic-mint',sn:'synthetic-device'});
  assert.equal(requests[1].route,'v8/active');
  requests[1].done(null,{userId:'synthetic-user',userToken:'synthetic-token'});
  assert.equal(answers.length,8); assert.ok(answers.every(a=>!a.err && a.session.ready));
});

test('activation denial reaches every caller without a recursive retry or imported credentials', () => {
  const c=client(); const requests=[]; const answers=[];
  c.test.setCall((route, body, opts, done) => requests.push({route,done}));
  c.ensureSession(err=>answers.push(err)); c.ensureSession(err=>answers.push(err));
  requests[0].done(null,{snToken:'synthetic-mint',sn:'synthetic-device'});
  const denied=Error('portal100024: activation denied'); requests[1].done(denied);
  c.tick(120000);
  assert.equal(requests.length,2); assert.equal(answers.length,2);
  assert.ok(answers.every(e=>e===denied)); assert.equal(c.test.session.ready,false);
});

test('failed activation falls back to a published seed session', () => {
  const c=client(); const requests=[]; const answers=[];
  c.test.setCall((route, body, opts, done)=>requests.push({route,done}));
  c.test.setRescue((tried, done)=>{ c.test.session.userId='seed-user'; c.test.session.userToken='seed-token'; c.test.session.ready=true; done(null,{}); });
  c.ensureSession(err=>answers.push(err));
  const denied=Error('v3/snToken -> portal200001'); denied.portalCode='portal200001';
  requests[0].done(denied);
  assert.equal(answers.length,1); assert.equal(answers[0],null); assert.equal(c.test.session.userId,'seed-user');
});

test('stalled activation times out once and a late answer cannot authorize the next attempt', () => {
  const c=client(); const requests=[]; const answers=[];
  c.test.setCall((route, body, opts, done)=>requests.push({route,done}));
  c.ensureSession(err=>answers.push(err)); c.tick(25000);
  assert.equal(answers.length,1); assert.match(answers[0].message,/25 segundos/);
  c.ensureSession(err=>answers.push(err));
  requests[0].done(null,{snToken:'obsolete',sn:'obsolete'});
  assert.equal(requests.length,2); assert.equal(c.test.session.ready,false);
  requests[1].done(Error('current failure')); assert.equal(answers.length,2);
});

test('authentication failure during activation does not renew its own session', () => {
  const c=client(); let count=0; let result;
  c.test.setPost((route, body, done)=>{ count++; const err=Error('login required'); err.portalCode='aaa100028'; done(err); });
  c.ensureSession(err=>{result=err}); c.tick(100000);
  assert.equal(count,1); assert.equal(result.portalCode,'aaa100028');
});
