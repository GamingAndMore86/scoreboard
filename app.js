(function(){
  var KEY="scoreboard-v1", players=[], snapshot=null, muted=false, game=null, picking=false, selected=[], newColor=null, colorTarget=null, delTarget=null, session=null, lastSummary=null, starterSel=null,
      PAL=["#f4b73f","#ff6a3d","#e5484d","#d6409f","#8e4ec6","#3e63dd","#00a2c7","#30a46c","#99d52a","#8b8d98"];
  try{var s=JSON.parse(localStorage.getItem(KEY)||"null"); if(s){players=s.players||[];muted=!!s.muted;game=s.game||null;session=s.session||null;lastSummary=s.summary||null;}}catch(e){}
  function save(){try{localStorage.setItem(KEY,JSON.stringify({players:players,muted:muted,game:game,session:session,summary:lastSummary}));}catch(e){}}
  function esc(t){return t.replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function rate(p){return p.games?p.wins/p.games*100:0;}
  function fmt(n){return (Math.round(n*10)/10).toLocaleString("de-DE");}
  function take(){snapshot=JSON.stringify(players);document.getElementById("undo").disabled=false;}

  function sortedPlayers(){return players.slice().sort(function(a,b){return rate(b)-rate(a)||b.wins-a.wins||b.games-a.games;});}
  function stepStat(dir){
    var s=sortedPlayers();if(s.length<2||!statSel)return;
    var i=s.findIndex(function(q){return q.id===statSel;});if(i<0)return;
    statSel=s[(i+dir+s.length)%s.length].id;renderStats();document.getElementById("stats").scrollTop=0;
  }
  function rowsHtml(popId,hitId){
    var sorted=sortedPlayers();
    return sorted.map(function(p,i){
      var lead=p.games>0&&rate(p)===rate(sorted[0])&&p.wins===sorted[0].wins&&p.games===sorted[0].games;var cls="row"+(lead?" first":"")+(p.id===popId?" pop":"")+(p.id===hitId?" hit":"");
      return '<div class="'+cls+'" style="--pc:'+colorOf(p)+'" data-id="'+p.id+'" data-sx="'+p.id+'" role="button" tabindex="0">'+
        '<div class="rank">'+(i+1)+'</div>'+
        '<div class="name"><button class="dot" data-act="color" title="Farbe ändern" aria-label="Farbe ändern"></button><span>'+esc(p.name)+'</span>'+(crown(p)?'<span class="aim" title="Checkout-König des Abends">👑</span>':'')+(lead?'<span class="aim" title="Führender">🎯</span>':'')+(p.streak>=3?'<span class="streak">Serie '+p.streak+'</span>':'')+'<button class="del" data-act="del" title="Spieler löschen" aria-label="Spieler löschen">×</button></div>'+
        '<div class="rate">'+fmt(rate(p))+'<small>%</small></div>'+
        '<div class="stats"><span>Spiele<b>'+p.games+'</b></span><span>Siege<b>'+p.wins+'</b></span><span>Niederlagen<b>'+(p.games-p.wins)+'</b></span>'+(p.dAtt>0?'<span title="'+p.dHit+' von '+p.dAtt+' Darts auf ein Double">Double-Quote<b>'+fmt(p.dHit/p.dAtt*100)+' %</b></span>':'')+(achCount(p)>0?'<span>Erfolge<b>'+achCount(p)+'</b></span>':'')+wdBtn(p)+'</div>'+
        '<div class="bar"><i style="width:0" data-w="'+rate(p)+'"></i></div>'+
        ''+
      '</div>';
    }).join("");
  }
  function animateBars(el){
    requestAnimationFrame(function(){requestAnimationFrame(function(){
      el.querySelectorAll(".bar i").forEach(function(b){b.style.width=b.dataset.w+"%";});
    });});
  }
  function render(popId,hitId){renderGame();if(statsOpen)renderStats(popId,hitId);}

  /* Sound */
  var ac=null;
  var mst=null;
  function outNode(){
    if(ac.state==="suspended"){try{ac.resume();}catch(e){}}
    if(mst&&mst.ctx===ac)return mst.node;
    var g=ac.createGain();g.gain.value=.9;
    var comp=ac.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;
    var dl=ac.createDelay(.5);dl.delayTime.value=.19;
    var fb=ac.createGain();fb.gain.value=.3;
    var wet=ac.createGain();wet.gain.value=.22;
    var lp=ac.createBiquadFilter();lp.type="lowpass";lp.frequency.value=3200;
    g.connect(comp);comp.connect(ac.destination);
    g.connect(dl);dl.connect(lp);lp.connect(fb);fb.connect(dl);lp.connect(wet);wet.connect(comp);
    mst={ctx:ac,node:g};return g;
  }
  function noiseBurst(t,d,f,q,v){
    var n=Math.floor(ac.sampleRate*d),b=ac.createBuffer(1,n,ac.sampleRate),a=b.getChannelData(0);
    for(var i=0;i<n;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/n,2);
    var s=ac.createBufferSource();s.buffer=b;
    var bp=ac.createBiquadFilter();bp.type="bandpass";bp.frequency.value=f;bp.Q.value=q;
    var g=ac.createGain();g.gain.value=v;
    s.connect(bp);bp.connect(g);g.connect(outNode());s.start(t);
  }
  function sweep(f1,f2,t,d,type,v){
    var o=ac.createOscillator(),g=ac.createGain();o.type=type;
    o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+d);
    g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);
    o.connect(g);g.connect(outNode());o.start(t);o.stop(t+d+.02);
  }
  function toneRaw(f,t,d,type,v){
    if(ac.state==="suspended"){try{ac.resume();}catch(e){}}
    var o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=f;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+d);
    o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+d+.05);
  }
  function tone(f,t,d,type,v){
    var o=ac.createOscillator(),o2=ac.createOscillator(),g=ac.createGain(),lp=ac.createBiquadFilter();o.type=type;o2.type=type;o.frequency.value=f;o2.frequency.value=f;o2.detune.value=7;lp.type="lowpass";lp.frequency.value=Math.max(1200,Math.min(8000,f*7));
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+d);
    o.connect(lp);o2.connect(lp);lp.connect(g);g.connect(outNode());o.start(t);o2.start(t);o.stop(t+d+.05);o2.stop(t+d+.05);
  }
  function chime(big){
    if(muted)return;
    try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();var t=ac.currentTime;
      var notes=big?[392,523,659,784,1047,1319]:[523,659,784,1047];
      notes.forEach(function(f,i){tone(f,t+i*.06,.6,"triangle",.12);tone(f*2,t+i*.06,.4,"sine",.05);});if(big){sweep(160,45,t,.35,"sine",.4);noiseBurst(t,.25,6000,.6,.12);}
      tone(big?131:196,t,.7,"sawtooth",.05);
    }catch(e){}
  }

  /* Effekte */
  var cv=document.getElementById("fx"),cx=cv.getContext("2d"),parts=[],raf=null;
  var reduce=window.matchMedia&&matchMedia("(prefers-reduced-motion:reduce)").matches;
  function size(){var r=window.devicePixelRatio||1;cv.width=innerWidth*r;cv.height=innerHeight*r;cx.setTransform(r,0,0,r,0,0);}
  addEventListener("resize",size);size();
  function burst(x,y,n,pc){
    var cols=[pc||"#f4b73f","#ffd978","#fff3c4",pc||"#ff6a3d","#ffffff"];
    for(var i=0;i<n;i++){
      var a=Math.random()*Math.PI*2,sp=4+Math.random()*(n>80?13:9);
      parts.push({x:x,y:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-5,w:3+Math.random()*6,h:2+Math.random()*4,
        r:Math.random()*6,vr:(Math.random()-.5)*.4,life:1,c:cols[i%cols.length]});
    }
    if(!raf)raf=requestAnimationFrame(tick);
  }
  function tick(){
    cx.clearRect(0,0,innerWidth,innerHeight);
    parts=parts.filter(function(p){return p.life>0;});
    parts.forEach(function(p){
      p.vy+=.28;p.vx*=.985;p.x+=p.vx;p.y+=p.vy;p.r+=p.vr;p.life-=.012;
      cx.save();cx.globalAlpha=Math.max(p.life,0);cx.translate(p.x,p.y);cx.rotate(p.r);cx.fillStyle=p.c;cx.fillRect(-p.w/2,-p.h/2,p.w,p.h);cx.restore();
    });
    raf=parts.length?requestAnimationFrame(tick):null;
    if(!raf)cx.clearRect(0,0,innerWidth,innerHeight);
  }
  function retrigger(el,cls){el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);}
  var bTimer=null;
  function popBanner(b){
    retrigger(b,"go");document.getElementById("scrim").classList.add("on");fxBusy=true;clearTimeout(bTimer);
    bTimer=setTimeout(function(){b.classList.remove("go");fxBusy=false;var nx=fxq.shift();if(nx){if(typeof nx==="function")nx();else showFx.apply(null,nx);}else document.getElementById("scrim").classList.remove("on");},1500);
  }
  function celebrate(btn,p){
    if(fxBusy){fxq.push(function(){celebrate(btn,p);});return;}
    var big=p.streak>=5||p.wins%10===0, mid=p.streak>=3||p.wins%5===0;
    var r=btn.getBoundingClientRect();
    if(!reduce)burst(r.left+r.width/2,r.top+r.height/2,big?150:mid?90:55,colorOf(p));
    var msg="Sieg",sub=p.name;
    if(p.wins%10===0){msg="Meilenstein";sub=p.name+" · "+p.wins+" Siege";}
    else if(p.streak>=5){msg="Unaufhaltsam";sub=p.name+" · "+p.streak+" in Folge";}
    else if(p.streak>=3){msg=p.streak+"er Serie";sub=p.name;}
    var b=document.getElementById("banner");b.innerHTML=esc(msg)+"<small>"+esc(sub)+"</small>";
    popBanner(b);retrigger(document.getElementById("flash"),"go");
    if(navigator.vibrate)try{navigator.vibrate(big?[30,40,60]:25);}catch(e){}
    chime(big);
  }

  /* Spielmodus */
  function byId(id){return players.filter(function(p){return p.id===id;})[0];}
  function renderGameBase(){
    var g=document.getElementById("game"),h="";
    if(game){
      h='<div class="panel"><h2>Spiel läuft</h2><p class="hint">Wer hat gewonnen?</p><div class="picks">'+
        game.ids.map(byId).filter(Boolean).map(function(p){return '<button class="btn pick" style="--pc:'+colorOf(p)+'" data-win="'+p.id+'">'+esc(p.name)+'</button>';}).join("")+
        '</div><div class="gact"><button class="btn ghost" data-cancel="1">Spiel abbrechen</button></div></div>';
    }else if(picking){
      h='<div class="panel"><h2>Wer spielt mit?</h2><p class="hint">Mindestens zwei Spieler wählen.</p><div class="chips">'+
        players.map(function(p){return '<button class="chip'+(selected.indexOf(p.id)>-1?' on':'')+'" style="--pc:'+colorOf(p)+'" data-chip="'+p.id+'"><i class="cd"></i>'+esc(p.name)+'</button>';}).join("")+
        '</div><div class="gact"><button class="btn win" data-go="1"'+(selected.length<2?' disabled':'')+'>Spiel starten</button><button class="btn ghost" data-cancel="1">Zurück</button></div></div>';
    }else if(players.length>=2){
      h='<button class="btn win start" data-open="1">Neues Spiel</button>';
    }
    g.innerHTML=h;
  }
  function declare(id,rect){
    var ids=game.ids;var gid=Date.now();take();
    var counts=game.mode!=="cricket"&&game.mode!=="atw"&&game.mode!=="horse";
    var rb={};if(game.mode==="x01"&&game.dAtt)ids.forEach(function(pid){var q=byId(pid);if(q)rb[pid]=ratingsOf(q);});
    ids.forEach(function(pid){var p=byId(pid);if(!p||!counts)return;p.games++;if(game.mode==="x01"&&game.dAtt){p.dAtt=(p.dAtt||0)+(game.dAtt[pid]||0);p.dHit=(p.dHit||0)+((game.dHit&&game.dHit[pid])||0);mergeStats(p,pid,pid===id);pushHist(p,pid,pid===id,gid);}if(pid===id){p.wins++;p.streak++;}else{p.streak=0;}});
    if(game.mode==="x01"&&game.dAtt&&!game.training)fairMerge(ids,id,gid);
    var achPend=[],am={};
    ids.forEach(function(pid){var pp=byId(pid);if(pp&&game.mode==="x01"&&game.dAtt){var nw=commitAch(pp,pid,id,false);am[pid]=achAll(pid,nw);if(nw.length)achPend.push([pp,nw]);}});
    var pcu=[];if(game.mode==="x01"&&game.dAtt)ids.forEach(function(pid){var q=byId(pid);if(q&&!q.pcu&&ratingsOf(q)){q.pcu=1;pcu.push(pid);}});
    if(game.mode==="x01"&&game.dAtt)ids.forEach(function(pid){var q=byId(pid),rr=q&&ratingsOf(q);if(rr)pushPch(q,rr);});
    var ns=(game.mode==="x01")?makeSummary(id,am,rb):null;if(ns)lastSummary=ns;game=null;save();render(id,id);
    var w=byId(id);if(w)celebrate({getBoundingClientRect:function(){return rect;}},w);
    achPend.forEach(function(x){achQueue(x[0],x[1]);});flushAch();
    if(ns)afterFx(function(){showSummary();pcuQ=pcuQ.concat(pcu);pcuNext();});
  }
  document.getElementById("game").addEventListener("click",function(e){
    var t=e.target.closest("button");if(!t||t.disabled)return;
    if(t.dataset.open){picking=true;selected=(players.length===2)?players.map(function(p){return p.id;}):[];renderGame();}
    else if(t.dataset.chip){var i=selected.indexOf(t.dataset.chip);if(training){selected=[t.dataset.chip];}else if(i>-1)selected.splice(i,1);else selected.push(t.dataset.chip);renderGame();}
    else if(t.dataset.go){var ids=selected.filter(byId);picking=false;selected=[];game=ids.length>=(training?1:2)?newGame(ids):null;save();renderGame();if(isDartGame(game)){openDart();if(!game.training&&starterSel==="random"&&game.ids.length>1){var sp=byId(game.ids[game.first||0]);if(sp)dFx("🎲 Auslosung",sp.name+" beginnt",false,40,colorOf(sp));}}}
    else if(t.dataset.cancel){game=null;picking=false;selected=[];save();renderGame();}
    else if(t.dataset.win){declare(t.dataset.win,t.getBoundingClientRect());}
  });

  /* Farben */
  function colorOf(p){return p.color||PAL[0];}
  function nextColor(){for(var i=0;i<PAL.length;i++){if(!players.some(function(p){return p.color===PAL[i];}))return PAL[i];}return PAL[players.length%PAL.length];}
  function normHex(v){v=(v||"").trim().replace(/^#/,"");if(/^[0-9a-fA-F]{3}$/.test(v))v=v.replace(/(.)/g,"$1$1");return /^[0-9a-fA-F]{6}$/.test(v)?"#"+v.toLowerCase():null;}
  function colorBox(el,live,apply){
    el.addEventListener("input",function(e){
      var t=e.target,box=t.closest?t.closest(".hexbox"):null;if(!box)return;
      var c=null;
      if(t.dataset.hex)c=normHex(t.value);
      else if(t.dataset.pick){c=t.value.toLowerCase();box.querySelector(".hex").value=c;}
      if(!c)return;
      var lab=box.querySelector(".cust");lab.style.setProperty("--c",c);lab.classList.add("on");
      if(t.dataset.hex)box.querySelector("[data-pick]").value=c;
      el.querySelectorAll(".sw[data-c]").forEach(function(b){b.classList.remove("on");});
      live(c);
    });
    el.addEventListener("keydown",function(e){
      if(e.key==="Enter"&&e.target.dataset&&e.target.dataset.hex){e.preventDefault();var c=normHex(e.target.value);if(c)apply(c);}
    });
    el.addEventListener("click",function(e){
      var b=e.target.closest("[data-hexok]");if(!b)return;
      var c=normHex(el.querySelector(".hex").value);if(c)apply(c);
    });
  }
  function swHtml(cur){
    var h=PAL.map(function(c){return '<button type="button" class="sw'+(c===cur?' on':'')+'" style="--c:'+c+'" data-c="'+c+'" aria-label="Farbe '+c+'"></button>';}).join("");
    var custom=PAL.indexOf(cur)<0;
    return h+'<span class="hexbox"><label class="sw cust'+(custom?' on':'')+'" style="--c:'+cur+'" title="Farbwähler"><input type="color" value="'+cur+'" data-pick="1" aria-label="Farbwähler"></label><input class="hex" type="text" value="'+cur+'" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" data-hex="1" aria-label="Eigener Farbcode, z. B. #FF8800"><button type="button" class="btn ghost hexok" data-hexok="1">OK</button></span>';
  }
  var addSw=document.getElementById("addSw"),colDlg=document.getElementById("colDlg"),colSw=document.getElementById("colSw");
  function renderAddSw(){addSw.innerHTML='<span class="swl">Farbe für den neuen Spieler</span>'+swHtml(newColor);}
  addSw.addEventListener("click",function(e){var b=e.target.closest("[data-c]");if(!b)return;newColor=b.dataset.c;renderAddSw();});
  colorBox(addSw,function(c){newColor=c;},function(c){newColor=c;renderAddSw();});
  function openColor(p){colorTarget=p.id;colSw.innerHTML=swHtml(colorOf(p));colDlg.showModal();}
  function setColor(c){var p=byId(colorTarget);if(!p)return;p.color=c;save();render();colDlg.close();}
  colSw.addEventListener("click",function(e){var b=e.target.closest("[data-c]");if(b)setColor(b.dataset.c);});
  colorBox(colSw,function(){},function(c){setColor(c);});
  document.getElementById("colClose").onclick=function(){colDlg.close();};

  /* Löschen: Namen eintippen */
  var delDlg=document.getElementById("delDlg"),delIn=document.getElementById("delIn"),delGo=document.getElementById("delGo");
  function askDelete(p){
    delTarget=p.id;
    document.getElementById("delTxt").textContent=p.name+" mit "+p.games+" Spielen und "+p.wins+" Siegen wird gelöscht. Zur Bestätigung den Namen eintippen: "+p.name;
    delIn.value="";delGo.disabled=true;delDlg.showModal();delIn.focus();
  }
  delIn.addEventListener("input",function(){var p=byId(delTarget);delGo.disabled=!p||delIn.value.trim().toLowerCase()!==p.name.toLowerCase();});
  delGo.onclick=function(){
    var id=delTarget,p=byId(id);if(!p||delGo.disabled)return;
    take();players=players.filter(function(x){return x.id!==id;});
    if(game){game.ids=game.ids.filter(function(x){return x!==id;});if(game.ids.length<(game.training?1:2))game=null;}
    delDlg.close();save();render();
  };
  document.getElementById("delNo").onclick=function(){delDlg.close();};

  /* Alles zurücksetzen */
  var rstDlg=document.getElementById("resetDlg"),rstIn=document.getElementById("resetIn"),rstGo=document.getElementById("resetGo");
  document.getElementById("resetBtn").onclick=function(){rstIn.value="";rstGo.disabled=true;rstDlg.showModal();rstIn.focus();};
  rstIn.addEventListener("input",function(){rstGo.disabled=rstIn.value.trim().toUpperCase()!=="RESET";});
  rstGo.onclick=function(){
    if(rstGo.disabled)return;
    take();players=[];game=null;session=null;lastSummary=null;sumOpen=false;picking=false;selected=[];training=false;dartOpen=false;statsOpen=false;statSel=null;fxq.length=0;
    save();rstDlg.close();document.body.style.overflow="";render();renderStats();
  };
  document.getElementById("resetNo").onclick=function(){rstDlg.close();};

  /* Darts */
  var gmode="501",dout=true,dartOpen=false,training=false,glegs=1,moreOpen=false,atwSeq=false;
  var ORDER=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
  function pol(r,a){return [250+r*Math.sin(a),250-r*Math.cos(a)];}
  function f1(p){return p[0].toFixed(1)+","+p[1].toFixed(1);}
  function sector(r1,r2,a1,a2){return "M"+f1(pol(r2,a1))+"A"+r2+","+r2+" 0 0 1 "+f1(pol(r2,a2))+"L"+f1(pol(r1,a2))+"A"+r1+","+r1+" 0 0 0 "+f1(pol(r1,a1))+"Z";}
  function buildBoard(){
    var s='<circle cx="250" cy="250" r="250" fill="#0a0d12" style="stroke:none"/>';
    ORDER.forEach(function(n,i){
      var c=i*18,a1=(c-9)*Math.PI/180,a2=(c+9)*Math.PI/180,dark=i%2===0;
      var sg=dark?"#161b23":"#dccfae",rg=dark?"#c8353b":"#1f8a5b";
      s+='<path data-s="S'+n+'" d="'+sector(40,86,a1,a2)+'" fill="'+sg+'"/>';
      s+='<path data-s="T'+n+'" d="'+sector(86,130,a1,a2)+'" fill="'+rg+'"/>';
      s+='<path data-s="S'+n+'" d="'+sector(130,176,a1,a2)+'" fill="'+sg+'"/>';
      s+='<path data-s="D'+n+'" d="'+sector(176,216,a1,a2)+'" fill="'+rg+'"/>';
      var t=pol(234,c*Math.PI/180);
      s+='<text class="bn" x="'+t[0].toFixed(1)+'" y="'+t[1].toFixed(1)+'">'+n+'</text>';
    });
    s+='<circle data-s="B25" cx="250" cy="250" r="40" fill="#1f8a5b"/><circle data-s="B50" cx="250" cy="250" r="18" fill="#c8353b"/><g id="route" pointer-events="none"></g><g id="marks"></g>';
    document.getElementById("board").innerHTML=s;
  }
  function modeHtml(){
    var modes=(training?[]:[["manual","Sieger antippen"]]).concat([["301","301"],["501","501"],["701","701"]]);
    return '<p class="hint" style="margin-top:20px">Spielart</p><div class="chips">'+modes.map(function(m){return '<button class="chip'+(gmode===m[0]?' on':'')+'" style="--pc:var(--gold)" data-gm="'+m[0]+'"><i class="cd"></i>'+m[1]+'</button>';}).join("")+
      (gmode!=="manual"?'<button class="chip'+(dout?' on':'')+'" style="--pc:var(--gold)" data-dout="1"><i class="cd"></i>Double-Out</button><button class="chip'+(autoNext?' on':'')+'" style="--pc:var(--gold)" data-auto="1"><i class="cd"></i>Auto-Weiter 4 s</button>':'')+'</div>'+((gmode!=="manual"&&!training)?legsHtml():'')+((gmode!=="manual"&&!training&&selected.length>=2)?starterHtml():'');
  }
  function segHtml(opts,cur,attr){
    return '<div class="seg" role="group">'+opts.map(function(o){return '<button type="button" class="'+(String(cur)===String(o[0])?'on':'')+'" data-'+attr+'="'+o[0]+'">'+o[1]+'</button>';}).join("")+'</div>';
  }
  function switchRow(on,attr,title,sub){
    return '<button type="button" class="swrow'+(on?' on':'')+'" role="switch" aria-checked="'+(on?'true':'false')+'" data-'+attr+'="1"><span>'+title+'<small>'+sub+'</small></span><i class="sw2"></i></button>';
  }
  function pcTier(o,f){return f||(o<45?"bronze":o<65?"silver":o<80?"gold":o<90?"elite":"diamond");}
  /* Finish-Bereich fürs Clutch-Zählen, je Rang aus dem Grundniveau (ohne Karte: Bronze): Bronze 40, Silber 80, Gold 120, Elite und Diamond 170 (ohne Double-Out 180). */
  function pcFin(p,dout){var r=p?ratingsOf(p):null,b=r?r.base:0,f=b<45?40:b<65?80:b<80?120:170;return f===170&&!dout?180:f;}
  function pcMini(p,on){
    var r=ratingsOf(p),col=colorOf(p),base='<button type="button" class="pmc'+(on?' on':'')+(r?' t-'+pcTier(r.ovr):' locked')+'" style="--pc:'+col+'" data-chip="'+p.id+'" aria-pressed="'+on+'" aria-label="'+esc(p.name)+(r?', OVR '+r.ovr:', Player Card gesperrt')+'">';
    if(!r)return base+'<span class="pmc-lk">🔒</span><span class="pmc-name">'+esc(p.name)+flagHtml(p)+'</span><span class="pmc-arch">Player Card ab '+PC_MIN+' Darts</span><span class="pmc-chk">✓</span></button>';
    return base+'<span class="pmc-head"><span class="pmc-ovr"><b>'+r.ovr+'</b><i>OVR</i></span><span class="pmc-id"><span class="pmc-name">'+esc(p.name)+flagHtml(p)+'</span>'+(r.arch?'<span class="pmc-arch">'+esc(r.arch)+'</span>':'')+'</span></span><span class="pmc-st">'+PC_CATS.map(function(q){var v=r.c[q[0]];return '<span><b>'+(v==null?"–":v)+'</b><i>'+q[0]+'</i></span>';}).join("")+'</span><span class="pmc-chk">✓</span></button>';
  }
  function setupHtml(){
    var tr=training,darts=gmode!=="manual",x01=darts&&gmode!=="cricket"&&gmode!=="atw"&&gmode!=="horse",n=selected.length,min=tr?1:2;
    if(starterSel!=="random"&&selected.indexOf(starterSel)<0)starterSel=selected[0];
    var label=tr?'Training':gmode==="cricket"?'Cricket':gmode==="atw"?'Around the World':gmode==="horse"?'HORSE':gmode==="manual"?'Sieger antippen':gmode;
    function sec(lbl,small,body){return '<section class="ssec"><div class="slbl">'+lbl+(small?'<small>'+small+'</small>':'')+'</div>'+body+'</section>';}
    function pill(p,attr,on){return '<button type="button" class="pill'+(on?' on':'')+'" style="--pc:'+colorOf(p)+'" '+attr+' aria-pressed="'+on+'"><i class="pd"></i>'+esc(p.name)+'</button>';}
    function seg(items,cur,attr){return '<div class="seg2">'+items.map(function(o){return '<button type="button" class="'+(String(cur)===String(o[0])?'on':'')+'" '+attr+'="'+o[0]+'">'+o[1]+'</button>';}).join("")+'</div>';}
    var h='<div class="setup2"><div class="sethero'+(!tr&&gmode==="501"?' x01':'')+'"><button type="button" class="sback" data-cancel="1" aria-label="Zurück" title="Zurück">‹</button><div class="sht"><span class="gk">Einstellungen</span><span class="gt'+(label.length>8?' long':'')+'">'+label+'</span></div></div>';
    var modeNote=(darts?(gmode==="horse"?'Der Ansager tippt 1 bis 3 Ziele in fester Reihenfolge auf der Scheibe an und muss sie treffen. Danach müssen die anderen dieselbe Ansage nachmachen. Wer scheitert, bekommt einen Buchstaben von H-O-R-S-E. Wer HORSE voll hat, ist raus. Der Letzte gewinnt.':gmode==="atw"?'Triff jede Zahl von 1 bis 20 und zum Schluss Bull, je einmal. Single, Double und Triple zählen gleich. Wer zuerst alle 21 Felder hat, gewinnt.':gmode==="cricket"?'15 bis 20 und Bull je dreimal treffen. Punkte gibt es, solange ein Gegner die Zahl noch offen hat. Wer alles zu hat und nicht hinten liegt, gewinnt.':''):'Du tippst am Ende den Sieger an, es gibt keine Wurferfassung.');
    if(modeNote&&!tr)h+='<p class="snote lead">'+modeNote+'</p>';
    h+=sec('Spieler',tr?'einen wählen':n+' gewählt',x01?'<div class="pmcs">'+players.map(function(p){return pcMini(p,selected.indexOf(p.id)>-1);}).join("")+'</div>':'<div class="pills">'+players.map(function(p){return pill(p,'data-chip="'+p.id+'"',selected.indexOf(p.id)>-1);}).join("")+'</div>');
    if(tr)h+=sec('Spielart','',seg([[301,301],[501,501],[701,701]],gmode,'data-gm'));
    if(gmode==="atw"&&!tr)h+=sec('Reihenfolge','',seg([["free","Beliebig"],["seq","1 bis 20, dann Bull"]],atwSeq?"seq":"free",'data-ao')+'<p class="snote">'+(atwSeq?'Nur die nächste Zahl zählt. Sie leuchtet auf der Scheibe.':'Die Felder dürfen in beliebiger Reihenfolge getroffen werden.')+'</p>');
    if(darts&&!tr&&x01)h+=sec('Legs','Best of',seg([[1,1],[3,3],[5,5],[7,7]],glegs,'data-gl')+'<p class="snote">'+(glegs>1?'Wer zuerst '+Math.ceil(glegs/2)+' Legs gewinnt, gewinnt das Spiel':'Ein Leg entscheidet das Spiel')+'</p>');
    if(darts)h+=sec('Regeln','','<div class="rlist">'+(x01?switchRow(dout,"dout","Double-Out","Der letzte Dart muss ein Double sein"):'')+switchRow(autoNext,"auto","Auto-Weiter","Nach 3 Darts nach 4 Sekunden zum nächsten Spieler")+'</div>');
    if(darts&&!tr&&n>=2)h+=sec('Wer beginnt?','','<div class="pills">'+selected.map(function(id){var p=byId(id);return p?pill(p,'data-st="'+id+'"',starterSel===id):'';}).join("")+'<button type="button" class="pill'+(starterSel==="random"?' on':'')+'" style="--pc:var(--gold)" data-st="random" aria-pressed="'+(starterSel==="random")+'"><i class="pd"></i>Auslosen</button></div>');
    h+='<div class="sgo"><button class="btn win big" data-go="1"'+(n<min?' disabled':'')+'>'+(n<min?(tr?'Spieler wählen':'Mindestens 2 Spieler wählen'):(tr?'Training starten':'Spiel starten'))+'</button></div></div>';
    return h;
  }
  function starterHtml(){
    if(starterSel!=="random"&&selected.indexOf(starterSel)<0)starterSel=selected[0];
    var chips=selected.map(function(id){var p=byId(id);return p?'<button class="chip'+(starterSel===id?' on':'')+'" style="--pc:'+colorOf(p)+'" data-st="'+id+'"><i class="cd"></i>'+esc(p.name)+'</button>':'';}).join("");
    return '<p class="hint" style="margin-top:18px">Wer beginnt?</p><div class="chips">'+chips+'<button class="chip'+(starterSel==="random"?' on':'')+'" style="--pc:var(--gold)" data-st="random"><i class="cd"></i>Auslosen</button></div>';
  }
  function legsHtml(){
    return '<p class="hint" style="margin-top:18px">Legs (Best of)'+(glegs>1?' · wer zuerst '+Math.ceil(glegs/2)+' Legs gewinnt':'')+'</p><div class="chips">'+
      [1,3,5,7].map(function(n){return '<button class="chip'+(glegs===n?' on':'')+'" style="--pc:var(--gold)" data-gl="'+n+'"><i class="cd"></i>'+n+'</button>';}).join("")+'</div>';
  }
  function isDartGame(g){return !!g&&(g.mode==="x01"||g.mode==="cricket"||g.mode==="atw"||g.mode==="horse");}
  function newGame(ids){
    if(gmode==="manual")return {ids:ids,mode:"manual"};
    if(gmode==="horse"){
      var hfi=0;if(ids.length>1){hfi=(starterSel==="random")?Math.floor(Math.random()*ids.length):Math.max(0,ids.indexOf(starterSel));}
      var hl={};ids.forEach(function(id){hl[id]=0;});
      return {ids:ids,mode:"horse",ltr:hl,setter:ids[hfi],phase:"announce",call:[],draft:[],hmod:"n",att:[],ai:0,prog:0,res:{},sGot:false,throws:[],marks:[],pending:null,over:null,round:1,hist:[]};
    }
    if(gmode==="atw"){
      var afi=0;if(ids.length>1){afi=(starterSel==="random")?Math.floor(Math.random()*ids.length):Math.max(0,ids.indexOf(starterSel));}
      var ah={};ids.forEach(function(id){ah[id]={};});
      return {ids:ids,mode:"atw",seq:atwSeq,hit:ah,turn:afi,first:afi,round:1,tm:0,throws:[],pending:null,hist:[],marks:[]};
    }
    if(gmode==="cricket"){
      var cfi=0;if(ids.length>1){cfi=(starterSel==="random")?Math.floor(Math.random()*ids.length):Math.max(0,ids.indexOf(starterSel));}
      var cm={},cp={};ids.forEach(function(id){cm[id]={20:0,19:0,18:0,17:0,16:0,15:0,25:0};cp[id]=0;});
      return {ids:ids,mode:"cricket",cm:cm,cp:cp,turn:cfi,first:cfi,round:1,tm:0,throws:[],pending:null,hist:[],marks:[]};
    }
    var s=parseInt(gmode,10),rem={},dc={};
    var fi=0;if(!training&&ids.length>1){fi=(starterSel==="random")?Math.floor(Math.random()*ids.length):Math.max(0,ids.indexOf(starterSel));}
    ids.forEach(function(id){rem[id]=s;dc[id]=0;});
    return {ids:ids,mode:"x01",training:!!training,legs:training?1:glegs,need:training?1:Math.ceil(glegs/2),lw:{},legNo:0,ld:{},ptsAcc:{},start:s,dout:dout,rem:rem,darts:dc,dAtt:{},dHit:{},turn:fi,first:fi,throws:[],ts:s,pending:null,hist:[],marks:[]};
  }
  function renderStrip(){
    var el=document.getElementById("pstrip");
    el.hidden=!players.length||picking||!!game;
    if(el.hidden){el.innerHTML="";return;}
    var TN={bronze:"Bronze",silver:"Silber",gold:"Gold",elite:"Elite",diamond:"Diamond"};
    el.innerHTML='<div class="plabel">Spieler</div><div class="chips pchips">'+players.map(function(p){
      var r=ratingsOf(p),t=r?pcTier(r.ovr):null;
      return '<button type="button" class="pst'+(r?' t-'+t:' locked')+'" style="--pc:'+colorOf(p)+'" data-pst="'+p.id+'" title="Statistik öffnen" aria-label="'+esc(p.name)+(r?', OVR '+r.ovr+', '+TN[t]:', Player Card gesperrt')+', Statistik öffnen"><span class="pst-o">'+(r?r.ovr:'🔒')+'</span><span class="pst-id"><span class="pst-n"><i class="pst-d"></i>'+esc(p.name)+flagHtml(p)+'</span><span class="pst-t">'+(r?TN[t]:'Card gesperrt')+'</span></span></button>';
    }).join("")+'<button type="button" class="chip padd" data-padd="1">+ Spieler</button></div>';
  }
  function idleHtml(){
    if(!players.length)return '<div class="hero"><h2>Los geht’s</h2><p class="hint">Lege zuerst deine Spieler an. Danach startest du direkt ein Spiel.</p><button class="btn win" data-padd="1">Ersten Spieler anlegen</button></div>';
    var can=players.length>=2,dis=can?'':' disabled';
    var h='<div class="gtiles">'+
      '<button class="gtile x01" data-pick="501"'+dis+'><span class="gk">Klassiker</span><span class="gt">501</span><span class="gs">Double-Out, Legs</span></button>'+
      '<button class="gtile x01s" data-pick="301"'+dis+'><span class="gk">Kurz &amp; knackig</span><span class="gt">301</span><span class="gs">Double-Out, Legs</span></button>'+
      '<button class="gtile x01s" data-pick="cricket"'+dis+'><span class="gk">Taktik</span><span class="gt">Cricket</span><span class="gs">15 bis 20 und Bull</span></button>'+
      '<button class="gtile x01" data-pick="horse"'+dis+'><span class="gk">Duell</span><span class="gt">HORSE</span><span class="gs">Ansagen nachmachen</span></button></div>';
    if(!can)h+='<p class="hint gnote">Für ein Spiel brauchst du mindestens zwei Spieler. Training geht auch allein.</p>';
    h+='<div class="gsub"><button class="btn ghost sm" data-more="1" aria-expanded="'+moreOpen+'">Weitere Spiele '+(moreOpen?'▴':'▾')+'</button>'+'</div>';
    if(moreOpen){
      var opts=[["atw","Around the World","Alle 21 Felder treffen",!can],["701","701","Der lange Abend",!can],["train","Training","Allein üben",false],["manual","Sieger antippen","Ohne Wurferfassung",!can]];
      h+='<div class="gmore">'+opts.map(function(o){return '<button class="gopt" data-pick="'+o[0]+'"'+(o[3]?' disabled':'')+'><b>'+o[1]+'</b><span>'+o[2]+'</span></button>';}).join("")+'</div>';
    }
    return h;
  }
  function renderGame(){
    if(!picking)training=false;renderGameBase();
    var g=document.getElementById("game");
    if(isDartGame(game)){
      g.innerHTML='<div class="panel"><h2>'+(game.mode==="cricket"?'Cricket':game.mode==="atw"?'Around the World':game.mode==="horse"?'HORSE':(game.training?'Training ':'')+game.start+(game.legs>1?' · Best of '+game.legs:''))+' läuft</h2><p class="hint">'+(game.training?'Training zählt nicht fuers Ranking, nur die Double-Quote.':'Die Würfe werden im Dart-Screen erfasst. Der Sieger wird automatisch gebucht.')+'</p><div class="gact"><button class="btn win" data-dopen="1">Dart-Screen öffnen</button><button class="btn ghost" data-cancel="1">Spiel abbrechen</button></div></div>';
    }else if(!game&&!picking){
      g.innerHTML=idleHtml();
    }else if(!game&&picking){
      g.innerHTML=setupHtml();
    }
    renderStrip();
    renderDart();
  }
  document.getElementById("game").addEventListener("click",function(e){
    var t=e.target.closest("button");if(!t||t.disabled)return;
    if(t.dataset.pick){
      var pv=t.dataset.pick;moreOpen=false;picking=true;
      if(pv==="train"){training=true;selected=[];gmode="501";}
      else{training=false;gmode=pv;selected=(players.length===2)?players.map(function(p){return p.id;}):[];}
      renderGame();
    }
    else if(t.dataset.more){moreOpen=!moreOpen;renderGame();}
    else if(t.dataset.padd){openAdd();}
    else if(t.dataset.gm){gmode=t.dataset.gm;renderGame();}
    else if(t.dataset.ao){atwSeq=t.dataset.ao==="seq";renderGame();}
    else if(t.dataset.dout){dout=!dout;renderGame();}
    else if(t.dataset.auto){setAuto(!autoNext);renderGame();}
    else if(t.dataset.gl){glegs=parseInt(t.dataset.gl,10)||1;renderGame();}
    else if(t.dataset.st){starterSel=t.dataset.st;renderGame();}
    else if(t.dataset.dopen){openDart();}
    else if(t.dataset.lastsum){showSummary();}
    else if(t.dataset.train){training=true;picking=true;selected=[];if(gmode==="manual"||gmode==="cricket"||gmode==="atw"||gmode==="horse")gmode="501";renderGame();}
  });
  function openDart(){dartOpen=true;renderDart();}
  function parseDart(c){
    if(c==="M")return {v:0,l:"0",dbl:false};
    if(c==="B25")return {v:25,l:"25",dbl:false};
    if(c==="B50")return {v:50,l:"Bull",dbl:true};
    var k=c.charAt(0),n=parseInt(c.slice(1),10),m=k==="S"?1:k==="D"?2:3;
    return {v:n*m,l:(k==="S"?"":k)+n,dbl:k==="D"};
  }
  function pip(){if(muted)return;try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();toneRaw(880,ac.currentTime,.07,"square",.035);}catch(e){}}
  function thud(){if(muted)return;try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();var t=ac.currentTime;toneRaw(110,t,.35,"sawtooth",.12);toneRaw(82,t+.08,.4,"sawtooth",.1);}catch(e){}}
  var fxBusy=false,fxq=[];
  function dFx(msg,sub,bad,n,col){if(fxBusy){fxq.push([msg,sub,bad,n,col]);return;}showFx(msg,sub,bad,n,col);}
  function chill(){if(muted)return;try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();var t=ac.currentTime;tone(587,t,.3,"sine",.06);tone(440,t+.14,.4,"sine",.06);tone(330,t+.3,.5,"sine",.06);}catch(e){}}
  function showFx(msg,sub,bad,n,col){
    var b=document.getElementById("banner");b.classList.toggle("bad",bad===true);b.classList.toggle("cold",bad==="cold");b.innerHTML=esc(msg)+"<small>"+esc(sub)+"</small>";popBanner(b);
    if(!bad){retrigger(document.getElementById("flash"),"go");if(!reduce)burst(innerWidth/2,innerHeight*0.45,n||70,col);chime(n>100);}
    else if(bad==="cold")chill();else thud();
    if(navigator.vibrate)try{navigator.vibrate(bad?[60,40,60]:[20,30,40]);}catch(e){}
  }
  /* Finish-Vorschläge */
  var DRANK=[20,16,10,8,12,18,6,4,2,14,19,17,15,13,11,9,7,5,3,1],OPT=[],BYV={};
  for(var n=1;n<=20;n++){
    OPT.push({l:"S"+n,v:n,dbl:false,sp:(60-n)/6});
    OPT.push({l:"D"+n,v:2*n,dbl:true,sp:(60-2*n)/6+5,fp:DRANK.indexOf(n)});
    OPT.push({l:"T"+n,v:3*n,dbl:false,sp:(60-3*n)/6});
  }
  
  OPT.push({l:"Bull",v:50,dbl:true,sp:7,fp:7.5});
  OPT.forEach(function(o){(BYV[o.v]=BYV[o.v]||[]).push(o);});
  function findFinish(rem,n,dout,pref){
    var min=dout?2:1,best=null;
    if(rem<min||rem>170||n<1)return null;
    if(dout&&pref&&pref.length){var pw=findFinishPref(rem,n,pref);if(pw)return pw;}
    function fp(o){return dout?o.fp:o.sp;}
    function last(r){var m=null;(BYV[r]||[]).forEach(function(o){if((!dout||o.dbl)&&(!m||fp(o)<fp(m)))m=o;});return m;}
    var o1=last(rem);if(o1)return [o1.l];
    if(n<2)return null;
    OPT.forEach(function(A){var r1=rem-A.v;if(r1<min)return;var B=last(r1);if(!B)return;var pen=A.sp+fp(B)-A.v*0.001;if(!best||pen<best.pen)best={pen:pen,r:[A.l,B.l]};});
    if(best)return best.r;
    if(n<3)return null;
    OPT.forEach(function(A){OPT.forEach(function(B){
      if(B.v>A.v)return;var r2=rem-A.v-B.v;if(r2<min)return;var C=last(r2);if(!C)return;
      var pen=A.sp+B.sp+fp(C)-A.v*0.001;if(!best||pen<best.pen)best={pen:pen,r:[A.l,B.l,C.l]};
    });});
    return best?best.r:null;
  }
  function findFinishPref(rem,n,pref){
    var best=null;
    function dnum(o){return o.l==="Bull"?25:parseInt(o.l.slice(1),10);}
    function lastD(r){var m=null;(BYV[r]||[]).forEach(function(o){if(o.dbl)m=o;});return m;}
    function fcost(o){var i=pref.indexOf(dnum(o));return i===0?-15:i===1?-13:o.fp*0.5;}
    function setup(o){return o.dbl?999:o.sp/3;}
    function consider(route,cost){if(cost>=500)return;if(!best||cost<best.cost)best={cost:cost,r:route};}
    var o1=lastD(rem);if(o1)consider([o1.l],10+fcost(o1));
    if(n>=2)OPT.forEach(function(A){var r1=rem-A.v;if(r1<2)return;var B=lastD(r1);if(B)consider([A.l,B.l],20+setup(A)+fcost(B)-A.v*0.001);});
    if(n>=3)OPT.forEach(function(A){OPT.forEach(function(B){
      if(B.v>A.v)return;var r2=rem-A.v-B.v;if(r2<2)return;var C=lastD(r2);
      if(C)consider([A.l,B.l,C.l],30+setup(A)+setup(B)+fcost(C)-A.v*0.001);
    });});
    return best?best.r:null;
  }
  function findAlts(rem,n,pref,primary){
    if(rem<2||rem>170||n<1)return [];
    pref=pref||[];
    var best={};
    function dnum(o){return o.l==="Bull"?25:parseInt(o.l.slice(1),10);}
    function lastD(r){var m=null;(BYV[r]||[]).forEach(function(o){if(o.dbl)m=o;});return m;}
    function fcost(o){var i=pref.indexOf(dnum(o));return i===0?-15:i===1?-13:o.fp*0.5;}
    function setup(o){return o.dbl?999:o.sp/3;}
    function consider(route,cost){if(cost>=500)return;var k=route[route.length-1];if(!best[k]||cost<best[k].cost)best[k]={cost:cost,r:route};}
    var o1=lastD(rem);if(o1)consider([o1.l],10+fcost(o1));
    if(n>=2)OPT.forEach(function(A){var r1=rem-A.v;if(r1<2)return;var B=lastD(r1);if(B)consider([A.l,B.l],20+setup(A)+fcost(B)-A.v*0.001);});
    if(n>=3)OPT.forEach(function(A){OPT.forEach(function(B){
      if(B.v>A.v)return;var r2=rem-A.v-B.v;if(r2<2)return;var C=lastD(r2);
      if(C)consider([A.l,B.l,C.l],30+setup(A)+setup(B)+fcost(C)-A.v*0.001);
    });});
    var skip=primary&&primary.length?primary[primary.length-1]:null;
    return Object.keys(best).filter(function(k){return k!==skip;}).map(function(k){return best[k];}).sort(function(a,b){return a.cost-b.cost;}).slice(0,4).map(function(x){return x.r;});
  }
  function snap(){return JSON.stringify({rem:game.rem,turn:game.turn,throws:game.throws,darts:game.darts,dAtt:game.dAtt,dHit:game.dHit,gs:game.gs,lw:game.lw,legNo:game.legNo,ld:game.ld,ptsAcc:game.ptsAcc,fx:game.fx,ach:game.ach,sess:session,ts:game.ts,pending:game.pending,marks:game.marks});}
  function throwDart(code,pt){if(game&&game.mode==="cricket"){cricketThrow(code,pt);return;}if(game&&game.mode==="atw"){atwThrow(code,pt);return;}if(game&&game.mode==="horse"){horseThrow(code,pt);return;}throwDartCore(code,pt);flushAch();}
  function throwDartCore(code,pt){
    if(!game||game.mode!=="x01"||game.pending)return;
    var id=game.ids[game.turn],p=byId(id),d=parseDart(code);if(!p)return;
    game.hist.push(snap());
    game.darts[id]=(game.darts[id]||0)+1;
    var gs=gstat(id);gs.seg[code]=(gs.seg[code]||0)+1;game.ld=game.ld||{};game.ld[id]=(game.ld[id]||0)+1;
    game.dAtt=game.dAtt||{};game.dHit=game.dHit||{};var r0=game.rem[id];
    var wasD=!!(game.dout&&((r0>0&&r0<=40&&r0%2===0)||r0===50));if(wasD)game.dAtt[id]=(game.dAtt[id]||0)+1;
    var nw=game.rem[id]-d.v,bust=false,win=false;
    if(nw<0)bust=true;
    else if(game.dout&&nw===1)bust=true;
    else if(nw===0){if(game.dout&&!d.dbl)bust=true;else win=true;}
    game.throws.push({l:d.l,v:d.v});
    if(pt)game.marks.push([Math.round(pt[0]),Math.round(pt[1])]);
    if(bust){gs.busts++;gs.turns++;game.rem[id]=game.ts;game.pending={bust:true};dFx("Bust",p.name+" bleibt bei "+game.ts,true);chokeFx(id,p,wasD);turnFx(id,p,gs,0,true);save();renderDart();return;}
    game.rem[id]=nw;
    if(win){turnEnd(gs,game.throws.reduce(function(a,t){return a+t.v;},0));gs.hiCO=Math.max(gs.hiCO,game.ts);if(game.dout){game.dHit[id]=(game.dHit[id]||0)+1;}fxs().dm[id]=0;turnFx(id,p,gs,game.ts,false,true);checkoutFx(id,p,gs);legAch(id,p);closeLeg(id,gs);legDefs();breakFx(id,p);if(game.training){finishTraining(id,p);return;}if((game.lw[id]||0)<(game.need||1)){legWon(id,p);return;}comebackFx(id,p);
      dartOpen=false;
      declare(id,{left:innerWidth/2,top:innerHeight*0.45,width:2,height:2});
      return;
    }
    chokeFx(id,p,wasD);pip();if(navigator.vibrate)try{navigator.vibrate(12);}catch(e){}
    if(game.throws.length>=3){
      game.pending={done:true};turnEnd(gs,game.throws.reduce(function(a,t){return a+t.v;},0));
      var sum=game.throws.reduce(function(a,t){return a+t.v;},0);
      save();renderDart();
      turnFx(id,p,gs,sum,false);save();renderDart();
      
      return;
    }
    save();renderDart();
  }
  /* Spaßfaktoren */
  function fxs(){game.fx=game.fx||{cold:{},hot:{},dm:{},def:{},ldef:{}};return game.fx;}
  function dayKey(){var d=new Date(Date.now()-5*3600*1000);return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
  function sess(){if(!session||session.day!==dayKey())session={day:dayKey(),hiCO:0,by:null};return session;}
  function crown(p){return !!(session&&session.day===dayKey()&&session.by===p.id&&session.hiCO>0);}
  /* Scoring-Phase (Rest > 170 zu Beginn der Aufnahme) und Finish-Darts (ab Rest <= 170 bis zum Legsieg), nur Spiele ab 501 */
  function phaseTrack(id,sum,bust,quiet){
    if(!(game.start>301))return;
    var f=fxs(),dn=game.throws.length;
    f.sp=f.sp||{};f.sd=f.sd||{};f.fdl=f.fdl||{};f.fd=f.fd||{};f.fl=f.fl||{};
    if(game.ts>170){f.sp[id]=(f.sp[id]||0)+(bust?0:sum);f.sd[id]=(f.sd[id]||0)+dn;}
    else f.fdl[id]=(f.fdl[id]||0)+dn;
    if(quiet&&!bust){f.fd[id]=(f.fd[id]||0)+(f.fdl[id]||0);f.fl[id]=(f.fl[id]||0)+1;f.fdl[id]=0;}
  }
  function turnFx(id,p,gs,sum,bust,quiet){
    var f=fxs(),col=colorOf(p),th=game.throws;phaseTrack(id,sum,bust,quiet);
    if(game.ts>170){f.sn=f.sn||{};f.sl=f.sl||{};f.sn[id]=(f.sn[id]||0)+1;if(bust||sum<40)f.sl[id]=(f.sl[id]||0)+1;}
    f.last=f.last||{};f.tn=f.tn||{};f.f9p=f.f9p||{};f.f9d=f.f9d||{};
    f.last[id]=bust?-1:sum;f.tn[id]=(f.tn[id]||0)+1;
    if(f.tn[id]<=3){f.f9p[id]=(f.f9p[id]||0)+(bust?0:sum);f.f9d[id]=(f.f9d[id]||0)+(quiet?th.length:3);}
    var coldTurn=bust||sum<=40;
    if(game.ts>60)f.cold[id]=coldTurn?(f.cold[id]||0)+1:0;
    var strong=!bust&&sum>=60;
    f.hot[id]=strong?(f.hot[id]||0)+1:0;
    if(quiet){achTurn(id,p,gs,sum,bust,th);return;}
    if(!bust){
      var sh=th.length===3&&th.some(function(t){return t.l==="20";})&&th.some(function(t){return t.l==="D20";})&&th.some(function(t){return t.l==="T20";});
      if(sh)dFx("💀 Shanghai",p.name+" · S20 D20 T20",false,130,col);
      if(sum===180)dFx("180",p.name,false,170,col);
      else if(sum>=140)dFx("🎯 Near 180",p.name+" · "+sum+" Punkte",false,110,col);
      else if(sum>=100&&!sh)dFx("💯 100+",p.name+" · "+sum+" Punkte",false,90,col);
      var base=Math.max((p.st&&p.st.max)||0,gs.recMax||0);
      if(p.st&&p.st.max>0&&sum>base){gs.recMax=sum;dFx("🏆 Rekord","Höchste Runde: "+sum+" · "+p.name,false,100,col);}
      if(strong&&f.hot[id]>=3&&(f.hot[id]-3)%2===0)dFx("🔥 Hot Streak",p.name+" · "+f.hot[id]+" starke Runden in Folge",false,80,col);
    }
    if(f.cold[id]>=3&&f.cold[id]%3===0)dFx("🧊 Eiszeit",p.name+" · "+f.cold[id]+" Runden mit höchstens 40 Punkten","cold",0,col);
    achTurn(id,p,gs,sum,bust,th);
  }
  function chokeFx(id,p,wasD){
    if(!wasD)return;
    var f=fxs();f.dm[id]=(f.dm[id]||0)+1;var n=f.dm[id];if(n>=3)giveAch(p,id,["choke"]);
    if(n===3||n===6)dFx("🥶 Choke-Moment",p.name+" · "+n+" Matchdarts vergeben",true);
  }
  function checkoutFx(id,p,gs){
    var co=game.ts,col=colorOf(p),s=sess(),prev=s.hiCO,st=p.st;achCheckout(id,p,co);
    if(co===170)dFx("💣 Big Fish",p.name+" · 170 Checkout",false,200,col);
    if(co>prev){s.hiCO=co;s.by=p.id;if(prev>0||co>=100)giveAch(p,id,["king"]);if(prev>0||co>=100)dFx("👑 Checkout-König",p.name+" · "+co,false,120,col);}
    if(st&&st.hiCO>0&&co>st.hiCO&&co>(gs.recCO||0)){gs.recCO=co;dFx("🏆 Rekord","High Finish: "+co+" · "+p.name,false,100,col);}
    var ldn=(game.ld&&game.ld[id])||0,k=String(game.start);
    if(st&&game.dout&&st.best&&st.best[k]&&ldn<st.best[k]&&ldn<(gs.recLeg||999)){gs.recLeg=ldn;dFx("🏆 Rekord","Bestes "+k+"er Leg: "+ldn+" Darts · "+p.name,false,100,col);}
  }
  function legDefs(){
    var f=fxs();
    game.ids.forEach(function(pid){var mo=0;game.ids.forEach(function(q){if(q!==pid)mo=Math.max(mo,game.lw[q]||0);});var df=mo-(game.lw[pid]||0);if(df>(f.ldef[pid]||0))f.ldef[pid]=df;});
  }
  function roundCheck(){
    var n=game.ids.length;if(n<2)return;
    var st=((game.first||0)+(game.legNo||0))%n;if(((game.turn-st+n)%n)!==n-1)return;
    var f=fxs();
    game.ids.forEach(function(pid){var mo=Infinity;game.ids.forEach(function(q){if(q!==pid)mo=Math.min(mo,game.rem[q]);});var df=game.rem[pid]-mo;if(df>(f.def[pid]||0))f.def[pid]=df;});
  }
  function breakFx(id,p){
    if(game.ids.length!==2||game.training)return;
    var si=((game.first||0)+(game.legNo||0))%2;
    if(game.ids[1-si]!==id)return;
    var st=byId(game.ids[si]);
    giveAch(p,id,["breaker"]);dFx("⚡ Breaker",p.name+" holt das Leg gegen den Anwurf von "+(st?st.name:""),false,110,colorOf(p));
  }
  function comebackFx(id,p){
    if(game.ids.length<2)return;
    var f=fxs(),ld=f.ldef[id]||0,pd=f.def[id]||0,col=colorOf(p);
    if((game.legs>1&&ld>=2)||pd>=100)giveAch(p,id,["comeback"]);if(game.legs>1&&ld>=2)dFx("📈 Comeback-Alarm",p.name+" · lag "+ld+" Legs zurück",false,130,col);
    else if(pd>=100)dFx("📈 Comeback-Alarm",p.name+" · lag "+pd+" Punkte zurück",false,130,col);
  }
  function closeLeg(id,gs){
    game.ptsAcc=game.ptsAcc||{};game.lw=game.lw||{};
    /* Clutch-relevant ist ein Leg nur, wenn der Verlierer im Finish-Bereich seines Rangs war: Sieger: ein Gegner <= Bereich des Siegers, Verlierer: eigener Rest <= eigener Bereich. */
    var tight=function(){return false;};
    if(!game.training&&game.ids.length>1){
      var fins={},minO=1e9;
      game.ids.forEach(function(q){fins[q]=pcFin(byId(q),game.dout);if(q!==id)minO=Math.min(minO,game.rem[q]);});
      tight=function(pid){return pid===id?minO<=fins[pid]:game.rem[pid]<=fins[pid];};
      game.ids.forEach(function(pid){gstat(pid).tl=tight(pid)?1:0;});
    }
    if(game.legs>1&&!game.training&&game.ids.length>1){
      var nd=game.need||1,dec=game.ids.filter(function(q){return (game.lw[q]||0)===nd-1;}).length>=2;
      game.ids.forEach(function(pid){
        var mo=0;game.ids.forEach(function(q){if(q!==pid)mo=Math.max(mo,game.lw[q]||0);});
        var g2=gstat(pid);
        if((game.lw[pid]||0)<mo){g2.tbp=(g2.tbp||0)+1;if(pid===id)g2.tbw=(g2.tbw||0)+1;}
        if(dec){g2.dl=(g2.dl||0)+1;if(pid===id)g2.dlw=(g2.dlw||0)+1;if(tight(pid)){g2.tdl=(g2.tdl||0)+1;if(pid===id)g2.tdlw=(g2.tdlw||0)+1;}}
      });
    }
    game.ids.forEach(function(pid){game.ptsAcc[pid]=(game.ptsAcc[pid]||0)+(game.start-game.rem[pid]);});
    game.lw[id]=(game.lw[id]||0)+1;
    if(game.ids.length===2&&!game.training){
      var si=((game.first||0)+(game.legNo||0))%2,other=game.ids[1-si],go=gstat(other);
      go.brAtt=(go.brAtt||0)+1;if(id===other)go.brHit=(go.brHit||0)+1;if(tight(other)){go.tbA=(go.tbA||0)+1;if(id===other)go.tbH=(go.tbH||0)+1;}
    }
    var ldn=(game.ld&&game.ld[id])||0;
    gs.bl=gs.bl?Math.min(gs.bl,ldn):ldn;gs.legs=(gs.legs||0)+1;
  }
  function legWon(id,p){
    game.pending={leg:true,winner:id};
    save();renderDart();
    var sc=game.ids.map(function(x){return game.lw[x]||0;}).join(" : ");
    dFx("Leg",p.name+" · "+sc,false,110,colorOf(p));
  }
  function finishTraining(id,p){
    var dn=game.darts[id]||0,avg=dn?fmt(game.start/dn*3):"-";
    take();
    var rb={};rb[id]=ratingsOf(p);p.dAtt=(p.dAtt||0)+(game.dAtt[id]||0);p.dHit=(p.dHit||0)+(game.dHit[id]||0);mergeStats(p,id,true);var nwA=commitAch(p,id,id,true);
    var pcu=[];if(!p.pcu&&ratingsOf(p)){p.pcu=1;pcu.push(id);}
    var rr0=ratingsOf(p);if(rr0)pushPch(p,rr0);
    var ns=makeSummary(id,(function(){var m={};m[id]=achAll(id,nwA);return m;})(),rb);if(ns)lastSummary=ns;game=null;dartOpen=false;save();render();
    dFx("Checkout",p.name+" · "+dn+" Darts · Ø "+avg,false,170,colorOf(p));
    achQueue(p,nwA);flushAch();
    afterFx(function(){showSummary();pcuQ=pcuQ.concat(pcu);pcuNext();});
  }
  function nextTurn(){
    if(game&&game.mode==="cricket"){cricketNext();return;}
    if(game&&game.mode==="atw"){atwNext();return;}
    if(game&&game.mode==="horse"){horseNext();return;}
    if(!game||!game.pending)return;
    game.hist.push(snap());
    if(game.pending.leg){
      game.legNo=(game.legNo||0)+1;
      game.ids.forEach(function(pid){game.rem[pid]=game.start;});
      game.ld={};fxs().def={};fxs().dm={};fxs().tn={};fxs().last={};fxs().fdl={};game.turn=((game.first||0)+game.legNo)%game.ids.length;game.throws=[];game.pending=null;game.marks=[];game.ts=game.start;
      save();renderDart();return;
    }
    roundCheck();game.turn=(game.turn+1)%game.ids.length;game.throws=[];game.pending=null;game.marks=[];
    game.ts=game.rem[game.ids[game.turn]];
    save();renderDart();
  }
  function undoDart(){
    if(game&&game.mode==="cricket"){cricketUndo();return;}
    if(game&&game.mode==="atw"){atwUndo();return;}
    if(game&&game.mode==="horse"){horseUndo();return;}
    if(!game||game.mode!=="x01"||!game.hist.length)return;
    var s=JSON.parse(game.hist.pop());
    game.dAtt=s.dAtt||{};game.dHit=s.dHit||{};game.gs=s.gs||{};game.lw=s.lw||{};game.legNo=s.legNo||0;game.ld=s.ld||{};game.ptsAcc=s.ptsAcc||{};game.fx=s.fx||{cold:{},hot:{},dm:{},def:{},ldef:{}};game.ach=s.ach||{};if("sess" in s)session=s.sess;game.rem=s.rem;game.turn=s.turn;game.throws=s.throws;game.darts=s.darts;game.ts=s.ts;game.pending=s.pending;game.marks=s.marks||[];
    save();renderDart();
  }
  var finSel=null,altOpen=false,LV={};OPT.forEach(function(o){LV[o.l]=o.v;});
  function selRoute(cur,fn){
    if(!finSel||finSel.g!==game||finSel.pid!==cur.id||game.pending)return null;
    var rem=game.rem[cur.id],r=finSel.route;
    for(var k=0;k<r.length;k++){
      var sx=r.slice(k);if(sx.length>fn)continue;
      var sum=0;sx.forEach(function(l){sum+=LV[l]||0;});
      if(sum===rem)return sx;
    }
    return null;
  }
  function routeHtml(r,cur){return r.map(function(l){return '<b'+(isWish(cur,l)?' class="wish"':'')+'>'+l+'</b>';}).join('<i>›</i>');}
  function drawRoute(route){
    var g=document.getElementById("route"),bd=document.getElementById("board");
    if(!g)return;
    if(!route||!route.length){g.innerHTML="";bd.classList.remove("hasroute");return;}
    var ov="",pos={},order=[];
    route.forEach(function(l,i){
      if(!pos[l]){
        var cx,cy,d=null;
        if(l==="Bull"){cx=250;cy=250;ov+='<circle class="rt" cx="250" cy="250" r="18"/>';}
        else{
          var ty=l.charAt(0),n=parseInt(l.slice(1),10),c=ORDER.indexOf(n)*18,a1=(c-9)*Math.PI/180,a2=(c+9)*Math.PI/180,rr;
          if(ty==="T"){d=sector(86,130,a1,a2);rr=108;}
          else if(ty==="D"){d=sector(176,216,a1,a2);rr=196;}
          else{d=sector(40,86,a1,a2)+sector(130,176,a1,a2);rr=153;}
          var q=pol(rr,c*Math.PI/180);cx=q[0];cy=q[1];
          ov+='<path class="rt" d="'+d+'"/>';
        }
        pos[l]={x:cx,y:cy,n:[]};order.push(l);
      }
      pos[l].n.push(i+1);
    });
    var bg="";
    order.forEach(function(l){
      var o=pos[l],t=o.n.join("/");
      bg+='<circle class="rb" cx="'+o.x.toFixed(1)+'" cy="'+o.y.toFixed(1)+'" r="'+(o.n.length>1?19:14)+'"/><text class="rn" x="'+o.x.toFixed(1)+'" y="'+o.y.toFixed(1)+'">'+t+'</text>';
    });
    g.innerHTML=ov+bg;bd.classList.add("hasroute");
  }
  /* Spracheingabe */
  var VNUM={"eins":1,"ein":1,"eine":1,"zwei":2,"zwo":2,"drei":3,"vier":4,"fünf":5,"fuenf":5,"sechs":6,"sieben":7,"acht":8,"neun":9,"zehn":10,"elf":11,"zwölf":12,"zwoelf":12,"dreizehn":13,"vierzehn":14,"fünfzehn":15,"fuenfzehn":15,"sechzehn":16,"siebzehn":17,"achtzehn":18,"neunzehn":19,"zwanzig":20,"fünfundzwanzig":25,"fuenfundzwanzig":25,"fünfzig":50,"fuenfzig":50,"one":1,"two":2,"three":3,"four":4,"five":5,"six":6,"seven":7,"eight":8,"nine":9,"ten":10,"eleven":11,"twelve":12,"thirteen":13,"fourteen":14,"fifteen":15,"sixteen":16,"seventeen":17,"eighteen":18,"nineteen":19,"twenty":20,"fifty":50};
  var VMULT={"triple":"T","tripel":"T","treble":"T","dreifach":"T","dreifache":"T","double":"D","doppel":"D","doppelt":"D","doppelte":"D","zweifach":"D","zweifache":"D","single":"S","einfach":"S","einfache":"S"};
  var VMISS={"daneben":1,"miss":1,"vorbei":1,"null":1,"nix":1,"0":1},VSKIP={"und":1,"dann":1,"plus":1};
  function vValid(n){return (n>=1&&n<=20)||n===25||n===50;}
  function vSplits(d){
    if(d.length>6)return [];
    var res=[];
    (function go(i,acc){
      if(i===d.length){res.push(acc.slice());return;}
      for(var l=2;l>=1;l--){if(i+l>d.length)continue;var q=d.substr(i,l);if(q.charAt(0)==="0")continue;var n=+q;if(vValid(n)){acc.push(n);go(i+l,acc);acc.pop();}}
    })(0,[]);
    res.sort(function(a,b){return a.length-b.length;});
    return res;
  }
  /* Ziffernfolge -> mögliche Zerlegungen in Dart-Zahlen, wenige Teile zuerst. "11" = 11 oder 1+1, "111" = 11+1, 1+11 oder 1+1+1 */
  function vOpts(d){
    if(d.length<=2){
      var n=+d;
      if(d.charAt(0)!=="0"&&vValid(n)){var o=[[n]];if(d.length===2&&n>=11&&n<=19)o.push([+d.charAt(0),+d.charAt(1)]);return o;}
    }
    return vSplits(d);
  }
  function vCode(m,n){
    if(n===25)return m==="D"?"B50":m==="T"?null:"B25";
    if(n===50)return m&&m!=="S"?null:"B50";
    return (m||"S")+n;
  }
  function parseVoice(txt,need){
    var t=String(txt).toLowerCase().replace(/[.,;:!?'"„“”]/g," ").replace(/-/g," ");
    t=t.replace(/\b(3|drei)\s*(mal|x)\b/g," triple ").replace(/\b(2|zwei)\s*(mal|x)\b/g," double ").replace(/\bdreimal\b/g," triple ").replace(/\bzweimal\b/g," double ");
    t=t.replace(/\b([tds])\s?(\d{1,2})\b/g,function(m,a,b){return " "+({t:"triple",d:"double",s:"single"})[a]+" "+b+" ";});
    t=t.replace(/\bbull\s?s?\s?eye\b/g," bullseye ");
    var tk=t.split(/\s+/).filter(Boolean),items=[],mult=null;
    for(var i=0;i<tk.length;i++){
      var w=tk[i];
      if(VSKIP[w])continue;
      if(VMULT[w]){if(mult)return null;mult=VMULT[w];continue;}
      if(VMISS[w]){if(mult)return null;items.push([["M"]]);continue;}
      if(w==="bull"||w==="bullseye"){
        var nx=tk[i+1];
        if(w==="bull"&&(nx==="25"||nx==="fünfundzwanzig"||nx==="fuenfundzwanzig")){items.push([[mult==="D"?"B50":"B25"]]);i++;mult=null;continue;}
        if(w==="bull"&&(nx==="50"||nx==="fünfzig"||nx==="fuenfzig")){items.push([["B50"]]);i++;mult=null;continue;}
        if(mult==="T")return null;
        items.push([[mult==="S"?"B25":"B50"]]);mult=null;continue;
      }
      var isDig=/^\d+$/.test(w),opts=isDig?vOpts(w):(VNUM[w]!==undefined?[[VNUM[w]]]:null);
      if(!opts||!opts.length)return null;
      var al=[];
      opts.forEach(function(o){var cs=[];for(var k=0;k<o.length;k++){var c=vCode(k===0?mult:null,o[k]);if(!c)return;cs.push(c);}al.push(cs);});
      if(!al.length)return null;
      items.push(al);mult=null;
    }
    if(mult||!items.length)return null;
    /* Mehrdeutigkeit ("11" = 11 oder 1+1): nimm die Lesart, die genau die freien Darts füllt, sonst die mit den wenigsten Teilen */
    var best=null,bestCost=1e9,cnt=0;
    (function go(i,acc,cost){
      if(cnt>4000)return;
      if(i===items.length){cnt++;if(acc.length===need&&cost<bestCost){best=acc.slice();bestCost=cost;}return;}
      items[i].forEach(function(al,ai){go(i+1,acc.concat(al),cost+ai);});
    })(0,[],0);
    if(best)return best;
    return items.reduce(function(a,x){return a.concat(x[0]);},[]);
  }
  function vLabel(c){return c==="M"?"Daneben":c==="B25"?"25":c==="B50"?"Bull":c.charAt(0)==="S"?c.slice(1):c;}
  function vPoint(c){
    if(c==="M")return null;
    var a=Math.random()*6.283;
    if(c==="B25")return [250+Math.sin(a)*29,250-Math.cos(a)*29];
    if(c==="B50")return [250+Math.sin(a)*8,250-Math.cos(a)*8];
    var k=c.charAt(0),n=parseInt(c.slice(1),10);
    return pol(k==="T"?108:k==="D"?196:153,ORDER.indexOf(n)*18*Math.PI/180);
  }
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition,rec=null,vState="idle",vMsg="",vStamp="",vErr=false;
  function vSet(st,msg,err){vState=st;vMsg=msg||"";vErr=!!err;vStamp=game?game.throws.length+"|"+game.turn:"";if(game&&dartOpen)renderDart();}
  function voiceBtn(){
    if(!SR)return "";
    var on=vState==="listen",cur=game.throws.length+"|"+game.turn,msg=on?"Höre zu … tippen zum Stoppen":(vMsg&&vStamp===cur?vMsg:"z. B. „Triple 20, 8, Doppel 5“");
    return '<span class="vm'+(vErr&&!on?' err':'')+'">'+esc(msg)+'</span><button type="button" class="btn vmic'+(on?' on':'')+'" data-voice="1" aria-label="'+(on?'Zuhören beenden':'Score ansagen')+'" title="Score ansagen"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/></svg></button>';
  }
  function applyVoice(alts){
    var heard=alts[0]||"";
    if(!game||game.pending){vSet("idle","");return;}
    var fn=3-game.throws.length,all=[],codes=null,i;
    for(i=0;i<alts.length;i++){var c=parseVoice(alts[i],fn);if(c)all.push(c);}
    for(i=0;i<all.length&&!codes;i++)if(all[i].length===fn)codes=all[i];
    if(!codes&&all.length)codes=all[0];
    if(!codes){vSet("idle","Nicht verstanden: „"+heard+"“",true);return;}
    if(codes.length>fn){vSet("idle",codes.length+" Darts verstanden, aber nur "+fn+" frei: „"+heard+"“",true);return;}
    codes.forEach(function(c){throwDart(c,vPoint(c));});
    vSet("ok","✓ "+codes.map(vLabel).join(" · "));
  }
  function toggleVoice(){
    if(rec){try{rec.stop();}catch(e){}return;}
    if(!SR)return;
    var mk=!!window.sbMicOk;try{mk=mk||localStorage.getItem("sb-mic")==="1";}catch(e){}
    if(!mk){var md=document.getElementById("micDlg");if(md&&!md.open)md.showModal();return;}
    rec=new SR();rec.lang="de-DE";rec.continuous=false;rec.interimResults=false;rec.maxAlternatives=3;
    rec.onstart=function(){vSet("listen","");};
    rec.onresult=function(e){var alts=[];for(var i=0;i<e.results[0].length;i++)alts.push(e.results[0][i].transcript);applyVoice(alts);};
    rec.onerror=function(e){var er=e.error;vSet("idle",er==="not-allowed"||er==="service-not-allowed"?"Spracheingabe blockiert. Siri/Diktat an? Als Homescreen-App evtl. nicht möglich, dann im Safari-Tab öffnen.":er==="no-speech"?"Nichts gehört.":er==="aborted"?"":"Fehler: "+er,er!=="aborted"&&er!=="no-speech");};
    rec.onend=function(){rec=null;if(vState==="listen")vSet("idle","");};
    try{rec.start();}catch(e){rec=null;vSet("idle","Konnte nicht starten.",true);}
  }
  document.getElementById("micYes").onclick=function(){window.sbMicOk=true;try{localStorage.setItem("sb-mic","1");}catch(e){}document.getElementById("micDlg").close();toggleVoice();};
  document.getElementById("micNo").onclick=function(){document.getElementById("micDlg").close();};
  /* /Spracheingabe */
  /* ===== Cricket ===== */
  var CR=[20,19,18,17,16,15,25];
  function crDart(code){
    if(code==="M")return {n:0,m:0,l:"0"};
    if(code==="B25")return {n:25,m:1,l:"25"};
    if(code==="B50")return {n:25,m:2,l:"Bull"};
    var k=code.charAt(0),v=parseInt(code.slice(1),10),mu=k==="S"?1:k==="D"?2:3,hit=v>=15;
    return {n:hit?v:0,m:hit?mu:0,l:(k==="S"?"":k)+v};
  }
  function csnap(){return JSON.stringify({over:game.over||null,marks:game.marks||[],cm:game.cm,cp:game.cp,turn:game.turn,round:game.round,tm:game.tm,throws:game.throws,pending:game.pending});}
  function crOpenFor(id,n){return game.ids.some(function(o){return o!==id&&game.cm[o][n]<3;});}
  function crWin(id){
    return CR.every(function(n){return game.cm[id][n]>=3;})&&game.ids.every(function(o){return o===id||game.cp[o]<=game.cp[id];});
  }
  function cricketThrow(code,pt){
    if(!game||game.mode!=="cricket"||game.pending||game.over)return;
    var id=game.ids[game.turn],p=byId(id);if(!p)return;
    game.hist.push(csnap());
    var d=crDart(code),mk=game.cm[id];
    game.throws.push({l:d.l,m:d.m,n:d.n});
    if(pt){game.marks=game.marks||[];game.marks.push([Math.round(pt[0]),Math.round(pt[1])]);}
    if(d.n){
      game.tm=(game.tm||0)+d.m;
      for(var i=0;i<d.m;i++){
        if(mk[d.n]<3)mk[d.n]++;
        else if(crOpenFor(id,d.n))game.cp[id]+=d.n;
      }
    }
    pip();if(navigator.vibrate)try{navigator.vibrate(12);}catch(e){}
    if(crWin(id)){
      game.over=id;game.pending=null;
      dFx("🏆 "+p.name,"gewinnt Cricket · "+game.cp[id]+" Punkte",false,170,colorOf(p));
      save();renderDart();
      return;
    }
    if(game.throws.length>=3){
      game.pending={done:true};
      if(game.tm>=9)dFx("🐴 White Horse",p.name+" · "+game.tm+" Marks in einer Runde",false,130,colorOf(p));
    }
    save();renderDart();
  }
  function cricketFinish(){
    if(!game||(game.mode!=="cricket"&&game.mode!=="atw"&&game.mode!=="horse")||!game.over)return;
    var id=game.over;dartOpen=false;
    declare(id,{left:innerWidth/2,top:innerHeight*0.5,width:2,height:2});
  }
  function crDead(n){if(n===50)n=25;return CR.indexOf(n)>-1&&game.ids.every(function(id){return game.cm[id][n]>=3;});}
  function cricketNext(){
    if(!game||game.mode!=="cricket"||!game.pending||game.over)return;
    game.hist.push(csnap());
    game.turn=(game.turn+1)%game.ids.length;
    if(game.turn===(game.first||0))game.round=(game.round||1)+1;
    game.throws=[];game.pending=null;game.tm=0;game.marks=[];
    save();renderDart();
  }
  function cricketUndo(){
    if(!game||game.mode!=="cricket"||!game.hist.length)return;
    var s=JSON.parse(game.hist.pop());
    game.cm=s.cm;game.cp=s.cp;game.turn=s.turn;game.round=s.round;game.tm=s.tm;game.throws=s.throws;game.pending=s.pending;game.marks=s.marks||[];game.over=s.over||null;
    save();renderDart();
  }
  function renderCricket(){
    var cur=byId(game.ids[game.turn]);if(!cur)return;
    var bd=document.getElementById("board");
    bd.classList.add("cr");bd.classList.remove("hasroute","atw","hz","hzon");
    bd.querySelectorAll("[data-s]").forEach(function(e){var v=parseInt(e.dataset.s.slice(1),10);e.classList.toggle("cdim",v<15||crDead(v));});
    bd.querySelectorAll(".bn").forEach(function(t){var v=parseInt(t.textContent,10);t.classList.toggle("cdimt",v<15||crDead(v));});
    bd.querySelectorAll(".tgt").forEach(function(e){e.classList.remove("tgt");});
    var rt=document.getElementById("route");if(rt)rt.innerHTML="";
    document.getElementById("marks").innerHTML=(game.marks||[]).map(function(m){return '<circle cx="'+m[0]+'" cy="'+m[1]+'" r="8" fill="#f4b73f" stroke="#000" stroke-width="2.5" pointer-events="none"/>';}).join("");
    var winP=game.over?byId(game.over):null;
    document.getElementById("dTitle").textContent=winP?"Cricket · Beendet":"Cricket · Runde "+(game.round||1);
    var ths=game.ids.map(function(id,i){var p=byId(id);if(!p)return "";return '<th class="'+(winP?(id===game.over?'win':''):(i===game.turn?'cur':''))+'" style="--pc:'+colorOf(p)+'"><div class="cnm"><i class="dot2"></i>'+esc(p.name)+'</div><div class="cpt">'+game.cp[id]+'</div></th>';}).join("");
    var rows=CR.map(function(n){
      var dead=game.ids.every(function(id){return game.cm[id][n]>=3;});
      return '<tr'+(dead?' class="dead"':'')+'><td class="cnum">'+(n===25?"Bull":n)+'</td>'+game.ids.map(function(id,i){
        var p=byId(id);if(!p)return "";var m=Math.min(3,game.cm[id][n]);
        return '<td class="'+(winP?(id===game.over?'win':''):(i===game.turn?'cur':''))+'" style="--pc:'+colorOf(p)+'">'+(m?'<i class="mk m'+m+'">'+(m===1?'/':'✕')+'</i>':'')+'</td>';
      }).join("")+'</tr>';
    }).join("");
    document.getElementById("dPlayers").innerHTML='<table class="ct"><thead><tr><th></th>'+ths+'</tr></thead><tbody>'+rows+'</tbody></table>';
    var th=game.throws,slots="";
    for(var i=0;i<3;i++){
      var t=th[i],c="slot";
      if(t){c+=" f";if(!t.m)c+=" off";else if(t.l.charAt(0)==="T")c+=" t";else if(t.l.charAt(0)==="D"||t.l==="Bull")c+=" d";}
      slots+='<div class="'+c+'">'+(t?t.l:"–")+'</div>';
    }
    var tb=document.getElementById("dTurn");tb.style.setProperty("--pc",colorOf(cur));
    tb.innerHTML='<div class="who"><i class="dot2"></i>'+esc(cur.name)+'</div>'+slots+'<div class="dsum">'+(game.tm||0)+'<small>Marks</small></div>';
    document.getElementById("bw").classList.toggle("locked",!!game.pending||!!winP);
    var nx=byId(game.ids[(game.turn+1)%game.ids.length]);
    if(winP){
      tb.style.setProperty("--pc",colorOf(winP));
      tb.innerHTML='<div class="cwin"><span class="trophy">🏆</span><div><b>'+esc(winP.name)+'</b> gewinnt<small>'+game.cp[game.over]+' Punkte · Runde '+(game.round||1)+'</small></div></div>';
    }
    document.getElementById("dBtns").innerHTML=winP?'<button class="btn win big" data-cfin="1">Sieg buchen &amp; fertig</button><p class="cwhint">Falsch getippt? Oben „Dart zurück“.</p>':game.pending?
      '<button class="btn win dnext" data-next="1" title="Weiter (Enter)">Weiter: '+esc(nx?nx.name:"")+(autoT?' · '+autoLeft+' s':'')+'</button>':
      '<div class="dact2"><button class="btn dmiss" data-d="M">Daneben</button>'+voiceBtn()+'</div>';
    document.getElementById("dFin").innerHTML="";
    var da=document.getElementById("dAlt");da.innerHTML="";da.classList.remove("show");
    document.getElementById("dUndo").disabled=!game.hist.length;
  }
  /* ===== /Cricket ===== */
  /* ===== Around the World ===== */
  var AT=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,25];
  function atDart(code){
    if(code==="M")return {n:0,l:"0"};
    if(code==="B25"||code==="B50")return {n:25,l:code==="B50"?"Bull":"25"};
    var k=code.charAt(0),v=parseInt(code.slice(1),10);
    return {n:v,l:(k==="S"?"":k)+v};
  }
  function atNextOf(id){for(var i=0;i<AT.length;i++)if(!game.hit[id][AT[i]])return AT[i];return null;}
  function atCount(id){return AT.filter(function(n){return game.hit[id][n];}).length;}
  function atName(n){return n===25?"Bull":String(n);}
  function atsnap(){return JSON.stringify({over:game.over||null,marks:game.marks||[],hit:game.hit,turn:game.turn,round:game.round,tm:game.tm,throws:game.throws,pending:game.pending});}
  function atwThrow(code,pt){
    if(!game||game.mode!=="atw"||game.pending||game.over)return;
    var id=game.ids[game.turn],p=byId(id);if(!p)return;
    game.hist.push(atsnap());
    var d=atDart(code),h=game.hit[id],ok=false;
    if(d.n&&!h[d.n]&&(!game.seq||atNextOf(id)===d.n)){h[d.n]=true;ok=true;}
    game.throws.push({l:d.l,ok:ok,n:d.n});
    if(ok)game.tm=(game.tm||0)+1;
    if(pt){game.marks=game.marks||[];game.marks.push([Math.round(pt[0]),Math.round(pt[1])]);}
    pip();if(navigator.vibrate)try{navigator.vibrate(12);}catch(e){}
    if(atCount(id)>=AT.length){
      game.over=id;game.pending=null;
      dFx("🏆 "+p.name,"hat alle 21 Felder getroffen",false,170,colorOf(p));
      save();renderDart();return;
    }
    if(game.throws.length>=3)game.pending={done:true};
    save();renderDart();
  }
  function atwNext(){
    if(!game||game.mode!=="atw"||!game.pending||game.over)return;
    game.hist.push(atsnap());
    game.turn=(game.turn+1)%game.ids.length;
    if(game.turn===(game.first||0))game.round=(game.round||1)+1;
    game.throws=[];game.pending=null;game.tm=0;game.marks=[];
    save();renderDart();
  }
  function atwUndo(){
    if(!game||game.mode!=="atw"||!game.hist.length)return;
    var s=JSON.parse(game.hist.pop());
    game.hit=s.hit;game.turn=s.turn;game.round=s.round;game.tm=s.tm;game.throws=s.throws;game.pending=s.pending;game.marks=s.marks||[];game.over=s.over||null;
    save();renderDart();
  }
  function renderAtw(){
    var cur=byId(game.ids[game.turn]);if(!cur)return;
    var winP=game.over?byId(game.over):null,h=game.hit[cur.id],nx=(game.seq&&!winP)?atNextOf(cur.id):null,bd=document.getElementById("board");
    bd.classList.add("atw");bd.classList.remove("cr","hasroute","hz","hzon");
    bd.querySelectorAll("[data-s]").forEach(function(e){
      var v=parseInt(e.dataset.s.slice(1),10),n=v===50?25:v;
      e.classList.remove("cdim");e.classList.toggle("adone",!!h[n]);e.classList.toggle("atgt",nx!==null&&n===nx);
    });
    bd.querySelectorAll(".bn").forEach(function(t){t.classList.remove("cdimt");t.classList.toggle("adonet",!!h[parseInt(t.textContent,10)]);});
    bd.querySelectorAll(".tgt").forEach(function(e){e.classList.remove("tgt");});
    var rt=document.getElementById("route");if(rt)rt.innerHTML="";
    document.getElementById("marks").innerHTML=(game.marks||[]).map(function(m){return '<circle cx="'+m[0]+'" cy="'+m[1]+'" r="8" fill="#f4b73f" stroke="#000" stroke-width="2.5" pointer-events="none"/>';}).join("");
    document.getElementById("dTitle").textContent=winP?"Around the World · Beendet":"Around the World · Runde "+(game.round||1);
    document.getElementById("dPlayers").innerHTML='<div class="apl">'+game.ids.map(function(id,i){
      var p=byId(id);if(!p)return "";var c=atCount(id),nn=game.seq?atNextOf(id):null;
      return '<div class="apc'+(winP?(id===game.over?' win':''):(i===game.turn?' cur':''))+'" style="--pc:'+colorOf(p)+'"><div class="an"><i class="dot2"></i>'+esc(p.name)+'</div><div class="ac"><b>'+c+'</b>/21</div><div class="abar"><i style="width:'+Math.round(c/AT.length*100)+'%"></i></div><div class="anx">'+(c>=AT.length?'Geschafft':(game.seq?'Nächstes: '+atName(nn):(AT.length-c)+' offen'))+'</div></div>';
    }).join("")+'</div>';
    var th=game.throws,slots="";
    for(var i=0;i<3;i++){var t=th[i],c="slot";if(t){c+=" f"+(t.ok?" ok":" off");}slots+='<div class="'+c+'">'+(t?t.l:"–")+'</div>';}
    var tb=document.getElementById("dTurn");tb.style.setProperty("--pc",colorOf(cur));
    if(winP){
      tb.style.setProperty("--pc",colorOf(winP));
      tb.innerHTML='<div class="cwin"><span class="trophy">🏆</span><div><b>'+esc(winP.name)+'</b> gewinnt<small>Alle 21 Felder · Runde '+(game.round||1)+'</small></div></div>';
    }else tb.innerHTML='<div class="who"><i class="dot2"></i>'+esc(cur.name)+'</div>'+slots+'<div class="dsum">+'+(game.tm||0)+'<small>Treffer</small></div>';
    document.getElementById("bw").classList.toggle("locked",!!game.pending||!!winP);
    var nxp=byId(game.ids[(game.turn+1)%game.ids.length]);
    document.getElementById("dBtns").innerHTML=winP?'<button class="btn win big" data-cfin="1">Sieg buchen &amp; fertig</button><p class="cwhint">Falsch getippt? Oben „Dart zurück“.</p>':game.pending?
      '<button class="btn win dnext" data-next="1" title="Weiter (Enter)">Weiter: '+esc(nxp?nxp.name:"")+(autoT?' · '+autoLeft+' s':'')+'</button>':
      '<div class="dact2"><button class="btn dmiss" data-d="M">Daneben</button>'+voiceBtn()+'</div>';
    document.getElementById("dFin").innerHTML="";
    var da=document.getElementById("dAlt");da.innerHTML="";da.classList.remove("show");
    document.getElementById("dUndo").disabled=!game.hist.length;
  }
  /* ===== /Around the World ===== */
  /* ===== HORSE ===== */
  var HW="HORSE";
  function hActive(){return game.ids.filter(function(id){return (game.ltr[id]||0)<HW.length;});}
  function hLbl(t){return t.k==="n"?String(t.n):t.k==="B50"?"Bull":t.k==="B25"?"25":t.k+t.n;}
  function hMatch(t,code){
    if(!t||code==="M")return false;
    if(t.k==="B50"||t.k==="B25")return code===t.k;
    if(code.charAt(0)==="B")return false;
    var v=parseInt(code.slice(1),10);
    return t.k==="n"?v===t.n:code===t.k+t.n;
  }
  function hsnap(){var c={};Object.keys(game).forEach(function(k){if(k!=="hist")c[k]=game[k];});return JSON.stringify(c);}
  function hFollowers(sid){
    var i=game.ids.indexOf(sid),out=[];
    for(var k=1;k<game.ids.length;k++){var id=game.ids[(i+k)%game.ids.length];if((game.ltr[id]||0)<HW.length)out.push(id);}
    return out;
  }
  function hNextSetterId(){
    var S=game.setter,r=game.res||{},foll=(game.att||[]).slice(1),nx;
    if(r[S]){nx=foll.some(function(id){return r[id]===false;})?S:foll[0];}
    else{nx=foll.filter(function(id){return r[id]===true;})[0]||foll[0];}
    if(nx==null||(game.ltr[nx]||0)>=HW.length)nx=hActive()[0];
    return nx;
  }
  function hDraftFromCode(code){
    if(!game||game.mode!=="horse"||game.phase!=="announce"||game.over||game.draft.length>=3||code==="M")return;
    var t;
    if(code==="B50"||code==="B25")t={k:code};
    else{var k=code.charAt(0),n=parseInt(code.slice(1),10);t={k:k==="S"?"n":k,n:n};}
    game.draft.push(t);
    pip();save();renderDart();
  }
  function hDraftUndo(){
    if(!game||game.mode!=="horse"||game.phase!=="announce"||!game.draft.length)return;
    game.draft.pop();save();renderDart();
  }
  function hConfirm(){
    if(!game||game.mode!=="horse"||game.phase!=="announce"||game.over||!game.draft.length)return;
    game.hist.push(hsnap());
    game.call=game.draft.slice();game.draft=[];
    game.att=[game.setter].concat(hFollowers(game.setter));game.ai=0;game.prog=0;
    game.throws=[];game.marks=[];game.res={};game.sGot=false;game.pending=null;game.phase="throw";
    save();renderDart();
  }
  function hLetter(id){
    game.ltr[id]=(game.ltr[id]||0)+1;
    var n=game.ltr[id],p=byId(id),ch=HW.charAt(n-1);
    if(n>=HW.length&&p)dFx("🐴 "+p.name,"hat HORSE und ist raus",true,60,colorOf(p));
    var act=hActive();
    if(act.length<=1){game.over=act[0]||id;var w=byId(game.over);if(w)dFx("🏆 "+w.name,"gewinnt HORSE",false,170,colorOf(w));}
    return ch;
  }
  function hResolve(ok){
    var id=game.att[game.ai],S=game.setter,p=byId(id),msg="";
    game.res[id]=ok;
    if(id===S){msg=ok?"Ansage geschafft":"Ansage nicht geschafft";}
    else if(game.res[S]===true){
      if(ok)msg="Nachgezogen";
      else{var c1=hLetter(id);msg=(p?p.name:"")+" bekommt ein „"+c1+"“";}
    }else{
      if(ok&&!game.sGot){game.sGot=true;var sp=byId(S),c2=hLetter(S);msg=(sp?sp.name:"")+" bekommt ein „"+c2+"“";}
      else msg=ok?"Nachgezogen":"Nicht geschafft";
    }
    game.pending=game.over?null:{done:true,ok:ok,msg:msg};
    save();renderDart();
  }
  function horseThrow(code,pt){
    if(game&&game.mode==="horse"&&game.phase==="announce"){hDraftFromCode(code);return;}
    if(!game||game.mode!=="horse"||game.phase!=="throw"||game.pending||game.over)return;
    game.hist.push(hsnap());
    var m=hMatch(game.call[game.prog],code);
    game.throws.push({l:atDart(code).l,ok:m});
    if(m)game.prog++;
    if(pt){game.marks=game.marks||[];game.marks.push([Math.round(pt[0]),Math.round(pt[1])]);}
    pip();if(navigator.vibrate)try{navigator.vibrate(12);}catch(e){}
    if(game.prog>=game.call.length){hResolve(true);return;}
    if(3-game.throws.length<game.call.length-game.prog){hResolve(false);return;}
    save();renderDart();
  }
  function horseNext(){
    if(!game||game.mode!=="horse"||!game.pending||game.over)return;
    game.hist.push(hsnap());
    game.ai++;
    if(game.ai<game.att.length){
      game.prog=0;game.throws=[];game.marks=[];game.pending=null;
    }else{
      game.setter=hNextSetterId();game.phase="announce";game.call=[];game.draft=[];game.att=[];game.ai=0;game.prog=0;
      game.throws=[];game.marks=[];game.res={};game.sGot=false;game.pending=null;game.round=(game.round||1)+1;
    }
    save();renderDart();
  }
  function horseUndo(){
    if(!game||game.mode!=="horse"||!game.hist.length)return;
    var s=JSON.parse(game.hist.pop());
    Object.keys(s).forEach(function(k){game[k]=s[k];});
    save();renderDart();
  }
  function hChips(list,prog,active){
    return '<div class="hchips">'+(list.length?list.map(function(t,i){
      var c="hc"+(active?(i<prog?" done":i===prog?" now":""):"");
      return (i?'<span class="har">→</span>':'')+'<span class="'+c+'">'+hLbl(t)+'</span>';
    }).join(""):'<span class="hph">Noch keine Ansage</span>')+'</div>';
  }
  function renderHorse(){
    var over=game.over?byId(game.over):null,inThrow=game.phase==="throw";
    var curId=inThrow?game.att[game.ai]:game.setter,cur=byId(curId);if(!cur)return;
    var bd=document.getElementById("board");
    bd.classList.remove("cr","atw","hasroute");bd.classList.add("hz");
    var tgt=(inThrow&&!game.pending&&!over)?game.call[game.prog]:null,glow=tgt?[tgt]:((!inThrow&&!over)?game.draft:[]);
    bd.classList.toggle("hzon",!!tgt);
    bd.querySelectorAll("[data-s]").forEach(function(e){e.classList.remove("cdim","adone");e.classList.toggle("atgt",glow.some(function(t){return hMatch(t,e.dataset.s);}));});
    bd.querySelectorAll(".bn").forEach(function(t){t.classList.remove("cdimt","adonet");});
    bd.querySelectorAll(".tgt").forEach(function(e){e.classList.remove("tgt");});
    var rt=document.getElementById("route");if(rt)rt.innerHTML="";
    document.getElementById("marks").innerHTML=(inThrow&&!over?(game.marks||[]):[]).map(function(m){return '<circle cx="'+m[0]+'" cy="'+m[1]+'" r="8" fill="#f4b73f" stroke="#000" stroke-width="2.5" pointer-events="none"/>';}).join("");
    document.getElementById("dTitle").textContent=over?"HORSE · Beendet":"HORSE · Ansage "+(game.round||1);
    document.getElementById("dPlayers").innerHTML='<div class="apl hapl">'+game.ids.map(function(id){
      var p=byId(id);if(!p)return "";var n=game.ltr[id]||0,out=n>=HW.length;
      var cls=out?" out":(over&&id===game.over?" win":(!over&&id===curId?" cur":""));
      return '<div class="apc'+cls+'" style="--pc:'+colorOf(p)+'"><div class="an"><i class="dot2"></i>'+esc(p.name)+'</div><div class="hl">'+HW.split("").map(function(ch,i){return '<span class="'+(i<n?'on':'')+'">'+ch+'</span>';}).join("")+'</div><div class="anx">'+(out?'raus':(!over&&id===game.setter?'Ansager':''))+'</div></div>';
    }).join("")+'</div>';
    var tb=document.getElementById("dTurn");tb.style.setProperty("--pc",colorOf(over?byId(game.over)||cur:cur));
    var bw=document.getElementById("bw"),db=document.getElementById("dBtns");
    if(over){
      tb.innerHTML='<div class="cwin"><span class="trophy">🏆</span><div><b>'+esc(over.name)+'</b> gewinnt<small>Als Letzter ohne HORSE · Ansage '+(game.round||1)+'</small></div></div>';
      bw.classList.add("locked");
      db.innerHTML='<button class="btn win big" data-cfin="1">Sieg buchen &amp; fertig</button><p class="cwhint">Falsch getippt? Oben „Dart zurück“.</p>';
    }else if(!inThrow){
      tb.innerHTML='<div class="hturn"><div class="hrow1"><div class="who"><i class="dot2"></i>'+esc(cur.name)+'</div><span class="hrole">kündigt an</span></div>'+hChips(game.draft,0,false)+'</div>';
      bw.classList.remove("locked");
      var full=game.draft.length>=3;
      db.innerHTML='<div class="hcall"><p class="hhint">'+(full?'Maximal 3 Ziele. Bestätige jetzt die Ansage.':'Tippe die Ziele auf der Scheibe an: <b>Single</b> zählt alle Ringe, <b>Double</b> und <b>Triple</b> nur exakt, die Mitte ist Bull.')+'</p><div class="hact"><button type="button" class="btn ghost" data-hundo="1"'+(game.draft.length?'':' disabled')+'>Letztes löschen</button><button type="button" class="btn win" data-hgo="1"'+(game.draft.length?'':' disabled')+'>Ansage bestätigen</button></div></div>';
    }else{
      var isS=curId===game.setter,th=game.throws,slots="";
      for(var i=0;i<3;i++){var t=th[i],c="slot";if(t)c+=" f"+(t.ok?" ok":" off");slots+='<div class="'+c+'">'+(t?t.l:"–")+'</div>';}
      var head='<div class="hrow1"><div class="who"><i class="dot2"></i>'+esc(cur.name)+'</div><span class="hrole">'+(isS?'Ansage':'zieht nach')+'</span></div>'+hChips(game.call,game.pending&&game.pending.ok?game.call.length:game.prog,true);
      if(game.pending){
        tb.innerHTML='<div class="hturn">'+head+'<div class="hres '+(game.pending.ok?'ok':'bad')+'"><b>'+(game.pending.ok?'✓ Geschafft':'✗ Nicht geschafft')+'</b><small>'+esc(game.pending.msg||"")+'</small></div></div>';
        bw.classList.add("locked");
        var more=game.ai+1<game.att.length,nid=more?game.att[game.ai+1]:hNextSetterId(),np=byId(nid);
        db.innerHTML='<button class="btn win dnext" data-next="1" title="Weiter (Enter)">Weiter: '+esc(np?np.name:"")+(more?'':' kündigt an')+(autoT?' · '+autoLeft+' s':'')+'</button>';
      }else{
        tb.innerHTML='<div class="hturn">'+head+'<div class="hrow3">'+slots+'</div></div>';
        bw.classList.remove("locked");
        db.innerHTML='<div class="dact2"><button class="btn dmiss" data-d="M">Daneben</button>'+voiceBtn()+'</div>';
      }
    }
    document.getElementById("dFin").innerHTML="";
    var da=document.getElementById("dAlt");da.innerHTML="";da.classList.remove("show");
    document.getElementById("dUndo").disabled=!game.hist.length;
  }
  /* ===== /HORSE ===== */
  function renderDart(){
    var el=document.getElementById("dart"),on=!!(dartOpen&&isDartGame(game));
    el.hidden=!on;document.body.style.overflow=on?"hidden":"";if(!on)autoStop();
    if(!on)return;
    if(game.turn>=game.ids.length)game.turn=0;
    if(game.mode==="cricket"){renderCricket();autoSync();return;}
    if(game.mode==="atw"){renderAtw();autoSync();return;}
    if(game.mode==="horse"){renderHorse();autoSync();return;}
    document.getElementById("board").classList.remove("cr","atw","hz","hzon");
    var cur=byId(game.ids[game.turn]);if(!cur)return;
    document.getElementById("dTitle").textContent=(game.training?"Training · ":"")+(game.legs>1?"Leg "+((game.legNo||0)+1)+" · Best of "+game.legs+" · ":"")+game.start+(game.dout?" mit Double-Out":"");
    document.getElementById("dPlayers").innerHTML=game.ids.map(function(id,i){
      var p=byId(id);if(!p)return "";
      var dn=game.darts[id]||0,avg=dn?fmt((((game.ptsAcc&&game.ptsAcc[id])||0)+((game.pending&&game.pending.leg)?0:game.start-game.rem[id]))/dn*3):"-";
      var fx0=game.fx||{},lv=fx0.last&&fx0.last[id],lt=lv===undefined?"–":(lv<0?"Bust":lv),f9d=fx0.f9d&&fx0.f9d[id],f9=f9d?fmt(fx0.f9p[id]/f9d*3):"–";
      var da=(game.dAtt&&game.dAtt[id])||0,dh=(game.dHit&&game.dHit[id])||0,dq=da?'<div class="a">Double '+fmt(dh/da*100)+' % ('+dh+'/'+da+')</div>':'';
      return '<div class="pc'+(i===game.turn?' cur':'')+'" style="--pc:'+colorOf(p)+'"><div class="pci"><div class="n"><i class="dot2"></i>'+esc(p.name)+(game.legs>1?'<span class="lg">'+((game.lw&&game.lw[id])||0)+'</span>':'')+'</div><div class="r">'+game.rem[id]+'</div><div class="stt"><div><small>Ø</small><b>'+avg+'</b></div><div><small>Letzte</small><b>'+lt+'</b></div><div><small>Erste 9</small><b>'+f9+'</b></div>'+(da?'<div title="'+dh+' von '+da+' Darts auf Double"><small>Double</small><b>'+fmt(dh/da*100)+' %</b></div>':'')+'</div></div></div>';
    }).join("");
    var th=game.throws,sum=th.reduce(function(a,t){return a+t.v;},0),bust=!!(game.pending&&game.pending.bust),slots="";
    for(var i=0;i<3;i++){
      var t=th[i],c="slot";
      if(t){c+=" f";if(t.l.charAt(0)==="T")c+=" t";else if(t.l.charAt(0)==="D"||t.l==="Bull")c+=" d";if(bust)c+=" bad";}
      slots+='<div class="'+c+'">'+(t?t.l:"–")+'</div>';
    }
    var tb=document.getElementById("dTurn");tb.style.setProperty("--pc",colorOf(cur));
    tb.innerHTML='<div class="who"><i class="dot2"></i>'+esc(cur.name)+'</div>'+slots+(bust?'<div class="dsum bad">Bust</div>':'<div class="dsum">'+sum+'</div>');
    document.getElementById("bw").classList.toggle("locked",!!game.pending);
    document.getElementById("marks").innerHTML=(game.marks||[]).map(function(m){return '<circle cx="'+m[0]+'" cy="'+m[1]+'" r="8" fill="#f4b73f" stroke="#000" stroke-width="2.5" pointer-events="none"/>';}).join("");
    var nx=byId(game.ids[(game.turn+1)%game.ids.length]);
    document.getElementById("dBtns").innerHTML=game.pending?
      '<button class="btn win dnext" data-next="1" title="Weiter (Enter)">'+(game.pending.leg?'Nächstes Leg · '+esc((byId(game.ids[((game.first||0)+(game.legNo||0)+1)%game.ids.length])||{name:""}).name)+' beginnt':(bust?'Bust · ':'')+'Weiter: '+esc(nx?nx.name:"")+((autoT&&!game.pending.leg)?' · '+autoLeft+' s':''))+'</button>':
      '<div class="dact2"><button class="btn dmiss" data-d="M">Daneben</button>'+voiceBtn()+'</div>';
    var fn=3-game.throws.length,fin=game.pending?null:findFinish(game.rem[cur.id],fn,game.dout,cur.wd);
    var selR=selRoute(cur,fn);if(selR)finSel.route=selR;else finSel=null;
    var fkey=fin?fin.join(","):"",skey=selR?selR.join(","):"";
    document.getElementById("dFin").innerHTML=fin?'<button type="button" class="frt'+(fkey===skey?' sel':'')+'" data-route="'+fkey+'" data-pid="'+cur.id+'" aria-pressed="'+(fkey===skey)+'" title="Antippen: Felder auf der Scheibe zeigen"><span class="fl">Finish</span>'+routeHtml(fin,cur)+'<span class="fh">'+(fkey===skey?'✕':'zeigen')+'</span></button>':'';
    var alts=(!game.pending&&game.dout)?findAlts(game.rem[cur.id],fn,cur.wd,fin):[];
    var da=document.getElementById("dAlt");
    da.innerHTML=alts.length?'<div class="altt">Weitere Finishes</div>'+alts.map(function(r){var k=r.join(",");return '<button type="button" class="altr'+(k===skey?' sel':'')+'" data-route="'+k+'" data-pid="'+cur.id+'" aria-pressed="'+(k===skey)+'">'+routeHtml(r,cur)+'<span>'+r.length+(r.length===1?' Dart':' Darts')+'</span></button>';}).join(""):'';
    da.classList.toggle("show",altOpen&&alts.length>0);
    if(alts.length)document.getElementById("dFin").insertAdjacentHTML("beforeend",'<button type="button" class="altbtn'+(altOpen?' on':'')+'" data-altbtn="1" aria-pressed="'+altOpen+'">Weitere</button>');
    document.querySelectorAll("#board .tgt").forEach(function(e){e.classList.remove("tgt");});
    drawRoute(selR);
    if(fin&&!selR){var tc=fin[0]==="Bull"?"B50":fin[0]==="25"?"B25":fin[0];document.querySelectorAll('#board [data-s="'+tc+'"]').forEach(function(e){e.classList.add("tgt");});}
    document.getElementById("dUndo").disabled=!game.hist.length;
    autoSync();
  }
  buildBoard();
  function routeClick(e){
    var ab=e.target.closest("[data-altbtn]");
    if(ab){altOpen=!altOpen;renderDart();return;}
    var t=e.target.closest("[data-route]");if(!t||!game)return;
    var pid=t.dataset.pid,same=finSel&&finSel.pid===pid&&finSel.route.join(",")===t.dataset.route;
    finSel=same?null:{g:game,pid:pid,route:t.dataset.route.split(",")};
    renderDart();
  }
  document.getElementById("dFin").addEventListener("click",routeClick);
  document.getElementById("dAlt").addEventListener("click",routeClick);
  document.getElementById("board").addEventListener("click",function(e){
    var t=e.target.closest("[data-s]");if(!t)return;
    var svg=this,m=svg.getScreenCTM(),pt=null;
    if(m){var q=svg.createSVGPoint();q.x=e.clientX;q.y=e.clientY;var r=q.matrixTransform(m.inverse());pt=[r.x,r.y];}
    t.classList.remove("seg-hit");void t.getBoundingClientRect();t.classList.add("seg-hit");
    throwDart(t.dataset.s,pt);
  });
  document.getElementById("dBtns").addEventListener("click",function(e){
    var t=e.target.closest("button");if(!t)return;
    if(t.dataset.cfin){cricketFinish();return;}
    if(t.dataset.hundo){hDraftUndo();return;}
    if(t.dataset.hgo){hConfirm();return;}
    if(t.dataset.next){nextTurn();return;}
    if(t.dataset.voice){toggleVoice();return;}
    var c=t.dataset.d;if(!c)return;
    var a=Math.random()*6.283,pt=c==="B25"?[250+Math.sin(a)*29,250-Math.cos(a)*29]:c==="B50"?[250+Math.sin(a)*8,250-Math.cos(a)*8]:null;
    throwDart(c,pt);
  });
  document.getElementById("dClose").onclick=function(){if(rec){try{rec.abort();}catch(e){}}dartOpen=false;renderDart();};
  document.getElementById("dUndo").onclick=undoDart;

  /* Statistik */
  function gstat(id){game.gs=game.gs||{};return game.gs[id]=game.gs[id]||{seg:{},turns:0,max:0,c180:0,c140:0,c100:0,busts:0,hiCO:0};}
  function turnEnd(gs,sum){gs.turns++;if(sum>gs.max)gs.max=sum;if(sum===180)gs.c180++;else if(sum>=140)gs.c140++;else if(sum>=100)gs.c100++;}
  function mergeStats(p,id,won){
    var gs=game.gs&&game.gs[id],dn=game.darts[id]||0;
    var s=p.st=p.st||{g:0,darts:0,pts:0,turns:0,max:0,c180:0,c140:0,c100:0,busts:0,hiCO:0,seg:{},best:{}};
    s.g++;s.darts+=dn;var fx9=game.fx||{};s.f9p=(s.f9p||0)+((fx9.f9p&&fx9.f9p[id])||0);s.f9d=(s.f9d||0)+((fx9.f9d&&fx9.f9d[id])||0);["sp","sd","fd","fl","sn","sl"].forEach(function(k){s[k]=(s[k]||0)+((fx9[k]&&fx9[k][id])||0);});s.pts+=(game.ptsAcc&&game.ptsAcc[id]!=null)?game.ptsAcc[id]:game.start-game.rem[id];
    var ldf=(game.fx&&game.fx.ldef&&game.fx.ldef[id])||0;
    if(game.legs>1&&!game.training&&game.ids.length>1&&ldf>=2){s.cmb=(s.cmb||0)+1;if(won)s.cmw=(s.cmw||0)+1;}
    if(gs){
      s.turns+=gs.turns;if(!game.training){s.mtr=(s.mtr||0)+gs.turns;s.mbu=(s.mbu||0)+gs.busts;}s.legs=(s.legs||0)+(gs.legs||0);s.dl=(s.dl||0)+(gs.dl||0);s.dlw=(s.dlw||0)+(gs.dlw||0);s.tbp=(s.tbp||0)+(gs.tbp||0);s.tbw=(s.tbw||0)+(gs.tbw||0);s.br=(s.br||0)+(gs.brHit||0);s.bra=(s.bra||0)+(gs.brAtt||0);s.max=Math.max(s.max,gs.max);s.c180+=gs.c180;s.c140+=gs.c140;s.c100+=gs.c100;s.busts+=gs.busts;s.hiCO=Math.max(s.hiCO,gs.hiCO);
      for(var k in gs.seg)s.seg[k]=(s.seg[k]||0)+gs.seg[k];
    }
    if(gs&&gs.bl&&game.dout){var key=String(game.start);if(!s.best[key]||gs.bl<s.best[key])s.best[key]=gs.bl;}
  }
  var statsOpen=false,statSel=null;
  function sNum(v){return Math.round(v).toLocaleString("de-DE");}
  function pct(a,b){return b?fmt(a/b*100)+" %":"–";}
  function segTotals(seg){
    var t={s:0,d:0,t:0,b25:0,b50:0,m:0,all:0};
    for(var k in seg){var v=seg[k],c=k.charAt(0);t.all+=v;
      if(k==="M")t.m+=v;else if(k==="B25")t.b25+=v;else if(k==="B50")t.b50+=v;else if(c==="S")t.s+=v;else if(c==="D")t.d+=v;else if(c==="T")t.t+=v;}
    return t;
  }
  function segName(k){return k==="B25"?"Bull 25":k==="B50"?"Bullseye":k.charAt(0)==="S"?"Single "+k.slice(1):(k.charAt(0)==="D"?"Double ":"Triple ")+k.slice(1);}
  function heatSvg(seg,col){
    var max=0;for(var k in seg)if(k!=="M"&&seg[k]>max)max=seg[k];
    function fl(code){var v=seg[code]||0,a=(v&&max)?Math.round((.12+.88*Math.sqrt(v/max))*100):0;return 'style="fill:color-mix(in srgb,'+col+' '+a+'%,var(--surface))"';}
    var s='<svg class="heat" viewBox="0 0 500 500" role="img" aria-label="Trefferbild"><circle cx="250" cy="250" r="250" style="fill:var(--bg);stroke:none"/>';
    ORDER.forEach(function(n,i){
      var c=i*18,a1=(c-9)*Math.PI/180,a2=(c+9)*Math.PI/180;
      s+='<path '+fl("S"+n)+' d="'+sector(40,86,a1,a2)+'"/><path '+fl("T"+n)+' d="'+sector(86,130,a1,a2)+'"/><path '+fl("S"+n)+' d="'+sector(130,176,a1,a2)+'"/><path '+fl("D"+n)+' d="'+sector(176,216,a1,a2)+'"/>';
      var t=pol(234,c*Math.PI/180);
      s+='<text class="bn" x="'+t[0].toFixed(1)+'" y="'+t[1].toFixed(1)+'">'+n+'</text>';
    });
    return s+'<circle cx="250" cy="250" r="40" '+fl("B25")+'/><circle cx="250" cy="250" r="18" '+fl("B50")+'/></svg>';
  }
  function tile(label,val,sub,hi){return '<div class="tile'+(hi?' hi':'')+'"><small>'+label+'</small><b>'+val+'</b>'+(sub?'<i>'+sub+'</i>':'')+'</div>';}
  /* ===== Player-Card (OVR 1-99) ===== */
  var FLAGS=[["de","Deutschland","🇩🇪"],["it","Italien","🇮🇹"],["es","Spanien","🇪🇸"],["tr","Türkei","🇹🇷"],["en","England","🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}"],["nl","Niederlande","🇳🇱"],["wl","Wales","🏴\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}"],["sc","Schottland","🏴\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}"],["be","Belgien","🇧🇪"]];
  function flagOf(p){var f=p&&p.flag?FLAGS.filter(function(x){return x[0]===p.flag;})[0]:null;return f||null;}
  function flagHtml(p){var f=flagOf(p);return f?' <span class="flg" title="'+f[1]+'">'+f[2]+'</span>':'';}
  var PC_MIN=300;
  function pcQual(r){var d=r.darts||0,g=r.g||0,k=d>=3000&&g>=30?3:(d>=1000&&g>=10?2:1);return {k:k,l:["","Geringe Datenbasis","Solide Datenbasis","Hohe Datenbasis"][k],cls:["","low","mid","high"][k]};}
  var PC_CAT_MAX=94,PC_OVR_MAX=92;
  var PC_T={
    avg:[[15,1],[30,14],[45,36],[60,56],[75,70],[85,78],[95,84],[100,88],[105,91],[110,94]],
    f9:[[20,1],[40,14],[55,36],[70,56],[85,72],[100,82],[110,87],[120,91],[130,94]],
    hi:[[0,1],[.05,22],[.15,45],[.3,68],[.45,82],[.55,88],[.65,92],[.75,94]],
    h14:[[0,1],[.01,18],[.03,40],[.06,60],[.10,78],[.15,90],[.20,94]],
    lo:[[5,94],[15,84],[30,62],[45,38],[60,15],[80,1]],
    cm:[[0,1],[10,28],[20,52],[33,72],[50,88],[70,94]],
    dq:[[3,1],[10,18],[20,42],[30,64],[40,82],[45,88],[50,92],[55,94]],
    fd:[[3.5,94],[4.5,92],[6,86],[8,74],[11,52],[16,28],[24,1]],
    hc:[[0,1],[40,15],[80,45],[120,75],[160,92],[170,94]],
    bu:[[0,1],[.01,33],[.025,62],[.05,90],[.07,94]],
    cv:[[.05,94],[.10,80],[.18,56],[.30,28],[.5,1]],
    ms:[[2,94],[6,84],[12,60],[25,25],[40,1]],
    br:[[0,1],[15,28],[30,52],[45,76],[60,90],[75,94]],
    wr:[[0,1],[25,25],[50,55],[75,82],[100,94]],
    bs:[[1,94],[4,84],[8,64],[15,35],[30,1]]
  };
  var PC_CATS=[["SCR","Scoring"],["CHK","Checkout"],["CON","Konstanz"],["CLT","Clutch"],["MNT","Mental"]];
  var PC_ARCH={SCR:"The Scorer",CHK:"The Finisher",CON:"The Machine",CLT:"The Clutch Player",MNT:"The Comeback King"};
  function pcV(x,t){
    if(x==null||!isFinite(x))return null;
    var l=t.length-1;if(x<=t[0][0])return t[0][1];if(x>=t[l][0])return t[l][1];
    for(var i=1;i<=l;i++)if(x<=t[i][0]){var q=t[i-1],r=t[i];return q[1]+(r[1]-q[1])*(x-q[0])/(r[0]-q[0]);}
    return null;
  }
  function pcW(list){var w=0,s=0;list.forEach(function(q){if(q[0]!=null){s+=q[0]*q[1];w+=q[1];}});return w?s/w:null;}
  function pcR(v,m){return v==null?null:Math.max(1,Math.min(m||PC_CAT_MAX,Math.round(v)));}
  /* Spielertypen: nur bei sehr guten Werten. Typ ab 70, zweiter Typ nur wenn beide >= 80. Allrounder ist exklusiv. */
  var PC_TYPE_OVR=65;
  var PC_TDESC={"The Scorer":"Punktet überdurchschnittlich hoch","The Finisher":"Macht die Legs zuverlässig zu","The Machine":"Konstant auf hohem Niveau","The Clutch Player":"Stark, wenn es drauf ankommt","The Comeback King":"Lässt sich von Rückständen nicht beirren","The Allrounder":"Ausgeglichen in allen Bereichen"};
  function pcArch(c,cm,ovr){
    if(ovr==null||ovr<PC_TYPE_OVR)return "";
    var K=["SCR","CHK","CON","CLT","MNT"],v=K.filter(function(k){return c[k]!=null;});
    if(v.length===5){var vals=v.map(function(k){return c[k];}),mx=Math.max.apply(null,vals),mn=Math.min.apply(null,vals);if(mx-mn<=5&&mn>=55)return "The Allrounder";}
    var cand=v.filter(function(k){return c[k]>=70&&(k!=="MNT"||cm);}).sort(function(x,y){return c[y]-c[x];});
    if(!cand.length)return "";
    var arch=PC_ARCH[cand[0]];
    if(cand.length>1&&c[cand[0]]>=80&&c[cand[1]]>=80)arch+=" + "+PC_ARCH[cand[1]];
    return arch;
  }
  /* Gimmick: Fantasiewerte von Profis (ohne SPD) */
  var PC_PROS=[
    {id:"pro:taylor",name:"Phil Taylor",flag:"en",tier:"diamond",color:"#e5484d",ovr:92,c:{SCR:90,CHK:91,CON:93,CLT:93,MNT:94},arch:"The Machine + The Clutch Player"},
    {id:"pro:littler",name:"Luke Littler",flag:"en",color:"#3b82f6",ovr:88,c:{SCR:90,CHK:85,CON:87,CLT:88,MNT:86},arch:"The Scorer + The Clutch Player"},
    {id:"pro:mvg",name:"Michael van Gerwen",flag:"nl",color:"#f97316",ovr:87,c:{SCR:89,CHK:83,CON:84,CLT:86,MNT:85}},
    {id:"pro:humphries",name:"Luke Humphries",flag:"en",color:"#8b5cf6",ovr:85,c:{SCR:85,CHK:85,CON:87,CLT:84,MNT:86}},
    {id:"pro:price",name:"Gerwyn Price",flag:"wl",color:"#14b8a6",ovr:84,c:{SCR:83,CHK:86,CON:82,CLT:87,MNT:88}},
    {id:"pro:vanveen",name:"Gian van Veen",flag:"nl",color:"#eab308",ovr:83,c:{SCR:85,CHK:82,CON:83,CLT:81,MNT:82}}
  ];
  function proOf(id){var q=PC_PROS.filter(function(x){return x.id===id;})[0];return q?{p:{name:q.name,color:q.color,flag:q.flag},r:{ovr:q.ovr,tier:q.tier,c:q.c,arch:q.arch||pcArch(q.c,true,q.ovr),foot:"Fantasiewerte · nicht echt"}}:null;}
  /* Performance Trend: wird beim Tageswechsel (5 Uhr) einmal berechnet und berücksichtigt alle Spiele bis zum Vortag. */
  function dayStart(){var d=new Date(Date.now()-5*3600*1000);d.setHours(0,0,0,0);return d.getTime()+5*3600*1000;}
  function trendCalc(p,cut){
    var hs=histOf(p).filter(function(g){return g.dn>=9&&(cut==null||g.t<cut);});
    if(hs.length<6)return null;
    var gAv=hs.map(function(g){return g.pts/g.dn*3;});
    var w=Math.min(10,Math.floor(gAv.length/2)),mean=function(l){return l.reduce(function(x,y){return x+y;},0)/l.length;},lastA=mean(gAv.slice(-w)),prevA=mean(gAv.slice(-2*w,-w)),rel=prevA?(lastA-prevA)/prevA:0;
    return {dir:rel>=.03?1:rel<=-.03?-1:0,d:lastA-prevA,w:w,l:lastA,p:prevA,rel:rel,u:hs[hs.length-1].t};
  }
  function trendGet(p){var dk=dayKey();if(!p.trend||p.trend.day!==dk||p.trend.v===undefined)p.trend={day:dk,v:trendCalc(p,dayStart())};return p.trend.v;}
  /* Datenglättung: Wenige Daten ziehen einen Teilwert zum Anker bzw. Erwartungswert, viele Daten setzen sich durch. */
  /* Augenhöhe (nur Clutch): Es zählen nur Spiele, in denen alle Spieler höchstens PC_FAIR Punkte auseinanderliegen; bis PC_FADE blendet das Gewicht linear aus. Mental zählt alle Matches ohne Augenhöhe-Filter. Clutch zählt zusätzlich nur knappe Legs (Verlierer im Finish-Bereich seines Rangs). */
  var PC_FAIR=8,PC_FADE=12,PC_SL=45,PC_SM=35;
  /* Mental: Die Erwartung kommt aus dem OVR-Abstand (Bradley-Terry). PC_SL = Skala für die Leg-Siegchance, PC_SM = Skala für die Match-Siegchance. Kleinere Skala = Abstand wirkt stärker. */
  function pcSm(v,n,k,a){return v==null?a:(v*n+a*k)/(n+k);}
  function pcRel(obs,exp,n,k,t){if(!(n>0)||obs==null)return 0;var r=(obs*n+exp*k)/(n+k);return pcV(r,t)-pcV(exp,t);}
  function pcFairW(ls){
    if(ls.some(function(x){return x==null;}))return 0;
    var gap=Math.max.apply(null,ls)-Math.min.apply(null,ls);
    return gap<=PC_FAIR?1:gap>=PC_FADE?0:(PC_FADE-gap)/(PC_FADE-PC_FAIR);
  }
  /* Nach einem X01-Spiel: Clutch-Zähler mit Augenhöhe-Gewicht, Mental-Zähler ohne Filter (Gewicht 1) fortschreiben. */
  function fairMerge(ids,winId,gid){
    if(ids.length<2)return;
    var ls=ids.map(function(pid){var q=byId(pid),r=q&&ratingsOf(q);return r?r.base:null;}),w=pcFairW(ls);
    var n=ids.length,eq=ls.some(function(x){return x==null;});
    var bt=function(S){var st=ls.map(function(x){return eq?1:Math.pow(10,x/S);}),sum=st.reduce(function(x,y){return x+y;},0);return st.map(function(x){return x/sum;});};
    var PL=bt(PC_SL),PM=bt(PC_SM);
    ids.forEach(function(pid){
      var q=byId(pid);if(!q||!q.st)return;
      var s=q.st,gs=(game.gs&&game.gs[pid])||{},won=pid===winId?1:0,ldf=(game.fx&&game.fx.ldef&&game.fx.ldef[pid])||0;
      var ix=ids.indexOf(pid),pl=PL[ix],pm=PM[ix];
      var he=q.hist&&q.hist[q.hist.length-1];if(he&&he.g===gid){he.fw=1;he.e=Math.round(pm*1000)/1000;}
      var add=function(k,v,m){s[k]=(s[k]||0)+m*v;};
      var tl=gs.tl?1:0;
      if(w>0){
        add("cg",tl,w);add("cwn",tl*won,w);add("cge",tl/n,w);
        add("cdl",gs.tdl||0,w);add("cdlw",gs.tdlw||0,w);add("cbr",gs.tbH||0,w);add("cbra",gs.tbA||0,w);
      }
      var lp=gs.tbp||0;
      add("ftbp",lp,1);add("ftbw",gs.tbw||0,1);add("ftbe",lp*pl,1);add("ftba",lp,1);
      if(game.legs>1&&ldf>=2){add("fcmb",1,1);add("fcmw",won,1);add("fcme",Math.max(.01,Math.min(.6,.15*Math.pow(pl/.5,2))),1);add("fcma",1,1);}
    });
  }
  function ratingsOf(p){
    var s=p.st;if(!s||!s.darts||s.darts<PC_MIN)return null;
    var t=segTotals(s.seg),all=t.all||1,tr=s.turns||0;
    var avg=s.pts/s.darts*3,f9=s.f9d?s.f9p/s.f9d*3:null,hi=tr?(s.c100+s.c140+s.c180)/tr:null,h14=tr?(s.c140+s.c180)/tr:null,lo=(s.sn||0)>0?s.sl/s.sn*100:null;
    var dq=(p.dAtt||0)>0?(p.dHit||0)/p.dAtt*100:null,bull=(t.b50+t.b25*.5)/all,miss=t.m/all*100,hc=s.hiCO>0?s.hiCO:null;
    var hs=histOf(p),ga=hs.slice(-20).filter(function(g){return g.dn>=9;}).map(function(g){return g.pts/g.dn*3;}),cv=null;
    if(ga.length>=2){var m=ga.reduce(function(x,y){return x+y;},0)/ga.length,v=ga.reduce(function(x,y){return x+(y-m)*(y-m);},0)/ga.length;cv=m?Math.sqrt(v)/m:null;}
    /* Kernwerte (unabhängig von Siegen und Gegnern). Anker = Rating aus dem Ø. */
    var A=pcV(avg,PC_T.avg);
    var scr=pcW([[A,.45],[pcSm(pcV(f9,PC_T.f9),s.f9d||0,27,A),.15],[pcSm(pcV(hi,PC_T.hi),tr,20,A),.25],[pcSm(pcV(h14,PC_T.h14),tr,40,A),.15]]);
    var chk=pcW([[pcSm(pcV(dq,PC_T.dq),p.dAtt||0,10,A),.65],[pcSm(pcV(hc,PC_T.hc),s.legs||0,4,A),.2],[pcSm(pcV(bull,PC_T.bu),all,60,A),.15]]);
    var con=pcW([[pcSm(pcV(cv,PC_T.cv),ga.length,6,A),.4],[pcSm(pcV(miss,PC_T.ms),all,60,A),.3],[pcSm(pcV(lo,PC_T.lo),s.sn||0,15,A),.3]]);
    var B=(.3*scr+.25*chk+.15*con)/.7;
    /* Clutch (nur Augenhöhe) und Mental (alle Matches): Basis + Über-/Unterleistung gegenüber dem Erwartungswert. */
    var fg=s.cg||0,winObs=fg>0?(s.cwn||0)/fg*100:null,winExp=fg>0?(s.cge||0)/fg*100:50;
    var dec=(s.cdl||0)>0?s.cdlw/s.cdl*100:null,brk=(s.cbra||0)>0?s.cbr/s.cbra*100:null,cb=(s.ftbp||0)>0?s.ftbw/s.ftbp*100:null,cmq=(s.fcmb||0)>0?s.fcmw/s.fcmb*100:null;
    var an=0,aw=0,ae=0;
    for(var i=1;i<hs.length;i++){var h0=hs[i-1],h1=hs[i],wt=Math.min(h0.fw||0,h1.fw||0);if(!h0.w&&wt>0){an+=wt;ae+=wt*(h1.e||.5);if(h1.w)aw+=wt;}}
    var bnc=an>0?aw/an*100:null,bncE=an>0?ae/an*100:50;
    /* Erwartungswerte aus dem OVR-Abstand; ältere Spiele ohne Erwartung gelten als gleich stark (50 % bzw. 15 %). */
    var cbE=(s.ftbp||0)>0?((s.ftbe||0)+.5*Math.max(0,s.ftbp-(s.ftba||0)))/s.ftbp*100:50;
    var cmE=(s.fcmb||0)>0?((s.fcme||0)+.15*Math.max(0,s.fcmb-(s.fcma||0)))/s.fcmb*100:15;
    var bust=(s.mtr||0)>0?s.mbu/s.mtr*100:null;
    var clt=B+.3*pcRel(brk,45,s.cbra||0,6,PC_T.br)+.4*pcRel(dec,50,s.cdl||0,4,PC_T.wr)+.3*pcRel(winObs,winExp,fg,8,PC_T.wr);
    var mnt=pcW([[pcSm(pcV(bust,PC_T.bs),s.mtr||0,20,B),.3],[B+pcRel(bnc,bncE,an,6,PC_T.wr),.2],[B+pcRel(cb,cbE,s.ftbp||0,6,PC_T.br),.25],[B+pcRel(cmq,cmE,s.fcmb||0,5,PC_T.cm),.25]]);
    var c={SCR:pcR(scr),CHK:pcR(chk),CON:pcR(con),CLT:pcR(clt),MNT:pcR(mnt)};
    var tnd=trendGet(p);
    var km={tr:tnd};
    var ovr=pcR(pcW([[c.SCR,.3],[c.CHK,.25],[c.CON,.15],[c.CLT,.15],[c.MNT,.15]]),PC_OVR_MAX);
    var arch=pcArch(c,(s.fcmb||0)>=3,ovr);
    var P=function(x,d){return x==null?"–":fmt(x)+(d||"");},W=function(n,x){return n>=1&&x!=null?fmt(x)+" %":"–";};
    var rows={
      SCR:[["Ø pro 3 Darts",fmt(avg)],["Erste 9 Ø",f9!=null?fmt(f9):"–"],["100+-Runden",hi!=null?fmt(hi*100)+" %":"–"],["140+-Runden",h14!=null?fmt(h14*100)+" %":"–"]],
      CHK:[["Double-Quote",P(dq," %")],["High Finish",hc||"–"],["Bull-Quote",fmt(bull*100)+" %"]],
      CON:[["Streuung Spiel-Ø",cv!=null?fmt(cv*100)+" %":"–"],["Daneben",fmt(miss)+" %"],["Runden unter 40",P(lo," %")]],
      CLT:[["Entscheidungsleg-Winrate",W(s.cdl||0,dec)],["Break-Quote",W(s.cbra||0,brk)],["Winrate knappe Spiele",W(fg,winObs)]],
      MNT:[["Bust-Quote",P(bust," %")],["Sieg nach Niederlage",W(an,bnc)],["Legs nach Rückstand",W(s.ftbp||0,cb)],["Comeback-Quote",W(s.fcmb||0,cmq)]]
    };
    return {c:c,ovr:ovr,arch:arch,base:B,darts:s.darts,g:s.g,rows:rows,km:km,s:s};
  }
  var pcuQ=[];
  document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("[data-pcinfo]");if(b){var d=document.getElementById("pcInfoDlg");if(d&&!d.open)d.showModal();}});
  var pcwT=[],pcwRaf=0;
  function pcwClear(){pcwT.forEach(clearTimeout);pcwT=[];if(pcwRaf){cancelAnimationFrame(pcwRaf);pcwRaf=0;}}
  /* Walkout: Rang, Land und Typ, Name, dann die Karte mit Blitz. Je höher der Rang, desto länger und größer die Inszenierung. Tippen überspringt. */
  function pcuNext(){
    var d=document.getElementById("pcuDlg");if(!d||d.open||!pcuQ.length)return;
    var id=pcuQ.shift(),p=byId(id),r=p&&ratingsOf(p);if(!r){pcuNext();return;}
    var tier=pcTier(r.ovr,r.tier),lv={bronze:0,silver:1,gold:2,elite:3,diamond:4}[tier]||0,f=flagOf(p);
    var TC={bronze:"#c98a5a",silver:"#aab4c3",gold:"#f4b73f",elite:"#ffd86b",diamond:"#8fe9ff"}[tier];
    var TN={bronze:"Bronze",silver:"Silber",gold:"Gold",elite:"Elite",diamond:"Diamond"}[tier];
    var TIMES=[[.2,.9,1.4,2.0,3.3],[.2,.9,1.4,2.1,3.4],[.3,1.2,1.9,2.8,4.4],[.3,1.4,2.2,3.3,5.0],[.3,1.5,2.4,3.6,5.4]][lv];
    var np=[0,8,16,26,40][lv],parts="";
    for(var i=0;i<np;i++){var an=Math.random()*6.2832,di=110+Math.random()*230;parts+='<s style="--x:'+Math.round(Math.cos(an)*di)+'px;--y:'+Math.round(Math.sin(an)*di)+'px;--d:'+(.9+Math.random()*.9).toFixed(2)+'s;--z:'+(3+Math.random()*5).toFixed(1)+'px"></s>';}
    d.style.setProperty("--tc",TC);
    d.innerHTML='<div class="pcu pcw lv'+lv+'" style="--tc:'+TC+'"><div class="pcw-bg"></div><i class="pcw-rays"></i><i class="pcw-ring"></i><i class="pcw-ring r2"></i><div class="pcw-parts">'+parts+'</div>'+
      '<div class="pcw-intro"><div class="pcw-tier">'+TN+'</div><div class="pcw-line">'+(f?f[2]+' '+esc(f[1]):'')+'</div><div class="pcw-line a">'+esc(r.arch||'')+'</div><div class="pcw-name">'+esc(p.name)+'</div></div>'+
      '<div class="pcw-head">Player Card freigeschaltet</div>'+
      '<div class="pcw-card"><div class="pcw-in">'+pcCardHtml(p,r)+'<i class="pcw-shine"></i></div></div>'+
      '<div class="dact pcw-act"><button class="btn win" data-pcu="go" data-id="'+id+'">Zur Player Card</button><button class="btn ghost" data-pcu="close">Schließen</button></div>'+
      '<div class="pcw-hint">Tippen zum Überspringen</div><i class="pcw-flash"></i></div>';
    var w=d.querySelector(".pcw"),ob=d.querySelector(".pcw-card .pc-ovr b"),done=0;
    if(ob)ob.textContent="0";
    function go(n){
      for(var k=1;k<=n;k++)w.classList.add("s"+k);
      if(n>=4&&!done){
        done=1;
        if(ob){
          if(w.classList.contains("skip"))ob.textContent=r.ovr;
          else{var t0=performance.now();(function fr(t){var q=Math.min(1,(t-t0)/900);ob.textContent=Math.round(r.ovr*(1-Math.pow(1-q,3)));if(q<1)pcwRaf=requestAnimationFrame(fr);else pcwRaf=0;})(t0);}
        }
        if(lv>=2&&!w.classList.contains("skip")){w.classList.add("shake");try{if(navigator.vibrate)navigator.vibrate(lv>=3?[40,30,80]:[40]);}catch(e){}}
      }
    }
    w.addEventListener("click",function(e){
      if(e.target.closest("[data-pcu]")||w.classList.contains("s5"))return;
      pcwClear();w.classList.add("skip");go(5);
    });
    d.showModal();
    if(window.matchMedia&&matchMedia("(prefers-reduced-motion:reduce)").matches){w.classList.add("skip");go(5);return;}
    TIMES.forEach(function(t,i){pcwT.push(setTimeout(function(){go(i+1);},t*1000));});
  }
  (function(){
    var d=document.getElementById("pcuDlg");if(!d)return;
    d.addEventListener("click",function(e){
      var b=e.target.closest("[data-pcu]");if(!b)return;
      if(b.dataset.pcu==="go"){
        pcuQ=[];d.close();sumOpen=false;renderSummary();statsOpen=true;statSel=b.dataset.id;statTab="card";pcSub="vals";
        document.body.style.overflow="hidden";renderStats();document.getElementById("stats").scrollTop=0;
      }else d.close();
    });
    d.addEventListener("close",function(){pcwClear();setTimeout(pcuNext,150);});
  })();
  function dlHtml(d){return d==null?'':(d>0?'<em class="dl up">+'+d+'</em>':d<0?'<em class="dl dn">−'+Math.abs(d)+'</em>':'<em class="dl eq">±0</em>');}
  function pcCardHtml(p,r,D){
    D=D||{};
    var tier=pcTier(r.ovr,r.tier),col=colorOf(p);
    var st=PC_CATS.map(function(q){var v=r.c[q[0]];return '<div class="pcs"><b>'+(v==null?"–":v)+'</b>'+dlHtml(D.c&&D.c[q[0]])+'<span>'+q[0]+'</span><i><u style="width:'+(v||0)+'%"></u></i></div>';}).join("");
    return '<div class="pcard t-'+tier+'" style="--pc:'+col+'"><div class="pc-top"><div class="pc-ovr"><b>'+r.ovr+'</b><span>OVR</span>'+dlHtml(D.o)+'</div><div class="pc-id"><div class="pc-name">'+esc(p.name)+flagHtml(p)+'</div>'+(r.arch?'<div class="pc-arch">'+esc(r.arch)+'</div>':'')+'</div><i class="dot2"></i></div><div class="pc-stats">'+st+'</div><div class="pc-foot">'+(r.foot||(sNum(r.darts)+' Darts in '+r.g+(r.g===1?' Spiel':' Spielen')))+'</div></div>';
  }
  document.addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("[data-trend]");if(!b)return;
    var p=byId(statSel),r=p&&ratingsOf(p),t=r&&r.km&&r.km.tr,d=document.getElementById("trendDlg");if(!t||!d)return;
    var sg=function(x){return (x>0?"+":x<0?"−":"±")+fmt(Math.abs(x));},cls=t.dir>0?"up":t.dir<0?"down":"flat",
      head=t.dir>0?"Du wirst besser":t.dir<0?"Du lässt nach":"Du bleibst stabil",
      txt=t.dir>0?"Dein Spiel-Ø liegt aktuell klar über dem davor.":t.dir<0?"Dein Spiel-Ø liegt aktuell klar unter dem davor.":"Dein Spiel-Ø hat sich kaum verändert.",
      ar=t.dir>0?"↗":t.dir<0?"↘":"→";
    var ts=t.u?new Date(t.u).toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"}):"";
    d.innerHTML='<h2>Performance Trend</h2><div class="trh '+cls+'"><span class="tra">'+ar+'</span><div><b>'+head+'</b><span>'+txt+'</span></div></div>'+
      '<div class="trn"><div><small>Letzte '+t.w+' Spiele</small><b>Ø '+fmt(t.l)+'</b></div><div><small>Davor '+t.w+' Spiele</small><b>Ø '+fmt(t.p)+'</b></div><div><small>Veränderung</small><b>'+sg(t.d)+' ('+sg(t.rel*100)+' %)</b></div></div>'+
      '<ul class="trl"><li><b>↗</b> Verbesserung um mindestens 3 %</li><li><b>↘</b> Verschlechterung um mindestens 3 %</li><li><b>–</b> Kein Pfeil: Veränderung unter 3 %, dein Niveau ist stabil</li></ul>'+
      '<p class="hint">Verglichen werden deine Spiel-Durchschnitte (Ø pro 3 Darts). Der Trend zählt nur Matches, kein Training, und braucht mindestens 6 Spiele. Er wird einmal pro Tag berechnet und berücksichtigt alle Spiele bis zum Vortag'+(ts?' (letztes Spiel: '+ts+'.)':'')+'. Heutige Spiele fließen erst morgen ein. Er fließt nicht in den OVR ein, sondern zeigt nur die Entwicklung.</p>'+
      '<div class="dact"><button class="btn ghost" onclick="this.closest(\'dialog\').close()">Schließen</button></div>';
    if(!d.open)d.showModal();
  });
  function pcTrendHtml(r){
    var t=r.km&&r.km.tr;if(!t||t.dir===0)return "";
    var sg=function(x){return (x>0?"+":x<0?"−":"±")+fmt(Math.abs(x));},cls=t.dir>0?"up":t.dir<0?"down":"flat",
      ln=t.dir>0?'<path d="M7 17 L17 7 M10 7 H17 V14"/>':t.dir<0?'<path d="M7 7 L17 17 M10 17 H17 V10"/>':'<path d="M6 12 H18 M14 8 L18 12 L14 16"/>';
    return '<button type="button" class="pch-tr '+cls+'" data-trend="1" title="Performance Trend: tippen für Erklärung" aria-label="Performance Trend '+(t.dir>0?"steigend":t.dir<0?"fallend":"stabil")+', tippen für Erklärung"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">'+ln+'</svg></button>';
  }
  function pcHeroHtml(p,r){
    var tier=pcTier(r.ovr),tn={bronze:"Bronze",silver:"Silber",gold:"Gold",elite:"Elite",diamond:"Diamond"}[tier];
    return '<section class="pch t-'+tier+'" style="--pc:'+colorOf(p)+'">'+pcTrendHtml(r)+'<button type="button" class="pch-info" data-pcinfo="1" aria-label="Erklärung zur Player Card" title="Erklärung">?</button>'+
      '<div class="pch-ovr"><b>'+r.ovr+'</b><span>OVR</span></div>'+
      '<div class="pch-id"><div class="pch-tier">'+tn+'-Card</div><div class="pch-name"><i class="dot2"></i>'+esc(p.name)+'<button type="button" class="pch-flag'+(flagOf(p)?'':' empty')+'" data-sx="flag" title="'+(flagOf(p)?flagOf(p)[1]+' · ändern':'Nationalflagge wählen')+'" aria-label="Nationalflagge wählen">'+(flagOf(p)?flagOf(p)[2]:'+')+'</button></div>'+(r.arch?'<div class="pch-arch">'+esc(r.arch)+'</div>':'')+''+(function(){var q=pcQual(r);return '<div class="pch-q q-'+q.cls+'" title="'+sNum(r.darts)+' Darts in '+r.g+(r.g===1?' Spiel':' Spielen')+'"><i></i><i></i><i></i><span>'+q.l+'</span></div>';})()+'</div>'+
      '<div class="pch-meta"><b>'+sNum(r.darts)+'</b><span>Darts</span><b>'+r.g+'</b><span>'+(r.g===1?'Spiel':'Spiele')+'</span></div></section>';
  }
  var pcSub="vals",pcLines={OVR:1},pcSet=null;
  var PC_LC={OVR:"#f4b73f",SCR:"#4cc9f0",CHK:"#ff6a3d",CON:"#9b8cff",CLT:"#30a46c",MNT:"#e5484d"};
  function pushPch(q,r){q.pch=q.pch||[];q.pch.push({t:Date.now(),o:r.ovr,c:r.c,d:r.darts});if(q.pch.length>300)q.pch.shift();}
  function cardTabHtml(p){
    var r=ratingsOf(p),dn=(p.st&&p.st.darts)||0;
    if(!r)return '<div class="pclock"><div class="pclock-i">🔒</div><b>Player Card ab '+PC_MIN+' Darts</b><p>Noch '+(PC_MIN-dn)+' Darts bis zur Freischaltung (X01 und Training zählen).</p><div class="pclock-bar"><i style="width:'+Math.min(100,dn/PC_MIN*100)+'%"></i></div></div>';
    var body=pcSub==="dev"?pcDevHtml(p,r):pcSub==="cmp"?pcCmpHtml(p,r):pcSub==="pro"?pcProsHtml():pcValsHtml(p,r);
    return '<div class="pcsubs">'+segHtml([["vals","Werte"],["dev","Entwicklung"],["cmp","Vergleich"],["pro","Profis"]],pcSub,"pcsub")+'</div>'+body;
  }
  function pcValsHtml(p,r){
    var top=PC_CATS.slice().sort(function(x,y){return (r.c[y[0]]||0)-(r.c[x[0]]||0);})[0][0];
    var cols=PC_CATS.map(function(q){
      var v=r.c[q[0]];
      return '<div class="pccol'+(q[0]===top?' best':'')+'"><div class="pcc-h"><span class="pcc-code">'+q[0]+'</span><span class="pcc-name">'+q[1]+'</span><b class="pcc-v">'+(v==null?"–":v)+'</b><i class="pcc-bar"><u style="width:'+(v||0)+'%"></u></i></div>'+
        r.rows[q[0]].map(function(x){return '<div class="pcc-r"><span>'+x[0]+'</span><b>'+x[1]+'</b></div>';}).join("")+'</div>';
    }).join("");
    return pcHeroHtml(p,r)+'<div class="pccols">'+cols+'</div><p class="note2">Clutch zählt nur Spiele gegen ähnlich starke Gegner (±8 OVR), Mental zählt alle Matches und vergleicht dich mit der Erwartung aus dem OVR-Abstand zu deinen Gegnern. Beide sind als Plus oder Minus zu deinem Grundniveau gerechnet. Clutch zählt nur knappe Legs, in denen der Verlierer im Finish-Bereich seines Rangs war (Bronze bis 40, Silber bis 80, Gold bis 120, Elite und Diamond bis 170). Je mehr Daten, desto genauer.</p>';
  }
  function pcDevHtml(p,r){
    var pts=(p.pch||[]).slice(-40),n=pts.length,keys=["OVR"].concat(PC_CATS.map(function(q){return q[0];}));
    var chips=keys.map(function(k){return '<button type="button" class="chip'+(pcLines[k]?' on':'')+'" style="--pc:'+PC_LC[k]+'" data-pcline="'+k+'" aria-pressed="'+(!!pcLines[k])+'"><i class="cd"></i>'+k+'</button>';}).join("");
    if(!n)return '<section class="pcpanel"><h3 class="pctitle">Entwicklung</h3><p class="hint">Der Verlauf deiner Werte baut sich ab dem nächsten Spiel auf. Nach jedem X01-Spiel oder Training wird ein Messpunkt gespeichert.</p></section>';
    var on=keys.filter(function(k){return pcLines[k];}),val=function(k,pt){return k==="OVR"?pt.o:(pt.c||{})[k];};
    var W=720,H=320,L=42,Rm=22,T=18,B=36,vs=[];
    on.forEach(function(k){pts.forEach(function(pt){var v=val(k,pt);if(v!=null)vs.push(v);});});
    if(!vs.length)vs=[40,80];
    var mn=Math.min.apply(null,vs),mx=Math.max.apply(null,vs),y0=Math.max(0,Math.floor((mn-5)/10)*10),y1=Math.min(100,Math.ceil((mx+5)/10)*10);
    if(y1-y0<20){y1=Math.min(100,y0+20);y0=Math.max(0,y1-20);}
    var X=function(i){return n===1?L+(W-L-Rm)/2:L+i*(W-L-Rm)/(n-1);},Y=function(v){return T+(1-(v-y0)/(y1-y0))*(H-T-B);};
    var step=(y1-y0)>50?20:10,g='',lines='';
    for(var v=y0;v<=y1;v+=step)g+='<line x1="'+L+'" x2="'+(W-Rm)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text x="'+(L-8)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+v+'</text>';
    var fd=function(t){return new Date(t).toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});},tk=n===1?[0]:n===2?[0,1]:[0,Math.floor((n-1)/2),n-1],xt='';
    tk.forEach(function(i){xt+='<text x="'+X(i)+'" y="'+(H-10)+'" text-anchor="'+(i===0&&n>1?'start':i===n-1&&n>1?'end':'middle')+'">'+fd(pts[i].t)+'</text>';});
    on.forEach(function(k){
      var d='',pen=false,dots='',last=null;
      pts.forEach(function(pt,i){var v=val(k,pt);if(v==null){pen=false;return;}d+=(pen?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1)+' ';pen=true;dots+='<circle cx="'+X(i).toFixed(1)+'" cy="'+Y(v).toFixed(1)+'" r="'+(k==="OVR"?4:3)+'"/>';last=[X(i),Y(v),v];});
      lines+='<g class="pcd-s'+(k==="OVR"?' ovr':'')+'" style="--lc:'+PC_LC[k]+'">'+(n>1?'<path d="'+d+'"/>':'')+dots+(last?'<text x="'+Math.min(W-4,last[0]+(n>1?8:0))+'" y="'+(last[1]-9)+'" text-anchor="'+(n>1?'start':'middle')+'">'+last[2]+'</text>':'')+'</g>';
    });
    var first=pts[0],lastp=pts[n-1],dlt=lastp.o-first.o;
    var sum=n>1?'OVR seit '+fd(first.t)+': '+first.o+' → '+lastp.o+' ('+(dlt>0?'+'+dlt:dlt<0?'−'+Math.abs(dlt):'±0')+')':'Erster Messpunkt am '+fd(first.t)+'. Ab dem nächsten Spiel entsteht eine Linie.';
    return '<section class="pcpanel"><h3 class="pctitle">Entwicklung</h3><div class="chips pcd-chips">'+chips+'</div><svg class="pcd" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Verlauf der Player-Card-Werte"><g class="pcd-g">'+g+'</g><g class="pcd-x">'+xt+'</g>'+lines+'</svg><p class="note2">'+sum+'. Ein Punkt entspricht einem Spiel.</p></section>';
  }
  function pcProsHtml(){
    var cards=PC_PROS.map(function(q){var x=proOf(q.id);return '<button type="button" class="pcpro" data-pcpro="'+q.id+'" aria-label="'+esc(q.name)+', OVR '+q.ovr+', im Vergleich anzeigen">'+pcCardHtml(x.p,x.r)+'</button>';}).join("");
    return '<section class="pcpanel"><h3 class="pctitle">Profis</h3><p class="hint">Fantasiewerte, keine echten Messdaten. Tippe auf eine Karte, um dich mit ihr zu vergleichen.</p></section><div class="pcpros">'+cards+'</div>';
  }
  function pcEntity(id,cur){
    var pr=proOf(id);if(pr)return {id:id,name:pr.p.name,color:pr.p.color,ovr:pr.r.ovr,c:pr.r.c,arch:pr.r.arch,pro:true,tier:pcTier(pr.r.ovr,pr.r.tier)};
    var q=byId(id),r=q&&ratingsOf(q);return r?{id:id,name:q.name,color:colorOf(q),ovr:r.ovr,c:r.c,arch:r.arch,tier:pcTier(r.ovr)}:null;
  }
  function pcRadar(es){
    var cx=170,cy=160,R=112,ang=function(i){return (-90+i*72)*Math.PI/180;},pt=function(i,v){return [cx+R*v/100*Math.cos(ang(i)),cy+R*v/100*Math.sin(ang(i))];};
    var rings='',ax='',lb='';
    [25,50,75,100].forEach(function(l){rings+='<polygon points="'+PC_CATS.map(function(q,i){return pt(i,l).map(function(x){return x.toFixed(1);}).join(",");}).join(" ")+'"/>';});
    PC_CATS.forEach(function(q,i){var e=pt(i,100),t=pt(i,118);ax+='<line x1="'+cx+'" y1="'+cy+'" x2="'+e[0].toFixed(1)+'" y2="'+e[1].toFixed(1)+'"/>';lb+='<text x="'+t[0].toFixed(1)+'" y="'+(t[1]+4).toFixed(1)+'" text-anchor="middle">'+q[0]+'</text>';});
    var polys=es.map(function(e){return '<polygon class="rd" style="--cc:'+e.color+'" points="'+PC_CATS.map(function(q,i){return pt(i,e.c[q[0]]||0).map(function(x){return x.toFixed(1);}).join(",");}).join(" ")+'"/>';}).join("");
    return '<svg class="pcrad" viewBox="0 0 340 330" role="img" aria-label="Radar der fünf Werte"><g class="rg">'+rings+ax+'</g><g class="rl">'+lb+'</g>'+polys+es.map(function(e){return PC_CATS.map(function(q,i){var t=pt(i,e.c[q[0]]||0);return '<circle class="rdd" style="--cc:'+e.color+'" cx="'+t[0].toFixed(1)+'" cy="'+t[1].toFixed(1)+'" r="3.6"/>';}).join("");}).join("")+'</svg>';
  }
  function pcCmpHtml(p,r){
    if(pcSet===null){var f=players.filter(function(q){return q.id!==p.id&&ratingsOf(q);})[0];pcSet=[f?f.id:"pro:taylor"];}
    var sel=pcSet.filter(function(x){return x!==p.id;}).slice(0,3),ents=[pcEntity(p.id)].concat(sel.map(function(x){return pcEntity(x);})).filter(Boolean),full=ents.length>=4;
    var chip=function(e,on){return '<button type="button" class="chip'+(on?' on':'')+'" style="--pc:'+e.color+'" data-pcset="'+e.id+'"'+(!on&&full?' disabled':'')+' aria-pressed="'+on+'"><i class="cd"></i>'+esc(e.name)+'</button>';};
    var mates=players.filter(function(q){return q.id!==p.id;}).map(function(q){return pcEntity(q.id)||{id:q.id,name:q.name,color:colorOf(q),locked:1};});
    var chips='<div class="pcm-sel"><span class="pcm-l">Spieler</span><div class="chips">'+(mates.length?mates.map(function(e){return e.locked?'<button type="button" class="chip" disabled title="Player Card ab 300 Darts" style="--pc:'+e.color+'"><i class="cd"></i>'+esc(e.name)+' 🔒</button>':chip(e,sel.indexOf(e.id)>-1);}).join(""):'<span class="hint">Keine weiteren Spieler angelegt.</span>')+'</div></div>'+
      '<div class="pcm-sel"><span class="pcm-l">Profis · Fantasiewerte</span><div class="chips">'+PC_PROS.map(function(q){return chip({id:q.id,name:q.name,color:q.color},sel.indexOf(q.id)>-1);}).join("")+'</div></div>';
    var rows=[["OVR","Overall"]].concat(PC_CATS),mx={};
    rows.forEach(function(q){mx[q[0]]=Math.max.apply(null,ents.map(function(e){return (q[0]==="OVR"?e.ovr:e.c[q[0]])||0;}));});
    var omx=Math.max.apply(null,ents.map(function(e){return e.ovr||0;})),top=ents.filter(function(e){return (e.ovr||0)===omx;}).length===1?ents.map(function(e){return e.ovr||0;}).indexOf(omx):-1;
    var head='<div class="pcm-h0"></div>'+ents.map(function(e,i){return '<div class="pcm-h t-'+e.tier+(i===top?' top':'')+'" style="--cc:'+e.color+'"><b class="pcm-o">'+e.ovr+'</b><span class="pcm-n"><i class="dot2"></i>'+esc(e.name)+'</span><small>'+esc(e.arch||"")+'</small></div>';}).join("");
    var body=rows.map(function(q){
      return '<div class="pcm-rl'+(q[0]==="OVR"?' ov':'')+'">'+q[0]+'<small>'+q[1]+'</small></div>'+ents.map(function(e){var v=q[0]==="OVR"?e.ovr:e.c[q[0]];return '<div class="pcm-c'+(v===mx[q[0]]&&ents.length>1?' best':'')+(q[0]==="OVR"?' ov':'')+'" style="--cc:'+e.color+'"><b>'+(v==null?"–":v)+'</b><i><u style="width:'+(v||0)+'%"></u></i></div>';}).join("");
    }).join("");
    if(ents.length>1){var wins=ents.map(function(){return 0;});PC_CATS.forEach(function(q){var w=[];ents.forEach(function(e,i){if((e.c[q[0]]||0)===mx[q[0]])w.push(i);});if(w.length===1)wins[w[0]]++;});body+='<div class="pcm-rl">WINS<small>Kategorien</small></div>'+ents.map(function(e,i){return '<div class="pcm-c wins"><b>'+wins[i]+'<small> von 5</small></b></div>';}).join("");}
    return '<section class="pcpanel"><h3 class="pctitle">Vergleich</h3>'+chips+(sel.length?'':'<p class="hint" style="margin-top:10px">Wähle Mitspieler oder Profis aus (bis zu drei).</p>')+'</section>'+
      '<div class="pccmpgrid"><section class="pcpanel pcrad-w">'+pcRadar(ents)+'<div class="pcrad-l">'+ents.map(function(e){return '<span style="--cc:'+e.color+'"><i class="dot2"></i>'+esc(e.name)+'</span>';}).join("")+'</div></section>'+
      '<section class="pcpanel"><div class="pcm" style="--n:'+ents.length+'">'+head+body+'</div>'+(ents.some(function(e){return e.pro;})?'<p class="note2">Profi-Werte sind Fantasiewerte, keine echten Messdaten.</p>':'')+'</section></div>';
  }
  function renderStats(popId,hitId){
    var el=document.getElementById("stats"),sx=document.getElementById("sx");
    el.hidden=!statsOpen;if(!statsOpen)return;
    var p=statSel?byId(statSel):null;
    if(!p){
      sx.innerHTML='<div class="shead"><h2>Statistik</h2><button class="icon" data-sx="close">Schließen</button></div>'+
        (players.length?'<p class="hint">Tippe auf einen Spieler, um die Details zu öffnen.</p><div class="plist">'+rowsHtml(popId,hitId)+'</div>':'<div class="empty">Noch keine Spieler angelegt.</div>');
      animateBars(sx);
      return;
    }
    var s=p.st||{g:0,darts:0,pts:0,turns:0,max:0,c180:0,c140:0,c100:0,busts:0,hiCO:0,seg:{},best:{}},t=segTotals(s.seg);
    var multi=players.length>1,
      head='<div class="shead"><div class="pnav">'+(multi?'<button class="icon sq" data-sx="prev" aria-label="Vorheriger Spieler" title="Vorheriger Spieler (←)">‹</button>':'')+'<h2><i class="dot2" style="--pc:'+colorOf(p)+'"></i>'+esc(p.name)+'</h2>'+(multi?'<button class="icon sq" data-sx="next" aria-label="Nächster Spieler" title="Nächster Spieler (→)">›</button>':'')+'</div><div class="tools"><button class="icon" data-sx="back">Spieler</button><button class="icon" data-sx="close">Schließen</button></div></div>';
    var general=tile("Siege / Spiele",(p.wins||0)+" / "+p.games,"Winrate "+fmt(rate(p))+" %",true);
    if(!s.darts){
      sx.innerHTML=head+'<div class="tiles">'+general+'</div><p class="hint" style="margin-top:18px">Noch keine Dart-Daten. Die Statistik füllt sich, sobald ein Darts-Spiel oder Training zu Ende gespielt wurde. Abgebrochene Spiele zählen nicht.</p>';
      return;
    }
    var tiles=tile("Ø pro 3 Darts",fmt(s.pts/s.darts*3),sNum(s.darts)+" Darts in "+s.g+(s.g===1?" Spiel":" Spielen"),true)+
      tile("Ø erste 9 Darts",s.f9d?fmt(s.f9p/s.f9d*3):"–",s.f9d?"Leg-Start, pro 3 Darts":"")+tile("Ø Scoring",s.sd?fmt(s.sp/s.sd*3):"–",s.sd?"Rest über 170, pro 3 Darts":"ab 501, nur neue Spiele")+tile("Finish-Darts",s.fl?fmt(s.fd/s.fl):"–",s.fl?"pro Leg ab Rest ≤ 170 · "+s.fl+(s.fl===1?" Leg":" Legs"):"ab 501, nur neue Spiele")+tile("Höchste Runde",s.max||"–",s.turns?"aus "+sNum(s.turns)+" Runden":"",true)+
      tile("180er",s.c180,"",s.c180>0)+tile("140–179",s.c140,"")+tile("100–139",s.c100,"")+
      tile("High Finish",s.hiCO||"–","",s.hiCO>0)+
      tile("Double-Quote",pct(p.dHit||0,p.dAtt||0),p.dAtt?(p.dHit||0)+" von "+p.dAtt+" Darts auf Double":"",true)+
      tile("Triple 20",sNum(s.seg.T20||0),pct(s.seg.T20||0,t.all)+" aller Darts",true)+
      tile("Triples",sNum(t.t),pct(t.t,t.all))+tile("Doubles",sNum(t.d),pct(t.d,t.all))+
      tile("Bullseye",sNum(t.b50),pct(t.b50,t.all))+tile("Bull 25",sNum(t.b25),pct(t.b25,t.all))+
      tile("Daneben",sNum(t.m),pct(t.m,t.all))+
      tile("Busts",s.busts,s.turns?pct(s.busts,s.turns)+" der Runden":"")+tile("Legs gewonnen",sNum(s.legs||0),"")+(s.bra?tile("Breaks",sNum(s.br||0),pct(s.br||0,s.bra)+" Break-Quote ("+(s.br||0)+" von "+s.bra+" Legs gegen Anwurf)",(s.br||0)>0):"")+general;
    Object.keys(s.best).sort(function(a,b){return a-b;}).forEach(function(k){tiles+=tile("Bestes "+k+"er Leg",s.best[k]+" Darts","mit Double-Out",true);});
    var parts=[["Single",t.s,"var(--muted)"],["Double",t.d,"var(--gold)"],["Triple",t.t,"var(--ember)"],["Bull",t.b25+t.b50,"#30a46c"],["Daneben",t.m,"#4a5262"]];
    var dist='<div class="dist">'+parts.map(function(q){return q[1]?'<i style="width:'+(q[1]/t.all*100)+'%;background:'+q[2]+'"></i>':'';}).join("")+'</div><div class="legend">'+parts.map(function(q){return '<span style="--c:'+q[2]+'">'+q[0]+' '+pct(q[1],t.all)+'</span>';}).join("")+'</div>';
    var tot={};Object.keys(s.seg).forEach(function(k){var c=k.charAt(0);if(c==="S"||c==="D"||c==="T"){var n=parseInt(k.slice(1),10);tot[n]=(tot[n]||0)+s.seg[k];}});
    var scat={},anch={};
    Object.keys(tot).map(Number).sort(function(a,b){return tot[b]-tot[a];}).forEach(function(n){
      var i=ORDER.indexOf(n),nb=[ORDER[(i+19)%20],ORDER[(i+1)%20]].filter(function(m){return anch[m]&&tot[m]>1.25*tot[n];}).sort(function(a,b){return tot[b]-tot[a];});
      if(nb.length)scat[n]=nb[0];else anch[n]=1;
    });
    var ks=Object.keys(s.seg).filter(function(k){if(k==="M")return false;var c=k.charAt(0);return !((c==="S"||c==="D"||c==="T")&&scat[parseInt(k.slice(1),10)]);}).sort(function(a,b){return s.seg[b]-s.seg[a];}).slice(0,6),mx=ks.length?s.seg[ks[0]]:1;
    var sn=Object.keys(scat).map(Number).sort(function(a,b){return tot[b]-tot[a];});
    var top='<div class="top" style="--pc:'+colorOf(p)+'">'+ks.map(function(k){return '<div><span>'+segName(k)+'</span><span class="bar2"><i style="width:'+(s.seg[k]/mx*100)+'%"></i></span><span class="n">'+sNum(s.seg[k])+'</span></div>';}).join("")+'</div>'+
      (sn.length?'<p class="note2">Vermutlich Streutreffer, daher oben nicht gezählt: '+sn.slice(0,4).map(function(n){return n+'er ('+sNum(tot[n])+'×, neben der '+scat[n]+')';}).join(" · ")+'</p>':'');
    var ovHtml='<div class="sgrid"><div><div class="tiles">'+tiles+'</div></div><div><div class="sh3">Trefferbild</div>'+heatSvg(s.seg,colorOf(p))+'<div class="sh3">Verteilung</div>'+dist+'<div class="sh3">Häufigste Trefferfelder</div>'+top+'</div></div>';
    sx.innerHTML=head+'<div class="stabs">'+segHtml([["card","Player Card"],["ov","Übersicht"],["dev","Verlauf"],["ach","Erfolge"]],statTab,"stab")+'</div>'+(statTab==="dev"?devHtml(p):statTab==="ach"?achHtml(p):statTab==="card"?cardTabHtml(p):ovHtml);
  }
  document.getElementById("statBtn").onclick=function(){statsOpen=true;statSel=null;document.body.style.overflow="hidden";renderStats();document.getElementById("stats").scrollTop=0;};
  document.addEventListener("keydown",function(e){
    if(!statsOpen||!statSel||e.target.closest&&e.target.closest("input,textarea,dialog"))return;
    if(e.key==="ArrowLeft"){e.preventDefault();stepStat(-1);}else if(e.key==="ArrowRight"){e.preventDefault();stepStat(1);}
  });
  document.addEventListener("keydown",function(e){
    if(e.key!=="Enter"||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
    var t=e.target;if(t&&t.closest&&t.closest("input,textarea,select,button,a,summary,dialog"))return;
    if(!dartOpen||sumOpen||statsOpen||document.querySelector("dialog[open]"))return;
    var b=document.querySelector("#dBtns [data-next]");if(b){e.preventDefault();b.click();}
  });
  document.getElementById("sx").addEventListener("keydown",function(e){
    if((e.key==="Enter"||e.key===" ")&&e.target.classList&&e.target.classList.contains("row")){e.preventDefault();e.target.click();}
  });
  document.getElementById("pstrip").addEventListener("click",function(e){
    var b=e.target.closest("button");if(!b)return;
    if(b.dataset.padd){openAdd();return;}
    if(b.dataset.pst){statsOpen=true;statSel=b.dataset.pst;statCmp=null;document.body.style.overflow="hidden";renderStats();document.getElementById("stats").scrollTop=0;}
  });
  document.getElementById("sx").addEventListener("click",function(e){
    var ab=e.target.closest("[data-act]");
    if(ab){
      var rw=ab.closest(".row"),pl=rw&&byId(rw.dataset.id);
      if(pl){var ac=ab.dataset.act;if(ac==="color")openColor(pl);else if(ac==="wd")openWd(pl);else if(ac==="del")askDelete(pl);}
      return;
    }
    var b=e.target.closest("[data-sx]");if(!b)return;var v=b.dataset.sx;
    if(v==="close"){statsOpen=false;document.body.style.overflow="";renderStats();}
    else if(v==="back"){statSel=null;renderStats();}
    else if(v==="prev"){stepStat(-1);}
    else if(v==="next"){stepStat(1);}
    else if(v==="flag"){var fp=byId(statSel);if(fp)openFlag(fp);}
    else{statSel=v;statCmp=null;renderStats();document.getElementById("stats").scrollTop=0;}
  });

  /* Display wach halten */
  var wantWake=false,wl=null;
  try{wantWake=localStorage.getItem("sb-wake")==="1";}catch(e){}
  function wakeUI(){
    var on=!!wl,b=document.getElementById("wakeBtn"),d=document.getElementById("dWake");
    b.textContent=on?"Display: an":"Display: aus";b.classList.toggle("on",on);b.setAttribute("aria-pressed",on);
    d.classList.toggle("on",on);d.setAttribute("aria-pressed",on);
  }
  function acquireWake(){
    if(!("wakeLock" in navigator))return Promise.resolve(false);
    return navigator.wakeLock.request("screen").then(function(l){
      wl=l;l.addEventListener("release",function(){wl=null;wakeUI();});wakeUI();return true;
    },function(){wl=null;wakeUI();return false;});
  }
  function setWakePref(v){try{localStorage.setItem("sb-wake",v?"1":"0");}catch(e){}}
  function toggleWake(){
    if(wantWake||wl){
      wantWake=false;setWakePref(false);
      if(wl){try{wl.release();}catch(e){}}
      wl=null;wakeUI();return;
    }
    wantWake=true;
    acquireWake().then(function(ok){
      if(ok){setWakePref(true);return;}
      wantWake=false;setWakePref(false);wakeUI();
      dFx("Nicht möglich",("wakeLock" in navigator)?"Der Browser hat das Wachhalten abgelehnt":"Dein Browser kann das Display nicht wachhalten",true);
    });
  }
  document.getElementById("wakeBtn").onclick=toggleWake;
  document.getElementById("dWake").onclick=toggleWake;
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible"&&wantWake&&!wl)acquireWake();});
  document.addEventListener("pointerdown",function(){if(wantWake&&!wl)acquireWake();});
  wakeUI();if(wantWake)acquireWake();

  /* Zusammenfassung */
  var sumOpen=false;
  function afterFx(fn){
    if(fxBusy||fxq.length){fxq.push(function(){document.getElementById("scrim").classList.remove("on");fn();});}
    else fn();
  }
  function achAll(pid,nw){var l=Object.keys((game.ach&&game.ach[pid])||{});(nw||[]).forEach(function(i){if(l.indexOf(i)<0)l.push(i);});return l;}
  function makeSummary(wid,am,rb){
    var f=game.fx||{};
    var rows=game.ids.map(function(pid){
      var p=byId(pid);if(!p)return null;
      var gs=(game.gs&&game.gs[pid])||{seg:{}},t=segTotals(gs.seg||{}),dn=game.darts[pid]||0;
      var pts=(game.ptsAcc&&game.ptsAcc[pid]!=null)?game.ptsAcc[pid]:game.start-game.rem[pid];
      var f9d=(f.f9d&&f.f9d[pid])||0;
      return {id:pid,name:p.name,color:colorOf(p),legs:(game.lw&&game.lw[pid])||0,darts:dn,pts:pts,
        avg:dn?pts/dn*3:null,f9:f9d?(f.f9p[pid]||0)/f9d*3:null,
        sc:(f.sd&&f.sd[pid]>0)?((f.sp&&f.sp[pid])||0)/f.sd[pid]*3:null,
        max:gs.max||0,c180:gs.c180||0,c140:gs.c140||0,c100:gs.c100||0,hiCO:gs.hiCO||0,busts:gs.busts||0,
        dAtt:(game.dAtt&&game.dAtt[pid])||0,dHit:(game.dHit&&game.dHit[pid])||0,
        t20:(gs.seg&&gs.seg.T20)||0,tr:t.t,db:t.d,b50:t.b50,b25:t.b25,miss:t.m,bl:gs.bl||0,br:gs.brHit||0,bra:gs.brAtt||0,ach:(am&&am[pid])||[],card:(function(){var r1=ratingsOf(p),r0=rb&&rb[pid];return {b:r0?{o:r0.ovr,c:r0.c}:null,a:r1?{o:r1.ovr,c:r1.c}:null,arch:r1?r1.arch:"",ba:r0?(r0.arch||""):"",darts:r1?r1.darts:0,g:r1?r1.g:0};})()};
    }).filter(Boolean);
    return {ts:Date.now(),start:game.start,starter:game.ids[(game.first||0)%game.ids.length],dout:!!game.dout,legs:game.legs||1,training:!!game.training,winner:wid,rows:rows};
  }
  function sumMetrics(){
    function I(v){return String(v);}
    return [
      {sec:"Ergebnis"},
      {l:"Legs",v:function(r){return r.legs;},f:I,d:1,on:function(s){return s.legs>1;}},
      {l:"Darts",v:function(r){return r.darts;},f:I,d:0},
      {sec:"Scoring"},
      {l:"Ø pro 3 Darts",v:function(r){return r.avg;},f:function(v){return fmt(v);},d:1},
      {l:"Erste 9 Ø",v:function(r){return r.f9;},f:function(v){return fmt(v);},d:1},
      {l:"Ø Scoring",v:function(r){return r.sc==null?null:r.sc;},f:function(v){return fmt(v);},d:1,on:function(s){return s.rows.some(function(r){return r.sc!=null;});}},
      {l:"Höchste Runde",v:function(r){return r.max||null;},f:I,d:1},
      {l:"180er",v:function(r){return r.c180;},f:I,d:1},
      {l:"140–179",v:function(r){return r.c140;},f:I,d:1},
      {l:"100–139",v:function(r){return r.c100;},f:I,d:1},
      {sec:"Finish"},
      {l:"High Finish",v:function(r){return r.hiCO||null;},f:I,d:1},
      {l:"Double-Quote",v:function(r){return r.dAtt?r.dHit/r.dAtt:null;},f:function(v,r){return fmt(v*100)+" %<small>"+r.dHit+" von "+r.dAtt+"</small>";},d:1},
      {l:"Bestes Leg",v:function(r){return r.bl||null;},f:function(v){return v+" Darts";},d:-1},
      {l:"Busts",v:function(r){return r.busts;},f:I,d:-1},
      {l:"Breaks",v:function(r){return r.bra?r.br:null;},f:function(v,r){return v+"<small>von "+r.bra+" Legs</small>";},d:1},
      {sec:"Treffer"},
      {l:"Triple 20",v:function(r){return r.t20;},f:I,d:1},
      {l:"Triples",v:function(r){return r.tr;},f:I,d:1},
      {l:"Doubles",v:function(r){return r.db;},f:I,d:1},
      {l:"Bullseye / Bull 25",v:function(r){return r.b50+r.b25;},f:function(v,r){return r.b50+" / "+r.b25;},d:1},
      {l:"Daneben",v:function(r){return r.miss;},f:I,d:-1}
    ];
  }
  function pcSumTypes(rows){
    var hs=rows.filter(function(r){return r.card&&r.card.a&&r.card.arch&&r.card.arch!==r.card.ba;}).map(function(r){
      var ts=r.card.arch.split(" + ");
      return '<div class="sumtype" style="--pc:'+r.color+'"><div class="st-i">🏅</div><div class="st-t"><small>Neuer Spielertyp</small><b>'+esc(r.name)+' ist jetzt '+ts.map(esc).join(" + ")+'</b><span>'+ts.map(function(t){return esc(PC_TDESC[t]||"");}).filter(Boolean).join(" · ")+'</span></div></div>';
    });
    return hs.length?'<div class="sumtypes">'+hs.join("")+'</div>':'';
  }
  function pcSumCards(rows){
    var cs=rows.filter(function(r){return r.card&&r.card.a;}).map(function(r){
      var A=r.card.a,B=r.card.b,D=null;
      if(B){D={o:A.o-B.o,c:{}};PC_CATS.forEach(function(q){var av=A.c[q[0]],bv=B.c[q[0]];D.c[q[0]]=(av!=null&&bv!=null)?av-bv:null;});}
      return pcCardHtml({name:r.name,color:r.color},{ovr:A.o,c:A.c,arch:r.card.arch,darts:r.card.darts,g:r.card.g},D);
    });
    return cs.length?'<div class="sumcards">'+cs.join("")+'</div>':'';
  }
  function renderSummary(){
    var el=document.getElementById("sum"),sx=document.getElementById("sumx");
    el.hidden=!sumOpen;document.body.style.overflow=sumOpen?"hidden":"";
    if(!sumOpen||!lastSummary)return;
    var s=lastSummary,rows=s.rows,n=rows.length;
    var win=rows.filter(function(r){return r.id===s.winner;})[0]||rows[0];
    var score=s.legs>1?" "+rows.map(function(r){return r.legs;}).join(" : "):"";
    var title=s.training?"🎯 "+esc(win.name)+" hat ausgecheckt":"🏆 "+esc(win.name)+" gewinnt"+score;
    var when=new Date(s.ts).toLocaleString("de-DE",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
    var sub=(s.training?"Training · ":"")+s.start+(s.dout?" mit Double-Out":"")+(s.legs>1?" · Best of "+s.legs:"")+" · "+when;
    var h='<div class="shead"><h2>Zusammenfassung</h2><button class="icon" data-su="close">Schließen</button></div>'+
      '<div class="sumhead"><div class="win">'+title+'</div><small>'+esc(sub)+'</small></div>'+
      pcSumTypes(rows)+pcSumCards(rows)+'<div class="cmpwrap"><table class="cmp"><thead><tr><th></th>'+rows.map(function(r){return '<th style="--pc:'+r.color+'"><i class="dot2"></i>'+(r.id===s.winner&&!s.training?'🏆 ':'')+esc(r.name)+'</th>';}).join("")+'</tr></thead><tbody>';
    var pendingSec=null;
    sumMetrics().forEach(function(m){
      if(m.sec){pendingSec='<tr class="sec"><td colspan="'+(n+1)+'">'+m.sec+'</td></tr>';return;}
      if(m.on&&!m.on(s))return;
      var vals=rows.map(m.v),ok=vals.filter(function(v){return v!==null&&v!==undefined;});
      if(!ok.length||ok.every(function(v){return v===0;}))return;
      var best=null;
      if(m.d&&n>1){
        var ext=m.d>0?Math.max.apply(null,ok):Math.min.apply(null,ok),allEq=vals.every(function(v){return v===ext;});
        if(!allEq&&!(m.d>0&&ext===0))best=ext;
      }
      if(pendingSec){h+=pendingSec;pendingSec=null;}
      h+='<tr><td>'+m.l+'</td>'+rows.map(function(r,i){
        var v=vals[i];
        return '<td'+((best!==null&&v===best)?' class="best"':'')+'>'+((v===null||v===undefined)?'–':m.f(v,r))+'</td>';
      }).join("")+'</tr>';
    });
    h+='</tbody></table></div>';
    if(rows.some(function(r){return r.ach;})){
      var ah='';
      rows.forEach(function(r){
        var defs=(r.ach||[]).map(achDef).filter(Boolean);if(!defs.length)return;
        ah+='<div class="achcat sumach" style="--pc:'+r.color+'"><i class="dot2"></i>'+esc(r.name)+' · '+defs.length+'</div><div class="achgrid">'+defs.map(function(a){return '<div class="ach on"><div class="ico">'+a.ico+'</div><div class="tx"><b>'+esc(a.t)+'</b><span>'+esc(a.d)+'</span></div></div>';}).join("")+'</div>';
      });
      h+='<div class="sdev"><div class="sh3">Erfolge in diesem Spiel</div>'+(ah||'<p class="hint">Keine neuen Erfolge freigeschaltet.</p>')+'</div>';
    }
    h+='<div class="sumact"><button class="btn win" data-su="again">'+(s.training?'Nochmal':'Revanche')+'</button><button class="btn ghost" data-su="stats">Statistik</button><button class="btn ghost" data-su="close">Schließen</button></div>';
    sx.innerHTML=h;
  }
  function showSummary(){if(!lastSummary)return;sumOpen=true;renderSummary();document.getElementById("sum").scrollTop=0;}
  document.getElementById("sumx").addEventListener("click",function(e){
    var b=e.target.closest("[data-su]");if(!b)return;
    if(b.dataset.su==="close"){sumOpen=false;renderSummary();}
    else if(b.dataset.su==="stats"){sumOpen=false;renderSummary();document.getElementById("statBtn").click();}
    else if(b.dataset.su==="again"){
      var s=lastSummary,ids=s.rows.map(function(r){return r.id;}).filter(function(x){return !!byId(x);});
      if(ids.length<(s.training?1:2))return;
      gmode=String(s.start);dout=s.dout;glegs=s.legs;training=s.training;
      var si=ids.indexOf(s.starter);starterSel=ids.length>1?ids[(si<0?0:si+1)%ids.length]:null;
      game=newGame(ids);training=false;sumOpen=false;
      save();renderSummary();renderGame();openDart();
    }
  });

  /* Auto-Weiter */
  var autoNext=false,autoT=null,autoLeft=4;
  try{autoNext=localStorage.getItem("sb-auto")==="1";}catch(e){}
  document.getElementById("dAuto").classList.toggle("on",autoNext);
  function autoStop(){if(autoT){clearInterval(autoT);autoT=null;}}
  function autoSync(){
    var want=!!(autoNext&&dartOpen&&isDartGame(game)&&game.pending&&!game.pending.leg);
    if(!want){autoStop();return;}
    if(autoT)return;
    autoLeft=4;
    autoT=setInterval(function(){
      autoLeft--;
      if(autoLeft<=0){autoStop();nextTurn();}else renderDart();
    },1000);
    renderDart();
  }
  function setAuto(v){
    autoNext=!!v;
    try{localStorage.setItem("sb-auto",autoNext?"1":"0");}catch(e){}
    document.getElementById("dAuto").classList.toggle("on",autoNext);
    if(!autoNext)autoStop();
    renderDart();
  }
  document.getElementById("dAuto").onclick=function(){setAuto(!autoNext);};

  /* Scoring-Entwicklung */
  var statRange="all",statMode="all",statCmp=null;
  function pushHist(p,pid,won,gid){
    var dn=game.darts[pid]||0;if(dn<1)return;
    var pts=(game.ptsAcc&&game.ptsAcc[pid]!=null)?game.ptsAcc[pid]:game.start-game.rem[pid];
    p.hist=p.hist||[];var he={t:gid,g:gid,pts:pts,dn:dn,w:won?1:0,s:game.start},fh=game.fx||{};
    if(game.start>301&&fh.sd&&fh.sd[pid]>0){he.sp=(fh.sp&&fh.sp[pid])||0;he.sd=fh.sd[pid];}
    p.hist.push(he);
    while(p.hist.length>400){var o=p.hist.shift();p.hb=p.hb||{pts:0,dn:0,n:0};p.hb.pts+=o.pts;p.hb.dn+=o.dn;p.hb.n+=1;}
  }
  function histOf(p){return (p.hist||[]).filter(function(h){return h.dn>0;}).sort(function(a,b){return a.t-b.t;});}
  /* Entwicklung wie der Trendpfeil: ein Punkt pro Spieltag (Tageswechsel 5 Uhr). Der heutige Tag erscheint erst nach dem Tageswechsel, wenn er komplett ausgewertet wird. */
  function dayKeyAt(t){var d=new Date(t-5*3600*1000);return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
  function seriesOf(p,range,mode){
    var sc=mode==="sc",h=histOf(p),cp=sc?0:((p.hb&&p.hb.pts)||0),cd=sc?0:((p.hb&&p.hb.dn)||0),cut=dayStart();
    if(sc)h=h.filter(function(g){return g.sd>0;}).map(function(g){return {t:g.t,g:g.g,pts:g.sp,dn:g.sd,w:g.w};});
    h=h.filter(function(g){return g.t<cut;});
    var days=[],cur=null;
    h.forEach(function(g){var k=dayKeyAt(g.t);if(!cur||cur.k!==k){cur={k:k,t:g.t,pts:0,dn:0,w:0,gn:0};days.push(cur);}cur.pts+=g.pts;cur.dn+=g.dn;cur.w+=g.w?1:0;cur.gn++;});
    var all=days.map(function(d,i){
      cp+=d.pts;cd+=d.dn;
      return {i:i+1,t:d.t,avg:d.pts/d.dn*3,cum:cd?cp/cd*3:0,pts:d.pts,dn:d.dn,w:d.w,gn:d.gn};
    });
    var n=range==="all"?all.length:Math.min(parseInt(range,10),all.length);
    return {all:all,win:all.slice(all.length-n)};
  }
  function kpisOf(win){
    var sp=0,sd=0,best=null,worst=null,w=0,gn=0;
    win.forEach(function(g){sp+=g.pts;sd+=g.dn;if(best===null||g.avg>best)best=g.avg;if(worst===null||g.avg<worst)worst=g.avg;w+=g.w;gn+=g.gn;});
    return {gn:gn,n:win.length,avg:sd?sp/sd*3:null,best:best,worst:worst,wins:w,cum:win.length?win[win.length-1].cum:null};
  }
  function niceStep(r){var p=Math.pow(10,Math.floor(Math.log(r)/Math.LN10)),f=r/p;return (f<=1?1:f<=2?2:f<=5?5:10)*p;}
  function dShort(t){return new Date(t).toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});}
  function lineChart(sers,xl){
    var cw=(document.getElementById("sx")||{}).clientWidth||360,
        W=Math.max(300,Math.min(980,cw-30)),H=Math.max(320,Math.min(560,Math.round(W<620?W*1.05:W*.52))),
        L=44,R=W<500?16:22,T=24,B=48,pw=W-L-R,ph=H-T-B,ys=[],xs=[];
    sers.forEach(function(s){s.pts.forEach(function(p){ys.push(p.y);xs.push(p.x);});});
    if(!ys.length)return "";
    var lo=Math.min.apply(null,ys),hi=Math.max.apply(null,ys);
    if(hi-lo<6){var m=(hi+lo)/2;lo=m-3;hi=m+3;}
    var pad=(hi-lo)*.12;lo=Math.max(0,lo-pad);hi=hi+pad;
    var step=niceStep((hi-lo)/4);lo=Math.floor(lo/step)*step;hi=Math.ceil(hi/step)*step;
    var xmin=Math.min.apply(null,xs),xmax=Math.max.apply(null,xs);
    if(xmax===xmin){xmin-=.5;xmax+=.5;}else{var xp=(xmax-xmin)*.03;xmin-=xp;xmax+=xp;}
    function X(v){return L+(v-xmin)/(xmax-xmin)*pw;}
    function Y(v){return T+(1-(v-lo)/(hi-lo))*ph;}
    var s='<svg class="ch" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Liniendiagramm">';
    for(var v=lo;v<=hi+step/1000;v+=step){
      var y=Y(v).toFixed(1);
      s+='<line class="gl" x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'"/><text class="ax" x="'+(L-8)+'" y="'+y+'" text-anchor="end" dominant-baseline="central">'+fmt(v)+'</text>';
    }
    var uniq=[];xs.forEach(function(x){if(uniq.indexOf(x)<0)uniq.push(x);});
    uniq.sort(function(a,b){return a-b;});
    var every=Math.ceil(uniq.length/8);
    uniq.forEach(function(x,i){if(i%every===0||i===uniq.length-1)s+='<text class="ax" x="'+X(x).toFixed(1)+'" y="'+(H-B+18)+'" text-anchor="middle">'+x+'</text>';});
    s+='<text class="ax" x="'+(L+pw/2)+'" y="'+(H-6)+'" text-anchor="middle">'+esc(xl)+'</text>';
    sers.forEach(function(se){
      var pts=se.pts;
      if(pts.length>1)s+='<path class="ln" style="stroke:'+se.color+'" d="'+pts.map(function(p,i){return (i?'L':'M')+X(p.x).toFixed(1)+','+Y(p.y).toFixed(1);}).join("")+'"/>';
      var r=pts.length>60?3:pts.length>25?4:5.5;
      pts.forEach(function(p){s+='<circle cx="'+X(p.x).toFixed(1)+'" cy="'+Y(p.y).toFixed(1)+'" r="'+r+'" style="fill:'+se.color+'" data-r="'+r+'" data-v="'+esc(fmt(p.y))+'" data-tip="'+esc(p.tip)+'"/>';});
      var lp=pts[pts.length-1];
      s+='<text class="lv" x="'+Math.min(X(lp.x)+4,W-R+8).toFixed(1)+'" y="'+(Y(lp.y)-11).toFixed(1)+'" text-anchor="end" style="fill:'+se.color+'">'+fmt(lp.y)+'</text>';
    });
    return s+'</svg>';
  }
  function chartBox(title,svg,legend){
    return '<div class="chartbox"><div class="chtitle">'+title+'</div>'+svg+'<div class="chtip">Tippe oder wische über das Diagramm für Details</div>'+(legend||'')+'</div>';
  }
  function tipAvg(name,g){return name+" · Tag "+g.i+" · "+dShort(g.t)+" · Ø "+fmt(g.avg)+" · "+sNum(g.pts)+" Punkte in "+g.dn+" Darts · "+g.gn+(g.gn===1?" Spiel":" Spiele")+", "+g.w+(g.w===1?" Sieg":" Siege");}
  function tipCum(name,g){return name+" · nach Tag "+g.i+" · kumuliert Ø "+fmt(g.cum);}
  function devHtml(p){
    var cmp=statCmp?byId(statCmp):null;if(cmp&&cmp.id===p.id)cmp=null;
    var others=players.filter(function(q){return q.id!==p.id;});
    var h='<div class="sdev"><div class="sh3">Scoring-Entwicklung</div><div class="ctl">'+segHtml([["all","Gesamt"],["10","Letzte 10 Tage"],["5","Letzte 5 Tage"]],statRange,"sr")+segHtml([["all","Alle Darts"],["sc","Nur Scoring"]],statMode,"sm");
    if(others.length){
      h+='<div class="cmpsel"><span>Vergleich mit</span><div class="chips"><button class="chip'+(cmp?'':' on')+'" style="--pc:var(--gold)" data-sc="none"><i class="cd"></i>Keiner</button>'+
        others.map(function(q){return '<button class="chip'+(cmp&&cmp.id===q.id?' on':'')+'" style="--pc:'+colorOf(q)+'" data-sc="'+q.id+'"><i class="cd"></i>'+esc(q.name)+'</button>';}).join("")+'</div></div>';
    }
    h+='</div>';
    var SA=seriesOf(p,statRange,statMode);
    var foot='<p class="note2">Pro Spieltag gibt es einen Punkt. Alle Spiele eines Tages werden zusammengefasst und erst nach dem Tageswechsel um 5 Uhr ausgewertet, genau wie beim Trendpfeil. Kumuliert Ø = alle erzielten Punkte geteilt durch alle geworfenen Darts bis zu diesem Tag, also nicht der Mittelwert der Tages-Durchschnitte. Es zählen nur abgeschlossene Darts-Spiele, Training zählt nicht. Der Zeitraum filtert die Anzeige, der kumulierte Wert rechnet immer ab dem ersten Spiel.</p>'+(statMode==="sc"?'<p class="note2">Scoring-Ø: nur Aufnahmen, die mit einem Rest über 170 beginnen, also vor dem möglichen Finish. Verpasste Doppel und Busts am Ende zählen nicht mit. Gewertet werden nur Spiele ab 501, aufgezeichnet ab diesem Update; die Spielnummer zählt nur diese Spiele.</p>':"");
    var none=function(n){if(statMode==="sc")return '<p class="hint">Für '+esc(n)+' gibt es noch keine Scoring-Daten. Sie werden bei neuen Spielen ab 501 aufgezeichnet.</p>';return '<p class="hint">Für '+esc(n)+' gibt es noch keine gewerteten Spiele. Hier erscheinen abgeschlossene Darts-Spiele mit mehreren Spielern, aufgezeichnet ab diesem Update. Training zählt nicht. Heutige Spiele erscheinen nach dem Tageswechsel um 5 Uhr.</p>';};
    if(!cmp){
      if(!SA.all.length)return h+none(p.name)+'</div>';
      var k=kpisOf(SA.win);
      h+='<div class="kpis">'+tile("Ø im Zeitraum",fmt(k.avg),k.n+(k.n===1?" Spieltag":" Spieltage")+" · "+k.gn+(k.gn===1?" Spiel":" Spiele"),true)+tile("Kumuliert Ø",fmt(k.cum),"seit dem ersten Spiel",true)+tile("Bester Tag",fmt(k.best),"")+tile("Schwächster Tag",fmt(k.worst),"")+tile("Siege",k.wins+" / "+k.gn,"im Zeitraum")+'</div>';
      var c1=lineChart([{color:colorOf(p),pts:SA.win.map(function(g){return {x:g.i,y:g.avg,tip:tipAvg(p.name,g)};})}],"Spieltag Nr.");
      var c2=lineChart([{color:"var(--gold)",pts:SA.win.map(function(g){return {x:g.i,y:g.cum,tip:tipCum(p.name,g)};})}],"Spieltag Nr.");
      return h+'<div class="chgrid">'+chartBox(statMode==="sc"?"Scoring-Ø pro Spieltag":"Ø pro Spieltag",c1,"")+chartBox(statMode==="sc"?"Kumulierter Scoring-Ø":"Kumulierter Ø",c2,"")+'</div>'+foot+'</div>';
    }
    var SB=seriesOf(cmp,statRange,statMode);
    if(!SA.all.length)return h+none(p.name)+'</div>';
    if(!SB.all.length)return h+none(cmp.name)+'</div>';
    var ca=colorOf(p),cb=colorOf(cmp);if(ca===cb)cb="var(--ember)";
    var kA=kpisOf(SA.win),kB=kpisOf(SB.win);
    var legend='<div class="legend"><span style="--c:'+ca+'">'+esc(p.name)+'</span><span style="--c:'+cb+'">'+esc(cmp.name)+'</span></div>';
    var d1=lineChart([
      {color:ca,pts:SA.win.map(function(g,j){return {x:j+1,y:g.avg,tip:tipAvg(p.name,g)};})},
      {color:cb,pts:SB.win.map(function(g,j){return {x:j+1,y:g.avg,tip:tipAvg(cmp.name,g)};})}],"Spieltag im Zeitraum");
    var d2=lineChart([
      {color:ca,pts:SA.win.map(function(g,j){return {x:j+1,y:g.cum,tip:tipCum(p.name,g)};})},
      {color:cb,pts:SB.win.map(function(g,j){return {x:j+1,y:g.cum,tip:tipCum(cmp.name,g)};})}],"Spieltag im Zeitraum");
    var hb=histOf(cmp),shared=histOf(p).filter(function(a){return a.g&&hb.some(function(b){return b.g===a.g;});});
    var wA=0,wB=0;
    shared.forEach(function(a){var b=hb.filter(function(x){return x.g===a.g;})[0];if(a.w)wA++;if(b&&b.w)wB++;});
    var rows=[["Spieltage im Zeitraum",kA.n,kB.n,0,0],["Ø im Zeitraum",kA.avg,kB.avg,1,1],["Kumuliert Ø",kA.cum,kB.cum,1,1],["Bester Tag",kA.best,kB.best,1,1],["Schwächster Tag",kA.worst,kB.worst,1,1],["Siege im Zeitraum",kA.wins,kB.wins,1,0]];
    var tb='<div class="cmpwrap" style="margin:16px 0"><table class="cmp"><thead><tr><th></th><th style="--pc:'+ca+'"><i class="dot2"></i>'+esc(p.name)+'</th><th style="--pc:'+cb+'"><i class="dot2"></i>'+esc(cmp.name)+'</th></tr></thead><tbody>';
    rows.forEach(function(r){
      var a=r[1],b=r[2],best=(r[3]&&a!==null&&b!==null&&a!==b)?(a>b?0:1):-1,f=function(v){return v===null?"–":(r[4]?fmt(v):String(v));};
      tb+='<tr><td>'+r[0]+'</td><td'+(best===0?' class="best"':'')+'>'+f(a)+'</td><td'+(best===1?' class="best"':'')+'>'+f(b)+'</td></tr>';
    });
    tb+='</tbody></table></div>';
    var duel='<div class="kpis">'+tile("Direktduell",shared.length?wA+" : "+wB:"–",shared.length?"in "+shared.length+" gemeinsamen Spielen (gesamt)":"noch keine gemeinsamen Spiele",shared.length>0)+'</div>';
    return h+duel+tb+'<div class="chgrid">'+chartBox(statMode==="sc"?"Scoring-Ø pro Spieltag":"Ø pro Spieltag",d1,legend)+chartBox(statMode==="sc"?"Kumulierter Scoring-Ø":"Kumulierter Ø",d2,legend)+'</div>'+foot+'</div>';
  }
  document.getElementById("sx").addEventListener("click",function(e){
    var r=e.target.closest("[data-sr]");if(r){statRange=r.dataset.sr;renderStats();return;}
    var sm=e.target.closest("[data-sm]");if(sm){statMode=sm.dataset.sm;renderStats();return;}
    var tb=e.target.closest("[data-stab]");if(tb){statTab=tb.dataset.stab;renderStats();return;}
    var pb=e.target.closest("[data-pcpro]");if(pb){pcSet=[pb.dataset.pcpro];pcSub="cmp";renderStats();return;}
    var sb=e.target.closest("[data-pcsub]");if(sb){pcSub=sb.dataset.pcsub;renderStats();return;}
    var lb=e.target.closest("[data-pcline]");if(lb){var lk=lb.dataset.pcline;if(pcLines[lk])delete pcLines[lk];else pcLines[lk]=1;renderStats();return;}
    var cb=e.target.closest("[data-pcset]");if(cb&&!cb.disabled){var ci=cb.dataset.pcset,ix=(pcSet||[]).indexOf(ci);pcSet=pcSet||[];if(ix>-1)pcSet.splice(ix,1);else pcSet.push(ci);renderStats();return;}
    var c=e.target.closest("[data-sc]");if(c){statCmp=c.dataset.sc==="none"?null:c.dataset.sc;renderStats();return;}
  });
  var scrubSvg=null,CHTIP="Tippe oder wische über das Diagramm für Details";
  function pickPoint(svg,cx,cy){
    var r=svg.getBoundingClientRect(),vb=svg.viewBox.baseVal,sc=r.width/vb.width,best=null,bd=1e9;
    svg.querySelectorAll("circle[data-tip]").forEach(function(c){
      var px=r.left+(+c.getAttribute("cx"))*sc,py=r.top+(+c.getAttribute("cy"))*sc,d=Math.hypot(px-cx,(py-cy)*.55);
      if(d<bd){bd=d;best=c;}
    });
    if(!best||bd>64||best.classList.contains("sel"))return;
    var box=svg.closest(".chartbox"),tp=box&&box.querySelector(".chtip");
    svg.querySelectorAll("circle.sel").forEach(function(c){c.classList.remove("sel");c.setAttribute("r",c.getAttribute("data-r"));});
    var old=svg.querySelector(".pv");if(old)old.remove();
    if(tp)tp.textContent=best.getAttribute("data-tip");
    var cx0=+best.getAttribute("cx"),cy0=+best.getAttribute("cy"),v=best.getAttribute("data-v"),w=v.length*11+24,
        bx=Math.max(4,Math.min(cx0-w/2,vb.width-w-4)),by=cy0-46<2?cy0+16:cy0-46;
    best.classList.add("sel");best.setAttribute("r",+best.getAttribute("data-r")+3);
    var g=document.createElementNS("http://www.w3.org/2000/svg","g");g.setAttribute("class","pv");g.setAttribute("pointer-events","none");
    g.innerHTML='<line class="pvl" x1="'+cx0+'" x2="'+cx0+'" y1="'+(vb.height-48)+'" y2="'+cy0+'"/><rect class="pvb" x="'+bx.toFixed(1)+'" y="'+by.toFixed(1)+'" width="'+w+'" height="32" rx="9" style="stroke:'+best.style.fill+'"/><text class="pvt" x="'+(bx+w/2).toFixed(1)+'" y="'+(by+16.5).toFixed(1)+'">'+v+'</text>';
    svg.appendChild(g);
  }
  (function(){
    var sx=document.getElementById("sx");
    sx.addEventListener("pointerdown",function(e){var svg=e.target.closest&&e.target.closest("svg.ch");if(!svg)return;scrubSvg=svg;pickPoint(svg,e.clientX,e.clientY);});
    sx.addEventListener("pointermove",function(e){
      var svg=scrubSvg||(e.pointerType==="mouse"&&e.target.closest&&e.target.closest("svg.ch"));
      if(svg)pickPoint(svg,e.clientX,e.clientY);
    });
    window.addEventListener("pointerup",function(){scrubSvg=null;});
    window.addEventListener("pointercancel",function(){scrubSvg=null;});
    var rt=null,lw=window.innerWidth;
    window.addEventListener("resize",function(){
      clearTimeout(rt);rt=setTimeout(function(){if(statsOpen&&statSel&&statTab==="dev"&&window.innerWidth!==lw){lw=window.innerWidth;renderStats();}else lw=window.innerWidth;},200);
    });
  })();

  /* Erfolge */
  var statTab="card";
  var ACH_CATS=["Scoring","Checkout","Treffer","Legs","Spiele","Karriere & Momente"];
  var ACH=[
    {id:"s100",c:"Scoring",ico:"💯",t:"Hunderter",d:"Eine Aufnahme mit mindestens 100 Punkten"},
    {id:"s120",c:"Scoring",ico:"🔥",t:"Hundertzwanzig",d:"Eine Aufnahme mit mindestens 120 Punkten"},
    {id:"s140",c:"Scoring",ico:"🎯",t:"Heißer Draht",d:"Eine Aufnahme mit mindestens 140 Punkten"},
    {id:"s160",c:"Scoring",ico:"⭐",t:"Fast perfekt",d:"Eine Aufnahme mit mindestens 160 Punkten"},
    {id:"s180",c:"Scoring",ico:"👑",t:"Maximum",d:"Eine 180 geworfen"},
    {id:"avg40",c:"Scoring",ico:"📈",t:"Solide",d:"Ein Spiel mit mindestens 40 Ø (ab 18 Darts)"},
    {id:"avg50",c:"Scoring",ico:"📊",t:"Gut dabei",d:"Ein Spiel mit mindestens 50 Ø"},
    {id:"avg60",c:"Scoring",ico:"🚀",t:"Starkes Spiel",d:"Ein Spiel mit mindestens 60 Ø"},
    {id:"co1",c:"Checkout",ico:"✅",t:"Erster Checkout",d:"Zum ersten Mal ausgecheckt"},
    {id:"co60",c:"Checkout",ico:"🧹",t:"Sauberer Abschluss",d:"Ein Checkout von mindestens 60"},
    {id:"co100",c:"Checkout",ico:"🎳",t:"Dreistellig",d:"Ein Checkout von mindestens 100"},
    {id:"co120",c:"Checkout",ico:"🥊",t:"Finisher",d:"Ein Checkout von mindestens 120"},
    {id:"co140",c:"Checkout",ico:"🧊",t:"Eiskalt",d:"Ein Checkout von mindestens 140"},
    {id:"co160",c:"Checkout",ico:"🔭",t:"Scharfschütze",d:"Ein Checkout von mindestens 160"},
    {id:"co170",c:"Checkout",ico:"💣",t:"Big Fish",d:"Das höchste Checkout: 170"},
    {id:"cobull",c:"Checkout",ico:"🐂",t:"Bullseye-Finish",d:"Mit dem Bullseye ausgecheckt"},
    {id:"king",c:"Checkout",ico:"👑",t:"Checkout-König",d:"Das höchste Checkout des Abends"},
    {id:"shang",c:"Treffer",ico:"💀",t:"Shanghai",d:"S20, D20 und T20 in einer Aufnahme"},
    {id:"t3",c:"Treffer",ico:"🎩",t:"Triple-Hattrick",d:"Drei Triples in einer Aufnahme"},
    {id:"dbl3",c:"Treffer",ico:"♻️",t:"Doppeltes Spiel",d:"Drei Doubles in einer Aufnahme"},
    {id:"bullhat",c:"Treffer",ico:"🐃",t:"Bullenreiter",d:"Alle drei Darts ins Bull (25 oder Bullseye)"},
    {id:"same3",c:"Treffer",ico:"🔁",t:"Dreimal dasselbe",d:"Dreimal das gleiche Feld in einer Aufnahme",sec:1},
    {id:"one3",c:"Treffer",ico:"1️⃣",t:"Einsame Eins",d:"Alle drei Darts in die 1",sec:1},
    {id:"luft",c:"Treffer",ico:"💨",t:"Luftikus",d:"Dreimal daneben in einer Aufnahme",sec:1},
    {id:"l501_30",c:"Legs",ico:"👍",t:"Solides Leg",d:"Ein 501-Leg in höchstens 30 Darts"},
    {id:"l501_21",c:"Legs",ico:"⚡",t:"Schnelles Leg",d:"Ein 501-Leg in höchstens 21 Darts"},
    {id:"l501_15",c:"Legs",ico:"🏎️",t:"Blitzleg",d:"Ein 501-Leg in höchstens 15 Darts"},
    {id:"l501_9",c:"Legs",ico:"🚀",t:"Nine-Darter",d:"Ein 501-Leg in 9 Darts. Perfekt."},
    {id:"l301_18",c:"Legs",ico:"⏩",t:"Kurzer Prozess",d:"Ein 301-Leg in höchstens 18 Darts"},
    {id:"l301_12",c:"Legs",ico:"💥",t:"Turbo",d:"Ein 301-Leg in höchstens 12 Darts"},
    {id:"win1",c:"Spiele",ico:"🥇",t:"Erster Sieg",d:"Das erste Spiel gewonnen"},
    {id:"win10",c:"Spiele",ico:"🏅",t:"Zehn Siege",d:"10 Spiele gewonnen",prog:function(p){return [p.wins||0,10];}},
    {id:"win25",c:"Spiele",ico:"🏆",t:"Gewinner",d:"25 Spiele gewonnen",prog:function(p){return [p.wins||0,25];}},
    {id:"games10",c:"Spiele",ico:"🎯",t:"Stammspieler",d:"10 Spiele gespielt",prog:function(p){return [p.games||0,10];}},
    {id:"games50",c:"Spiele",ico:"🏛️",t:"Veteran",d:"50 Spiele gespielt",prog:function(p){return [p.games||0,50];}},
    {id:"streak3",c:"Spiele",ico:"🔥",t:"Dreierserie",d:"3 Siege in Folge",prog:function(p){return [p.streak||0,3];}},
    {id:"streak5",c:"Spiele",ico:"🌋",t:"Unaufhaltsam",d:"5 Siege in Folge",prog:function(p){return [p.streak||0,5];}},
    {id:"zero",c:"Spiele",ico:"🧹",t:"Zu Null",d:"Ein Spiel mit mehreren Legs gewonnen, ohne ein Leg abzugeben"},
    {id:"clean",c:"Spiele",ico:"🧼",t:"Saubere Weste",d:"Ein Spiel ohne Bust gewonnen (mind. 5 Runden)"},
    {id:"breaker",c:"Spiele",ico:"⚡",t:"Breaker",d:"Ein Leg gewonnen, das der Gegner angeworfen hat"},
    {id:"breaker5",c:"Spiele",ico:"🔨",t:"Break-Maschine",d:"5 Breaks insgesamt",prog:function(p){return [(p.st&&p.st.br)||0,5];}},
    {id:"comeback",c:"Spiele",ico:"📈",t:"Comeback-Kid",d:"Ein Spiel nach deutlichem Rückstand gewonnen"},
    {id:"darts500",c:"Karriere & Momente",ico:"🎯",t:"Warmgeworfen",d:"500 Darts geworfen",prog:function(p){return [(p.st&&p.st.darts)||0,500];}},
    {id:"darts2500",c:"Karriere & Momente",ico:"🎪",t:"Dauerwerfer",d:"2.500 Darts geworfen",prog:function(p){return [(p.st&&p.st.darts)||0,2500];}},
    {id:"t20_25",c:"Karriere & Momente",ico:"🎲",t:"Triple-20-Fan",d:"25 Mal die Triple 20 getroffen",prog:function(p){return [(p.st&&p.st.seg&&p.st.seg.T20)||0,25];}},
    {id:"t20_100",c:"Karriere & Momente",ico:"💎",t:"Triple-20-Legende",d:"100 Mal die Triple 20 getroffen",prog:function(p){return [(p.st&&p.st.seg&&p.st.seg.T20)||0,100];}},
    {id:"dq50",c:"Karriere & Momente",ico:"🎯",t:"Double-Profi",d:"Double-Quote von mindestens 50 % bei 20+ Versuchen"},
    {id:"hot",c:"Karriere & Momente",ico:"🔥",t:"Heißläufer",d:"Eine Hot Streak erreicht"},
    {id:"ice",c:"Karriere & Momente",ico:"🧊",t:"Gefrierfach",d:"Eine Eiszeit erlebt",sec:1},
    {id:"choke",c:"Karriere & Momente",ico:"🥶",t:"Nervenflattern",d:"Drei Matchdarts in Folge vergeben",sec:1},
    {id:"globe",c:"Karriere & Momente",ico:"🌍",t:"Globetrotter",d:"Around the World: jede Zahl von 1 bis 20 und das Bull mindestens einmal getroffen",sec:1},
    {id:"globe2",c:"Karriere & Momente",ico:"🌌",t:"Weltreise Deluxe",d:"Jedes Feld der Scheibe mindestens einmal getroffen: alle Singles, Doubles und Triples plus Bull und Bullseye",sec:1}
  ];
  function achDef(id){return ACH.filter(function(a){return a.id===id;})[0];}
  function achCount(p){return Object.keys(p.ach||{}).filter(function(k){return !!achDef(k);}).length;}
  var achBuf={};
  function achQueue(p,ids){var b=achBuf[p.id]=achBuf[p.id]||{p:p,ids:[]};ids.forEach(function(i){if(b.ids.indexOf(i)<0)b.ids.push(i);});}
  function flushAch(){var b0=achBuf;achBuf={};Object.keys(b0).forEach(function(k){achBanner(b0[k].p,b0[k].ids);});}
  function achBanner(p,ids){
    var defs=ids.map(achDef).filter(Boolean);if(!defs.length)return;
    var one=defs.length===1;
    dFx(one?defs[0].ico+" "+defs[0].t:"🏅 "+defs.length+" Erfolge",
      "Erfolg freigeschaltet · "+p.name+" · "+(one?defs[0].d:defs.map(function(x){return x.t;}).slice(0,3).join(", ")+(defs.length>3?" …":"")),false,70,colorOf(p));
  }
  function giveAch(p,pid,ids){
    game.ach=game.ach||{};var g=game.ach[pid]=game.ach[pid]||{},fresh=[];
    ids.forEach(function(id){if(!(p.ach&&p.ach[id])&&!g[id]){g[id]=Date.now();fresh.push(id);}});
    if(fresh.length)achQueue(p,fresh);
  }
  function achTurn(id,p,gs,sum,bust,th){
    var f=fxs(),ids=[];
    if(!bust){[[100,"s100"],[120,"s120"],[140,"s140"],[160,"s160"],[180,"s180"]].forEach(function(x){if(sum>=x[0])ids.push(x[1]);});}
    if(th.length===3){
      var L=th.map(function(t){return t.l;});
      var isT=function(l){return l.charAt(0)==="T";},isD=function(l){return l.charAt(0)==="D"||l==="Bull";};
      if(L.indexOf("20")>=0&&L.indexOf("D20")>=0&&L.indexOf("T20")>=0)ids.push("shang");
      if(L.every(isT))ids.push("t3");
      if(L.every(isD))ids.push("dbl3");
      if(L.every(function(l){return l==="1"||l==="D1"||l==="T1";}))ids.push("one3");
      if(L.every(function(l){return l==="0";}))ids.push("luft");
      if(L.every(function(l){return l==="25"||l==="Bull";}))ids.push("bullhat");
      if(L[0]!=="0"&&L[0]===L[1]&&L[1]===L[2])ids.push("same3");
    }
    if((f.hot[id]||0)>=3)ids.push("hot");
    if((f.cold[id]||0)>=3)ids.push("ice");
    if(ids.length)giveAch(p,id,ids);
  }
  function achCheckout(id,p,co){
    var ids=["co1"];
    [[60,"co60"],[100,"co100"],[120,"co120"],[140,"co140"],[160,"co160"],[170,"co170"]].forEach(function(x){if(co>=x[0])ids.push(x[1]);});
    var last=game.throws[game.throws.length-1];if(last&&last.l==="Bull")ids.push("cobull");
    giveAch(p,id,ids);
  }
  function legAch(id,p){
    var ld=(game.ld&&game.ld[id])||0,ids=[],tiers=null;
    if(game.start>=501)tiers=[[30,"l501_30"],[21,"l501_21"],[15,"l501_15"],[9,"l501_9"]];
    else if(game.start===301)tiers=[[18,"l301_18"],[12,"l301_12"]];
    if(!tiers||!ld)return;
    tiers.forEach(function(x){if(ld<=x[0])ids.push(x[1]);});
    if(ids.length)giveAch(p,id,ids);
  }
  function commitAch(p,pid,winnerId,training){
    p.ach=p.ach||{};
    var ga=(game.ach&&game.ach[pid])||{};for(var k in ga)if(!p.ach[k])p.ach[k]=ga[k];
    var fresh=[];
    function put(id){if(!p.ach[id]){p.ach[id]=Date.now();fresh.push(id);}}
    var st=p.st||{},won=pid===winnerId;
    if(!training){
      if((p.wins||0)>=1)put("win1");if((p.wins||0)>=10)put("win10");if((p.wins||0)>=25)put("win25");
      if((p.games||0)>=10)put("games10");if((p.games||0)>=50)put("games50");
      if((p.streak||0)>=3)put("streak3");if((p.streak||0)>=5)put("streak5");
      var gs=(game.gs&&game.gs[pid])||{},dn=game.darts[pid]||0,pts=(game.ptsAcc&&game.ptsAcc[pid]!=null)?game.ptsAcc[pid]:0;
      if(dn>=18){var av=pts/dn*3;if(av>=40)put("avg40");if(av>=50)put("avg50");if(av>=60)put("avg60");}
      if(won&&(gs.turns||0)>=5&&!(gs.busts||0))put("clean");
      if(won&&game.legs>1&&game.ids.every(function(q){return q===pid||!((game.lw&&game.lw[q])||0);}))put("zero");
    }
    if((st.darts||0)>=500)put("darts500");if((st.darts||0)>=2500)put("darts2500");
    var t20=(st.seg&&st.seg.T20)||0;if(t20>=25)put("t20_25");if(t20>=100)put("t20_100");
    if((p.dAtt||0)>=20&&(p.dHit||0)/p.dAtt>=0.5)put("dq50");
    if((st.br||0)>=5)put("breaker5");
    var sg=st.seg||{},world=true;
    for(var wn=1;wn<=20&&world;wn++){if(!((sg["S"+wn]||0)+(sg["D"+wn]||0)+(sg["T"+wn]||0)))world=false;}
    if(world&&((sg.B25||0)+(sg.B50||0))>0)put("globe");
    var full=(sg.B25||0)>0&&(sg.B50||0)>0;
    for(var fn=1;fn<=20&&full;fn++){if(!((sg["S"+fn]||0)>0&&(sg["D"+fn]||0)>0&&(sg["T"+fn]||0)>0))full=false;}
    if(full){put("globe");put("globe2");}
    return fresh;
  }
  function achHtml(p){
    var un=p.ach||{},cnt=achCount(p),tot=ACH.length;
    var h='<div class="sdev"><div class="sh3">Erfolge · '+cnt+' / '+tot+'</div><div class="achbar"><i style="width:'+(cnt/tot*100).toFixed(1)+'%"></i></div>';
    ACH_CATS.forEach(function(cat){
      var list=ACH.filter(function(a){return a.c===cat;});
      var done=list.filter(function(a){return un[a.id];}).length;
      h+='<div class="achcat">'+cat+' · '+done+'/'+list.length+'</div><div class="achgrid">';
      list.forEach(function(a){
        var u=un[a.id],hide=a.sec&&!u,pr=(!u&&a.prog)?a.prog(p):null;
        h+='<div class="ach'+(u?' on':'')+'"><div class="ico">'+(hide?'❓':a.ico)+'</div><div class="tx"><b>'+(hide?'???':esc(a.t))+'</b><span>'+(hide?'Geheimer Erfolg':esc(a.d))+'</span>'+
          (u?'<em>freigeschaltet am '+dShort(u)+'</em>':(pr?'<div class="pr"><i style="width:'+Math.min(100,pr[0]/pr[1]*100).toFixed(0)+'%"></i></div><em>'+sNum(Math.min(pr[0],pr[1]))+' / '+sNum(pr[1])+'</em>':''))+'</div></div>';
      });
      h+='</div>';
    });
    return h+'</div>';
  }

  /* Wunschdoppel */
  var wdTarget=null,wdSel=[];
  function wdName(n){return n===25?"Bull":"D"+n;}
  function wdBtn(p){
    var set=p.wd&&p.wd.length;
    return '<button type="button" class="wdbtn'+(set?' set':'')+'" data-act="wd" title="Wunschdoppel festlegen">🎯 '+(set?p.wd.map(wdName).join(" · "):"Wunschdoppel")+'</button>';
  }
  function isWish(p,l){
    var n=l==="Bull"?25:(l.charAt(0)==="D"?parseInt(l.slice(1),10):0);
    return !!n&&(p.wd||[]).indexOf(n)>=0;
  }
  var flagDlg=document.getElementById("flagDlg"),flagTarget=null;
  function openFlag(p){
    flagTarget=p.id;var cur=p.flag||"";
    document.getElementById("flagTxt").textContent=p.name+": Nationalflagge für die Player Card wählen.";
    document.getElementById("flagGrid").innerHTML=FLAGS.map(function(f){return '<button type="button" class="'+(f[0]===cur?'on':'')+'" data-flag="'+f[0]+'" aria-pressed="'+(f[0]===cur)+'"><span class="flg">'+f[2]+'</span><small>'+f[1]+'</small></button>';}).join("");
    document.getElementById("flagClear").disabled=!cur;
    flagDlg.showModal();
  }
  function setFlag(code){var p=byId(flagTarget);if(p){if(code)p.flag=code;else delete p.flag;save();render();if(statsOpen)renderStats();}flagDlg.close();}
  document.getElementById("flagGrid").addEventListener("click",function(e){var b=e.target.closest("[data-flag]");if(b)setFlag(b.dataset.flag);});
  document.getElementById("flagClear").onclick=function(){setFlag("");};
  document.getElementById("flagNo").onclick=function(){flagDlg.close();};
  var wdDlg=document.getElementById("wdDlg");
  function wdCell(n){var i=wdSel.indexOf(n);return '<button type="button" class="'+(i>=0?'on':'')+'" data-wd="'+n+'" title="'+(n===25?'Bullseye':'Double '+n)+'">'+wdName(n)+(i>=0?'<sup>'+(i+1)+'</sup>':'')+'</button>';}
  function renderWd(){var h="";for(var n=1;n<=20;n++)h+=wdCell(n);h+=wdCell(25);document.getElementById("wdGrid").innerHTML=h;}
  function openWd(p){
    wdTarget=p.id;wdSel=(p.wd||[]).slice();
    document.getElementById("wdTxt").textContent=p.name+": bis zu zwei Doppelfelder wählen. Das zuerst gewählte ist das Wunsch-Doppel Nr. 1. Die Finish-Vorschläge steuern dann diese Felder an.";
    renderWd();wdDlg.showModal();
  }
  document.getElementById("wdGrid").addEventListener("click",function(e){
    var b=e.target.closest("[data-wd]");if(!b)return;
    var n=parseInt(b.dataset.wd,10),i=wdSel.indexOf(n);
    if(i>=0)wdSel.splice(i,1);else{wdSel.push(n);if(wdSel.length>2)wdSel.shift();}
    renderWd();
  });
  document.getElementById("wdSave").onclick=function(){var p=byId(wdTarget);if(p){p.wd=wdSel.slice();save();render();}wdDlg.close();};
  document.getElementById("wdClear").onclick=function(){wdSel=[];renderWd();};
  document.getElementById("wdNo").onclick=function(){wdDlg.close();};

  /* Aktionen */
  var addDlg=document.getElementById("addDlg"),addErr=document.getElementById("addErr"),addWdSel=[],addFlag="";
  function renderAddFlag(){
    var cur=FLAGS.filter(function(f){return f[0]===addFlag;})[0];
    document.getElementById("addFlagSum").innerHTML='Nationalflagge <small>'+(cur?'<span class="flg">'+cur[2]+'</span> '+cur[1]:'optional')+'</small>';
    document.getElementById("addFlagGrid").innerHTML=FLAGS.map(function(f){return '<button type="button" class="'+(f[0]===addFlag?'on':'')+'" data-flag="'+f[0]+'" aria-pressed="'+(f[0]===addFlag)+'"><span class="flg">'+f[2]+'</span><small>'+f[1]+'</small></button>';}).join("");
  }
  document.getElementById("addFlagGrid").addEventListener("click",function(e){var b=e.target.closest("[data-flag]");if(!b)return;addFlag=addFlag===b.dataset.flag?"":b.dataset.flag;renderAddFlag();});
  function renderAddWd(){
    var h="";
    for(var n=1;n<=21;n++){var v=n===21?25:n,i=addWdSel.indexOf(v);h+='<button type="button" class="'+(i>=0?'on':'')+'" data-wd="'+v+'" title="'+(v===25?'Bullseye':'Double '+v)+'">'+wdName(v)+(i>=0?'<sup>'+(i+1)+'</sup>':'')+'</button>';}
    document.getElementById("addWdGrid").innerHTML=h;
  }
  document.getElementById("addWdGrid").addEventListener("click",function(e){
    var b=e.target.closest("[data-wd]");if(!b)return;
    var n=parseInt(b.dataset.wd,10),i=addWdSel.indexOf(n);
    if(i>=0)addWdSel.splice(i,1);else{addWdSel.push(n);if(addWdSel.length>2)addWdSel.shift();}
    renderAddWd();
  });
  function openAdd(){
    var inp=document.getElementById("name");inp.value="";addErr.hidden=true;addWdSel=[];addFlag="";
    document.getElementById("addWdBox").open=false;document.getElementById("addFlagBox").open=false;
    newColor=nextColor();renderAddSw();renderAddWd();renderAddFlag();addDlg.showModal();
    setTimeout(function(){inp.focus();},30);
  }
  function addPlayer(){
    var inp=document.getElementById("name"),n=inp.value.trim();
    if(!n){inp.focus();return;}
    if(players.some(function(p){return p.name.toLowerCase()===n.toLowerCase();})){addErr.textContent="Diesen Namen gibt es schon.";addErr.hidden=false;inp.select();return;}
    take();
    var np={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:n,games:0,wins:0,streak:0,color:newColor};
    if(addWdSel.length)np.wd=addWdSel.slice();
    if(addFlag)np.flag=addFlag;
    players.push(np);
    addDlg.close();save();render();
  }
  document.getElementById("addBtn").onclick=addPlayer;
  document.getElementById("addNo").onclick=function(){addDlg.close();};
  document.getElementById("name").addEventListener("input",function(){addErr.hidden=true;});
  document.getElementById("name").addEventListener("keydown",function(e){if(e.key==="Enter")addPlayer();});

  document.getElementById("undo").onclick=function(){
    if(!snapshot)return;players=JSON.parse(snapshot);snapshot=null;this.disabled=true;document.getElementById("more").open=false;save();render();
  };
  var mb=document.getElementById("mute");
  function paintMute(){mb.textContent=muted?"Sound aus":"Sound an";mb.setAttribute("aria-pressed",muted);}
  mb.onclick=function(){muted=!muted;paintMute();save();};
  players.forEach(function(p,i){if(!/^#[0-9a-f]{6}$/i.test(p.color||""))p.color=PAL[i%PAL.length];});newColor=nextColor();renderAddSw();paintMute();players.forEach(trendGet);save();render();
})();

/* Hell/Dunkel-Umschalter + Mehr-Menü */
(function(){
  var root=document.documentElement,btn=document.getElementById("themeBtn"),more=document.getElementById("more"),
      mq=window.matchMedia("(prefers-color-scheme: light)"),
      SUN='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
      MOON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  function eff(){return root.dataset.theme||(mq.matches?"light":"dark");}
  function paint(){
    var light=eff()==="light";
    btn.innerHTML=light?MOON:SUN;
    var l=light?"Dark Mode einschalten":"Light Mode einschalten";btn.setAttribute("aria-label",l);btn.title=l;
    var m=document.querySelector('meta[name="theme-color"]');
    if(m)m.setAttribute("content",getComputedStyle(root).getPropertyValue("--bg").trim()||(light?"#f4f2ec":"#0d1117"));
  }
  btn.onclick=function(){
    var n=eff()==="light"?"dark":"light";root.dataset.theme=n;
    try{localStorage.setItem("sb-theme",n);}catch(e){}
    paint();
  };
  if(mq.addEventListener)mq.addEventListener("change",paint);
  document.addEventListener("click",function(e){if(more.open&&(!more.contains(e.target)||e.target.closest(".menu button")))more.open=false;});
  document.addEventListener("keydown",function(e){if(e.key==="Escape")more.open=false;});
  paint();
})();
