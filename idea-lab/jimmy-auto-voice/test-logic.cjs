// Deterministic fixture test of script behavior; not an actual browser or phone.
const {readFileSync}=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const script=readFileSync(__dirname+'/Jimmy_Auto_Voice.user.js','utf8');
function fixture(){
 let now=0,nextTimer=0;const timers=new Map(),spoken=[];
 const clock={setTimeout:(fn,ms)=>add(fn,ms,false),setInterval:(fn,ms)=>add(fn,ms,true),clearTimeout:id=>timers.delete(id),clearInterval:id=>timers.delete(id)};
 function add(fn,ms,repeat){const id=++nextTimer;timers.set(id,{fn,ms,repeat,at:now+ms});return id;}
 function advance(ms){const end=now+ms;while(true){const next=[...timers].filter(([_,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;const [id,t]=next;now=t.at;if(t.repeat)t.at+=t.ms;else timers.delete(id);t.fn();}now=end;}
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.style={};this.attrs={};this.events={};this.textContent='';this.value='';}
  append(...items){for(const n of items){n.parentElement=this;this.children.push(n);}}
  setAttribute(k,v){this.attrs[k]=v}
  getAttribute(k){return this.attrs[k]||null}
  addEventListener(k,fn){this.events[k]=fn}
  click(){this.events.click?.()}
  getClientRects(){return [1]}
  closest(selector){if(selector.includes('[hidden]'))return this.hidden?this:null;if(selector.includes('data-message-id'))return this.attrs['data-message-id']?this:null;if(selector.includes('article'))return this.parentElement;return null;}
  cloneNode(){const c=new Element(this.tag);c.textContent=this.textContent;return c;}
  querySelectorAll(){return []}
  querySelector(selector){if(selector.includes('.markdown'))return this.markdown??null;if(selector.includes('copy-turn-action-button'))return this.complete?{}:null;return null;}
 }
 const body=new Element('body'), turns=[], events={};let busy=false,voiceAvailable=true,playback='normal';
 const document={body,hidden:false,getElementById:()=>null,createElement:t=>new Element(t),createTextNode:t=>new Element('#text'),querySelectorAll:()=>turns.map(t=>t.msg),querySelector:()=>busy?{}:null,addEventListener:(k,fn)=>events[k]=fn};
 const loc={pathname:'/c/test'};
 let held, cancels=0;
 const synth={getVoices:()=>voiceAvailable?[{localService:true,lang:'zh-TW',name:'mock'}]:[{localService:false,lang:'zh-TW'}],
 cancel(){cancels++},speak(u){spoken.push(u.text);if(playback==='hold'){held=u;u.onstart();return;}if(playback==='silent')return;clock.setTimeout(()=>{if(playback==='error')u.onerror?.();else{u.onstart?.();u.onend?.();}},10);}};
 const window={speechSynthesis:synth,SpeechSynthesisUtterance:function(t){this.text=t},addEventListener:(k,fn)=>events[k]=fn};window.top=window.self=window;
 function turn(id,text,complete=true){const a=new Element('article'),m=new Element('div');m.attrs['data-message-id']=id;m.markdown=new Element('div');m.markdown.textContent=text;a.complete=complete;a.append(m);turns.push({a,msg:m});return {a,m};}
 turn('old','歷史訊息');
 vm.runInNewContext(script,{window,document,location:loc,Date:{now:()=>now},...clock,console});
 const panel=body.children.at(-1);const [,status,start,stop]=panel.children;
 return {finish:()=>held.onend(),cancels:()=>cancels,advance,spoken,status,start,stop,turn,loc,document,events,setBusy:v=>busy=v,setVoice:v=>voiceAvailable=v,setPlayback:v=>playback=v};
}
function test(name,fn){fn();console.log('PASS '+name);}
test('initial history stays silent',()=>{let f=fixture();f.advance(5000);assert.equal(f.spoken.length,0)});
test('one-time activation and completed reply',()=>{let f=fixture();f.start.click();f.advance(100);f.turn('new','新的回覆');f.advance(3500);assert.equal(f.spoken.length,2);assert.equal(f.spoken[1],'新的回覆');});
test('streaming and incomplete turn are never spoken',()=>{let f=fixture();f.start.click();f.advance(100);let t=f.turn('new','片段',false);f.setBusy(true);f.advance(3500);assert.equal(f.spoken.length,1);f.setBusy(false);t.m.markdown.textContent='完整回覆';f.advance(3500);assert.equal(f.spoken.length,1);t.a.complete=true;f.advance(500);assert.equal(f.spoken[1],'完整回覆')});
test('stable message ID deduplicates re-render',()=>{let f=fixture();f.start.click();f.advance(100);f.turn('same','回答');f.advance(3500);f.turn('same','回答');f.advance(3500);assert.equal(f.spoken.length,2)});
test('stop prevents next response',()=>{let f=fixture();f.start.click();f.advance(100);f.stop.click();f.turn('new','不讀');f.advance(3500);assert.equal(f.spoken.length,1)});
test('chat switch pauses and prevents history replay',()=>{let f=fixture();f.start.click();f.advance(100);f.loc.pathname='/c/other';f.advance(500);f.turn('new','不同對話');f.advance(3500);assert.equal(f.spoken.length,1);assert.match(f.status.textContent,/切換對話/)});
test('no local voice does not use remote voice',()=>{let f=fixture();f.setVoice(false);f.start.click();assert.equal(f.spoken.length,0);assert.match(f.status.textContent,/未找到裝置本機語音/)});
test('speech rejection stops and reports error',()=>{let f=fixture();f.start.click();f.advance(100);f.setPlayback('error');f.turn('new','試音錯誤');f.advance(3500);assert.match(f.status.textContent,/播放未成功/);f.turn('after','不得繼續');f.advance(3500);assert.equal(f.spoken.length,2)});
test('silent playback timeout stops automatically',()=>{let f=fixture();f.setPlayback('silent');f.start.click();f.advance(9000);assert.match(f.status.textContent,/播放未成功/);f.turn('new','不讀');f.advance(3500);assert.equal(f.spoken.length,1)});
test('leaving foreground pauses',()=>{let f=fixture();f.start.click();f.advance(100);f.document.hidden=true;f.events.visibilitychange();f.turn('new','不讀');f.advance(3500);assert.equal(f.spoken.length,1);assert.match(f.status.textContent,/離開前景/)});
test('very long reply breaks into consecutive chunks',()=>{let f=fixture();f.start.click();f.advance(100);let t='這是一個長句。'.repeat(100);f.turn('long',t);f.advance(3500);assert.ok(f.spoken.length>3);assert.equal(f.spoken.slice(1).join(''),t);assert.ok(f.spoken.slice(1).every(x=>x.length<=180))});
test('one activation, three replies in order even if first is still playing',()=>{
 const f=fixture();f.start.click();f.advance(100);f.setPlayback('hold');
 for(let i=1;i<=3;i++){f.turn('r'+i,'回覆'+i);f.advance(3600);}
 assert.deepEqual(f.spoken.slice(1),['回覆1']);
 f.setPlayback('normal');f.finish();f.advance(4000);
 assert.deepEqual(f.spoken.slice(1),['回覆1','回覆2','回覆3']);
 f.stop.click();f.turn('r4','停止後');f.advance(5000);assert.equal(f.spoken.length,4);
});
test('stop cancels active audio, discards queued replies and ignores late end',()=>{
 const f=fixture();f.start.click();f.advance(100);f.setPlayback('hold');
 f.turn('one','測'.repeat(390));f.advance(3600);f.turn('two','排隊');f.advance(3600);
 const before=f.cancels();f.stop.click();assert.ok(f.cancels()>before);
 f.finish();f.turn('three','停止後');f.advance(130000);
 assert.equal(f.spoken.length,2);assert.equal(f.status.textContent,'已停止');
 f.setPlayback('normal');f.start.click();f.advance(4000);assert.equal(f.spoken.length,3);
});
test('cache restore stays silent, then one activation restores detection',()=>{
 const f=fixture();f.start.click();f.advance(100);f.events.pagehide({persisted:true});
 f.events.pageshow?.({persisted:true});f.turn('hidden','略過');f.advance(3600);
 assert.equal(f.spoken.length,1);f.start.click();f.advance(100);
 f.turn('later','恢復後');f.advance(3600);assert.equal(f.spoken.at(-1),'恢復後');
});
console.log('14 fixture cases passed. No actual audio or iOS verification.');
