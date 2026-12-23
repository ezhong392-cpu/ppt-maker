const { escapeXml } = require('./package_parts');
const { extractSpTreeObjects, detectXmlObjectKind } = require('./special_objects');
const presetCatalog = require('./animation_presets.json');

const triggers = { click: 'clickEffect', withPrevious: 'withEffect', afterPrevious: 'afterEffect' };
const paragraphEffects = ['appear', 'disappear', 'fadeIn', 'fadeOut', 'floatIn', 'wipeIn'];
const specialEffectAliases = {
    inkReplay: 'entr.63',
    inkRewind: 'exit.63',
    mediaPlay: 'mediacall.1',
    mediaPause: 'mediacall.2',
    mediaStop: 'mediacall.3'
};
const effects = [
    ...paragraphEffects,
    'wipeOut', 'flyIn', 'flyOut', 'spin', 'growShrink', 'motionPath', 'preset',
    ...Object.keys(specialEffectAliases)
];
const presetKeyPattern = /^(entr|emph|exit|path|mediacall)\.\d+$/;
const flyDirections = {
    top: 1, right: 2, bottom: 4, left: 8,
    topRight: 3, bottomRight: 6, topLeft: 9, bottomLeft: 12
};
const wipeFilters = { top: 'up', right: 'right', bottom: 'down', left: 'left' };
// 各效果可用的方向：擦去是「從哪一邊開始畫」，浮現是「從哪一邊浮上來」
const directionsByEffect = {
    flyIn: Object.keys(flyDirections), flyOut: Object.keys(flyDirections),
    wipeIn: Object.keys(wipeFilters), wipeOut: Object.keys(wipeFilters),
    floatIn: ['bottom', 'top']
};
// 緩動 → 時間節點的 accel／decel。等速移動看起來像機器，會移動的效果預設都有起步與收尾。
const easings = {
    linear: '', in: ' accel="100000"', out: ' decel="100000"', inOut: ' accel="50000" decel="50000"'
};
const defaultEasing = {
    flyIn: 'out', flyOut: 'in', floatIn: 'out', wipeIn: 'inOut', wipeOut: 'inOut',
    motionPath: 'inOut', growShrink: 'inOut', spin: 'linear'
};
const FLOAT_DISTANCE = 0.04; // 浮現的位移，佔投影片高度的比例
const isTime = value => Number.isInteger(value) && value >= 0 && value <= 2147483647;
const isCoordinate = value => Number.isFinite(value) && Math.abs(value) <= 10;
const isPoint = value => Array.isArray(value) && value.length === 2 && value.every(isCoordinate);

function lookupPreset(key) {
    if (Object.hasOwn(presetCatalog.presets, key)) return presetCatalog.presets[key];
    if (presetCatalog.specialPresets && Object.hasOwn(presetCatalog.specialPresets, key)) {
        return presetCatalog.specialPresets[key];
    }
    return null;
}

function requiredKindForAnimation(item) {
    const key = item.effect === 'preset' ? item.preset : specialEffectAliases[item.effect];
    if (!key) return null;
    const def = lookupPreset(key);
    if (!def) return null;
    return ['model3d', 'ink', 'media'].includes(def.targetKind) ? def.targetKind : null;
}

function assertCompatibleTargetKind(requiredKind, actualKind, target, label, effectName) {
    if (!requiredKind) return;
    if (requiredKind === 'model3d' && actualKind !== 'model3d') {
        throw new Error(`${label} 預設 ${effectName} 含有 3D 專用行為，僅適用原生 3D 模型（data-pptx-native="model3d"），不可套用於 ${target}。`);
    }
    if (requiredKind === 'ink' && actualKind !== 'ink') {
        throw new Error(`${label} 墨跡效果 ${effectName} 僅適用原生墨跡物件（data-pptx-native="ink"），不可套用於 ${target}。`);
    }
    if (requiredKind === 'media' && actualKind !== 'audio' && actualKind !== 'video') {
        throw new Error(`${label} 媒體控制 ${effectName} 僅適用原生音訊或影片物件（data-pptx-native="audio" 或 "video"），不可套用於 ${target}。`);
    }
}

function validPath(item) {
    if ('points' in item) {
        return !('segments' in item) && Array.isArray(item.points) && item.points.length > 0 &&
            item.points.every(isPoint);
    }
    return Array.isArray(item.segments) && item.segments.length > 0 &&
        item.segments.every(segment => Array.isArray(segment) &&
            ((segment[0] === 'L' && segment.length === 3) || (segment[0] === 'C' && segment.length === 7)) &&
            segment.slice(1).every(isCoordinate));
}

// target 可寫成陣列：第一個沿用 start，其餘跟著一起播，每個再多等 staggerMs。
function expandTargets(entries, label, fail) {
    return entries.flatMap((item, i) => {
        if (!item || typeof item !== 'object' || !Array.isArray(item.target)) {
            if (item && typeof item === 'object' && 'staggerMs' in item) fail(label + '[' + i + '] staggerMs 只能搭配 target 陣列。');
            return [item];
        }
        const { target: targets, staggerMs = 0, ...rest } = item;
        if (!targets.length || new Set(targets).size !== targets.length || !isTime(staggerMs) ||
            ('delayMs' in rest && !isTime(rest.delayMs)) || rest.byParagraph) {
            fail(label + '[' + i + '] target 陣列設定無效：物件不可重複、staggerMs 須為 0 以上的整數毫秒，且不可搭配 byParagraph。');
        }
        return targets.map((target, n) => {
            const delayMs = (rest.delayMs ?? 0) + n * staggerMs;
            const next = { ...rest, target };
            if (delayMs) next.delayMs = delayMs;
            if (n && !rest.trigger) next.start = 'withPrevious';
            return next;
        });
    });
}

// from: "previous" 接在同一物件上一段路徑的終點繼續走，否則 PowerPoint 會先跳回原位；
// from: [x, y] 從指定位置出發，終點寫 [0, 0] 就是走到設計稿上的位置。
function linkPaths(animations, label, fail) {
    const ends = new Map();
    return animations.map((item, i) => {
        if (item.effect !== 'motionPath' || item.trigger) return item;
        const from = item.from === 'previous' ? ends.get(item.target) : item.from;
        if (item.from && !from) fail(label + '[' + i + '] ' + item.target + ' 前面沒有 motionPath，不能用 from: "previous"。');
        ends.set(item.target, (item.segments ?? item.points).at(-1).slice(-2));
        return from ? { ...item, from } : item;
    });
}

function readMotion(spec, order, fail) {
    const pages = new Map();
    for (const key of ['animations', 'transitions']) {
        if (!(key in spec)) continue;
        const entries = spec[key];
        if (!entries || typeof entries !== 'object' || Array.isArray(entries)) fail(key + ' 須為頁面對應表。');
        for (const [stem, value] of Object.entries(entries)) {
            const label = key + '.' + stem;
            if (!order.has(stem)) fail(label + ' 找不到投影片。');
            const page = pages.get(stem) || {};
            pages.set(stem, page);
            const check = (obj, keys) => {
                if (!obj || typeof obj !== 'object' || Array.isArray(obj) ||
                    Object.keys(obj).some(k => !keys.includes(k))) fail(label + ' 欄位無效。');
            };
            if (key === 'transitions') {
                check(value, ['type', 'direction', 'speed', 'advanceMs', 'onClick']);
                if (!['fade', 'push', 'wipe', 'morph'].includes(value.type) ||
                    ('direction' in value && (!['push', 'wipe'].includes(value.type) || !['l', 'r', 'u', 'd'].includes(value.direction))) ||
                    ('speed' in value && !['slow', 'med', 'fast'].includes(value.speed)) ||
                    ('advanceMs' in value && !isTime(value.advanceMs)) ||
                    ('onClick' in value && typeof value.onClick !== 'boolean') ||
                    (value.onClick === false && value.advanceMs === undefined)) fail(label + ' 轉場設定無效。');
                page.transition = value;
            } else {
                if (!Array.isArray(value)) fail(label + ' 須為依播放順序排列的動畫陣列。');
                page.animations = linkPaths(expandTargets(value, label, fail).map((item, i) => {
                    check(item, ['target', 'effect', 'preset', 'start', 'durationMs', 'degrees', 'points', 'segments',
                        'direction', 'scalePercent', 'byParagraph', 'trigger', 'delayMs', 'easing', 'from']);
                    if (('degrees' in item && (item.effect !== 'spin' || !Number.isFinite(item.degrees) || Math.abs(item.degrees) > 3600)) ||
                        (item.effect === 'motionPath' ? !validPath(item) : 'points' in item || 'segments' in item) ||
                        ('direction' in item && !directionsByEffect[item.effect]?.includes(item.direction)) ||
                        ('easing' in item && (!Object.hasOwn(defaultEasing, item.effect) || typeof item.easing !== 'string' ||
                            !Object.hasOwn(easings, item.easing))) ||
                        ('from' in item && (item.effect !== 'motionPath' || !(item.from === 'previous' ? !item.trigger : isPoint(item.from)))) ||
                        ('scalePercent' in item && (item.effect !== 'growShrink' ||
                            !Number.isFinite(item.scalePercent) || item.scalePercent < 1 || item.scalePercent > 1000)) ||
                        ('preset' in item && item.effect !== 'preset') ||
                        ('trigger' in item && (typeof item.trigger !== 'string' || !item.trigger.trim() || (item.start && item.start !== 'click'))) ||
                        ('byParagraph' in item && (item.byParagraph !== true || !paragraphEffects.includes(item.effect) || item.trigger)))
                        fail(label + '[' + i + '] 效果參數無效。');
                    if (typeof item.target !== 'string' || !item.target.trim() || !effects.includes(item.effect) ||
                        ('start' in item && !Object.hasOwn(triggers, item.start)) ||
                        ('delayMs' in item && !isTime(item.delayMs)) ||
                        ('durationMs' in item && (!isTime(item.durationMs) || item.durationMs < 1)))
                        fail(label + '[' + i + '] 動畫設定無效。');
                    if (item.effect === 'preset') {
                        if (typeof item.preset !== 'string' || !presetKeyPattern.test(item.preset)) {
                            fail(label + '[' + i + '] 效果參數無效：preset 須為 entr/emph/exit/path/mediacall.<presetID>。');
                        }
                        const presetDef = lookupPreset(item.preset);
                        if (!presetDef) {
                            fail(label + '[' + i + '] 找不到支援的原生動畫預設 ' + item.preset + '。');
                        }
                        const defaultDur = item.preset === 'mediacall.1' ? null : presetDef.defaultDurationMs;
                        return { start: 'click', durationMs: defaultDur, ...item };
                    }
                    if (Object.hasOwn(specialEffectAliases, item.effect)) {
                        const presetKey = specialEffectAliases[item.effect];
                        const presetDef = lookupPreset(presetKey);
                        if (!presetDef) {
                            fail(label + '[' + i + '] 缺少專用原生預設模板 ' + presetKey + '。');
                        }
                        const defaultDur = presetKey === 'mediacall.1' ? null : presetDef.defaultDurationMs;
                        return { start: 'click', durationMs: defaultDur, ...item };
                    }
                    const durationMs = { appear: 1, disappear: 1, growShrink: 2000, floatIn: 600 }[item.effect] ?? 500;
                    return { start: 'click', durationMs, ...item };
                }), label, fail);
            }
        }
    }
    return pages;
}

const condition = delay => '<p:stCondLst><p:cond delay="' + delay + '"/></p:stCondLst>';
const par = (attrs, start, children) => '<p:par><p:cTn ' + attrs + '>' + start +
    '<p:childTnLst>' + children + '</p:childTnLst></p:cTn></p:par>';

function inspectSlideObjects(xml) {
    const names = new Map();
    const kinds = new Map();
    const mediaList = [];
    for (const item of extractSpTreeObjects(xml)) {
        const kind = detectXmlObjectKind(item.xml);
        const idNamePairs = new Map();
        for (const [tag] of item.xml.matchAll(/<(?:p|p14):cNvPr\b[^>]*>/g)) {
            const name = /\bname="([^"]*)"/.exec(tag)?.[1];
            const id = /\bid="(\d+)"/.exec(tag)?.[1];
            if (!id) continue;
            if (!idNamePairs.has(id)) idNamePairs.set(id, name);
            if (!kinds.has(id) || kind !== 'general') kinds.set(id, kind);
        }
        // 對單一物件（含 <mc:AlternateContent> 的 Choice/Fallback 共用同一 id）只登記一次
        for (const [id, name] of idNamePairs) {
            if (name !== undefined) {
                const existing = names.get(name);
                if (existing === undefined) names.set(name, id);
                else if (existing !== id) names.set(name, null);
            }
            if (kind === 'audio' || kind === 'video') {
                mediaList.push({ id, name: name || '', kind });
            }
        }
    }
    return { names, kinds, mediaList };
}

function timingXml(animations = [], xml, label, mediaMeta = new Map()) {
    const { names, kinds, mediaList } = inspectSlideObjects(xml);
    if (!animations.length && !mediaList.length) return '';

    let nextId = 3;
    const attrs = () => 'id="' + nextId++ + '"';
    const builds = new Map();

    const resolveMediaInfo = (id, targetName) => {
        if (mediaMeta) {
            if (mediaMeta.has(targetName)) return mediaMeta.get(targetName);
            for (const entry of mediaMeta.values()) {
                if (entry.spid === id) return entry;
            }
        }
        return null;
    };

    function effectXml({ effect, preset: presetKey, target, start, durationMs, degrees = 360, points, segments, from = [0, 0],
        direction = effect.startsWith('wipe') ? 'left' : 'bottom', scalePercent = 150, delayMs = 0,
        easing = defaultEasing[effect] ?? 'linear', paragraph, group }) {
        const ease = easings[easing];
        const id = names.get(escapeXml(target));
        if (!id) throw new Error(label + ' 找不到唯一的 PPTX 物件 ' + target);
        const actualKind = kinds.get(id) || 'general';

        const effectivePresetKey = effect === 'preset' ? presetKey : specialEffectAliases[effect];
        if (effectivePresetKey) {
            const presetDef = lookupPreset(effectivePresetKey);
            if (!presetDef) throw new Error(label + ' 找不到支援的原生動畫預設 ' + effectivePresetKey);
            assertCompatibleTargetKind(
                ['model3d', 'ink', 'media'].includes(presetDef.targetKind) ? presetDef.targetKind : null,
                actualKind, target, label, effect === 'preset' ? presetKey : effect
            );
            let resolvedDur = durationMs;
            if (effectivePresetKey === 'mediacall.1' && (resolvedDur === null || resolvedDur === undefined)) {
                resolvedDur = resolveMediaInfo(id, target)?.durationMs || presetDef.defaultDurationMs || 12000;
            }
            return presetXml(presetDef, id, start, resolvedDur, attrs, delayMs);
        }

        const range = paragraph === undefined ? '/>' : '><p:txEl><p:pRg st="' + paragraph + '" end="' + paragraph + '"/></p:txEl></p:spTgt>';
        const dest = '<p:tgtEl><p:spTgt spid="' + id + '"' + range + '</p:tgtEl>';
        if (effect === 'growShrink') {
            const preset = attrs() + ' presetID="6" presetClass="emph" presetSubtype="0" fill="hold" nodeType="' + triggers[start] + '"';
            const amount = Math.round(scalePercent * 1000);
            const behavior = '<p:cBhvr><p:cTn ' + attrs() + ' dur="' + durationMs + '"' + ease + ' fill="hold"/>' + dest + '</p:cBhvr>';
            return par(preset, condition(delayMs), '<p:animScale>' + behavior + '<p:by x="' + amount + '" y="' + amount + '"/></p:animScale>');
        }
        if (effect === 'spin' || effect === 'motionPath') {
            const spin = effect === 'spin';
            const tag = spin ? 'animRot' : 'animMotion';
            const params = spin ? 'by="' + Math.round(degrees * 60000) + '"' :
                'origin="layout" pathEditMode="relative" path="M ' + from.join(' ') + ' ' +
                (segments ?? points.map(point => ['L', ...point])).map(segment => segment.join(' ')).join(' ') + ' E"';
            const preset = attrs() + ' presetID="' + (spin ? '8' : '0') + '" presetClass="' + (spin ? 'emph' : 'path') +
                '" presetSubtype="0" fill="hold" nodeType="' + triggers[start] + '"';
            const behavior = '<p:cBhvr><p:cTn ' + attrs() + ' dur="' + durationMs + '"' + ease + ' fill="hold"/>' + dest + '<p:attrNameLst>' +
                (spin ? '<p:attrName>r</p:attrName>' : '<p:attrName>ppt_x</p:attrName><p:attrName>ppt_y</p:attrName>') + '</p:attrNameLst></p:cBhvr>';
            return par(preset, condition(delayMs), '<p:' + tag + ' ' + params + '>' + behavior + '</p:' + tag + '>');
        }
        const fade = effect.startsWith('fade');
        const fly = effect === 'flyIn' || effect === 'flyOut';
        const wipe = effect === 'wipeIn' || effect === 'wipeOut';
        const float = effect === 'floatIn';
        const exit = effect.endsWith('Out') || effect === 'disappear';
        const subtype = fly || wipe ? flyDirections[direction] : 0;
        const presetID = fly ? 2 : wipe ? 22 : float ? (direction === 'top' ? 47 : 42) : fade ? 10 : 1;
        const preset = attrs() + ' presetID="' + presetID + '" presetClass="' + (exit ? 'exit' : 'entr') +
            '" presetSubtype="' + subtype + '" fill="hold" ' + (paragraph === undefined ? '' : 'grpId="' + group + '" ') + 'nodeType="' + triggers[start] + '"';
        const delay = exit || effect === 'appear' ? durationMs - 1 : 0;
        const visibility = '<p:set><p:cBhvr><p:cTn ' + attrs() + ' dur="1" fill="hold">' + condition(delay) +
            '</p:cTn>' + dest + '<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst>' +
            '</p:cBhvr><p:to><p:strVal val="' + (exit ? 'hidden' : 'visible') + '"/></p:to></p:set>';
        const filter = wipe ? 'wipe(' + wipeFilters[direction] + ')' : fade || float ? 'fade' : '';
        const animation = (fly ? flyXml(subtype, exit, durationMs, dest, attrs, ease) : '') +
            (filter ? '<p:animEffect transition="' + (exit ? 'out' : 'in') + '" filter="' + filter + '"><p:cBhvr><p:cTn ' +
            attrs() + ' dur="' + durationMs + '"' + ease + '/>' + dest + '</p:cBhvr></p:animEffect>' : '') +
            (float ? shiftXml('ppt_y', '#ppt_y' + (direction === 'top' ? '-' : '+') + FLOAT_DISTANCE, '#ppt_y',
                durationMs, dest, attrs, ease + ' fill="hold"') : '');
        return par(preset, condition(delayMs), exit ? animation + visibility : visibility + animation);
    }

    const clicks = [];
    const interactive = new Map();
    const main = animations.flatMap((item, group) => {
        if (item.trigger) {
            const id = names.get(escapeXml(item.trigger));
            if (!id) throw new Error(label + ' 找不到唯一觸發物件 ' + item.trigger);
            if (!interactive.has(id)) interactive.set(id, []);
            interactive.get(id).push(item);
            return [];
        }
        if (!item.byParagraph) return [item];
        const id = names.get(escapeXml(item.target));
        const shape = Array.from(xml.matchAll(/<p:sp\b[^]*?<\/p:sp>/g), m => m[0]).find(s => s.includes('cNvPr id="' + id + '"'));
        const paragraphs = shape?.match(/<a:p(?=[\s>])/g);
        if (!paragraphs?.length) throw new Error(label + ' 找不到文字段落 ' + item.target);
        builds.set(group, '<p:bldP spid="' + id + '" grpId="' + group + '" build="p"/>');
        return paragraphs.map((_, paragraph) => ({ ...item, group, paragraph, start: paragraph ? 'click' : item.start }));
    });

    for (const item of main) {
        if (!clicks.length || item.start === 'click') clicks.push({ wait: item.start === 'click' ? 'indefinite' : 0, stages: [] });
        const stages = clicks.at(-1).stages;
        if (!stages.length || item.start === 'afterPrevious') {
            const prev = stages.at(-1);
            stages.push({ offset: prev ? prev.offset + prev.duration : 0, duration: 0, items: [] });
        }
        const stage = stages.at(-1);
        stage.items.push(item);
        const effDur = item.durationMs ?? resolveMediaInfo(names.get(escapeXml(item.target)), item.target)?.durationMs ?? 0;
        stage.duration = Math.max(stage.duration, (item.delayMs ?? 0) + effDur);
    }

    const groups = clicks.map(({ wait, stages }) => par(attrs() + ' fill="hold"', condition(wait),
        stages.map(s => par(attrs() + ' fill="hold"', condition(s.offset), s.items.map(effectXml).join(''))).join(''))).join('');
    const navigation = ['Prev', 'Next'].map(evt => '<p:' + evt.toLowerCase() + 'CondLst><p:cond evt="on' + evt +
        '" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:' + evt.toLowerCase() + 'CondLst>').join('');
    const seq = '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>' +
        groups + '</p:childTnLst></p:cTn>' + navigation + '</p:seq>';

    const buildInteractiveSeq = (triggerId, innerEffects) => {
        const click = '<p:cond evt="onClick" delay="0"><p:tgtEl><p:spTgt spid="' + triggerId + '"/></p:tgtEl></p:cond>';
        const body = par(attrs() + ' fill="hold"', condition(0), par(attrs() + ' fill="hold"', condition(0), innerEffects));
        return '<p:seq concurrent="1" nextAc="seek"><p:cTn ' + attrs() + ' restart="whenNotActive" fill="hold" evtFilter="cancelBubble" nodeType="interactiveSeq">' +
            '<p:stCondLst>' + click + '</p:stCondLst><p:endSync evt="end" delay="0"><p:rtn val="all"/></p:endSync><p:childTnLst>' + body +
            '</p:childTnLst></p:cTn><p:nextCondLst>' + click + '</p:nextCondLst></p:seq>';
    };

    // 為頁面上每個原生音訊／影片建立對應的 <p:audio> / <p:video> 媒體節點；
    // 若使用者未另設「點媒體本身」的互動觸發，一併補齊 PowerPoint 原生點按媒體播放／暫停互動序列。
    const mediaNodes = mediaList.map(media => {
        const info = resolveMediaInfo(media.id, media.name);
        const vol = info?.volume ?? 80000;
        const dur = info?.durationMs ?? 12000;
        let selfSeq = '';
        if (!interactive.has(media.id)) {
            const defaultPreset = lookupPreset(media.kind === 'audio' ? 'mediacall.1' : 'mediacall.2');
            const defaultDur = media.kind === 'audio' ? dur : 1;
            selfSeq = buildInteractiveSeq(media.id, presetXml(defaultPreset, media.id, 'click', defaultDur, attrs));
        }
        const mediaTag = media.kind === 'audio' ? 'p:audio' : 'p:video';
        const endCond = media.kind === 'audio'
            ? '<p:endCondLst><p:cond evt="onStopAudio" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:endCondLst>'
            : '';
        const node = `<${mediaTag}><p:cMediaNode vol="${vol}"><p:cTn ${attrs()} fill="hold" display="0">` +
            `<p:stCondLst><p:cond delay="indefinite"/></p:stCondLst>${endCond}</p:cTn>` +
            `<p:tgtEl><p:spTgt spid="${media.id}"/></p:tgtEl></p:cMediaNode></${mediaTag}>`;
        return selfSeq + node;
    }).join('');

    const extra = Array.from(interactive, ([id, items]) =>
        buildInteractiveSeq(id, items.map(effectXml).join(''))
    ).join('');

    return '<p:timing><p:tnLst>' +
        par('id="1" dur="indefinite" restart="never" nodeType="tmRoot"', '', (groups ? seq : '') + mediaNodes + extra) +
        '</p:tnLst>' +
        (builds.size ? '<p:bldLst>' + Array.from(builds.values()).join('') + '</p:bldLst>' : '') +
        '</p:timing>';
}

function rewritePresetTiming(presetDef, body, durationMs) {
    if (presetDef.durationMode === 'indefinite' || durationMs === null || durationMs === undefined ||
        durationMs === presetDef.defaultDurationMs) {
        return body;
    }
    const base = presetDef.defaultDurationMs;
    const scaleDur = value => Math.max(1, Math.round(value * durationMs / base));
    const scaleDelay = value => value === 0 ? 0 : Math.round(value * durationMs / base);

    return body.replace(/<p:(set|cmd|anim\w*)\b[\s\S]*?<\/p:\1>/g, block => {
        const isVisibilityToggle = block.startsWith('<p:set>') &&
            block.includes('<p:attrName>style.visibility</p:attrName>') &&
            /\bdur="1"/.test(block);
        if (isVisibilityToggle) {
            const moveToEnd = presetDef.presetClass === 'exit' ||
                (presetDef.durationMode === 'instant' && presetDef.preset === 'entr.1');
            return moveToEnd
                ? block.replace(/\bdelay="\d+"/, `delay="${Math.max(0, durationMs - 1)}"`)
                : block;
        }
        return block
            .replace(/\bdur="(\d+)"/g, (_, n) => `dur="${scaleDur(Number(n))}"`)
            .replace(/\bdelay="(\d+)"/g, (_, n) => `delay="${scaleDelay(Number(n))}"`);
    });
}

function presetXml(presetDef, id, start, durationMs, attrs, delayMs = 0) {
    const extraOuter = Object.entries(presetDef.outerAttrs || {})
        .map(([k, v]) => ` ${k}="${v}"`).join('');
    const header = attrs() +
        ' presetID="' + presetDef.presetID +
        '" presetClass="' + presetDef.presetClass +
        '" presetSubtype="' + presetDef.presetSubtype + '"' +
        extraOuter +
        ' nodeType="' + triggers[start] + '"';
    const timed = rewritePresetTiming(presetDef, presetDef.body, durationMs);
    const body = timed
        .replaceAll('{{SPID}}', () => id)
        .replaceAll('id="{{ID}}"', () => attrs());
    return '<p:par><p:cTn ' + header + '>' + condition(delayMs) + body + '</p:cTn></p:par>';
}

function shiftXml(axis, from, to, durationMs, dest, attrs, timing, additive = '') {
    const keyframe = (time, value) => '<p:tav tm="' + time + '"><p:val><p:strVal val="' +
        value + '"/></p:val></p:tav>';
    return '<p:anim calcmode="lin" valueType="num"><p:cBhvr' + additive + '><p:cTn ' + attrs() + ' dur="' + durationMs + '"' +
        timing + '/>' + dest + '<p:attrNameLst><p:attrName>' + axis + '</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst>' +
        keyframe(0, from) + keyframe(100000, to) + '</p:tavLst></p:anim>';
}

function flyXml(subtype, exit, durationMs, dest, attrs, ease) {
    // PowerPoint uses original shape values for entry (#ppt_*), and current values for exit.
    const prefix = exit ? '' : '#';
    const x = prefix + 'ppt_x';
    const y = prefix + 'ppt_y';
    const halfWidth = prefix + 'ppt_w/2';
    const halfHeight = prefix + 'ppt_h/2';
    const outsideX = subtype & flyDirections.left ? '0-' + halfWidth :
        subtype & flyDirections.right ? '1+' + halfWidth : x;
    const outsideY = subtype & flyDirections.top ? '0-' + halfHeight :
        subtype & flyDirections.bottom ? '1+' + halfHeight : y;
    return [['ppt_x', x, outsideX], ['ppt_y', y, outsideY]].map(([axis, inside, outside]) =>
        shiftXml(axis, exit ? inside : outside, exit ? outside : inside, durationMs, dest, attrs,
            ease + (exit ? '' : ' fill="hold"'), ' additive="base"')).join('');
}

function applyMotion(xml, page, label, mediaMeta = new Map()) {
    const hasAnimations = Boolean(page?.animations?.length);
    const hasMedia = mediaMeta?.size > 0 || /<a:(?:audioFile|videoFile)\b/.test(xml);
    if (!page && !hasMedia) return xml;
    let content = '';
    const t = page?.transition;
    if (t) {
        const direction = t.type === 'fade' ? '' : ' dir="' + (t.direction ?? 'l') + '"';
        content += '<p:transition spd="' + (t.speed ?? 'med') + '" advClick="' + (t.onClick === false ? 0 : 1) + '"' +
            (t.advanceMs === undefined ? '' : ' advTm="' + t.advanceMs + '"') + '><p:' + t.type + direction + '/></p:transition>';
        if (t.type === 'morph') {
            const fallback = content.replace(/<p:morph[^>]*\/>/, '<p:fade/>');
            content = '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159">' +
                fallback.replace('<p:fade/>', '<p159:morph option="byObject"/>') + '</mc:Choice><mc:Fallback>' + fallback + '</mc:Fallback></mc:AlternateContent>';
        }
    }
    if (hasAnimations || hasMedia) {
        content += timingXml(page?.animations || [], xml, label, mediaMeta);
    }
    if (!content) return xml;
    const end = /<\/p:cSld>\s*(?:<p:clrMapOvr\b[^>]*\/>|<p:clrMapOvr\b[^>]*>[^]*?<\/p:clrMapOvr>)?/;
    return xml.replace(end, match => match + content);
}

module.exports = {
    readMotion,
    applyMotion,
    defaultEasing,
    FLOAT_DISTANCE,
    presetCatalog,
    requiredKindForAnimation,
    assertCompatibleTargetKind
};
