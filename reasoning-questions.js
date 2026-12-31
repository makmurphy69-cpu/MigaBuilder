/* Number, logic, verbal and sequence questions for reasoning-test.html.
 *
 *   MigaQuestions.sample(total, random, {shuffled, type, words}) → questions (words:false leaves the English word questions out)
 *   MigaQuestions.show(text)   → the same text in the visitor's language
 *
 * Every question has a hint (a nudge, never the answer) and steps (how to reason; only the last one gives the answer).
 * Sentences are made with M('… {0} …', values): the English text is the value the code works with, and show()
 * looks the sentence up in i18n/reasoning-questions.js and fills the values in again.
 */
(function(root){
"use strict";
var BANDS=[1,2,3,4,5,6,7],PER_BAND=150,TYPES=["Number patterns","Logic","Verbal reasoning","Sequence reasoning"],bank=null,MADE=Object.create(null);
function fill(s,v){return s.replace(/\{(\d)\}/g,function(m,i){return v[i]})}
function M(sentence){var v=[].slice.call(arguments,1),en=fill(sentence,v);MADE[en]=[sentence,v.map(String)];return en}
var WORDS=Object.create(null);
function show(text){
 var lang=root.I18N&&root.I18N.getLang?root.I18N.getLang():"en",m=MADE[text],tr=function(s){return lang==="en"?s:WORDS[s]&&WORDS[s][lang]||root.I18N.tr(s)};
 if(m)return fill(tr(m[0]),m[1].map(show));
 var out=tr(text);
 // Sums, number rows and names read from left to right, also inside Arabic sentences.
 return lang==="ar"&&out===text?"\u2066"+text+"\u2069":out;
}
function rng(seed){var x=seed|0;return function(){x=(x*1664525+1013904223)|0;return (x>>>0)/4294967296}}
function shuffle(a,r){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(r()*(i+1)),t=a[i];a[i]=a[j];a[j]=t}return a}
function makeOptions(correct,wrong,r){
 var vals=[String(correct)],num=/^-?\d+$/.test(String(correct));
 wrong.map(String).forEach(function(w){if(vals.length<4&&vals.indexOf(w)<0&&!(num&&Number(w)<0))vals.push(w)});
 for(var extra=1;num&&vals.length<4;extra++){var v=String(Number(correct)+extra);if(vals.indexOf(v)<0)vals.push(v)}
 return shuffle(vals,r)
}
// shape: the kind of puzzle, so one test does not keep asking the same thing.
function q(shape,text,correct,wrong,hint,steps,type,L,r){
 return {shape:shape,text:text,options:makeOptions(correct,shuffle(wrong,r),r),correct:String(correct),hint:hint,steps:steps,type:type,level:L};
}
function answer(x){return M("So the answer is: {0}",x)}
function work(sum,x){return M("Work it out: {0} = {1}",sum,x)}
function between(r,a,b){return a+Math.floor(r()*(b-a+1))}
function pick(list,r){return list[Math.floor(r()*list.length)]}
function gaps(s){return s.slice(1).map(function(v,i){return v-s[i]})}
function cap(s){return s.charAt(0).toUpperCase()+s.slice(1)}
function next(s){return M("What comes next? {0}",s.join(", ")+", ?")}
function plus(d){return (d<0?" − ":" + ")+Math.abs(d)}
// Every maker gets the difficulty level (1–7), a counter that rotates the kinds, and the random source.
function numberQuestion(L,n,r){
 var T=TYPES[0],kinds=[["steps","times","sum","rate"],["steps","times","sum","rate","squares"],["grow","times","squares","rate","machine"],["grow","addup","squares","machine","woven"],["grow","addup","machine","woven","percent"],["addup","machine","woven","percent","twostep"],["machine","woven","percent","twostep","cubes"]][L-1],kind=kinds[n%kinds.length],s=[],i,a,d,k,ans;
 if(kind==="steps"){a=between(r,2,20);d=between(r,2,5+L*4);if(r()<.4){a+=d*5;d=-d}for(i=0;i<4;i++)s.push(a+d*i);ans=a+d*4;return q(kind,next(s),ans,[ans+1,ans-1,ans+Math.abs(d),ans+2],"Write the difference between each pair of neighbours.",[d>0?M("Every number is {0} more than the one before.",d):M("Every number is {0} less than the one before.",-d),work(s[3]+plus(d),ans)],T,L,r)}
 if(kind==="times"){k=between(r,2,L>1?4:3);a=between(r,1,9);s=[a,a*k,a*k*k,a*k*k*k];ans=s[3]*k;return q(kind,next(s),ans,[ans+k,ans-s[0]*k,s[3]+s[2],s[3]*(k+1)],"Test one simple operation against every step, not only the first one.",[M("Every number is the one before times {0}.",k),work(s[3]+" × "+k,ans)],T,L,r)}
 if(kind==="sum"){a=between(r,2,9);k=between(r,2,9);d=between(r,2,12);ans=d+a*k;return q(kind,M("Work out: {0} = ?",d+" + "+a+" × "+k),ans,[(d+a)*k,ans-a,ans+k,d+a+k],"Multiplication comes before addition.",[M("First multiply: {0}",a+" × "+k+" = "+a*k),work(d+" + "+a*k,ans)],T,L,r)}
 if(kind==="rate"){k=between(r,2,9);a=between(r,2,6);d=a+between(r,1,6);ans=k*d;return q(kind,M("{0} tickets cost {1} coins. How many coins do {2} tickets cost?",a,a*k,d),ans,[ans+k,ans-k,a*k+d-a,ans+a],"Find the price of one first, then multiply.",[M("One ticket costs: {0}",a*k+" ÷ "+a+" = "+k),work(d+" × "+k,ans)],T,L,r)}
 if(kind==="squares"||kind==="cubes"){var p=kind==="squares"?2:3,e=p===2?"²":"³";a=between(r,1,p===2?9:4);d=between(r,-3,5);var term=function(x){return x+e+(d?plus(d):"")};for(i=0;i<4;i++)s.push(Math.pow(a+i,p)+d);ans=Math.pow(a+4,p)+d;return q(kind,next(s),ans,[ans+2,ans-2,s[3]+s[3]-s[2],ans+a+4],"Check whether the numbers sit near square numbers (1, 4, 9, 16) or cube numbers (1, 8, 27, 64).",[M(p===2?"They follow the square numbers: {0}":"They follow the cube numbers: {0}",[0,1,2,3].map(function(x){return term(a+x)}).join(", ")),work(term(a+4),ans)],T,L,r)}
 if(kind==="grow"){a=between(r,1,12);d=between(r,1,6);k=between(r,1,L);s=[a];for(i=0;i<4;i++)s.push(s[i]+d+i*k);ans=s[4]+d+4*k;return q(kind,next(s),ans,[ans-k,ans+k,s[4]+d,ans+1],"Write the gaps in a second row, then look for a pattern in the gaps.",[M("The gaps are: {0}",gaps(s).join(", ")),M("The gaps grow by {0}, so the next gap is {1}.",k,d+4*k),work(s[4]+" + "+(d+4*k),ans)],T,L,r)}
 if(kind==="addup"){s=[between(r,1,6),between(r,2,9)];for(i=0;i<3;i++)s.push(s[i]+s[i+1]);ans=s[3]+s[4];return q(kind,next(s),ans,[s[4]+s[4]-s[3],ans+1,ans-2,s[4]*2],"When the gaps look like the sequence itself, try adding neighbours.",["Every number is the sum of the two before it.",M("Check it: {0}",s[0]+" + "+s[1]+" = "+s[2]),work(s[3]+" + "+s[4],ans)],T,L,r)}
 if(kind==="machine"){k=between(r,2,3+Math.floor(L/2));d=between(r,-3,9);if(!d)d=4;a=between(r,2,6);var c=a+between(r,1,3),x=c+between(r,1,5);ans=x*k+d;return q(kind,M(d>0?"A machine multiplies every number by the same amount and then adds the same amount. It turns {0} into {1} and {2} into {3}. What does it turn {4} into?":"A machine multiplies every number by the same amount and then subtracts the same amount. It turns {0} into {1} and {2} into {3}. What does it turn {4} into?",a,a*k+d,c,c*k+d,x),ans,[ans+k,ans-d,x+(a*k+d)-a,x*(k+1)+d],"Compare the two examples: how much does the output change when the input grows by 1?",[M("The input grows by {0} and the output by {1}, so it multiplies by {2}.",c-a,(c-a)*k,k),M("Check it: {0}",a+" × "+k+plus(d)+" = "+(a*k+d)),work(x+" × "+k+plus(d),ans)],T,L,r)}
 if(kind==="woven"){a=between(r,1,9);d=between(r,2,6);var h=between(r,20,40),f=between(r,2,5);s=[a,h,a+d,h-f,a+2*d,h-2*f];ans=a+3*d;return q(kind,M("Two patterns take turns. What comes next? {0}",s.join(", ")+", ?"),ans,[h-3*f,ans+1,ans-d,ans+f],"Cover every second number and read each half by itself.",[M("The answer belongs to this half: {0}",[a,a+d,a+2*d].join(", ")+", ?"),M("Every number is {0} more than the one before.",d),work(a+2*d+" + "+d,ans)],T,L,r)}
 if(kind==="percent"){k=pick([10,20,25,50],r);a=between(r,2,20)*20;var up=r()<.5,part=a*k/100;ans=up?a+part:a-part;return q(kind,M(up?"A price of {0} goes up by {1}%. What is the new price?":"A price of {0} goes down by {1}%. What is the new price?",a,k),ans,[up?a+k:a-k,2*a-ans,ans+10,ans-5],"Work out the part first: 10% is a tenth, 25% is a quarter, 50% is half.",[M("{0}% of {1} is {2}.",k,a,part),work(a+(up?" + ":" − ")+part,ans)],T,L,r)}
 k=between(r,2,3);d=between(r,1,6);a=between(r,1,6);s=[a];for(i=0;i<3;i++)s.push(s[i]*k+d);ans=s[3]*k+d;return q("twostep",next(s),ans,[ans-d,s[3]*k,ans+k,s[3]+s[3]-s[2]],"If multiplying nearly works every time, look for a small number that is added as well.",[M("Every step is: times {0}, then plus {1}.",k,d),M("Check it: {0}",s[0]+" × "+k+" + "+d+" = "+s[1]),work(s[3]+" × "+k+" + "+d,ans)],T,L,r);
}
var NAMES=["Lina","Omar","Kai","Maya","Noah","Zuri","Ines","Tomas"],NONSENSE=["nims","tals","rofs","bliks","dorps","zeps","wugs","mibs","plons","kests"],DAYS=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
// rule, first part true, second part true, first part false, second part false
var IFS=[["If the alarm rings, the red light turns on.","The alarm rings.","The red light is on.","The alarm does not ring.","The red light is off."],["If it rains, the match is cancelled.","It rains.","The match is cancelled.","It does not rain.","The match is not cancelled."],["If the shop is open, the sign is lit.","The shop is open.","The sign is lit.","The shop is closed.","The sign is dark."],["If the cake is ready, the oven beeps.","The cake is ready.","The oven beeps.","The cake is not ready.","The oven does not beep."],["If the battery is empty, the phone turns off.","The battery is empty.","The phone is off.","The battery is not empty.","The phone is on."]];
var ORDER=[["{0} is older than {1}.","{0} is younger than {1}.",["Who is oldest?","Who is second oldest?","Who is second youngest?","Who is youngest?"],"From oldest to youngest: {0}"],["{0} is taller than {1}.","{0} is shorter than {1}.",["Who is tallest?","Who is second tallest?","Who is second shortest?","Who is shortest?"],"From tallest to shortest: {0}"],["{0} is faster than {1}.","{0} is slower than {1}.",["Who is fastest?","Who is second fastest?","Who is second slowest?","Who is slowest?"],"From fastest to slowest: {0}"]];
var WHEN=[["Today is {0}.","Which day is today?",0],["Tomorrow is {0}.","Which day is tomorrow?",1],["Yesterday was {0}.","Which day was yesterday?",-1],["The day after tomorrow is {0}.","Which day is the day after tomorrow?",2],["The day before yesterday was {0}.","Which day was the day before yesterday?",-2],["In three days it is {0}.","Which day is it in three days?",3]];
var CLAIMS=[["{0} says: “{1} is a liar.”",function(m,y){return !y}],["{0} says: “{1} tells the truth.”",function(m,y){return y}],["{0} says: “We are both liars.”",function(m,y){return !m&&!y}],["{0} says: “At least one of us is a liar.”",function(m,y){return !m||!y}],["{0} says: “We are the same kind.”",function(m,y){return m===y}],["{0} says: “We are different kinds.”",function(m,y){return m!==y}]];
function logicQuestion(L,n,r){
 var T=TYPES[1],kinds=[["order","follow","days"],["order","all","follow","days"],["order4","all","notthen","days"],["order4","some","notthen","boxes","days"],["boxes","some","converse","order4"],["boxes","liars","converse","some"],["liars","boxes","order5"]][L-1],kind=kinds[n%kinds.length],N=shuffle(NAMES,r),W=shuffle(NONSENSE,r),none="Nothing certain",unknown="Cannot be known";
 if(kind==="all"){var right=M("No {0} are {1}.",W[0],W[2]);return q(kind,M("All {0} are {1}. No {1} are {2}. Which statement must be true?",W[0],W[1],W[2]),right,[M("Some {0} are {1}.",W[0],W[2]),M("All {0} are {1}.",W[2],W[0]),M("No {0} are {1}.",W[1],W[0])],"Draw circles: one inside the other for “all”, apart from each other for “no”.",[M("Draw the circle of {0} inside the circle of {1}.",W[0],W[1]),M("The circle of {0} lies outside the circle of {1}.",W[2],W[1]),answer(right)],T,L,r)}
 if(kind==="some")return q(kind,M("All {0} are {1}. Some {1} are {2}. What do we know about {0} and {2}?",W[0],W[1],W[2]),none,[M("Some {0} are {1}.",W[0],W[2]),M("No {0} are {1}.",W[0],W[2]),M("All {0} are {1}.",W[0],W[2])],"Try to draw a picture where a statement is false. If you can, it does not have to be true.",[M("Draw the circle of {0} inside the circle of {1}.",W[0],W[1]),M("Some {0} are {1}, but we do not know which ones.",W[1],W[2]),answer(none)],T,L,r);
 if(kind==="follow"||kind==="notthen"||kind==="converse"){
  var f=pick(IFS,r),given=kind==="follow"?f[1]:kind==="notthen"?f[4]:(r()<.5?f[2]:f[3]),yes=kind==="follow"?f[2]:kind==="notthen"?f[3]:none;
  return q(kind,M("{0} Now you know: {1} What follows?",f[0],given),yes,[f[1],f[2],f[3],f[4],none].filter(function(o){return o!==yes&&o!==given}),"A rule “if A, then B” is only safe in two ways: A is true, or B is false.",[M("What we know: {0}",given),kind==="follow"?"The first part of the rule is true, so the second part must be true.":kind==="notthen"?"The second part is false. If the first part were true, the second part would be true too.":"The rule only works one way: the second part can also happen for another reason.",answer(yes)],T,L,r)}
 if(kind.indexOf("order")===0){
  var count=kind==="order"?3:kind==="order4"?4:5,who=N.slice(0,count),adj=pick(ORDER,r),clues=[],i;
  for(i=0;i<count-1;i++)clues.push(r()<.5?M(adj[0],who[i],who[i+1]):M(adj[1],who[i+1],who[i]));
  var at=count===3?pick([0,2],r):between(r,0,count-1),ask=at===0?adj[2][0]:at===count-1?adj[2][3]:at===1?adj[2][1]:at===count-2?adj[2][2]:"Who is exactly in the middle?",mixed=shuffle(clues,r);
  return q(kind+(at===0||at===count-1?"end":"mid"),M(count===3?"{0} {1} {2}":count===4?"{0} {1} {2} {3}":"{0} {1} {2} {3} {4}",mixed[0],mixed[1],mixed[2]||ask,mixed[3]||ask,ask),who[at],who.filter(function(w){return w!==who[at]}).concat(unknown),"Turn the comparisons into one line. Start with a name that is in two clues.",[M("Start here: {0}",clues[0]),M(adj[3],who.join(" → ")),answer(who[at])],T,L,r)}
 if(kind==="days"){
  var p=pick(WHEN,r),z=pick(WHEN.filter(function(x){return x!==p}),r),known=between(r,0,6);
  if(L<3&&Math.abs(p[2]-z[2])>3)return null;
  var to=(known-p[2]+z[2]+14)%7,today=DAYS[(known-p[2]+14)%7];
  return q(kind,M("{0} {1}",M(p[0],DAYS[known]),z[1]),DAYS[to],[DAYS[(to+1)%7],DAYS[(to+6)%7],DAYS[(to+2)%7]],"Find out which day it is today first, then count forward or back.",z[2]===0?[M("We know: {0}",M(p[0],DAYS[known])),answer(DAYS[to])]:p[2]===0?[M("Count from today: {0}",(z[2]>0?"+":"−")+Math.abs(z[2])),answer(DAYS[to])]:[M(WHEN[0][0],today),M("Count from today: {0}",(z[2]>0?"+":"−")+Math.abs(z[2])),answer(DAYS[to])],T,L,r)}
 if(kind==="boxes"){
  // Three statements about one key; keep the set only when exactly one box fits.
  var all=[],st,want=between(r,1,2),boxes=["A","B","C"],fits,trueIn=function(k){return st.filter(function(s){return (s[0]===k)===s[1]}).length};
  boxes.forEach(function(x){all.push([x,true],[x,false])});st=shuffle(all,r).slice(0,3);
  fits=boxes.filter(function(k){return trueIn(k)===want});
  if(fits.length!==1)return null;
  var said=st.map(function(s){return M(s[1]?"The key is in box {0}.":"The key is not in box {0}.",s[0])});
  return q(kind,M(want===1?"A key is in box A, B or C. (1) {0} (2) {1} (3) {2} Exactly one of these statements is true. Where is the key?":"A key is in box A, B or C. (1) {0} (2) {1} (3) {2} Exactly two of these statements are true. Where is the key?",said[0],said[1],said[2]),M("Box {0}",fits[0]),boxes.filter(function(x){return x!==fits[0]}).map(function(x){return M("Box {0}",x)}).concat(unknown),"Try each box in turn and count how many statements come true.",boxes.map(function(k){return M("Try box {0}. True statements: {1}",k,trueIn(k))}).concat(answer(M("Box {0}",fits[0]))),T,L,r)}
 var A=N[0],B=N[1],c1=pick(CLAIMS,r),c2=pick(CLAIMS,r),cases=[[true,true],[true,false],[false,true],[false,false]],good=function(w){return c1[1](w[0],w[1])===w[0]&&c2[1](w[1],w[0])===w[1]},ok=cases.filter(good);
 if(ok.length!==1)return null;
 var name=function(w){return w[0]&&w[1]?"Both tell the truth":w[0]?M("Only {0} tells the truth",A):w[1]?M("Only {0} tells the truth",B):"Both are liars"};
 return q("liars",M("Everybody here either always tells the truth or always lies. {0} {1} Who tells the truth?",M(c1[0],A,B),M(c2[0],B,A)),name(ok[0]),cases.map(name).filter(function(x){return x!==name(ok[0])}),"Assume one person tells the truth and follow what that means. Drop the case if it contradicts itself.",cases.map(function(w){return M(good(w)?"Try: {0}. This fits.":"Try: {0}. This contradicts what they say.",name(w))}).concat(answer(name(ok[0]))),T,L,r);
}
// Word lists: [first level, last level, …]
var PAIRS=[
 [1,3,"lives in",["bird","nest"],["bee","hive"],["spider","web"],["dog","kennel"],["horse","stable"],["bear","den"]],
 [1,3,"grows up to be",["kitten","cat"],["puppy","dog"],["calf","cow"],["lamb","sheep"],["tadpole","frog"],["caterpillar","butterfly"]],
 [1,4,"is worn on",["glove","hand"],["hat","head"],["sock","foot"],["ring","finger"],["belt","waist"],["scarf","neck"]],
 [2,5,"makes",["baker","bread"],["author","book"],["composer","music"],["tailor","clothes"],["potter","bowl"],["architect","plan"]],
 [2,5,"measures",["thermometer","temperature"],["clock","time"],["ruler","length"],["scale","weight"],["barometer","air pressure"],["speedometer","speed"]],
 [3,6,"is a part of",["petal","flower"],["page","book"],["wheel","car"],["key","piano"],["branch","tree"],["finger","hand"]],
 [3,6,"is used to",["knife","cut"],["pen","write"],["broom","sweep"],["shovel","dig"],["needle","sew"],["oven","bake"]],
 [4,7,"is the study of",["biology","life"],["astronomy","stars"],["geology","rocks"],["botany","plants"],["linguistics","language"],["meteorology","weather"]],
 [5,7,"is a stronger form of",["furious","angry"],["freezing","cold"],["starving","hungry"],["enormous","big"],["exhausted","tired"],["terrified","afraid"]],
 [5,7,"is a lack of",["darkness","light"],["silence","sound"],["drought","rain"],["famine","food"],["poverty","money"],["ignorance","knowledge"]]
];
var GROUPS=[
 [1,2,"fruits",["apple","pear","plum","cherry"],"tools",["hammer","saw","spanner"]],[1,2,"colours",["red","green","blue","yellow"],"numbers",["seven","twelve","forty"]],[1,3,"birds",["eagle","robin","owl","duck"],"insects",["ant","beetle","wasp"]],
 [2,4,"vegetables",["carrot","onion","cabbage","leek"],"grains",["wheat","rice","barley"]],[3,4,"wind instruments",["flute","trumpet","clarinet","oboe"],"string instruments",["violin","harp","cello"]],[3,5,"planets",["Mars","Venus","Saturn","Jupiter"],"moons",["Titan","Europa","Io"]],
 [4,6,"metals",["copper","iron","zinc","tin"],"gases",["oxygen","helium","neon"]],[5,7,"mammals",["whale","dolphin","bat","seal"],"fish",["shark","tuna","eel"]],[5,7,"reptiles",["lizard","crocodile","tortoise","snake"],"amphibians",["frog","newt","toad"]],[6,7,"solid shapes",["cube","sphere","cone","cylinder"],"flat shapes",["triangle","circle","pentagon"]]
];
var SAME=[["brief","short"],["rapid","fast"],["begin","start"],["silent","quiet"],["large","big"],["correct","right"],["difficult","hard"],["choose","select"],["ancient","very old"],["assist","help"],["fragile","easily broken"],["abundant","plentiful"],["reluctant","unwilling"],["conceal","hide"],["vacant","empty"],["candid","honest"],["diminish","become less"],["genuine","real"],["hostile","unfriendly"],["meticulous","very careful"],["obsolete","out of date"],["lucid","clear"],["frugal","careful with money"],["ambiguous","having two meanings"],["ephemeral","lasting a short time"],["gregarious","fond of company"],["tacit","understood without words"],["laconic","using few words"]];
// Words too close in meaning to be a wrong choice for each other.
var CLOSE=[["brief","laconic","ephemeral"],["ancient","obsolete"],["genuine","candid","correct"],["polite","benevolent","turbulent"],["permit","include","attract"],["hinder","permit"],["scarce","trivial"]];
var OPPOSITE=[["hot","cold"],["early","late"],["empty","full"],["strong","weak"],["narrow","wide"],["cheap","expensive"],["polite","rude"],["shallow","deep"],["expand","shrink"],["permit","forbid"],["scarce","common"],["victory","defeat"],["temporary","permanent"],["attract","repel"],["include","leave out"],["humble","proud"],["rigid","flexible"],["transparent","impossible to see through"],["hinder","help"],["trivial","important"],["novice","expert"],["verbose","using few words"],["benevolent","cruel"],["turbulent","calm"]];
function verbalQuestion(L,n,r){
 var T=TYPES[2],kind=["pair","same","odd","opposite"][n%4],open=function(x){return x[0]<=L&&L<=x[1]};
 if(kind==="pair"){
  var g=pick(PAIRS.filter(open),r),p=shuffle(g.slice(3),r);
  return q(kind+g[2],cap(p[0][0])+" is to "+p[0][1]+" as "+p[1][0]+" is to…",p[1][1],p.slice(2).map(function(x){return x[1]}).concat(p[0][1]),"Put the first pair into a short sentence, then use the same sentence for the second pair.",[cap(p[0][0])+" "+g[2]+" "+p[0][1]+".","Now say the same with the second pair: "+p[1][0]+" "+g[2]+"…",answer(p[1][1])],T,L,r)}
 if(kind==="odd"){
  var o=pick(GROUPS.filter(open),r),in3=shuffle(o[3],r).slice(0,3),x=pick(o[5],r),row=shuffle(in3.concat(x),r);
  return q(kind+o[2],"Which is the odd one out: "+row.join(", ")+"?",x,in3,"Find what three of the words share and the fourth does not.",["Three of them are "+o[2]+".","One belongs with the "+o[4]+".",answer(x)],T,L,r)}
 var list=kind==="same"?SAME:OPPOSITE,span=list.length/7,from=Math.max(0,Math.floor((L-1.5)*span)),w=pick(list.slice(from,Math.ceil((L+.5)*span)),r),others=shuffle(list.filter(function(y){return y!==w&&!CLOSE.some(function(c){return c.indexOf(w[0])>=0&&c.indexOf(y[0])>=0})}),r).slice(0,3).map(function(y){return y[1]});
 if(kind==="opposite")others[0]=({hot:"warm",early:"soon",empty:"bare",strong:"tough",narrow:"thin",cheap:"free"})[w[0]]||others[0];
 var two=others.slice(0,2);
 return q(kind+w[0],kind==="same"?"Which means the same as “"+w[0]+"”?":"Which is the opposite of “"+w[0]+"”?",w[1],others,"Put the word in a simple sentence and try each choice in its place.",[M("These two do not fit: {0}",two.join(", ")),M("This one does not fit either: {0}",others[2]),answer(w[1])],T,L,r);
}
function sequenceQuestion(L,n,r){
 var T=TYPES[3],kinds=[["symbols","letters"],["turn","letters","symbols"],["track","turn","letters"],["rows","track","letters2"],["fold","unfold","rows","letters2"],["fold2","foldline","rows2","letters2"],["fold2","rows2","woven2"]][L-1],kind=kinds[n%kinds.length],i,ans,s=[],TWO="Read the letters and the numbers as two separate patterns.";
 var at=function(k){return "ABCDEFGHIJKLMNOPQRSTUVWXYZ".charAt(k)};
 if(kind==="symbols"){var y=shuffle(["▲","●","■","◆","★","○"],r),c=between(r,1,3);ans=y[1].repeat(c+1);return q(kind,next([y[0].repeat(c),y[1].repeat(c),y[0].repeat(c+1)]),ans,[y[0].repeat(c+1),y[1].repeat(c),y[0].repeat(c+2),y[1].repeat(c+2)],"Look at the symbol and the number of copies separately.",["The two symbols take turns.","After both symbols, there is one more copy.",answer(ans)],T,L,r)}
 if(kind==="letters"){var j=between(r,1,2+L),st=between(r,0,25-4*j);if(r()<.35){st+=4*j;j=-j}for(i=0;i<4;i++)s.push(at(st+i*j));ans=at(st+4*j);return q(kind,M("Which letter comes next? {0}",s.join(", ")+", ?"),ans,[1,-1,2,-2,3,-3].map(function(x){return at(st+4*j+x)}).filter(Boolean),"Count the places between neighbouring letters in the alphabet A–Z.",[j>0?M("Places forward in the alphabet at every step: {0}",j):M("Places back in the alphabet at every step: {0}",-j),answer(ans)],T,L,r)}
 if(kind==="letters2"){var g=between(r,1,2),sl=between(r,0,25-(4*g+6));s=[sl];for(i=0;i<3;i++)s.push(s[i]+g+i);var e=s[3]+g+3;return q(kind,M("Which letter comes next? {0}",s.map(at).join(", ")+", ?"),at(e),[1,-1,2,-2,-3].map(function(x){return at(e+x)}).filter(Boolean),"Write down how many places each step moves in the alphabet A–Z, then continue those numbers.",[M("The steps get longer: {0}",gaps(s).join(", ")),M("Places in the next step: {0}",g+3),answer(at(e))],T,L,r)}
 if(kind==="turn"){var D=["↑","↗","→","↘","↓","↙","←","↖"],t=pick([1,2,-1,-2].concat(L>2?[3,-3]:[]),r),o=between(r,0,7),d=function(k){return D[((o+k)%8+8)%8]};return q(kind,next([d(0),d(t),d(2*t)]),d(3*t),[d(3*t+1),d(3*t-1),d(3*t+4),d(3*t+2)],"Compare each arrow with the next one and repeat the same turn.",["The arrow turns "+Math.abs(t)*45+"° "+(t>0?"clockwise":"counter-clockwise")+" at each step.",answer(d(3*t))],T,L,r)}
 if(kind==="track"){var u=between(r,1,4),l0=between(r,0,25-3*u),m=between(r,1,5),v=between(r,1,4+L);for(i=0;i<3;i++)s.push(at(l0+i*u)+(m+i*v));ans=at(l0+3*u)+(m+3*v);return q(kind,next(s),ans,[at(l0+3*u)+(m+3*v+1),at(l0+3*u-1)+(m+3*v),at(l0+2*u)+(m+3*v),at(l0+3*u)+(m+2*v)],TWO,[M("Places forward in the alphabet at every step: {0}",u),M("The numbers go up by {0}.",v),answer(ans)],T,L,r)}
 if(kind==="rows"||kind==="rows2"){
  var R=[["The rule is: add the first two numbers.",function(x,y){return x+y},"{0} + {1}"],["The rule is: multiply the first two numbers.",function(x,y){return x*y},"{0} × {1}"],["The rule is: take the second number away from the first.",function(x,y){return x-y},"{0} − {1}"],["The rule is: double the first number, then add the second.",function(x,y){return 2*x+y},"2 × {0} + {1}"],["The rule is: add the first two numbers, then double.",function(x,y){return 2*(x+y)},"2 × ({0} + {1})"],["The rule is: multiply the first two numbers, then add 1.",function(x,y){return x*y+1},"{0} × {1} + 1"],["The rule is: multiply the first two numbers, then add the first.",function(x,y){return x*y+x},"{0} × {1} + {0}"]],use=kind==="rows"?R.slice(0,3):R.slice(3),f=pick(use,r),v3=[0,1,2].map(function(){var y=between(r,2,6);return [y+between(r,1,6),y]});
  if(v3[0][0]===v3[1][0]&&v3[0][1]===v3[1][1])return null;
  if(R.some(function(o){return o!==f&&[0,1].every(function(i){return o[1](v3[i][0],v3[i][1])===f[1](v3[i][0],v3[i][1])})}))return null;
  ans=f[1](v3[2][0],v3[2][1]);
  return q(kind+f[2],M("Every row follows the same rule: {0}",v3.map(function(x,i){return x.join(", ")+", "+(i<2?f[1](x[0],x[1]):"?")}).join(" | ")),ans,shuffle(R.filter(function(o){return o!==f}),r).map(function(o){return o[1](v3[2][0],v3[2][1])}),"Find a rule for the first row and test it on the second row before you use it.",[f[0],M("Check it: {0}",fill(f[2],v3[0])+" = "+f[1](v3[0][0],v3[0][1])),work(fill(f[2],v3[2]),ans)],T,L,r)}
 if(kind==="woven2"){var a=between(r,1,6),k=between(r,2,3),h=between(r,0,12),w=between(r,1,3);s=[a+at(h),a*k+at(h+w),a*k*k+at(h+2*w)];ans=a*k*k*k+at(h+3*w);return q(kind,next(s),ans,[a*k*k*k+at(h+3*w+1),(a*k*k+a*k)+at(h+3*w),a*k*k*k+at(h+2*w),(a*k*k*k+k)+at(h+3*w)],TWO,[M("Every number is the one before times {0}.",k),M("Places forward in the alphabet at every step: {0}",w),answer(ans)],T,L,r)}
 var folds=between(r,2,4),punch=between(r,2,6),layers=Math.pow(2,folds),H="Every fold doubles the layers of paper. Holes = punches × layers.",made=M("Layers after {0} folds: {1}",folds,layers);
 if(kind==="fold"){ans=punch*layers;return q(kind,M("A sheet of paper is folded in half {0} times. Then {1} holes are punched through all layers, away from the folds. How many holes are there when it is opened?",folds,punch),ans,[ans/2,ans*2,punch*folds,ans+punch],H,[made,work(punch+" × "+layers,ans)],T,L,r)}
 if(kind==="unfold")return q(kind,M("A folded sheet of paper gets {0} holes punched through all layers, away from the folds. Opened, it has {1} holes. How many times was it folded in half?",punch,punch*layers),folds,[folds-1,folds+1,folds+2,layers],H,[M("Number of layers: {0}",punch*layers+" ÷ "+punch+" = "+layers),made,answer(folds)],T,L,r);
 if(kind==="foldline"){var on=between(r,2,4);ans=punch*layers+on*layers/2;return q(kind,M("A sheet of paper is folded in half {0} times. Then {1} holes are punched away from the folds and {2} exactly on the last fold line. How many holes are there when it is opened?",folds,punch,on),ans,[(punch+on)*layers,punch*layers,ans+on,ans-punch],"Count the holes on the fold line and away from it separately.",[made,M("Away from the folds: {0}",punch+" × "+layers+" = "+punch*layers),M("On the last fold line two halves make one hole: {0}",on+" × "+layers/2+" = "+on*layers/2),work(punch*layers+" + "+on*layers/2,ans)],T,L,r)}
 var p2=between(r,2,5);ans=punch*layers+p2*layers*2;return q("fold2",M("A sheet of paper is folded in half {0} times and {1} holes are punched through all layers. It is folded in half once more and {2} more holes are punched. All holes are away from the folds and from each other. How many holes are there when it is opened?",folds,punch,p2),ans,[(punch+p2)*layers,(punch+p2)*layers*2,punch*layers+p2*layers,ans+p2],"Work out each stage by itself, then add.",[M("First stage: {0}",punch+" × "+layers+" = "+punch*layers),M("After one more fold: {0}",p2+" × "+layers*2+" = "+p2*layers*2),work(punch*layers+" + "+p2*layers*2,ans)],T,L,r);
}
function buildBank(){
 // No two questions in the bank are the same, so the number on the page is the number of different questions.
 if(bank)return bank;bank={};
 var makers=[numberQuestion,logicQuestion,verbalQuestion,sequenceQuestion],used={};
 BANDS.forEach(function(b){
  var r=rng(9267+b*10),n=[0,0,0,0];bank[b]=[];
  for(var i=0,tries=0;i<PER_BAND&&tries<60000;tries++){
   var t=i%4,item=makers[t](b,n[t]++,r),key=item&&item.text.toLowerCase();
   if(!item||used[key])continue;
   used[key]=true;bank[b].push(item);i++;
  }
 });
 return bank;
}
function takeDistinct(pool,r,seenText,seenShape){
 var mixed=shuffle(pool,r).filter(function(item){return !seenText.has(item.text)});
 // The kind of puzzle seen least often so far comes first.
 var best=mixed.reduce(function(a,x){return !a||(seenShape[x.shape]||0)<(seenShape[a.shape]||0)?x:a},null);
 seenText.add(best.text);seenShape[best.shape]=(seenShape[best.shape]||0)+1;return best;
}
root.MigaQuestions={TYPES:TYPES,rng:rng,answer:answer,phrases:function(list){Object.keys(list).forEach(function(k){WORDS[k]=list[k]})},bank:buildBank,show:show,parts:function(text){return MADE[text]||null},
 sample:function(total,r,o){
  o=o||{};buildBank();
  var out=[],seenText=new Set(),seenShape={},types=o.type?[o.type]:o.words===false?TYPES.filter(function(t){return t!==TYPES[2]}):TYPES;
  for(var i=0;i<total;i++){
   var b=BANDS[Math.floor(i*BANDS.length/total)],type=types[i%types.length];
   out.push(takeDistinct(bank[b].filter(function(x){return x.type===type}),r,seenText,seenShape));
  }
  return o.shuffled?shuffle(out,r):out;
 }};
})(typeof window!=="undefined"?window:globalThis);
