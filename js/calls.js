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
 function end(){
  serial++;
  const current=frame;
  frame=null;
  panel.hidden=true;
  phone.classList.remove('live');
  invite.disabled=true;
  box.replaceChildren();
  if(current)current.destroy().catch(()=>{});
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
  let hint='Не удалось получить доступ. Проверь вход в FriendsHub и настройку функции friends-call в Supabase.';
  try{
   const {data,error}=await db.functions.invoke('friends-call',{body:{}});
   if(n!==serial)return;
   if(error||!data?.token||!data.url.startsWith('https://'))throw Error();
   hint='Не загрузилась библиотека Daily. Проверь доступ к unpkg.com.';
   await loadSDK();
   if(n!==serial)return;
   box.replaceChildren();
   hint='Нет подключения к Daily. Проверь интернет, доступность мест и остаток бесплатных минут.';
   const f=frame=window.DailyIframe.createFrame(box,{
    iframeStyle:{width:'100%',height:'100%',border:'0'},showLeaveButton:true,showFullscreenButton:true
   });
   f.on('joined-meeting',()=>{
    if(n!==serial)return;
    phone.classList.add('live');
    invite.disabled=Date.now()<allowedAt;
    $('#hangup').textContent='Покинуть';
   });
   f.on('left-meeting',()=>{if(n===serial)end()});
   f.on('error',()=>{if(n===serial){end();notice(hint)}});
   await f.join({url:data.url,token:data.token});
  }catch{
   if(n===serial){end();notice(hint)}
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
