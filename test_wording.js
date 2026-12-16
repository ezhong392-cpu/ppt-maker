/**
 * 文字 AI 味檢查的回歸測試（utils/lint/wording_linter.js）。
 * 前半段直接呼叫 lintWording，後半段用 --lint 走一次瀏覽器，確認 tspan 換行與結尾頁判斷。
 * 測試專案建立在系統暫存目錄，不會在 repo 內留下任何檔案。
 *
 * 使用方式: node test_wording.js
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { lintWording } = require('./utils/lint/wording_linter');
const Engine = require('./core/Engine');

// 一頁一段文字的簡報，回傳每頁的警告
const lint = (...pages) => lintWording(pages.map(p => ({
    texts: (Array.isArray(p) ? p : [p]).map(t => (typeof t === 'string' ? { text: t, fontSize: 36 } : t))
})));
const has = (warnings, ...keywords) => warnings.some(w => keywords.every(k => w.includes(k)));

function testUnit() {
    // 乾淨的繁體文字：沒有任何警告
    const clean = lint('中小企業市場三年成長兩倍', '我們只拿到 3% 的市占率', '下一步：12 月 20 日前決定是否試辦');
    assert.deepStrictEqual(clean, [[], [], []], `乾淨文字不應有警告：${JSON.stringify(clean)}`);

    // 流行語（中英文、英文詞形變化），每頁只合成一則
    const [buzz] = lint('打造全方位的一站式平台，為團隊賦能，Empowering teams to unlock value');
    assert.strictEqual(buzz.length, 1, `流行語應合成一則警告：${buzz}`);
    assert.ok(has(buzz, '打造', '全方位', '一站式', '賦能', 'empowering', 'unlock'), buzz[0]);
    assert.deepStrictEqual(lint('Unlocked potential')[0].length, 1, 'unlocked 應算流行語');
    assert.deepStrictEqual(lint('Elevator pitch')[0], [], 'elevator 不應算流行語');

    // 填充句
    assert.ok(has(lint('在這個快速變化的時代，讓我們一起前進')[0], '填充句', '在這個快速變化的時代', '讓我們'));

    // 對岸用語：繁體簡報才檢查；落地窗、演算法、交互作用不算
    assert.ok(has(lint('上傳視頻後提升質量')[0], '「視頻」→「影片」', '「質量」→「品質」'));
    assert.deepStrictEqual(lint('落地窗旁的演算法研究，分析交互作用')[0], [], '落地窗、演算法、交互作用不應被當成對岸用語');
    assert.ok(has(lint('新功能下個月落地')[0], '「落地」'), '業務用語的落地應警告');
    // 整份是簡體時，不檢查對岸用語與簡體字
    assert.deepStrictEqual(lint('这个视频的质量很好，我们会继续优化')[0], [], '簡體簡報不應警告對岸用語');
    // 繁體簡報混入簡體字
    assert.ok(has(lint('這是我們的產品', '这是新的功能')[1], '簡體字', '这'));

    // 半形標點：中文旁邊才算；英文句子、網址、版本號不算
    assert.ok(has(lint('營收成長,利潤下降')[0], '半形標點', '長,利'));
    assert.ok(has(lint('時間:下午兩點')[0], '半形標點'));
    assert.ok(has(lint('已經完成.')[0], '半形標點'));
    assert.deepStrictEqual(lint('Revenue grew, costs fell. 詳見 https://example.com/a?b=1 與 v2.0')[0], [], '英文標點、網址、版本號不應警告');

    // emoji：© 與箭頭這類文字符號不算
    assert.ok(has(lint('🚀 快速成長')[0], 'emoji', '🚀'));
    assert.deepStrictEqual(lint('© 2026 → 下一步')[0], [], '© 與箭頭不應算 emoji');

    // 破折號：一頁一次可以，兩次以上警告
    assert.deepStrictEqual(lint('成本——不是重點')[0], []);
    assert.ok(has(lint('成本——不是重點——速度才是')[0], '2 個破折號'));

    // 對比句：整份一次不警告，兩次以上警告每個出現的頁面
    assert.deepStrictEqual(lint('這不是工具，而是方法', '其他內容'), [[], []]);
    const contrast = lint('這不是工具，而是方法', '中間頁', '不僅省時間，更省成本');
    assert.ok(has(contrast[0], '對比句', '2 次') && has(contrast[2], '對比句'), JSON.stringify(contrast));
    assert.deepStrictEqual(contrast[1], []);

    // 中英文空格：兩種寫法都出現兩次以上，警告少數寫法的頁面
    const spacing = lint('使用 AI 寫簡報', '用 Gamma 做初稿', '再用Figma修圖');
    assert.ok(has(spacing[2], '空格不一致', '「再用Figma修圖」'), JSON.stringify(spacing));
    assert.deepStrictEqual([spacing[0], spacing[1]], [[], []]);

    // 結尾頁：最大字級只有致謝或提問才警告；字級小的「謝謝」不算
    const thanks = lint('內容', [{ text: '謝謝聆聽', fontSize: 140 }, { text: '歡迎提問與交流', fontSize: 36 }]);
    assert.ok(has(thanks[1], '結尾頁', '謝謝聆聽'), JSON.stringify(thanks));
    assert.ok(has(lint('Content', [{ text: 'Thank You!', fontSize: 96 }])[1], '結尾頁'));
    assert.ok(has(lint('Content', [{ text: 'Q&A', fontSize: 96 }])[1], '結尾頁'));
    assert.deepStrictEqual(lint('內容', [{ text: '先試辦一季，再決定是否全面導入', fontSize: 72 }, { text: '謝謝', fontSize: 24 }])[1], []);
    assert.deepStrictEqual(lint([{ text: '謝謝聆聽', fontSize: 140 }])[0], [], '只有一頁時不檢查結尾頁');
    assert.deepStrictEqual(lint('內容', [{ text: '三個月內把轉換率拉到 5%\n謝謝', fontSize: 80 }])[1], [], '主標題同時有結論時不警告');
    assert.ok(has(lint('內容', [{ text: '謝謝聆聽\nQ&A', fontSize: 80 }])[1], '結尾頁'), '每一行都是致謝或提問才警告');

    console.log('✓ 文字檢查規則');
}

async function testBrowser() {
    const SVG_HEAD = '<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">';
    const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-wording-'));
    fs.mkdirSync(path.join(projectPath, 'slides'), { recursive: true });
    // 第 1 頁：分成兩行的 tspan 不應被接成「…成長,」這類假的半形標點；同一行的 tspan 要接起來判斷
    fs.writeFileSync(path.join(projectPath, 'slides', 'slide_1.svg'), `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <text x="160" y="300" font-size="48" fill="#0F172A"><tspan x="160">營收成長</tspan><tspan x="160" dy="72">,Revenue grew</tspan></text>
  <text x="160" y="600" font-size="48" fill="#0F172A">為團隊<tspan font-weight="bold">賦</tspan>能，打<tspan dy="-12" font-size="40">造</tspan>品牌</text>
  <text x="160" y="900" font-size="48" fill="#0F172A" data-lint-ignore="">一站式平台</text>
</svg>`);
    fs.writeFileSync(path.join(projectPath, 'slides', 'slide_2.svg'), `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <text x="960" y="540" font-size="140" font-weight="bold" fill="#0F172A" text-anchor="middle">謝謝聆聽</text>
</svg>`);

    const results = await new Engine().lintProject(projectPath);
    const [first, second] = results.map(r => r.warnings);
    assert.ok(!has(first, '半形標點'), `換行的 tspan 不應接成同一行：${first}`);
    assert.ok(has(first, '流行語', '賦能'), `同一行的 tspan 應接起來：${first}`);
    assert.ok(has(first, '流行語', '打造'), `上標這類小幅 dy 的 tspan 應留在同一行：${first}`);
    assert.ok(!has(first, '一站式'), 'data-lint-ignore 的文字應略過');
    assert.ok(has(second, '結尾頁', '謝謝聆聽'), `結尾頁應警告：${second}`);
    fs.rmSync(projectPath, { recursive: true, force: true });
    console.log('✓ 文字檢查（瀏覽器）');
}

(async () => {
    testUnit();
    await testBrowser();
    console.log('🎉 文字檢查測試通過！');
})().catch(err => {
    console.error(err);
    process.exit(1);
});
