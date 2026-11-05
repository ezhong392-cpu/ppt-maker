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
    assert.throws(() => validateSVG(svg('<filter id="f"><feGaussianBlur/></filter>'), 'f.svg'), /<filter>/);
    assert.throws(() => validateSVG(svg('<clipPath id="c"/>'), 'c.svg'), /<clipPath>/);
    assert.throws(() => validateSVG(svg('<use href="#a"/><marker id="m"/>'), 'u.svg'), /<use>、<marker>/);
    assert.deepStrictEqual(validateSVG(svg('<sodipodi:namedview/><rect/>'), 'ns.svg'), [], '命名空間標籤應略過');
    const warnings = validateSVG(svg('<linearGradient gradientTransform="rotate(45)"/><path stroke="url(#g)"/>'), 'w.svg');
    assert.strictEqual(warnings.length, 1, '應只回報 gradientTransform 警告（描邊漸層已支援）');
    console.log('✓ SVG 安全子集白名單偵測通過');

    console.log('🎉 所有 XML 驗證器單元測試順利通過！');
}

runTests();
