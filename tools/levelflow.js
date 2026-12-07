/* Проверка логики уровней: цель → победа → звёзды → прогресс → разблокировка. */
(function () {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const MW = window.MW;
  if (!MW) { console.log('LEVELFLOW: нет MW'); return; }
  const R = MW.rules, M = MW.map, St = MW.state;
  const errors = [];
  window.addEventListener('error', e => errors.push(e.message));
  (async () => {
    const out = { steps: [] };
    try { localStorage.removeItem('mw_progress'); } catch (e) {}
    const lvl = { id: 2, map: 'classic', diff: 'easy', goal: { type: 'build', n: 3 }, par: 12, name: 'Хозяйство', desc: '3 постройки' };
    await R.newGame('easy', 'classic', 'classic', lvl);
    await wait(200);
    const S = St.S;
    out.steps.push('уровень в партии: ' + (S.level ? S.level.id : 'нет'));
    S.gold[0] = 900;
    for (let i = 0; i < 3; i++) {
      R.buildMode('farm');
      let cell = null;
      for (let y = 0; y < 10 && !cell; y++) for (let x = 0; x < 14; x++)
        if (M.canBuildAt(x, y) && !S.builds.some(o => o.x === x && o.y === y)) { cell = { x, y }; break; }
      if (cell) R.handleClick(cell.x, cell.y);
      await wait(60);
    }
    out.steps.push('построек: ' + S.builds.length);
    await R.endTurn();
    await wait(400);
    out.steps.push('победитель: ' + S.winner + ' (ожидаем 0)');
    out.steps.push('экран победы: ' + !document.getElementById('over').hidden);
    out.steps.push('текст: ' + (document.getElementById('overText').textContent || '').slice(0, 46));
    let prog = {};
    try { prog = JSON.parse(localStorage.getItem('mw_progress') || '{}'); } catch (e) {}
    out.steps.push('прогресс: ' + JSON.stringify(prog));
    MW.ui.renderLevels();
    const card = document.querySelectorAll('.lvlBtn')[2];
    out.steps.push('карточка 3-го уровня заблокирована: ' + (card ? card.disabled : 'нет карточки'));
    out.errors = errors;
    window.__result = out;
    console.log('=== LEVELFLOW ===');
    for (const s of out.steps) console.log('  ' + s);
    console.log('  ошибки: ' + (errors.length ? errors.join(';') : 'нет'));
    console.log('=== КОНЕЦ ===');
  })().catch(e => { window.__result = { error: String(e) }; console.log('LEVELFLOW EXC ' + e); });
})();
