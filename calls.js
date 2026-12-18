(()=>{
 const panel=$('#conference'),box=$('#daily'),phone=$('#phone'),invite=$('#inviteCall');
 const message='☎ Зову всех в общую комнату! Нажмите «Звонок» вверху.';
 let frame=null,serial=0,ringTimer,ringAt=0,allowedAt=0;
 function fold(on){
  panel.classList.toggle('fold',on);
  $('#collapse').textContent=on?'Развернуть':'Свернуть';
  if(!on)pauseSnake();
 }
 function closeInvite(){
  clearTimeout(ringTimer);
  $('#incoming').hidden=true;
 }
 function diagnose(stage,e){
  const cause=e?.error||e;
  const type=cause?.type;
  const known={
   'exp-token':'Истёк пропуск. Закрой окно и снова нажми «Звонок».',
   'exp-room':'Срок действия комнаты истёк.',
   'no-room':'Daily не нашёл комнату.',
   'nbf-room':'Комната ещё не открылась.',
   'nbf-token':'Пропуск ещё не действует.',
   'ejected':'Тебя отключили от звонка.',
   'meeting-full':'В комнате нет свободных мест.',
   'not-allowed':'Daily отказал во входе. Нужно проверить пропуск и настройки комнаты.',
   'end-of-life':'Обнови страницу через Ctrl + F5 для загрузки новой версии Daily.',
   'connection-error':'Daily не смог установить связь. Проверь звонок через другую сеть.'
  };
  if(Object.hasOwn(known,type)){
   const on=cause.details?.on;
   const part=['load','join','reconnect','move','rtc-connection','room-lookup'].includes(on)?'/'+on:'';
   return 'Daily ['+type+part+'] '+known[type];
  }
  const msg=String(e?.errorMsg||cause?.msg||cause?.message||e||'');
  if(/expired.*token|token.*expired/i.test(msg))return 'Daily [expired] Нажми «Звонок» ещё раз для нового пропуска.';
  if(/duplicate|already exists|multiple daily/i.test(msg))return 'Daily [duplicate] Закрой другие звонки и обнови страницу.';
  if(/permission|notallowederror/i.test(msg))return 'Daily [permission] Проверь разрешения браузера для сайта.';
  if(/timed? ?out|timeout/i.test(msg))return 'Daily [timeout-'+stage+'] Истекло время подключения. Попробуй другую сеть.';
  if(/network|failed to fetch/i.test(msg))return 'Daily [network-'+stage+'] Нет ответа от сервиса. Попробуй другую сеть.';
  const label=['TypeError','RangeError','SecurityError','NotSupportedError','InvalidStateError','AbortError'].includes(e?.name)?'-'+e.name:'';
  return 'Daily ['+stage+label+'] Не удалось '+(stage==='frame'?'создать окно звонка.':stage==='active'?'сохранить соединение.':'войти в комнату.');
 }
 function end(){
  serial++;
  const current=frame;
  frame=null;
  panel.hidden=true;
  phone.classList.remove('live');
  invite.disabled=true;
  if(current){try{Promise.resolve(current.destroy()).catch(()=>{})}catch{}}
  box.replaceChildren();
 }
 function loadSDK(){
  if(window.DailyIframe)return Promise.resolve();
  return new Promise((resolve,reject)=>{
   const el=document.createElement('script');
   el.src='https://unpkg.com/@daily-co/daily-js';
   el.crossOrigin='anonymous';
   el.onload=()=>window.DailyIframe?resolve():reject();
   el.onerror=reject;
   document.head.append(el);
  });
 }
 async function join(){
  if(!alive)return;
  closeInvite();
  fold(false);
  if(!panel.hidden)return;
  const n=++serial;
  panel.hidden=false;
  invite.disabled=true;
  $('#callTitle').textContent='Своя компания · до 10 человек';
  $('#hangup').textContent='Закрыть';
  box.textContent='Подключение к Daily…';
  notice();
  let stage='', hint='Не удалось получить доступ. Проверь вход в FriendsHub и настройку функции friends-call в Supabase.';
  try{
   const {data,error}=await db.functions.invoke('friends-call',{body:{}});
   if(n!==serial)return;
   if(error||!data?.token||!data.url?.startsWith('https://')){
    const code=Number(error?.context?.status);
    hint='Supabase ['+(code||'access')+'] '+(code===401?'Выйди из аккаунта и войди снова.':'Не удалось получить пропуск от friends-call.');
    throw Error();
   }
   hint='Не загрузилась библиотека Daily. Проверь доступ к unpkg.com.';
   await loadSDK();
   if(n!==serial)return;
   box.replaceChildren();
   stage='frame';
   const f=frame=window.DailyIframe.createFrame(box,{
    iframeStyle:{width:'100%',height:'100%',border:'0'},showLeaveButton:true,showFullscreenButton:true
   });
   stage='join';
   const failCall=e=>{
    if(n!==serial)return;
    const text=diagnose(stage,e);
    end();notice(text);
   };
   f.on('joined-meeting',()=>{
    stage='active';
    if(n!==serial)return;
    phone.classList.add('live');
    invite.disabled=Date.now()<allowedAt;
    $('#hangup').textContent='Покинуть';
   });
   f.on('left-meeting',()=>{if(n===serial)end()});
   f.on('error',failCall);
   await f.join({url:data.url,token:data.token});
  }catch(e){
   if(n===serial){end();notice(stage?diagnose(stage,e):hint)}
  }
 }
 phone.onclick=join;
 $('#collapse').onclick=()=>fold(!panel.classList.contains('fold'));
 $('#hangup').onclick=end;
 $('#accept').onclick=join;
 $('#decline').onclick=closeInvite;
 $('#exit').addEventListener('click',()=>{closeInvite();end()});
 window.addEventListener('pagehide',end);
 invite.onclick=async()=>{
  if(!frame||Date.now()<allowedAt)return;
  invite.disabled=true;
  try{
   result(await db.from('messages').insert({body:message}));
   allowedAt=Date.now()+60000;
   invite.textContent='Отправлено';
   setTimeout(()=>{invite.textContent='Позвать всех';invite.disabled=!phone.classList.contains('live')},60000);
  }catch{invite.disabled=false;invite.textContent='Повторить отправку'}
 };
 function ring(m){
  if(!alive||m.body!==message||m.author_id===uid||!panel.hidden||Date.now()-ringAt<30000)return;
  ringAt=Date.now();
  $('#caller').textContent=(users.find(u=>u.id===m.author_id)?.name||'Друг')+' приглашает в звонок';
  $('#incoming').hidden=false;
  ringTimer=setTimeout(closeInvite,30000);
  try{
   const audio=new AudioContext(),tone=audio.createOscillator(),gain=audio.createGain();
   gain.gain.value=.06;
   tone.connect(gain);gain.connect(audio.destination);
   tone.frequency.value=590;tone.start();tone.stop(audio.currentTime+.32);
   tone.onended=()=>audio.close();
   setTimeout(()=>audio.close().catch(()=>{}),1200);
  }catch{}
 }
 const timer=setInterval(()=>{
  if(!alive)return;
  clearInterval(timer);
  db.channel('call-invites').on('postgres_changes',{event:'INSERT',schema:'public',table:'messages'},p=>ring(p.new)).subscribe();
 },1000);
})();
