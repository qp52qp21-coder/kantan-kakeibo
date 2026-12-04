// 色えらび(COLOR-CORE)のテスト。使い方: node scripts/test-colors.js
// index.html の中の COLOR-CORE の印の間だけを取り出して試す(画面には触らない)
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/\/\* ==== COLOR-CORE START ==== \*\/([\s\S]*?)\/\* ==== COLOR-CORE END ==== \*\//);
if (!m) { console.log('NG: index.html に COLOR-CORE が見つからない'); process.exit(1); }
const C = {};
vm.runInNewContext(m[1] + `
  Object.assign(OUT, {BG_SWATCHES, MAIN_SWATCHES, THEMES, DEFAULT_THEME,
    contrastRatio, toOklch, scoreHex, scoreCombo, recommend,
    resolveTheme: typeof resolveTheme==='function'?resolveTheme:undefined,
    themeVars: typeof themeVars==='function'?themeVars:undefined});`, { OUT: C });

let fails = 0;
function check(name, cond, info) {
  if (cond) console.log('OK  ', name);
  else { fails++; console.log('NG  ', name, info !== undefined ? JSON.stringify(info) : ''); }
}
const hex = (list, id) => list.find(s => s.id === id).hex;
const ALL = [];
C.BG_SWATCHES.forEach(b => C.MAIN_SWATCHES.forEach(mn => ALL.push([b.id, mn.id])));

// ---- Task 1: 色見本と点数 ----
check('swatch_counts',
  C.BG_SWATCHES.map(s => s.id).join() === 'shiro,kinari,gray,mint,wakaba,mizuiro,sora,lavender,sakura,lemon' &&
  C.MAIN_SWATCHES.map(s => s.id).join() === 'aka,shuiro,orange,karashi,olive,midori,aomidori,ao,kon,murasaki,budou,rose');
check('mint_values', hex(C.BG_SWATCHES, 'mint') === '#F0F6F1' && hex(C.MAIN_SWATCHES, 'midori') === '#4E8A6C');
check('bg_text_readable', C.BG_SWATCHES.every(s => C.contrastRatio(s.hex, '#374440') >= 7),
  C.BG_SWATCHES.map(s => [s.id, +C.contrastRatio(s.hex, '#374440').toFixed(2)]));
check('bg_is_pale', C.BG_SWATCHES.every(s => C.toOklch(s.hex).L >= 0.93),
  C.BG_SWATCHES.map(s => [s.id, +C.toOklch(s.hex).L.toFixed(3)]));
// midori は今のミントの色(お子さんが選んだ色)なので変えない。白文字とのコントラスト比は約4.1のため 4.0 以上でよしとする
check('main_white_readable', C.MAIN_SWATCHES.every(s => C.contrastRatio(s.hex, '#FFFFFF') >= (s.id === 'midori' ? 4.0 : 4.5)),
  C.MAIN_SWATCHES.map(s => [s.id, +C.contrastRatio(s.hex, '#FFFFFF').toFixed(2)]));
check('themes_score_80', C.THEMES.every(t => C.scoreCombo(t.bg, t.main).total >= 80),
  C.THEMES.map(t => [t.id, C.scoreCombo(t.bg, t.main).total]));
check('mint_ok', C.scoreCombo('mint', 'midori').ok === true);
const shapeBad = ALL.filter(([b, mn]) => {
  const r = C.scoreCombo(b, mn);
  const sum = r.parts.reduce((a, p) => a + p.score, 0);
  return !(r.parts.length === 3 && r.parts.reduce((a, p) => a + p.max, 0) === 100 &&
    r.parts.every(p => p.score >= 0 && p.score <= p.max && p.reason && ['ok', 'mid', 'ng'].includes(p.mark)) &&
    r.total === sum && typeof r.word === 'string' && r.word);
});
check('parts_shape', shapeBad.length === 0, shapeBad.slice(0, 3));
const ngList = ALL.filter(([b, mn]) => !C.scoreCombo(b, mn).ok);
check('some_ng', ngList.length > 0);
check('blocked_rule', C.scoreHex('#FFFFFF', '#9FE0C0').blocked === true && C.scoreHex('#FFFFFF', '#9FE0C0').ok === false);
if (ngList.length) {
  const [b, mn] = ngList[0];
  const r = C.recommend(b, mn);
  const good = l => l.length <= 3 && l.length > 0 &&
    l.every((x, i) => (i === 0 || l[i - 1].total >= x.total));
  check('recommend_sorted',
    good(r.mains) && good(r.bgs) &&
    r.mains.every(x => x.id !== mn && C.scoreCombo(b, x.id).ok) &&
    r.bgs.every(x => x.id !== b && C.scoreCombo(x.id, mn).ok), r);
}
// spec: 色みがほぼない扱いは しろ・きなり・グレー だけ。ミントは色のある背景として相性を見る
const neutralReason = C.scoreCombo('shiro', 'aka').parts.find(p => p.key === 'harmony').reason;
check('only_three_neutral', C.BG_SWATCHES.filter(b =>
  C.scoreCombo(b.id, 'aka').parts.find(p => p.key === 'harmony').reason === neutralReason).map(b => b.id).join() === 'shiro,kinari,gray',
  C.BG_SWATCHES.map(b => [b.id, C.scoreCombo(b.id, 'aka').parts.find(p => p.key === 'harmony').reason.slice(0, 8)]));
// 反対の色どうし(補色)を ✔ にしたのに、トーンで「あたたかい色とつめたい色がまざって」と ✕ にしない(理由が食いちがう)
const tempReason = 'あたたかい色とつめたい色がまざって、ちぐはぐに見えやすいかも';
const contradict = ALL.filter(([b, mn]) => {
  const r = C.scoreCombo(b, mn);
  return r.parts.find(p => p.key === 'harmony').reason.startsWith('反対の色') && r.parts.find(p => p.key === 'tone').reason === tempReason;
});
check('opposite_no_temp_contradiction', contradict.length === 0, contradict.slice(0, 4));
check('neutral_bg_harmony', ['shiro', 'kinari', 'gray'].every(b =>
  C.MAIN_SWATCHES.every(mn => C.scoreCombo(b, mn.id).parts.find(p => p.key === 'harmony').mark !== 'ng')));

// ---- Task 2: 反映と保存 ----
if (process.argv.includes('--task1')) {
  // 色見本と点数だけを試すとき(反映と保存の関数を作る前)
} else if (C.resolveTheme) {
  const D = JSON.stringify(C.DEFAULT_THEME);
  check('resolve_parent', JSON.stringify(C.resolveTheme({ bg: 'sakura', main: 'rose' }, 'parent')) === D);
  check('resolve_valid', JSON.stringify(C.resolveTheme({ bg: 'sakura', main: 'rose' }, 't1')) === JSON.stringify({ bg: 'sakura', main: 'rose' }));
  check('resolve_broken', [null, 'x', { bg: 'sakura' }, { bg: 'nai', main: 'rose' }, undefined]
    .every(raw => JSON.stringify(C.resolveTheme(raw, 't1')) === D));
  const v = C.themeVars(C.DEFAULT_THEME);
  // ミントは今までとまったく同じ色(CLAUDE.md の値)
  check('vars_mint', v['--bg'] === '#F0F6F1' && v['--accent'] === '#4E8A6C' &&
    v['--accent-soft'] === '#E2F0E8' && v['--line'] === '#DCEBE0', v);
  const softBad = ALL.filter(([b, mn]) => C.contrastRatio(C.themeVars({ bg: b, main: mn })['--accent-soft'], '#374440') < 4.5);
  check('vars_soft_readable', softBad.length === 0, softBad.slice(0, 3));
} else {
  check('resolveTheme_exists', false);
}

// 点数の分布(目で見る用)
const totals = ALL.map(([b, mn]) => C.scoreCombo(b, mn).total);
console.log(`\n120通り: 合格 ${ALL.length - ngList.length} / NG ${ngList.length}  最低 ${Math.min(...totals)} 最高 ${Math.max(...totals)}`);
if (fails) { console.log(`\nNG: ${fails} 件`); process.exit(1); }
console.log('\nOK: すべて通りました');
