import assert from 'node:assert/strict';
import test from 'node:test';
import {audioActivation} from '../src/fx/audio-activation.ts';

test('the first genuine mouse, touch release or ordinary key can silently open audio',()=>{
 for(const input of [
  {type:'pointerdown',pointerType:'mouse',button:0},
  {type:'pointerup',pointerType:'touch',button:0},
  {type:'pointerup',pointerType:'pen',button:0},
  {type:'touchend'},
  {type:'keydown'},
  {type:'click',button:0},
 ]) assert.ok(audioActivation({isTrusted:true,...input},true));
});

test('untrusted, repeated, non-activating, and early contact do not wake audio',()=>{
 for(const input of [
  {type:'click',button:0,isTrusted:false},
  {type:'keydown',repeat:true,isTrusted:true},
  {type:'pointermove',pointerType:'touch',isTrusted:true},
  {type:'pointerdown',pointerType:'touch',button:0,isTrusted:true},
  {type:'pointerdown',pointerType:'mouse',button:2,isTrusted:true},
 ]) assert.equal(audioActivation(input,true),false);
 assert.equal(audioActivation({type:'keydown',isTrusted:true},false),false);
});
