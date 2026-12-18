const $=s=>document.querySelector(s), main=$('main'), audio=$('audio'), dialog=$('dialog'), search=$('#search'), host=window.chrome?.webview;
if(host)$('#miniStyle').media='all';else document.body.classList.add('web');
const pickFiles=!host&&(!('webkitdirectory' in $('#picker'))||matchMedia('(pointer:coarse)').matches);
const chooseLabel=pickFiles?'Choose audio files':'Choose music folder';
if(pickFiles){const b=$('header [data-a=choose]');b.title=chooseLabel;b.setAttribute('aria-label',chooseLabel);b.lastChild.textContent='Audio files'}
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon=n=>`<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><use href="#icon-${icons[n]?n:'music'}"/></svg>`;
const btn=(a,i,label,cls='',text='')=>`<button ${/^(fav:|like$|shuffle$|repeat$)/.test(a)?`aria-pressed="${cls.includes('on')}"`:''} data-a="${a}" title="${esc(label)}" aria-label="${esc(label)}" class="${cls}">${i?icon(i):''}${text}</button>`;
const link=(a,i,text,cls='')=>btn(a,i,text,cls,`<span class="truncate">${esc(text)}</span>`);
const count=n=>`${n} song${n===1?'':'s'}`, clock=t=>Number.isFinite(t)?`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`:'0:00';
const ids=tracks=>tracks.map(t=>t.id), nav={Home:'house',Songs:'music',Albums:'disc-3',Artists:'users',Favorites:'heart',Recent:'history',Queue:'list-music'};
const cfg=Object.assign({closeToTray:true,favorites:[],recent:[],lists:[],volume:75,repeat:0,shuffle:false,sort:'Title',last:null,position:0},JSON.parse(localStorage.getItem('snack')||'{}'));
let db=new Map(), folder='', scanning=false, incoming=[], current=null, queue=[], index=-1, page='Home', group='', visible=[], limit=100, modalTrack, toastTimer, sleep, deadline, pendingTime=0, failures=0;
const get=id=>db.get(id), resolve=arr=>arr.map(get).filter(Boolean), playlist=()=>page.startsWith('pl:')?cfg.lists[+page.slice(3)]:null;
const favorite=t=>t&&cfg.favorites.includes(t.id), songTitle=t=>`${esc(t.title)}<small>${esc(t.artist)}</small>`;
const cover=t=>`<div class="cover">${t?.cover?`<img loading="lazy" alt="" src="${esc(t.cover)}">`:icon('music-2')}</div>`;
function save(){try{localStorage.setItem('snack',JSON.stringify(cfg))}catch{toast('Could not save preferences. Storage is full.')}}
function toast(msg){let t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,3600)}
function modal(title,html){dialog.innerHTML=`<div class="titlebar"><h2 class="truncate">${esc(title)}</h2>${btn('dismiss','x','Close','close')}</div>${html}`;if(!dialog.open)dialog.showModal()}
function go(dest,sub=''){page=dest;group=sub;search.value='';limit=100;main.scrollTop=0;render()}
function side(){
 const bar=$('nav');
 if(!bar.children.length)bar.innerHTML=Object.entries(nav).map(([name,i])=>link(name,i,name)).join('');
 const active=Object.keys(nav).indexOf(page);
 bar.style.setProperty('--index',Math.max(0,active));bar.classList.toggle('selected',active>=0);
 for(const b of bar.children)b.setAttribute('aria-current',b.dataset.a===page?'page':'false');
 $('#lists').innerHTML=cfg.lists.map((p,j)=>link('pl:'+j,'list-music',p.name,page==='pl:'+j?'active':'')).join('')||link('create','plus','New playlist','new');
 $('#lists .active')?.setAttribute('aria-current','page');
}
function rail(){
 const t=current, next=queue.slice(index+1,index+4);
 $('#rail').innerHTML=`<div class="line">Now playing ${btn('focus','maximize-2','Expand','plain')}</div><div class="poster">${t?.cover?`<img src="${esc(t.cover)}" alt="">`:''}</div><div class="line"><div class="truncate">${t?songTitle(t):'Nothing playing<small>Choose a song to start</small>'}</div>${t?btn('like','heart','Favorite','heart '+(favorite(t)?'on':'')):''}</div><div class="line next">Up next ${btn('Queue','list-music','View queue','plain')}</div>${next.map((id,j)=>{const s=get(id);return s?`<button class="up" data-a="jump:${index+1+j}">${cover(s)}<span class="truncate">${songTitle(s)}</span></button>`:''}).join('')||`<small>Your queue is empty</small>${link(db.size?'Songs':'choose','plus',db.size?'Browse songs':'Add music','pill')}`}`;
}
function home(){
 const t=current||get(cfg.recent.find(id=>db.has(id))), ready=db.size>0;
 const headline=!ready?'Your music,<br><span>your way.</span>':t?`<b>${esc(t.title)}</b>`:'Ready to listen?';
 const desc=scanning?`Scanning your folder · ${count(incoming.length)}`:!ready?(pickFiles?'Select songs to start listening.':'Choose a folder to start listening.'):t?esc(t.artist):`${count(db.size)} in your library`;
 const action=scanning?link('Songs','audio-lines','Scanning…','pill'):!ready?link('choose','folder-plus',chooseLabel,'primary'):t?link('toggle',audio.paused?'play':'pause',audio.paused?'Resume':'Pause','primary fill'):link('mix','shuffle','Shuffle library','primary');
 const picks=[['Favorites','heart','Favorites'],['Recent','history','Recently played'],['Songs','music-2','All songs'],['Albums','disc-3','Albums']];
 const recent=resolve(cfg.recent).slice(0,4);
 visible=recent;
 const shelves=recent.length?recent.map((s,j)=>['song:'+j,s.title,s.artist,s.cover]):[['mix','Shuffle all','Your library'],['create','New playlist','Start a collection'],['Artists','Artists','Browse by artist'],['choose','Add music',pickFiles?'Select files':'Choose a folder']];
 main.innerHTML=`<div class="hero glass-surface"><div class="intro"><div class="eyebrow">${icon('audio-lines')}${t?(audio.paused?'Last played':'Now playing'):'SNACK music'}</div><h1>${headline}</h1><p class="truncate">${desc}</p>${action}</div><div class="art"><div class="vinyl"></div><div class="sleeve">${t?.cover?`<img alt="" src="${esc(t.cover)}">`:''}</div><div class="spark s1"></div><div class="spark s2"></div><div class="spark s3"></div></div></div><div class="quick">${picks.map(([a,i,label])=>link(a,i,label,'chip')).join('')}</div><div class="line shelfTitle"><h2>${recent.length?'Jump back in':'Explore your library'}</h2>${link(recent.length?'Recent':'Songs','',recent.length?'Show all':'All songs','plain')}</div><div class="shelf">${shelves.map(([a,title,sub,url],j)=>`<button class="albumArt" data-a="${a}"><div><img src="${esc(url||'land'+j+'.webp')}" alt="">${icon(a==='create'||a==='choose'?'plus':a==='Artists'?'users':'play')}</div><b>${esc(title)}</b><small>${esc(sub)}</small></button>`).join('')}</div>`;
}
const cmp=(a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'});
function library(){return [...db.values()].sort((a,b)=>{switch(cfg.sort){case 'Artist':return cmp(a.artist,b.artist)||cmp(a.album,b.album)||a.track-b.track;case 'Album':return cmp(a.album,b.album)||a.track-b.track;case 'Newest':return b.added-a.added;case 'Duration':return b.duration-a.duration;default:return cmp(a.title,b.title)}})}
const groupKey=t=>page==='Artists'?t.artist:t.album;
function render(){
 side();rail();main.className=page==='Home'?'home':'glass-surface';
 if(page==='Home'){home();return}
 const query=search.value.toLowerCase().trim(),pl=playlist();let title=pl?.name||group||page;
 let list=page==='Favorites'?resolve(cfg.favorites):page==='Recent'?resolve(cfg.recent):page==='Queue'?resolve(queue):pl?resolve(pl.ids):library();
 if(page==='Search')list=list.filter(t=>`${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(query));
 const grouping=page==='Albums'||page==='Artists';
 if(grouping&&group)list=list.filter(t=>groupKey(t)===group).sort((a,b)=>cmp(a.album,b.album)||a.track-b.track);
 const grouped=grouping&&!group;
 let options=group?btn(page,'chevron-left','Back to '+page,'pill'):'';
 if(page==='Songs'||page==='Search')options+=`<select id="order" title="Sort songs">${['Title','Artist','Album','Newest','Duration'].map(x=>`<option ${x===cfg.sort?'selected':''}>${x}</option>`).join('')}</select>`;
 if(pl)options+=btn('rename','pencil','Rename playlist')+btn('delete','trash-2','Delete playlist');
 if(page==='Recent'||page==='Queue')options+=btn('clear','trash-2','Clear '+page.toLowerCase());
 if(list.length&&!grouped)options+=btn('mix','shuffle','Shuffle play','pill')+link('all','play','Play all','primary fill');
 const seconds=list.reduce((s,t)=>s+t.duration,0);
 main.innerHTML=`<div class="titlebar"><div style="min-width:0"><h1 class="truncate">${esc(title)}</h1><small>${scanning?`Scanning · ${incoming.length} found`:count(list.length)+(seconds>60?' · '+Math.floor(seconds/60)+' min':'')}</small></div><div class="actions">${options}</div></div>`;
 visible=list;
 if(!list.length){
 const msg=!db.size?(pickFiles?'Select audio files from your device.':'Choose a folder containing your local music.'):page==='Search'?'Try another title, artist or album.':page==='Favorites'?'Tap the heart on a song to save it here.':page==='Recent'?'Songs you play will show up here.':pl?'Use the three dots beside a song to add it.':'Play a song or add one from the song menu.';
 main.insertAdjacentHTML('beforeend',`<div class="blank">${icon(nav[page]||'list-music')}<h2>${scanning?'Scanning music…':page==='Search'?'No matches':'No songs here yet'}</h2><p>${msg}</p>${!db.size?link('choose','folder-plus',chooseLabel,'primary'):link('Songs','music','Browse songs','pill')}</div>`);return}
 if(grouped){
 const map=new Map();for(const t of list){const key=groupKey(t);if(!map.has(key))map.set(key,{t,n:0});map.get(key).n++}
 visible=[...map].sort((a,b)=>cmp(a[0],b[0]));main.insertAdjacentHTML('beforeend',`<div class="groups">${visible.slice(0,limit).map(([key,{t,n}],j)=>`<button class="group" data-a="group:${j}">${cover(t)}<b>${esc(key)}</b><small>${count(n)}</small></button>`).join('')}</div>`);
 }else main.insertAdjacentHTML('beforeend',list.slice(0,limit).map((t,j)=>`<div class="row ${t===current&&(page!=='Queue'||index===j)?'current':''}" data-a="song:${j}">${cover(t)}<button class="meta" data-a="song:${j}"><span class="truncate">${songTitle(t)}</span></button><span class="album">${esc(t.album)}</span>${btn('fav:'+j,'heart','Toggle favorite','heart '+(favorite(t)?'on':''))}<time>${t.duration?clock(t.duration):'–:––'}</time>${btn('more:'+j,'ellipsis','Song options')}</div>`).join(''));
 if(visible.length>limit)main.insertAdjacentHTML('beforeend',link('moreRows','plus','Show more','more pill'));
}
function transport(){
 const t=current;
 $('#playing').innerHTML=cover(t)+`<div class="meta">${t?songTitle(t):'Not playing<small>Select a song</small>'}</div>`+(t?btn('like','heart','Toggle favorite','heart '+(favorite(t)?'on':'')):'');
 $('#keys').innerHTML=btn('shuffle','shuffle','Shuffle',cfg.shuffle?'on':'')+btn('prev','skip-back','Previous','fill')+btn('toggle',audio.paused?'play':'pause',audio.paused?'Play':'Pause','primary play fill')+btn('next','skip-forward','Next','fill')+btn('repeat',cfg.repeat===2?'repeat-1':'repeat',['Repeat off','Repeat all','Repeat one'][cfg.repeat],cfg.repeat?'on':'');
 $('#speaker').setAttribute('aria-pressed',String(audio.muted||!audio.volume));
 $('#speaker').innerHTML=icon(audio.muted||!audio.volume?'volume-x':'volume-2');
 $('#volume').value=audio.muted?0:cfg.volume;paint($('#volume'));tick();
 if(dialog.open&&$('#focusTitle'))focusView();
}
function tick(){syncWidget();let d=audio.duration||current?.duration||0;$('#elapsed').textContent=clock(audio.currentTime);$('#length').textContent=clock(d);$('#seek').value=d?audio.currentTime/d*1000:0;paint($('#seek'))}
function paint(r){r.style.setProperty('--p',r.value/r.max*100+'%')}
function shuffle(arr){for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}return arr}
function start(list,pos=0,mix=cfg.shuffle){
 if(!list.length){if(!db.size)command('choose');return}
 queue=ids(list);if(mix){let first=queue.splice(pos,1)[0];shuffle(queue);queue.unshift(first);pos=0}load(pos);
}
function load(pos,play=true){
 const t=get(queue[pos]);if(!t)return;
 index=pos;current=t;pendingTime=play?0:cfg.position;cfg.last=t.id;audio.src=t.url||t.id;
 if(play){cfg.position=0;save();resume()}else audio.load();
 if('mediaSession' in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist,album:t.album});
 transport();render();
}
function resume(){audio.play().catch(e=>{if(e.name==='NotAllowedError')toast('Press Play to start listening.')})}
function toggle(){if(!current){if(queue.length)load(0);else start(library());return}if(audio.paused)resume();else audio.pause()}
function step(delta,auto=false){
 if(!queue.length){start(library());return}
 if(delta<0&&audio.currentTime>4){audio.currentTime=0;return}
 if(auto&&cfg.repeat===2){audio.currentTime=0;resume();return}
 let n=index+delta;if(n>=queue.length&&auto&&!cfg.repeat){audio.pause();audio.currentTime=0;cfg.position=0;save();return}
 load((n+queue.length)%queue.length);
}
audio.onended=()=>step(1,true);audio.ontimeupdate=tick;
audio.onloadedmetadata=()=>{if(!current)return;current.duration=audio.duration;if(pendingTime&&pendingTime<audio.duration)audio.currentTime=pendingTime;pendingTime=0;tick()};
audio.onplaying=()=>{if(!current)return;failures=0;cfg.recent=[current.id,...cfg.recent.filter(id=>id!==current.id)].slice(0,100);save();transport();render()};
audio.onpause=()=>{transport();if(page==='Home')home();remember()};
audio.onerror=()=>{if(!current||!audio.getAttribute('src'))return;toast('Cannot play '+current.title+'. Check the file or codec.');if(++failures<Math.min(5,queue.length)&&index+1<queue.length)load(index+1);else transport()};
function remember(){if(current&&audio.readyState&&!pendingTime){cfg.position=audio.currentTime;save()}}
setInterval(()=>{if(!audio.paused)remember()},5000);window.addEventListener('pagehide',remember);
$('#seek').oninput=e=>{if(Number.isFinite(audio.duration))audio.currentTime=e.target.value/1000*audio.duration;tick()};
function setVolume(v){cfg.volume=Math.min(100,Math.max(0,+v));audio.muted=false;audio.volume=cfg.volume/100;save();transport()}
$('#volume').oninput=e=>setVolume(e.target.value);
function heart(t){if(!t)return;cfg.favorites=favorite(t)?cfg.favorites.filter(id=>id!==t.id):[t.id,...cfg.favorites];save();transport();render()}
function focusView(){if(!current){toast('Select a song first.');return}modal('Now playing',`<div id="focusTitle" class="center">${cover(current)}<h2>${esc(current.title)}</h2><p>${esc(current.artist)} · ${esc(current.album)}</p><div class="actions">${$('#keys').innerHTML}</div></div>`)}
function settings(){modal('Settings',`<h3>Local music</h3><p>${esc(folder||'No music selected')}</p>${link('choose','folder-open',chooseLabel)}${host&&folder?link('refresh','refresh-cw','Rescan folder'):''}${host?link('tray','minus','Close to tray: '+(cfg.closeToTray?'On':'Off')):''}${host?link('widget','square',(cfg.widget?'Hide':'Show')+' desktop widget'):''}${link('timer','timer',deadline?'Sleep at '+new Date(deadline).toLocaleTimeString():'Sleep timer')}${link('shortcuts','keyboard','Keyboard shortcuts')}<small>SNACK Music 1.0 · Local playback</small>`)}
function nameList(rename=false,track=null){
 modal(rename?'Rename playlist':'New playlist',`<form><input id="name" aria-label="Playlist name" placeholder="Playlist name" required maxlength="70" value="${rename?esc(playlist().name):''}"><button type="submit" class="primary">${rename?'Save':'Create playlist'}</button></form>`);$('#name').focus();
 $('dialog form').onsubmit=e=>{e.preventDefault();const name=$('#name').value.trim();if(!name)return;if(rename)playlist().name=name;else cfg.lists.push({name,ids:track?[track.id]:[]});save();dialog.close();if(!rename&&!track)go('pl:'+(cfg.lists.length-1));else render();if(track)toast('Added to '+name)};
}
function details(j){modalTrack=visible[j];const t=modalTrack;modal(t.title,`<p>${esc(t.artist)} · ${esc(t.album)} · ${esc(t.format)}</p>${link('playNext','list-start','Play next')}${link('append','list-end','Add to queue')}${link('pickList','list-plus','Add to playlist')}${playlist()||page==='Queue'&&j!==index?link('remove:'+j,'trash-2','Remove from '+(playlist()?'playlist':'queue')):''}`)}
function command(cmd){dialog.close();if(host)host.postMessage(cmd);else if(['choose','refresh'].includes(cmd))$('#picker').click()}
let widgetTrack,widgetCover;
function syncWidget(force=false){
 if(!host||!cfg.widget)return;
 if(force||widgetTrack!==current||widgetCover!==current?.cover){
  widgetTrack=current;widgetCover=current?.cover;
  host.postMessage('widget:'+JSON.stringify({title:current?.title||'SNACK music',artist:current?.artist||'Press play to get started',cover:widgetCover}));
 }
 host.postMessage('widget:'+JSON.stringify({playing:!audio.paused&&!audio.ended,liked:!!favorite(current),time:audio.currentTime,duration:audio.duration||current?.duration||0}));
}
function setWidget(on){
 cfg.widget=on;save();host.postMessage(on?'widgetOn':'widgetOff');
 if(dialog.open&&dialog.querySelector('[data-a=widget]'))settings();
}
function configureTray(){
 const close=$('#window [data-a=close]');
 close.title=cfg.closeToTray?'Close to system tray':'Exit SNACK Music';
 close.setAttribute('aria-label',close.title);
 host.postMessage(cfg.closeToTray?'trayOn':'trayOff');
}
function message(m){
 if(['toggle','prev','next'].includes(m.trayAction)){action(m.trayAction);return}
 if(m.widgetAction){
  const a=m.widgetAction;
  if(a==='ready')syncWidget(true);
  else if(a==='hide')setWidget(false);
  else if(['toggle','prev','next','like'].includes(a))action(a);
  else if(a.startsWith('seek:')&&Number.isFinite(audio.duration)){
   const ratio=Number(a.slice(5));if(ratio>=0&&ratio<=1)audio.currentTime=audio.duration*ratio;
  }
  return;
 }
 if(m.overlayClosed){setOverlay(false);return}
 if(m.error){scanning=false;toast(m.error);render();return}if(m.warning)toast(m.warning);
 if(m.scanning){scanning=true;incoming=[];folder=m.folder;render()}
 if(m.batch){incoming.push(...m.batch);if(page==='Home')home()}
 if(m.done){
 scanning=false;const old=db;db=new Map(incoming.map(t=>[t.id,t]));incoming=[];
 if(current&&get(current.id)&&!current.url){let n=queue.slice(0,index).filter(get).length;queue=queue.filter(get);index=n;current=get(current.id)}else{
 remember();current=null;index=-1;queue=[];audio.pause();audio.removeAttribute('src');audio.load();
 if(get(cfg.last)){queue=ids(library());load(queue.indexOf(cfg.last),false)}
 }
 for(let t of old.values())if(t.url)URL.revokeObjectURL(t.url);
 transport();render();if(!db.size)toast('No supported audio files found.');
 }
}
const pathOf=f=>f.webkitRelativePath||'Music/'+f.name;
if(pickFiles){$('#picker').removeAttribute('webkitdirectory');$('#picker').accept='audio/*'}
$('#picker').onchange=e=>{
 const files=Array.from(e.target.files);if(!files.length)return;message({scanning:true,folder:pathOf(files[0]).split('/')[0]});
 message({batch:files.filter(f=>/\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|webm)$/i.test(f.name)).map(f=>({id:pathOf(f),url:URL.createObjectURL(f),title:f.name.replace(/\.[^.]*$/,''),artist:'Unknown artist',album:pathOf(f).split('/').at(-2),duration:0,added:f.lastModified,format:f.name.split('.').pop().toUpperCase()}))});message({done:true});e.target.value='';
};
function action(a){
 const j=Number(a.split(':')[1]);if(nav[a]||a.startsWith('pl:'))return go(a);
 switch(a.split(':')[0]){
 case 'close':case 'min':case 'max':case 'choose':case 'refresh':return command(a);
 case 'jump':load(j);break;
 case 'group':return go(page,visible[j][0]);case 'song':if(page==='Queue')load(j);else start(visible,j);break;
 case 'all':start(visible,0,false);break;case 'mix':{let list=page==='Home'?library():visible;start(list,Math.floor(Math.random()*list.length),true);break}
 case 'fav':heart(visible[j]);break;case 'like':heart(current);break;
 case 'toggle':toggle();break;case 'prev':step(-1);break;case 'next':step(1);break;
 case 'repeat':cfg.repeat=(cfg.repeat+1)%3;save();transport();break;
 case 'shuffle':cfg.shuffle=!cfg.shuffle;if(cfg.shuffle)queue=queue.slice(0,index+1).concat(shuffle(queue.slice(index+1)));else queue=queue.slice(0,index+1).concat(queue.slice(index+1).sort((x,y)=>cmp(get(x).title,get(y).title)));save();transport();render();break;
 case 'mute':if(!audio.volume)setVolume(50);else audio.muted=!audio.muted;transport();break;
 case 'focus':focusView();break;case 'moreRows':limit+=100;render();break;
 case 'create':nameList();break;case 'rename':nameList(true);break;
 case 'delete':modal('Delete playlist?',`<p>${esc(playlist().name)} will be removed. Your files stay untouched.</p>`+link('confirm','trash-2','Delete playlist','primary'));break;
 case 'confirm':cfg.lists.splice(+page.slice(3),1);save();dialog.close();go('Home');break;
 case 'clear':if(page==='Recent'){cfg.recent=[];save()}else{queue=current?[current.id]:[];index=current?0:-1}render();break;
 case 'more':details(j);break;
 case 'playNext':case 'append':queue.splice(a==='append'?queue.length:index+1,0,modalTrack.id);dialog.close();toast(a==='append'?'Added to queue':'Playing next');render();break;
 case 'remove':if(playlist()){playlist().ids=playlist().ids.filter(id=>id!==modalTrack.id);save()}else{queue.splice(j,1);if(j<index)index--}dialog.close();render();break;
 case 'pickList':modal('Add to playlist',link('createWith','plus','New playlist')+cfg.lists.map((p,k)=>link('add:'+k,'list-music',p.name)).join(''));break;
 case 'createWith':nameList(false,modalTrack);break;case 'add':{let pl=cfg.lists[j];if(!pl.ids.includes(modalTrack.id)){pl.ids.push(modalTrack.id);save();toast('Added to '+pl.name)}else toast('Already in playlist');dialog.close();render();break}
 case 'tray':cfg.closeToTray=!cfg.closeToTray;save();configureTray();settings();break;
 case 'widget':dialog.close();setWidget(!cfg.widget);break;
 case 'overlay':setOverlay(!cfg.overlay);break;
 case 'settings':settings();break;case 'dismiss':dialog.close();break;
 case 'timer':modal('Sleep timer',[15,30,45,60,90,0].map(n=>link('sleep:'+n,'timer',n?n+' minutes':'Turn off')).join(''));break;
 case 'sleep':clearTimeout(sleep);deadline=j?Date.now()+j*60000:0;if(j)sleep=setTimeout(()=>{audio.pause();deadline=0},j*60000);dialog.close();toast(j?'Pausing in '+j+' minutes':'Sleep timer off');break;
 case 'shortcuts':modal('Keyboard shortcuts','<p>Space · Play or pause<br>Left / right · Seek 5 seconds<br>Ctrl + left / right · Previous / next<br>Up / down · Volume<br>M · Mute<br>Ctrl + F · Search<br>'+(host?'Ctrl + W · Desktop widget<br>':'')+'Ctrl + O · Choose music<br>Escape · Close or clear search</p>');break;
 }
}
document.addEventListener('click',e=>{const target=e.target.closest('[data-a]');if(target)action(target.dataset.a)});
document.addEventListener('change',e=>{if(e.target.id==='order'){cfg.sort=e.target.value;save();render()}});
search.oninput=()=>{page=search.value?'Search':'Songs';group='';limit=100;main.scrollTop=0;render()};
document.onkeydown=e=>{
 if(dialog.open)return;if(e.ctrlKey&&e.code==='KeyF'){e.preventDefault();search.select();return}
 if(e.code==='Escape'){if(search.value)go('Songs');search.blur();return}
 if(e.target.matches('input,select')||(e.code==='Space'&&e.target.closest('button')))return;
 switch(e.code){case 'Space':toggle();break;case 'ArrowLeft':case 'ArrowRight':{const d=e.code==='ArrowLeft'?-1:1;if(e.ctrlKey)step(d);else if(current)audio.currentTime=Math.max(0,audio.currentTime+d*5);break}case 'ArrowUp':case 'ArrowDown':setVolume(cfg.volume+(e.code==='ArrowUp'?5:-5));break;case 'KeyM':action('mute');break;case 'KeyW':if(e.ctrlKey&&host)action('widget');else return;break;case 'KeyO':if(e.ctrlKey)command('choose');else return;break;default:return}e.preventDefault();
};
for(const b of document.querySelectorAll('button[title]'))b.setAttribute('aria-label',b.title);
for(const i of document.querySelectorAll('[data-i]'))i.innerHTML=icon(i.dataset.i);
if('mediaSession' in navigator){for(const [k,fn] of Object.entries({play:()=>current?resume():toggle(),pause:()=>audio.pause(),nexttrack:()=>step(1),previoustrack:()=>step(-1)}))navigator.mediaSession.setActionHandler(k,fn)}
if(host){$('#window').innerHTML=btn('overlay','audio-lines','Always-on-top music overlay')+btn('min','minus','Minimize')+btn('max','square','Maximize or restore')+btn('close','x','Close');host.addEventListener('message',e=>message(e.data))}
let waveContext,waveSource,waveTimer,lastOverlay,resizeEnd;
window.addEventListener('resize',()=>{
 document.body.classList.add('resizing');clearTimeout(resizeEnd);
 resizeEnd=setTimeout(()=>document.body.classList.remove('resizing'),145);
});
function stopWave(){
 clearInterval(waveTimer);
 if(waveSource){waveSource.disconnect();waveSource.mediaStream.getTracks().forEach(t=>t.stop());waveSource=null}
 if(waveContext){waveContext.close();waveContext=null}
}
function syncOverlay(){
 if(!host||!cfg.overlay)return;
 const playing=current&&!audio.paused&&!audio.ended&&audio.readyState>=2;
 const fields=JSON.stringify([current?.title||'SNACK music',current?.artist||'Choose a song',playing?'NOW PLAYING':current?'PAUSED':'IDLE']);
 if(lastOverlay!==fields){host.postMessage('track:'+fields);lastOverlay=fields}
 if(!playing){stopWave();return}
 if(waveSource)return;
 try{
  // Analyse a copy, never reroute the player's output.
  waveContext=new AudioContext();waveContext.resume();
  waveSource=waveContext.createMediaStreamSource(audio.captureStream());
  const analyser=waveContext.createAnalyser();analyser.fftSize=2048;waveSource.connect(analyser);
  const samples=new Float32Array(2048);
  waveTimer=setInterval(()=>{
   analyser.getFloatTimeDomainData(samples);
   let bars='';
   for(let i=0;i<60;i++){
    let peak=0;
    for(let n=i*32;n<i*32+32;n++)peak=Math.max(peak,Math.abs(samples[n]));
    bars+=String.fromCharCode(65+Math.min(11,Math.round(peak*24)));
   }
   host.postMessage('wave:'+bars);
  },50);
 }catch{stopWave();toast('Waveform unavailable for this track.')}
}
function setOverlay(on){
 cfg.overlay=on;save();lastOverlay=null;
 const button=$('[data-a=overlay]');button.classList.toggle('on',on);button.setAttribute('aria-pressed',String(on));
 if(on)syncOverlay();else{stopWave();host.postMessage('overlayOff')}
}
for(const event of ['playing','pause','ended','loadedmetadata','emptied','error'])audio.addEventListener(event,syncOverlay);
audio.addEventListener('loadstart',()=>{stopWave();syncOverlay()});
if(host)configureTray();
if(host&&cfg.widget)host.postMessage('widgetOn');
if(host)setOverlay(!!cfg.overlay);
audio.volume=cfg.volume/100;render();transport();command('ready');
