/* РђРІС‚РѕСЃРІРёРї РїРѕ РєР°СЂС‚Р°Рј Рё РґРµР№СЃС‚РІРёСЏРј: Р»РѕРІРёРј РѕС€РёР±РєРё РІСЂРµРјРµРЅРё РІС‹РїРѕР»РЅРµРЅРёСЏ РїСЂСЏРјРѕ РІ РёРіСЂРµ.
   РџРѕРґРєР»СЋС‡Р°РµС‚СЃСЏ РєР°Рє РѕР±С‹С‡РЅС‹Р№ <script> РІ Р±СЂР°СѓР·РµСЂРµ, СЂРµР·СѓР»СЊС‚Р°С‚ РїРёС€РµС‚ РІ РєРѕРЅСЃРѕР»СЊ. */
(function () {
  const errors = [];
  window.addEventListener('error', e => errors.push('ERR ' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
  window.addEventListener('unhandledrejection', e => errors.push('REJ ' + ((e.reason && e.reason.message) || e.reason)));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const MW = window.MW;
  if (!MW) { console.log('SWEEP: РЅРµС‚ MW'); return; }
  const R = MW.rules, M = MW.map, St = MW.state, UI = MW.ui;
  const MAPIDS = ['classic', 'river', 'islands', 'arena', 'artillery', 'pass', 'fortress', 'valley', 'labyrinth', 'village'];
  const report = [];
  (async () => {
    for (const id of MAPIDS) {
      const before = errors.length;
      try {
        await R.newGame('normal', id, 'classic');
        await wait(120);
        const S = St.S; S.gold[0] = 900;
        for (const t of ['warrior', 'archer', 'knight', 'healer', 'mage', 'ballista']) {
          R.buy(t);
          const c = M.spawnTiles(0).find(x => !S.units.some(u => u.x === x.x && u.y === x.y));
          if (c) R.handleClick(c.x, c.y);
          await wait(30);
        }
        for (const b of ['farm', 'wall', 'tower', 'market', 'sawmill', 'warehouse', 'mine', 'arsenal']) {
          R.buildMode(b);
          let cell = null;
          for (let y = 0; y < 10 && !cell; y++) for (let x = 0; x < 14; x++)
            if (M.canBuildAt(x, y) && !S.builds.some(o => o.x === x && o.y === y)) { cell = { x, y }; break; }
          if (cell) R.handleClick(cell.x, cell.y);
          await wait(30);
        }
        const u = S.units.find(x => x.side === 0);
        if (u) { S.gold[0] = 900; R.playerUpgrade(u); }
        const bb = S.builds[0];
        if (bb) { S.gold[0] = 900; UI.playerUpgradeB(bb); }
        await wait(60);
        await R.endTurn();
        await wait(250);
        report.push((errors.length === before ? 'OK   ' : 'FAIL ') + id.padEnd(10) + ' СЋРЅРёС‚РѕРІ:' + S.units.length + ' РїРѕСЃС‚СЂРѕРµРє:' + S.builds.length);
      } catch (e) {
        report.push('FAIL ' + id.padEnd(10) + ' РёСЃРєР»СЋС‡РµРЅРёРµ: ' + (e && e.message || e));
      }
    }
    /* СЂРµР¶РёРјС‹ */
    for (const [mode, mapId] of [['defense', null], ['skirmish', null]]) {
      const before = errors.length;
      try {
        await R.newGame('normal', mapId, mode);
        await wait(200);
        report.push((errors.length === before ? 'OK   ' : 'FAIL ') + ('СЂРµР¶РёРј:' + mode).padEnd(10) + ' РєР°СЂС‚Р°:' + St.S.mapId);
      } catch (e) { report.push('FAIL СЂРµР¶РёРј:' + mode + ' ' + (e && e.message || e)); }
    }
    console.log('=== SWEEP ===');
    for (const r of report) console.log('  ' + r);
    console.log('=== РћРЁРР‘РљР (' + errors.length + ') ===');
    for (const e of [...new Set(errors)].slice(0, 20)) console.log('  ' + e);
    console.log('=== РљРћРќР•Р¦ SWEEP ===');
    window.__sweep = { report, errors: [...new Set(errors)] };
  })();
})();
