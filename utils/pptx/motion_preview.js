/**
 * 動畫檢查：讓 PowerPoint 真的播一遍，把有在動的片段剪成拼圖，給 AI 看動作對不對。
 * 影片與按鈕操作在 motion_preview.ps1；這裡準備檢查用的複本、挑時間點、組拼圖
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const JSZip = require('jszip');
const { applyMotion } = require('./slide_motion');
const { readBoxes, findCrossings, isEntrance } = require('./motion_crossings');

const TIMING = /<p:timing>[^]*<\/p:timing>/;
const MEDIA = /^media(Play|Pause|Stop)$/;
const isMedia = item => MEDIA.test(item.effect) || /^mediacall\./.test(item.preset || '');

const STEP = 0.1;           // 影片取樣間隔（秒）
const COLUMNS = 3, ROWS = 4;
const SHEET = COLUMNS * ROWS;

const lengthOf = items => Math.max(...items.map(item => (item.delayMs || 0) + (item.durationMs || 1000)));

/**
 * 影片錄不到「點某個物件才播」的動畫：改成排在最後、各自點一下播放。影音控制沒有畫面，拿掉。
 * early 是「還沒往下講就先按」的版本：按鈕的動畫從倒數第 tail 個開始、共 count 個，要搬到第一次點擊之前；
 * unseen 是其中對象還沒進場、實際上看不到的項目，ms 是播到按鈕動畫結束的時間
 */
function flattenTriggers(animations) {
    const main = animations.filter(item => !item.trigger);
    const groups = new Map();
    for (const { trigger, ...item } of animations.filter(entry => entry.trigger && !isMedia(entry))) {
        const items = groups.get(trigger) || [];
        items.push({ ...item, start: items.length ? 'withPrevious' : 'click' });
        groups.set(trigger, items);
    }
    const firstClick = main.findIndex(item => item.start === 'click');
    const opening = main.slice(0, firstClick < 0 ? main.length : firstClick);
    const openingMs = opening.reduce((total, item) => total + (item.delayMs || 0) + (item.durationMs || 1000), 0);
    let tail = [...groups.values()].flat().length;
    const early = [];
    for (const [trigger, items] of groups) {
        const revealed = main.some(item => item.target === trigger && isEntrance(item));
        // 按鈕自己有進場動畫時，出現之前按不到；沒有其他點擊時，早按晚按都一樣
        if (!revealed && firstClick >= 0) {
            const later = main.slice(firstClick).filter(isEntrance).map(item => item.target);
            const unseen = items.flatMap((item, i) => !isEntrance(item) && later.includes(item.target) ? [i] : []);
            early.push({ trigger, tail, count: items.length, unseen, ms: openingMs + lengthOf(items) });
        }
        tail -= items.length;
    }
    return { animations: [...main, ...[...groups.values()].flat()], early };
}

/** 用洋紅色的分隔頁把取樣切成一頁一頁 */
function splitPages(samples) {
    const pages = [];
    let current = null;
    for (const sample of samples) {
        if (sample.mark) current = null;
        else if (current) current.push(sample);
        else pages.push(current = [sample]);
    }
    return pages;
}

/**
 * 挑出要放進拼圖的時間點：動作前、動作中每隔一段、每段動作停下來的畫面。
 * 每格間隔 0.7 秒以內放得下就用一張（留一格放完稿），放不下才用兩張
 */
function pickTimes(samples, few = SHEET - 1, many = SHEET * 2 - 1) {
    const moves = [];
    samples.forEach((sample, i) => {
        if (!i || !sample.changed) return;
        const last = moves.at(-1);
        if (last && i - last.to <= 3) last.to = i;
        else moves.push({ from: i, to: i });
    });
    if (!moves.length) return { times: [samples.at(-1).t], moves: 0, every: 0 };
    const pick = stride => {
        const picked = [Math.max(0, moves[0].from - 2)];
        for (const { from, to } of moves) {
            for (let i = from + stride - 1; i < to; i += stride) picked.push(i);
            picked.push(to + 1);
        }
        // 收尾的淡出變化很小，偵測不到；最後一格直接拍這頁結束前的畫面
        picked[picked.length - 1] = samples.length - 1;
        return picked;
    };
    let stride = 3;
    while (stride <= 7 && pick(stride).length > few) stride++;
    if (stride > 7) for (stride = 6; stride < samples.length && pick(stride).length > many; stride++);
    return { times: pick(stride).slice(-many).map(i => samples[i].t), moves: moves.length, every: stride * STEP };
}

// ─── 以下在瀏覽器裡執行 ─────────────────────────────────────────
async function scanVideo({ step }) {
    const video = document.createElement('video');
    video.muted = true;
    video.src = URL.createObjectURL(await (await fetch('/reel.mp4')).blob());
    await new Promise((ok, fail) => { video.onloadeddata = ok; video.onerror = () => fail(new Error('瀏覽器無法播放影片')); });
    window.seekTo = t => new Promise(ok => { video.onseeked = ok; video.currentTime = t; });
    window.reel = video;
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 180;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const samples = [], recent = [];
    for (let t = step / 2; t < video.duration; t += step) {
        const shown = new Promise(ok => video.requestVideoFrameCallback((_, frame) => ok(frame.mediaTime)));
        await window.seekTo(t);
        const at = await Promise.race([shown, new Promise(ok => setTimeout(ok, 60, t))]);
        ctx.drawImage(video, 0, 0, 320, 180);
        const { data } = ctx.getImageData(0, 0, 320, 180);
        const mark = [8100, 28900, 49700].every(p => data[p * 4] > 200 && data[p * 4 + 1] < 80 && data[p * 4 + 2] > 200);
        // 跟 0.2 秒前比：慢慢淡入的東西，相鄰兩格的差異太小看不出來
        const before = mark ? null : recent.at(-2) || recent.at(-1);
        let count = 0;
        if (before) {
            for (let i = 0; i < data.length; i += 4) {
                if (Math.abs(data[i] - before[i]) + Math.abs(data[i + 1] - before[i + 1]) + Math.abs(data[i + 2] - before[i + 2]) > 36) count++;
            }
        }
        // 拿到的畫格比要的早太多，代表瀏覽器漏掉中間的畫面
        samples.push({ t, mark, changed: count >= 8, lost: Math.abs(at - t) > 0.3 });
        if (mark) recent.length = 0; // 分隔頁不算動作
        else recent.push(data);
        if (recent.length > 2) recent.shift();
    }
    return samples;
}

async function drawSheet({ title, cells, columns }) {
    const W = 416, H = 234, GAP = 6, HEAD = 38, LABEL = 26;
    const rows = Math.ceil(cells.length / columns);
    const canvas = document.createElement('canvas');
    canvas.width = columns * W + (columns + 1) * GAP;
    canvas.height = HEAD + rows * (H + LABEL + GAP);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high'; // 縮小後小字才看得清楚
    ctx.fillStyle = '#1F2328'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 20px "Microsoft JhengHei", sans-serif'; ctx.fillText(title, GAP, 27);
    ctx.font = '18px "Microsoft JhengHei", sans-serif';
    let first = null;
    const changed = [];
    for (const [i, cell] of cells.entries()) {
        const x = GAP + (i % columns) * (W + GAP), y = HEAD + Math.floor(i / columns) * (H + LABEL + GAP);
        if (cell.t === undefined) {
            const image = new Image();
            image.src = '/' + cell.file;
            await image.decode();
            ctx.drawImage(image, x, y + LABEL, W, H);
        } else {
            await window.seekTo(cell.t);
            ctx.drawImage(window.reel, x, y + LABEL, W, H);
        }
        ctx.fillStyle = cell.color || '#C9D1D9'; ctx.fillText(cell.label, x + 2, y + 20);
        if (cell.compare) {
            const { data } = ctx.getImageData(x, y + LABEL, W, H);
            if (cell.compare === 'before') {
                first = data;
                changed.push(false);
            } else {
                let count = 0;
                for (let p = 0; p < data.length; p += 4) if (Math.abs(data[p] - first[p]) + Math.abs(data[p + 1] - first[p + 1]) + Math.abs(data[p + 2] - first[p + 2]) > 36) count++;
                if (count > 40) changed[changed.length - 1] = true;
            }
        }
    }
    return { png: canvas.toDataURL('image/png').split(',')[1], changed };
}
// ────────────────────────────────────────────────────────────

function explainFailure(stderr) {
    if (/CLSID/.test(stderr)) {
        return '這個環境不能啟動 PowerPoint：電腦沒有安裝，或 AI 工具的沙盒擋下了。' +
            '請使用者在自己的終端機執行同一個指令，跑完後再打開 outputs/audits/motion_slide_*.png 檢查；沒有 PowerPoint 就請使用者自己播一次';
    }
    return `PowerPoint 播放失敗：${stderr.trim().split(/\r?\n/)[0]}`;
}

function runPowerPoint(job, jobFile) {
    const { execFileSync } = require('child_process');
    fs.writeFileSync(jobFile, JSON.stringify(job), 'utf8');
    try {
        execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'motion_preview.ps1'), '-JobFile', jobFile],
            { stdio: ['ignore', 'pipe', 'pipe'], timeout: 20 * 60 * 1000 });
    } catch (error) {
        throw new Error(explainFailure(String(error.stderr || error.message)));
    }
    return JSON.parse(fs.readFileSync(job.report, 'utf8'));
}

/**
 * @param {string} pptxPath - 編譯好的 PPTX
 * @param {object} show - readShowConfig 的結果
 * @param {string} auditsDir - 輸出 motion_preview.mp4 與 motion_*.png 的資料夾
 * @returns {Promise<{video: string, sheets: string[], warnings: string[]}|null>} 沒有動畫時回傳 null
 */
async function previewMotion(pptxPath, show, auditsDir) {
    const pages = [], buttons = [], warnings = [];
    show?.stems.forEach((stem, index) => {
        const page = show.motion.get(stem);
        const animations = page?.animations || [];
        const morph = page?.transition?.type === 'morph' && index > 0;
        if (!animations.length && !morph) return;
        pages.push({ slide: index + 1, stem, morph, ...flattenTriggers(animations), hasTriggers: animations.some(item => item.trigger) });
        for (const trigger of new Set(animations.map(item => item.trigger).filter(Boolean))) {
            if (animations.some(item => item.trigger === trigger && !isMedia(item))) {
                const own = animations.filter(item => !item.trigger || item.trigger === trigger).map(item => item.target);
                const others = animations.filter(item => item.trigger && item.trigger !== trigger && isEntrance(item)).map(item => item.target);
                buttons.push({ slide: index + 1, trigger, hide: [...new Set(others)].filter(id => !own.includes(id)),
                    revealed: animations.some(item => !item.trigger && item.target === trigger && isEntrance(item)) });
            } else warnings.push(`第 ${index + 1} 頁的影音按鈕 ${trigger} 沒有畫面可以檢查，請在放映時自己點一次`);
        }
    });
    if (!pages.length) return null;

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-motion-'));
    const inTmp = name => path.join(tmp, name);
    let browser;
    try {
        // 三份複本：原樣播放、剪拼圖用、按鈕用。交付的檔案不開啟也不更動
        const zip = await JSZip.loadAsync(fs.readFileSync(pptxPath));
        fs.copyFileSync(pptxPath, inTmp('deck.pptx'));
        fs.copyFileSync(pptxPath, inTmp('buttons.pptx'));
        const [, slideWidth, slideHeight] = /<p:sldSz cx="(\d+)" cy="(\d+)"/.exec(await zip.file('ppt/presentation.xml').async('string'));
        for (const { slide, stem, animations, hasTriggers } of pages) {
            const part = `ppt/slides/slide${slide}.xml`;
            const xml = await zip.file(part).async('string');
            const boxes = readBoxes(xml, slideWidth, slideHeight);
            for (const { target, others } of findCrossings(animations, boxes)) {
                warnings.push(`第 ${slide} 頁的 ${target} 移動時會從 ${others.map(name => boxes.get(name).label).join('、')} 身上經過；不是故意的就換方向或換效果`);
            }
            if (!hasTriggers) continue;
            const timing = TIMING.exec(applyMotion(xml.replace(TIMING, ''), { animations }, stem))?.[0] || '';
            zip.file(part, xml.replace(TIMING, () => timing));
        }
        fs.writeFileSync(inTmp('reel.pptx'), await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));

        const report = runPowerPoint({
            deck: inTmp('deck.pptx'), video: inTmp('full.mp4'), reelDeck: inTmp('reel.pptx'), reel: inTmp('reel.mp4'),
            buttonDeck: inTmp('buttons.pptx'), dir: tmp, report: inTmp('report.json'),
            pages: pages.map(({ slide, morph, early }) => ({ slide, morph, early })), buttons
        }, inTmp('job.json'));
        if (report.buttonError) {
            warnings.push(/blank/.test(report.buttonError)
                ? '螢幕鎖定或關閉時 PowerPoint 不會畫出放映畫面，按鈕沒有實際按過。解鎖後再執行一次，或在放映時自己點一次'
                : `按鈕沒有實際按過（${report.buttonError}），請在放映時自己點一次`);
        }

        fs.mkdirSync(auditsDir, { recursive: true });
        clearMotionFiles(auditsDir);
        const video = path.join(auditsDir, 'motion_preview.mp4');
        fs.copyFileSync(inTmp('full.mp4'), video);

        const { chromium } = require('playwright');
        // 內建的 Chromium 讀 PowerPoint 匯出的影片會整段漏畫面，Windows 都有的 Edge 不會
        browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch());
        const tab = await browser.newPage();
        // 從同一個網址讀檔，畫到 canvas 後才讀得回像素
        await tab.route('http://motion.test/**', route => {
            const name = path.basename(new URL(route.request().url()).pathname);
            const file = [inTmp(name), path.join(auditsDir, name)].find(f => fs.existsSync(f));
            return name && file ? route.fulfill({ path: file }) : route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
        });
        await tab.goto('http://motion.test/');
        const clips = splitPages(await tab.evaluate(scanVideo, { step: STEP }));
        const expected = pages.reduce((total, page) => total + 1 + page.early.length, 0);
        if (clips.length !== expected) throw new Error(`影片切出 ${clips.length} 段，應有 ${expected} 段`);

        const sheets = [];
        const save = async (name, options) => {
            const { png, changed } = await tab.evaluate(drawSheet, { columns: COLUMNS, ...options });
            const file = path.join(auditsDir, name);
            fs.writeFileSync(file, Buffer.from(png, 'base64'));
            sheets.push(file);
            return changed;
        };
        const earlyCells = new Map();
        for (const { slide, animations, early } of pages) {
            const clip = clips.shift();
            const { times, moves, every } = pickTimes(clip);
            if (clip.some(sample => sample.lost)) warnings.push(`第 ${slide} 頁有一段畫面讀不出來，檢查圖不完整，請改看 motion_preview.mp4`);
            if (!moves && animations.length) warnings.push(`第 ${slide} 頁播放時畫面完全沒有變化，請檢查動畫目標`);
            const cells = times.map(t => ({ t, label: `${(t - clip[0].t).toFixed(1)} 秒` }));
            if (fs.existsSync(path.join(auditsDir, `slide_${slide}.png`))) cells.push({ file: `slide_${slide}.png`, label: '完稿（對照用）', color: '#F2CC60' });
            const total = Math.ceil(cells.length / SHEET);
            for (let n = 0; n < total; n++) {
                await save(`motion_slide_${slide}${total > 1 ? `_${n + 1}` : ''}.png`, {
                    title: `第 ${slide} 頁${total > 1 ? `（${n + 1}／${total}）` : ''}　` +
                        (moves ? `由左到右、由上到下，動作中每格約 ${every.toFixed(1)} 秒` : '播放時畫面沒有變化'),
                    cells: cells.slice(n * SHEET, (n + 1) * SHEET)
                });
            }
            for (const { trigger, ms } of early) {
                const pressed = clips.shift().filter((sample, i, all) => sample.t - all[0].t <= ms / 1000 + 0.1);
                earlyCells.set(`${slide}|${trigger}`, pickTimes(pressed, 6, 6).times.map((t, i) => i
                    ? { t, label: `${(t - pressed[0].t).toFixed(1)} 秒` } : { t, label: '還沒往下講就先按', color: '#F2CC60' }));
            }
        }

        for (const { slide, trigger, names } of [].concat(report.covers || [])) {
            const covering = [].concat(names || []).filter(Boolean);
            if (covering.length) warnings.push(`第 ${slide} 頁的按鈕 ${trigger} 上面疊著 ${covering.join('、')}，滑鼠可能點不到；把按鈕（或透明的點擊範圍）移到最上層`);
        }
        const numbers = new Map();
        for (const { slide, trigger } of buttons) {
            const n = (numbers.get(slide) || 0) + 1;
            numbers.set(slide, n);
            const runs = [].concat(report.buttons || []).filter(run => run.slide === slide && run.trigger === trigger);
            const when = run => run.click < run.clicks ? '按鈕一出現就按' : run.clicks ? '這頁播完後按' : '進頁後按';
            const cells = [...(earlyCells.get(`${slide}|${trigger}`) || []), ...runs.flatMap(run => run.shots.map(({ ms, file }) => ms < 0
                ? { file, label: `${when(run)}：按之前`, color: '#F2CC60', compare: 'before' }
                : { file, label: `按下後 ${(ms / 1000).toFixed(1)} 秒`, compare: 'after' }))];
            if (!cells.length) continue;
            const changed = await save(`motion_slide_${slide}_button_${n}.png`, { title: `第 ${slide} 頁　按鈕 ${trigger}`, cells });
            runs.forEach((run, r) => {
                if (run.advanced || !changed[r]) warnings.push(`第 ${slide} 頁的按鈕 ${trigger}（${when(run)}）${run.advanced ? '沒有作用，變成播下一步' : '按了畫面沒有變化'}`);
            });
        }
        return { video, sheets, warnings };
    } finally {
        if (browser) await browser.close();
        fs.rmSync(tmp, { recursive: true, force: true });
    }
}

/** 重新編譯或重新檢查時，清掉上一次的動畫檢查結果 */
function clearMotionFiles(auditsDir) {
    if (!fs.existsSync(auditsDir)) return;
    fs.readdirSync(auditsDir).filter(f => /^motion_(preview\.mp4|slide_\d+\w*\.png)$/.test(f)).forEach(f => fs.rmSync(path.join(auditsDir, f)));
}

module.exports = { previewMotion, clearMotionFiles, explainFailure, flattenTriggers, splitPages, pickTimes };
