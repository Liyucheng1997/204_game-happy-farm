/* 开发工具:摆好样板农场并截取高清宣传图(仅本地开发使用) */
import { buildShowcase as build, stockShowcase } from '../src/game/showcase.js';
export async function buildShowcase(game) { build(game); stockShowcase(game); }
/* 以指定分辨率截图并保存到 docs/screenshots(需要 tools/serve.cjs) */
export async function shoot(game, name, w = 1920, h = 1080) {
  const r = game.renderer, oldPR = r.getPixelRatio();
  r.setPixelRatio(1); r.setSize(w, h, false); game.post.setSize(w, h); game.rig.setAspect(w / h); game.fx.resize(h, game.rig.camera.fov);
  for (let i = 0; i < 4; i++) game.tick(1 / 60);
  game.post.render(0);
  await fetch('/__save?path=docs/screenshots/' + name + '.png', { method: 'POST', body: game.canvas.toDataURL('image/png') });
  r.setPixelRatio(oldPR); game.onResize();
}
