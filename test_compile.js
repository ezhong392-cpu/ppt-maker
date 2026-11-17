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
  <text x="100" y="900" font-size="48" fill="#000000" fill-opacity="0.06">FadedText</text>
  <text x="100" y="1000" font-size="48" font-weight="bold" fill="#000000">BoldRun <tspan font-weight="normal">NormalRun</tspan></text>
</svg>`,
    // 第 3 頁：描邊
    slide_3: `${SVG_HEAD}
  <defs>
    <linearGradient id="sg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#A1A1A1"/><stop offset="1" stop-color="#A2A2A2"/></linearGradient>
    <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B1B1B1"/><stop offset="1" stop-color="#B2B2B2"/></linearGradient>
    <linearGradient id="fl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#D1D1D1"/><stop offset="1" stop-color="#D2D2D2"/></linearGradient>
    <radialGradient id="fr" fx="0.35" fy="0.3"><stop offset="0" stop-color="#E1E1E1"/><stop offset="1" stop-color="#E2E2E2"/></radialGradient>
  </defs>
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <g transform="translate(100,100) scale(3)"><path d="M 0 0 L 100 0" stroke="#C1C1C1" stroke-width="4" fill="none"/></g>
  <path d="M 100 300 L 600 300" stroke="#C2C2C2" stroke-width="10" stroke-linecap="round" fill="none"/>
  <polyline points="100,400 300,600 500,400" stroke="#C3C3C3" stroke-width="10" stroke-linejoin="round" fill="none"/>
  <polyline points="700,400 900,600 1100,400" stroke="#C4C4C4" stroke-width="10" fill="none"/>
  <path d="M 100 800 C 400 650 700 950 1000 800" stroke="url(#sg)" stroke-width="12" fill="none"/>
  <circle cx="1500" cy="600" r="200" fill="none" stroke="url(#cg)" stroke-width="16"/>
  <polygon points="1200,850 1400,850 1300,1000" fill="url(#fl)" stroke="#D3D3D3" stroke-width="4"/>
  <polygon points="1500,850 1700,850 1600,1000" fill="url(#fr)" stroke="#E3E3E3" stroke-width="4"/>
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
    const slide3 = listShapes(await zip.file('ppt/slides/slide3.xml').async('string'));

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

    assert.ok(findShapeWithText(slide2, 'FadedText').includes('<a:alpha val="6000"/>'), 'fill-opacity 0.06 的文字應輸出 alpha 6000');
    assert.ok(!findShapeWithText(slide2, 'ArialText').includes('<a:alpha'), '不透明文字不應加 alpha');
    console.log('✓ 文字透明度');

    const mixedWeight = findShapeWithText(slide2, 'NormalRun');
    const runOf = text => (mixedWeight.match(new RegExp(`<a:r>(?:(?!</a:r>)[\\s\\S])*>${text}</a:t>`)) || [''])[0];
    assert.ok(runOf('BoldRun ').includes('b="1"'), '粗體 <text> 的文字應為粗體');
    assert.ok(!runOf('NormalRun').includes('b="1"'), 'font-weight="normal" 的 <tspan> 不應繼承外層粗體');
    console.log('✓ tspan 字重');

    // ─── 描邊 ───
    const line = sp => (sp.match(/<a:ln\b[^>]*>[\s\S]*?<\/a:ln>/) || [''])[0];
    const lineWidth = sp => parseInt((line(sp).match(/<a:ln w="(\d+)"/) || [])[1], 10);
    // stroke-width 4 × scale(3) = 12px = 6pt = 76200 EMU
    assert.strictEqual(lineWidth(findShapeWithColor(slide3, 'C1C1C1')), 76200, '縮放群組內的描邊寬度應跟著放大');
    console.log('✓ 縮放群組的描邊寬度');

    assert.ok(line(findShapeWithColor(slide3, 'C2C2C2')).includes('cap="rnd"'), 'stroke-linecap="round" 應輸出 cap="rnd"');
    assert.ok(line(findShapeWithColor(slide3, 'C4C4C4')).includes('cap="flat"'), '預設線頭應為 flat（SVG 的 butt）');
    assert.ok(line(findShapeWithColor(slide3, 'C3C3C3')).includes('<a:round/>'), 'stroke-linejoin="round" 應輸出 <a:round/>');
    assert.ok(line(findShapeWithColor(slide3, 'C4C4C4')).includes('<a:miter lim="400000"/>'), '預設轉角應為 miter，限制 4 倍');
    console.log('✓ 線頭與轉角');

    const strokeGrad = line(findShapeWithColor(slide3, 'A1A1A1'));
    assert.ok(strokeGrad.includes('<a:gradFill') && strokeGrad.includes('val="A2A2A2"'), '描邊漸層應輸出完整的 gradFill');
    assert.ok(!strokeGrad.includes('<a:solidFill>'), '描邊漸層不應殘留實色');
    const ringSp = findShapeWithColor(slide3, 'B1B1B1');
    assert.ok(ringSp.includes('prst="ellipse"') && line(ringSp).includes('<a:lin ang="5400000"'), '圓形的描邊漸層也應保留');
    console.log('✓ 描邊漸層');

    // 漸層填色＋實色描邊：漸層必須是形狀填色，描邊維持實色
    const shapeFill = sp => sp.slice(0, sp.search(/<a:ln\b/));
    [['D1D1D1', 'D3D3D3', '線性'], ['E1E1E1', 'E3E3E3', '放射']].forEach(([fillHex, strokeHex, kind]) => {
        const sp = findShapeWithColor(slide3, fillHex);
        assert.ok(shapeFill(sp).includes('<a:gradFill') && shapeFill(sp).includes(`val="${fillHex}"`), `${kind}漸層填色應在形狀填色位置，不能跑進描邊`);
        assert.ok(line(sp).includes(`<a:solidFill><a:srgbClr val="${strokeHex}"`) && !line(sp).includes('<a:gradFill'), `${kind}漸層形狀的實色描邊應保留`);
    });
    console.log('✓ 漸層填色＋實色描邊');

    fs.rmSync(projectPath, { recursive: true, force: true });

    // ─── 設計檢查 (--lint) ───
    const lintPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-lint-'));
    fs.mkdirSync(path.join(lintPath, 'slides'), { recursive: true });
    fs.mkdirSync(path.join(lintPath, 'wireframes'), { recursive: true });
    fs.writeFileSync(path.join(lintPath, 'wireframes', 'wireframe_0.svg'), `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <rect x="100" y="100" width="200" height="100" fill="#0F172A"/>
  <rect x="400" y="100" width="200" height="100" fill="#2563EB"/>
  <rect x="700" y="100" width="200" height="100" fill="#F1F5F9"/>
  <text x="100" y="400" font-size="72" fill="#0F172A">Title</text>
  <text x="100" y="500" font-size="36" fill="#0F172A">Body</text>
</svg>`);
    fs.writeFileSync(path.join(lintPath, 'slides', 'slide_1.svg'), `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <text x="1700" y="150" font-size="72" fill="#0F172A">OffCanvasTitle</text>
  <text x="100" y="300" font-size="36" fill="#0F172A">OverlapA text</text>
  <text x="120" y="310" font-size="36" fill="#0F172A">OverlapB text</text>
  <rect x="100" y="400" width="300" height="120" fill="#F1F5F9"/>
  <text x="120" y="470" font-size="36" fill="#0F172A">CardOverflowingText</text>
  <text x="100" y="700" font-size="18" fill="#0F172A">TinyText</text>
  <text x="100" y="850" font-size="50" fill="#FF5733">OffSpec</text>
  <text x="1800" y="1000" font-size="36" fill="#0F172A" data-lint-ignore="">IgnoredOverflowText</text>
</svg>`);
    const lintResults = await engine.lintProject(lintPath);
    const { errors: lintErrors, warnings: lintWarnings } = lintResults[0];
    const hasError = (text, keyword) => lintErrors.some(e => e.includes(text) && e.includes(keyword));
    assert.ok(hasError('OffCanvasTitle', '右邊界'), '應偵測到文字超出投影片右邊界');
    assert.ok(hasError('OverlapA', '重疊'), '應偵測到文字互相重疊');
    assert.ok(hasError('CardOverflowingText', '卡片'), '應偵測到文字超出卡片');
    assert.ok(hasError('TinyText', '最小字級'), '應偵測到字級過小');
    assert.ok(!lintErrors.some(e => e.includes('IgnoredOverflowText')), 'data-lint-ignore 應略過檢查');
    assert.strictEqual(lintErrors.length, 4, `應只有 4 個錯誤，實際：${lintErrors.join(' / ')}`);
    assert.ok(lintWarnings.some(w => w.includes('#FF5733')), '應警告色票以外的顏色');
    assert.ok(lintWarnings.some(w => w.includes('50px')), '應警告字體階層以外的字級');
    fs.rmSync(lintPath, { recursive: true, force: true });
    console.log('✓ 設計檢查');

    // ─── 版面骨架：每一份都必須通過語法與設計檢查 ───
    const layoutPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-layouts-'));
    const layoutFiles = fs.readdirSync(path.join(__dirname, 'layouts')).filter(f => f.endsWith('.svg'));
    for (const file of layoutFiles) {
        await engine.addSlideFromLayout(layoutPath, file);
    }
    const layoutResults = await engine.lintProject(layoutPath);
    layoutResults.forEach((r, i) => {
        assert.deepStrictEqual([...r.errors, ...r.warnings], [], `版面骨架 ${layoutFiles[i]} 不應有任何錯誤或警告`);
    });
    fs.rmSync(layoutPath, { recursive: true, force: true });
    console.log(`✓ 版面骨架（${layoutFiles.length} 份）`);

    console.log('🎉 所有編譯回歸測試順利通過！');
}

main().catch(err => {
    console.error('❌ 測試失敗:', err.message);
    process.exit(1);
});
