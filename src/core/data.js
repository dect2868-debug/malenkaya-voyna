/* Константы и справочники игры: карты, юниты, постройки, режимы. */
export const CELL=64,COLS=12,ROWS=8,W=COLS*CELL,H=ROWS*CELL;
export const MAPS={
 classic:{name:'Классика',icon:'⚔️',desc:'рощи, горы и баррикады',rows:[
  'FF..M..FF...',
  'F.....M...H.',
  '.MVX......V.',
  '....V.X.MF..',
  '..M...V.XMFF',
  '.V..M.X.VM..',
  '.B.FF....XM.',
  '......FF..M.']},
 river:{name:'Река',icon:'🌊',desc:'река и два моста',rows:[
  'FF..M.W.M...',
  'M....W....H.',
  '..V.X..M.V..',
  'M..V.W.M..FF',
  '..FM.W.VFFM.',
  '.V.....X..VM',
  '.B...W.FF.XM',
  '.....WF..M.F']},
 islands:{name:'Острова',icon:'🏝️',desc:'вода и леса',rows:[
  'FF.M...M....',
  '.W..FF..W.H.',
  '.W.V.X.X.VW.',
  '..W...FF..W.',
  '.XW.V...VWX.',
  '.W...M...W.F',
  '.B.W.F.F.W..',
  '.....M...F..']},
 arena:{name:'Арена',icon:'🏜️',desc:'открытое поле, быстрый бой',rows:[
  '....M..M....',
  '..V.....V.H.',
  '.....X.X....',
  '..V...M...V.',
  '......M.....',
  '.V...X.X..V.',
  '.B.........M',
  '....M..M....']},
 artillery:{name:'Артелерия',icon:'🎯',desc:'воронки от снарядов и редкие укрытия',rows:[
  '..M......F..',
  '.F...X...M..',
  '..X...V..F..',
  '.....X.....M',
  '..V...M...X.',
  '.F...V......',
  '.....X..F..H',
  '.B........M.']},
 village:{name:'Защита деревни',icon:'🛡️',desc:'оборона: враг идёт волнами',rows:[
  '..M.......H.',
  '.F..M..F....',
  '..F.....F...',
  '....X.X.....',
  '..F.....M...',
  '.V..M..V....',
  '..V.....V...',
  '.....B......']}};
export const DEF_TURNS=10;                                   /* сколько ходов держать оборону */
export const MODE_NAME={classic:'Классика',defense:'Оборона',skirmish:'Быстрый бой'};
export const MODE_INFO={
 defense:'<b>🛡 Оборона деревни.</b> Враг идёт волнами с севера и каждый ход получает всё больше золота. Выстоять нужно <b>'+DEF_TURNS+' ходов</b>: не дайте врагу захватить все деревни и разрушить ваш штаб.',
 skirmish:'<b>⚔️ Быстрый бой.</b> Арена, открытое поле без укрытий. Враг начинает с запасом <b>+60 золота</b> — цель обычная: уничтожить его штаб.'};
export const TYPES={
 warrior:{name:'Ратник',cost:60,hp:100,atk:30,range:1,move:3,icon:'⚔',desc:'Боец ближнего боя — дёшево и надёжно'},
 archer:{name:'Лучник',cost:80,hp:75,atk:24,range:2,move:3,icon:'🏹',desc:'Бьёт с 2 клеток — враг с расстояния не ответит'},
 knight:{name:'Рыцарь',cost:130,hp:150,atk:46,range:1,move:4,icon:'🐴',desc:'Сильный и быстрый, но дорогой'},
 healer:{name:'Лекарь',cost:70,hp:70,atk:12,range:1,move:3,heal:30,icon:'💚',desc:'Лечит союзников на 2 клетки на 30 HP'},
 mage:{name:'Маг',cost:95,hp:65,atk:18,range:2,move:2,splash:.6,icon:'🔮',desc:'Огненный шар: цель и все враги рядом получают урон'},
 ballista:{name:'Бомбардир',cost:170,hp:80,atk:48,range:3,move:1,splash:.45,icon:'🎯',desc:'Медленная баллиста: бьёт с 3 клеток по площади'}};
export const BUILDS={
 farm:{name:'Ферма',cost:50,hp:70,icon:'🌾',desc:'+3 золота за уровень в каждый ход. Ломается — доход падает.'},
 wall:{name:'Стена',cost:35,hp:120,icon:'🧱',desc:'Непроходимая преграда: закрывает проход, имеет HP и ломается.'},
 tower:{name:'Башня',cost:80,hp:90,icon:'🗼',desc:'В начале вашего хода стреляет по врагу в радиусе 2.'},
 market:{name:'Рынок',cost:70,hp:80,icon:'🏪',desc:'+2 золота за уровень и +1 за каждую вашу деревню в каждый ход.'},
 sawmill:{name:'Лесопилка',cost:60,hp:80,icon:'🪚',desc:'+2 золота за уровень за каждую вашу деревню.'},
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
export const DIRS=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
export const HQ_HP=200;
export const MAXLVL=3;
