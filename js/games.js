let snapshot={stats:[],rooms:[]}, mode='menu', selected=null, playingAction=false;
let gameError='', pending=0, statsVersion=0, chosenGuest='';
const nameOf=id=>esc(users.find(u=>u.id===id)?.name||'Участник');
const finished=r=>['X_won','O_won','draw'].includes(r.state);
function applyStats(){
 for(const u of users){
  Object.assign(u,{best:0,wins:0,losses:0,played:0,runs:0},snapshot.stats.find(s=>s.id===u.id));
 }
}
function personal(){
 const rate=me.played?Math.round(me.wins/me.played*100)+'%':'—';
 return '<h3>Статистика</h3><p>Змейка · '+me.runs+' игр · Рекорд '+me.best+'</p><p>Крестики-нолики · '+me.played+' игр<br>Победы '+me.wins+' · Поражения '+me.losses+' · Ничьи '+(me.played-me.wins-me.losses)+'<br>Доля побед '+rate+'</p><b>Всего · '+points(me)+' очков</b>';
}
function ranking(){
 view.innerHTML='<h3>Общий зачёт</h3><p>Рекорд в змейке + 20 очков за победу в крестиках-ноликах. Учитываются завершённые партии.</p><div class="row heading"><span>№</span><span>Игрок</span><span>Игр</span><span>Победы</span><span>Очки</span></div>'+
 [...users].sort((a,b)=>points(b)-points(a)||b.wins-a.wins||a.name.localeCompare(b.name,'ru')).map((u,i)=>'<div class="row '+(u===me?'mine':'')+'"><b>'+(['🥇','🥈','🥉'][i]||i+1)+'</b><strong>'+avatar(u)+esc(u.name)+'</strong><span>'+(u.played+u.runs)+'</span><span>'+u.wins+'</span><b>'+points(u)+'</b></div>').join('')+
 '<h3>Рекорды змейки</h3>'+[...users].sort((a,b)=>b.best-a.best).map(u=>'<div class="record">'+esc(u.name)+'<b>'+u.best+'</b></div>').join('');
}
async function refreshGames(){
 const version=++statsVersion;
 try{
  const data=result(await db.rpc('club_games'));
  if(!data?.stats||version!==statsVersion)return;
  const changed=gameError||JSON.stringify(data)!==JSON.stringify(snapshot);
  gameError='';
  snapshot=data;
  applyStats();
  const invitations=data.rooms.filter(r=>r.state==='waiting'&&r.invited===uid);
  pending=invitations.length;
  nav[1].innerHTML=icon('games')+'Игры'+(pending?' ('+pending+')':'');
  if(changed){
   if(page===1&&mode!=='snake')games();
   if(page===2)ranking();
   if(page===3&&$('#personal'))$('#personal').innerHTML=personal();
  }
 }catch(e){
  gameError='Не удалось обновить игры. Проверь связь и запуск 04-games.sql.';
  if(page===1&&mode!=='snake')games();
 }
}
function startGames(){
 refreshGames();
 db.channel('club-play').on('postgres_changes',{event:'*',schema:'public',table:'matches'},()=>refreshGames())
 .on('postgres_changes',{event:'*',schema:'public',table:'arcade_scores'},()=>refreshGames())
 .subscribe(s=>{if(s==='SUBSCRIBED')refreshGames()});
 setInterval(()=>{if(!document.hidden)refreshGames()},15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshGames()});
}
function btn(action,text,id='',style=''){
 return '<button class="'+style+'" data-do="'+action+'" data-id="'+id+'">'+text+'</button>';
}
function games(){
 if(mode==='snake'){showSnake();return}
 let text=gameError?'<p role="alert">'+gameError+'</p>':'';
 if(mode!=='menu')text+=btn('menu','← К играм');
 if(mode==='menu'){
  text+='<div class="cards"><section><div class="gameArt">🐍</div><h2>Змейка</h2><p>Один игрок · Рекорд '+me.best+'</p>'+btn('snake',snake?.paused&&!snake.over?'Продолжить':'Играть','','primary')+'</section><section><div class="gameArt">× ○</div><h2>Крестики-нолики</h2><p>Два игрока · Побед '+me.wins+'</p>'+btn('lobby',pending?'Приглашения · '+pending:'Открыть комнаты','','primary')+'</section></div>';
 }else if(mode==='lobby'){
  text+='<h3>Новая комната</h3><div class="tools"><select id="guest" aria-label="Соперник"><option value="">Любой друг</option>'+friends.map(u=>'<option value="'+u.id+'" '+(u.id===chosenGuest?'selected':'')+'>'+esc(u.name)+(u.online?' • в сети':'')+'</option>').join('')+'</select>'+btn('create','Создать','','primary')+'</div><p>Выбери друга для личного вызова или открой комнату для всех. Создатель играет за X.</p>';
  const list=snapshot.rooms;
  for(const end of [false,true]){
   const rows=list.filter(r=>finished(r)===end);
   text+='<h3>'+(end?'Последние партии':'Ожидание и текущие игры')+'</h3>';
   if(!rows.length)text+='<p>Пока пусто</p>';
   for(const r of rows){
    const opponent=r.o_id||r.invited;
    text+='<div class="room"><div>'+nameOf(r.x_id)+' × '+(opponent?nameOf(opponent):'Свободное место')+'<small>'+roomState(r)+'</small></div>'+btn('open','Открыть',r.id)+'</div>';
   }
  }
 }else{
  const r=snapshot.rooms.find(r=>r.id===selected);
  text+=btn('lobby','Все комнаты');
  if(!r)text+='<p>Комната закрыта или недоступна.</p>';
  else{
   text+='<section class="arena"><h2>'+nameOf(r.x_id)+' · X &nbsp; / &nbsp; O · '+(r.o_id||r.invited?nameOf(r.o_id||r.invited):'?')+'</h2><p>'+roomState(r)+'</p>';
   if(r.state==='waiting'){
    if(r.x_id!==uid)text+=btn('join','Принять вызов',r.id,'primary');
    if([r.x_id,r.invited].includes(uid))text+=btn('cancel',r.x_id===uid?'Закрыть комнату':'Отклонить',r.id);
   }else{
    const win=winCells(r.board);
    text+='<div class="board">'+[...r.board].map((c,i)=>'<button aria-label="Клетка '+(i+1)+' '+c+'" class="cell '+c+(win.includes(i)?' won':'')+'" data-do="move" data-id="'+i+'" '+(c!=='-'||!myTurn(r)?'disabled':'')+'>'+(c==='-'?'':c)+'</button>').join('')+'</div>';
    text+=finished(r)?btn('again','Предложить реванш',r.id,'primary'):btn('resign','Сдаться',r.id);
   }
   text+='</section>';
  }
 }
 view.innerHTML=text;
 if($('#guest'))$('#guest').onchange=e=>chosenGuest=e.target.value;
}
function myTurn(r){return (r.state==='X'&&r.x_id===uid)||(r.state==='O'&&r.o_id===uid)}
function roomState(r){
 if(r.state==='waiting')return r.invited===uid?'Тебя пригласили':'Ожидание игрока';
 if(r.state==='draw')return 'Ничья';
 if(finished(r))return (r.state==='X_won'?r.x_id:r.o_id)===uid?'Победа · +20 очков':'Поражение';
 return myTurn(r)?'Твой ход · '+r.state:'Ход соперника · '+r.state;
}
function winCells(b){
 return [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]].find(([i,j,k])=>b[i]!=='-'&&b[i]===b[j]&&b[j]===b[k])||[];
}
view.addEventListener('click',async e=>{
 const button=e.target.closest('[data-do]');
 if(!button||page!==1||playingAction)return;
 const {do:act,id}=button.dataset;
 if(['menu','snake','lobby','open'].includes(act)){
  pauseSnake();
  mode=act;
  selected=id;
  games();
  view.scrollTop=0;
  if(mode==='lobby')refreshGames();
  return;
 }
 if(act==='resign'&&!confirm('Завершить партию? Соперник получит победу.'))return;
 playingAction=true;
 button.disabled=true;
 try{
  const args={act};
  if(act==='create')args.guest=$('#guest').value||null;
  else args.room=act==='move'?selected:id;
  if(act==='move')args.cell=Number(id);
  const target=result(await db.rpc('room_action',args));
  if(page===1&&mode!=='snake'){selected=target;mode=act==='cancel'?'lobby':'open'}
  await refreshGames();
  if(page===1&&mode!=='snake')games();
 }catch(err){
  modal('<h2>Комната</h2><p>'+esc(err.code==='P0001'?err.message:'Действие не подтверждено. Проверь соединение и обнови список комнат.')+'</p>');
  refreshGames();
 }finally{button.disabled=false;playingAction=false}
});
