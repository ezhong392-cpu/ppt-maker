/**
 * 原生特殊物件引擎：支援原生 3D 模型（model3d）、墨跡（ink）、音訊（audio）、影片（video）。
 * 提供兩種建立方式：
 *   1. 直接由本機素材（.glb、InkML/strokes、.wav/.mp3/.m4a、.mp4/.mov/.wmv）產生原生 OOXML 結構與備援圖。
 *   2. 由本機既有 PPTX 匯入單一原生物件（fromPptx），完整保留其零件、備援圖、關聯與內容類型。
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { randomUUID } = require('node:crypto');
const JSZip = require('jszip');
const {
    REL_NS,
    escapeXml,
    resolveTarget,
    readRelationships,
    writeRelationships,
    addRelationship,
    addRelationshipWithType,
    openPackageTypes,
    createPartCopier
} = require('./package_parts');

const SPECIAL_NATIVE_TYPES = new Set(['model3d', 'ink', 'audio', 'video']);
const REL_MODEL3D = 'http://schemas.microsoft.com/office/2017/06/relationships/model3d';
const REL_MEDIA = 'http://schemas.microsoft.com/office/2007/relationships/media';
const REL_CUSTOM_XML = REL_NS + 'customXml';
const REL_AUDIO = REL_NS + 'audio';
const REL_VIDEO = REL_NS + 'video';
const REL_IMAGE = REL_NS + 'image';

const EMU_PER_INCH = 914400;
const EMU_PER_INK_UNIT = 360; // 1000 units/cm, 1 cm = 360000 EMU

const MEDIA_CONTENT_TYPES = {
    glb: 'model/gltf.binary',
    wav: 'audio/x-wav',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    wmv: 'video/x-ms-wmv',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg'
};

const ALLOWED_EXTS = {
    model3d: new Set(['glb']),
    audio: new Set(['wav', 'mp3', 'm4a']),
    video: new Set(['mp4', 'mov', 'wmv']),
    poster: new Set(['png', 'jpg', 'jpeg'])
};

function isObject(value) {
    return value && typeof value === 'object' && !Array.isArray(value);
}

function resolveProjectFile(filePath, projectPath, svgPath) {
    if (typeof filePath !== 'string' || !filePath.trim()) return null;
    if (path.isAbsolute(filePath)) return fs.existsSync(filePath) ? filePath : null;
    const candidates = [
        path.resolve(projectPath, filePath),
        path.resolve(path.dirname(svgPath), filePath)
    ];
    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) return candidate;
    }
    return null;
}

function parseSpecialNativeObject(slide, pres, element, dimensions, placeholderName, svgPath, projectPath) {
    const { sourceId, nativeType, metadata, origin, scale } = element;
    const location = `${svgPath} #${sourceId || '(缺少 id)'}`;
    const fail = message => { throw new Error(`${location}: ${message}`); };

    if (!sourceId || !sourceId.trim()) fail('原生特殊物件必須指定唯一的 SVG id。');
    if (!SPECIAL_NATIVE_TYPES.has(nativeType)) {
        fail(`不支援的原生特殊物件型別：${nativeType}`);
    }
    if (metadata.length !== 1) fail('每個原生物件必須有一個直接子元素 <metadata>。');

    let spec;
    try {
        spec = JSON.parse(metadata[0]);
    } catch (error) {
        fail(`<metadata> 必須包含有效的 JSON。 ${error.message}`);
    }
    if (!isObject(spec)) fail('<metadata> 的 JSON 必須是物件。');

    const { box } = spec;
    if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) {
        fail('box 必須是 [x, y, width, height]，寬高須大於零。');
    }
    const [left, top, width, height] = box;
    const { W_PX, H_PX, W_IN, H_IN } = dimensions;
    const xPx = origin.x + left * scale.x;
    const yPx = origin.y + top * scale.y;
    const wPx = width * scale.x;
    const hPx = height * scale.y;
    if (xPx < 0 || yPx < 0 || xPx + wPx > W_PX + 0.5 || yPx + hPx > H_PX + 0.5) {
        fail('box 必須位於投影片內。');
    }

    const xIn = xPx * W_IN / W_PX;
    const yIn = yPx * H_IN / H_PX;
    const wIn = Math.max(0.05, wPx * W_IN / W_PX);
    const hIn = Math.max(0.05, hPx * H_IN / H_PX);
    const emuBox = {
        x: Math.round(xIn * EMU_PER_INCH),
        y: Math.round(yIn * EMU_PER_INCH),
        cx: Math.max(1000, Math.round(wIn * EMU_PER_INCH)),
        cy: Math.max(1000, Math.round(hIn * EMU_PER_INCH))
    };

    const hasImport = Object.hasOwn(spec, 'fromPptx');
    const hasSrc = Object.hasOwn(spec, 'src');
    const hasStrokes = Object.hasOwn(spec, 'strokes');
    const hasInkml = Object.hasOwn(spec, 'inkml');

    const sourceCount = [hasImport, hasSrc, hasStrokes, hasInkml].filter(Boolean).length;
    if (sourceCount !== 1) {
        fail(`${nativeType} 必須擇一提供來源（fromPptx，或對應的 src／strokes／inkml）。`);
    }

    let resolved;
    if (hasImport) {
        const imp = spec.fromPptx;
        if (!isObject(imp) || typeof imp.path !== 'string' || !imp.path.trim()) {
            fail('fromPptx 須為物件並指定 path。');
        }
        const slideIndex = imp.slide ?? 1;
        if (!Number.isInteger(slideIndex) || slideIndex < 1) {
            fail('fromPptx.slide 須為正整數（從 1 起算）。');
        }
        if (imp.object !== undefined && (typeof imp.object !== 'string' || !imp.object.trim())) {
            fail('fromPptx.object 須為非空白字串。');
        }
        const resolvedPath = resolveProjectFile(imp.path, projectPath, svgPath);
        if (!resolvedPath) fail(`找不到匯入來源 PPTX：${imp.path}`);
        resolved = { mode: 'fromPptx', pptxPath: resolvedPath, slide: slideIndex, object: imp.object?.trim() || null };
    } else if (nativeType === 'ink') {
        if (hasSrc) fail('ink 請使用 strokes、inkml 或 fromPptx，不接受 src。');
        const posterPath = spec.poster ? resolveProjectFile(spec.poster, projectPath, svgPath) : null;
        if (spec.poster && !posterPath) fail(`找不到備援圖：${spec.poster}`);
        if (hasInkml) {
            const inkmlPath = resolveProjectFile(spec.inkml, projectPath, svgPath);
            if (!inkmlPath) fail(`找不到 InkML 檔案：${spec.inkml}`);
            resolved = { mode: 'inkml', inkmlPath, posterPath };
        } else {
            if (!Array.isArray(spec.strokes) || spec.strokes.length === 0) {
                fail('ink.strokes 須為至少包含一筆筆跡的陣列。');
            }
            const strokes = spec.strokes.map((stroke, i) => {
                if (!isObject(stroke) || !Array.isArray(stroke.points) || stroke.points.length < 2) {
                    fail(`ink.strokes[${i}] 須包含至少兩個座標點的 points 陣列。`);
                }
                const points = stroke.points.map((pt, j) => {
                    if (!Array.isArray(pt) || pt.length !== 2 || !pt.every(Number.isFinite)) {
                        fail(`ink.strokes[${i}].points[${j}] 須為 [x, y] 有限數值。`);
                    }
                    return pt;
                });
                const color = typeof stroke.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(stroke.color)
                    ? stroke.color.toUpperCase()
                    : '#004F8B';
                const widthMm = stroke.widthMm === undefined ? 1.2 : Number(stroke.widthMm);
                if (!Number.isFinite(widthMm) || widthMm <= 0 || widthMm > 20) {
                    fail(`ink.strokes[${i}].widthMm 須為 0 到 20 之間的數值。`);
                }
                return { color, widthMm, points };
            });
            resolved = { mode: 'strokes', strokes, posterPath };
        }
    } else {
        if (!hasSrc) fail(`${nativeType} 須指定 src 或 fromPptx。`);
        const srcPath = resolveProjectFile(spec.src, projectPath, svgPath);
        if (!srcPath) fail(`找不到素材檔案：${spec.src}`);
        const ext = path.extname(srcPath).slice(1).toLowerCase();
        if (!ALLOWED_EXTS[nativeType].has(ext)) {
            fail(`${nativeType} 不支援 .${ext}，支援格式：${[...ALLOWED_EXTS[nativeType]].join('、')}。`);
        }
        const posterPath = spec.poster ? resolveProjectFile(spec.poster, projectPath, svgPath) : null;
        if (spec.poster) {
            if (!posterPath) fail(`找不到備援圖：${spec.poster}`);
            const posterExt = path.extname(posterPath).slice(1).toLowerCase();
            if (!ALLOWED_EXTS.poster.has(posterExt)) fail(`備援圖僅支援 png/jpg/jpeg：${spec.poster}`);
        }
        resolved = { mode: 'asset', srcPath, ext, posterPath };
    }

    let volume = 80;
    if (spec.volume !== undefined) {
        if (!['audio', 'video'].includes(nativeType)) fail('volume 僅適用於 audio 或 video。');
        if (!Number.isFinite(spec.volume) || spec.volume < 0 || spec.volume > 100) {
            fail('volume 須為 0 至 100 的數值。');
        }
        volume = spec.volume;
    }

    let durationMs = null;
    if (spec.durationMs !== undefined) {
        if (!['audio', 'video'].includes(nativeType)) fail('durationMs 僅適用於 audio 或 video。');
        if (!Number.isInteger(spec.durationMs) || spec.durationMs < 1 || spec.durationMs > 2147483647) {
            fail('durationMs 須為正整數毫秒。');
        }
        durationMs = spec.durationMs;
    }

    // 在 PptxGenJS 放入透明佔位形狀以保留精準 Z-Order 圖層位置，後處理時整塊替換為真正原生物件
    slide.addShape(pres.ShapeType.rect, {
        x: xIn,
        y: yIn,
        w: wIn,
        h: hIn,
        fill: { type: 'none' },
        line: { type: 'none', width: 0 },
        objectName: placeholderName
    });

    return {
        placeholderName,
        sourceId,
        nativeType,
        emuBox,
        volume,
        durationMs,
        resolved,
        svgPath
    };
}

// ─── 最小合法 PNG 產生器（零外部依賴，供無 poster 時生成乾淨備援圖） ─────────
const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

function pngChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, pixels) {
    const stride = width * 4 + 1;
    const raw = Buffer.alloc(stride * height);
    for (let y = 0; y < height; y++) {
        raw[y * stride] = 0;
        pixels.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        pngChunk('IHDR', ihdr),
        pngChunk('IDAT', zlib.deflateSync(raw)),
        pngChunk('IEND', Buffer.alloc(0))
    ]);
}

function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16)
    ];
}

function buildFallbackPng(nativeType, extra = {}) {
    const width = 256;
    const height = nativeType === 'video' ? 144 : 256;
    const pixels = Buffer.alloc(width * height * 4);

    const setPixel = (x, y, r, g, b, a = 255) => {
        const ix = Math.round(x);
        const iy = Math.round(y);
        if (ix < 0 || ix >= width || iy < 0 || iy >= height) return;
        const idx = (iy * width + ix) * 4;
        pixels[idx] = r;
        pixels[idx + 1] = g;
        pixels[idx + 2] = b;
        pixels[idx + 3] = a;
    };

    const fillRect = (x0, y0, w, h, r, g, b, a = 255) => {
        for (let y = Math.max(0, y0); y < Math.min(height, y0 + h); y++) {
            for (let x = Math.max(0, x0); x < Math.min(width, x0 + w); x++) {
                setPixel(x, y, r, g, b, a);
            }
        }
    };

    const drawDisk = (cx, cy, radius, r, g, b, a = 255) => {
        const r2 = radius * radius;
        for (let dy = -Math.ceil(radius); dy <= Math.ceil(radius); dy++) {
            for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
                if (dx * dx + dy * dy <= r2) setPixel(cx + dx, cy + dy, r, g, b, a);
            }
        }
    };

    const drawLine = (x1, y1, x2, y2, radius, r, g, b) => {
        const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 1.5));
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            drawDisk(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, radius, r, g, b, 255);
        }
    };

    if (nativeType === 'ink' && Array.isArray(extra.strokes)) {
        for (const stroke of extra.strokes) {
            const [r, g, b] = hexToRgb(stroke.color || '#004F8B');
            const pts = normalizeStrokePoints(stroke.points);
            for (let i = 1; i < pts.length; i++) {
                drawLine(
                    20 + pts[i - 1][0] * (width - 40),
                    20 + pts[i - 1][1] * (height - 40),
                    20 + pts[i][0] * (width - 40),
                    20 + pts[i][1] * (height - 40),
                    Math.max(2, stroke.widthMm * 2),
                    r, g, b
                );
            }
        }
        return encodeRgbaPng(width, height, pixels);
    }

    if (nativeType === 'audio') {
        fillRect(0, 0, width, height, 240, 245, 248, 255);
        // 簡潔喇叭圖示
        fillRect(62, 102, 34, 52, 23, 54, 73, 255);
        for (let x = 96; x < 146; x++) {
            const spread = Math.round((x - 96) * 0.7);
            fillRect(x, 102 - spread, 1, 52 + spread * 2, 23, 54, 73, 255);
        }
        for (const radius of [36, 56]) {
            for (let deg = -42; deg <= 42; deg += 2) {
                const rad = deg * Math.PI / 180;
                drawDisk(146 + Math.cos(rad) * radius, 128 + Math.sin(rad) * radius, 3, 0, 126, 117, 255);
            }
        }
        return encodeRgbaPng(width, height, pixels);
    }

    if (nativeType === 'video') {
        fillRect(0, 0, width, height, 23, 54, 73, 255);
        fillRect(10, 10, width - 20, height - 20, 31, 74, 98, 255);
        // 播放三角形
        for (let x = 104; x <= 162; x++) {
            const halfH = Math.round((162 - x) * 0.62);
            fillRect(x, 72 - halfH, 1, halfH * 2 + 1, 246, 244, 239, 255);
        }
        return encodeRgbaPng(width, height, pixels);
    }

    // model3d 備援圖：等距立方體示意
    fillRect(0, 0, width, height, 246, 244, 239, 255);
    const pts = {
        t: [128, 44], l: [58, 84], r: [198, 84], c: [128, 124],
        bl: [58, 168], br: [198, 168], b: [128, 208]
    };
    drawLine(...pts.t, ...pts.l, 3, 23, 54, 73);
    drawLine(...pts.t, ...pts.r, 3, 23, 54, 73);
    drawLine(...pts.l, ...pts.c, 3, 0, 126, 117);
    drawLine(...pts.r, ...pts.c, 3, 0, 126, 117);
    drawLine(...pts.l, ...pts.bl, 3, 23, 54, 73);
    drawLine(...pts.r, ...pts.br, 3, 23, 54, 73);
    drawLine(...pts.c, ...pts.b, 3, 0, 126, 117);
    drawLine(...pts.bl, ...pts.b, 3, 23, 54, 73);
    drawLine(...pts.br, ...pts.b, 3, 23, 54, 73);
    return encodeRgbaPng(width, height, pixels);
}

// ─── 音訊／影片真實時長解析（WAV RIFF & MP4 mvhd） ───────────────────────────
function detectMediaDurationMs(buffer, ext) {
    try {
        if (ext === 'wav' && buffer.length >= 44 && buffer.toString('ascii', 0, 4) === 'RIFF') {
            let offset = 12;
            let byteRate = 0;
            let dataSize = 0;
            while (offset + 8 <= buffer.length) {
                const id = buffer.toString('ascii', offset, offset + 4);
                const size = buffer.readUInt32LE(offset + 4);
                if (id === 'fmt ' && offset + 16 <= buffer.length) {
                    byteRate = buffer.readUInt32LE(offset + 16);
                } else if (id === 'data') {
                    dataSize = size;
                }
                offset += 8 + size + (size % 2);
            }
            if (byteRate > 0 && dataSize > 0) return Math.max(1, Math.round(dataSize / byteRate * 1000));
        }
        if ((ext === 'mp4' || ext === 'mov' || ext === 'm4a') && buffer.length >= 32) {
            const findBox = (start, end, target) => {
                let pos = start;
                while (pos + 8 <= end) {
                    let size = buffer.readUInt32BE(pos);
                    const type = buffer.toString('ascii', pos + 4, pos + 8);
                    let header = 8;
                    if (size === 1 && pos + 16 <= end) {
                        size = Number(buffer.readBigUInt64BE(pos + 8));
                        header = 16;
                    } else if (size === 0) {
                        size = end - pos;
                    }
                    if (size < header || pos + size > end) break;
                    if (type === target) return { start: pos + header, end: pos + size };
                    pos += size;
                }
                return null;
            };
            const moov = findBox(0, buffer.length, 'moov');
            if (moov) {
                const mvhd = findBox(moov.start, moov.end, 'mvhd');
                if (mvhd && mvhd.end - mvhd.start >= 20) {
                    const version = buffer[mvhd.start];
                    if (version === 0) {
                        const timescale = buffer.readUInt32BE(mvhd.start + 12);
                        const duration = buffer.readUInt32BE(mvhd.start + 16);
                        if (timescale > 0 && duration > 0) return Math.max(1, Math.round(duration / timescale * 1000));
                    } else if (version === 1 && mvhd.end - mvhd.start >= 32) {
                        const timescale = buffer.readUInt32BE(mvhd.start + 20);
                        const duration = Number(buffer.readBigUInt64BE(mvhd.start + 24));
                        if (timescale > 0 && duration > 0) return Math.max(1, Math.round(duration / timescale * 1000));
                    }
                }
            }
        }
    } catch {
        // 無法解析時交給呼叫端採用預設值
    }
    return null;
}

// ─── 原生 W3C InkML 產生器 ───────────────────────────────────────────────────
function normalizeStrokePoints(points) {
    const maxVal = Math.max(...points.flatMap(p => [Math.abs(p[0]), Math.abs(p[1])]), 1);
    const scale = maxVal > 1 ? maxVal : 1;
    return points.map(([x, y]) => [
        Math.max(0, Math.min(1, x / scale)),
        Math.max(0, Math.min(1, y / scale))
    ]);
}

function buildInkmlXml(strokes, emuBox) {
    const widthUnits = Math.max(100, Math.round(emuBox.cx / EMU_PER_INK_UNIT));
    const heightUnits = Math.max(100, Math.round(emuBox.cy / EMU_PER_INK_UNIT));
    const brushes = [];
    const traces = [];
    strokes.forEach((stroke, idx) => {
        const brushId = `br${idx}`;
        const widthCm = (stroke.widthMm / 10).toFixed(3).replace(/0+$/, '').replace(/\.$/, '') || '0.1';
        brushes.push(
            `<inkml:brush xml:id="${brushId}">` +
            `<inkml:brushProperty name="width" value="${widthCm}" units="cm"/>` +
            `<inkml:brushProperty name="height" value="${widthCm}" units="cm"/>` +
            `<inkml:brushProperty name="color" value="${escapeXml(stroke.color)}"/>` +
            `</inkml:brush>`
        );
        const pts = normalizeStrokePoints(stroke.points);
        const coords = pts.map(([nx, ny]) => `${Math.round(nx * widthUnits)} ${Math.round(ny * heightUnits)} 8192`).join(',');
        traces.push(`<inkml:trace contextRef="#ctx0" brushRef="#${brushId}">${coords}</inkml:trace>`);
    });
    const timestamp = new Date().toISOString().replace('Z', '');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<inkml:ink xmlns:inkml="http://www.w3.org/2003/InkML">' +
        '<inkml:definitions>' +
        '<inkml:context xml:id="ctx0">' +
        '<inkml:inkSource xml:id="inkSrc0">' +
        '<inkml:traceFormat>' +
        '<inkml:channel name="X" type="integer" min="-2.14748E9" max="2.14748E9" units="cm"/>' +
        '<inkml:channel name="Y" type="integer" min="-2.14748E9" max="2.14748E9" units="cm"/>' +
        '<inkml:channel name="F" type="integer" max="32767" units="dev"/>' +
        '</inkml:traceFormat>' +
        '<inkml:channelProperties>' +
        '<inkml:channelProperty channel="X" name="resolution" value="1000" units="1/cm"/>' +
        '<inkml:channelProperty channel="Y" name="resolution" value="1000" units="1/cm"/>' +
        '<inkml:channelProperty channel="F" name="resolution" value="0" units="1/dev"/>' +
        '</inkml:channelProperties>' +
        '</inkml:inkSource>' +
        `<inkml:timestamp xml:id="ts0" timeString="${timestamp}"/>` +
        '</inkml:context>' +
        brushes.join('') +
        '</inkml:definitions>' +
        traces.join('') +
        '</inkml:ink>';
}

// ─── 平衡 XML 標籤解析：抽取 <p:spTree> 頂層物件 ─────────────────────────────
function extractSpTreeObjects(slideXml) {
    const openMatch = /<p:spTree\b[^>]*>/.exec(slideXml);
    const closeIdx = slideXml.indexOf('</p:spTree>');
    if (!openMatch || closeIdx === -1) return [];
    const inner = slideXml.slice(openMatch.index + openMatch[0].length, closeIdx);
    const items = [];
    const tagReg = /<(\/)?([a-zA-Z0-9_:.-]+)(?:\s[^>]*?)?(\/)?>/g;
    let depth = 0;
    let start = -1;
    let rootTag = '';
    let match;
    while ((match = tagReg.exec(inner)) !== null) {
        const [, isClose, tagName, isSelfClosing] = match;
        if (depth === 0) {
            if (isClose) continue;
            if (isSelfClosing) {
                items.push({ tag: tagName, xml: match[0] });
            } else {
                depth = 1;
                start = match.index;
                rootTag = tagName;
            }
        } else {
            if (isSelfClosing) continue;
            if (isClose) {
                depth--;
                if (depth === 0) {
                    items.push({ tag: rootTag, xml: inner.slice(start, match.index + match[0].length) });
                    start = -1;
                    rootTag = '';
                }
            } else {
                depth++;
            }
        }
    }
    return items.filter(item => item.tag !== 'p:nvGrpSpPr' && item.tag !== 'p:grpSpPr');
}

function detectXmlObjectKind(elementXml) {
    if (/<am3d:model3d\b/.test(elementXml)) return 'model3d';
    if (/<p:contentPart\b/.test(elementXml)) return 'ink';
    if (/<a:audioFile\b/.test(elementXml)) return 'audio';
    if (/<a:videoFile\b/.test(elementXml)) return 'video';
    return 'general';
}

function getElementNames(elementXml) {
    const names = new Set();
    for (const m of elementXml.matchAll(/<(?:p|p14):cNvPr\b[^>]*\bname="([^"]*)"/g)) {
        names.add(m[1]);
    }
    return [...names];
}

function rewriteElementBox(elementXml, emuBox) {
    const { x, y, cx, cy } = emuBox;
    // am3d:spPr 的內部 xfrm 固定以 (0, 0) 為起點，只更新外框尺寸 cx/cy
    let updated = elementXml.replace(
        /(<am3d:spPr>[\s\S]*?<a:xfrm\b[^>]*>)([\s\S]*?)(<\/a:xfrm>)/g,
        (_, open, body, close) => {
            const nextBody = body
                .replace(/<a:off\b[^>]*\/>/, '<a:off x="0" y="0"/>')
                .replace(/<a:ext\b[^>]*\/>/, `<a:ext cx="${cx}" cy="${cy}"/>`);
            return `${open}${nextBody}${close}`;
        }
    );
    // 其餘外層定位（<p:xfrm>、<p14:xfrm>、<p:spPr><a:xfrm>）統一套用 SVG box
    updated = updated.replace(
        /(<(?:p|p14):xfrm\b[^>]*>)([\s\S]*?)(<\/(?:p|p14):xfrm>)/g,
        (_, open, body, close) => {
            const nextBody = body
                .replace(/<a:off\b[^>]*\/>/, `<a:off x="${x}" y="${y}"/>`)
                .replace(/<a:ext\b[^>]*\/>/, `<a:ext cx="${cx}" cy="${cy}"/>`);
            return `${open}${nextBody}${close}`;
        }
    );
    updated = updated.replace(
        /(<p:spPr>[\s\S]*?<a:xfrm\b[^>]*>)([\s\S]*?)(<\/a:xfrm>)/g,
        (_, open, body, close) => {
            const nextBody = body
                .replace(/<a:off\b[^>]*\/>/, `<a:off x="${x}" y="${y}"/>`)
                .replace(/<a:ext\b[^>]*\/>/, `<a:ext cx="${cx}" cy="${cy}"/>`);
            return `${open}${nextBody}${close}`;
        }
    );
    return updated;
}

function rewriteElementIdentity(elementXml, newSpid, sourceId) {
    const escapedName = escapeXml(sourceId);
    let updated = elementXml.replace(
        /<((?:p|p14):cNvPr)\b([^>]*?)(\/?>)/g,
        (_, tag, attrs, close) => {
            let nextAttrs = /\bid="\d+"/.test(attrs)
                ? attrs.replace(/\bid="\d+"/, `id="${newSpid}"`)
                : ` id="${newSpid}"${attrs}`;
            nextAttrs = /\bname="[^"]*"/.test(nextAttrs)
                ? nextAttrs.replace(/\bname="[^"]*"/, `name="${escapedName}"`)
                : `${nextAttrs} name="${escapedName}"`;
            return `<${tag}${nextAttrs}${close}`;
        }
    );
    // 替換 a16:creationId 為全新 UUID，避免同檔重複匯入時 ID 碰撞
    updated = updated.replace(
        /(<a16:creationId\b[^>]*\bid=")\{[^}]+\}(")/g,
        (_, pre, post) => `${pre}{${randomUUID().toUpperCase()}}${post}`
    );
    return updated;
}

// ─── 直接建構原生 OOXML 結構（對齊 Windows PowerPoint 樣本） ──────────────────
function buildModel3dXml(spid, sourceId, emuBox, rIdModel, rIdPoster) {
    const escapedName = escapeXml(sourceId);
    const creationGuid = `{${randomUUID().toUpperCase()}}`;
    const modId = Math.floor(Math.random() * 2000000000) + 1;
    const viewportSz = Math.max(emuBox.cx, emuBox.cy);
    return '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">' +
        '<mc:Choice xmlns:am3d="http://schemas.microsoft.com/office/drawing/2017/model3d" Requires="am3d">' +
        '<p:graphicFrame>' +
        '<p:nvGraphicFramePr>' +
        `<p:cNvPr id="${spid}" name="${escapedName}"><a:extLst><a:ext uri="{FF2B5EF4-FFF2-40B4-BE49-F238E27FC236}"><a16:creationId xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" id="${creationGuid}"/></a:ext></a:extLst></p:cNvPr>` +
        '<p:cNvGraphicFramePr><a:graphicFrameLocks/></p:cNvGraphicFramePr>' +
        `<p:nvPr><p:extLst><p:ext uri="{D42A27DB-BD31-4B8C-83A1-F6EECF244321}"><p14:modId xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" val="${modId}"/></p:ext></p:extLst></p:nvPr>` +
        '</p:nvGraphicFramePr>' +
        `<p:xfrm><a:off x="${emuBox.x}" y="${emuBox.y}"/><a:ext cx="${emuBox.cx}" cy="${emuBox.cy}"/></p:xfrm>` +
        '<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/drawing/2017/model3d">' +
        `<am3d:model3d r:embed="${rIdModel}">` +
        `<am3d:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emuBox.cx}" cy="${emuBox.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></am3d:spPr>` +
        '<am3d:camera><am3d:pos x="0" y="0" z="59058723"/><am3d:up dx="0" dy="36000000" dz="0"/><am3d:lookAt x="0" y="0" z="0"/><am3d:perspective fov="2700000"/></am3d:camera>' +
        '<am3d:trans><am3d:meterPerModelUnit n="714285" d="1000000"/><am3d:preTrans dx="0" dy="0" dz="0"/><am3d:scale><am3d:sx n="1000000" d="1000000"/><am3d:sy n="1000000" d="1000000"/><am3d:sz n="1000000" d="1000000"/></am3d:scale><am3d:rot/><am3d:postTrans dx="0" dy="0" dz="0"/></am3d:trans>' +
        `<am3d:raster rName="Office3DRenderer" rVer="16.0.8326"><am3d:blip r:embed="${rIdPoster}"/></am3d:raster>` +
        `<am3d:objViewport viewportSz="${viewportSz}"/>` +
        '<am3d:ambientLight><am3d:clr><a:scrgbClr r="50000" g="50000" b="50000"/></am3d:clr><am3d:illuminance n="500000" d="1000000"/></am3d:ambientLight>' +
        '<am3d:ptLight rad="0"><am3d:clr><a:scrgbClr r="100000" g="75000" b="50000"/></am3d:clr><am3d:intensity n="9765625" d="1000000"/><am3d:pos x="21959998" y="70920001" z="16344003"/></am3d:ptLight>' +
        '<am3d:ptLight rad="0"><am3d:clr><a:scrgbClr r="40000" g="60000" b="95000"/></am3d:clr><am3d:intensity n="12250000" d="1000000"/><am3d:pos x="-37964106" y="51130435" z="57631972"/></am3d:ptLight>' +
        '<am3d:ptLight rad="0"><am3d:clr><a:scrgbClr r="86837" g="72700" b="100000"/></am3d:clr><am3d:intensity n="3125000" d="1000000"/><am3d:pos x="-37739122" y="58056624" z="-34769649"/></am3d:ptLight>' +
        '</am3d:model3d></a:graphicData></a:graphic>' +
        '</p:graphicFrame></mc:Choice>' +
        '<mc:Fallback><p:pic><p:nvPicPr>' +
        `<p:cNvPr id="${spid}" name="${escapedName}"><a:extLst><a:ext uri="{FF2B5EF4-FFF2-40B4-BE49-F238E27FC236}"><a16:creationId xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" id="${creationGuid}"/></a:ext></a:extLst></p:cNvPr>` +
        '<p:cNvPicPr><a:picLocks noGrp="1" noRot="1" noChangeAspect="1" noMove="1" noResize="1" noEditPoints="1" noAdjustHandles="1" noChangeArrowheads="1" noChangeShapeType="1" noCrop="1"/></p:cNvPicPr>' +
        '<p:nvPr/></p:nvPicPr>' +
        `<p:blipFill><a:blip r:embed="${rIdPoster}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
        `<p:spPr><a:xfrm><a:off x="${emuBox.x}" y="${emuBox.y}"/><a:ext cx="${emuBox.cx}" cy="${emuBox.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
        '</p:pic></mc:Fallback></mc:AlternateContent>';
}

function buildInkXml(spid, sourceId, emuBox, rIdInk, rIdPoster) {
    const escapedName = escapeXml(sourceId);
    const creationGuid = `{${randomUUID().toUpperCase()}}`;
    return '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">' +
        '<mc:Choice xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" Requires="p14">' +
        `<p:contentPart p14:bwMode="auto" r:id="${rIdInk}">` +
        '<p14:nvContentPartPr>' +
        `<p14:cNvPr id="${spid}" name="${escapedName}"><a:extLst><a:ext uri="{FF2B5EF4-FFF2-40B4-BE49-F238E27FC236}"><a16:creationId xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" id="${creationGuid}"/></a:ext></a:extLst></p14:cNvPr>` +
        '<p14:cNvContentPartPr/><p14:nvPr/></p14:nvContentPartPr>' +
        `<p14:xfrm><a:off x="${emuBox.x}" y="${emuBox.y}"/><a:ext cx="${emuBox.cx}" cy="${emuBox.cy}"/></p14:xfrm>` +
        '</p:contentPart></mc:Choice>' +
        '<mc:Fallback><p:pic><p:nvPicPr>' +
        `<p:cNvPr id="${spid}" name="${escapedName}"><a:extLst><a:ext uri="{FF2B5EF4-FFF2-40B4-BE49-F238E27FC236}"><a16:creationId xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" id="${creationGuid}"/></a:ext></a:extLst></p:cNvPr>` +
        '<p:cNvPicPr/><p:nvPr/></p:nvPicPr>' +
        `<p:blipFill><a:blip r:embed="${rIdPoster}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
        `<p:spPr><a:xfrm><a:off x="${emuBox.x}" y="${emuBox.y}"/><a:ext cx="${emuBox.cx}" cy="${emuBox.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
        '</p:pic></mc:Fallback></mc:AlternateContent>';
}

function buildMediaPicXml(nativeType, spid, sourceId, emuBox, rIdLegacy, rIdMedia, rIdPoster) {
    const escapedName = escapeXml(sourceId);
    const creationGuid = `{${randomUUID().toUpperCase()}}`;
    const fileTag = nativeType === 'audio' ? 'a:audioFile' : 'a:videoFile';
    return '<p:pic><p:nvPicPr>' +
        `<p:cNvPr id="${spid}" name="${escapedName}"><a:hlinkClick r:id="" action="ppaction://media"/><a:extLst><a:ext uri="{FF2B5EF4-FFF2-40B4-BE49-F238E27FC236}"><a16:creationId xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" id="${creationGuid}"/></a:ext></a:extLst></p:cNvPr>` +
        '<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>' +
        `<p:nvPr><${fileTag} r:link="${rIdLegacy}"/><p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}"><p14:media xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" r:embed="${rIdMedia}"/></p:ext></p:extLst></p:nvPr>` +
        '</p:nvPicPr>' +
        `<p:blipFill><a:blip r:embed="${rIdPoster}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
        `<p:spPr><a:xfrm><a:off x="${emuBox.x}" y="${emuBox.y}"/><a:ext cx="${emuBox.cx}" cy="${emuBox.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
        '</p:pic>';
}

function allocateUniquePart(zip, dir, baseName, ext) {
    let idx = 1;
    let candidate = `${dir}/${baseName}${idx}.${ext}`;
    while (zip.file(candidate)) {
        idx++;
        candidate = `${dir}/${baseName}${idx}.${ext}`;
    }
    return candidate;
}

function maxShapeIdInSlide(xml) {
    let maxId = 1;
    for (const m of xml.matchAll(/<(?:p|p14):cNvPr\b[^>]*\bid="(\d+)"/g)) {
        maxId = Math.max(maxId, Number(m[1]));
    }
    return maxId;
}

function replacePlaceholderShape(slideXml, placeholderName, replacementXml) {
    const escaped = placeholderName.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp(`<p:sp>(?:(?!</?p:sp>)[\\s\\S])*?name="${escaped}"(?:(?!</?p:sp>)[\\s\\S])*?</p:sp>`);
    if (!regex.test(slideXml)) {
        throw new Error(`找不到特殊物件佔位形狀：${placeholderName}`);
    }
    return slideXml.replace(regex, () => replacementXml);
}

/**
 * 在 PPTX 後處理階段，把所有特殊原生物件（3D／墨跡／音訊／影片）寫入對應投影片、關聯與 Content_Types。
 * @returns {Promise<Map<string, Map<string, { nativeType: string, spid: string, durationMs: number|null, volume: number }>>>}
 */
async function applySpecialObjects(zip, slideObjects) {
    const mediaMetaBySlide = new Map();
    const hasAny = [...slideObjects.values()].some(obj => obj.specialObjects?.length);
    if (!hasAny) return mediaMetaBySlide;

    const types = await openPackageTypes(zip);
    const donorCache = new Map();
    let importSerial = 0;

    async function loadDonor(pptxPath) {
        if (!donorCache.has(pptxPath)) {
            donorCache.set(pptxPath, await JSZip.loadAsync(fs.readFileSync(pptxPath)));
        }
        return donorCache.get(pptxPath);
    }

    for (const [slidePart, data] of slideObjects.entries()) {
        if (!data.specialObjects?.length) continue;
        let slideXml = await zip.file(slidePart).async('string');
        const slideRels = await readRelationships(zip, slidePart);
        let nextSpid = maxShapeIdInSlide(slideXml);
        const slideMediaMeta = new Map();

        for (const item of data.specialObjects) {
            const newSpid = String(++nextSpid);
            let nativeXml = '';
            let detectedDurationMs = item.durationMs;

            if (item.resolved.mode === 'fromPptx') {
                const { pptxPath, slide: donorSlideNum, object: donorObjectName } = item.resolved;
                const donorZip = await loadDonor(pptxPath);
                const donorSlidePart = `ppt/slides/slide${donorSlideNum}.xml`;
                if (!donorZip.file(donorSlidePart)) {
                    throw new Error(`${item.svgPath} #${item.sourceId}: 來源 PPTX 缺少第 ${donorSlideNum} 頁（${donorSlidePart}）。`);
                }
                const donorSlideXml = await donorZip.file(donorSlidePart).async('string');
                const donorSlideRels = await readRelationships(donorZip, donorSlidePart);
                const donorRelById = new Map(donorSlideRels.map(r => [r.Id, r]));
                const candidates = extractSpTreeObjects(donorSlideXml);

                let matched = null;
                if (donorObjectName) {
                    const exact = candidates.filter(c => getElementNames(c.xml).includes(donorObjectName));
                    if (exact.length !== 1) {
                        throw new Error(`${item.svgPath} #${item.sourceId}: 來源 PPTX 第 ${donorSlideNum} 頁找不到唯一物件「${donorObjectName}」。`);
                    }
                    matched = exact[0];
                } else {
                    const byKind = candidates.filter(c => detectXmlObjectKind(c.xml) === item.nativeType);
                    if (byKind.length !== 1) {
                        throw new Error(`${item.svgPath} #${item.sourceId}: 來源 PPTX 第 ${donorSlideNum} 頁找到 ${byKind.length} 個 ${item.nativeType} 物件，請以 fromPptx.object 指定物件名稱。`);
                    }
                    matched = byKind[0];
                }

                const actualKind = detectXmlObjectKind(matched.xml);
                if (actualKind !== item.nativeType) {
                    throw new Error(`${item.svgPath} #${item.sourceId}: 來源物件型別為 ${actualKind}，與宣告的 ${item.nativeType} 不符。`);
                }

                // 複製該物件引用的所有內部零件與關聯，並映射 rId
                const copier = await createPartCopier(donorZip, zip, types, `pptmaker-obj${++importSerial}`);
                const ridMap = new Map();
                const refIds = [...new Set([...matched.xml.matchAll(/\br:(?:id|embed|link)="([^"]+)"/g)].map(m => m[1]).filter(Boolean))];
                for (const oldRid of refIds) {
                    const donorRel = donorRelById.get(oldRid);
                    if (!donorRel) {
                        throw new Error(`${item.svgPath} #${item.sourceId}: 來源物件引用的關聯 ${oldRid} 不存在。`);
                    }
                    if (donorRel.TargetMode === 'External') {
                        const newRid = addRelationshipWithType(slideRels, donorRel.Type, slidePart, donorRel.Target, true);
                        ridMap.set(oldRid, newRid);
                    } else {
                        const [targetOnly, fragment] = donorRel.Target.split(/#(.*)/s);
                        const sourcePart = resolveTarget(donorSlidePart, targetOnly);
                        const destPart = await copier.copyPart(sourcePart);
                        const newRid = addRelationshipWithType(slideRels, donorRel.Type, slidePart, destPart, false);
                        if (fragment !== undefined) {
                            slideRels.find(r => r.Id === newRid).Target += '#' + fragment;
                        }
                        ridMap.set(oldRid, newRid);

                        if ((item.nativeType === 'audio' || item.nativeType === 'video') && detectedDurationMs === null &&
                            (donorRel.Type === REL_AUDIO || donorRel.Type === REL_VIDEO || donorRel.Type === REL_MEDIA)) {
                            const mediaBuf = await donorZip.file(sourcePart).async('nodebuffer');
                            const ext = path.extname(sourcePart).slice(1).toLowerCase();
                            detectedDurationMs = detectMediaDurationMs(mediaBuf, ext);
                        }
                    }
                }

                // 若為媒體且來源頁 timing 中有 playFrom duration，當作備用時長
                if ((item.nativeType === 'audio' || item.nativeType === 'video') && detectedDurationMs === null) {
                    const durMatch = /cmd="playFrom\(0\.0\)"[\s\S]*?<p:cTn\b[^>]*\bdur="(\d+)"/.exec(donorSlideXml);
                    if (durMatch) detectedDurationMs = Number(durMatch[1]);
                }

                nativeXml = matched.xml.replace(
                    /(\br:(?:id|embed|link)=")([^"]+)(")/g,
                    (full, pre, oldRid, post) => ridMap.has(oldRid) ? `${pre}${ridMap.get(oldRid)}${post}` : full
                );
                nativeXml = rewriteElementIdentity(nativeXml, newSpid, item.sourceId);
                nativeXml = rewriteElementBox(nativeXml, item.emuBox);
            } else {
                // 直接由素材或 strokes 建構原生物件
                const posterBuf = item.resolved.posterPath
                    ? fs.readFileSync(item.resolved.posterPath)
                    : buildFallbackPng(item.nativeType, { strokes: item.resolved.strokes });
                const posterExt = item.resolved.posterPath
                    ? path.extname(item.resolved.posterPath).slice(1).toLowerCase()
                    : 'png';
                const posterPart = allocateUniquePart(zip, 'ppt/media', `pptmaker-${item.nativeType}-poster`, posterExt);
                zip.file(posterPart, posterBuf);
                types.ensureDefault(posterExt, MEDIA_CONTENT_TYPES[posterExt]);
                const rIdPoster = addRelationship(slideRels, 'image', slidePart, posterPart);

                if (item.nativeType === 'model3d') {
                    const modelBuf = fs.readFileSync(item.resolved.srcPath);
                    const modelPart = allocateUniquePart(zip, 'ppt/media', 'pptmaker-model3d', item.resolved.ext);
                    zip.file(modelPart, modelBuf);
                    types.ensureDefault(item.resolved.ext, MEDIA_CONTENT_TYPES[item.resolved.ext]);
                    const rIdModel = addRelationshipWithType(slideRels, REL_MODEL3D, slidePart, modelPart);
                    nativeXml = buildModel3dXml(newSpid, item.sourceId, item.emuBox, rIdModel, rIdPoster);
                } else if (item.nativeType === 'ink') {
                    const inkXml = item.resolved.mode === 'inkml'
                        ? fs.readFileSync(item.resolved.inkmlPath, 'utf8')
                        : buildInkmlXml(item.resolved.strokes, item.emuBox);
                    const inkPart = allocateUniquePart(zip, 'ppt/ink', 'pptmaker-ink', 'xml');
                    zip.file(inkPart, inkXml);
                    types.ensureOverride(inkPart, 'application/inkml+xml');
                    const rIdInk = addRelationshipWithType(slideRels, REL_CUSTOM_XML, slidePart, inkPart);
                    nativeXml = buildInkXml(newSpid, item.sourceId, item.emuBox, rIdInk, rIdPoster);
                } else {
                    const mediaBuf = fs.readFileSync(item.resolved.srcPath);
                    const ext = item.resolved.ext;
                    const mediaPart = allocateUniquePart(zip, 'ppt/media', `pptmaker-${item.nativeType}`, ext);
                    zip.file(mediaPart, mediaBuf);
                    types.ensureDefault(ext, MEDIA_CONTENT_TYPES[ext]);
                    const legacyType = item.nativeType === 'audio' ? REL_AUDIO : REL_VIDEO;
                    const rIdLegacy = addRelationshipWithType(slideRels, legacyType, slidePart, mediaPart);
                    const rIdMedia = addRelationshipWithType(slideRels, REL_MEDIA, slidePart, mediaPart);
                    if (detectedDurationMs === null) {
                        detectedDurationMs = detectMediaDurationMs(mediaBuf, ext);
                    }
                    nativeXml = buildMediaPicXml(item.nativeType, newSpid, item.sourceId, item.emuBox, rIdLegacy, rIdMedia, rIdPoster);
                }
            }

            slideXml = replacePlaceholderShape(slideXml, item.placeholderName, nativeXml);
            if (item.nativeType === 'audio' || item.nativeType === 'video') {
                slideMediaMeta.set(item.sourceId, {
                    nativeType: item.nativeType,
                    spid: newSpid,
                    durationMs: detectedDurationMs || 12000,
                    volume: Math.round(item.volume * 1000)
                });
            }
        }

        zip.file(slidePart, slideXml);
        writeRelationships(zip, slidePart, slideRels);
        if (slideMediaMeta.size) mediaMetaBySlide.set(slidePart, slideMediaMeta);
    }

    types.save();
    return mediaMetaBySlide;
}

module.exports = {
    SPECIAL_NATIVE_TYPES,
    parseSpecialNativeObject,
    applySpecialObjects,
    detectMediaDurationMs,
    extractSpTreeObjects,
    detectXmlObjectKind
};
