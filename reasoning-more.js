/* More extras for reasoning-test.html, set up by the page with MigaMore(page):
 *   who      a profile for each child: results, mistakes, daily puzzles and plan are kept apart
 *   own      the teacher's own questions, mixed into a set
 *   diploma  a printed diploma for one person or a whole class
 *   teams    a team race on the big screen (miga-class.js)
 *   plan     four weeks of ten minutes a day, with a rest day every week
 * page: {el, tx, qx, esc, gridHtml, stepsOf, makeSession, readSetup, start, dayNumber, mistakes, redraw}
 */
var MigaWho=(function(){
"use strict";
// Loaded before the page script, because every saved result asks here for its key.
var KEY="migabuilderReasoningWho",d={cur:"",list:[]};
try{var x=JSON.parse(localStorage.getItem(KEY));if(x&&Array.isArray(x.list))d={cur:String(x.cur||""),list:x.list.filter(function(p){return p&&/^[a-z0-9]{1,12}$/.test(p.id)&&p.name}).slice(0,12)}}catch(e){/* storage is off */}
if(!d.list.some(function(p){return p.id===d.cur}))d.cur="";
function save(){try{localStorage.setItem(KEY,JSON.stringify(d))}catch(e){/* storage is off */}}
return {
 key:function(k){return d.cur?k+"@"+d.cur:k},
 list:function(){return d.list},
 current:function(){return d.list.find(function(p){return p.id===d.cur})||null},
 use:function(id){d.cur=id;save()},
 add:function(name,face){var p={id:Date.now().toString(36).slice(-8)+Math.floor(Math.random()*36).toString(36),name:name.slice(0,24),face:face};d.list.push(p);d.cur=p.id;save()},
 remove:function(){if(!d.cur)return;var end="@"+d.cur;try{Object.keys(localStorage).filter(function(k){return k.indexOf("migabuilderReasoning")===0&&k.slice(-end.length)===end}).forEach(function(k){localStorage.removeItem(k)})}catch(e){/* storage is off */}d.list=d.list.filter(function(p){return p.id!==d.cur});d.cur="";save()}
};
})();

function MigaMore(page){
"use strict";
var el=page.el,tx=page.tx,esc=page.esc,rng=MigaQuestions.rng,TYPES=MigaQuestions.TYPES,OWN="Own questions",FACES=["🦊","🐼","🦁","🐸","🦄","🐙","🐧","🦉","🐯","🐢","🐝","🦖"];
function load(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){/* storage is off */}}

// ---- who is practising ----
function drawWho(){
 var l=MigaWho.list(),c=MigaWho.current();
 el("whoBox").innerHTML=(l.length?"<strong>Who is practising?</strong> <button type='button' class='who' data-id='' aria-pressed='"+!c+"'>🙂 <span>Me</span></button>"+l.map(function(p){return "<button type='button' class='who' data-id='"+p.id+"' aria-pressed='"+(c===p)+"'><span data-no-i18n>"+esc((p.face||"")+" "+p.name)+"</span></button>"}).join(""):"")+
  (l.length<12?"<button type='button' class='who add' data-add>"+(l.length?"＋ Add a child":"👨‍👩‍👧 A profile for each child")+"</button>":"")+(c?"<button type='button' class='linkish' data-del>Delete this profile</button>":"");
}
el("whoBox").addEventListener("click",function(e){
 var b=e.target.closest("button");if(!b)return;
 if(b.dataset.add!=null){el("whoForm").classList.remove("hidden");el("whoName").focus();return}
 if(b.dataset.del!=null){if(!confirm(tx("Delete this profile and all its results on this device?")))return;MigaWho.remove()}else MigaWho.use(b.dataset.id);
 drawWho();page.redraw();
});
el("whoForm").onsubmit=function(e){e.preventDefault();var n=el("whoName").value.trim();if(!n)return;MigaWho.add(n,FACES[MigaWho.list().length%FACES.length]);el("whoName").value="";el("whoForm").classList.add("hidden");drawWho();page.redraw()};

// ---- the teacher's own questions ----
var OWNKEY="migabuilderReasoningOwn",given=null; // given: questions that came with a link or from the teacher's screen
function clean(list){ // [{q, o: options, r: number of the right one, w: explanation}]
 return (Array.isArray(list)?list:[]).slice(0,20).map(function(x){
  if(!x||typeof x.q!=="string"||!x.q.trim()||!Array.isArray(x.o))return null;
  var o=x.o.slice(0,6).map(function(v){return String(v).trim().slice(0,120)}),r=Number(x.r);
  return o.length>1&&o[r]&&new Set(o).size===o.length&&o.every(Boolean)?{q:x.q.trim().slice(0,300),o:o,r:r,w:String(x.w||"").slice(0,400)}:null;
 }).filter(Boolean);
}
function parse(text){
 var bad=0,list=String(text).replace(/\r/g,"").split(/\n\s*\n/).map(function(b){
  var l=b.split("\n").map(function(s){return s.trim()}).filter(Boolean);if(!l.length)return null;
  var x={q:l.shift(),o:[],r:-1,w:""};l.forEach(function(s){if(s[0]===">"){x.w=(x.w+" "+s.slice(1).trim()).trim();return}if(s[0]==="*"){x.r=x.o.length;s=s.slice(1).trim()}x.o.push(s)});
  var c=clean([x])[0];if(!c)bad++;return c;
 }).filter(Boolean);
 return {list:list.slice(0,20),bad:bad};
}
function mine(){var d=load(OWNKEY);return parse(d&&d.text||"").list}
function item(x,r){
 var o=x.o.slice();for(var i=o.length-1;i>0;i--){var j=Math.floor(r()*(i+1)),t=o[i];o[i]=o[j];o[j]=t}
 return {own:true,level:0,type:OWN,text:x.q,options:o,correct:x.o[x.r],hint:"",steps:(x.w?[x.w]:[]).concat(MigaQuestions.answer(x.o[x.r]))};
}
var own={
 TYPE:OWN,clean:clean,
 set:function(list){given=list?clean(list):null;return given},
 list:function(){return given||(el("ownMix").checked?mine():[])},
 // Spread the own questions evenly through the set.
 mix:function(items,list,seed){if(!list||!list.length)return items;var r=rng(seed+7),out=items.slice(),n=list.length,step=(items.length+n)/n;list.forEach(function(x,i){out.splice(Math.min(out.length,Math.floor((i+.5)*step)),0,item(x,r))});return out},
 encode:function(list){return btoa(String.fromCharCode.apply(null,new TextEncoder().encode(JSON.stringify(list)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")},
 decode:function(s){try{return clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),function(c){return c.charCodeAt(0)}))))}catch(e){return []}}
};
function drawOwn(){var p=parse(el("ownText").value);el("ownSay").textContent=p.bad?"Questions that are not ready: "+p.bad+". Each needs a star in front of one right answer and at least one wrong answer.":"Questions ready: "+p.list.length}
(function(){var d=load(OWNKEY)||{};el("ownText").value=d.text||"";el("ownMix").checked=!!d.on;drawOwn()})();
function keepOwn(){save(OWNKEY,{text:el("ownText").value.slice(0,20000),on:el("ownMix").checked});drawOwn()}
el("ownText").oninput=function(){if(el("ownText").value.trim())el("ownMix").checked=true;keepOwn()};el("ownMix").onchange=keepOwn;

// ---- diplomas ----
// The highest level where at least 60% is right, in the level itself and in all easier ones together.
function reached(items,ok){
 var by={},top=0,right=0,all=0;items.forEach(function(x,i){if(!x.level)return;by[x.level]=by[x.level]||[0,0];by[x.level][1]++;if(ok[i])by[x.level][0]++});
 for(var n=1;n<=7;n++){var b=by[n];if(!b)continue;right+=b[0];all+=b[1];if(b[0]/b[1]>=.6&&right/all>=.6)top=n}return top;
}
function diploma(people){ // [{name, right, total, level, plan}]
 var l=window.I18N&&I18N.getLang?I18N.getLang():"en",day=new Date().toLocaleDateString(l,{day:"numeric",month:"long",year:"numeric"});
 el("sheet").innerHTML=people.map(function(p){return "<div class='dip'><p class='medal'>🏅</p><h1>Diploma</h1><p class='name' data-no-i18n>"+esc(p.name)+"</p><p>"+(p.plan?"has finished four weeks of reasoning practice":"has completed the Reasoning Test")+"</p>"+(p.plan?"":"<p class='big'>Right answers: "+p.right+" of "+p.total+"</p>"+(p.level?"<p>Highest level reached: "+p.level+" of 7</p><p class='stars' aria-hidden='true'>"+"★".repeat(p.level)+"<span>"+"★".repeat(7-p.level)+"</span></p>":""))+"<div class='sign'><span data-no-i18n>"+esc(day)+"</span><span>Signature</span></div><small>Practice puzzles from migabuilder.com. Not an IQ score.</small></div>"}).join("");
 document.body.classList.add("sheet-on");setTimeout(function(){window.print()},60);
}
function myName(){var w=MigaWho.current();return w?w.name:(prompt(tx("Name on the diploma:"))||"").trim().slice(0,40)}

// ---- a team race on the big screen ----
function teamRace(){
 var s=page.readSetup(),ABC="ABCDEF";s.total=10;s.seed=1+Math.floor(Math.random()*2147483646);
 var list=page.makeSession(s).map(function(x){
  var why=page.stepsOf(x).slice(0,-1).map(page.qx).map(tx).join(" · ");
  if(!x.visual)return {q:page.qx(x.text),opts:x.options.map(page.qx),a:x.options.indexOf(x.correct),why:why,time:40};
  return {q:tx("Which picture completes the grid?"),opts:x.options.map(function(o,i){return ABC.charAt(i)}),a:Number(x.correct),why:why,time:40,
   pic:"<div class='racepic'><div class='puzzle'>"+page.gridHtml(x,"<i class='gap'>?</i>")+"</div><div class='raceopts'>"+x.options.map(function(o,i){return "<span>"+o+"<b>"+ABC.charAt(i)+"</b></span>"}).join("")+"</div></div>"};
 });
 MigaClass.quiz(list,{title:tx("Team race"),teams:2,sound:true,streak:true,own:true});
}
el("teamBtn").onclick=teamRace;

// ---- the four-week plan ----
var PLAN="migabuilderReasoningPlan",DAYS=28;
function plan(){
 var p=load(MigaWho.key(PLAN));if(!p||!(p.step>=0&&p.step<=DAYS))return null;
 // A rest day passes by itself: the day after it, the next step is open.
 if(p.step<DAYS&&p.step%7===6&&page.dayNumber()>p.last+1){p.step++;save(MigaWho.key(PLAN),p)}
 return p;
}
var TODAY=[TYPES[0],TYPES[1],"Pictures",TYPES[3],"What you missed before","Everything"];
function planSession(s){
 var r=rng(s.seed),w=Math.floor(s.step/7),d=s.step%7,lo=w+1,hi=w+4,out=[],bank=MigaQuestions.bank(),used={};
 function pics(n,type){var l=[];for(var i=0;i<4&&l.length<n;i++)l=l.concat(MigaVisual.make(21,r,s.kids?{kids:true}:type?{type:type}:{}).filter(function(x){return x.level>=lo&&x.level<=hi}));return l.slice(0,n)}
 if(d===4){out=page.mistakes.session(s.seed).slice(0,8);if(out.length>=5)return out;out=[]}
 if(s.kids||d===2){out=pics(40);for(var i=out.length-1;i>0;i--){var j=Math.floor(r()*(i+1)),t=out[i];out[i]=out[j];out[j]=t}out=out.slice(0,8)}
 else for(var k=0;k<8;k++){
  var type=d<4?TYPES[d]:k%4===3?"":[TYPES[0],TYPES[1],TYPES[3]][k%4],lv=lo+Math.floor(k/2);
  if(!type){out.push(pics(1)[0]);continue}
  var pool=bank[lv].filter(function(q){return q.type===type&&!used[q.text]}),q=pool[Math.floor(r()*pool.length)];used[q.text]=1;out.push(q);
 }
 return out.filter(Boolean).sort(function(a,b){return a.level-b.level});
}
function drawPlan(){
 var p=plan(),box=el("planBox"),today=page.dayNumber();
 if(!p){box.innerHTML="<p>Ten minutes a day before a school test. It starts easy and gets harder every week, and one day a week is for resting.</p><div class='actions'><button type='button' class='btn secondary' data-plan='self'>Start: numbers and logic</button><button type='button' class='btn secondary' data-plan='kids'>Start: pictures for children</button></div>";return}
 var rest=p.step<DAYS&&p.step%7===6,dots="";
 for(var i=0;i<DAYS;i++)dots+="<i class='"+(i<p.step?"done":i===p.step?"now":"")+"'>"+(i%7===6?"😴":i<p.step?"✓":i+1)+"</i>";
 box.innerHTML="<div class='plandots' data-no-i18n aria-hidden='true'>"+dots+"</div>"+(p.step>=DAYS?"<p><strong>🎉 All four weeks are done!</strong></p><div class='actions'><button type='button' class='btn' data-plan='dip'>🎓 Print my diploma</button></div>":
  "<p><strong>Day "+(p.step+1)+" of 28</strong> · <span>"+(rest?"Rest day. Play outside and sleep well!":p.kids?"Pictures":TODAY[p.step%7])+"</span></p>"+(rest?"":p.last>=today?"<p>Today is done. Come back tomorrow!</p>":"<div class='actions'><button type='button' class='btn' data-plan='go'>Start today’s ten minutes</button></div>"))+"<button type='button' class='linkish' data-plan='stop'>Delete the plan</button>";
}
el("planBox").addEventListener("click",function(e){
 var b=e.target.closest("[data-plan]");if(!b)return;var a=b.dataset.plan,p=plan(),k=MigaWho.key(PLAN);
 if(a==="self"||a==="kids"){save(k,{step:0,last:0,kids:a==="kids"});drawPlan()}
 else if(a==="stop"){if(confirm(tx("Delete the plan and start from the beginning another time?"))){try{localStorage.removeItem(k)}catch(x){/* storage is off */}drawPlan()}}
 else if(a==="dip"){var n=myName();if(n)diploma([{name:n,plan:true}])}
 else if(a==="go"&&p)page.start({kind:"plan",focus:0,total:8,mixed:false,limit:false,each:true,kids:!!p.kids,step:p.step,seed:1+Math.floor(Math.random()*2147483646)});
});
function planDone(s){var p=plan();if(p&&p.step===s.step&&p.last<page.dayNumber()){p.step++;p.last=page.dayNumber();save(MigaWho.key(PLAN),p)}return s.step+1}
drawWho();
return {own:own,reached:reached,diploma:diploma,myName:myName,planSession:planSession,planDone:planDone,drawPlan:drawPlan};
}
