/**
 * Unit tests for xml_validator.js, pptx_health_checker.js, and pptx_auto_patcher.js
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const {
    validateXmlStructure,
    findNanValues,
    findInfinityValues,
    checkEmuRange,
    findOrphanPrstGeom,
    findEmptyCustGeom
} = require('./utils/pptx/xml_validator');
const { validateSVG } = require('./utils/svg/svg_ai_preprocessor');

// 測試 XML 內容
const badXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sp>
    <p:nvSpPr>
      <p:cNvPr id="4" name="Object 3"/>
    </p:nvSpPr>
    <p:spPr>
      <a:xfrm>
        <a:off x="NaN" y="100"/>
        <a:ext cx="200" cy="Infinity"/>
      </a:xfrm>
      <a:custGeom>
        <a:pathLst/>
      </a:custGeom>
    </p:spPr>
  </p:sp>
  <p:sp>
    <p:spPr>
      <a:xfrm>
        <a:off x="91440001" y="-9144001"/>
      </a:xfrm>
      <a:prstGeom prst="rect"/>
    </p:spPr>
  </p:sp>
</p:sld>`;

const goodXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sp>
    <p:spPr>
      <a:xfrm>
        <a:off x="1000" y="2000"/>
        <a:ext cx="3000" cy="4000"/>
      </a:xfrm>
      <a:custGeom>
        <a:pathLst>
          <a:path w="100" h="100">
            <a:moveTo><a:pt x="0" y="0"/></a:moveTo>
          </a:path>
        </a:pathLst>
      </a:custGeom>
    </p:spPr>
  </p:sp>
</p:sld>`;

function runTests() {
    console.log('🧪 執行 XML 驗證器單元測試...');

    // 1. 結構檢查
    const structBad = validateXmlStructure(badXml + '\n</p:sld>'); // 多一個關閉標籤
    assert.strictEqual(structBad.valid, false, '應該偵測到 XML 結構錯誤');
    console.log('✓ 結構錯誤偵測通過');

    const structGood = validateXmlStructure(goodXml);
    assert.strictEqual(structGood.valid, true, '合法 XML 應該通過結構驗證');
    console.log('✓ 合法結構驗證通過');

    // 2. NaN 檢查
    const nanIssues = findNanValues(badXml);
    assert.strictEqual(nanIssues.length, 1, '應該偵測到 1 個 NaN 屬性');
    assert.strictEqual(nanIssues[0].attr, 'x', 'NaN 屬性應該是 x');
    console.log('✓ NaN 偵測通過');

    // 3. Infinity 檢查
    const infIssues = findInfinityValues(badXml);
    assert.strictEqual(infIssues.length, 1, '應該偵測到 1 個 Infinity 屬性');
    assert.strictEqual(infIssues[0].attr, 'cy', 'Infinity 屬性應該是 cy');
    console.log('✓ Infinity 偵測通過');

    // 4. EMU 範圍越界檢查
    const emuIssues = checkEmuRange(badXml);
    assert.strictEqual(emuIssues.length, 2, '應該偵測到 2 個 EMU 越界');
    console.log('✓ EMU 範圍越界偵測通過');

    // 5. 孤兒 prstGeom 檢查
    const orphanIssues = findOrphanPrstGeom(badXml);
    assert.strictEqual(orphanIssues.length, 1, '應該偵測到 1 個孤兒 prstGeom');
    console.log('✓ 孤兒 prstGeom 偵測通過');

    // 6. 空 custGeom 檢查
    const emptyGeomIssues = findEmptyCustGeom(badXml);
    assert.strictEqual(emptyGeomIssues.length, 1, '應該偵測到 1 個空 custGeom');
    console.log('✓ 空 custGeom 偵測通過');

    // 7. SVG 安全子集白名單
    const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080">${body}</svg>`;
    assert.deepStrictEqual(validateSVG(svg('<g><rect width="10" height="10"/><text>hi<tspan>!</tspan></text></g>'), 'ok.svg'), []);
    assert.throws(() => validateSVG(svg('<filter id="f"><feGaussianBlur/></filter>'), 'f.svg'), /<feGaussianBlur>.*feDropShadow/);
    const shadowDef = '<filter id="s"><feDropShadow dx="0" dy="4" stdDeviation="8" flood-opacity="0.15"/></filter>';
    assert.deepStrictEqual(validateSVG(svg(shadowDef + '<rect width="10" height="10" filter="url(#s)"/>'), 's.svg'), [], 'feDropShadow 陰影應允許');
    assert.strictEqual(validateSVG(svg(shadowDef + '<text filter="url(#s)">字</text>'), 'st.svg').length, 1, '文字陰影應警告會被忽略');
    assert.throws(() => validateSVG(svg('<mask id="k"/>'), 'k.svg'), /<mask>/);
    assert.throws(() => validateSVG(svg('<foreignObject><div>段落</div></foreignObject>'), 'fo.svg'), /<tspan/, 'foreignObject 的錯誤要說明改用 tspan 分行');
    const clipDef = '<defs><clipPath id="c"><circle cx="50" cy="50" r="50"/></clipPath></defs>';
    assert.throws(() => validateSVG(svg('<rect><animate attributeName="opacity" from="0" to="1" dur="1s"/></rect><g><animateTransform attributeName="transform" type="rotate"/></g>'), 'smil.svg'),
        err => /<animate>、<animateTransform>（SMIL 動畫[\s\S]*?show\.json/.test(err.message) && (err.message.match(/SMIL 動畫/g) || []).length === 1,
        'SMIL 動畫標籤合併成一則錯誤，並指向 show.json');
    assert.strictEqual(validateSVG(svg(clipDef + '<line x1="5" y1="5" x2="5" y2="5" stroke="#000" stroke-linecap="round" style="stroke-linecap:butt" clip-path="url(#c)"/>'), 'cstyle.svg')
        .filter(w => w.includes('clip-path')).length, 1, 'inline style 的 stroke-linecap 蓋過屬性：不是圓頭就不會換成圓點，clip-path 仍要警告');
    assert.throws(() => validateSVG(svg('<mask/><animate/><pattern/>'), 'order.svg'),
        err => err.message.indexOf('<mask>') < err.message.indexOf('<animate>') && err.message.indexOf('<animate>') < err.message.indexOf('<pattern>'),
        '禁止標籤的錯誤依出現順序排列');
    const animWarn = validateSVG(svg('<style>@keyframes f { from { opacity: 0 } } .a { animation: f 1s both }</style><rect class="a"/>'), 'anim.svg');
    assert.ok(animWarn.some(w => w.includes('@keyframes') && w.includes('show.json')), `CSS 動畫應提醒改用 show.json：${animWarn}`);
    assert.deepStrictEqual(validateSVG(svg(clipDef + '<image href="a.png" width="100" height="100" clip-path="url(#c)"/>'), 'c.svg'), [], '照片的 clip-path 應允許');
    assert.deepStrictEqual(validateSVG(svg(clipDef + '<g clip-path="url(#c)"><image href="a.png" width="100" height="100"/></g>'), 'cg.svg'), [], '只包照片的群組裁切應允許');
    assert.deepStrictEqual(validateSVG(svg(clipDef + '<rect width="100" height="100" clip-path="url(#c)"/>'), 'cr.svg'), [],
        '實色圖形的 clip-path 交給編譯器判斷，驗證時不警告');
    const clipLine = validateSVG(svg(clipDef + '<line x2="100" clip-path="url(#c)"/>'), 'cl.svg');
    assert.ok(clipLine.length === 1 && clipLine[0].includes('<line>'), `線條的 clip-path 應警告會被忽略：${clipLine}`);
    assert.deepStrictEqual(validateSVG(svg(clipDef + '<line x1="10" y1="10" x2="10" y2="10" stroke="#000" stroke-width="8" stroke-linecap="round" clip-path="url(#c)"/>'), 'cdot.svg'), [],
        '長度 0 的圓頭線段（會換成圓點）的 clip-path 不警告');
    assert.deepStrictEqual(validateSVG(svg(clipDef + '<polyline points="10,10 10,10" stroke="#000" stroke-linecap="square" clip-path="url(#c)"/>'), 'cpdot.svg'), [],
        '長度 0 的方頭 polyline 的 clip-path 不警告');
    assert.strictEqual(validateSVG(svg(clipDef + '<line x1="10" y1="10" x2="10" y2="10" stroke="#000" stroke-linecap="round" marker-end="url(#m)" clip-path="url(#c)"/>'), 'cmdot.svg')
        .filter(w => w.includes('clip-path')).length, 1, '有 marker 的不會換成圓點，clip-path 仍要警告');
    assert.strictEqual(validateSVG(svg(clipDef + '<line x1="10%" y1="5" x2="10" y2="5" stroke="#000" stroke-linecap="round" clip-path="url(#c)"/>'), 'cudot.svg')
        .filter(w => w.includes('clip-path')).length, 1, '單位不同（10% 與 10）不算同一點');
    const clipGroup = validateSVG(svg(clipDef + '<g clip-path="url(#c)"><image href="a.png"/><text>名字</text></g>'), 'cgt.svg');
    assert.ok(clipGroup.length === 1 && clipGroup[0].includes('群組裡的 <text>'), `群組裡的文字裁切應警告：${clipGroup}`);
    assert.deepStrictEqual(validateSVG(svg(clipDef + '<g clip-path="url(#c)"/><g><rect/></g>'), 'cself.svg'), [], '自我結束的 <g clip-path/> 不應牽連後面的圖形');
    const nested = validateSVG(svg(clipDef + '<g clip-path="url(#c)"><g><image href="a.png"/></g><text>名字</text></g><rect/>'), 'cnest.svg');
    assert.ok(nested.length === 1 && nested[0].includes('群組裡的 <text>') && !nested[0].includes('<rect>'), `巢狀群組應找到對應的結尾：${nested}`);
    assert.throws(() => validateSVG(svg('<cursor/><switch/>'), 'u.svg'), /<cursor>、<switch>（不支援的標籤/);
    assert.deepStrictEqual(validateSVG(svg('<symbol id="s" viewBox="0 0 24 24"><path d="M0 0h24"/></symbol><use href="#s" width="48" height="48"/>'), 'use.svg'), [], '<use>、<symbol> 應允許');
    assert.deepStrictEqual(validateSVG(svg('<marker id="m"><path d="M0 0 L10 5 L0 10z"/></marker><line marker-end="url(#m)"/>'), 'm.svg'), [], '<marker> 應允許');
    const arrow = orient => `<marker id="a.1" ${orient} markerWidth="6" markerHeight="6"><path d="M0 0 L10 5 L0 10z"/></marker>`;
    const inward = validateSVG(svg(arrow('orient="auto"') + '<line marker-start="url(#a.1)" marker-end="url(#a.1)"/>'), 'in.svg');
    assert.ok(inward.length === 1 && inward[0].includes('#a.1') && inward[0].includes('auto-start-reverse'), `起點箭頭朝內應警告：${inward}`);
    assert.strictEqual(validateSVG(svg(arrow('') + '<path style="marker-start: url(\'#a.1\')"/>'), 'none.svg').length, 1, '沒寫 orient（固定角度）的起點箭頭也應警告');
    assert.deepStrictEqual(validateSVG(svg(arrow('orient="auto-start-reverse"') + '<line marker-start="url(#a.1)"/>'), 'rev.svg'), [], 'auto-start-reverse 不應警告');
    assert.deepStrictEqual(validateSVG(svg(arrow('orient="auto"') + '<line marker-end="url(#a.1)"/>'), 'end.svg'), [], '只用在終點不應警告');
    assert.deepStrictEqual(validateSVG(svg('<marker id="dot" orient="auto"><circle cx="5" cy="5" r="4"/></marker><line marker-start="url(#dot)"/>'), 'dot.svg'), [], '圓點朝哪邊都一樣，不應警告');
    assert.deepStrictEqual(validateSVG(svg('<sodipodi:namedview/><rect/>'), 'ns.svg'), [], '命名空間標籤應略過');
    assert.deepStrictEqual(validateSVG(svg('<linearGradient gradientUnits="userSpaceOnUse" gradientTransform="rotate(45)"/><path stroke="url(#g)"/>'), 'w.svg'), [],
        '線性漸層的 gradientTransform、userSpaceOnUse 與描邊漸層都已支援，不應警告');
    assert.deepStrictEqual(validateSVG(svg('<radialGradient gradientTransform="scale(2)"/><line stroke-dasharray="4 2" stroke-dashoffset="4"/>'), 'w.svg'), [],
        '放射漸層的 gradientTransform 與 stroke-dashoffset 都已支援，不應警告');
    assert.deepStrictEqual(validateSVG(svg('<a href="https://example.com"><rect/></a>'), 'a.svg'), [], '<a> 連結已支援，不應報錯或警告');
    assert.deepStrictEqual(validateSVG(svg('<polyline marker-mid="url(#m)"/>'), 'w.svg'), [], 'marker-mid 已支援，不應警告');
    assert.strictEqual(validateSVG(svg('<line stroke-dasharray="4 2" stroke-dashoffset="25%"/>'), 'p.svg').length, 1, '百分比的 dashoffset 仍應警告');
    assert.deepStrictEqual(validateSVG(svg('<rect style="filter: drop-shadow(0 4px 8px rgba(0,0,0,.2))"/>'), 'w.svg'), [], 'CSS drop-shadow 已支援，不應警告');
    assert.ok(validateSVG(svg('<circle style="filter: blur(40px)"/>'), 'b.svg').some(w => w.includes('blur()')), 'CSS 模糊應警告');
    assert.ok(validateSVG(svg('<rect style="filter: drop-shadow(0 1px 2px #000) drop-shadow(0 8px 16px #000)"/>'), 'd.svg').some(w => w.includes('只會保留第一個')),
        '串好幾個 CSS drop-shadow 應警告');
    assert.ok(validateSVG(svg('<rect style="mix-blend-mode: multiply"/>'), 'm.svg').some(w => w.includes('mix-blend-mode')), '混合模式應警告');
    const layeredShadow = '<filter id="s"><feDropShadow dy="2"/><feDropShadow dy="8" stdDeviation="12"/></filter><rect filter="url(#s)"/>';
    assert.ok(validateSVG(svg(layeredShadow), 's.svg').some(w => w.includes('只能放一個 <feDropShadow>')), '一個 filter 放兩個 feDropShadow 應警告');
    const remoteWarn = validateSVG(svg('<image href="https://example.com/a.jpg" width="10" height="10"/><image xlink:href="../user_images/b.jpg"/>'), 'r.svg');
    assert.ok(remoteWarn.length === 1 && remoteWarn[0].includes('https://example.com/a.jpg') && remoteWarn[0].includes('user_images'), `網址圖片應提醒先存進 user_images：${remoteWarn}`);
    console.log('✓ SVG 安全子集白名單偵測通過');

    console.log('🎉 所有 XML 驗證器單元測試順利通過！');
}

runTests();
