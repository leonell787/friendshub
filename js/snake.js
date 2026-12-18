let snake=null,clock;
const size=18, vectors=[[1,0],[0,1],[-1,0],[0,-1]];
function placeApple(body){
 const free=[];
 for(let i=0;i<size*size;i++)if(!body.includes(i))free.push(i);
 return free[Math.floor(Math.random()*free.length)];
}
function newSnake(){
 const id=crypto.getRandomValues(new Uint8Array(16));
 id[6]=(id[6]&15)|64;id[8]=(id[8]&63)|128;
 const hex=Array.from(id,n=>n.toString(16).padStart(2,'0')).join('');
 return {id:hex.match(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/).slice(1).join('-'),
  body:[170,169,168],apple:175,dir:0,turns:[],score:0,paused:true,over:false,started:false};
}
function advance(s){
 s.dir=s.turns.shift()??s.dir;
 const [dx,dy]=vectors[s.dir],x=s.body[0]%size+dx,y=Math.floor(s.body[0]/size)+dy;
 const h=y*size+x,eat=h===s.apple;
 if(x<0||x>=size||y<0||y>=size||s.body.slice(0,eat?s.body.length:-1).includes(h)){s.over=true;return}
 s.body.unshift(h);
 if(!eat)s.body.pop();
 else{
  s.score+=10;
  s.apple=placeApple(s.body);
  if(s.apple===undefined)s.over=true;
 }
}
function tick(){
 if(!snake||snake.paused||snake.over)return;
 advance(snake);
 if(snake.over)saveRun(snake);
 else clock=setTimeout(tick,Math.max(72,185-snake.score*0.55));
 paint();
}
async function saveRun(s){
 if(s.saving||s.saved)return;
 s.saving=true;
 paint();
 try{
  const best=result(await db.rpc('finish_snake',{run_id_in:s.id,score_in:s.score}));
  s.saved=true;
  me.best=Math.max(me.best,best);
  refreshGames();
 }catch{s.failed=true}
 finally{s.saving=false;paint()}
}
function pauseSnake(){
 clearTimeout(clock);
 if(snake&&!snake.over){snake.paused=true;paint()}
}
function turn(dir){
 if(!snake||snake.paused||snake.over||snake.turns.length>=2)return;
 const last=snake.turns.at(-1)??snake.dir;
 if(last%2!==dir%2)snake.turns.push(dir);
}
function toggleSnake(){
 if(snake.saving)return;
 if(snake.over&&!snake.saved){saveRun(snake);return}
 if(snake.over)snake=newSnake();
 if(!snake.paused){pauseSnake();return}
 snake.started=true;snake.paused=false;
 paint();
 clock=setTimeout(tick,215);
}
function paint(){
 const canvas=$('#field');
 if(!canvas||!snake)return;
 const c=canvas.getContext('2d'),s=snake;
 c.fillStyle='#111927';c.fillRect(0,0,540,540);
 for(let i=0;i<324;i++){
  c.fillStyle='#21293a';c.fillRect(i%18*30+14,Math.floor(i/18)*30+14,3,3);
 }
 function dot(i,r,color,dx=0,dy=0){
  c.beginPath();c.arc(i%18*30+15+dx,Math.floor(i/18)*30+15+dy,r,0,2*Math.PI);
  c.fillStyle=color;c.fill();
 }
 if(s.apple!==undefined){dot(s.apple,12,'#ff778d');dot(s.apple,3,'#ffdcc5',-4,-4);dot(s.apple,4,'#a2ef84',5,-11)}
 s.body.forEach((v,i)=>{
  c.fillStyle=i?'#52d9b2':'#a2ffe4';
  c.beginPath();c.roundRect(v%18*30+1,Math.floor(v/18)*30+1,28,28,8);c.fill();
 });
 const [x,y]=vectors[s.dir];
 for(const d of [-6,6])dot(s.body[0],3,'#15203c',x*5+y*d,y*5+x*d);
 $('#points').textContent=s.score+' очков · Рекорд '+Math.max(s.score,me.best);
 $('#round').textContent=s.over?(s.saving?'Сохранение…':s.saved?'Игра окончена. Результат сохранён.':'Ошибка сохранения. Повтори отправку.'):(s.paused?(s.started?'Пауза':'Яблоко даёт 10 очков'):'Игра идёт');
 $('#play').disabled=!!s.saving;
 $('#play').textContent=s.over?(s.saved?'Сыграть ещё':'Сохранить результат'):s.paused?(s.started?'Продолжить':'Старт'):'Пауза';
}
function showSnake(){
 if(!snake)snake=newSnake();
 view.innerHTML=btn('menu','← К играм')+'<section class="arena"><h2 id="points"></h2><small id="round"></small><canvas id="field" width="540" height="540" aria-label="Змейка"></canvas><button class="primary" id="play"></button><div class="pad">'+['→','↓','←','↑'].map((a,i)=>'<button data-turn="'+i+'">'+a+'</button>').join('')+'</div><small>Стрелки, WASD или свайп по полю. Пробел — пауза. Не задевай стены и хвост.</small></section>';
 $('#play').onclick=toggleSnake;
 let origin;
 const canvas=$('#field');
 canvas.onpointerdown=e=>{origin=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};
 canvas.onpointerup=e=>{
  if(!origin)return;
  const dx=e.clientX-origin[0],dy=e.clientY-origin[1];
  if(Math.max(Math.abs(dx),Math.abs(dy))>12)turn(Math.abs(dx)>Math.abs(dy)?(dx>0?0:2):(dy>0?1:3));
  origin=null;
 };
 document.querySelectorAll('[data-turn]').forEach(b=>b.onclick=()=>turn(Number(b.dataset.turn)));
 paint();
}
document.addEventListener('keydown',e=>{
 if(page!==1||mode!=='snake'||$('dialog').open||e.altKey||e.ctrlKey||e.metaKey)return;
 const code=['ArrowRight','ArrowDown','ArrowLeft','ArrowUp','KeyD','KeyS','KeyA','KeyW'].indexOf(e.code);
 if(code>=0){e.preventDefault();turn(code%4)}
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggleSnake()}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseSnake()});
window.addEventListener('blur',pauseSnake);
init();
