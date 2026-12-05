// smoke test логики без браузера
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync('/workspace/app.js','utf8');
let m = src.match(/const RARITIES[\s\S]*?\/\/ ---------- UI HELPERS/)[0];
// вырезаем блок DOM-констант (он обращается к document)
m = m.replace(/\/\/ ---------- DOM[\s\S]*?confettiCanvas\.getContext\('2d'\);\n/, '');
const ctx = vm.createContext({ state:{ luckyBoost:0, luck:50 }, Math, console });
vm.runInContext(m + '\nthis.RARITIES=RARITIES; this.genPlateNumber=genPlateNumber; this.pickRarity=pickRarity;', ctx);
const { RARITIES, genPlateNumber, pickRarity } = ctx;

// проверка генератора номеров
for(let i=0;i<500;i++){
  const n = genPlateNumber();
  if(!new RegExp('^[АВЕКМНОРСТУХ]\\d{3}[АВЕКМНОРСТУХ]{3} \\d{2,3}$').test(n)){
    console.error('BAD PLATE:', n); process.exit(1);
  }
}
console.log('✅ 500 сгенерированных номеров валидны (формат А123ВСД 77)');

// проверка распределения редкости
const counts = new Array(RARITIES.length).fill(0);
for(let i=0;i<50000;i++) counts[pickRarity()]++;
console.log('📊 Распределение редкостей за 50000 спинов:');
RARITIES.forEach((r,i)=>console.log(`   ${r.name}: ${(counts[i]/500).toFixed(2)}%`));
if(counts[6] > counts[4]) { console.error('СЕКРЕТ чаще ЛЕГЕНД?!'); process.exit(1); }
console.log('✅ Таблица редкостей работает корректно');
