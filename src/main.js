import './gfx/shading.js';
import { Game } from './game/game.js';
import { UI } from './ui/ui.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);
window.game = game;
const splash = document.getElementById('splash');

game.init().then(() => {
  game.ui = new UI(game);
  document.body.classList.add('ready');
  if (splash) {
    setTimeout(() => { splash.classList.add('out'); setTimeout(() => splash.remove(), 700); }, 250);
  }
  if (window.__autostart) game.newGame({ name: '测试农场', look: { skin: 1, hairStyle: 0, hairColor: 4, outfit: 0, hat: 1 } });
}).catch((e) => {
  console.error(e);
  document.getElementById('boot-error').textContent = String((e && e.stack) || e);
  if (splash) splash.remove();
});
