/* ================== GENERATOR AUTO NUMBERS — GAME LOGIC ================== */
'use strict';

// ---------- CONFIG ----------
const RARITIES = [
  { id:'common',    name:'ОБЫЧНЫЙ',    color:'#9aa5b1', weight:50, coins:[5,20],   stars:1 },
  { id:'uncommon',  name:'НЕРЕДКИЙ',   color:'#3ddc84', weight:25, coins:[25,80],  stars:2 },
  { id:'rare',      name:'РЕДКИЙ',     color:'#00b2ff', weight:14, coins:[100,300],stars:3 },
  { id:'epic',      name:'ЭПИЧЕСКИЙ',  color:'#b14bff', weight:7,  coins:[400,1200],stars:4 },
  { id:'legendary', name:'ЛЕГЕНДАРНЫЙ',color:'#ffb300', weight:3,  coins:[1500,5000],stars:5 },
  { id:'mythic',    name:'МИФИЧЕСКИЙ', color:'#ff2d78', weight:0.9,coins:[6000,20000],stars:6 },
  { id:'secret',    name:'СЕКРЕТ???',  color:'#00ffe1', weight:0.1,coins:[25000,99999],stars:7 },
];

const LETTERS = ['А','В','Е','К','М','Н','Р','С','Т','У','Х']; // допустимые буквы номеров РФ
const REGIONS = ['77','99','177','199','777','50','90','150','190','23','93','123','78','98','178','61','161','47','48','63','163'];

// ---------- STATE ----------
const state = {
  coins: 0,
  robux: 10000,
  luck: 50,           // 0..100
  luckyBoost: 0,      // добавка к весу редких
  spins: 0,
  jackpots: 0,
  bestRarity: -1,
  inventory: [],
  spinning: false,
  cooldown: 0,
};

// ---------- DOM ----------
const $ = s => document.querySelector(s);
const platesRow = $('#platesRow');
const slots = [...document.querySelectorAll('.plate-slot')];
const rarityText = $('#rarityText');
const rarityBanner = $('#rarityBanner');
const btnSpin = $('#btnSpin');
const btnFast = $('#btnFast');
const btnLucky = $('#btnLucky');
const cooldownFill = $('#cooldownFill');
const hint = $('#hintText');
const historyList = $('#historyList');
const invGrid = $('#inventoryGrid');
const invCount = $('#invCount');
const coinsEl = $('#coinsCount');
const robuxEl = $('#robuxCount');
const luckFill = $('#luckFill');
const luckPercent = $('#luckPercent');
const machineFrame = $('#machineFrame');
const dropOverlay = $('#dropOverlay');
const dropCard = $('#dropCard');
const dropRays = $('#dropRays');
const dropRarityLabel = $('#dropRarityLabel');
const bigPlate = $('#bigPlate');
const dropRegion = $('#dropRegion');
const dropValue = $('#dropValue');
const btnCollect = $('#btnCollect');
const onlineCount = $('#onlineCount');

// confetti canvas
const confettiCanvas = document.createElement('canvas');
confettiCanvas.id = 'confettiCanvas';
document.body.appendChild(confettiCanvas);
const cctx = confettiCanvas.getContext('2d');

// ---------- AUDIO (WebAudio synth, без файлов) ----------
let actx = null;
function audio(){ if(!actx) actx = new (window.AudioContext||window.webkitAudioContext)(); return actx; }
function tone(freq, dur=0.07, type='square', vol=0.08, when=0){
  try{
    const a = audio(), o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, a.currentTime + when);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + when + dur);
    o.connect(g).connect(a.destination);
    o.start(a.currentTime + when); o.stop(a.currentTime + when + dur + 0.02);
  }catch(e){}
}
const sfxTick  = () => tone(300 + Math.random()*400, .04, 'square', .03);
const sfxStop  = () => tone(520, .1, 'triangle', .12);
const sfxClick = () => tone(700, .06, 'sine', .1);
function sfxWin(rarityIdx){
  const base = [440,520,620,740,880,1040,1240][Math.min(rarityIdx,6)];
  for(let i=0;i<3+Math.min(rarityIdx,4);i++)
    tone(base * (1 + i*0.12), .12, 'sawtooth', .06, i*0.09);
}
function sfxJackpot(){
  [523,659,784,1046,1318,1568].forEach((f,i)=>tone(f,.2,'square',.09,i*.1));
}

// ---------- NUMBER PLATE GEN ----------
function randFrom(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
function randInt(min,max){ return Math.floor(Math.random()*(max-min+1))+min; }

function genPlateNumber(){
  const L = randFrom(LETTERS);
  const d = String(randInt(1,999)).padStart(3,'0');
  const R = randFrom(LETTERS) + randFrom(LETTERS) + randFrom(LETTERS);
  const region = randFrom(REGIONS);
  return `${L}${d}${R} ${region}`;
}

function pickRarity(){
  // lucky boost смещает веса к дорогим редкостям
  const boost = state.luckyBoost;
  const weights = RARITIES.map((r,i)=>{
    let w = r.weight;
    if(i>=3) w *= (1 + boost/40);            // epic+ получают буст
    if(i===RARITIES.length-1) w *= (1 + state.luck/25); // secret от удачи
    return w;
  });
  const total = weights.reduce((a,b)=>a+b,0);
  let roll = Math.random()*total;
  for(let i=0;i<weights.length;i++){
    roll -= weights[i];
    if(roll<=0) return i;
  }
  return 0;
}

// ---------- UI HELPERS ----------
function fmt(n){ return n.toLocaleString('ru-RU'); }

function bumpChip(el){
  el.parentElement.classList.remove('bump');
  void el.parentElement.offsetWidth;
  el.parentElement.classList.add('bump');
}

function floatText(text, x, y, color='#ffd93d'){
  const d = document.createElement('div');
  d.className = 'float-text'; d.textContent = text;
  d.style.left = x+'px'; d.style.top = y+'px'; d.style.color = color;
  document.body.appendChild(d);
  setTimeout(()=>d.remove(), 1200);
}

function setBanner(text, color){
  rarityText.textContent = text;
  rarityBanner.style.color = color || '#eaf0ff';
  rarityBanner.style.borderColor = color || 'rgba(255,255,255,.12)';
  rarityBanner.style.boxShadow = color ? `0 0 24px ${color}55` : 'none';
  rarityBanner.classList.remove('pop'); void rarityBanner.offsetWidth; rarityBanner.classList.add('pop');
}

function updateHUD(){
  coinsEl.textContent = fmt(state.coins);
  robuxEl.textContent = fmt(state.robux);
  luckFill.style.width = state.luck + '%';
  luckPercent.textContent = Math.round(state.luck) + '%';
  $('#statSpins').textContent = state.spins;
  $('#statBest').textContent = state.bestRarity>=0 ? RARITIES[state.bestRarity].name : '—';
  $('#statBest').style.color = state.bestRarity>=0 ? RARITIES[state.bestRarity].color : '';
  $('#statJackpots').textContent = state.jackpots;
  invCount.textContent = `(${state.inventory.length})`;
  btnFast.disabled = state.coins < 500 || state.spinning;
  btnLucky.disabled = state.robux < 1000 || state.spinning;
}

function makePlateDOM(num){
  const p = document.createElement('div');
  p.className = 'plate';
  p.innerHTML = `<span class="num">${num}</span>`;
  return p;
}

// ---------- SPIN LOGIC ----------
async function spin(count=1){
  if(state.spinning || state.cooldown>0) return;
  state.spinning = true;
  updateHUD();

  const results = [];
  for(let c=0;c<count;c++){
    const ri = pickRarity();
    results.push({ rarity:ri, num:genPlateNumber(), region:randFrom(REGIONS) });
  }

  // очистка слотов
  slots.forEach(s=>s.innerHTML='');
  const plates = slots.map(()=>makePlateDOM('---'));
  plates.forEach(p=>p.classList.add('spinning'));
  // добавляем по одному plate в каждый слот (крутим 3 "барабана")
  plates.forEach((p,i)=>slots[i].appendChild(p));

  setBanner('КРУТИМ...', '#00b2ff');
  machineFrame.classList.add('shaking');
  setTimeout(()=>machineFrame.classList.remove('shaking'), 500);

  // фаза вращения с тиканьем
  const tickInterval = setInterval(()=>{
    plates.forEach(p=>{ p.querySelector('.num').textContent = genPlateNumber(); });
    sfxTick();
  }, 70);

  await wait(count>1 ? 350 : 900); // x5 быстрее
  clearInterval(tickInterval);

  // остановка барабанов по очереди — показываем последний результат
  for(let i=0;i<plates.length;i++){
    const res = results[results.length-1];
    plates[i].querySelector('.num').textContent = res.num;
    plates[i].classList.remove('spinning');
    plates[i].classList.add('reveal');
    sfxStop();
    await wait(180);
  }

  // обработка каждого результата (для x5 — быстро, для x1 — красиво)
  for(const res of results){
    await revealResult(res, count===1);
  }

  // cooldown
  state.cooldown = 1.2;
  const cdStart = performance.now();
  const cdTimer = setInterval(()=>{
    const t = (performance.now()-cdStart)/1200;
    cooldownFill.style.width = Math.min(t,1)*100 + '%';
    if(t>=1){ clearInterval(cdTimer); state.cooldown=0; updateHUD(); }
  }, 50);
  cooldownFill.style.width = '0%';

  state.spinning = false;
  updateHUD();
}

async function revealResult(res, showOverlay){
  const r = RARITIES[res.rarity];
  const coinReward = randInt(...r.coins);
  state.spins++;
  state.coins += coinReward;
  state.bestRarity = Math.max(state.bestRarity, res.rarity);
  state.luck = Math.min(100, state.luck + (res.rarity>=3 ? -10 : 4)); // редкий дроп сбрасывает удачу
  bumpChip(coinsEl);

  // подсветка пластин
  document.querySelectorAll('.plate').forEach(p=>{
    if(res.rarity>=4) p.classList.add('glow-gold');
    else if(res.rarity===3) p.classList.add('glow-epic');
  });

  setBanner(`${r.name}!`, r.color);
  if(res.rarity>=4) sfxJackpot(), state.jackpots++, machineFrame.classList.add('jackpot-glow'),
    setTimeout(()=>machineFrame.classList.remove('jackpot-glow'), 1500);
  else sfxWin(res.rarity);

  addHistory(res, r);
  addInventory(res, r);
  spawnConfetti(r.color, res.rarity);

  const rect = machineFrame.getBoundingClientRect();
  floatText(`+${fmt(coinReward)} 🪙`, rect.left + rect.width/2 - 40, rect.top + 60, r.color);

  if(showOverlay && res.rarity>=2){
    showDropCard(res, r, coinReward);
    await waitForCollect();
  } else if(showOverlay){
    await wait(600);
  }
  updateHUD();
}

function showDropCard(res, r, reward){
  dropCard.style.setProperty('--rc', r.color);
  dropRays.style.setProperty('--rc', r.color);
  dropRarityLabel.textContent = r.name;
  dropRarityLabel.style.setProperty('--rc', r.color);
  bigPlate.textContent = res.num;
  bigPlate.style.boxShadow = `0 8px 0 #0a1a2a, 0 0 60px ${r.color}`;
  dropRegion.textContent = `🌍 Регион: ${res.num.split(' ')[1]} · Звёзды: ${'⭐'.repeat(r.stars)}`;
  dropValue.textContent = `Цена: ${fmt(reward)} 🪙`;
  dropOverlay.classList.remove('hidden');
  requestAnimationFrame(()=>dropOverlay.classList.add('show'));
  sfxJackpot();
}
function waitForCollect(){
  return new Promise(resolve=>{
    const handler = ()=>{
      btnCollect.removeEventListener('click', handler);
      dropOverlay.classList.remove('show');
      setTimeout(()=>dropOverlay.classList.add('hidden'), 300);
      resolve();
    };
    btnCollect.addEventListener('click', handler);
  });
}

function addHistory(res, r){
  const empty = historyList.querySelector('.history-empty');
  if(empty) empty.remove();
  const li = document.createElement('li');
  li.className = 'history-item';
  li.style.setProperty('--rc', r.color);
  li.innerHTML = `<span class="hi-num">${res.num}</span><span class="hi-rar">${r.name}</span>`;
  historyList.prepend(li);
  while(historyList.children.length > 12) historyList.lastChild.remove();
}

function addInventory(res, r){
  state.inventory.unshift({ ...res, rc:r.color, rn:r.name });
  const empty = invGrid.querySelector('.inv-empty');
  if(empty) empty.remove();
  const div = document.createElement('div');
  div.className = 'inv-item';
  div.style.setProperty('--rc', r.color);
  div.innerHTML = `${res.num}<span class="rar-tag">${r.name}</span>`;
  div.title = 'Клик — продать за монеты';
  div.addEventListener('click', ()=>{
    const sell = randInt(...r.coins);
    state.coins += sell;
    const idx = state.inventory.findIndex(x=>x.num===res.num && x.rarity===res.rarity);
    if(idx>=0) state.inventory.splice(idx,1);
    div.style.transition='transform .3s, opacity .3s'; div.style.transform='scale(0) rotate(20deg)'; div.style.opacity='0';
    setTimeout(()=>div.remove(), 300);
    const rect = div.getBoundingClientRect();
    floatText(`+${fmt(sell)} 🪙`, rect.left, rect.top - 10);
    sfxClick(); updateHUD();
    if(!invGrid.querySelector('.inv-item')) invGrid.innerHTML='<div class="inv-empty">Инвентарь пуст</div>';
  });
  invGrid.prepend(div);
  while(invGrid.children.length > 20) invGrid.lastChild.remove();
}

// ---------- CONFETTI ----------
let confettiParts = [];
function spawnConfetti(color, rarity){
  const amount = 30 + rarity*35;
  const cx = innerWidth/2, cy = innerHeight/2;
  for(let i=0;i<amount;i++){
    const ang = Math.random()*Math.PI*2, spd = 4 + Math.random()*(6+rarity*2);
    confettiParts.push({
      x:cx, y:cy, vx:Math.cos(ang)*spd, vy:Math.sin(ang)*spd - 4,
      size:4+Math.random()*7, rot:Math.random()*6, vr:(Math.random()-.5)*.4,
      color: Math.random()<.6 ? color : ['#fff','#ffd93d','#00b2ff','#ff4757'][randInt(0,3)],
      life: 1, shape: Math.random()<.5?'rect':'circ'
    });
  }
}
function drawConfetti(){
  confettiCanvas.width = innerWidth; confettiCanvas.height = innerHeight;
  confettiParts = confettiParts.filter(p=>p.life>0);
  for(const p of confettiParts){
    p.x+=p.vx; p.y+=p.vy; p.vy+=0.22; p.vx*=0.99; p.rot+=p.vr; p.life-=0.012;
    cctx.save(); cctx.translate(p.x,p.y); cctx.rotate(p.rot);
    cctx.globalAlpha = Math.max(p.life,0); cctx.fillStyle = p.color;
    if(p.shape==='rect') cctx.fillRect(-p.size/2,-p.size/2,p.size,p.size*0.6);
    else { cctx.beginPath(); cctx.arc(0,0,p.size/2,0,7); cctx.fill(); }
    cctx.restore();
  }
}

// ---------- BACKGROUND PARTICLES ----------
const bg = $('#bgCanvas'), bgc = bg.getContext('2d');
let stars = [];
function initStars(){
  bg.width = innerWidth; bg.height = innerHeight;
  stars = Array.from({length:70},()=>({
    x:Math.random()*bg.width, y:Math.random()*bg.height,
    r:Math.random()*2+.4, s:Math.random()*.4+.1, tw:Math.random()*6
  }));
}
function drawBG(t){
  bgc.clearRect(0,0,bg.width,bg.height);
  for(const s of stars){
    s.y += s.s; if(s.y>bg.height){ s.y=-4; s.x=Math.random()*bg.width; }
    const a = .3 + .5*Math.abs(Math.sin(t/900 + s.tw));
    bgc.fillStyle = `rgba(120,180,255,${a})`;
    bgc.beginPath(); bgc.arc(s.x,s.y,s.r,0,7); bgc.fill();
  }
}

// ---------- MAIN LOOP ----------
function loop(t){ drawBG(t); drawConfetti(); requestAnimationFrame(loop); }

// ---------- MISC ----------
function wait(ms){ return new Promise(r=>setTimeout(r,ms)); }

btnSpin.addEventListener('click', ()=>{ sfxClick(); spin(1); });
btnFast.addEventListener('click', ()=>{
  if(state.coins<500) return;
  state.coins -= 500; bumpChip(coinsEl); sfxClick(); updateHUD(); spin(5);
});
btnLucky.addEventListener('click', ()=>{
  if(state.robux<1000 || state.luckyBoost>0) return;
  state.robux -= 1000; state.luckyBoost = 30;
  bumpChip(robuxEl); sfxClick();
  btnLucky.classList.add('active-luck');
  setBanner('🍀 УДАЧА АКТИВНА +30%!', '#b14bff');
  hint.textContent = 'Lucky режим: повышен шанс Epic и выше!';
  setTimeout(()=>{
    state.luckyBoost = 0; btnLucky.classList.remove('active-luck');
    hint.textContent = 'Каждый спин = шанс на редкий номер!';
  }, 25000);
  updateHUD();
});

// онлайн счётчик "живёт"
setInterval(()=>{
  const base = 1247 + randInt(-30,30);
  onlineCount.textContent = fmt(base);
}, 4000);

window.addEventListener('resize', initStars);
initStars();
requestAnimationFrame(loop);
updateHUD();
invGrid.innerHTML = '<div class="inv-empty">Инвентарь пуст — крути автомат!</div>';
