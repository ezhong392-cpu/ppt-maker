/**
 * 編譯回歸測試：把內建的測試 SVG 實際編譯成 PPTX，再檢查輸出的 DrawingML。
 * 測試專案建立在系統暫存目錄，不會在 repo 內留下任何檔案。
 *
 * 使用方式: node test_compile.js
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const JSZip = require('jszip');
const Engine = require('./core/Engine');

const SVG_HEAD = '<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">';

// 每頁用獨一無二的顏色標記圖形，方便在輸出 XML 中定位
const SLIDES = {
    // 第 1 頁：漸層
    slide_1: `${SVG_HEAD}
  <defs>
    <linearGradient id="h" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#111111"/><stop offset="1" stop-color="#222222"/></linearGradient>
    <linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#333333"/><stop offset="1" stop-color="#444444" stop-opacity="0.25"/></linearGradient>
    <radialGradient id="r"><stop offset="0" stop-color="#555555"/><stop offset="1" stop-color="#666666" stop-opacity="0"/></radialGradient>
    <linearGradient id="c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#777777"/><stop offset="1" stop-color="#888888"/></linearGradient>
    <radialGradient id="off" cx="30%" cy="30%"><stop offset="0" stop-color="#999999"/><stop offset="1" stop-color="#AAAAAA"/></radialGradient>
    <radialGradient id="focal" fx="0.2" fy="0.8"><stop offset="0" stop-color="#BBBBBB"/><stop offset="1" stop-color="#CCCCCC"/></radialGradient>
    <radialGradient id="user" gradientUnits="userSpaceOnUse" cx="1290" cy="840" r="150"><stop offset="0" stop-color="#DDDDDD"/><stop offset="1" stop-color="#EEEEEE"/></radialGradient>
  </defs>
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <rect x="100" y="100" width="400" height="200" fill="url(#h)"/>
  <rect x="600" y="100" width="400" height="200" rx="20" fill="url(#v)"/>
  <circle cx="300" cy="600" r="150" fill="url(#r)"/>
  <circle cx="800" cy="600" r="150" fill="url(#c)"/>
  <polygon points="1200,100 1500,100 1350,350" fill="url(#h)"/>
  <circle cx="1350" cy="600" r="150" fill="url(#off)"/>
  <rect x="1600" y="450" width="300" height="300" fill="url(#focal)"/>
  <rect x="1200" y="750" width="300" height="300" fill="url(#user)"/>
</svg>`,
    // 第 2 頁：字型
    slide_2: `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <text x="100" y="150" font-size="48" fill="#000000">DefaultFontText</text>
  <text x="100" y="300" font-family="Arial" font-size="48" fill="#000000">ArialText</text>
  <text x="100" y="450" font-family="Georgia, serif" font-size="48" fill="#000000">GeorgiaText</text>
  <g font-family="Courier New"><text x="100" y="600" font-size="48" fill="#000000">InheritedText</text></g>
  <text x="100" y="750" font-family="sans-serif" font-size="48" fill="#000000">GenericText</text>
</svg>`,
};

function listShapes(slideXml) {
    return (slideXml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) || []);
}

function findShapeWithColor(shapes, hex) {
    const found = shapes.find(sp => sp.includes(`val="${hex}"`));
    assert.ok(found, `找不到含有顏色 #${hex} 的圖形`);
    return found;
}

function findShapeWithText(shapes, text) {
    const found = shapes.find(sp => sp.includes(`>${text}</a:t>`));
    assert.ok(found, `找不到文字「${text}」`);
    return found;
}

function gradientPositions(sp) {
    return [...sp.matchAll(/<a:gs pos="(\d+)">/g)].map(m => parseInt(m[1], 10));
}

async function main() {
    const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-test-'));
    const slidesDir = path.join(projectPath, 'slides');
    fs.mkdirSync(slidesDir, { recursive: true });
    for (const [name, svg] of Object.entries(SLIDES)) {
        fs.writeFileSync(path.join(slidesDir, `${name}.svg`), svg, 'utf8');
    }

    console.log('🚀 編譯測試專案（略過截圖）...');
    const engine = new Engine();
    const pptxPath = await engine.compileProject(projectPath, 'presentation.pptx', { screenshot: false });
    const zip = await JSZip.loadAsync(fs.readFileSync(pptxPath));
    const slide1 = listShapes(await zip.file('ppt/slides/slide1.xml').async('string'));
    const slide2 = listShapes(await zip.file('ppt/slides/slide2.xml').async('string'));

    // ─── 漸層 ───
    const horizontal = findShapeWithColor(slide1, '111111');
    assert.ok(horizontal.includes('<a:gradFill'), '水平漸層矩形應有 gradFill');
    assert.ok(horizontal.includes('<a:lin ang="0"'), '水平漸層角度應為 0');
    console.log('✓ 水平線性漸層');

    const vertical = findShapeWithColor(slide1, '333333');
    assert.ok(vertical.includes('<a:lin ang="5400000"'), '垂直漸層角度應為 90°（5400000）');
    assert.ok(vertical.includes('<a:alpha val="25000"/>'), 'stop-opacity 0.25 應輸出 alpha 25000');
    console.log('✓ 垂直線性漸層與 stop-opacity');

    const radial = findShapeWithColor(slide1, '555555');
    assert.ok(radial.includes('<a:path path="circle">'), '放射漸層應輸出 path="circle"');
    assert.ok(!radial.includes('<a:lin '), '放射漸層不應殘留 <a:lin>');
    assert.deepStrictEqual(gradientPositions(radial), [0, 70711, 100000], '放射漸層停駐點應縮放到形狀邊緣');
    assert.ok(radial.includes('<a:fillToRect l="50000" t="50000" r="50000" b="50000"/>'), '預設中心應在正中央');
    console.log('✓ 放射漸層');

    const fillToRect = sp => (sp.match(/<a:fillToRect l="(\d+)" t="(\d+)" r="(\d+)" b="(\d+)"\/>/) || []).slice(1).map(Number);
    const offCenter = findShapeWithColor(slide1, '999999');
    assert.deepStrictEqual(fillToRect(offCenter), [30000, 30000, 70000, 70000], 'cx/cy 30% 的中心應偏左上');
    assert.deepStrictEqual(gradientPositions(offCenter), [0, 50508, 100000], '偏心時停駐點應依到最遠角落的距離縮放');
    const focal = findShapeWithColor(slide1, 'BBBBBB');
    assert.deepStrictEqual(fillToRect(focal), [20000, 80000, 80000, 20000], '有 fx/fy 時以焦點為中心');
    // 焦點 (0.2, 0.8) 距圓心 0.424，遠側邊緣 = 0.5 + 0.424；最遠角落 (1, 0) 距焦點 1.131
    assert.deepStrictEqual(gradientPositions(focal), [0, 81694, 100000], '焦點偏移時應以遠側邊緣縮放停駐點');
    assert.deepStrictEqual(fillToRect(findShapeWithColor(slide1, 'DDDDDD')), [30000, 30000, 70000, 70000], 'userSpaceOnUse 應以元素外框換算');
    console.log('✓ 放射漸層中心偏移');

    const ellipse = findShapeWithColor(slide1, '777777');
    assert.ok(ellipse.includes('prst="ellipse"'), '圓形應使用原生 ellipse');
    assert.ok(ellipse.includes('<a:gradFill'), '圓形的線性漸層不應遺失');
    console.log('✓ 圓形漸層');

    assert.strictEqual(slide1.filter(sp => sp.includes('val="111111"')).length, 2, '矩形與多邊形都應套用同一個漸層');
    console.log('✓ 多邊形漸層');

    // ─── 字型 ───
    const typeface = sp => (sp.match(/<a:latin typeface="([^"]*)"/) || [])[1];
    assert.strictEqual(typeface(findShapeWithText(slide2, 'DefaultFontText')), 'Microsoft JhengHei', '未指定字型應使用預設字型');
    assert.strictEqual(typeface(findShapeWithText(slide2, 'ArialText')), 'Arial');
    assert.strictEqual(typeface(findShapeWithText(slide2, 'GeorgiaText')), 'Georgia', '字型清單應取第一個');
    assert.strictEqual(typeface(findShapeWithText(slide2, 'InheritedText')), 'Courier New', '應繼承 <g> 的字型');
    assert.strictEqual(typeface(findShapeWithText(slide2, 'GenericText')), 'Microsoft JhengHei', '通用字族應使用預設字型');
    console.log('✓ 字型');

    fs.rmSync(projectPath, { recursive: true, force: true });
    console.log('🎉 所有編譯回歸測試順利通過！');
}

main().catch(err => {
    console.error('❌ 測試失敗:', err.message);
    process.exit(1);
});
