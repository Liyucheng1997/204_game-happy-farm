// 把 three.js 运行所需文件复制到 vendor/,让游戏可离线运行(Steam 打包用)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'node_modules', 'three');
const dst = path.join(root, 'vendor', 'three');
fs.rmSync(dst, { recursive: true, force: true });
const copy = (rel) => {
  fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true });
  fs.cpSync(path.join(src, rel), path.join(dst, rel), { recursive: true });
};
['build/three.module.js', 'build/three.core.js', 'LICENSE'].forEach(copy);
['postprocessing', 'shaders', 'utils', 'geometries', 'math', 'controls'].forEach((d) => copy(path.join('examples/jsm', d)));
console.log('vendor ok ->', dst);
