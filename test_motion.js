/**
 * 動畫檢查的回歸測試（utils/pptx/motion_preview.js、motion_crossings.js）。
 * 前半段測純函式；後半段有 PowerPoint 才跑，實際播放一份小簡報並按下按鈕。
 * 測試專案建立在系統暫存目錄，不會在 repo 內留下任何檔案。
 *
 * 使用方式: node test_motion.js
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { spawnSync } = require('child_process');
const { flattenTriggers, splitPages, pickTimes, clearMotionFiles, explainFailure } = require('./utils/pptx/motion_preview');
const { readBoxes, findCrossings } = require('./utils/pptx/motion_crossings');
const Engine = require('./core/Engine');

const item = (target, effect, extra = {}) => ({ target, effect, start: 'click', durationMs: 600, ...extra });

function testTriggers() {
    const { animations, early } = flattenTriggers([
        item('a', 'fadeIn', { start: 'afterPrevious' }), item('b', 'fadeIn'), item('btn-late', 'fadeIn', { start: 'afterPrevious' }),
        item('x', 'fadeIn', { trigger: 'btn' }), item('b', 'spin', { trigger: 'btn', delayMs: 300 }),
        item('y', 'fadeIn', { trigger: 'btn-late' }), item('snd', 'mediaPlay', { trigger: 'btn-play' })
    ]);
    assert.deepStrictEqual(animations.map(a => [a.target, a.start]),
        [['a', 'afterPrevious'], ['b', 'click'], ['btn-late', 'afterPrevious'], ['x', 'click'], ['b', 'withPrevious'], ['y', 'click']],
        '按鈕動畫應排到最後、各自點一下播放，影音控制拿掉');
    assert.ok(animations.every(a => !a.trigger));
    // btn-late 自己會進場，出現前按不到；b 這時還沒進場，對它旋轉看不到
    assert.deepStrictEqual(early, [{ trigger: 'btn', tail: 3, count: 2, unseen: [1], ms: 600 + 900 }]);
    assert.deepStrictEqual(flattenTriggers([item('x', 'fadeIn', { trigger: 'btn' })]).early, [], '頁面沒有其他點擊時，早按晚按一樣');
}

function testSampling() {
    const reel = 'M..M.C.'.split('').map((c, i) => ({ t: i, mark: c === 'M', changed: c === 'C' }));
    assert.deepStrictEqual(splitPages(reel).map(page => page.map(s => s.t)), [[1, 2], [4, 5, 6]]);

    const clip = pattern => pattern.split('').map((c, i) => ({ t: i / 10, changed: c === 'C' }));
    assert.deepStrictEqual(pickTimes(clip('......')), { times: [0.5], moves: 0, every: 0 });
    const short = pickTimes(clip('...CCCCCC.....CCC....'));
    assert.strictEqual(short.moves, 2);
    assert.deepStrictEqual(short.times, [0.1, 0.5, 0.9, 2], '動作前、動作中、每段停下來和這頁最後的畫面都要拍到');
    const medium = pickTimes(clip('.' + 'C'.repeat(65) + '...'));
    assert.ok(medium.times.length <= 11 && medium.every < 0.75, `差一兩格就塞得下時，不要多出一張：${medium.times.length}`);
    const long = pickTimes(clip('.' + 'C'.repeat(300) + '.'));
    assert.ok(long.times.length <= 23 && long.times.at(-1) >= 30, '再長也不超過兩張拼圖，而且要拍到結尾');
}

function testCrossings() {
    // 1920x1080 的座標：船停在兩個港口之間，標籤在港口上方
    const box = (x, y, w, h) => ({ x: x / 1920, y: y / 1080, w: w / 1920, h: h / 1080 });
    const boxes = new Map([
        ['ship', box(170, 560, 60, 20)], ['label', box(524, 510, 72, 36)], ['card', box(480, 480, 160, 90)], ['far', box(1500, 900, 100, 40)]
    ]);
    const sail = item('ship', 'motionPath', { points: [[360 / 1920, 0]], durationMs: 1000 });
    const label = direction => item('label', 'floatIn', { start: 'afterPrevious', ...(direction && { direction }) });
    boxes.delete('card');
    assert.deepStrictEqual(findCrossings([sail, label()], boxes), [{ target: 'label', others: ['ship'] }], '標籤由下往上浮，會穿過船身');
    assert.deepStrictEqual(findCrossings([sail, label('top')], boxes), [], '由上往下浮就不會');
    assert.deepStrictEqual(findCrossings([label(), sail], boxes), [], '船還沒開到時，標籤浮上來不會碰到');

    // 停下來時本來就疊著的不算；還沒出現的不算；路徑中途經過的要算
    const card = new Map([['card', box(400, 400, 400, 300)], ['title', box(430, 420, 200, 40)], ['late', box(430, 470, 200, 40)]]);
    assert.deepStrictEqual(findCrossings([item('title', 'floatIn'), item('late', 'fadeIn')], card), []);
    assert.deepStrictEqual(findCrossings([item('late', 'fadeIn'), item('title', 'floatIn')], card), [{ target: 'title', others: ['late'] }]);
    const post = new Map([['ship', box(100, 500, 60, 40)], ['post', box(600, 480, 20, 80)]]);
    const path = { segments: [['C', 0.1, 0, 0.4, 0, 0.5, 0]] };
    assert.deepStrictEqual(findCrossings([item('ship', 'motionPath', path)], post), [{ target: 'ship', others: ['post'] }]);
    assert.deepStrictEqual(findCrossings([item('ship', 'motionPath', { points: [[0, 0.3], [0.5, 0.3], [0.5, 0]] })], post), [], '繞過去就不算');
    assert.deepStrictEqual(findCrossings([item('ship', 'flyIn', { direction: 'right' })], post), [{ target: 'ship', others: ['post'] }]);

    // 文字框比字高：用字實際佔的高度算，沒命名的文字用內容當名稱
    const sp = (name, y, cy, body) => `<p:sp><p:nvSpPr><p:cNvPr id="2" name="${name}"/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="${y}"/><a:ext cx="100" cy="${cy}"/></a:xfrm>${body}</p:sp>`;
    const text = '<a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="none"/><a:p><a:r><a:rPr sz="1000"/><a:t>一二三四五六七八九十甲乙丙</a:t></a:r></a:p></p:txBody>';
    const read = readBoxes(`<p:spTree>${sp('ITEM_SLIDE_1_2', 0, 254000, text)}${sp('box', 0, 254000, '<a:solidFill/></p:spPr>')}</p:spTree>`, 1000, 1000000);
    assert.deepStrictEqual([read.get('ITEM_SLIDE_1_2').y, read.get('ITEM_SLIDE_1_2').h, read.get('ITEM_SLIDE_1_2').label], [0.0635, 0.127, '「一二三四五六七八九十甲乙…」']);
    assert.deepStrictEqual([read.get('box').h, read.get('box').label], [0.254, 'box']);
}

const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="#FFFFFF"/>${body}</svg>`;
function project(root, name, slides, show) {
    const dir = path.join(root, name);
    fs.mkdirSync(path.join(dir, 'slides'), { recursive: true });
    slides.forEach((body, i) => fs.writeFileSync(path.join(dir, 'slides', `slide_${i + 1}.svg`), svg(body)));
    if (show) fs.writeFileSync(path.join(dir, 'show.json'), JSON.stringify(show));
    return dir;
}

async function testEngine(root) {
    const blocked = 'New-Object : Retrieving the COM class factory for component with CLSID {91493441-5A91-11CF-8700-00AA0060263B} failed du\ne to the following error: 80070005';
    assert.match(explainFailure(blocked), /不能啟動 PowerPoint.*使用者在自己的終端機/, '沙盒擋下時要說清楚下一步');
    assert.strictEqual(explainFailure('slide show window not found\n    + CategoryInfo'), 'PowerPoint 播放失敗：slide show window not found');

    const plain = project(root, 'plain', ['<text x="100" y="200" font-size="60" fill="#111111">沒有動畫</text>']);
    assert.strictEqual(await new Engine().previewMotion(plain), null, '沒有動畫的簡報直接略過');

    const audits = path.join(root, 'audits');
    fs.mkdirSync(audits);
    const names = ['motion_preview.mp4', 'motion_slide_1.png', 'motion_slide_3_2.png', 'motion_slide_3_button_1.png', 'slide_1.png', 'motion_notes.txt'];
    names.forEach(name => fs.writeFileSync(path.join(audits, name), ''));
    clearMotionFiles(audits);
    assert.deepStrictEqual(fs.readdirSync(audits).sort(), ['motion_notes.txt', 'slide_1.png'], '只清掉自己產生的檔案');
}

const hasPowerPoint = () => process.platform === 'win32' &&
    spawnSync('reg', ['query', 'HKCR\\PowerPoint.Application\\CLSID'], { stdio: 'ignore' }).status === 0;

async function testPowerPoint(root) {
    const button = (id, x) => `<rect id="${id}" x="${x}" y="800" width="400" height="140" fill="#224466"/>`;
    const dir = project(root, 'deck', [
        '<text x="100" y="150" font-size="60" fill="#111111">封面沒有動畫</text>',
        button('btn', 200) + '<text id="cover" x="400" y="890" text-anchor="middle" font-size="60" fill="#FFFFFF">看答案</text>' +
            '<circle id="first" cx="400" cy="400" r="110" fill="#CC2222"/><circle id="answer" cx="900" cy="400" r="110" fill="#22AA22"/>',
        '<rect id="ghost" x="300" y="300" width="300" height="200" fill="#FFFFFF"/>'
    ], { animations: {
        slide_2: [{ target: 'first', effect: 'fadeIn' }, { target: 'answer', effect: 'fadeIn', trigger: 'btn' }],
        slide_3: [{ target: 'ghost', effect: 'fadeIn' }]
    } });
    const engine = new Engine();
    await assert.rejects(engine.previewMotion(dir), /--compile/, '還沒編譯時要說清楚');
    const pptx = await engine.compileProject(dir);
    const before = fs.readFileSync(pptx);
    const { sheets, warnings, video } = await engine.previewMotion(dir);
    assert.ok(fs.readFileSync(pptx).equals(before), '不能動到交付的檔案');
    assert.ok(fs.statSync(video).size > 10000);
    const has = (...words) => warnings.some(w => words.every(word => w.includes(word)));
    assert.ok(has('第 3 頁', '完全沒有變化'), `白底上的白色方塊看不出動畫：${warnings}`);
    assert.ok(has('按鈕 btn', '疊著 cover'), `按鈕被文字蓋住：${warnings}`);
    assert.ok(sheets.some(f => f.endsWith('motion_slide_2.png')) && !sheets.some(f => f.endsWith('motion_slide_1.png')), '只輸出有動畫的頁');
    assert.ok(sheets.some(f => f.endsWith('motion_slide_2_button_1.png')));
    if (has('螢幕鎖定')) console.log('⏭️ 螢幕鎖定中，略過實際按按鈕的部分');
    else assert.strictEqual(warnings.length, 2, `按得動的按鈕不應有警告：${warnings}`);

    const later = new Date(Date.now() + 60000);
    fs.utimesSync(path.join(dir, 'show.json'), later, later);
    await assert.rejects(engine.previewMotion(dir), /重新執行 --compile/, '設計稿改過就不能拿舊檔檢查');
}

(async () => {
    testTriggers();
    testSampling();
    testCrossings();
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-motion-test-'));
    try {
        await testEngine(root);
        if (hasPowerPoint()) await testPowerPoint(root);
        else console.log('⏭️ 沒有 PowerPoint，略過實際播放的部分');
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
    console.log('✅ 動畫檢查測試通過');
})().catch(error => {
    console.error('❌ 動畫檢查測試失敗:', error);
    process.exit(1);
});
