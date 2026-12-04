/**
 * 可重跑的 PowerPoint 原生動畫預設樣本抽取工具。
 *
 * 離線讀取 PowerPoint 產出的樣本 PPTX 與同名 JSON 清單，
 * 抽取每個預設的原生 OOXML 行為模板並正規化 placeholder（{{ID}}、{{SPID}}），
 * 分離 3D 專用預設，輸出可審查、可擴充的 utils/pptx/animation_presets.json。
 *
 * 用法：
 *   node utils/pptx/extract_animation_presets.js
 *   node utils/pptx/extract_animation_presets.js --pptx <path> --json <path> --out <path>
 */

const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('jszip');

const CLASS_ORDER = ['entr', 'emph', 'exit', 'path', 'mediacall'];

const MSO_EFFECT_CATALOG = {
    1: { msoName: 'msoAnimEffectAppear', label: 'Appear' },
    2: { msoName: 'msoAnimEffectFly', label: 'Fly' },
    3: { msoName: 'msoAnimEffectBlinds', label: 'Blinds' },
    4: { msoName: 'msoAnimEffectBox', label: 'Box' },
    5: { msoName: 'msoAnimEffectCheckerboard', label: 'Checkerboard' },
    6: { msoName: 'msoAnimEffectCircle', label: 'Circle' },
    7: { msoName: 'msoAnimEffectCrawl', label: 'Crawl' },
    8: { msoName: 'msoAnimEffectDiamond', label: 'Diamond' },
    9: { msoName: 'msoAnimEffectDissolve', label: 'Dissolve' },
    10: { msoName: 'msoAnimEffectFade', label: 'Fade' },
    11: { msoName: 'msoAnimEffectFlashOnce', label: 'Flash Once' },
    12: { msoName: 'msoAnimEffectPeek', label: 'Peek' },
    13: { msoName: 'msoAnimEffectPlus', label: 'Plus' },
    14: { msoName: 'msoAnimEffectRandomBars', label: 'Random Bars' },
    15: { msoName: 'msoAnimEffectSpiral', label: 'Spiral' },
    16: { msoName: 'msoAnimEffectSplit', label: 'Split' },
    17: { msoName: 'msoAnimEffectStretch', label: 'Stretch' },
    18: { msoName: 'msoAnimEffectStrips', label: 'Strips' },
    19: { msoName: 'msoAnimEffectSwivel', label: 'Swivel' },
    20: { msoName: 'msoAnimEffectWedge', label: 'Wedge' },
    21: { msoName: 'msoAnimEffectWheel', label: 'Wheel' },
    22: { msoName: 'msoAnimEffectWipe', label: 'Wipe' },
    23: { msoName: 'msoAnimEffectZoom', label: 'Zoom' },
    24: { msoName: 'msoAnimEffectRandomEffects', label: 'Random Effects' },
    25: { msoName: 'msoAnimEffectBoomerang', label: 'Boomerang' },
    26: { msoName: 'msoAnimEffectBounce', label: 'Bounce' },
    27: { msoName: 'msoAnimEffectColorReveal', label: 'Color Reveal' },
    28: { msoName: 'msoAnimEffectCredits', label: 'Credits' },
    29: { msoName: 'msoAnimEffectEaseIn', label: 'Ease In' },
    30: { msoName: 'msoAnimEffectFloat', label: 'Float' },
    31: { msoName: 'msoAnimEffectGrowAndTurn', label: 'Grow and Turn' },
    32: { msoName: 'msoAnimEffectLightSpeed', label: 'Light Speed' },
    33: { msoName: 'msoAnimEffectPinwheel', label: 'Pinwheel' },
    34: { msoName: 'msoAnimEffectRiseUp', label: 'Rise Up' },
    35: { msoName: 'msoAnimEffectSwish', label: 'Swish' },
    36: { msoName: 'msoAnimEffectThinLine', label: 'Thin Line' },
    37: { msoName: 'msoAnimEffectUnfold', label: 'Unfold' },
    38: { msoName: 'msoAnimEffectWhip', label: 'Whip' },
    39: { msoName: 'msoAnimEffectAscend', label: 'Ascend' },
    40: { msoName: 'msoAnimEffectCenterRevolve', label: 'Center Revolve' },
    41: { msoName: 'msoAnimEffectFadedSwivel', label: 'Faded Swivel' },
    42: { msoName: 'msoAnimEffectDescend', label: 'Descend' },
    43: { msoName: 'msoAnimEffectSling', label: 'Sling' },
    44: { msoName: 'msoAnimEffectSpinner', label: 'Spinner' },
    45: { msoName: 'msoAnimEffectStretchy', label: 'Stretchy' },
    46: { msoName: 'msoAnimEffectZip', label: 'Zip' },
    47: { msoName: 'msoAnimEffectArcUp', label: 'Arc Up' },
    48: { msoName: 'msoAnimEffectFadedZoom', label: 'Faded Zoom' },
    49: { msoName: 'msoAnimEffectGlide', label: 'Glide' },
    50: { msoName: 'msoAnimEffectExpand', label: 'Expand' },
    51: { msoName: 'msoAnimEffectFlip', label: 'Flip' },
    52: { msoName: 'msoAnimEffectShimmer', label: 'Shimmer' },
    53: { msoName: 'msoAnimEffectFold', label: 'Fold' },
    54: { msoName: 'msoAnimEffectChangeFillColor', label: 'Change Fill Color' },
    55: { msoName: 'msoAnimEffectChangeFont', label: 'Change Font' },
    56: { msoName: 'msoAnimEffectChangeFontColor', label: 'Change Font Color' },
    57: { msoName: 'msoAnimEffectChangeFontSize', label: 'Change Font Size' },
    58: { msoName: 'msoAnimEffectChangeFontStyle', label: 'Change Font Style' },
    59: { msoName: 'msoAnimEffectGrowShrink', label: 'Grow/Shrink' },
    60: { msoName: 'msoAnimEffectChangeLineColor', label: 'Change Line Color' },
    61: { msoName: 'msoAnimEffectSpin', label: 'Spin' },
    62: { msoName: 'msoAnimEffectTransparency', label: 'Transparency' },
    63: { msoName: 'msoAnimEffectBoldFlash', label: 'Bold Flash' },
    64: { msoName: 'msoAnimEffectBlast', label: 'Blast' },
    65: { msoName: 'msoAnimEffectBoldReveal', label: 'Bold Reveal' },
    66: { msoName: 'msoAnimEffectBrushOnColor', label: 'Brush On Color' },
    67: { msoName: 'msoAnimEffectBrushOnUnderline', label: 'Brush On Underline' },
    68: { msoName: 'msoAnimEffectColorBlend', label: 'Color Blend' },
    69: { msoName: 'msoAnimEffectColorWave', label: 'Color Wave' },
    70: { msoName: 'msoAnimEffectComplementaryColor', label: 'Complementary Color' },
    71: { msoName: 'msoAnimEffectComplementaryColor2', label: 'Complementary Color 2' },
    72: { msoName: 'msoAnimEffectContrastingColor', label: 'Contrasting Color' },
    73: { msoName: 'msoAnimEffectDarken', label: 'Darken' },
    74: { msoName: 'msoAnimEffectDesaturate', label: 'Desaturate' },
    75: { msoName: 'msoAnimEffectFlashBulb', label: 'Pulse' },
    76: { msoName: 'msoAnimEffectFlicker', label: 'Flicker' },
    77: { msoName: 'msoAnimEffectGrowWithColor', label: 'Grow With Color' },
    78: { msoName: 'msoAnimEffectLighten', label: 'Lighten' },
    79: { msoName: 'msoAnimEffectStyleEmphasis', label: 'Style Emphasis' },
    80: { msoName: 'msoAnimEffectTeeter', label: 'Teeter' },
    81: { msoName: 'msoAnimEffectVerticalGrow', label: 'Vertical Grow' },
    82: { msoName: 'msoAnimEffectWave', label: 'Wave' },
    83: { msoName: 'msoAnimEffectMediaPlay', label: 'Media Play' },
    84: { msoName: 'msoAnimEffectMediaPause', label: 'Media Pause' },
    85: { msoName: 'msoAnimEffectMediaStop', label: 'Media Stop' },
    86: { msoName: 'msoAnimEffectPathCircle', label: 'Path Circle' },
    87: { msoName: 'msoAnimEffectPathRightTriangle', label: 'Path Right Triangle' },
    88: { msoName: 'msoAnimEffectPathDiamond', label: 'Path Diamond' },
    89: { msoName: 'msoAnimEffectPathHexagon', label: 'Path Hexagon' },
    90: { msoName: 'msoAnimEffectPath5PointStar', label: 'Path 5-Point Star' },
    91: { msoName: 'msoAnimEffectPathCrescentMoon', label: 'Path Crescent Moon' },
    92: { msoName: 'msoAnimEffectPathSquare', label: 'Path Square' },
    93: { msoName: 'msoAnimEffectPathTrapezoid', label: 'Path Trapezoid' },
    94: { msoName: 'msoAnimEffectPathHeart', label: 'Path Heart' },
    95: { msoName: 'msoAnimEffectPathOctagon', label: 'Path Octagon' },
    96: { msoName: 'msoAnimEffectPath6PointStar', label: 'Path 6-Point Star' },
    97: { msoName: 'msoAnimEffectPathFootball', label: 'Path Football' },
    98: { msoName: 'msoAnimEffectPathEqualTriangle', label: 'Path Equal Triangle' },
    99: { msoName: 'msoAnimEffectPathParallelogram', label: 'Path Parallelogram' },
    100: { msoName: 'msoAnimEffectPathPentagon', label: 'Path Pentagon' },
    101: { msoName: 'msoAnimEffectPath4PointStar', label: 'Path 4-Point Star' },
    102: { msoName: 'msoAnimEffectPath8PointStar', label: 'Path 8-Point Star' },
    103: { msoName: 'msoAnimEffectPathTeardrop', label: 'Path Teardrop' },
    104: { msoName: 'msoAnimEffectPathPointyStar', label: 'Path Pointy Star' },
    105: { msoName: 'msoAnimEffectPathCurvedSquare', label: 'Path Curved Square' },
    106: { msoName: 'msoAnimEffectPathCurvedX', label: 'Path Curved X' },
    107: { msoName: 'msoAnimEffectPathVerticalFigure8', label: 'Path Vertical Figure 8' },
    108: { msoName: 'msoAnimEffectPathCurvyStar', label: 'Path Curvy Star' },
    109: { msoName: 'msoAnimEffectPathLoopdeLoop', label: 'Path Loop de Loop' },
    110: { msoName: 'msoAnimEffectPathBuzzsaw', label: 'Path Buzzsaw' },
    111: { msoName: 'msoAnimEffectPathHorizontalFigure8', label: 'Path Horizontal Figure 8' },
    112: { msoName: 'msoAnimEffectPathPeanut', label: 'Path Peanut' },
    113: { msoName: 'msoAnimEffectPathFigure8Four', label: 'Path Figure 8 Four' },
    114: { msoName: 'msoAnimEffectPathNeutron', label: 'Path Neutron' },
    115: { msoName: 'msoAnimEffectPathSwoosh', label: 'Path Swoosh' },
    116: { msoName: 'msoAnimEffectPathBean', label: 'Path Bean' },
    117: { msoName: 'msoAnimEffectPathPlus', label: 'Path Plus' },
    118: { msoName: 'msoAnimEffectPathInvertedTriangle', label: 'Path Inverted Triangle' },
    119: { msoName: 'msoAnimEffectPathInvertedSquare', label: 'Path Inverted Square' },
    120: { msoName: 'msoAnimEffectPathLeft', label: 'Path Left' },
    121: { msoName: 'msoAnimEffectPathTurnRight', label: 'Path Turn Right' },
    122: { msoName: 'msoAnimEffectPathArcDown', label: 'Path Arc Down' },
    123: { msoName: 'msoAnimEffectPathZigzag', label: 'Path Zigzag' },
    124: { msoName: 'msoAnimEffectPathSCurve2', label: 'Path S-Curve 2' },
    125: { msoName: 'msoAnimEffectPathSineWave', label: 'Path Sine Wave' },
    126: { msoName: 'msoAnimEffectPathBounceLeft', label: 'Path Bounce Left' },
    127: { msoName: 'msoAnimEffectPathDown', label: 'Path Down' },
    128: { msoName: 'msoAnimEffectPathTurnUp', label: 'Path Turn Up' },
    129: { msoName: 'msoAnimEffectPathArcUp', label: 'Path Arc Up' },
    130: { msoName: 'msoAnimEffectPathHeartbeat', label: 'Path Heartbeat' },
    131: { msoName: 'msoAnimEffectPathSpiralRight', label: 'Path Spiral Right' },
    132: { msoName: 'msoAnimEffectPathWave', label: 'Path Wave' },
    133: { msoName: 'msoAnimEffectPathCurvyLeft', label: 'Path Curvy Left' },
    134: { msoName: 'msoAnimEffectPathDiagonalDownRight', label: 'Path Diagonal Down Right' },
    135: { msoName: 'msoAnimEffectPathTurnDown', label: 'Path Turn Down' },
    136: { msoName: 'msoAnimEffectPathArcLeft', label: 'Path Arc Left' },
    137: { msoName: 'msoAnimEffectPathFunnel', label: 'Path Funnel' },
    138: { msoName: 'msoAnimEffectPathSpring', label: 'Path Spring' },
    139: { msoName: 'msoAnimEffectPathBounceRight', label: 'Path Bounce Right' },
    140: { msoName: 'msoAnimEffectPathSpiralLeft', label: 'Path Spiral Left' },
    141: { msoName: 'msoAnimEffectPathDiagonalUpRight', label: 'Path Diagonal Up Right' },
    142: { msoName: 'msoAnimEffectPathTurnUpRight', label: 'Path Turn Up Right' },
    143: { msoName: 'msoAnimEffectPathArcRight', label: 'Path Arc Right' },
    144: { msoName: 'msoAnimEffectPathSCurve1', label: 'Path S-Curve 1' },
    145: { msoName: 'msoAnimEffectPathDecayingWave', label: 'Path Decaying Wave' },
    146: { msoName: 'msoAnimEffectPathCurvyRight', label: 'Path Curvy Right' },
    147: { msoName: 'msoAnimEffectPathStairsDown', label: 'Path Stairs Down' },
    148: { msoName: 'msoAnimEffectPathUp', label: 'Path Up' },
    149: { msoName: 'msoAnimEffectPathRight', label: 'Path Right' },
    151: { msoName: 'msoAnimEffect3DArrive', label: '3D Arrive' },
    152: { msoName: 'msoAnimEffect3DTurntable', label: '3D Turntable' },
    153: { msoName: 'msoAnimEffect3DSwing', label: '3D Swing' },
    154: { msoName: 'msoAnimEffect3DJumpAndTurn', label: '3D Jump and Turn' }
};

const SPECIAL_EFFECT_META = {
    'entr.63': { msoId: null, msoName: null, label: 'Ink Replay', targetKind: 'ink' },
    'exit.63': { msoId: null, msoName: null, label: 'Ink Rewind', targetKind: 'ink' },
    'mediacall.1': { msoId: 83, msoName: 'msoAnimEffectMediaPlay', label: 'Media Play', targetKind: 'media' },
    'mediacall.2': { msoId: 84, msoName: 'msoAnimEffectMediaPause', label: 'Media Pause', targetKind: 'media' },
    'mediacall.3': { msoId: 85, msoName: 'msoAnimEffectMediaStop', label: 'Media Stop', targetKind: 'media' }
};

const TEXT_ONLY_ATTRS = new Set([
    'style.color',
    'style.fontFamily',
    'style.fontSize',
    'style.fontStyle',
    'style.fontWeight',
    'style.textDecorationUnderline'
]);
const FILL_ONLY_ATTRS = new Set(['fillcolor', 'fillColor', 'fill.type', 'fill.on']);
const STROKE_ONLY_ATTRS = new Set(['stroke.color', 'stroke.on']);

function extractEffectBlocks(timingXml) {
    const blocks = [];
    let pos = 0;
    while (true) {
        const idx = timingXml.indexOf('<p:par><p:cTn ', pos);
        if (idx === -1) break;
        const cTnEnd = timingXml.indexOf('>', idx + 7);
        const cTnTag = timingXml.slice(idx + 7, cTnEnd + 1);
        if (!cTnTag.includes('presetID=')) {
            pos = idx + 7;
            continue;
        }
        let depth = 0;
        let cur = idx;
        while (cur < timingXml.length) {
            const openPlain = timingXml.indexOf('<p:par>', cur);
            const openAttr = timingXml.indexOf('<p:par ', cur);
            const openPos = openPlain !== -1 && (openAttr === -1 || openPlain < openAttr) ? openPlain : openAttr;
            const closePos = timingXml.indexOf('</p:par>', cur);
            if (closePos === -1) throw new Error('無法配對 <p:par> 關閉標籤。');
            if (openPos !== -1 && openPos < closePos) {
                depth++;
                cur = openPos + 7;
            } else {
                depth--;
                cur = closePos + 8;
                if (depth === 0) break;
            }
        }
        blocks.push({ block: timingXml.slice(idx, cur), cTnTag });
        pos = cur;
    }
    return blocks;
}

function classifyTargetKind(attrNames, hasNonAttrBehavior) {
    if (attrNames.some(a => a.startsWith('3d.'))) return 'model3d';
    if (!attrNames.length || hasNonAttrBehavior) return 'any';
    if (attrNames.every(a => TEXT_ONLY_ATTRS.has(a))) return 'text';
    if (attrNames.every(a => FILL_ONLY_ATTRS.has(a))) return 'shapeFill';
    if (attrNames.every(a => STROKE_ONLY_ATTRS.has(a))) return 'shapeStroke';
    return 'any';
}

function resolveLabel(msoId, presetClass) {
    if (msoId === 1 && presetClass === 'exit') return 'Disappear';
    if (msoId === 151 && presetClass === 'exit') return '3D Leave';
    const entry = MSO_EFFECT_CATALOG[msoId];
    return entry ? entry.label : `Effect ${msoId}`;
}

function parseOuterAttrs(cTnTag) {
    const outer = {};
    for (const key of ['accel', 'decel', 'fill']) {
        const value = new RegExp(`\\b${key}="([^"]+)"`).exec(cTnTag)?.[1];
        if (value !== undefined) outer[key] = value;
    }
    return outer;
}

function normalizeBody(block, cTnTag, expectedSpid = null) {
    const prefix = '<p:par>' + cTnTag + '<p:stCondLst><p:cond delay="0"/></p:stCondLst>';
    const suffix = '</p:cTn></p:par>';
    if (!block.startsWith(prefix) || !block.endsWith(suffix)) {
        throw new Error(`預設 XML 結構超出預期外殼：${cTnTag}`);
    }
    const rawBody = block.slice(prefix.length, -suffix.length);
    if (/<p:par\b/.test(rawBody)) {
        throw new Error(`預設 XML 包含未預期巢狀 <p:par>：${cTnTag}`);
    }
    const spids = [...new Set([...rawBody.matchAll(/<p:spTgt\b[^>]*spid="(\d+)"/g)].map(m => Number(m[1])))];
    if (spids.length !== 1 || (expectedSpid !== null && spids[0] !== expectedSpid)) {
        throw new Error(`spid 與清單不符（預期 ${expectedSpid ?? '單一物件'}，實際 ${spids.join(',')}）：${cTnTag}`);
    }
    if (/\bgrpId=/.test(rawBody) || /\bnodeType=/.test(rawBody)) {
        throw new Error(`預設子節點含未預期 grpId 或 nodeType：${cTnTag}`);
    }
    const body = rawBody
        .replace(/<p:spTgt spid="\d+"\/>/g, '<p:spTgt spid="{{SPID}}"/>')
        .replace(/<p:cTn id="\d+"/g, '<p:cTn id="{{ID}}"');
    if (/\bspid="\d+"/.test(body) || /<p:cTn\b[^>]*\bid="\d+"/.test(body)) {
        throw new Error(`正規化後仍殘留硬編碼 id 或 spid：${cTnTag}`);
    }
    return body;
}

async function extractSpecialFromPptx(pptxPath, allowedKeys) {
    const zip = await JSZip.loadAsync(fs.readFileSync(pptxPath));
    const slideFiles = Object.keys(zip.files)
        .filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name))
        .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
    const found = new Map();
    for (const file of slideFiles) {
        const xml = await zip.file(file).async('string');
        const timing = xml.match(/<p:timing>[\s\S]*<\/p:timing>/)?.[0];
        if (!timing) continue;
        for (const { block, cTnTag } of extractEffectBlocks(timing)) {
            const presetClass = /\bpresetClass="([^"]+)"/.exec(cTnTag)?.[1];
            const presetID = Number(/\bpresetID="(\d+)"/.exec(cTnTag)?.[1]);
            const presetSubtype = Number(/\bpresetSubtype="(\d+)"/.exec(cTnTag)?.[1]);
            const key = `${presetClass}.${presetID}`;
            if (!allowedKeys.includes(key) || found.has(key)) continue;
            const body = normalizeBody(block, cTnTag, null);
            const durValues = [...body.matchAll(/\bdur="(\d+)"/g)].map(m => Number(m[1]));
            const nonOneDurs = durValues.filter(d => d > 1);
            const defaultDurationMs = nonOneDurs.length ? Math.max(...nonOneDurs) : (durValues[0] || 1);
            const durationMode = defaultDurationMs === 1 ? 'instant' : 'scaled';
            const meta = SPECIAL_EFFECT_META[key];
            found.set(key, {
                preset: key,
                presetClass,
                presetID,
                presetSubtype,
                msoId: meta.msoId,
                msoName: meta.msoName,
                label: meta.label,
                defaultDurationMs,
                durationMode,
                targetKind: meta.targetKind,
                iterate: null,
                outerAttrs: parseOuterAttrs(cTnTag),
                body
            });
        }
    }
    return found;
}

function sortEntries(entries) {
    return Object.fromEntries(
        entries.sort(([, a], [, b]) =>
            CLASS_ORDER.indexOf(a.presetClass) - CLASS_ORDER.indexOf(b.presetClass) ||
            a.presetID - b.presetID
        )
    );
}

async function extractAnimationPresets(pptxPath, inventoryJsonPath, extraOptions = {}) {
    const inventory = JSON.parse(fs.readFileSync(inventoryJsonPath, 'utf8'));
    const zip = await JSZip.loadAsync(fs.readFileSync(pptxPath));
    const slideFiles = Object.keys(zip.files)
        .filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name))
        .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

    const generalEntries = [];
    const excludedEntries = [];
    const specialEntries = [];
    const seen = new Set();

    for (const file of slideFiles) {
        const slideNum = Number(file.match(/slide(\d+)\.xml/)[1]);
        const xml = await zip.file(file).async('string');
        const timing = xml.match(/<p:timing>[\s\S]*<\/p:timing>/)?.[0];
        if (!timing) continue;
        const blocks = extractEffectBlocks(timing);
        const slideMeta = inventory.filter(entry => entry.slide === slideNum);
        if (blocks.length !== slideMeta.length) {
            throw new Error(`slide${slideNum} 樣本數量不符：XML=${blocks.length}, JSON=${slideMeta.length}`);
        }
        for (let i = 0; i < blocks.length; i++) {
            const { block, cTnTag } = blocks[i];
            const meta = slideMeta[i];
            const presetClass = /\bpresetClass="([^"]+)"/.exec(cTnTag)?.[1];
            const presetID = Number(/\bpresetID="(\d+)"/.exec(cTnTag)?.[1]);
            const presetSubtype = Number(/\bpresetSubtype="(\d+)"/.exec(cTnTag)?.[1]);
            const key = `${presetClass}.${presetID}`;
            if (!CLASS_ORDER.includes(presetClass) || !Number.isInteger(presetID) || !Number.isInteger(presetSubtype)) {
                throw new Error(`無法解析預設識別資訊：${cTnTag}`);
            }
            if (seen.has(key)) throw new Error(`樣本含重複預設鍵值：${key}`);
            seen.add(key);

            const attrNames = [...new Set([...block.matchAll(/<p:attrName>([^<]+)<\/p:attrName>/g)].map(m => m[1]))];
            const hasNonAttrBehavior = /<p:(?:animEffect|animScale|animMotion|animRot)\b/.test(block);
            const targetKind = classifyTargetKind(attrNames, hasNonAttrBehavior);
            const iterate = /<p:iterate\b[^>]*type="([^"]+)"/.exec(block)?.[1] || null;
            const msoInfo = MSO_EFFECT_CATALOG[meta.id] || { msoName: null, label: `Effect ${meta.id}` };
            const isIndefinite = meta.durationMs === 'Infinity' || /\bdur="indefinite"/.test(block);
            const defaultDurationMs = isIndefinite ? null : Math.round(Number(meta.durationMs));
            const durationMode = isIndefinite ? 'indefinite' : defaultDurationMs === 1 ? 'instant' : 'scaled';
            const body = normalizeBody(block, cTnTag, meta.shape);

            if (targetKind === 'model3d') {
                const entry3d = {
                    preset: key,
                    presetClass,
                    presetID,
                    presetSubtype,
                    msoId: meta.id,
                    msoName: msoInfo.msoName,
                    label: resolveLabel(meta.id, presetClass),
                    defaultDurationMs,
                    durationMode,
                    targetKind: 'model3d',
                    iterate,
                    outerAttrs: parseOuterAttrs(cTnTag),
                    attrs3d: attrNames.filter(a => a.startsWith('3d.')),
                    body
                };
                specialEntries.push([key, entry3d]);
                excludedEntries.push([key, {
                    preset: key,
                    presetClass,
                    presetID,
                    presetSubtype,
                    msoId: meta.id,
                    msoName: msoInfo.msoName,
                    label: resolveLabel(meta.id, presetClass),
                    defaultDurationMs,
                    targetKind: 'model3d',
                    reason: '使用 3d.* 行為屬性，僅適用原生 3D 模型，不可當作一般 SVG 物件效果。',
                    attrs3d: entry3d.attrs3d
                }]);
                continue;
            }

            generalEntries.push([key, {
                preset: key,
                presetClass,
                presetID,
                presetSubtype,
                msoId: meta.id,
                msoName: msoInfo.msoName,
                label: resolveLabel(meta.id, presetClass),
                defaultDurationMs,
                durationMode,
                targetKind,
                iterate,
                outerAttrs: parseOuterAttrs(cTnTag),
                body
            }]);
        }
    }

    if (extraOptions.inkPptx && fs.existsSync(extraOptions.inkPptx)) {
        const inkPresets = await extractSpecialFromPptx(extraOptions.inkPptx, ['entr.63', 'exit.63']);
        for (const [k, v] of inkPresets) specialEntries.push([k, v]);
    }
    if (extraOptions.specialPptx && fs.existsSync(extraOptions.specialPptx)) {
        const mediaPresets = await extractSpecialFromPptx(extraOptions.specialPptx, ['mediacall.1', 'mediacall.2', 'mediacall.3']);
        for (const [k, v] of mediaPresets) specialEntries.push([k, v]);
    }

    const presets = sortEntries(generalEntries);
    const excluded = sortEntries(excludedEntries);
    const specialPresets = sortEntries(specialEntries);
    const byClass = Object.fromEntries(['entr', 'emph', 'exit', 'path'].map(cls => [
        cls,
        Object.values(presets).filter(p => p.presetClass === cls).length
    ]));
    const targetKindCounts = {};
    for (const p of Object.values(presets)) {
        targetKindCounts[p.targetKind] = (targetKindCounts[p.targetKind] || 0) + 1;
    }
    const specialByTargetKind = {};
    for (const p of Object.values(specialPresets)) {
        specialByTargetKind[p.targetKind] = (specialByTargetKind[p.targetKind] || 0) + 1;
    }

    return {
        schemaVersion: 2,
        source: {
            pptx: path.basename(pptxPath),
            inventoryJson: path.basename(inventoryJsonPath),
            ...(extraOptions.specialPptx && fs.existsSync(extraOptions.specialPptx) ? { specialPptx: path.basename(extraOptions.specialPptx) } : {}),
            ...(extraOptions.inkPptx && fs.existsSync(extraOptions.inkPptx) ? { inkPptx: path.basename(extraOptions.inkPptx) } : {}),
            generator: 'utils/pptx/extract_animation_presets.js'
        },
        counts: {
            totalSampled: Object.keys(presets).length + Object.keys(specialPresets).length,
            general: Object.keys(presets).length,
            excluded3d: Object.keys(excluded).length,
            special: Object.keys(specialPresets).length,
            byClass,
            byTargetKind: targetKindCounts,
            specialByTargetKind,
            letterIterate: Object.values(presets).filter(p => p.iterate === 'lt').length,
            indefiniteDuration: Object.values(presets).filter(p => p.durationMode === 'indefinite').length
        },
        pendingSamples: [],
        excluded,
        specialPresets,
        presets
    };
}

function parseCliArgs(argv) {
    const repoRoot = path.resolve(__dirname, '..', '..');
    const options = {
        pptx: path.join(repoRoot, '.powerpoint-animation-inventory.pptx'),
        json: path.join(repoRoot, '.powerpoint-animation-inventory.json'),
        specialPptx: path.join(repoRoot, '.special-motion-reference', 'special-donors.pptx'),
        inkPptx: path.join(repoRoot, '.special-motion-reference', 'ink-donor.pptx'),
        out: path.join(__dirname, 'animation_presets.json')
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--pptx' && argv[i + 1]) options.pptx = path.resolve(argv[++i]);
        else if (arg === '--json' && argv[i + 1]) options.json = path.resolve(argv[++i]);
        else if (arg === '--special-pptx' && argv[i + 1]) options.specialPptx = path.resolve(argv[++i]);
        else if (arg === '--ink-pptx' && argv[i + 1]) options.inkPptx = path.resolve(argv[++i]);
        else if (arg === '--out' && argv[i + 1]) options.out = path.resolve(argv[++i]);
        else throw new Error(`未知參數：${arg}`);
    }
    return options;
}

async function main() {
    const options = parseCliArgs(process.argv.slice(2));
    const catalog = await extractAnimationPresets(options.pptx, options.json, {
        specialPptx: options.specialPptx,
        inkPptx: options.inkPptx
    });
    fs.writeFileSync(options.out, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
    console.log(`✓ 已抽取 ${catalog.counts.general} 個一般預設與 ${catalog.counts.special} 個專用預設 -> ${options.out}`);
    console.log('  一般分類數量:', JSON.stringify(catalog.counts.byClass));
    console.log('  專用目標數量:', JSON.stringify(catalog.counts.specialByTargetKind));
}

if (require.main === module) {
    main().catch(error => {
        console.error('❌ 抽取失敗:', error.message);
        process.exit(1);
    });
}

module.exports = { extractAnimationPresets, MSO_EFFECT_CATALOG };
