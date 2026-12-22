// ==UserScript==
// @name         Jimmy Auto Voice
// @namespace    jimmy.local.autovoice
// @version      0.2.3
// @description  Read only new completed ChatGPT replies using local device speech.
// @match        https://chatgpt.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==
(() => {
  'use strict';
  if (window.top !== window.self || document.getElementById('jimmy-auto-voice')) return;
  const synth = window.speechSynthesis;
  const Utterance = window.SpeechSynthesisUtterance;
  const DELAY = 2200;
  const seen = new Set();
  const records = new Map();
  let boundary = null, lastTurn = null;
  let route = location.pathname, enabled = false, generation = 0, speaking = false, watchdog = null;
  let status = '未啟動';
  let locale = 'zh-TW';

  const panel = document.createElement('aside');
  panel.id = 'jimmy-auto-voice';
  panel.setAttribute('aria-label', 'Jimmy Auto Voice');
  panel.style.cssText = 'position:fixed;z-index:2147483646;top:72px;right:8px;max-width:240px;padding:10px;border:1px solid #475569;border-radius:12px;background:#172033;color:#fff;font:13px system-ui;box-shadow:0 3px 12px #0003';
  const title = document.createElement('strong'); title.textContent = 'Jimmy Auto Voice';
  const info = document.createElement('div'); info.setAttribute('role','status'); info.style.margin='5px 0';
  const start = document.createElement('button'); start.type='button'; start.textContent='啟動＋測音';
  const stop = document.createElement('button'); stop.type='button'; stop.textContent='停止';
  const select = document.createElement('select'); select.setAttribute('aria-label','朗讀語言');
  for (const [value,label] of [['zh-TW','繁體中文'],['zh-CN','普通話'],['en-US','English']]) {
    const opt=document.createElement('option');opt.value=value;opt.textContent=label;select.append(opt);
  }
  for (const b of [start,stop,select]) b.style.cssText='background:#fff;color:#172033;border:0;border-radius:6px;padding:6px;margin:2px;font:inherit';
  panel.append(title,info,start,stop,select); document.body.append(panel);
  function setStatus(s){ status=s; info.textContent=s; }
  setStatus(status);
  function nodes() {
    return [...document.querySelectorAll('[data-message-author-role="assistant"]')];
  }
  function visible(n) {
    return !n.closest('[hidden],[aria-hidden="true"]') && n.getClientRects().length;
  }
  function id(n) {
    // An element reference is not a message identity across DOM remounts.
    return n.getAttribute('data-message-id') || n.closest('[data-message-id]')?.getAttribute('data-message-id');
  }
  function turnNumber(n) {
    const turn=n.closest('[data-testid^="conversation-turn-"]');
    const match=/^conversation-turn-([0-9]+)$/.exec(turn?.getAttribute('data-testid') || '');
    return match ? Number(match[1]) : null;
  }
  function messageText(n) {
    // Keep sibling content blocks in document order, without reading nested matches twice.
    const blocks=[...n.querySelectorAll('.markdown,[data-testid="message-content"]')];
    const roots=blocks.filter(block=>!blocks.some(other=>other!==block && other.contains(block)));
    return (roots.length ? roots : [n]).filter(block=>!block.closest('[hidden],[aria-hidden="true"]')).map(blockText).filter(Boolean).join(' ');
  }
  function blockText(content) {
    const copy=content.cloneNode(true);
    copy.querySelectorAll('button,script,style,svg,nav,[hidden],[aria-hidden="true"],[role="button"],pre').forEach(x=>x.remove());
    copy.querySelectorAll('p,li,h1,h2,h3,h4,td,th,blockquote,br').forEach(x=>x.append(document.createTextNode(' ')));
    return (copy.textContent||'').replace(/https?:\/\/[^\s]+/g,'網址略').replace(/\s+/g,' ').trim();
  }
  function busy(){
    return !!document.querySelector('button[data-testid="stop-button"],button[aria-label="Stop generating"],button[aria-label="Stop streaming"],button[aria-label="停止生成"],button[aria-label="停止產生"],button[aria-label="停止回覆"],button[aria-label="停止回應"]');
  }
  function markExisting() {
    records.clear(); seen.clear();
    const all=nodes();
    // Include hidden history in the baseline, but anchor to the visible tail.
    for(const n of all) { const key=id(n); if(key) seen.add(key); }
    const tail=all.filter(visible).pop();
    boundary=tail && id(tail);
    lastTurn=tail ? turnNumber(tail) : null;
  }
  function track(all) {
    // Only accept a suffix after a known same-session message. If the
    // anchor is virtualized away, wait for it instead of guessing by text.
    const keys=all.map(id);
    const index=keys.lastIndexOf(boundary);
    if(index<0) return;
    for(let i=0;i<=index;i++) if(keys[i]) seen.add(keys[i]);
    for(let i=index+1;i<all.length;i++){
      const key=keys[i];
      if(!key) break; // Wait for a stable ID before advancing past this node.
      if(seen.has(key)) continue;
      const turn=turnNumber(all[i]);
      if(turn!==null && lastTurn!==null && turn<lastTurn) {
        seen.add(key); continue;
      }
      seen.add(key);
      records.set(key,null);
      boundary=key;
      if(turn!==null) lastTurn=turn;
    }
  }
  function localVoice() {
    const local=(synth?.getVoices()||[]).filter(v=>v.localService===true);
    const normalized=locale.toLowerCase();
    return local.find(v=>v.lang.toLowerCase().replace(/_/g,'-')===normalized);
  }
  function chunks(text) {
    const result=[]; let remaining=text;
    while(remaining.length>180){
      let cut=180;
      const part=remaining.slice(0,180);
      const match=Math.max(...['。','！','？','；','，','. ','! ','? ',' '].map(c=>part.lastIndexOf(c)));
      if(match>45) cut=match+1;
      if(/[\uD800-\uDBFF]/.test(remaining[cut-1])) cut--;
      result.push(remaining.slice(0,cut));remaining=remaining.slice(cut).trimStart();
    }
    if(remaining) result.push(remaining);
    return result;
  }
  function cancel() { generation++; speaking=false; clearTimeout(watchdog); watchdog=null; if(synth) synth.cancel(); }
  function playbackFailed(message){enabled=false;cancel();markExisting();start.textContent='啟動＋測音';setStatus(message);}
  function speak(text,test=false){
    if(!synth||!Utterance) { playbackFailed('此瀏覽器不支援朗讀'); return; }
    const voice=localVoice();
    if(!voice) { playbackFailed('本機 '+locale+' 語音不可用，已停止'); return; }
    cancel();const current=generation, parts=chunks(text); let i=0; speaking=true;
    function next(){
      if(current!==generation) return;
      // A navigation can happen between two polls, including during onend.
      if(document.hidden || location.pathname!==route){
        playbackFailed('已離開原對話或前景，已停止');
        return;
      }
      if(i>=parts.length){speaking=false;setStatus(enabled?'等待下一則回覆':'已停止');return;}
      const u=new Utterance(parts[i++]);u.voice=voice;u.lang=voice.lang;u.rate=0.95;
      const fail=()=>{if(current===generation)playbackFailed('播放未成功；請停車後重新測音');};
      watchdog=setTimeout(fail,8000);
      u.onstart=()=>{if(current===generation){clearTimeout(watchdog);watchdog=setTimeout(fail,120000);setStatus(test?'測試朗讀中':'正在朗讀 '+i+'/'+parts.length);}};
      u.onend=()=>{if(current===generation){clearTimeout(watchdog);next();}};
      u.onerror=fail;
      try{synth.speak(u);}catch{fail();}
    }
    next();
  }
  start.addEventListener('click',()=>{if(enabled){enabled=false;cancel();markExisting();start.textContent='啟動＋測音';setStatus('已暫停');return;}markExisting();
    if(!boundary || location.pathname!==route || document.hidden){
      setStatus('等待原對話載入，尚未啟動');return;
    }
    enabled=true;start.textContent='暫停';speak('Jimmy 自動朗讀已啟動。下一則新回覆完成後，會嘗試自動朗讀。',true);});
  stop.addEventListener('click',()=>{enabled=false;cancel();markExisting();start.textContent='啟動＋測音';setStatus('已停止');});
  select.addEventListener('change',()=>{
    locale=select.value;
    if(enabled) playbackFailed('語言已切換，已停止');
    else setStatus('未啟動');
  });
  markExisting();
  function tick(){
    if(location.pathname!==route){
      route=location.pathname; enabled=false;cancel();seen.clear();markExisting();start.textContent='啟動＋測音';setStatus('已切換對話；請停車後重新啟動');return;
    }
    if(!enabled) return;
    if(document.hidden){ playbackFailed('頁面已離開前景，已停止'); return; }
    const all=nodes().filter(visible);
    track(all);
    const live=new Map(all.map(n=>[id(n),n]));
    const latest=boundary;
    const now=Date.now(), generating=busy();
    for(const [key,prior] of records){
      const n=live.get(key);
      if(!n){ records.set(key,null); continue; }
      const text=messageText(n);
      if(!prior || prior.text!==text || (key===latest && generating)){
        records.set(key,{text,stableAt:now});
      }
    }
    if(speaking || generating) return;
    for(const [key,record] of records){
      // A pending earlier reply must never be discarded just because a
      // later one already has completion controls.
      if(!record || !record.text || now-record.stableAt<DELAY) return;
      if(!completed(live.get(key))){
        setStatus('等待回覆完成或介面辨識');return;
      }
      records.delete(key);speak(record.text);return;
    }
  }
  function completed(newest){
    const turn=newest.closest('article,[data-testid^="conversation-turn"]')||newest.parentElement?.parentElement;
    const complete=turn?.querySelector('button[data-testid="copy-turn-action-button"],button[data-testid="good-response-turn-action-button"],button[aria-label="Copy"],button[aria-label="複製"],button[aria-label="复制"],button[aria-label="Read aloud"],button[aria-label="朗讀"],button[aria-label="朗读"]');
    return !!complete;
  }
  let timer=setInterval(tick,400);
  document.addEventListener('visibilitychange',()=>{if(document.hidden && enabled)playbackFailed('頁面已離開前景；請停車後重新啟動');});
  window.addEventListener('pagehide',()=>{
    clearInterval(timer);timer=null;
    if(enabled) playbackFailed('已暫停');
    records.clear();
  });
  window.addEventListener('pageshow',()=>{
    if(timer!==null) return;
    route=location.pathname;
    seen.clear();markExisting();
    timer=setInterval(tick,400);
  });
})();
