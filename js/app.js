const $ = selector => document.querySelector(selector);
const paths = {
 chat:'M20 14a4 4 0 0 1-4 4H9l-6 4V7a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4z M8 9h8 M8 13h5',
 games:'M8 6h8q4 0 5 7l1 5q-1 5-7-2H9q-6 7-7 2l1-5q1-7 5-7M6 11h4m-2-2v4m7-1h.2m2-2h.2',
 rank:'M7 3h10v5q0 7-5 7T7 8zM7 5H3q0 7 6 7m8-7h4q0 7-6 7m-3 3v5m-4 1h8',
 profile:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21q0-8 8-8t8 8z',
 smile:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 14q4 6 8 0M9 9h.1m5.9 0h.1',
 send:'M21 3 3 10l8 3 3 8zM11 13 21 3',
 people:'M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21q0-8 8-8t8 8M18 4q6 4 0 7m1 3q3 1 3 6'
};
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>';
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
document.querySelectorAll('.brand').forEach(el=>el.innerHTML='<i>✦</i>Friends<span>Hub</span>');
$('#smile').innerHTML=icon('smile');
$('#arrow').innerHTML=icon('send');
$('#people').innerHTML=icon('people');
const faces=['🐱','🐶','🦊','🐼','🐸','🚀','🎮','🌙'];
const me={name:'',face:'🚀',best:0,wins:0};
let friends=[],users=[],page=0,db,uid,channel,interval,connected=false,alive=false;
const messages=new Map();
const points=u=>u.best+20*u.wins;
const avatar=u=>'<span class="avatar a'+faces.indexOf(u.face)+'">'+u.face+'</span>';
function picker(el,face){
 el.innerHTML=faces.map(f=>'<button type="button" aria-pressed="'+(face===f)+'">'+f+'</button>').join('');
 el.onclick=e=>{if(e.target.matches('button'))picker(el,e.target.textContent)};
}
const chosen=el=>el.querySelector('[aria-pressed=true]').textContent;
function authTab(reg){
 $('#password').autocomplete=reg?'new-password':'current-password';
 $('#status').textContent='';
 $('#inTab').classList.toggle('active',!reg);
 $('#upTab').classList.toggle('active',reg);
 $('fieldset').hidden=$('fieldset').disabled=!reg;
 $('#submit').textContent=reg?'Создать аккаунт':'Войти';
}
picker($('.avatars'),me.face);
$('#inTab').onclick=()=>authTab(false);
$('#upTab').onclick=()=>authTab(true);
function modal(html){
 $('#details').innerHTML=html;
 $('dialog').showModal();
}
$('#close').onclick=()=>$('dialog').close();
const tabs=['Чат','Игры','Рейтинг','Профиль'];
const titles=['Общий чат','Игры','Рейтинг','Мой профиль'];
const view=$('#view');
$('nav').innerHTML=tabs.map((name,i)=>'<button>'+icon(['chat','games','rank','profile'][i]) +name+'</button>').join('');
const nav=[...document.querySelectorAll('nav button')];
nav.forEach((b,i)=>b.onclick=()=>go(i));
$('#people').onclick=()=>modal(roster());
$('#me').onclick=()=>go(3);
function go(i){
 pauseSnake();
 page=i;
 if(i===1)mode='menu';
 nav.forEach((b,k)=>b.classList.toggle('active',k===i));
 $('#me').innerHTML=avatar(me)+'<div><strong>'+esc(me.name)+'</strong><small>В сети</small></div>'+icon('profile');
 $('header h2').textContent=titles[i];
 $('#send').hidden=i!==0;
 $('#emoji').hidden=true;
 view.className=['chat','games','rank','profile'][i];
 view.scrollTop=0;
 [chat,games,ranking,profile][i]();
}
function line([u,s,d]){
 const time=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
 return '<div class="line">'+avatar(u)+'<div><b>'+esc(u.name)+'</b>'+(u===me?' <em>вы</em>':'')+'<time>'+time+'</time><p>'+esc(s)+'</p></div></div>';
}
$('#smile').onclick=()=>$('#emoji').hidden=!$('#emoji').hidden;
$('#emoji').innerHTML=['🔥','😂','❤️','👍','🎮','😎','👋','✨'].map(f=>'<button type="button">'+f+'</button>').join('');
$('#emoji').onclick=e=>{
 if(e.target.matches('button')){
  const field=$('#message');
  if(field.value.length+e.target.textContent.length<=2000)field.value+=e.target.textContent;
  field.focus();
  $('#emoji').hidden=true;
 }
};
function profile(){
 view.innerHTML='<form id="edit"><h3>Аватарка</h3><div class="avatars"></div><label>Никнейм<input required maxlength="24" minlength="2"></label><button class="primary">Сохранить</button><small role="status"></small><div id="personal">'+personal()+'</div></form>';
 const field=$('#edit input');
 field.value=me.name;
 picker($('#edit .avatars'),me.face);
 $('#edit').onsubmit=e=>{
  e.preventDefault();
  if(field.value.trim().length<2){$('#edit small').textContent='Введи минимум два символа';return}
  return saveProfile(field.value.trim(),chosen($("#edit .avatars")));
 };
}

// Supabase Auth. Служебный адрес не используется для рассылки писем.
const loginEmail=login=>login.trim().toLowerCase()+'@example.com';
function feedback(error){
 const s=(error.message||'').toLowerCase();
 if(error.status===429)return 'Слишком много попыток. Подожди несколько минут.';
 if(s.includes('invalid login'))return 'Проверь логин и пароль.';
 if(s.includes('already registered'))return 'Логин занят. Выбери другой или войди.';
 if(s.includes('email not confirmed'))return 'Почта не подтверждена. Обратись к владельцу проекта.';
 if(s.includes('database error'))return 'Проверь срок и код приглашения. Никнейм тоже должен быть свободен.';
 if(s.includes('password'))return 'Выбери более сложный пароль.';
 if(error.code==='23505')return 'Этот никнейм уже занят.';
 if(error.local)return error.message;
 return 'Не удалось подключиться. Проверь интернет, адрес проекта и публичный ключ.';
}
function fail(message){throw Object.assign(new Error(message),{local:true})}
function result({data,error}){if(error)throw error;return data}
function busy(value){
 for(const el of [$('#submit'),$('#inTab'),$('#upTab')])el.disabled=value;
}
$('#auth').onsubmit=async e=>{
 e.preventDefault();
 if(!db||$('#submit').disabled)return;
 busy(true);
 const status=$('#status');
 status.textContent='Подключение…';
 try{
  const args={email:loginEmail($('#username').value),password:$('#password').value};
  const reg=!$('fieldset').disabled;
  if(reg){
   const code=$('#invite').value.trim(), nickname=$('#nickname').value.trim();
   if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(code))fail('Вставь код приглашения целиком, вместе с дефисами.');
   if(nickname.length<2)fail('Никнейм должен содержать минимум два символа.');
   args.options={data:{invite_code:code,nickname,avatar:chosen($('.avatars'))}};
  }
  const data=result(await (reg?db.auth.signUp(args):db.auth.signInWithPassword(args)));
  if(!data.session)fail('В Supabase включено подтверждение почты. Сообщи владельцу проекта. Не повторяй регистрацию.');
  $('#auth').reset();
  await start(data.session);
 }catch(err){status.textContent=feedback(err)}
 finally{busy(false)}
};
async function init(){
 if(!window.supabase){$('#status').textContent='Библиотека Supabase не загрузилась. Проверь подключение и обнови страницу.';return}
 busy(true);
 try{
  db=window.supabase.createClient(PROJECT_URL,PUBLIC_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  db.auth.onAuthStateChange((event,session)=>{
   if(uid&&(event==='SIGNED_OUT'||(session&&session.user.id!==uid)))location.reload();
  });
  const {session}=result(await db.auth.getSession());
  $('#status').textContent='';
  if(session)await start(session);
 }catch(err){$('#status').textContent=feedback(err)}
 finally{busy(!db)}
}
$('#exit').onclick=async()=>{
 $('#exit').disabled=true;
 try{
  result(await db.auth.signOut({scope:'local'}));
  location.reload();
 }catch(err){notice('Не удалось выйти. Проверь соединение и повтори выход.');$('#exit').disabled=false}
};
function notice(text=''){
 $('#notice').textContent=text;
 $('#notice').hidden=!text;
}
function roster(){
 const count=friends.filter(u=>u.online).length;
 return '<h4>Друзья · '+count+' в сети</h4>'+(friends.map(u=>'<div class="friend">'+avatar(u)+esc(u.name)+'<i class="'+(u.online?'online':'')+'" title="'+(u.online?'В сети':'Не в сети')+'"></i></div>').join('')||'<small>Здесь появятся друзья после регистрации.</small>');
}
async function loadPeople(){
 const rows=result(await db.from('profiles').select('id,nickname,avatar,last_seen').order('nickname'));
 if(!rows.some(r=>r.id===uid))fail('Профиль недоступен. Проверь настройки базы данных.');
 const before=JSON.stringify(users.map(u=>[u.id,u.name,u.face]));
 users=rows.map(r=>Object.assign(r.id===uid?me:{best:0,wins:0},{
  id:r.id,name:r.nickname,face:faces.includes(r.avatar)?r.avatar:'🐱',
  online:r.id===uid||Date.now()-Date.parse(r.last_seen)<125000
 }));
 applyStats();
 friends=users.filter(u=>u!==me).sort((a,b)=>Number(b.online)-Number(a.online));
 $('#friends').innerHTML=roster();
 if($('#details .friend'))$('#details').innerHTML=roster();
 if(alive&&before!==JSON.stringify(users.map(u=>[u.id,u.name,u.face]))){
  if(page===0)chat('keep');
  if(page===2)ranking();
 }
}
async function saveProfile(nickname,face){
 const button=$('#edit .primary'),status=$('#edit small');
 button.disabled=true;
 try{
  result(await db.from('profiles').update({nickname,avatar:face}).eq('id',uid).select('id').single());
  await loadPeople();
  if(page===3){go(3);$('#edit small').textContent='Профиль сохранён'}
 }catch(err){status.textContent=feedback(err)}
 finally{button.disabled=false}
}

// История и подписка. Map устраняет повторы между ответом INSERT и Realtime.
let older=false,loaded=false;
const ordered=()=>[...messages.values()].sort((a,b)=>a.id-b.id);
function chat(mode='end'){
 if(page!==0)return;
 const top=view.scrollTop,height=view.scrollHeight;
 const atEnd=height-top-view.clientHeight<70;
 let html='<div class="banner"><h1>Своя компания</h1><p>Чат для своих</p></div>';
 if(older)html+='<button id="older">Показать предыдущие сообщения</button>';
 if(!messages.size)html+='<p>'+(loaded?'Здесь пока тихо. Напиши первым!':'Загрузка сообщений…')+'</p>';
 const authors=new Map(users.map(u=>[u.id,u]));
 let day='';
 for(const m of ordered()){
  const d=new Date(m.created_at),label=d.toLocaleDateString('ru-RU');
  if(day!==label){
   day=label;
   html+='<div class="divider">'+(day===new Date().toLocaleDateString('ru-RU')?'Сегодня':day)+'</div>';
  }
  html+=line([authors.get(m.author_id)||{name:'Участник',face:'🐱'},m.body,d]);
 }
 view.innerHTML=html;
 if($('#older'))$('#older').onclick=async e=>{
  e.target.disabled=true;
  try{await historyPage(true)}catch{notice('Не удалось загрузить историю. Попробуй ещё раз.');e.target.disabled=false}
 };
 view.scrollTop=mode==='prepend'?top+view.scrollHeight-height:mode==='keep'&&!atEnd?top:view.scrollHeight;
}
async function historyPage(previous=false){
 let query=db.from('messages').select('id,author_id,body,created_at');
 if(previous)query=query.lt('id',ordered()[0].id);
 const rows=result(await query.order('id',{ascending:false}).limit(51));
 const first=!loaded;
 if(previous||first)older=rows.length>50;
 let changed=false;
 // После долгого отключения заполняем пропуск между старой и новой лентой.
 if(!previous&&!first&&rows.length===51&&!rows.some(m=>messages.has(m.id))){
  messages.clear();older=true;
 }
 for(const m of rows.slice(0,50)){
  if(!messages.has(m.id))changed=true;
  messages.set(m.id,m);
 }
 loaded=true;
 if(changed||first||previous)chat(previous?'prepend':first?'end':'keep');
}
function receive(m,own=false){
 if(!alive||!m?.id)return;
 const fresh=!messages.has(m.id);
 messages.set(m.id,m);
 if(fresh||own)chat(own?'end':'keep');
 if(!users.some(u=>u.id===m.author_id))loadPeople().catch(()=>{});
}
$('#send').onsubmit=async e=>{
 e.preventDefault();
 const field=$('#message'),draft=field.value,body=draft.trim();
 if(!body||$('#arrow').disabled)return;
 $('#arrow').disabled=true;
 $('#emoji').hidden=true;
 try{
  const m=result(await db.from('messages').insert({body}).select().single());
  if(field.value===draft)field.value='';
  receive(m,true);
  notice();
  if(page===0)field.focus();
 }catch{notice('Нет подтверждения отправки. Проверь ленту перед повтором.')}
 finally{$('#arrow').disabled=false}
};
let syncing=false,lastPulse=0,lastPeople=0,lastHistory=0;
async function sync(force=false){
 if(syncing||!alive||document.hidden)return;
 syncing=true;
 const now=Date.now();
 try{
  if(force||now-lastPulse>=60000){result(await db.rpc('heartbeat'));lastPulse=now}
  if(force||now-lastHistory>=(connected?60000:5000)){await historyPage();lastHistory=now}
  if(force||now-lastPeople>=30000){await loadPeople();lastPeople=now}
  $('.badge').textContent=connected?'В сети':'Опрос';
  if($('#notice').textContent.startsWith('Связь'))notice();
 }catch{
  $('.badge').textContent='Нет связи';
  notice('Связь с базой прервана. Повторяем подключение…');
 }finally{syncing=false}
}
async function start(session){
 if(alive)return;
 uid=session.user.id;
 await loadPeople();
 alive=true;
 $('#login').hidden=true;
 $('#app').hidden=false;
 go(0);
 startGames();
 channel=db.channel('friends-chat').on('postgres_changes',
  {event:'INSERT',schema:'public',table:'messages'},payload=>receive(payload.new)
 ).subscribe(state=>{
  connected=state==='SUBSCRIBED';
  $('.badge').textContent=connected?'В сети':'Опрос';
  if(connected)sync(true);
 });
 sync(true);
 interval=setInterval(()=>sync(),5000);
}
document.addEventListener('visibilitychange',()=>sync(true));
window.addEventListener('online',()=>sync(true));
window.addEventListener('offline',()=>{if(alive){$('.badge').textContent='Нет связи';notice('Связь прервана. Ждём подключения…')}});

