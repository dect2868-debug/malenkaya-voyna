/* Мобильная проверка: 3D-движок в узком экране (390×844) — тап по клетке. */
(function () {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const errors = [];
  window.addEventListener('error', e => errors.push(e.message));
  (async () => {
    const out = { steps: [] };
    const old = document.getElementById('mTest'); if (old) old.remove();
    const f = document.createElement('iframe');
    f.id = 'mTest';
    f.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:844px;z-index:99999;border:0;background:#000';
    f.src = '/?engine=three';
    document.body.appendChild(f);
    for (let i = 0; i < 60; i++) {
      const w = f.contentWindow;
      if (w && w.MW && f.contentDocument.getElementById('menu')) break;
      await wait(250);
    }
    const d = f.contentDocument, w = f.contentWindow;
    if (!w || !w.MW) { window.__mob = { error: 'iframe не загрузился' }; return; }
    out.steps.push('загружено, горизонтальный скролл: ' + (d.documentElement.scrollWidth > d.documentElement.clientWidth));
    d.querySelector('.dBtn[data-d="normal"]').click();
    await wait(400);
    const S = w.MW.state.S;
    out.steps.push('партия: ' + (S ? S.mapId + ' юнитов:' + S.units.length : 'нет'));
    const u = S.units.filter(x => x.side === 0)[0];
    const c = w.MW3D.cellPos(u.x, u.y);
    const p = w.MW3D.proj(c.wx, c.y + 0.2, c.wz);
    const cv3 = d.getElementById('cv3'), rc = cv3.getBoundingClientRect();
    cv3.dispatchEvent(new PointerEvent('pointerdown', {
      pointerType: 'touch', bubbles: true, cancelable: true, button: 0, isPrimary: true,
      clientX: rc.left + (p.x / 896) * rc.width,
      clientY: rc.top + (p.y / 640) * rc.height
    }));
    await wait(200);
    const sel = w.MW.state.S.sel;
    out.steps.push('тап по клетке ' + u.x + ',' + u.y + ' → выбран: ' + (sel ? sel.x + ',' + sel.y : 'НЕТ'));
    /* тап по карточке найма и кнопка конца хода */
    const card = d.querySelectorAll('#shop .sCard')[0];
    card.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true, cancelable: true, button: 0, isPrimary: true }));
    card.click();
    out.steps.push('найм через тап: ' + (w.MW.state.S.spawn || 'нет'));
    d.getElementById('mEnd').click();
    await wait(1500);
    out.steps.push('после конца хода: ход ' + w.MW.state.S.turnNo + ' busy:' + w.MW.state.S.busy);
    out.steps.push('ошибки: ' + (errors.length ? errors.join(';') : 'нет'));
    window.__mob = out;
    console.log('=== MOBILE ===');
    for (const s of out.steps) console.log('  ' + s);
    console.log('=== КОНЕЦ ===');
  })().catch(e => { window.__mob = { error: String(e) }; console.log('MOBILE EXC ' + e); });
})();
