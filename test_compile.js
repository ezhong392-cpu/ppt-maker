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
        links: {
            slide_8: {
                'prepare&send': { slide: 'slide_2', tooltip: 'Go $& then return' },
                review: { show: 'short', return: true },
                'review-link': { action: 'back' },
                'test-chart': { url: 'https://example.org/?a=1&b=2' }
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
