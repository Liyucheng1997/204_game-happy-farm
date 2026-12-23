/* 多语言:zh / en。t('key', ...args) 里的 {0} {1} 会被参数替换 */
let lang = 'zh';
try { lang = localStorage.getItem('hf-lang') || ((navigator.language || 'zh').toLowerCase().startsWith('zh') ? 'zh' : 'en'); } catch (e) {}

const D = {
  zh: {},
  en: {},
};
export function addStrings(zh, en) {
  Object.assign(D.zh, zh);
  Object.assign(D.en, en);
}
export function t(key, ...args) {
  let s = D[lang][key] ?? D.zh[key] ?? key;
  args.forEach((a, i) => { s = s.replaceAll(`{${i}}`, a); });
  return s;
}
export const nm = (o) => (o && typeof o === 'object' ? o[lang] || o.zh : o);
export const getLang = () => lang;
try { document.documentElement.lang = lang; } catch (e) {}
export function setLang(l) {
  lang = l;
  try { localStorage.setItem('hf-lang', l); } catch (e) {}
}
