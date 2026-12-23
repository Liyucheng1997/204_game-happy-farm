/* 标题界面 + 角色创建 */
import * as THREE from 'three';
import { Farmer, SKINS, HAIR_COLORS, OUTFITS, DEFAULT_LOOK } from '../models/character.js';
import { t, nm, getLang, setLang } from './i18n.js';
import { icon } from './svg.js';
import { readSave, hasElectron } from '../game/save.js';
import { el } from '../core/util.js';
import { P } from '../game/state.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');

export class TitleUI {
  constructor(ui) {
    this.ui = ui;
    this.game = ui.game;
    this.root = null;
    this.saveInfo = null;
  }
  async show() {
    const game = this.game;
    if (this.root) this.root.remove();
    const d = readSave ? await readSave() : null;
    this.saveInfo = d;
    const root = el('div');
    root.id = 'title';
    const en = getLang() === 'en';
    root.innerHTML = `
      <div class="corner"></div>
      <div class="t-left"><div class="logo"><div class="l1">${en ? 'Happy Farm' : '开心农场'}</div><div class="l2">${['spring', 'summer', 'autumn', 'winter'].map((x) => icon(x)).join('')}<span>${t('title.sub')}</span></div></div>
      <div class="menu"></div></div>
      <div class="title-foot">v2.0 · ${t('title.foot')}</div>`;
    const menu = root.querySelector('.menu');
    const add = (label, ic, cls, fn) => { const b = el('button', 'btn lg ' + cls, `${icon(ic)} ${label}`); b.addEventListener('click', () => { game.audio.resume(); game.audio.sfx('click'); fn(); }); menu.appendChild(b); return b; };
    if (d) {
      const info = d.player ? `${d.player.farmName} · Lv.${d.player.level}` : '';
      const b = add(t('title.continue'), 'right', '', async () => { const ok = await game.continueGame(); if (!ok) this.ui.toast(t('toast.loadFail'), 'warn'); });
      b.insertAdjacentHTML('beforeend', `<small>${info}</small>`);
    }
    add(t('title.new'), 'plus', d ? 'gold' : '', () => {
      if (d && !confirm(t('title.overwrite'))) return;
      this.creator();
    });
    { const b = add(t('title.tour'), 'sparkle', 'tour', () => { this.ui.fade(true).then(async () => { await game.startTour(); this.ui.fade(false); }); }); b.insertAdjacentHTML('beforeend', `<small>${t('title.tourHint')}</small>`); }
    add(t('pause.settings'), 'gear', 'ghost', () => this.ui.panels.settings());
    if (hasElectron()) add(t('pause.quit'), 'close', 'red', () => window.electronAPI.quit());
    // 语言切换
    const corner = root.querySelector('.corner');
    const lang = el('button', 'btn ghost sm', getLang() === 'zh' ? 'English' : '简体中文');
    lang.addEventListener('click', () => { setLang(getLang() === 'zh' ? 'en' : 'zh'); location.reload(); });
    corner.appendChild(lang);
    const snd = el('button', 'btn ghost sm', icon('sound'));
    snd.addEventListener('click', () => { game.audio.resume(); game.audio.setMuted(!game.audio.muted); snd.style.opacity = game.audio.muted ? 0.5 : 1; });
    corner.appendChild(snd);
    const cr = el('button', 'btn ghost sm', icon('star'));
    cr.addEventListener('click', () => { game.audio.resume(); game.audio.sfx('click'); this.ui.panels.credits(); });
    corner.appendChild(cr);
    document.getElementById('ui-root').appendChild(root);
    root.style.pointerEvents = 'none';
    this.root = root;
  }
  hide() {
    if (this.root) { this.root.remove(); this.root = null; }
    this.game.post.fade = 1;
  }

  /* ---------------- 角色创建 ---------------- */
  creator(edit = false) {
    const game = this.game, ui = this.ui;
    const look = edit ? { ...P.look } : { ...DEFAULT_LOOK };
    let farmName = t('default.farmName');
    let stopPreview = null;
    const api = ui.modal({
      id: 'creator', title: edit ? t('creator.edit') : t('creator.title'), icon: 'home', cls: 'mid', modalLock: false,
      onClose: () => stopPreview?.(),
      render: (body, tab, ap) => {
        body.innerHTML = `<div class="creator"><div class="preview-box"><canvas></canvas></div><div class="opts">
          ${edit ? '' : `<div class="field"><label>${t('creator.farmName')}</label><input type="text" maxlength="14" value="${farmName}" id="cn-name"></div>`}
          <div class="field"><label>${t('creator.skin')}</label><div class="swatches" id="sw-skin"></div></div>
          <div class="field"><label>${t('creator.hair')}</label><div class="stepper" id="st-hair"></div></div>
          <div class="field"><label>${t('creator.hairColor')}</label><div class="swatches" id="sw-hairc"></div></div>
          <div class="field"><label>${t('creator.outfit')}</label><div class="swatches" id="sw-outfit"></div></div>
          <div class="field"><label>${t('creator.hat')}</label><div class="stepper" id="st-hat"></div></div>
          </div></div>`;
        const farmer = new Farmer(look);
        const cv = body.querySelector('canvas');
        const renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
        renderer.toneMapping = THREE.NeutralToneMapping;
        renderer.setClearColor(0, 0);
        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x8a9a6a, 1.6));
        const sun = new THREE.DirectionalLight(0xfff4e0, 2.8); sun.position.set(2, 4, 3); scene.add(sun);
        scene.add(farmer.group);
        farmer.setTool('hand');
        const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
        cam.position.set(0, 0.85, 4.1); cam.lookAt(0, 0.68, 0);
        let run = true, ang = 0.4, last = performance.now(), drag = false, lx = 0;
        cv.addEventListener('pointerdown', (e) => { drag = true; lx = e.clientX; cv.setPointerCapture(e.pointerId); });
        cv.addEventListener('pointermove', (e) => { if (drag) { ang += (e.clientX - lx) * 0.012; lx = e.clientX; } });
        cv.addEventListener('pointerup', () => (drag = false));
        const tick = (now) => {
          if (!run) return;
          const dt = Math.min(0.05, (now - last) / 1000); last = now;
          const w = cv.clientWidth, h = cv.clientHeight;
          if (cv.width !== w * renderer.getPixelRatio() || cv.height !== h * renderer.getPixelRatio()) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
          if (!drag) ang += dt * 0.5;
          farmer.group.rotation.y = ang;
          farmer.update(dt, 0);
          renderer.render(scene, cam);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        stopPreview = () => { run = false; renderer.dispose(); renderer.forceContextLoss(); farmer.dispose(); };
        const apply = () => farmer.setLook(look);
        const swatch = (sel, list, key) => {
          const box = body.querySelector(sel);
          list.forEach((c, i) => {
            const s = el('div', 'sw' + (look[key] === i ? ' on' : ''));
            s.style.background = hex(c);
            s.addEventListener('click', () => { look[key] = i; box.querySelectorAll('.sw').forEach((x, k) => x.classList.toggle('on', k === i)); apply(); game.audio.sfx('click'); farmer.play('cheer', 0.8); });
            box.appendChild(s);
          });
        };
        swatch('#sw-skin', SKINS, 'skin'); swatch('#sw-hairc', HAIR_COLORS, 'hairColor'); swatch('#sw-outfit', OUTFITS, 'outfit');
        const stepper = (sel, key, n, nameFn) => {
          const box = body.querySelector(sel);
          const lab = el('span', '', nameFn(look[key]));
          const b1 = el('button', 'btn sm', icon('left')), b2 = el('button', 'btn sm', icon('right'));
          const set = (d) => { look[key] = (look[key] + d + n) % n; lab.textContent = nameFn(look[key]); apply(); game.audio.sfx('click'); };
          b1.addEventListener('click', () => set(-1)); b2.addEventListener('click', () => set(1));
          box.append(b1, lab, b2);
        };
        stepper('#st-hair', 'hairStyle', 4, (i) => t('hair.' + i));
        stepper('#st-hat', 'hat', 5, (i) => t('hat.' + i));
        const nm2 = body.querySelector('#cn-name');
        if (nm2) {
          nm2.addEventListener('input', () => (farmName = nm2.value));
          nm2.addEventListener('keydown', (e) => e.stopPropagation());
        }
      },
      foot: (foot, ap) => {
        const go = el('button', 'btn gold lg', `${icon(edit ? 'check' : 'right')} ${edit ? t('creator.apply') : t('creator.start')}`);
        go.addEventListener('click', async () => {
          if (edit) {
            P.look = { ...look };
            game.player.farmer.setLook(P.look);
            ap.close();
            if (!(await game.save())) ui.toast(t('toast.saveFail'), 'warn');
            return;
          }
          const nmv = (farmName || '').trim() || t('default.farmName');
          ap.close();
          ui.fade(true).then(async () => {
            await game.newGame({ name: nmv, look: { ...look } });
            ui.fade(false);
          });
        });
        foot.appendChild(go);
      },
    });
  }
}
