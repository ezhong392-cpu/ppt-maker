/**
 * 找出「移動途中從別人身上經過」的物件。
 * 浮現、飛入常在半秒內結束，會落在拼圖的兩格之間，所以用位置和時間表推算，不靠截圖。
 * 只看進場、離場、路徑這幾種引擎自己算位移的效果；原生 preset 的位移不在這裡處理
 */
const { extractSpTreeObjects } = require('./special_objects');
const { FLOAT_DISTANCE, defaultEasing } = require('./slide_motion');

const TICK = 20;          // 推算間隔（毫秒）
const VISIBLE = 0.2;      // 淡入到兩成以上才算看得見
const OVERLAP = 0.3;      // 寬和高都疊到較小一方的三成以上才算經過，擦邊不算
const EMU_PER_POINT = 12700;
const MOVING = ['floatIn', 'flyIn', 'flyOut', 'motionPath'];

/** 純文字框的上下都比字多一截，照字級與行距算出字實際佔的高度（框內文字垂直置中） */
function inkHeight(item) {
    if (!/<a:t>/.test(item) || !/<p:spPr>(?:(?!<\/p:spPr>)[^])*<a:noFill\/>/.test(item) || !/wrap="none"/.test(item)) return Infinity;
    const size = Math.max(...[...item.matchAll(/\bsz="(\d+)"/g)].map(m => +m[1])) / 100;
    const lineHeight = +(/<a:spcPts val="(\d+)"/.exec(item)?.[1] || 0) / 100 || size * 1.3;
    const lines = (item.match(/<a:p>|<a:br\b/g) || []).length;
    return ((lines - 1) * lineHeight + size) * EMU_PER_POINT;
}

/** 投影片上每個有名字的物件，座標換成佔投影片寬高的比例；label 給人看，沒命名的文字用內容代替 */
function readBoxes(xml, slideWidth, slideHeight) {
    const boxes = new Map();
    for (const { xml: item } of extractSpTreeObjects(xml)) {
        const name = /<(?:p|p14):cNvPr\b[^>]*?\bname="([^"]*)"/.exec(item)?.[1];
        const off = /<a:off x="(-?\d+)" y="(-?\d+)"\/>/.exec(item);
        const ext = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(item);
        if (!name || !off || !ext) continue;
        const height = Math.min(+ext[2], inkHeight(item));
        const text = [...item.matchAll(/<a:t>([^<]*)/g)].map(m => m[1]).join('');
        boxes.set(name, {
            x: off[1] / slideWidth, y: (+off[2] + (ext[2] - height) / 2) / slideHeight, w: ext[1] / slideWidth, h: height / slideHeight,
            label: !/^ITEM_/.test(name) ? name : text ? `「${text.slice(0, 12)}${text.length > 12 ? '…' : ''}」` : name
        });
    }
    return boxes;
}

/** 照引擎的規則把動畫排成絕對時間；每次點擊接在前一段播完之後 */
function schedule(animations) {
    let stage = 0, end = 0;
    return animations.map((item, i) => {
        if (!i || item.start !== 'withPrevious') stage = end;
        const begin = stage + (item.delayMs || 0);
        const finish = begin + (item.durationMs || 0);
        end = Math.max(end, finish);
        return { ...item, begin, finish };
    });
}

const ease = {
    linear: p => p, in: p => p * p, out: p => 1 - (1 - p) ** 2,
    inOut: p => p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2
};

function pathOffset({ from = [0, 0], points, segments }, p) {
    const dots = [from];
    for (const segment of segments || points.map(point => ['L', ...point])) {
        const [x0, y0] = dots.at(-1);
        if (segment[0] === 'L') { dots.push(segment.slice(1)); continue; }
        const [, x1, y1, x2, y2, x3, y3] = segment;
        for (let i = 1; i <= 16; i++) {
            const t = i / 16, u = 1 - t;
            dots.push([u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3, u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3]);
        }
    }
    const lengths = dots.slice(1).map(([x, y], i) => Math.hypot(x - dots[i][0], y - dots[i][1]));
    let left = p * lengths.reduce((a, b) => a + b, 0);
    for (const [i, length] of lengths.entries()) {
        if (left <= length && length) return dots[i].map((v, axis) => v + (dots[i + 1][axis] - v) * left / length);
        left -= length;
    }
    return dots.at(-1);
}

const isEntrance = item => /^entr\./.test(item.preset || '') ||
    ['appear', 'fadeIn', 'flyIn', 'floatIn', 'wipeIn', 'inkReplay'].includes(item.effect);
const isExit = item => /Out$/.test(item.effect) || item.effect === 'disappear' || /^exit\./.test(item.preset || '');

/** 某個時間點物件在哪裡、看不看得見 */
function placeAt(box, own, time) {
    let { x, y } = box;
    const first = own.find(item => isEntrance(item) || isExit(item));
    let seen = first && isEntrance(first) ? 0 : 1;
    for (const item of own) {
        if (time < item.begin) continue;
        const raw = item.finish > item.begin ? Math.min(1, (time - item.begin) / (item.finish - item.begin)) : 1;
        const p = ease[item.easing || defaultEasing[item.effect] || 'linear'](raw);
        if (isEntrance(item)) seen = ['flyIn', 'appear'].includes(item.effect) ? 1 : raw;
        if (isExit(item)) seen = item.effect === 'flyOut' && raw < 1 ? 1 : 1 - raw;
        if (item.effect === 'motionPath') {
            const [dx, dy] = pathOffset(item, p);
            x = box.x + dx; y = box.y + dy;
        } else if (item.effect === 'floatIn') y += (item.direction === 'top' ? -1 : 1) * FLOAT_DISTANCE * (1 - p);
        else if (item.effect === 'flyIn' || item.effect === 'flyOut') {
            const away = item.effect === 'flyIn' ? 1 - p : p, side = item.direction || 'bottom';
            if (/left/i.test(side)) x += (-box.w - box.x) * away;
            if (/right/i.test(side)) x += (1 - box.x) * away;
            if (/top/i.test(side)) y += (-box.h - box.y) * away;
            if (/bottom/i.test(side)) y += (1 - box.y) * away;
        }
    }
    return { x, y, w: box.w, h: box.h, seen };
}

const share = (a, b, axis, size) => {
    const overlap = Math.min(a[axis] + a[size], b[axis] + b[size]) - Math.max(a[axis], b[axis]);
    return overlap <= 0 ? -1 : overlap / Math.max(1e-6, Math.min(a[size], b[size]));
};
const overlaps = (a, b, least) => Math.min(share(a, b, 'x', 'w'), share(a, b, 'y', 'h')) >= least;

/**
 * 停下來時本來就疊在一起的（字在卡片上）不算，只回報路過的。
 * @returns {{target: string, others: string[]}[]}
 */
function findCrossings(animations, boxes) {
    const items = schedule(animations);
    const ownBy = new Map();
    for (const item of items) ownBy.set(item.target, [...(ownBy.get(item.target) || []), item]);
    const at = (name, time) => placeAt(boxes.get(name), ownBy.get(name) || [], time);
    const found = new Map();
    for (const item of items) {
        if (!MOVING.includes(item.effect) || !boxes.has(item.target)) continue;
        // 進場的起點本身就是路過的地方，路徑和離場的起點才是「原本停著的位置」
        const rests = isEntrance(item) ? [item.finish] : item.effect === 'flyOut' ? [item.begin] : [item.begin, item.finish];
        for (const other of boxes.keys()) {
            if (other === item.target || found.get(item.target)?.has(other) || found.get(other)?.has(item.target)) continue;
            if (rests.some(time => overlaps(at(item.target, time), at(other, time), 0))) continue;
            for (let time = item.begin; time < item.finish; time += TICK) {
                const a = at(item.target, time), b = at(other, time);
                if (a.seen < VISIBLE || b.seen < VISIBLE || !overlaps(a, b, OVERLAP)) continue;
                found.set(item.target, (found.get(item.target) || new Set()).add(other));
                break;
            }
        }
    }
    return [...found].map(([target, others]) => ({ target, others: [...others] }));
}

module.exports = { readBoxes, findCrossings, isEntrance };
