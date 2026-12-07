/* РџСЂРѕРІРµСЂРєР° Р»РѕРіРёРєРё СѓСЂРѕРІРЅРµР№: С†РµР»СЊ в†’ РїРѕР±РµРґР° в†’ Р·РІС‘Р·РґС‹ в†’ РїСЂРѕРіСЂРµСЃСЃ в†’ СЂР°Р·Р±Р»РѕРєРёСЂРѕРІРєР°. */
(function () {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const MW = window.MW;
  if (!MW) { console.log('LEVELFLOW: РЅРµС‚ MW'); return; }
  const R = MW.rules, M = MW.map, St = MW.state;
  const errors = [];
  window.addEventListener('error', e => errors.push(e.message));
  (async () => {
    const out = { steps: [] };
    try { localStorage.removeItem('mw_progress'); } catch (e) {}
    const lvl = { id: 2, map: 'classic', diff: 'easy', goal: { type: 'build', n: 3 }, par: 12, name: 'РҐРѕР·СЏР№СЃС‚РІРѕ', desc: '3 РїРѕСЃС‚СЂРѕР№РєРё' };
    await R.newGame('easy', 'classic', 'classic', lvl);
    await wait(200);
    const S = St.S;
    out.steps.push('СѓСЂРѕРІРµРЅСЊ РІ РїР°СЂС‚РёРё: ' + (S.level ? S.level.id : 'РЅРµС‚'));
    S.gold[0] = 900;
    for (let i = 0; i < 3; i++) {
      R.buildMode('farm');
      let cell = null;
      for (let y = 0; y < 10 && !cell; y++) for (let x = 0; x < 14; x++)
        if (M.canBuildAt(x, y) && !S.builds.some(o => o.x === x && o.y === y)) { cell = { x, y }; break; }
      if (cell) R.handleClick(cell.x, cell.y);
      await wait(60);
    }
    out.steps.push('РїРѕСЃС‚СЂРѕРµРє: ' + S.builds.length);
    await R.endTurn();
    await wait(400);
    out.steps.push('РїРѕР±РµРґРёС‚РµР»СЊ: ' + S.winner + ' (РѕР¶РёРґР°РµРј 0)');
    out.steps.push('СЌРєСЂР°РЅ РїРѕР±РµРґС‹: ' + !document.getElementById('over').hidden);
    out.steps.push('С‚РµРєСЃС‚: ' + (document.getElementById('overText').textContent || '').slice(0, 46));
    let prog = {};
    try { prog = JSON.parse(localStorage.getItem('mw_progress') || '{}'); } catch (e) {}
    out.steps.push('РїСЂРѕРіСЂРµСЃСЃ: ' + JSON.stringify(prog));
    /* РїРѕСЃР»Рµ РїРѕР±РµРґС‹ СѓСЂРѕРІРµРЅСЊ РґРѕР»Р¶РµРЅ РѕС‚РєСЂС‹С‚СЊСЃСЏ РІ РјРµРЅСЋ */
    MW.ui.renderLevels();
    const card = document.querySelector('.lvlBtn[data-level="3"]') || document.querySelectorAll('.lvlBtn')[2];
    out.steps.push('РєР°СЂС‚РѕС‡РєР° 3-РіРѕ СѓСЂРѕРІРЅСЏ Р·Р°Р±Р»РѕРєРёСЂРѕРІР°РЅР°: ' + (card ? card.disabled : 'РЅРµС‚ РєР°СЂС‚РѕС‡РєРё'));
    /* РїРѕРІС‚РѕСЂРЅР°СЏ РїРѕР±РµРґР° РЅРµ РґРѕР»Р¶РЅР° Р»РѕРјР°С‚СЊ РїСЂРѕРіСЂРµСЃСЃ */
    out.errors = errors;
    window.__result = out;
    console.log('=== LEVELFLOW ===');
    for (const s of out.steps) console.log('  ' + s);
    console.log('  РѕС€РёР±РєРё: ' + (errors.length ? errors.join(';') : 'РЅРµС‚'));
    console.log('=== РљРћРќР•Р¦ ===');
  })().catch(e => { window.__result = { error: String(e) }; console.log('LEVELFLOW EXC ' + e); });
})();
