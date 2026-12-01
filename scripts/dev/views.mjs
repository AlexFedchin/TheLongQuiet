// prints "name hash" pairs: camera at (cx,cz) looking at (tx,tz)
export const VIEWS = {
  woodcamp: [-238, 168, -227, 158], weather: [-78, 100, -60, 106], dock: [30, 98, 45, 72], blind: [118, -156, 116.5, -172],
  beaver: [190, -158, 195, -137], homestead: [-74, 280, -64, 266], orecart: [-205, -374, -240, -376], burntruck: [150, -352, 148, -338],
  grass_cabin: [-135, 238, -160, 205], grass_birch: [-290, 95, -310, 60], grass_lake: [-10, 140, -20, 100], grass_forest: [-120, 190, -100, 150],
};
export function hash(name, extra = '') {
  const [cx, cz, tx, tz] = VIEWS[name];
  const yaw = Math.atan2(-(tx - cx), -(tz - cz));
  return `debug&x=${cx}&z=${cz}&yaw=${yaw.toFixed(3)}&pitch=-0.08&h=11&freeze&nohud${extra}`;
}
if (process.argv[2]) { const pre = process.argv[2]; console.log(Object.keys(VIEWS).map((k) => `${pre}_${k} "${hash(k)}"`).join(' ')); }
