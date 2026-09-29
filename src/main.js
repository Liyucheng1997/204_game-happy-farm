import { Game } from './game/game.js';
import { UI } from './ui/ui.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);
window.game = game;
game.init().then(() => {
  game.ui = new UI(game);
  document.body.classList.add('ready');
  if (window.__autostart) game.newGame({ name: '测试农场', look: { skin: 1, hairStyle: 0, hairColor: 4, outfit: 0, hat: 1 } });
}).catch((e) => {
  console.error(e);
  document.getElementById('boot-error').textContent = String((e && e.stack) || e);
});
