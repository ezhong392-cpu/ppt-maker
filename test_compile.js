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
const { parseStringPromise } = require('xml2js');
const Engine = require('./core/Engine');
const { postProcessPptx } = require('./utils/svg/svg_to_ooxml');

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
    // 第 3 張投影片（檔名跳號，驗證依檔名綁定講稿）：描邊
    slide_8: `${SVG_HEAD}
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
  <line id="review-link" x1="380" y1="950" x2="180" y2="950" stroke="#325E73" stroke-width="4"
        data-pptx-from="review:left" data-pptx-to="prepare&amp;send:right"/>
  <rect id="prepare&amp;send" x="80" y="910" width="100" height="80" rx="12" fill="#467B72"/>
  <ellipse id="review" cx="430" cy="950" rx="50" ry="40" fill="#7AAE9C"/>
  <rect id="reveal" x="600" y="1000" width="60" height="40" fill="#C2410C" visibility="hidden"/>
  <rect id="ghost" x="700" y="1000" width="60" height="40" fill="#C2410C" style="display:none"/>
  <a href="https://example.com/svg-link"><rect id="svgLink" x="800" y="1000" width="60" height="40" fill="#1D4ED8"/></a>
  <rect id="hotspot" x="900" y="1000" width="60" height="40" fill="#000000" visibility="hidden"/>
  <g display="none"><rect id="layerKept" x="1000" y="1000" width="60" height="40" fill="#0F766E"/><rect x="1100" y="1000" width="60" height="40" fill="#ABCDEF"/></g>
  <g id="test-table" data-pptx-native="table">
    <metadata>{"box":[30,30,500,300],"rows":[["月份","件數"],["一月",0],["二月",null]]}</metadata>
    <text x="60" y="100" font-size="40">PreviewOnly</text>
  </g>
  <g id="test-chart" data-pptx-native="column">
    <metadata>{"box":[600,30,500,300],"categories":["一月","二月"],
      "series":[{"name":"受理","values":[0,3.5]},{"name":"結案","values":[1,2]}]}</metadata>
  </g>
  <text x="100" y="405" font-size="60" data-pptx-placeholder="title">母片 &amp; 版面</text>
  <text x="100" y="452" font-size="36" data-pptx-placeholder="body">
    <tspan x="100" y="452">編輯後可以重設</tspan>
    <tspan x="145" y="495" data-pptx-level="2">Edit this native paragraph</tspan>
  </text>
  <rect width="80" height="60" fill="#546812" data-pptx-master-preview=""/>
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
    const notesDir = path.join(projectPath, 'notes');
    fs.mkdirSync(notesDir);
    const openingNotes = '開場 <起點> & "重點"\n\n說明今天的議程。';
    const closingNotes = '結尾講稿\n留給聽眾提問。';
    fs.writeFileSync(path.join(notesDir, 'slide_1.txt'), '\uFEFF' + openingNotes.replace(/\n/g, '\r\n') + '\r\n', 'utf8');
    fs.writeFileSync(path.join(notesDir, 'slide_8.txt'), closingNotes, 'utf8');
    fs.writeFileSync(path.join(projectPath, 'logo.png'), Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB1sAAAAASUVORK5CYII=', 'base64'
    ));
    fs.writeFileSync(path.join(projectPath, 'master.json'), JSON.stringify({
        logo: { path: 'logo.png', box: [1720, 100, 70, 70] },
        background: { stops: [{ position: 0, color: 'lt1' }, { position: 100, color: 'CBD5BF' }] },
        theme: {
            name: '品牌 & 配色', colors: { dk1: '#142E2A', accent1: '42745C', accent2: '111111' },
            bind: ['dk1', 'accent1'],
            effects: [{ blur: 8 }, null, null],
            fonts: { name: '品牌 & 字型', heading: { latin: 'Arial', eastAsian: 'Microsoft JhengHei' },
                body: { latin: 'Calibri', eastAsian: 'PMingLiU' } }
        },
        paragraphStyles: { title: { lineSpacing: 1.1 },
            body: [{}, { bullet: '•', marginLeft: 34, indent: -18, spaceBefore: 10 }] },
        decorations: [{ name: '共用頂線', box: [0, 0, 1920, 8], fill: '142E2A' }],
        footer: { date: { box: [100, 1020, 280, 40], text: '2026-12-02' },
            number: { box: [1740, 1020, 130, 40] }, text: { box: [600, 1020, 720, 40], text: '驗收' } },
        layouts: { content: { name: '品牌 & 內容', title: { box: [100, 345, 1600, 75] },
            body: { box: [100, 420, 1600, 65] }, footers: ['date', 'text', 'number'],
            showMasterGraphics: false, colorMap: { accent1: 'accent3' },
            content: [
                { name: 'Picture', type: 'picture', box: [100, 500, 400, 350] },
                { name: 'Table', type: 'table', box: [600, 500, 400, 350] },
                { name: 'Chart', type: 'chart', box: [1100, 500, 400, 350] }
            ],
            decorations: [{ name: '版面 & 裝飾', box: [0, 8, 1920, 8], fill: '42745C', opacity: 0.5, effect: 1 }] } },
        masters: {
            studio: { name: 'Studio', theme: { colors: { accent1: '3A42A4' } },
                layouts: { content: { name: 'Studio 內容', title: { box: [100, 100, 1500, 60] } } } }
        },
        slides: { slide_8: 'content' }
    }), 'utf8');
    fs.writeFileSync(path.join(projectPath, 'show.json'), JSON.stringify({
        sections: [{ name: '首章', start: 'slide_1' }, { name: '展示', start: 'slide_8' }],
        hidden: ['slide_2'],
        shows: { short: { name: '摘要', slides: ['slide_8', 'slide_1'] } },
        animations: {
            slide_8: [
                { target: 'review', effect: 'flyIn', direction: 'left' },
                { target: 'review', effect: 'growShrink', scalePercent: 65, start: 'afterPrevious' },
                { target: 'review', effect: 'motionPath', points: [[0.125, 0]] },
                { target: 'review', effect: 'motionPath', segments: [['C', 0.12, -0.4, 0.34, -0.4, 0.46, 0], ['L', 0.65, 0]] },
                { target: 'review', effect: 'flyOut', direction: 'topRight' },
                { target: 'reveal', effect: 'flyIn', direction: 'left' },
                { target: 'layerKept', effect: 'fadeIn' },
                { target: 'review', effect: 'motionPath', points: [[0.7, 0.1]], from: 'previous', easing: 'linear' },
                { target: 'reveal', effect: 'motionPath', points: [[0, 0]], from: [-0.9, 0], start: 'withPrevious' },
                { target: ['reveal', 'layerKept'], effect: 'floatIn', start: 'withPrevious', delayMs: 300, staggerMs: 120 },
                { target: 'review', effect: 'wipeIn', direction: 'right', start: 'afterPrevious' }
            ]
        },
        links: {
            slide_8: {
                'prepare&send': { slide: 'slide_2', tooltip: 'Go $& then return' },
                review: { show: 'short', return: true },
                'review-link': { action: 'back' },
                'test-chart': { url: 'https://example.org/?a=1&b=2' },
                hotspot: { url: 'https://example.com/hot' }
            }
        }
    }));

    console.log('🚀 編譯測試專案（略過截圖）...');
    const engine = new Engine();
    const pptxPath = await engine.compileProject(projectPath, 'presentation.pptx', { screenshot: false });
    const zip = await JSZip.loadAsync(fs.readFileSync(pptxPath));
    const slide1 = listShapes(await zip.file('ppt/slides/slide1.xml').async('string'));
    const slide2 = listShapes(await zip.file('ppt/slides/slide2.xml').async('string'));
    const slide3 = listShapes(await zip.file('ppt/slides/slide3.xml').async('string'));
    const motion = (await zip.file('ppt/slides/slide3.xml').async('string')).split('<p:timing>')[1];
    assert.match(motion, /presetID="2" presetClass="entr" presetSubtype="8"/);
    assert.match(motion, /val="0-#ppt_w\/2"/);
    assert.match(motion, /presetID="2" presetClass="exit" presetSubtype="3"/);
    assert.match(motion, /val="1\+ppt_w\/2"/);
    assert.match(motion, /presetID="6" presetClass="emph"[^>]+nodeType="afterEffect"/);
    assert.match(motion, /<p:by x="65000" y="65000"\/>/);
    assert.match(motion, /path="M 0 0 L 0.125 0 E"/);
    assert.match(motion, /path="M 0 0 C 0.12 -0.4 0.34 -0.4 0.46 0 L 0.65 0 E"/);

    // 接續路徑從上一段終點出發；延遲讓物件重疊出場；下一階段要等最晚結束的物件（420 + 600）。
    assert.match(motion, /path="M 0.65 0 L 0.7 0.1 E"/);
    assert.match(motion, /path="M 0 0 L 0.125 0 E"[^>]*><p:cBhvr><p:cTn id="\d+" dur="500" accel="50000" decel="50000"/);
    assert.match(motion, /path="M 0.65 0 L 0.7 0.1 E"[^>]*><p:cBhvr><p:cTn id="\d+" dur="500" fill="hold"/);
    assert.match(motion, /path="M -0.9 0 L 0 0 E"/);
    assert.match(motion, /presetID="42" presetClass="entr"[^>]+nodeType="withEffect"><p:stCondLst><p:cond delay="300"/);
    assert.match(motion, /presetID="42" presetClass="entr"[^>]+nodeType="withEffect"><p:stCondLst><p:cond delay="420"/);
    assert.match(motion, /<p:cond delay="1020"\/><\/p:stCondLst><p:childTnLst><p:par><p:cTn id="\d+" presetID="22" presetClass="entr" presetSubtype="2"/);
    assert.match(motion, /filter="wipe\(right\)"/);

    const { readMotion } = require('./utils/pptx/slide_motion');
    const points = [[0.125, 0]];
    for (const invalid of [
        { effect: 'motionPath', points, segments: [['L', 1, 0]] },
        { effect: 'motionPath', segments: [['C', 0, 0, 1, 1]] },
        { effect: 'flyIn', direction: 'upward' },
        { effect: 'spin', direction: 'left' },
        { effect: 'growShrink', scalePercent: 0 },
        { effect: 'wipeIn', direction: 'topLeft' },
        { effect: 'floatIn', direction: 'left' },
        { effect: 'fadeIn', easing: 'out' },
        { effect: 'motionPath', points, easing: 'bounce' },
        { effect: 'fadeIn', from: 'previous' },
        { effect: 'motionPath', points, from: [0.1] },
        { effect: 'motionPath', points, from: 'previous', trigger: 'reveal' }
    ]) {
        assert.throws(() => readMotion({ animations: { slide_8: [{ target: 'review', ...invalid }] } },
            new Set(['slide_8']), message => { throw new Error(message); }), /效果參數無效/);
    }

    const failMotion = message => { throw new Error(message); };
    const readOne = item => readMotion({ animations: { slide_8: [item] } }, new Set(['slide_8']), failMotion);
    assert.throws(() => readOne({ target: 'review', effect: 'fadeIn', delayMs: -1 }), /動畫設定無效/);
    assert.throws(() => readOne({ target: 'review', effect: 'fadeIn', staggerMs: 100 }), /staggerMs 只能搭配/);
    assert.throws(() => readOne({ target: [], effect: 'fadeIn' }), /target 陣列設定無效/);
    assert.throws(() => readOne({ target: ['review', 'review'], effect: 'fadeIn' }), /target 陣列設定無效/);
    assert.throws(() => readOne({ target: ['review', 'reveal'], effect: 'fadeIn', byParagraph: true }), /target 陣列設定無效/);
    assert.throws(() => readOne({ target: 'review', effect: 'motionPath', points, from: 'previous' }), /前面沒有 motionPath/);

    // 講稿依 SVG 檔名配對，並寫入該投影片關聯的備忘稿內文。
    for (const [slideNumber, expectedNotes] of [openingNotes, '', closingNotes].entries()) {
        const slidePart = `ppt/slides/slide${slideNumber + 1}.xml`;
        const relsPart = `ppt/slides/_rels/${path.posix.basename(slidePart)}.rels`;
        const rels = await parseStringPromise(await zip.file(relsPart).async('string'));
        const notesRel = rels.Relationships.Relationship.find(({ $ }) => $.Type.endsWith('/notesSlide'));
        assert.ok(notesRel, `${slidePart} 應有備忘稿關聯`);
        const notesPart = path.posix.join(path.posix.dirname(slidePart), notesRel.$.Target);
        const notes = await parseStringPromise(await zip.file(notesPart).async('string'));
        const notesShape = notes['p:notes']['p:cSld'][0]['p:spTree'][0]['p:sp'].find(shape =>
            shape['p:nvSpPr'][0]['p:nvPr'][0]['p:ph'][0].$.type === 'body'
        );
        const actualNotes = notesShape['p:txBody'][0]['a:p'][0]['a:r'][0]['a:t'][0];
        assert.strictEqual(actualNotes.replace(/\r\n/g, '\n'), expectedNotes);
        const slideXml = await zip.file(slidePart).async('string');
        assert.ok(!slideXml.includes('開場') && !slideXml.includes('結尾講稿'), '講稿應只出現在備忘稿');
    }
    console.log('✓ 講者備忘稿依檔名配對，支援跳號、空白頁、UTF-8 與換行');

    const connectorSlide = await parseStringPromise(await zip.file('ppt/slides/slide3.xml').async('string'));
    const tree = connectorSlide['p:sld']['p:cSld'][0]['p:spTree'][0];
    const [connector] = tree['p:cxnSp'];
    assert.strictEqual(tree['p:cxnSp'].length, 1, '僅標記的線應輸出為原生連接線');
    const [nonVisual] = connector['p:nvCxnSpPr'];
    assert.strictEqual(nonVisual['p:cNvPr'][0].$.name, 'review-link');
    const [connections] = nonVisual['p:cNvCxnSpPr'];
    const getShape = name => tree['p:sp'].find(shape => shape['p:nvSpPr'][0]['p:cNvPr'][0].$.name === name);
    const source = getShape('review');
    const destination = getShape('prepare&send');
    assert.deepStrictEqual(connections['a:stCxn'][0].$, { id: source['p:nvSpPr'][0]['p:cNvPr'][0].$.id, idx: '2' });
    assert.deepStrictEqual(connections['a:endCxn'][0].$, { id: destination['p:nvSpPr'][0]['p:cNvPr'][0].$.id, idx: '3' });
    assert.strictEqual(destination['p:spPr'][0]['a:custGeom'][0]['a:cxnLst'][0]['a:cxn'].length, 4,
        '自訂幾何須宣告四個連接點，PowerPoint 才能在移動圖形時更新線段');
    const [transform] = connector['p:spPr'][0]['a:xfrm'];
    assert.strictEqual(transform.$.flipH, '1');
    assert.strictEqual(transform['a:ext'][0].$.cy, '0');
    console.log('✓ 原生連接線、物件名稱、連接點與反向水平線');

    const slideWithData = await zip.file('ppt/slides/slide3.xml').async('string');
    const frameIds = [...slideWithData.matchAll(/<p:cNvPr id="(\d+)"/g)].map(match => match[1]);
    assert.strictEqual(new Set(frameIds).size, frameIds.length, '表格和其他圖形的物件 ID 必須唯一');
    assert.ok(!slideWithData.includes('PreviewOnly'), '資料物件的 SVG 預覽圖元不應輸出');
    const frames = tree['p:graphicFrame'];
    const getFrameData = name => frames.find(frame => frame['p:nvGraphicFramePr'][0]['p:cNvPr'][0].$.name === name)
        ['a:graphic'][0]['a:graphicData'][0];
    const tableRows = getFrameData('test-table')['a:tbl'][0]['a:tr'];
    const cellText = cell => cell['a:txBody'][0]['a:p'].flatMap(p => (p['a:r'] || []).map(run => run['a:t']?.[0] || '')).join('');
    assert.deepStrictEqual(tableRows.map(row => row['a:tc'].map(cellText)),
        [['月份', '件數'], ['一月', '0'], ['二月', '']]);

    const chartId = getFrameData('test-chart')['c:chart'][0].$['r:id'];
    const dataRels = await parseStringPromise(await zip.file('ppt/slides/_rels/slide3.xml.rels').async('string'));
    const deck = (await parseStringPromise(await zip.file('ppt/presentation.xml').async('string')))['p:presentation'];
    const slideRefs = deck['p:sldIdLst'][0]['p:sldId'].map(node => node.$);
    const sections = deck['p:extLst'][0]['p:ext']
        .find(extension => extension['p14:sectionLst'])['p14:sectionLst'][0]['p14:section'];
    assert.deepEqual(sections.map(section => section['p14:sldIdLst'][0]['p14:sldId'].map(entry => entry.$.id)),
        [[slideRefs[0].id, slideRefs[1].id], [slideRefs[2].id]]);
    const [shortShow] = deck['p:custShowLst'][0]['p:custShow'];
    assert.deepEqual(shortShow['p:sldLst'][0]['p:sld'].map(entry => entry.$['r:id']),
        [slideRefs[2]['r:id'], slideRefs[0]['r:id']]);
    const hidden = (await parseStringPromise(await zip.file('ppt/slides/slide2.xml').async('string')))['p:sld'];
    assert.equal(hidden.$.show, '0');
    const actions = new Map();
    for (const block of Object.values(tree).filter(Array.isArray).flat()) {
        for (const tag of ['p:nvSpPr', 'p:nvCxnSpPr', 'p:nvGraphicFramePr']) {
            const props = block[tag]?.[0]?.['p:cNvPr']?.[0];
            if (props?.['a:hlinkClick']) actions.set(props.$.name, props['a:hlinkClick'][0].$);
        }
    }
    const relation = id => dataRels.Relationships.Relationship.find(({ $ }) => $.Id === id).$;
    assert.equal(actions.get('prepare&send').tooltip, 'Go $& then return');
    assert.equal(relation(actions.get('prepare&send')['r:id']).Target, 'slide2.xml');
    assert.equal(actions.get('review').action, 'ppaction://customshow?id=0&return=true');
    assert.equal(actions.get('review-link').action, 'ppaction://hlinkshowjump?jump=lastslideviewed');
    const external = relation(actions.get('test-chart')['r:id']);
    assert.equal(external.TargetMode, 'External');
    assert.equal(external.Target, 'https://example.org/?a=1&b=2');
    // SVG 的 <a href> 與 show.json 的連結併在一起；show.json 動畫指名的隱藏物件照樣轉換，沒被指名的隱藏物件略過
    assert.equal(relation(actions.get('svgLink')['r:id']).Target, 'https://example.com/svg-link');
    assert.ok(slide3.some(sp => sp.includes('name="reveal"')), '動畫指名的隱藏物件要轉換（進場動畫會先藏起來）');
    assert.ok(!slide3.some(sp => sp.includes('name="ghost"')), '沒被指名的隱藏物件不輸出');
    const hotspot = slide3.find(sp => sp.includes('name="hotspot"'));
    assert.ok(hotspot && hotspot.includes('<a:alpha val="0"/>'), '隱藏的連結點擊範圍要保留但完全透明');
    const layerKept = slide3.find(sp => sp.includes('name="layerKept"'));
    assert.ok(layerKept && parseInt((layerKept.match(/<a:ext cx="(\d+)"/) || [])[1], 10) > 300000, '隱藏圖層裡被動畫指名的物件要轉換，大小正確');
    assert.ok(!slide3.find(sp => sp.includes('name="reveal"')).includes('<a:alpha val="0"/>'), '進場動畫的對象照常顯示');
    assert.ok(!slide3.some(sp => sp.includes('ABCDEF')), '同一個隱藏圖層裡其他物件照樣略過');
    console.log('✓ 放映連結、章節、隱藏頁、自訂順序及跨頁關聯');
    const layoutRel = dataRels.Relationships.Relationship.find(rel => rel.$.Type.endsWith('/slideLayout'));
    const layoutPart = path.posix.resolve('/ppt/slides', layoutRel.$.Target).slice(1);
    const layoutXml = await zip.file(layoutPart).async('string');
    assert.match(layoutXml, /<p:cSld name="品牌 &amp; 內容">/);
    assert.match(layoutXml, /<p:hf hdr="0" dt="1" ftr="1" sldNum="1"\/>/);
    assert.match(layoutXml, /name="版面 &amp; 裝飾"[\s\S]*?<a:schemeClr val="accent1"><a:alpha val="50000"\/><\/a:schemeClr>/);
    const titlePlaceholder = getShape('Title');
    assert.strictEqual(titlePlaceholder['p:nvSpPr'][0]['p:nvPr'][0]['p:ph'][0].$.type, 'title');
    assert.ok(!titlePlaceholder['p:spPr'][0]['a:xfrm'], '標題的位置由版面繼承');
    assert.match(slideWithData, /<a:t>母片 &amp; 版面<\/a:t>/);
    assert.match(slideWithData, /type="slidenum"><a:rPr[^>]*\/><a:t>3<\/a:t>/);
    assert.ok(!slideWithData.includes('546812'), '母片預覽圖元不得出現在頁面');
    const masterXml = await zip.file('ppt/slideMasters/slideMaster1.xml').async('string');
    assert.match(masterXml, /<p:pic><p:nvPicPr><p:cNvPr id="\d+" name="Shared Logo"/);
    assert.match(masterXml, /name="共用頂線"/);
    assert.match(masterXml, /name="共用頂線"[\s\S]*?<a:schemeClr val="dk1">/);
    assert.ok(!masterXml.includes('版面 &amp; 裝飾') && !slideWithData.includes('共用頂線'), '裝飾應保存在各自的母片或版面');
    assert.ok(!slideWithData.includes('Shared Logo'), 'Logo 由母片共用');
    const defaultLayout = await zip.file('ppt/slideLayouts/slideLayout1.xml').async('string');
    assert.match(defaultLayout, /showMasterSp="0"/, '未指定版面的頁面不顯示自訂母片圖形');
    console.log('✓ 共用母片 Logo、具名版面、預留位置與原生頁尾欄位');
    assert.match(layoutXml, /<a:latin typeface="\+mj-lt"\/><a:ea typeface="\+mj-ea"\/>/);
    assert.match(layoutXml, /<a:latin typeface="\+mn-lt"\/><a:ea typeface="\+mn-ea"\/>/);
    assert.match(masterXml, /<p:bodyStyle>[\s\S]*?<a:lvl2pPr algn="l" marL="431800" indent="-228600">/);
    assert.match(masterXml, /<a:spcBef><a:spcPts val="1000"\/><\/a:spcBef>[\s\S]*?<a:buChar char="•"\/>/);
    const bodyParagraphs = getShape('Body')['p:txBody'][0]['a:p'];
    assert.deepStrictEqual(bodyParagraphs.map(p => p['a:pPr'][0].$.lvl), ['0', '1']);
    const chartRel = dataRels.Relationships.Relationship.find(rel => rel.$.Id === chartId);
    const chartPart = path.posix.resolve('/ppt/slides', chartRel.$.Target).slice(1);
    const chartXml = await zip.file(chartPart).async('string');
    assert.match(chartXml, /<c:barDir val="col"\/>/);
    // 此頁版面把 accent1 重對應到 accent3；頁面內容須維持 SVG 原色，不能寫成 accent1。
    assert.match(chartXml, /<a:srgbClr val="42745C"/, '重對應版面上的圖表應保留原色');
    assert.doesNotMatch(chartXml, /<a:schemeClr val="accent1"/, '重對應版面上的圖表不應引用會被換色的 accent1');
    {
        const { bindColors } = require('./utils/pptx/theme_colors');
        const colorToSlot = new Map([['42745C', 'accent1'], ['142E2A', 'dk1']]);
        const sample = '<a:srgbClr val="42745C"/><a:srgbClr val="142E2A"/>';
        assert.strictEqual(bindColors(sample, colorToSlot), '<a:schemeClr val="accent1"/><a:schemeClr val="dk1"/>',
            '未重對應的頁面應綁定主題色槽');
        const swapped = { accent1: 'accent2', accent2: 'accent1' };
        assert.strictEqual(bindColors(sample, colorToSlot, swapped), '<a:schemeClr val="accent2"/><a:schemeClr val="dk1"/>',
            '色槽互換時應改用對應回 accent1 的名稱');
    }
    {
        const { verifyShowObjects } = require('./utils/pptx/slide_show');
        const config = { file: 'show.json', links: new Map([['slide_1', new Map([['btn', { slide: 'slide_2' }]])]]) };
        assert.throws(() => verifyShowObjects(config, 'slide_1', new Map([['ITEM_1', 'btn-bg']])), /<g> 群組不支援連結/);
        assert.throws(() => verifyShowObjects(config, 'slide_1', new Map()), /links\.slide_1\.btn/,
            '空白頁也應回報清楚的連結錯誤');
    }
    assert.match(slideWithData, /<a:schemeClr val="dk1"/, '表格填色應引用主題色');
    const themeXml = await zip.file('ppt/theme/theme1.xml').async('string');
    assert.match(themeXml, /<a:clrScheme name="品牌 &amp; 配色">/);
    assert.match(themeXml, /<a:accent1><a:srgbClr val="42745C"\/><\/a:accent1>/);
    assert.match(themeXml, /<a:accent2><a:srgbClr val="111111"\/><\/a:accent2>/);
    assert.match(themeXml, /<a:fontScheme name="品牌 &amp; 字型">/);
    assert.match(themeXml, /<a:majorFont><a:latin typeface="Arial"\/><a:ea typeface="Microsoft JhengHei"\/>/);
    assert.match(themeXml, /<a:minorFont><a:latin typeface="Calibri"\/><a:ea typeface="PMingLiU"\/>/);
    assert.match(themeXml, /<a:font script="Hant" typeface="PMingLiU"\/>/);
    assert.match(masterXml, /<p:bg><p:bgPr><a:gradFill/);
    assert.doesNotMatch(slideWithData, /<p:bg>/);
    assert.match(themeXml, /<a:effectStyleLst><a:effectStyle><a:effectLst><a:outerShdw blurRad="101600"/);
    assert.match(layoutXml, /<a:effectRef idx="1">/);
    assert.match(layoutXml, /showMasterSp="0"/);
    for (const xml of [layoutXml, slideWithData]) {
        assert.match(xml, /<a:overrideClrMapping[^>]*accent1="accent3"/);
        for (const type of ['pic', 'tbl', 'chart']) assert.ok(xml.includes(`<p:ph type="${type}"`));
    }
    const manifest = await zip.file('[Content_Types].xml').async('string');
    assert.equal(manifest.match(/PartName="\/ppt\/slideMasters\/slideMaster2\.xml"/g)?.length, 1);
    assert.doesNotMatch(manifest, /PartName="\/ppt\/slideMasters\/slideMaster3\.xml"/);
    const secondMaster = await zip.file('ppt/slideMasters/slideMaster2.xml').async('string');
    const secondTheme = await zip.file('ppt/theme/theme3.xml').async('string');
    assert.match(secondMaster, /<p:cSld name="Studio">/);
    assert.match(secondTheme, /<a:accent1><a:srgbClr val="3A42A4"\/>/);
    assert.doesNotMatch(secondTheme, /<a:outerShdw blurRad="101600"/);
    console.log('✓ 原生背景、內容預留位置、版面覆寫與多套母片');
    console.log('✓ 主題色表、母片、版面、頁面與圖表色槽綁定');
    console.log('✓ 中英主題字型及母片段落樣式');
    const workbookId = /<c:externalData r:id="([^"]+)">/.exec(chartXml)[1];
    const chartRels = await parseStringPromise(await zip.file(
        path.posix.join(path.posix.dirname(chartPart), '_rels', `${path.posix.basename(chartPart)}.rels`)
    ).async('string'));
    const workbookRel = chartRels.Relationships.Relationship.find(rel => rel.$.Id === workbookId);
    const workbookPart = path.posix.resolve('/', path.posix.dirname(chartPart), workbookRel.$.Target).slice(1);
    const workbook = await JSZip.loadAsync(await zip.file(workbookPart).async('nodebuffer'));
    const worksheet = await workbook.file('xl/worksheets/sheet1.xml').async('string');
    assert.match(worksheet, /<c r="B2"><v>0<\/v><\/c>/);
    assert.match(worksheet, /<c r="B3"><v>3\.5<\/v><\/c>/);
    assert.match(worksheet, /<c r="C3"><v>2<\/v><\/c>/);
    console.log('✓ 原生表格、數據圖表、內嵌工作簿與物件 ID');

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
  <style>@keyframes slideInK { from { transform: translateX(1850px); } to { transform: none; } } .slideIn { animation: slideInK 3s both; }</style>
  <text class="slideIn" x="100" y="960" font-size="36" fill="#0F172A">SlidingText</text>
</svg>`);
    const lintResults = await engine.lintProject(lintPath);
    const { errors: lintErrors, warnings: lintWarnings } = lintResults[0];
    const hasError = (text, keyword) => lintErrors.some(e => e.includes(text) && e.includes(keyword));
    assert.ok(hasError('OffCanvasTitle', '右邊界'), '應偵測到文字超出投影片右邊界');
    assert.ok(hasError('OverlapA', '重疊'), '應偵測到文字互相重疊');
    assert.ok(hasError('CardOverflowingText', '卡片'), '應偵測到文字超出卡片');
    assert.ok(hasError('TinyText', '最小字級'), '應偵測到字級過小');
    assert.ok(!lintErrors.some(e => e.includes('IgnoredOverflowText')), 'data-lint-ignore 應略過檢查');
    assert.ok(!lintErrors.some(e => e.includes('SlidingText')), 'CSS 動畫取播完的位置檢查（第 0 秒在畫面外不算）');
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

    // ─── 原生動畫預設目錄全量回歸（198 個一般預設 + 10 個專用預設與 3D／墨跡／媒體目標）───
    await testPresetCatalog(engine);
    await testMotionGroups(engine);
    await testPlaceholderNames(engine);
    await testSlideTitles(engine);
    await testSpecialNativeMotion(engine);

    console.log('🎉 所有編譯回歸測試順利通過！');
}

async function testPresetCatalog(engine) {
    const { readMotion, presetCatalog, requiredKindForAnimation, assertCompatibleTargetKind } = require('./utils/pptx/slide_motion');
    const { checkHealth } = require('./utils/pptx/pptx_health_checker');
    const { extractAnimationPresets } = require('./utils/pptx/extract_animation_presets');

    const presets = Object.values(presetCatalog.presets);
    const excluded = Object.values(presetCatalog.excluded);
    const specialPresets = Object.values(presetCatalog.specialPresets || {});
    assert.strictEqual(presets.length, 198, '一般物件原生預設目錄應為 198 項');
    assert.strictEqual(excluded.length, 5, '應保留 5 個 3D 專用預設紀錄');
    assert.strictEqual(specialPresets.length, 10, '專用原生預設目錄應為 10 項（5 3D + 2 墨跡 + 3 媒體）');
    assert.deepStrictEqual(presetCatalog.counts.byClass, { entr: 52, emph: 30, exit: 52, path: 64 });
    assert.deepStrictEqual(presetCatalog.counts.specialByTargetKind, { model3d: 5, ink: 2, media: 3 });
    assert.deepStrictEqual(Object.keys(presetCatalog.excluded).sort(), ['emph.37', 'emph.38', 'emph.39', 'entr.60', 'exit.60']);
    assert.deepStrictEqual(Object.keys(presetCatalog.specialPresets).sort(),
        ['emph.37', 'emph.38', 'emph.39', 'entr.60', 'entr.63', 'exit.60', 'exit.63', 'mediacall.1', 'mediacall.2', 'mediacall.3']);

    for (const entry of [...presets, ...specialPresets]) {
        assert.match(entry.preset, /^(entr|emph|exit|path|mediacall)\.\d+$/);
        assert.ok(typeof entry.label === 'string' && entry.label.length > 0, `${entry.preset} 應保留 label`);
        assert.ok(entry.defaultDurationMs === null || (Number.isInteger(entry.defaultDurationMs) && entry.defaultDurationMs >= 1),
            `${entry.preset} 預設時間格式無效`);
        if (entry.targetKind !== 'model3d') {
            assert.ok(!/3d\./i.test(entry.body), `${entry.preset} 不得含 3d. 行為`);
        }
        assert.ok(!/\bspid="\d+"/.test(entry.body), `${entry.preset} 模板不得殘留硬編碼 spid`);
        assert.ok(!/<p:cTn\b[^>]*\bid="\d+"/.test(entry.body), `${entry.preset} 模板不得殘留硬編碼 cTn id`);
        assert.ok(!/\bgrpId=/.test(entry.body), `${entry.preset} 模板不得殘留硬編碼 grpId`);
    }

    // 驗證 5 個 3D 預設、墨跡與媒體控制不可套用於一般 SVG 物件，且各式無效設定皆被拒絕
    const fail = message => { throw new Error(message); };
    for (const key of ['entr.60', 'emph.37', 'emph.38', 'emph.39', 'exit.60']) {
        const parsed = readMotion({ animations: { slide_1: [{ target: 'box', effect: 'preset', preset: key }] } },
            new Set(['slide_1']), fail);
        const anim = parsed.get('slide_1').animations[0];
        assert.strictEqual(requiredKindForAnimation(anim), 'model3d');
        assert.throws(() => assertCompatibleTargetKind('model3d', 'general', 'box', 'slide_1', key), /3D 專用行為/);
    }
    for (const effect of ['inkReplay', 'inkRewind']) {
        const parsed = readMotion({ animations: { slide_1: [{ target: 'box', effect }] } }, new Set(['slide_1']), fail);
        assert.strictEqual(requiredKindForAnimation(parsed.get('slide_1').animations[0]), 'ink');
        assert.throws(() => assertCompatibleTargetKind('ink', 'general', 'box', 'slide_1', effect), /原生墨跡物件/);
    }
    for (const effect of ['mediaPlay', 'mediaPause', 'mediaStop']) {
        const parsed = readMotion({ animations: { slide_1: [{ target: 'box', effect }] } }, new Set(['slide_1']), fail);
        assert.strictEqual(requiredKindForAnimation(parsed.get('slide_1').animations[0]), 'media');
        assert.throws(() => assertCompatibleTargetKind('media', 'general', 'box', 'slide_1', effect), /原生音訊或影片物件/);
    }
    for (const invalid of [
        { effect: 'preset' },
        { effect: 'preset', preset: 'wipe' },
        { effect: 'preset', preset: 'other.1' },
        { effect: 'preset', preset: 'entr.22', direction: 'left' },
        { effect: 'preset', preset: 'entr.22', degrees: 90 },
        { effect: 'preset', preset: 'entr.22', scalePercent: 120 },
        { effect: 'preset', preset: 'entr.22', points: [[0.1, 0]] },
        { effect: 'preset', preset: 'entr.22', byParagraph: true },
        { effect: 'fadeIn', preset: 'entr.10' },
        { effect: 'inkReplay', byParagraph: true },
        { effect: 'mediaPlay', direction: 'left' }
    ]) {
        assert.throws(() => readMotion({ animations: { slide_1: [{ target: 'box', ...invalid }] } },
            new Set(['slide_1']), fail), /效果參數無效/);
    }
    assert.throws(() => readMotion({ animations: { slide_1: [{ target: 'box', effect: 'preset', preset: 'entr.999' }] } },
        new Set(['slide_1']), fail), /找不到支援的原生動畫預設/);
    for (const badDur of [0, -100, 1.5, '500']) {
        assert.throws(() => readMotion({ animations: { slide_1: [{ target: 'box', effect: 'preset', preset: 'entr.22', durationMs: badDur }] } },
            new Set(['slide_1']), fail), /動畫設定無效/);
    }

    // 全目錄 198 個一般預設實際編譯（涵蓋 click / withPrevious / afterPrevious、durationMs 重寫、trigger 與 byParagraph 共存）
    const presetProject = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-presets-'));
    const presetSlidesDir = path.join(presetProject, 'slides');
    fs.mkdirSync(presetSlidesDir, { recursive: true });

    const classes = ['entr', 'emph', 'exit', 'path'];
    const startModes = ['click', 'withPrevious', 'afterPrevious'];
    const nodeTypeMap = { click: 'clickEffect', withPrevious: 'withEffect', afterPrevious: 'afterEffect' };
    const animations = {};
    const expectedBySlide = new Map();

    for (let c = 0; c < classes.length; c++) {
        const cls = classes[c];
        const stem = `slide_${c + 1}`;
        const list = presets.filter(p => p.presetClass === cls);
        const svgShapes = [
            '<rect width="1920" height="1080" fill="#FFFFFF"/>',
            '<rect id="box" x="120" y="160" width="240" height="140" fill="#2563EB" stroke="#0F172A" stroke-width="6"/>',
            '<text id="label" x="420" y="240" font-size="48" fill="#0F172A">Sample Text</text>',
            '<rect id="btn" x="120" y="380" width="180" height="80" fill="#10B981"/>',
            '<text id="paras" data-pptx-paragraphs="" font-size="44" fill="#0F172A"><tspan x="120" y="560">First</tspan><tspan x="120" y="640">Second</tspan></text>'
        ].join('\n  ');
        fs.writeFileSync(path.join(presetSlidesDir, `${stem}.svg`), `${SVG_HEAD}\n  ${svgShapes}\n</svg>`, 'utf8');

        const slideAnims = [];
        const expected = [];
        // 在第 1 頁混合舊版逐段效果（grpId="0"）與 preset，驗證 grpId 不衝突
        if (cls === 'entr') {
            slideAnims.push({ target: 'paras', effect: 'appear', byParagraph: true });
        }
        list.forEach((entry, idx) => {
            const start = startModes[idx % startModes.length];
            const target = entry.targetKind === 'text' ? 'label' : 'box';
            const customDur = idx % 2 === 0 ? 750 : undefined;
            const spec = { target, effect: 'preset', preset: entry.preset, start };
            if (customDur !== undefined) spec.durationMs = customDur;
            slideAnims.push(spec);
            expected.push({ entry, target, start, durationMs: customDur ?? entry.defaultDurationMs });
        });
        // 每類再補一個帶 trigger 的 preset 互動觸發
        slideAnims.push({ target: 'box', effect: 'preset', preset: list[0].preset, trigger: 'btn', durationMs: 600 });

        animations[stem] = slideAnims;
        expectedBySlide.set(stem, expected);
    }

    // 第 5 頁：專門驗證各類特殊時間結構（uniform、complex、autoRev、instant、indefinite）的 durationMs 重寫與 afterPrevious 偏移
    fs.writeFileSync(path.join(presetSlidesDir, 'slide_5.svg'), `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <rect id="box" x="200" y="200" width="220" height="140" fill="#2563EB"/>
  <text id="label" x="500" y="260" font-size="48" fill="#0F172A">Timing Check</text>
</svg>`, 'utf8');
    animations.slide_5 = [
        { target: 'box', effect: 'preset', preset: 'entr.22', start: 'click', durationMs: 800 },
        { target: 'box', effect: 'preset', preset: 'entr.26', start: 'afterPrevious', durationMs: 1000 },
        { target: 'box', effect: 'preset', preset: 'emph.26', start: 'afterPrevious', durationMs: 1000 },
        { target: 'box', effect: 'preset', preset: 'emph.32', start: 'afterPrevious', durationMs: 500 },
        { target: 'label', effect: 'preset', preset: 'emph.2', start: 'afterPrevious' },
        { target: 'box', effect: 'preset', preset: 'exit.51', start: 'afterPrevious', durationMs: 1000 },
        { target: 'box', effect: 'preset', preset: 'entr.1', start: 'click', durationMs: 400 },
        { target: 'box', effect: 'preset', preset: 'exit.22', start: 'withPrevious', durationMs: 800 },
        { target: 'box', effect: 'preset', preset: 'entr.11', start: 'afterPrevious', durationMs: 400 }
    ];

    fs.writeFileSync(path.join(presetProject, 'show.json'), JSON.stringify({ animations }), 'utf8');
    const presetPptx = await engine.compileProject(presetProject, 'presets.pptx', { screenshot: false });
    const health = await checkHealth(presetPptx, presetProject);
    assert.strictEqual(health.passed, true, `全目錄 PPTX 健康檢查應通過：${JSON.stringify(health.issues)}`);
    assert.strictEqual(health.fatals, 0);

    const pZip = await JSZip.loadAsync(fs.readFileSync(presetPptx));
    const compiledPresetKeys = new Set();

    for (let c = 0; c < classes.length; c++) {
        const cls = classes[c];
        const stem = `slide_${c + 1}`;
        const xml = await pZip.file(`ppt/slides/slide${c + 1}.xml`).async('string');
        const parsed = await parseStringPromise(xml);
        const timing = xml.split('<p:timing>')[1];
        assert.ok(timing, `${stem} 應產出 <p:timing>`);

        // 取得本頁實際物件 spid
        const spidOf = name => {
            const m = new RegExp(`<p:cNvPr\\b[^>]*\\bid="(\\d+)"[^>]*\\bname="${name}"`).exec(xml);
            assert.ok(m, `${stem} 找不到物件 ${name}`);
            return m[1];
        };
        const boxSpid = spidOf('box');
        const labelSpid = spidOf('label');
        const btnSpid = spidOf('btn');

        // 所有 cTn id 在頁內必須唯一且為正整數
        const cTnIds = [...timing.matchAll(/<p:cTn\b[^>]*\bid="(\d+)"/g)].map(m => Number(m[1]));
        assert.strictEqual(new Set(cTnIds).size, cTnIds.length, `${stem} 所有 cTn id 必須唯一`);

        // 確認所有 mainSeq 的預設節點與預期清單完全一致
        const mainSeq = parsed['p:sld']['p:timing'][0]['p:tnLst'][0]['p:par'][0]['p:cTn'][0]['p:childTnLst'][0]['p:seq']
            .find(s => s['p:cTn'][0].$.nodeType === 'mainSeq');
        const interactiveSeq = parsed['p:sld']['p:timing'][0]['p:tnLst'][0]['p:par'][0]['p:cTn'][0]['p:childTnLst'][0]['p:seq']
            .find(s => s['p:cTn'][0].$.nodeType === 'interactiveSeq');
        assert.ok(interactiveSeq, `${stem} 應包含 preset 的 interactiveSeq`);
        assert.strictEqual(interactiveSeq['p:cTn'][0]['p:stCondLst'][0]['p:cond'][0]['p:tgtEl'][0]['p:spTgt'][0].$.spid, btnSpid);

        const clickGroups = mainSeq['p:cTn'][0]['p:childTnLst'][0]['p:par'];
        const flattened = [];
        for (const group of clickGroups) {
            const stages = group['p:cTn'][0]['p:childTnLst'][0]['p:par'];
            for (const stage of stages) {
                for (const eff of stage['p:cTn'][0]['p:childTnLst'][0]['p:par']) {
                    flattened.push(eff);
                }
            }
        }
        // 第 1 頁前兩項是 paras 的兩段 byParagraph appear（grpId="0"）
        const presetNodes = cls === 'entr' ? flattened.slice(2) : flattened;
        if (cls === 'entr') {
            assert.strictEqual(flattened[0]['p:cTn'][0].$.grpId, '0');
            assert.strictEqual(flattened[1]['p:cTn'][0].$.grpId, '0');
            assert.ok(timing.includes('<p:bldLst><p:bldP spid="') && timing.includes('grpId="0" build="p"/>'));
        } else {
            assert.ok(!timing.includes('<p:bldLst>'), `${stem} 未使用 byParagraph 時不應輸出 bldLst`);
        }

        const expected = expectedBySlide.get(stem);
        assert.strictEqual(presetNodes.length, expected.length, `${stem} 預設數量應為 ${expected.length}`);
        for (let i = 0; i < expected.length; i++) {
            const { entry, target, start } = expected[i];
            const cTn = presetNodes[i]['p:cTn'][0].$;
            assert.strictEqual(cTn.presetClass, entry.presetClass);
            assert.strictEqual(Number(cTn.presetID), entry.presetID);
            assert.strictEqual(Number(cTn.presetSubtype), entry.presetSubtype);
            assert.strictEqual(cTn.nodeType, nodeTypeMap[start]);
            assert.strictEqual(cTn.grpId, undefined, `${entry.preset} 不得殘留 grpId="0"`);
            const expectedSpid = target === 'label' ? labelSpid : boxSpid;
            const nodeStr = JSON.stringify(presetNodes[i]);
            assert.ok(nodeStr.includes(`"spid":"${expectedSpid}"`), `${entry.preset} spid 應重寫為 ${expectedSpid}`);
            assert.ok(!nodeStr.includes('{{SPID}}') && !nodeStr.includes('{{ID}}'), `${entry.preset} 不得殘留 placeholder`);
            compiledPresetKeys.add(entry.preset);
        }
    }
    assert.strictEqual(compiledPresetKeys.size, 198, '應完整通過全部 198 個一般預設的編譯與 XML 核對');

    // 驗證第 5 頁 durationMs 重寫與 afterPrevious 時間偏移
    const slide5Xml = await pZip.file('ppt/slides/slide5.xml').async('string');
    const slide5Parsed = await parseStringPromise(slide5Xml);
    const slide5Main = slide5Parsed['p:sld']['p:timing'][0]['p:tnLst'][0]['p:par'][0]['p:cTn'][0]['p:childTnLst'][0]['p:seq'][0];
    const [group1, group2] = slide5Main['p:cTn'][0]['p:childTnLst'][0]['p:par'];
    const group1Stages = group1['p:cTn'][0]['p:childTnLst'][0]['p:par'];
    // offsets: entr.22(0, 800) -> entr.26(800, 1000) -> emph.26(1800, 1000) -> emph.32(2800, 500) -> emph.2(3300, 0) -> exit.51(3300, 1000)
    assert.deepStrictEqual(
        group1Stages.map(s => s['p:cTn'][0]['p:stCondLst'][0]['p:cond'][0].$.delay),
        ['0', '800', '1800', '2800', '3300', '3300'],
        'afterPrevious 階段偏移應依重寫後的 durationMs 與 indefinite(0) 累積'
    );
    const s5Timing = slide5Xml.split('<p:timing>')[1];
    assert.match(s5Timing, /filter="wipe\(down\)"><p:cBhvr><p:cTn id="\d+" dur="800"\/>/); // entr.22 -> 800ms
    assert.match(s5Timing, /presetID="26" presetClass="entr"[\s\S]*?dur="911"/); // entr.26 (1822 -> 911)
    assert.match(s5Timing, /presetID="26" presetClass="emph"[\s\S]*?dur="1000"[\s\S]*?dur="500" autoRev="1"/); // emph.26 -> 1000/500
    assert.match(s5Timing, /presetID="32" presetClass="emph"[\s\S]*?dur="50"[\s\S]*?delay="100"[\s\S]*?delay="400"/); // emph.32 -> 500ms
    assert.match(s5Timing, /presetID="2" presetClass="emph"[\s\S]*?dur="indefinite"/); // emph.2 keeps indefinite
    assert.match(s5Timing, /presetID="51" presetClass="exit"[\s\S]*?dur="385"[\s\S]*?delay="615"[\s\S]*?dur="1" fill="hold"><p:stCondLst><p:cond delay="999"/); // exit.51 -> 1000ms
    assert.match(s5Timing, /presetID="1" presetClass="entr"[\s\S]*?dur="1" fill="hold"><p:stCondLst><p:cond delay="399"/); // entr.1 -> 400ms
    assert.match(s5Timing, /presetID="22" presetClass="exit"[\s\S]*?dur="800"[\s\S]*?dur="1" fill="hold"><p:stCondLst><p:cond delay="799"/); // exit.22 -> 800ms
    assert.match(s5Timing, /presetID="11" presetClass="entr"[\s\S]*?dur="400"/); // entr.11 FlashOnce -> 400ms
    const group2Stages = group2['p:cTn'][0]['p:childTnLst'][0]['p:par'];
    assert.strictEqual(group2Stages[0]['p:cTn'][0]['p:childTnLst'][0]['p:par'].length, 2, 'withPrevious 應共用同一階段');
    assert.strictEqual(group2Stages[1]['p:cTn'][0]['p:stCondLst'][0]['p:cond'][0].$.delay, '800', 'withPrevious 階段時長應取同組最大值 800');

    fs.rmSync(presetProject, { recursive: true, force: true });
    console.log('✓ 原生動畫預設目錄（198 個一般預設全量編譯、XML、啟動方式、時間重寫與 10 個專用預設）');
}

function makeTestWav(durationSec = 2) {
    const sampleRate = 8000;
    const numSamples = sampleRate * durationSec;
    const dataSize = numSamples * 2;
    const buf = Buffer.alloc(44 + dataSize);
    buf.write('RIFF', 0);
    buf.writeUInt32LE(36 + dataSize, 4);
    buf.write('WAVE', 8);
    buf.write('fmt ', 12);
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(sampleRate, 24);
    buf.writeUInt32LE(sampleRate * 2, 28);
    buf.writeUInt16LE(2, 32);
    buf.writeUInt16LE(16, 34);
    buf.write('data', 36);
    buf.writeUInt32LE(dataSize, 40);
    for (let i = 0; i < numSamples; i++) {
        buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / sampleRate) * 12000), 44 + i * 2);
    }
    return buf;
}

function makeMinimalMp4(durationMs = 3500) {
    const ftyp = Buffer.from([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0, 0x69, 0x73, 0x6f, 0x6d]);
    const mvhd = Buffer.alloc(108);
    mvhd.writeUInt32BE(108, 0);
    mvhd.write('mvhd', 4);
    mvhd.writeUInt32BE(1000, 20); // timescale = 1000
    mvhd.writeUInt32BE(durationMs, 24); // duration in ms
    const moov = Buffer.alloc(8 + mvhd.length);
    moov.writeUInt32BE(moov.length, 0);
    moov.write('moov', 4);
    mvhd.copy(moov, 8);
    return Buffer.concat([ftyp, moov]);
}

function makeMinimalGlb() {
    const json = Buffer.from('{"asset":{"version":"2.0"}}');
    const pad = (4 - (json.length % 4)) % 4;
    const padded = Buffer.concat([json, Buffer.alloc(pad, 0x20)]);
    const header = Buffer.alloc(20);
    header.write('glTF', 0);
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(20 + padded.length, 8);
    header.writeUInt32LE(padded.length, 12);
    header.write('JSON', 16);
    return Buffer.concat([header, padded]);
}

// 動畫指名的 <g>：圖形、文字、巢狀圖示包成同一個 PowerPoint 群組，動畫以群組為對象。
async function testMotionGroups(engine) {
    const { extractSpTreeObjects } = require('./utils/pptx/special_objects');
    const project = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-groups-'));
    fs.mkdirSync(path.join(project, 'slides'));
    fs.writeFileSync(path.join(project, 'slides', 'slide_1.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <g id="card&amp;1"><rect x="100" y="100" width="600" height="200" fill="#DDDDDD"/>
    <g id="inner-icon" transform="translate(120 120) scale(2)"><circle cx="20" cy="20" r="10" fill="#AA0000"/><rect x="40" y="10" width="20" height="20" fill="#00AA00"/></g>
    <text id="card-title" x="300" y="200" font-size="40" fill="#111111">卡片標題</text></g>
  <rect id="between" x="800" y="100" width="100" height="100" fill="#0000AA"/>
  <g><circle cx="1000" cy="500" r="20" fill="#123456"/><circle cx="1100" cy="500" r="20" fill="#123456"/>
    <g id="nested"><rect x="1200" y="480" width="40" height="40" fill="#654321"/><path d="M 1200 540 L 1240 560" stroke="#654321" stroke-width="4"/></g></g>
  <g id="lone"><rect x="1400" y="400" width="100" height="100" fill="#336699" transform="rotate(45 1450 450)"/></g>
  <g id="hidden-hint" display="none"><rect x="100" y="800" width="300" height="80" fill="#FFCC00"/><text x="120" y="850" font-size="32" fill="#111111">提示</text></g>
  <g id="plain"><circle cx="1600" cy="800" r="20" fill="#222222"/><circle cx="1700" cy="800" r="20" fill="#222222"/></g>
</svg>`, 'utf8');
    const writeShow = show => fs.writeFileSync(path.join(project, 'show.json'), JSON.stringify(show), 'utf8');
    const compile = () => engine.compileProject(project, 'groups.pptx', { screenshot: false });
    writeShow({ animations: { slide_1: [
        { target: 'card&1', effect: 'preset', preset: 'entr.53' },
        { target: ['nested', 'lone'], effect: 'floatIn', staggerMs: 100 },
        { target: 'hidden-hint', effect: 'fadeIn', trigger: 'between' }
    ] } });
    const zip = await JSZip.loadAsync(fs.readFileSync(await compile()));
    const xml = await zip.file('ppt/slides/slide1.xml').async('string');
    const objects = extractSpTreeObjects(xml).map(item => ({ ...item, name: /name="([^"]*)"/.exec(item.xml)[1], id: /id="(\d+)"/.exec(item.xml)[1] }));
    const find = name => {
        const found = objects.filter(item => item.name === name);
        assert.strictEqual(found.length, 1, `最上層應有唯一的 ${name}`);
        return found[0];
    };
    const card = find('card&amp;1');
    assert.strictEqual(card.tag, 'p:grpSp');
    assert.strictEqual((card.xml.match(/<p:sp>/g) || []).length, 4, '底板、兩個圖示圖形、文字都在同一組');
    assert.match(card.xml, /name="card-title"[^]*卡片標題/);
    assert.strictEqual((xml.match(/卡片標題/g) || []).length, 1, '成員不可重複或遺失');
    const [, off, ext] = /<p:grpSpPr><a:xfrm><a:off ([^>]+)\/><a:ext ([^>]+)\/>/.exec(card.xml);
    assert.ok(card.xml.includes(`<a:chOff ${off}/><a:chExt ${ext}/>`), '群組內沿用投影片座標');
    assert.ok(card.xml.includes(`<p:spPr><a:xfrm><a:off ${off}/><a:ext ${ext}/>`), '群組外框等於卡片底板的範圍');
    assert.ok(objects.indexOf(card) < objects.indexOf(find('between')), '群組留在原本的圖層順序');
    assert.strictEqual((find('nested').xml.match(/<p:sp>/g) || []).length, 2);
    const lone = find('lone');
    const size = /<p:grpSpPr>[^]*?<a:ext cx="(\d+)" cy="(\d+)"/.exec(lone.xml).slice(1).map(Number);
    assert.ok(size.every(value => Math.abs(value - 100 * Math.SQRT2 * 6350) < 6350 * 2), `旋轉過的成員要用旋轉後的範圍：${size}`);
    assert.strictEqual((find('hidden-hint').xml.match(/<p:sp>/g) || []).length, 2, '隱藏的群組被指名時照常轉換');
    assert.ok(objects.some(item => /^Group_.*_plain$/.test(item.name)), '沒被指名的群組維持原本的做法');
    const ids = Array.from(xml.matchAll(/<p:cNvPr id="(\d+)"/g), m => m[1]);
    assert.strictEqual(new Set(ids).size, ids.length, '物件 ID 不可重複');
    const timing = xml.split('<p:timing>')[1];
    for (const item of [card, find('nested'), lone, find('hidden-hint')]) assert.ok(timing.includes(`spid="${item.id}"`), `${item.name} 應以群組為動畫對象`);

    for (const [animations, inner] of [
        [[{ target: 'card&1', effect: 'fadeIn' }, { target: 'card-title', effect: 'fadeIn' }], 'card-title'],
        [[{ target: 'card&1', effect: 'fadeIn' }, { target: 'inner-icon', effect: 'fadeIn' }], 'inner-icon'],
        [[{ target: 'card&1', effect: 'spin', trigger: 'card-title' }], 'card-title']
    ]) {
        writeShow({ animations: { slide_1: animations } });
        await assert.rejects(compile(), new RegExp(`群組 card&1 已經整組一起動，裡面的 ${inner}`));
    }
    writeShow({ links: { slide_1: { 'card&1': { url: 'https://example.com' } } } });
    await assert.rejects(compile(), /一般 <g> 群組不支援連結/);
    console.log('✓ 整組動畫（卡片、巢狀圖示、文字、旋轉、隱藏群組、觸發與衝突防呆）');
}

// 自訂圖形先以方塊佔位、再靠名稱換成真正的形狀：群組 id 有特殊字元也要換到，換不到就要停下來。
async function testPlaceholderNames(engine) {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-names-'));
    try {
        fs.mkdirSync(path.join(project, 'slides'));
        const ids = ['Q&amp;A', 'a&lt;b&gt;c', 'say &quot;hi&quot;', "it's", 'two\nlines'];
        fs.writeFileSync(path.join(project, 'slides', 'slide_1.svg'), SVG_HEAD + ids.map((id, i) =>
            `<g id="${id}"><path d="M${100 + i * 350} 100 l200 0 l-100 200 Z" fill="#AA0000"/><path d="M${100 + i * 350} 500 l200 0 l-100 200 Z" fill="#00AA00"/></g>`
        ).join('') + '</svg>', 'utf8');
        const pptx = await engine.compileProject(project, 'names.pptx', { screenshot: false });
        const xml = await (await JSZip.loadAsync(fs.readFileSync(pptx))).file('ppt/slides/slide1.xml').async('string');
        assert.strictEqual((xml.match(/<a:custGeom>/g) || []).length, ids.length * 2, '群組 id 含 & < > " \' 或換行時，三角形仍要換成自訂圖形');
        assert.ok(!xml.includes('prst="rect"'), '不可留下佔位用的方塊');
        await assert.rejects(postProcessPptx(pptx, { NOT_IN_SLIDE: { custGeomXml: '<a:custGeom/>' } }), /缺少 1 個圖形的佔位物件：NOT_IN_SLIDE/);
    } finally {
        fs.rmSync(project, { recursive: true, force: true });
    }
    console.log('✓ 佔位物件名稱（特殊字元、找不到時停止）');
}

// data-pptx-title="true"：那段文字變成 PowerPoint 的標題，母片的標題樣式不能影響外觀。
async function testSlideTitles(engine) {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-titles-'));
    fs.mkdirSync(path.join(project, 'slides'));
    const slide = (n, body) => fs.writeFileSync(path.join(project, 'slides', `slide_${n}.svg`), `${SVG_HEAD}${body}</svg>`, 'utf8');
    const show = config => fs.writeFileSync(path.join(project, 'show.json'), JSON.stringify(config), 'utf8');
    const compile = () => engine.compileProject(project, 'titles.pptx', { screenshot: false });
    const mark = 'data-pptx-title="true"';
    const other = '<text x="160" y="700" font-size="200" fill="#111111">9,900</text>';
    slide(1, `<text ${mark} id="headline" x="160" y="200" font-size="72" fill="#111111">單行標題</text>${other}`);
    slide(2, `<defs><linearGradient id="g"><stop offset="0" stop-color="#111111"/><stop offset="1" stop-color="#EEEEEE"/></linearGradient></defs>
        <text ${mark} font-size="72" font-weight="bold" fill="url(#g)"><tspan x="160" y="200">第一行</tspan><tspan x="160" y="320">第二行</tspan></text>`);
    slide(3, other);
    show({ animations: { slide_1: [{ target: 'headline', effect: 'fadeIn' }] } });
    const zip = await JSZip.loadAsync(fs.readFileSync(await compile()));
    const xmls = await Promise.all([1, 2, 3].map(n => zip.file(`ppt/slides/slide${n}.xml`).async('string')));
    assert.deepStrictEqual(xmls.map(xml => (xml.match(/<p:ph type="title"\/>/g) || []).length), [1, 1, 0], '標了的頁面各有一個標題，沒標的不猜');
    const [single, double] = xmls.map(xml => xml.match(/<p:sp>(?:(?!<\/p:sp>)[^])*?<\/p:sp>/g).find(shape => shape.includes('type="title"')));
    assert.ok(single.includes('name="headline"') && single.includes('<a:t>單行標題</a:t>'), '標題是標記的那段文字，不是最大的字');
    assert.ok(xmls[0].split('<p:timing>')[1].includes(`spid="${/<p:cNvPr id="(\d+)"/.exec(single)[1]}"`), '標題照樣可以有動畫');
    assert.ok(double.includes('<a:gradFill') && double.includes('第一行') && double.includes('第二行'), '漸層與多行標題留在同一個文字框');
    const spacing = '<a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft><a:buNone/>';
    assert.ok(single.includes(`<a:lnSpc><a:spcPct val="100000"/></a:lnSpc>${spacing}`), '沒有行距時寫明單行行距，不繼承母片');
    assert.strictEqual((double.match(new RegExp(`<a:lnSpc><a:spcPts val="\\d+"/></a:lnSpc>${spacing}`, 'g')) || []).length, 2, '多行標題保留設計稿的行距');
    assert.ok(/<a:rPr [^>]*\bb="0"[^>]*\bcap="none"/.test(single) && /<a:rPr [^>]*\bb="1"/.test(double), '字元樣式寫明，粗體照設計稿');
    for (const rPr of (single + double).match(/<a:rPr [^>]*>/g)) {
        const names = Array.from(rPr.matchAll(/\s([\w:]+)=/g), m => m[1]);
        assert.strictEqual(new Set(names).size, names.length, `屬性不可重複：${rPr}`);
    }

    const lint = await engine.lintProject(project);
    assert.deepStrictEqual(lint.map(page => page.warnings.some(w => w.includes('沒有標明標題'))), [false, false, true], '只提醒漏標的頁面');

    for (const [body, message] of [
        [`<g ${mark}>${other}</g>`, /只能標在 <text> 上，目前標在 <g>/],
        [`<text data-pptx-title="航線" x="160" y="200" font-size="72">航線</text>`, /須寫成 data-pptx-title="true"/],
        [`<text ${mark} x="160" y="200" font-size="72">一</text><text ${mark} x="160" y="400" font-size="72">二</text>`, /只能有一個標題，目前標了 2 個/],
        [`<text ${mark} x="160" y="200" font-size="72">一</text><text data-pptx-placeholder="title" x="160" y="400" font-size="72">二</text>`, /已有 data-pptx-placeholder="title"/]
    ]) {
        slide(3, body);
        await assert.rejects(compile(), message);
    }
    slide(3, `<!-- <text ${mark}>註解不算</text> --><g id="block"><text ${mark} x="160" y="200" font-size="72">群組裡的標題</text>${other}</g>`);
    show({ animations: { slide_3: [{ target: 'block', effect: 'fadeIn' }] } });
    await assert.rejects(compile(), /標題不能放在整組一起動的群組 block 裡/);

    show({});
    fs.writeFileSync(path.join(project, 'master.json'), JSON.stringify({
        layouts: { page: { name: '內容頁', type: 'content', title: { box: [160, 100, 1400, 140], fontSize: 40 } } }, slides: { slide_1: 'page' }
    }), 'utf8');
    await assert.rejects(compile(), /版面已有標題預留位置，請把 data-pptx-title="true" 換成 data-pptx-placeholder="title"/);
    fs.rmSync(project, { recursive: true, force: true });
    console.log('✓ 投影片標題（單行、多行、漸層、動畫、漏標提醒與誤用防呆）');
}

async function testSpecialNativeMotion(engine) {
    const { checkHealth } = require('./utils/pptx/pptx_health_checker');
    const project = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-special-'));
    const slidesDir = path.join(project, 'slides');
    const assetsDir = path.join(project, 'assets');
    fs.mkdirSync(slidesDir, { recursive: true });
    fs.mkdirSync(assetsDir, { recursive: true });

    const refDir = path.join(__dirname, '.special-motion-reference');
    const refGlb = path.join(refDir, 'sample-model.glb');
    const refWav = path.join(refDir, 'sample-audio.wav');
    const refMp4 = path.join(refDir, 'sample-video.mp4');
    fs.writeFileSync(path.join(assetsDir, 'model.glb'), fs.existsSync(refGlb) ? fs.readFileSync(refGlb) : makeMinimalGlb());
    fs.writeFileSync(path.join(assetsDir, 'clip.wav'), makeTestWav(2));
    fs.writeFileSync(path.join(assetsDir, 'clip.mp4'), fs.existsSync(refMp4) ? fs.readFileSync(refMp4) : makeMinimalMp4(3500));

    // 直接資產模式：4 頁（3D、墨跡、音訊、影片）
    fs.writeFileSync(path.join(slidesDir, 'slide_1.svg'), `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#F6F4EF"/>
  <g id="model-direct" data-pptx-native="model3d">
    <metadata>{"box":[620,300,680,480],"src":"assets/model.glb"}</metadata>
    <rect x="620" y="300" width="680" height="480" fill="#E5E2DC"/>
  </g>
</svg>`, 'utf8');

    fs.writeFileSync(path.join(slidesDir, 'slide_2.svg'), `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#F6F4EF"/>
  <g id="ink-direct" data-pptx-native="ink">
    <metadata>{"box":[460,340,1000,420],"strokes":[{"color":"#004F8B","widthMm":1.4,"points":[[0.05,0.7],[0.35,0.25],[0.65,0.75],[0.95,0.3]]}]}</metadata>
    <path d="M 510 634 L 810 445 L 1110 655 L 1410 466" stroke="#004F8B" stroke-width="8" fill="none"/>
  </g>
</svg>`, 'utf8');

    fs.writeFileSync(path.join(slidesDir, 'slide_3.svg'), `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#F6F4EF"/>
  <g id="audio-direct" data-pptx-native="audio">
    <metadata>{"box":[840,340,240,240],"src":"assets/clip.wav","volume":85}</metadata>
    <rect x="840" y="340" width="240" height="240" fill="#DCE8EE"/>
  </g>
  <rect id="btn-audio-play" x="480" y="680" width="240" height="90" fill="#007E75"/>
  <rect id="btn-audio-pause" x="840" y="680" width="240" height="90" fill="#CE8422"/>
  <rect id="btn-audio-stop" x="1200" y="680" width="240" height="90" fill="#A83A32"/>
</svg>`, 'utf8');

    fs.writeFileSync(path.join(slidesDir, 'slide_4.svg'), `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#F6F4EF"/>
  <g id="video-direct" data-pptx-native="video">
    <metadata>{"box":[520,260,880,495],"src":"assets/clip.mp4"}</metadata>
    <rect x="520" y="260" width="880" height="495" fill="#173649"/>
  </g>
  <rect id="btn-video-play" x="480" y="820" width="240" height="90" fill="#007E75"/>
  <rect id="btn-video-pause" x="840" y="820" width="240" height="90" fill="#CE8422"/>
  <rect id="btn-video-stop" x="1200" y="820" width="240" height="90" fill="#A83A32"/>
</svg>`, 'utf8');

    fs.writeFileSync(path.join(project, 'show.json'), JSON.stringify({
        animations: {
            slide_1: [
                { target: 'model-direct', effect: 'preset', preset: 'entr.60', durationMs: 1400 },
                { target: 'model-direct', effect: 'preset', preset: 'emph.37', durationMs: 2000 },
                { target: 'model-direct', effect: 'preset', preset: 'emph.38', durationMs: 1800 },
                { target: 'model-direct', effect: 'preset', preset: 'emph.39', durationMs: 1600 },
                { target: 'model-direct', effect: 'preset', preset: 'exit.60', durationMs: 1400 }
            ],
            slide_2: [
                { target: 'ink-direct', effect: 'inkReplay', durationMs: 2200 },
                { target: 'ink-direct', effect: 'inkRewind', durationMs: 1800 }
            ],
            slide_3: [
                { target: 'audio-direct', effect: 'mediaPlay', trigger: 'btn-audio-play' },
                { target: 'audio-direct', effect: 'mediaPause', trigger: 'btn-audio-pause' },
                { target: 'audio-direct', effect: 'mediaStop', trigger: 'btn-audio-stop' }
            ],
            slide_4: [
                { target: 'video-direct', effect: 'preset', preset: 'mediacall.1', trigger: 'btn-video-play' },
                { target: 'video-direct', effect: 'preset', preset: 'mediacall.2', trigger: 'btn-video-pause' },
                { target: 'video-direct', effect: 'preset', preset: 'mediacall.3', trigger: 'btn-video-stop' }
            ]
        }
    }), 'utf8');

    const directPptx = await engine.compileProject(project, 'special-direct.pptx', { screenshot: false });
    const directHealth = await checkHealth(directPptx, project);
    assert.strictEqual(directHealth.passed, true, `原生特殊物件 PPTX 健康檢查應通過：${JSON.stringify(directHealth.issues)}`);
    assert.strictEqual(directHealth.warnings, 0, `原生 3D 座標不應觸發 H04 警告：${JSON.stringify(directHealth.issues)}`);

    const dZip = await JSZip.loadAsync(fs.readFileSync(directPptx));
    const typesXml = await dZip.file('[Content_Types].xml').async('string');
    assert.match(typesXml, /Extension="glb"[^>]*ContentType="model\/gltf\.binary"/);
    assert.match(typesXml, /ContentType="application\/inkml\+xml"/);
    assert.match(typesXml, /Extension="wav"[^>]*ContentType="audio\/x-wav"/);
    assert.match(typesXml, /Extension="mp4"[^>]*ContentType="video\/mp4"/);

    // 核對第 1 頁 3D 模型與 5 種原生 3D 預設
    const s1Xml = await dZip.file('ppt/slides/slide1.xml').async('string');
    const s1Rels = await dZip.file('ppt/slides/_rels/slide1.xml.rels').async('string');
    assert.match(s1Xml, /<am3d:model3d r:embed="rId\d+"/);
    assert.match(s1Xml, /<mc:Fallback><p:pic>[\s\S]*name="model-direct"/);
    assert.match(s1Rels, /2017\/06\/relationships\/model3d/);
    const m3dSpid = /<p:cNvPr id="(\d+)" name="model-direct"/.exec(s1Xml)?.[1];
    assert.ok(m3dSpid, '應有 model-direct spid');
    for (const pattern of [
        /presetID="60" presetClass="entr" presetSubtype="128"/,
        /presetID="37" presetClass="emph" presetSubtype="128"/,
        /presetID="38" presetClass="emph" presetSubtype="128"/,
        /presetID="39" presetClass="emph" presetSubtype="2"/,
        /presetID="60" presetClass="exit" presetSubtype="128"/
    ]) {
        assert.match(s1Xml, pattern);
    }
    assert.ok(s1Xml.includes(`<p:spTgt spid="${m3dSpid}"/>`), '3D 動畫應指向實際 3D 物件 spid');

    // 核對第 2 頁原生墨跡與 Replay / Rewind
    const s2Xml = await dZip.file('ppt/slides/slide2.xml').async('string');
    const s2Rels = await dZip.file('ppt/slides/_rels/slide2.xml.rels').async('string');
    assert.match(s2Xml, /<p:contentPart\b[^>]*r:id="rId\d+"/);
    assert.match(s2Rels, /relationships\/customXml"[^>]*Target="\.\.\/ink\/[^"]+\.xml"/);
    const inkSpid = /<p14:cNvPr id="(\d+)" name="ink-direct"/.exec(s2Xml)?.[1];
    assert.ok(inkSpid, '應有 ink-direct spid');
    assert.match(s2Xml, /presetID="63" presetClass="entr"[\s\S]*?<p:attrName>drawProgress<\/p:attrName>[\s\S]*?val="0"[\s\S]*?val="1"/);
    assert.match(s2Xml, /presetID="63" presetClass="exit"[\s\S]*?<p:attrName>drawProgress<\/p:attrName>[\s\S]*?val="1"[\s\S]*?val="0"[\s\S]*?delay="1799"/);

    // 核對第 3 頁音訊媒體節點、雙重關聯與 Play/Pause/Stop 觸發
    const s3Xml = await dZip.file('ppt/slides/slide3.xml').async('string');
    const s3Rels = await dZip.file('ppt/slides/_rels/slide3.xml.rels').async('string');
    assert.match(s3Xml, /<a:audioFile r:link="rId\d+"\/>/);
    assert.match(s3Xml, /<p14:media\b[^>]*r:embed="rId\d+"\/>/);
    assert.match(s3Rels, /2006\/relationships\/audio/);
    assert.match(s3Rels, /2007\/relationships\/media/);
    assert.match(s3Xml, /<p:audio><p:cMediaNode vol="85000">/);
    assert.match(s3Xml, /cmd="playFrom\(0\.0\)"[\s\S]*?dur="2000"/);
    assert.match(s3Xml, /cmd="togglePause"/);
    assert.match(s3Xml, /cmd="stop"/);

    // 核對第 4 頁影片媒體節點、雙重關聯與 Play/Pause/Stop 觸發
    const s4Xml = await dZip.file('ppt/slides/slide4.xml').async('string');
    const s4Rels = await dZip.file('ppt/slides/_rels/slide4.xml.rels').async('string');
    assert.match(s4Xml, /<a:videoFile r:link="rId\d+"\/>/);
    assert.match(s4Xml, /<p14:media\b[^>]*r:embed="rId\d+"\/>/);
    assert.match(s4Rels, /2006\/relationships\/video/);
    assert.match(s4Rels, /2007\/relationships\/media/);
    assert.match(s4Xml, /<p:video><p:cMediaNode vol="80000">/);
    assert.match(s4Xml, /cmd="playFrom\(0\.0\)"/);
    assert.match(s4Xml, /cmd="togglePause"/);
    assert.match(s4Xml, /cmd="stop"/);

    // 單物件 PPTX 匯入（fromPptx）往返測試（從剛剛產出的 PPTX 與既有參考樣本匯入，確保所有 rels 與 part 皆無遺漏）
    const importProject = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-import-special-'));
    const impSlidesDir = path.join(importProject, 'slides');
    fs.mkdirSync(impSlidesDir, { recursive: true });
    fs.copyFileSync(directPptx, path.join(importProject, 'donor.pptx'));
    const refSpecial = path.join(refDir, 'special-donors.pptx');
    const refInk = path.join(refDir, 'ink-donor.pptx');
    const modelSource = fs.existsSync(refSpecial) ? { path: refSpecial, slide: 1, object: 'donor-model' } : { path: 'donor.pptx', slide: 1, object: 'model-direct' };
    const inkSource = fs.existsSync(refInk) ? { path: refInk, slide: 1, object: '筆跡 1' } : { path: 'donor.pptx', slide: 2, object: 'ink-direct' };
    const audioSource = fs.existsSync(refSpecial) ? { path: refSpecial, slide: 2, object: 'donor-audio' } : { path: 'donor.pptx', slide: 3, object: 'audio-direct' };
    const videoSource = fs.existsSync(refSpecial) ? { path: refSpecial, slide: 3, object: 'donor-video' } : { path: 'donor.pptx', slide: 4, object: 'video-direct' };

    fs.writeFileSync(path.join(impSlidesDir, 'slide_1.svg'), `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <g id="imp-3d" data-pptx-native="model3d"><metadata>${JSON.stringify({ box: [100, 100, 400, 320], fromPptx: modelSource })}</metadata></g>
  <g id="imp-ink" data-pptx-native="ink"><metadata>${JSON.stringify({ box: [560, 100, 400, 260], fromPptx: inkSource })}</metadata></g>
  <g id="imp-audio" data-pptx-native="audio"><metadata>${JSON.stringify({ box: [100, 520, 180, 180], fromPptx: audioSource })}</metadata></g>
  <g id="imp-video" data-pptx-native="video"><metadata>${JSON.stringify({ box: [560, 460, 560, 315], fromPptx: videoSource })}</metadata></g>
  <rect id="trigger-play" x="1200" y="520" width="220" height="80" fill="#007E75"/>
</svg>`, 'utf8');
    fs.writeFileSync(path.join(importProject, 'show.json'), JSON.stringify({
        animations: {
            slide_1: [
                { target: 'imp-3d', effect: 'preset', preset: 'entr.60' },
                { target: 'imp-ink', effect: 'inkReplay' },
                { target: 'imp-audio', effect: 'mediaPlay', trigger: 'trigger-play' },
                { target: 'imp-video', effect: 'mediaPause', trigger: 'trigger-play' }
            ]
        }
    }), 'utf8');

    const importedPptx = await engine.compileProject(importProject, 'special-imported.pptx', { screenshot: false });
    const impHealth = await checkHealth(importedPptx, importProject);
    assert.strictEqual(impHealth.passed, true, `匯入模式健康檢查應通過：${JSON.stringify(impHealth.issues)}`);
    const iZip = await JSZip.loadAsync(fs.readFileSync(importedPptx));
    const iSlideXml = await iZip.file('ppt/slides/slide1.xml').async('string');
    const iSlideRels = await parseStringPromise(await iZip.file('ppt/slides/_rels/slide1.xml.rels').async('string'));
    for (const rel of iSlideRels.Relationships.Relationship) {
        if (rel.$.TargetMode === 'External') continue;
        const resolvedPart = path.posix.resolve('/ppt/slides', rel.$.Target).slice(1);
        assert.ok(iZip.file(resolvedPart), `匯入關聯指向的零件必須存在：${resolvedPart}`);
    }
    // 確認所有 cTn id 唯一且四類物件皆以新名稱存在
    const iTiming = iSlideXml.split('<p:timing>')[1];
    const iCTnIds = [...iTiming.matchAll(/<p:cTn\b[^>]*\bid="(\d+)"/g)].map(m => Number(m[1]));
    assert.strictEqual(new Set(iCTnIds).size, iCTnIds.length, '匯入頁所有 cTn id 必須唯一');
    for (const name of ['imp-3d', 'imp-ink', 'imp-audio', 'imp-video']) {
        assert.ok(iSlideXml.includes(`name="${name}"`), `匯入頁應包含物件 ${name}`);
    }

    // 錯誤目標型別在正式 --compile 必須直接拒絕
    const badProject = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-bad-special-'));
    fs.mkdirSync(path.join(badProject, 'slides'), { recursive: true });
    fs.writeFileSync(path.join(badProject, 'slides', 'slide_1.svg'), `${SVG_HEAD}
  <rect id="plain-box" x="200" y="200" width="300" height="200" fill="#2563EB"/>
</svg>`, 'utf8');
    for (const [anim, expectedPattern] of [
        [{ target: 'plain-box', effect: 'preset', preset: 'entr.60' }, /3D 專用行為/],
        [{ target: 'plain-box', effect: 'inkReplay' }, /原生墨跡物件/],
        [{ target: 'plain-box', effect: 'mediaPlay' }, /原生音訊或影片物件/]
    ]) {
        fs.writeFileSync(path.join(badProject, 'show.json'), JSON.stringify({ animations: { slide_1: [anim] } }), 'utf8');
        await assert.rejects(() => engine.compileProject(badProject, 'bad.pptx', { screenshot: false }), expectedPattern);
    }

    fs.rmSync(project, { recursive: true, force: true });
    fs.rmSync(importProject, { recursive: true, force: true });
    fs.rmSync(badProject, { recursive: true, force: true });
    console.log('✓ 原生 3D 模型、墨跡重播／倒帶、音訊／影片控制與單物件 PPTX 匯入（含目標防呆與關聯完整性）');
}

main().catch(err => {
    console.error('❌ 測試失敗:', err.message);
    process.exit(1);
});
