/**
 * 幾何計算測試：直接呼叫 utils/svg/svg_geometry.js，不開瀏覽器、不產生檔案。
 *
 * 使用方式: node test_geometry.js
 */

const assert = require('assert');
const {
    arcToCubicCurves, parseSvgPath, rectToPath, pointsToPath, subdivideCurves, nonzeroPathGroups,
    flattenSubpaths, polygonArea, clipPolygonConvex, extendForArrows
} = require('./utils/svg/svg_geometry');

const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 0.01, `${message}：${actual} ≠ ${expected}`);
const areaOf = d => Math.abs(polygonArea(flattenSubpaths(parseSvgPath(d), 64)[0]));

// 路徑解析：相對座標、省略指令、S/T 對稱控制點、緊貼的圓弧旗標、語法錯誤
assert.deepStrictEqual(parseSvgPath('m10 10 5 0v5h-5z'), [
    { code: 'M', x: 10, y: 10 }, { code: 'L', x: 15, y: 10 }, { code: 'L', x: 15, y: 15 }, { code: 'L', x: 10, y: 15 }, { code: 'Z' }
]);
assert.deepStrictEqual(parseSvgPath('M0 0C0 10 10 10 10 0S20-10 20 0')[2], { code: 'C', x1: 10, y1: -10, x2: 20, y2: -10, x: 20, y: 0 });
assert.deepStrictEqual(parseSvgPath('M0 0Q5 10 10 0T20 0')[2], { code: 'Q', x1: 15, y1: -10, x: 20, y: 0 });
const packed = parseSvgPath('M0 0a10 10 0 0110 10').at(-1);
near(packed.x, 10, '旗標緊貼時的終點 x');
near(packed.y, 10, '旗標緊貼時的終點 y');
assert.strictEqual(parseSvgPath('M0 0 L10 10 L oops').length, 2, '遇到語法錯誤時保留前面的指令');
assert.deepStrictEqual(parseSvgPath(''), []);
console.log('✓ 路徑解析');

// 圓弧與基本圖形：用面積確認外形
near(areaOf('M100 0 A100 100 0 0 1 -100 0 A100 100 0 0 1 100 0 Z') / (Math.PI * 1e4), 1, '兩段半圓弧合起來是正圓');
assert.deepStrictEqual(arcToCubicCurves(5, 5, 10, 10, 0, 0, 1, 5, 5), [], '起點等於終點的圓弧要略過');
near(areaOf(rectToPath(0, 0, 200, 100, null, null)), 20000, '直角矩形面積');
near(areaOf(rectToPath(0, 0, 100, 100, 999, null)) / (Math.PI * 2500), 1, '圓角過大時限制成圓形');
assert.strictEqual(pointsToPath('0,0 10,0 10,10'), 'M 0 0 L 10 0 L 10 10 Z');
assert.strictEqual(pointsToPath('0,0 10,0', false), 'M 0 0 L 10 0');
const curve = parseSvgPath('M0 0 C0 100 100 100 100 0 Z');
assert.strictEqual(subdivideCurves(curve, 4).length, 6);
near(Math.abs(polygonArea(flattenSubpaths(subdivideCurves(curve, 4), 32)[0])) / Math.abs(polygonArea(flattenSubpaths(curve, 128)[0])), 1, '細分曲線不改變外形');
console.log('✓ 圓弧與基本圖形');

// 子路徑分組：反方向的內框是洞（原樣就對，回傳 null），同方向的內框是實心
const outer = 'M0 0H100V100H0Z';
assert.strictEqual(nonzeroPathGroups(parseSvgPath(`${outer}M20 20V80H80V20Z`)), null);
const solid = nonzeroPathGroups(parseSvgPath(`${outer}M20 20H80V80H20Z`));
assert.deepStrictEqual([solid.groups, solid.strokeOnly], [[[0]], [1]]);
assert.deepStrictEqual(nonzeroPathGroups(parseSvgPath(`${outer}M50 50H150V150H50Z`)).groups, [[0], [1]], '同方向又部分重疊的各自填色');
console.log('✓ 子路徑分組');

// 裁切與箭頭延長
const square = [[0, 0], [100, 0], [100, 100], [0, 100]];
near(polygonArea(clipPolygonConvex([[50, 50], [150, 50], [150, 150], [50, 150]], square)), 2500, '只留下重疊的部分');
assert.deepStrictEqual(clipPolygonConvex([[200, 200], [300, 200], [300, 300]], square), [], '完全在外面時沒有剩下');
const line = parseSvgPath('M0 0 L100 0');
extendForArrows(line, { start: { ext: 5 }, end: { ext: 10 } });
assert.deepStrictEqual([line[0].x, line.at(-1).x], [-5, 110], '兩端沿線的方向往外延長');
console.log('✓ 裁切與箭頭延長');

console.log('🎉 幾何計算測試順利通過！');
