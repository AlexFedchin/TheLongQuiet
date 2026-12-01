// prints "name hash" pairs: camera at (cx,cz) looking at (tx,tz)
export const VIEWS = {
  woodcamp: [-234, 166, -225.5, 156.5], weather: [-69, 102.5, -59.5, 106], dock: [28, 84, 44, 73], blind: [121, -156, 116.5, -170],
  beaver: [185, -142, 196, -135], homestead: [-70, 277, -63, 264], orecart: [-222, -372, -240, -377], burntruck: [128, -349, 136, -357.5],
  grass_cabin: [-135, 238, -160, 205], grass_birch: [-290, 95, -310, 60], grass_lake: [-10, 140, -20, 100], grass_forest: [-120, 190, -100, 150],
};
export function hash(name, extra = '') {
  if (FREE[name]) return 'debug&' + FREE[name] + '&h=11&freeze' + extra;
  const [cx, cz, tx, tz] = VIEWS[name];
  const yaw = Math.atan2(-(tx - cx), -(tz - cz));
  return `debug&x=${cx}&z=${cz}&yaw=${yaw.toFixed(3)}&pitch=-0.08&h=11&freeze&nohud${extra}`;
}
if (process.argv[2]) { const pre = process.argv[2]; console.log(Object.keys(VIEWS).map((k) => `${pre}_${k} "${hash(k)}"`).join(' ')); }
// free-camera views (cam=x,y,z&look=x,y,z) where a walking eye height is blocked
export const FREE = { beaver: 'cam=205,8.6,-144.5&look=194,5.4,-135.5', burntruck: 'cam=129.5,12.6,-350&look=136,9.4,-357.5' };
