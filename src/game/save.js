/* 存档:Electron 下写入 userData 文件(Steam Cloud 可同步),网页下用 localStorage */
const KEY = 'happyfarm-save-v3';
const BAK = 'happyfarm-save-v3-bak';

export const hasElectron = () => typeof window !== 'undefined' && !!window.electronAPI?.saveGame;

export async function writeSave(obj) {
  const json = JSON.stringify(obj);
  try {
    if (hasElectron()) {
      if (!(await window.electronAPI.saveGame(json))) return false;
    }
    else {
      const prev = localStorage.getItem(KEY);
      if (prev) localStorage.setItem(BAK, prev);
      localStorage.setItem(KEY, json);
    }
    return true;
  } catch (e) {
    console.error('存档失败', e);
    return false;
  }
}
export async function readSave() {
  try {
    let json = null;
    if (hasElectron()) json = await window.electronAPI.loadGame();
    else json = localStorage.getItem(KEY);
    if (!json) return null;
    const d = JSON.parse(json);
    return d && d.v === 3 ? d : null;
  } catch (e) {
    console.error('读档失败', e);
    try {
      const b = localStorage.getItem(BAK);
      if (b) return JSON.parse(b);
    } catch (e2) {}
    return null;
  }
}
export async function hasSave() {
  return !!(await readSave());
}
export async function deleteSave() {
  try {
    if (hasElectron()) await window.electronAPI.deleteGame?.();
    localStorage.removeItem(KEY); localStorage.removeItem(BAK);
  } catch (e) {}
}
