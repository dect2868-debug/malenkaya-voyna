/* ============================================================
   Математика камеры (чистый модуль — без DOM и Three.js).
   Используется 3D-движком и покрыта тестами tests/camera.test.mjs.
   ============================================================ */

/* пределы зума: меньше — ближе, больше — дальше */
export const ZOOM_MIN = 0.34, ZOOM_MAX = 2.6;
/* насколько можно увести взгляд за пределы поля */
export const PAN_MARGIN = 2.5;

export function clampZoom(z){
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
}

/* не даём увести камеру слишком далеко от поля */
export function clampTarget(t, hx, hz, margin = PAN_MARGIN){
  const lx = hx + margin, lz = hz + margin;
  t.x = Math.max(-lx, Math.min(lx, t.x));
  t.z = Math.max(-lz, Math.min(lz, t.z));
  return t;
}

/* сдвиг камеры по экрану: пиксели -> мировые единицы.
   dx — вправо, dy — вниз; az — азимут камеры; scale — размер пикселя в мире. */
export function panDelta(dx, dy, az, scale){
  const intoX = -Math.sin(az), intoZ = -Math.cos(az);   /* направление «в экран» */
  const rightX = Math.cos(az), rightZ = -Math.sin(az);  /* направление «вправо» */
  return { x: (-rightX * dx + intoX * dy) * scale, z: (-rightZ * dx + intoZ * dy) * scale };
}

/* зум с сохранением точки под курсором: точка g остаётся на месте */
export function zoomAround(zoom, factor, g, target){
  const next = clampZoom(zoom * factor);
  if (!g) return { zoom: next, target: { x: target.x, z: target.z } };
  const ratio = next / zoom;
  return { zoom: next, target: { x: g.x + (target.x - g.x) * ratio, z: g.z + (target.z - g.z) * ratio } };
}

/* размер пикселя экрана в мировых единицах на расстоянии dist */
export function pixelScale(dist, fovDeg, heightPx){
  const f = fovDeg * Math.PI / 180;
  return 2 * dist * Math.tan(f / 2) / Math.max(240, heightPx);
}
