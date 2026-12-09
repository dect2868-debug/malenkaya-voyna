import {test,describe} from 'node:test';
import assert from 'node:assert/strict';
import {clampZoom,clampTarget,panDelta,zoomAround,pixelScale,ZOOM_MIN,ZOOM_MAX} from '../src/core/camera.js';

describe('камера', () => {
  test('зум ограничен пределами', () => {
   assert.equal(clampZoom(0.01), ZOOM_MIN);
   assert.equal(clampZoom(99), ZOOM_MAX);
   assert.equal(clampZoom(1), 1);
  });
  test('взгляд не уходит далеко за поле', () => {
   const t = { x: 99, z: -99 };
   clampTarget(t, 7, 5);
   assert.ok(t.x <= 9.5 && t.x >= -9.5);
   assert.ok(t.z <= 7.5 && t.z >= -7.5);
   const t2 = { x: 0, z: 0 };
   clampTarget(t2, 7, 5);
   assert.equal(t2.x, 0); assert.equal(t2.z, 0);
  });
  test('сдвиг вправо двигает взгляд влево по полю', () => {
   const d = panDelta(100, 0, 0, 1);
   assert.ok(d.x < 0, 'вправо -> взгляд влево');
   assert.ok(Math.abs(d.z) < 1e-9);
  });
  test('сдвиг вниз двигает взгляд к врагу (вглубь экрана)', () => {
   const d = panDelta(0, 100, 0, 1);
   assert.ok(d.z < 0, 'вниз -> взгляд дальше по полю');
   assert.ok(Math.abs(d.x) < 1e-9);
  });
  test('зум к курсору удерживает точку на месте', () => {
   const target = { x: 0, z: 0 };
   const g = { x: 5, z: 0 };
   const r = zoomAround(1, 0.5, g, target);
   assert.ok(r.zoom < 1, 'приблизились');
   /* точка под курсором должна остаться на экране: смещение взгляда пропорционально изменению зума */
   const relBefore = (target.x - g.x), relAfter = (r.target.x - g.x);
   assert.ok(Math.abs(relAfter - relBefore * r.zoom) < 1e-9);
  });
  test('зум без точки под курсором двигает только масштаб', () => {
   const r = zoomAround(1, 1.2, null, { x: 3, z: -2 });
   assert.equal(r.target.x, 3); assert.equal(r.target.z, -2);
   assert.ok(r.zoom > 1);
  });
  test('масштаб пикселя растёт с расстоянием', () => {
   const a = pixelScale(10, 52, 640), b = pixelScale(20, 52, 640);
   assert.ok(b > a);
   assert.ok(a > 0);
  });
});
