'use strict';

/* 从同一份示例生成离线数据和导入表格。 */
const fs = require('node:fs');
const prettier = require('prettier');
const sample = require('../示例数据.json');

async function generate() {
  const file = 'assets/store.js';
  const source = fs.readFileSync(file, 'utf8');
  const start = source.indexOf('  var SAMPLE = ');
  const end = source.indexOf('  /* ---------- 通用工具');
  if (start < 0 || end <= start) throw Error('未找到示例数据区');
  const data = '  var SAMPLE = ' + JSON.stringify(sample) + ';\n  var SEED_COUNT = SAMPLE.exams.length;\n\n';
  const options = await prettier.resolveConfig(file);
  fs.writeFileSync(
    file,
    await prettier.format(source.slice(0, start) + data + source.slice(end), { ...options, filepath: file })
  );
  global.window = {};
  require('../assets/store.js');
  fs.writeFileSync('示例数据.csv', '\uFEFF' + global.window.Store.toCSV(sample) + '\n');
}

generate();
