/* Extras for reasoning-test.html, set up by the page with MigaPlay(page):
 *   mistakes  a new set with only the kinds of question missed before
 *   read      reads questions, hints and steps aloud with the device's own voices
 *   screen    one question with its steps on the teacher's big screen
 *   race      two phones, the same question, the fastest right answer gets the point
 *   calendar  the days with solved daily puzzles, and a reminder for the phone's calendar
 * page: {el, word, tx, qx, gridHtml, hintOf, stepsOf, cheer, show, makeSession, readSetup, setUrl, start, dayNumber, readDaily}
 */
function MigaPlay(page){
"use strict";
var el=page.el,word=page.word,tx=page.tx,rng=MigaQuestions.rng,ABC="ABCDEF";
function lang(){return window.I18N&&I18N.getLang?I18N.getLang():"en"}
function load(key){try{return JSON.parse(localStorage.getItem(key))}catch(e){return null}}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch(e){/* storage is off */}}
// One question as HTML: used on the big screen and in a race.
function card(item){
 return "<p class='qmeta'>"+(item.level?"<span>Level "+item.level+" of 7</span> · ":"")+"<span>"+item.type+"</span></p><h2 class='question'>"+word(item.text)+"</h2>"+(item.visual?"<div class='puzzle'>"+page.gridHtml(item,"<i class='gap'>?</i>")+"</div>":"")+
  "<div class='answers"+(item.visual?" pics"+(item.options.length===4?" four":""):"")+"'>"+item.options.map(function(o,i){return "<button type='button' class='answer' data-i='"+i+"'>"+(item.visual?o+"<b>"+ABC.charAt(i)+"</b>":word(o))+"</button>"}).join("")+"</div>";
}
function valueOf(item,i){return item.visual?String(i):item.options[i]}
function markRight(box,item,mine){box.querySelectorAll(".answer").forEach(function(b){var v=valueOf(item,Number(b.dataset.i));b.disabled=true;b.classList.toggle("is-right",v===item.correct);b.classList.toggle("is-wrong",v===mine&&v!==item.correct)})}

// ---- practise my mistakes ----
// A missed question is kept as {v: 0 text, 1 picture, 2 children's picture, t: skill, s: kind of puzzle, l: level}.
var MISSED="migabuilderReasoningMissed";
function family(item){return item.visual?item.kind:(/^(pair|same|odd|opposite)/.exec(item.shape)||[item.shape])[0]}
function readMissed(){var l=load(MigaWho.key(MISSED));return Array.isArray(l)?l.filter(function(x){return x&&x.l>=1&&x.l<=7&&x.t}):[]}
function usable(){return readMissed().filter(function(x){return lang()==="en"||x.t!=="Verbal reasoning"})} // word questions exist only in English
function kindsLeft(){return new Set(usable().map(function(x){return x.v+x.t+x.s})).size}
var mistakes={
 left:kindsLeft,
 clear:function(){try{localStorage.removeItem(MigaWho.key(MISSED))}catch(e){/* storage is off */}},
 // results: [{item, ok, seen}] — a question that was never reached is not a mistake.
 note:function(results,kids){
  var list=readMissed();
  results.forEach(function(r){
   var x={v:r.item.visual?(kids||r.item.kids?2:1):0,t:r.item.type,s:family(r.item),l:r.item.level},same=function(y){return y.v===x.v&&y.t===x.t&&y.s===x.s};
   if(r.ok){var i=list.findIndex(same);if(i>=0)list.splice(i,1)}
   else if(r.seen&&list.filter(same).length<2)list.push(x);
  });
  save(MigaWho.key(MISSED),list.slice(-60));
 },
 session:function(seed){
  var r=rng(seed),list=usable().map(function(x){return [r(),x]}).sort(function(a,b){return a[0]-b[0]}).map(function(x){return x[1]}),out=[],used=new Set(),bank=MigaQuestions.bank();
  for(var i=0;list.length&&i<7;i++){
   var x=list[i%list.length],item;
   if(x.v){
    var near=MigaVisual.make(x.v===2?21:7,r,x.v===2?{kids:true}:{type:x.t}).filter(function(p){return p.type===x.t});
    near.sort(function(a,b){return Number(b.kind===x.s)-Number(a.kind===x.s)||Math.abs(a.level-x.l)-Math.abs(b.level-x.l)});
    item=near[0];if(item)item.kids=x.v===2;
   }else{
    var pool=bank[x.l].filter(function(q){return q.type===x.t&&!used.has(q.text)}),like=pool.filter(function(q){return family(q)===x.s});if(like.length)pool=like;
    item=pool[Math.floor(r()*pool.length)];if(item)used.add(item.text);
   }
   if(item)out.push(item);
  }
  return out.sort(function(a,b){return a.level-b.level});
 }
};

// ---- read aloud ----
var VOICE={en:"en-US",es:"es-ES",ar:"ar-SA",zh:"zh-CN",sw:"sw-KE",sv:"sv-SE",de:"de-DE",pt:"pt-BR",fr:"fr-FR"},READ="migabuilderReasoningRead";
var read={
 on:load(READ)===1&&"speechSynthesis" in window,
 stop:function(){if("speechSynthesis" in window)speechSynthesis.cancel()},
 // texts: English originals; they are read in the page's language (word questions always in English).
 say:function(texts,item){
  if(!read.on)return;
  var l=VOICE[item&&item.type==="Verbal reasoning"?"en":lang()]||"en-US",all=speechSynthesis.getVoices(),voice=all.find(function(v){return v.lang.replace("_","-")===l})||all.find(function(v){return v.lang.slice(0,2)===l.slice(0,2)});
  if(all.length&&!voice){read.set(false);el("readNote").textContent="This device has no voice for this language.";el("readNote").classList.remove("hidden");return}
  speechSynthesis.cancel();
  texts.forEach(function(t){
   t=page.qx(t).replace(/[\u2066-\u2069]/g,"").replace(/, \?$/,"").replace(/→/g,",").replace(/\|/g,".").replace(/−/g,"-");
   var u=new SpeechSynthesisUtterance(t);u.lang=voice?voice.lang:l;if(voice)u.voice=voice;u.rate=.9;speechSynthesis.speak(u);
  });
 },
 question:function(item){read.say([item.text].concat(item.visual?[]:item.options),item)},
 set:function(on){read.on=on;save(READ,on?1:0);if(!on)read.stop();read.draw()},
 draw:function(){el("readBtn").classList.toggle("hidden",!("speechSynthesis" in window));el("readBtn").textContent=read.on?"🗣 Stop reading aloud":"🗣 Read it to me";el("readBtn").setAttribute("aria-pressed",read.on)}
};
el("readBtn").onclick=function(){el("readNote").classList.add("hidden");read.set(!read.on);if(read.on)read.question(page.current())};
addEventListener("pagehide",read.stop);

// ---- a missed question on the teacher's big screen ----
function screen(setup,order,at,missed){
 var items=page.makeSession(setup),d=document.createElement("dialog"),steps=0;d.className="bigscreen";document.body.appendChild(d);
 d.addEventListener("close",function(){d.remove()});
 function draw(){
  var n=order[at],item=items[n-1],all=page.stepsOf(item),done=steps===all.length,m=missed(n);
  d.innerHTML="<div class='bighead'><strong>Question "+n+"</strong><span>Pupils who missed it: "+m[0]+" of "+m[1]+"</span><button type='button' class='btn secondary' data-a='close'>Close</button></div>"+card(item)+
   "<ol class='"+(steps?"":"hidden")+"'>"+all.slice(0,steps).map(function(x){return "<li>"+word(x)+"</li>"}).join("")+"</ol><div class='navrow'><button type='button' class='btn secondary' data-a='-1'"+(at?"":" disabled")+">← Previous</button><button type='button' class='btn' data-a='step'"+(done?" disabled":"")+">"+(steps<all.length-1?"🧭 Show the next step":"🧭 Show the answer")+"</button><button type='button' class='btn secondary' data-a='1'"+(at<order.length-1?"":" disabled")+">Next →</button></div>";
  d.querySelectorAll(".answer").forEach(function(b){b.disabled=true});if(done)markRight(d,item);
 }
 d.addEventListener("click",function(e){
  var b=e.target.closest("[data-a]");if(!b)return;var a=b.dataset.a;
  if(a==="close"){d.close();d.remove();return}
  if(a==="step")steps++;else{at+=Number(a);steps=0;d.scrollTop=0}
  draw();var f=d.querySelector("[data-a='step']:not(:disabled)")||d.querySelector("[data-a='close']");f.focus({preventScroll:true});
  if(a==="step")d.querySelector("ol li:last-child").scrollIntoView({block:"nearest"}); // the new step can be below the edge of a small screen
 });
 draw();d.showModal();d.querySelector("[data-a='step']").focus({preventScroll:true});
}

// ---- a race on two phones ----
// Each phone measures its own time from the moment it shows the question, so a slow connection costs nobody a point.
var R=null,TOTAL=7,LIMIT=90000,PAUSE=6000;
function raceSay(t){el("raceStatus").textContent=t}
function raceReset(){if(R){clearTimeout(R.timer);clearTimeout(R.check);if(R.link)R.link.close()}R=null}
function raceMake(host,setup){return {host:host,setup:setup,link:null,items:null,i:-1,me:0,you:0,mine:null,theirs:null,over:true}}
function raceHooks(){
 var my=R;
 return {
  onStatus:function(t,k){if(R===my&&!my.items&&(k==="bad"||!my.host))raceSay(t)},
  onOpen:function(){if(R!==my)return;el("raceInvite").innerHTML="";if(my.host)raceNew();else raceSay("Connected. The race starts now.")},
  onMessage:function(m){
   if(R!==my||!m)return;
   if(m.t==="set"&&!my.host&&m.seed>0&&m.seed<2147483648){my.setup.seed=Math.floor(m.seed);my.items=page.makeSession(my.setup);my.me=my.you=0}
   else if(m.t==="go"&&!my.host&&my.items&&my.items[m.i])raceShow(m.i);
   else if(m.t==="end"&&!my.host&&my.items)raceEnd();
   else if(m.t==="again"&&my.host&&my.i===TOTAL)raceNew();
   else if(m.t==="a"&&m.i===my.i&&!my.theirs&&Number(m.ms)>=0){my.theirs={ok:!!m.ok,ms:Number(m.ms)};raceSettle()}
  },
  onClose:function(){if(R!==my)return;clearTimeout(my.timer);clearTimeout(my.check);my.over=true;el("raceBox").querySelectorAll("button").forEach(function(b){b.disabled=true});raceSay("The other phone has left the race.");my.link=null}
 };
}
function raceNew(){
 R.setup.seed=1+Math.floor(Math.random()*2147483646);R.items=page.makeSession(R.setup);R.me=R.you=0;
 R.link.send({t:"set",seed:R.setup.seed});R.link.send({t:"go",i:0});raceShow(0);
}
function raceScore(){el("raceScore").innerHTML="<span>You</span> <bdi dir='ltr'><strong>"+R.me+" – "+R.you+"</strong></bdi> <span>The other</span>"}
function raceShow(i){
 clearTimeout(R.timer);clearTimeout(R.check);R.i=i;R.mine=R.theirs=null;R.over=false;R.picked=null;R.t0=performance.now();raceScore();
 el("raceBox").innerHTML="<p class='bank'><span>Question</span> <bdi dir='ltr'>"+(i+1)+" / "+TOTAL+"</bdi></p>"+card(R.items[i]);raceSay("Go! The fastest right answer gets the point. You can answer once.");
 el("raceBox").querySelectorAll(".answer").forEach(function(b){b.onclick=function(){
  if(R.mine||R.over)return;R.picked=valueOf(R.items[i],Number(b.dataset.i));el("raceBox").querySelectorAll(".answer").forEach(function(x){x.disabled=true});b.classList.add("selected");raceAnswer(R.picked===R.items[i].correct);
 }});
 R.timer=setTimeout(function(){raceAnswer(false)},LIMIT);
}
function raceAnswer(ok){
 if(!R||R.mine||R.over||!R.link)return;
 R.mine={ok:ok,ms:performance.now()-R.t0};R.link.send({t:"a",i:R.i,ok:ok,ms:R.mine.ms});
 if(!R.theirs)raceSay(ok?"Right! Waiting for the other phone…":"Not right. Now the other can take the point.");raceSettle();
}
function raceSettle(){
 if(!R||R.over||!R.theirs)return;
 if(!R.mine){
  // The other was right. I only still have a chance while my own clock is behind theirs.
  if(!R.theirs.ok)return raceSay("The other missed it. Take your time!");
  var left=R.theirs.ms-(performance.now()-R.t0);
  if(left>0){clearTimeout(R.check);R.check=setTimeout(raceSettle,left+5);return}
  return raceAnswer(false);
 }
 R.over=true;clearTimeout(R.timer);clearTimeout(R.check);
 var a=R.mine,b=R.theirs,item=R.items[R.i],me=a.ok&&(!b.ok||a.ms<=b.ms),you=b.ok&&(!a.ok||b.ms<=a.ms);
 if(me)R.me++;if(you)R.you++;raceScore();markRight(el("raceBox"),item,R.picked);
 raceSay(me&&you?"Exactly the same time: a point for both!":me?"⭐ The point is yours!":you?"The other was faster this time.":"Nobody got this one.");if(me||you)page.cheer(me);
 var why=document.createElement("ol");why.className="racewhy";why.innerHTML=page.stepsOf(item).map(function(x){return "<li>"+word(x)+"</li>"}).join("");el("raceBox").appendChild(why);
 if(R.host){var my=R;R.timer=setTimeout(function(){if(R!==my||!my.link)return;if(my.i+1<TOTAL){my.link.send({t:"go",i:my.i+1});raceShow(my.i+1)}else{my.link.send({t:"end"});raceEnd()}},PAUSE)}
}
function raceEnd(){
 clearTimeout(R.timer);R.i=TOTAL;R.over=true;raceScore();raceSay("");
 el("raceBox").innerHTML="<h2>"+(R.me>R.you?"🏆 You won the race!":R.me<R.you?"The other won this race. Well played!":"A draw. Well played, both!")+"</h2><button type='button' class='btn'>Race again</button>";
 el("raceBox").querySelector("button").onclick=function(){if(!R||!R.link)return;if(R.host)raceNew();else{R.link.send({t:"again"});raceSay("Waiting for the other phone…")}};
}
var race={
 host:function(){
  raceReset();var s=page.readSetup();s.total=TOTAL;s.limit=false;s.mixed=false;R=raceMake(true,s);page.show("race");scrollTo(0,0);
  el("raceBox").innerHTML="";el("raceScore").innerHTML="";raceSay("Waiting for the other phone…");
  var code=MigaLink.newCode(10);R.link=MigaLink.host(raceHooks(),code);
  var inv=MigaLink.invite(el("raceInvite"),page.setUrl(s,"&race="+code),"","The other phone opens this link or scans the code:");inv.box.querySelectorAll(".mlink-code,.mlink-note").forEach(function(e){e.remove()});
 },
 join:function(code){
  page.show("race");el("raceScore").innerHTML="";raceSay("You are invited to a race: seven questions, and the fastest right answer gets the point.");
  el("raceBox").innerHTML="<button type='button' class='btn'>Join the race</button>";
  el("raceBox").querySelector("button").onclick=function(){raceReset();var s=page.readSetup();s.total=TOTAL;R=raceMake(false,s);el("raceBox").innerHTML="";raceSay("Connecting…");R.link=MigaLink.join(code,raceHooks())};
 },
 active:function(){return !!(R&&R.link&&R.items)}
};
el("raceBtn").onclick=race.host;
el("raceQuit").onclick=function(){raceReset();el("raceInvite").innerHTML="";page.home()};

// ---- the calendar of solved days, and a reminder ----
var month=0;
function drawCalendar(){
 var d=page.readDaily(),log=d&&d.log||{},now=new Date(),first=new Date(now.getFullYear(),now.getMonth()+month,1),today=page.dayNumber(),days=new Date(first.getFullYear(),first.getMonth()+1,0).getDate(),start=Math.round(Date.UTC(first.getFullYear(),first.getMonth(),1)/864e5),out="",l=lang(),played=0;
 for(var w=0;w<7;w++)out+="<b>"+new Date(2024,0,1+w).toLocaleDateString(l,{weekday:"short"})+"</b>"; // 1 January 2024 was a Monday
 for(var b=(first.getDay()+6)%7;b>0;b--)out+="<i></i>";
 for(var n=0;n<days;n++){var m=log[start+n],right=m?m.replace(/[^12]/g,"").length:0;if(m!=null)played++;out+="<span class='"+(m==null?"":right===3?"all":"some")+(start+n===today?" today":"")+"'>"+(n+1)+(m==null?"":"<small>"+(m?"<bdi dir='ltr'>"+right+"/3</bdi>":"✓")+"</small>")+"</span>"}
 el("calMonth").textContent=first.toLocaleDateString(l,{month:"long",year:"numeric"});el("calGrid").innerHTML=out;el("calCount").textContent="Days played this month: "+played;el("calNext").disabled=month>=0;
}
function reminder(){
 var t=/^(\d\d):(\d\d)$/.exec(el("remindAt").value)||[0,"17","00"],d=new Date();if(d.getHours()*60+d.getMinutes()>=t[1]*60+Number(t[2]))d.setDate(d.getDate()+1);
 var p=function(n){return String(n).padStart(2,"0")},day=d.getFullYear()+p(d.getMonth()+1)+p(d.getDate()),e=new Date(d.getFullYear(),d.getMonth(),d.getDate(),Number(t[1]),Number(t[2])+5);
 return {from:day+"T"+t[1]+t[2]+"00",to:e.getFullYear()+p(e.getMonth()+1)+p(e.getDate())+"T"+p(e.getHours())+p(e.getMinutes())+"00",title:"🧠 "+tx("Today’s three puzzles"),url:location.origin+location.pathname+"?daily=1"};
}
el("calBtn").onclick=function(){var open=el("dailyCal").classList.toggle("hidden");el("calBtn").setAttribute("aria-expanded",!open);month=0;drawCalendar();setGoogle()};
el("calPrev").onclick=function(){month--;drawCalendar()};el("calNext").onclick=function(){month++;drawCalendar()};
function setGoogle(){var r=reminder();el("remindGoogle").href="https://calendar.google.com/calendar/render?action=TEMPLATE&text="+encodeURIComponent(r.title)+"&details="+encodeURIComponent(r.url)+"&dates="+r.from+"/"+r.to+"&recur=RRULE:FREQ%3DDAILY"}
el("remindAt").oninput=setGoogle;
el("remindBtn").onclick=function(){
 var r=reminder(),stamp=new Date().toISOString().replace(/[-:]|\.\d+/g,"");
 var ics=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//MigaBuilder//Reasoning Test//EN","BEGIN:VEVENT","UID:daily-puzzles@migabuilder.com","DTSTAMP:"+stamp,"DTSTART:"+r.from,"DTEND:"+r.to,"RRULE:FREQ=DAILY","SUMMARY:"+r.title,"DESCRIPTION:"+r.url,"URL:"+r.url,"BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+r.title,"TRIGGER:PT0M","END:VALARM","END:VEVENT","END:VCALENDAR",""].join("\r\n");
 var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([ics],{type:"text/calendar"}));a.download="daily-puzzles.ics";a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},5000);
 el("remindSay").textContent="Open the downloaded file to add the reminder to your calendar.";
};
read.draw();
return {mistakes:mistakes,read:read,screen:screen,race:race,drawCalendar:function(){if(!el("dailyCal").classList.contains("hidden")){drawCalendar();setGoogle()}}};
}
