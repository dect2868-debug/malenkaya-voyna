/* Константы и справочники игры: карты, юниты, постройки, режимы. */
export const CELL=64,COLS=14,ROWS=10,W=COLS*CELL,H=ROWS*CELL;
export const MAPS={
 classic:{name:'Классика',icon:'⚔️',desc:'рощи, горы и баррикады',rows:[
  'FF..M....FF...',
  'F.....M.....H.',
  '.MVX.......V..',
  '....V.X.MF....',
  '..M...V.XMFF..',
  '.V..M.X...M...',
  '..B.F.F...XM..',
  '.....FF......M',
  '..F.....M.....',
  '..V........M..']},
 river:{name:'Река',icon:'🌊',desc:'река и два моста',rows:[
  'FF..M.W.M..F..',
  'M....W....F..H',
  '..V.X..M..V...',
  'M..V.W.M...FF.',
  '..FM.W..FM....',
  '.V.....X..VM..',
  '..B...W.FF.XM.',
  '.....WF..M.F..',
  '..F...M....F..',
  '.V.....M......']},
 islands:{name:'Острова',icon:'🏝️',desc:'вода и леса',rows:[
  'FF.M......M...',
  '.W..FF...W..H.',
  '.W.V.X..X.V.W.',
  '..W...FF...W..',
  '.XW.V...V..WX.',
  '.W...M...W..F.',
  '.B.W.FF...W...',
  '..F...M...F...',
  '.V.....M....V.',
  '..F.........F.']},
 arena:{name:'Арена',icon:'🏜️',desc:'открытое поле, быстрый бой',rows:[
  '....M....M...H',
  '..V......V....',
  '.....X.X......',
  '..V...M.......',
  '..............',
  '.V...X.X...V..',
  '..B........M..',
  '.....M.....V..',
  '..........M...',
  '..............']},
 artillery:{name:'Артелерия',icon:'🎯',desc:'воронки от снарядов и редкие укрытия',rows:[
  '..M......F..H.',
  '.F...X...M....',
  '..X...V..F..X.',
  '.....X.....M..',
  '..V...M...X...',
  '....FV......F.',
  '..B...X..F..X.',
  '.....F..M.....',
  '..F..V.....M..',
  '..............']},
 pass:{name:'Перевал',icon:'⛰️',desc:'горные хребты и узкие проходы',rows:[
  '..M....M..M...',
  '.M..F..M..F..H',
  '...M....M..M..',
  '..F.M.V.M..F..',
  '..M....M..M...',
  '.M..F..M..F..V',
  '..B....M..M...',
  '.....M.V.M....',
  '..V....M...M..',
  '.......M......']},
 fortress:{name:'Крепость',icon:'🏰',desc:'стены, ворота и внутренний двор',rows:[
  '..XXXX...H....',
  '..X..X....F...',
  '....X...X..V..',
  '...X.V.X......',
  '.....X....V...',
  '.V.B.....X..X.',
  '......F.....X.',
  '..M........M..',
  '..V.......F...',
  '..............']},
 valley:{name:'Долина',icon:'🏞️',desc:'ущелье между хребтами, деревни внизу',rows:[
  'M.M.....M.M...',
  '.M.M...M.M..V.',
  '..M.M.M.M...M.',
  '....M.M....M.V',
  '..V.M.M..V.M..',
  '.M..M...M..M..',
  '..M.....M...M.',
  '.B.........M.H',
  '..V....M...M..',
  '.......M......']},
 labyrinth:{name:'Лабиринт',icon:'🧱',desc:'коридоры из баррикад — пробивайся силой',rows:[
  'B.XX.XX.XX..H.',
  '..X..F..X.....',
  '..X..F..X...V.',
  '..............',
  '..X..X..X.....',
  '..X..F..X..V..',
  '.V............',
  '..............',
  '..F..F..F.....',
  '....V.........']},
 village:{name:'Защита деревни',icon:'🛡️',desc:'оборона: враг идёт волнами',rows:[
  '.....H......F.',
  '..M........M..',
  '...X.....X....',
  '..V...F...V...',
  '.F....X....F..',
  '.....M..M.....',
  '.....F..F.....',
  '..V..B..V.....',
  '..F.....F.....',
  '.V....M.......']},
};
export const DEF_TURNS=10;                                   /* сколько ходов держать оборону */
export const MODE_NAME={classic:'Классика',defense:'Оборона',skirmish:'Быстрый бой',towers:'Оборона башен'};
export const MODE_INFO={
 defense:'<b>🛡 Оборона деревни.</b> Враг идёт волнами с севера и каждый ход получает всё больше золота. Выстоять нужно <b>'+DEF_TURNS+' ходов</b>: не дайте врагу захватить все деревни и разрушить ваш штаб.',
 skirmish:'<b>⚔️ Быстрый бой.</b> Арена, открытое поле без укрытий. Враг начинает с запасом <b>+60 золота</b> — цель обычная: уничтожить его штаб.',
 towers:'<b>🗼 Оборона башен.</b> Как в Tower Defense Simulator: враг идёт волнами по пути к вашему штабу, башни стреляют сами, монеты падают за убийства. Отбейте <b>15 волн</b> и не пропустите врага к штабу!'};
export const TYPES={
 warrior:{name:'Ратник',cost:60,hp:100,atk:30,range:1,move:3,icon:'⚔',desc:'Боец ближнего боя — дёшево и надёжно'},
 archer:{name:'Лучник',cost:80,hp:75,atk:24,range:2,move:3,icon:'🏹',desc:'Бьёт с 2 клеток — враг с расстояния не ответит'},
 knight:{name:'Рыцарь',cost:130,hp:150,atk:46,range:1,move:4,icon:'🐴',desc:'Сильный и быстрый, но дорогой'},
 healer:{name:'Лекарь',cost:70,hp:70,atk:12,range:1,move:3,heal:30,icon:'💚',desc:'Лечит союзников на 2 клетки на 30 HP'},
 mage:{name:'Маг',cost:95,hp:65,atk:18,range:2,move:2,splash:.6,icon:'🔮',desc:'Огненный шар: цель и все враги рядом получают урон'},
 ballista:{name:'Бомбардир',cost:170,hp:80,atk:48,range:3,move:1,splash:.45,icon:'🎯',desc:'Медленная баллиста: бьёт с 3 клеток по площади'}};
export const BUILDS={
 farm:{name:'Ферма',cost:50,hp:70,icon:'🌾',desc:'+4 золота за уровень в каждый ход. Ломается — доход падает.'},
 wall:{name:'Стена',cost:35,hp:120,icon:'🧱',desc:'Непроходимая преграда: закрывает проход, имеет HP и ломается.'},
 tower:{name:'Башня',cost:80,hp:90,icon:'🗼',desc:'В начале вашего хода стреляет по врагу в радиусе 2.'},
 market:{name:'Рынок',cost:70,hp:80,icon:'🏪',desc:'+2 золота за уровень и +1 за каждую вашу деревню в каждый ход.'},
 sawmill:{name:'Лесопилка',cost:60,hp:80,icon:'🪚',desc:'+2 золота за уровень за каждую вашу деревню.'},
 warehouse:{name:'Склад',cost:90,hp:110,icon:'📦',desc:'+1 золото за уровень за каждого вашего юнита.'},
 mine:{name:'Рудник',cost:120,hp:130,icon:'⛏️',desc:'+5 золота за уровень в каждый ход.'},
 arsenal:{name:'Арсенал',cost:130,hp:120,icon:'⚒️',desc:'+7 к атаке всех ваших юнитов за уровень.'}};
export const DIFF={
 easy:{name:'Лёгкая',aiGold:80,aiUpg:1,aiBuy:1,desc:'враг экономит'},
 normal:{name:'Обычная',aiGold:120,aiUpg:2,aiBuy:2,desc:'равные условия'},
 hard:{name:'Сложная',aiGold:180,aiUpg:3,aiBuy:3,extra:true,desc:'враг агрессивен'},
 legend:{name:'Легенда',aiGold:240,aiUpg:3,aiBuy:4,extra:true,legend:true,desc:'враг силён как легенда'}};
export const SIDES=[{name:'Вы',color:'#3b82f6',light:'#93c5fd'},{name:'Противник',color:'#ef4444',light:'#fca5a5'}];
export const DEF={plain:0,forest:.3,village:.2,mountain:0,water:0,hq:.2,barricade:.2,building:.25};
export const TNAME={plain:'Равнина',forest:'Лес (+30% защиты)',mountain:'Горы (непроходимы)',water:'Река (непроходима)',village:'Деревня (+2 золота)',hq:'Штаб (+5 золота)',barricade:'Баррикада (разрушаемая)'};
export const PRIORITY={healer:1.7,archer:1.4,mage:1.3,ballista:1.25,warrior:1.15,knight:1};

/* ===== УРОВНИ (кампания) ===== */
export const LEVELS=[
 {id:1,map:'classic',diff:'easy',goal:{type:'destroy'},par:14,name:'Первые клинки',desc:'Разрушьте вражеский штаб'},
 {id:2,map:'classic',diff:'easy',goal:{type:'build',n:3},par:12,name:'Хозяйство',desc:'Постройте 3 постройки'},
 {id:3,map:'river',diff:'easy',goal:{type:'gold',n:500},par:14,name:'Мосты',desc:'Накопите 500 золота'},
 {id:4,map:'river',diff:'normal',goal:{type:'destroy'},par:16,name:'Переправа',desc:'Возьмите реку и сломайте врага'},
 {id:5,map:'arena',diff:'easy',goal:{type:'survive',n:8},par:10,name:'Арена',desc:'Выдержите 8 ходов на открытом поле'},
 {id:6,map:'islands',diff:'normal',goal:{type:'units',n:6},par:16,name:'Экспедиция',desc:'Выставите 6 бойцов на островах'},
 {id:7,map:'artillery',diff:'normal',goal:{type:'destroy'},par:16,name:'Артиллерия',desc:'Пробейтесь через воронки'},
 {id:8,map:'village',diff:'normal',goal:{type:'survive',n:10},par:12,name:'Деревня',desc:'Отразите 10 волн'},
 {id:9,map:'pass',diff:'hard',goal:{type:'build',n:5},par:18,name:'Перевал',desc:'Постройте 5 укреплений'},
 {id:10,map:'fortress',diff:'hard',goal:{type:'destroy'},par:18,name:'Крепость',desc:'Прорвитесь за стены'},
 {id:11,map:'classic',diff:'hard',goal:{type:'gold',n:900},par:20,name:'Жила столицы',desc:'Соберите 900 золота'},
 {id:12,map:'fortress',diff:'legend',goal:{type:'destroy'},par:20,name:'Легенда',desc:'Финальное испытание'},
 {id:13,map:'valley',diff:'normal',goal:{type:'build',n:4},par:16,name:'Долина',desc:'Укрепитесь в ущелье: 4 постройки'},
 {id:14,map:'labyrinth',diff:'hard',goal:{type:'destroy'},par:20,name:'Лабиринт',desc:'Пробивайтесь сквозь баррикады'}];
export const DIRS=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
export const HQ_HP=200;
export const MAXLVL=3;
