/**
 * SVG 路徑的幾何計算：解析路徑、圓弧轉貝茲曲線、基本圖形轉路徑、子路徑分組、多邊形裁切、箭頭延長。
 * 只做數學，不碰頁面元素；轉換引擎在瀏覽器裡用它，測試可以直接在 Node 呼叫。
 */

// SVG 圓弧指令 (A/a) 轉三次貝茲曲線 (C) 演算法
function arcToCubicCurves(x1, y1, rx, ry, angle, largeArcFlag, sweepFlag, x2, y2) {
    // 起點與終點相同時，SVG 規格會略過這段圓弧
    if (x1 === x2 && y1 === y2) return [];
    if (rx === 0 || ry === 0) {
        return [{ code: 'L', x: x2, y: y2 }];
    }

    const rad = (angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const dx2 = (x1 - x2) / 2;
    const dy2 = (y1 - y2) / 2;
    const x1p = cos * dx2 + sin * dy2;
    const y1p = -sin * dx2 + cos * dy2;

    let rxSq = rx * rx;
    let rySq = ry * ry;
    const x1pSq = x1p * x1p;
    const y1pSq = y1p * y1p;

    const radiiCheck = x1pSq / rxSq + y1pSq / rySq;
    if (radiiCheck > 1) {
        rx *= Math.sqrt(radiiCheck);
        ry *= Math.sqrt(radiiCheck);
        rxSq = rx * rx;
        rySq = ry * ry;
    }

    const sign = largeArcFlag === sweepFlag ? -1 : 1;
    const sq = ((rxSq * rySq) - (rxSq * y1pSq) - (rySq * x1pSq)) / ((rxSq * y1pSq) + (rySq * x1pSq));
    const coef = sign * Math.sqrt(Math.max(0, sq));
    const cxp = coef * ((rx * y1p) / ry);
    const cyp = coef * -((ry * x1p) / rx);

    const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
    const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;

    const ux = (x1p - cxp) / rx;
    const uy = (y1p - cyp) / ry;
    const vx = (-x1p - cxp) / rx;
    const vy = (-y1p - cyp) / ry;

    const angleBetween = (uX, uY, vX, vY) => {
        const dot = uX * vX + uY * vY;
        const len = Math.sqrt(uX * uX + uY * uY) * Math.sqrt(vX * vX + vY * vY);
        let ang = Math.acos(Math.max(-1, Math.min(1, dot / len)));
        if (uX * vY - uY * vX < 0) ang = -ang;
        return ang;
    };

    const theta1 = angleBetween(1, 0, ux, uy);
    let dTheta = angleBetween(ux, uy, vx, vy);

    if (sweepFlag === 0 && dTheta > 0) dTheta -= 2 * Math.PI;
    if (sweepFlag === 1 && dTheta < 0) dTheta += 2 * Math.PI;

    const segments = Math.ceil(Math.abs(dTheta) / (Math.PI / 2));
    const curves = [];

    for (let s = 0; s < segments; s++) {
        const startTheta = theta1 + (s * dTheta) / segments;
        const endTheta = theta1 + ((s + 1) * dTheta) / segments;

        const alpha = Math.sin(endTheta - startTheta) *
                      (Math.sqrt(4 + 3 * Math.tan((endTheta - startTheta) / 2) * Math.tan((endTheta - startTheta) / 2)) - 1) / 3;

        const cosStart = Math.cos(startTheta);
        const sinStart = Math.sin(startTheta);
        const cosEnd = Math.cos(endTheta);
        const sinEnd = Math.sin(endTheta);

        const p1x = rx * cosStart;
        const p1y = ry * sinStart;
        const p2x = rx * cosEnd;
        const p2y = ry * sinEnd;

        const q1x = p1x - alpha * rx * sinStart;
        const q1y = p1y + alpha * ry * cosStart;
        const q2x = p2x + alpha * rx * sinEnd;
        const q2y = p2y - alpha * ry * cosEnd;

        const rotateAndTranslate = (px, py) => ({
            x: cos * px - sin * py + cx,
            y: sin * px + cos * py + cy
        });

        const cp1 = rotateAndTranslate(q1x, q1y);
        const cp2 = rotateAndTranslate(q2x, q2y);
        const ep = rotateAndTranslate(p2x, p2y);

        curves.push({
            code: 'C',
            x1: cp1.x,
            y1: cp1.y,
            x2: cp2.x,
            y2: cp2.y,
            x: ep.x,
            y: ep.y
        });
    }
    return curves;
}

// SVG Path 解析器
// 逐字元掃描：圓弧旗標可以不加分隔（圖示庫常見的 a10 10 0 0110 10），
// 遇到語法錯誤就停在錯誤前（與瀏覽器渲染一致），不會卡在無窮迴圈
function parseSvgPath(dStr) {
    const commands = [];
    if (!dStr) return commands;
    const s = String(dStr);
    const len = s.length;
    let pos = 0;
    const numRe = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
    const skipSeparators = () => {
        while (pos < len && /[\s,]/.test(s[pos])) pos++;
    };
    const readNumber = () => {
        skipSeparators();
        numRe.lastIndex = pos;
        const m = numRe.exec(s);
        if (!m) return null;
        pos = numRe.lastIndex;
        return parseFloat(m[0]);
    };
    const readFlag = () => {
        skipSeparators();
        const c = s[pos];
        if (c !== '0' && c !== '1') return null;
        pos++;
        return c === '1' ? 1 : 0;
    };
    const readNumbers = (count) => {
        const out = [];
        for (let k = 0; k < count; k++) {
            const v = readNumber();
            if (v === null) return null;
            out.push(v);
        }
        return out;
    };

    let cmd = null;
    let cx = 0, cy = 0, startX = 0, startY = 0;
    let lastCubicX = 0, lastCubicY = 0, lastQuadX = 0, lastQuadY = 0;
    let prevType = '';   // 'C'（C/S）、'Q'（Q/T）或其他，決定 S/T 的對稱控制點

    while (true) {
        skipSeparators();
        if (pos >= len) break;
        const ch = s[pos];
        if (/[MmLlHhVvCcSsQqTtAaZz]/.test(ch)) {
            cmd = ch;
            pos++;
            if (cmd === 'Z' || cmd === 'z') {
                commands.push({ code: 'Z' });
                cx = startX; cy = startY;
                prevType = '';
                continue;
            }
        } else if (cmd === null || cmd === 'Z' || cmd === 'z') {
            break; // 沒有指令就出現數字：語法錯誤
        }

        const upper = cmd.toUpperCase();
        const rel = cmd !== upper;
        let ok = true;
        if (upper === 'M' || upper === 'L' || upper === 'T') {
            const v = readNumbers(2);
            if (!v) { ok = false; }
            else {
                let [x, y] = v;
                if (rel) { x += cx; y += cy; }
                if (upper === 'M') {
                    commands.push({ code: 'M', x, y });
                    startX = x; startY = y;
                    prevType = '';
                    cmd = rel ? 'l' : 'L'; // M 後面的座標視為 L
                } else if (upper === 'L') {
                    commands.push({ code: 'L', x, y });
                    prevType = '';
                } else {
                    const x1 = prevType === 'Q' ? 2 * cx - lastQuadX : cx;
                    const y1 = prevType === 'Q' ? 2 * cy - lastQuadY : cy;
                    commands.push({ code: 'Q', x1, y1, x, y });
                    lastQuadX = x1; lastQuadY = y1;
                    prevType = 'Q';
                }
                cx = x; cy = y;
            }
        } else if (upper === 'H' || upper === 'V') {
            const v = readNumber();
            if (v === null) { ok = false; }
            else {
                if (upper === 'H') cx = rel ? cx + v : v;
                else cy = rel ? cy + v : v;
                commands.push({ code: 'L', x: cx, y: cy });
                prevType = '';
            }
        } else if (upper === 'C' || upper === 'S') {
            const v = readNumbers(upper === 'C' ? 6 : 4);
            if (!v) { ok = false; }
            else {
                if (rel) for (let k = 0; k < v.length; k++) v[k] += (k % 2 === 0 ? cx : cy);
                let x1, y1, x2, y2, x, y;
                if (upper === 'C') {
                    [x1, y1, x2, y2, x, y] = v;
                } else {
                    [x2, y2, x, y] = v;
                    x1 = prevType === 'C' ? 2 * cx - lastCubicX : cx;
                    y1 = prevType === 'C' ? 2 * cy - lastCubicY : cy;
                }
                commands.push({ code: 'C', x1, y1, x2, y2, x, y });
                lastCubicX = x2; lastCubicY = y2;
                prevType = 'C';
                cx = x; cy = y;
            }
        } else if (upper === 'Q') {
            const v = readNumbers(4);
            if (!v) { ok = false; }
            else {
                if (rel) for (let k = 0; k < v.length; k++) v[k] += (k % 2 === 0 ? cx : cy);
                const [x1, y1, x, y] = v;
                commands.push({ code: 'Q', x1, y1, x, y });
                lastQuadX = x1; lastQuadY = y1;
                prevType = 'Q';
                cx = x; cy = y;
            }
        } else if (upper === 'A') {
            const radii = readNumbers(3);
            const largeArcFlag = radii ? readFlag() : null;
            const sweepFlag = largeArcFlag !== null ? readFlag() : null;
            const end = sweepFlag !== null ? readNumbers(2) : null;
            if (!end) { ok = false; }
            else {
                let [x, y] = end;
                if (rel) { x += cx; y += cy; }
                const [rx, ry, xAxisRotation] = radii;
                arcToCubicCurves(cx, cy, Math.abs(rx), Math.abs(ry), xAxisRotation, largeArcFlag, sweepFlag, x, y)
                    .forEach(seg => commands.push(seg));
                prevType = '';
                cx = x; cy = y;
            }
        } else {
            ok = false;
        }
        if (!ok) break;
    }
    return commands;
}

// OOXML Path 產生器
function commandsToOoxmlPath(commands) {
    let xml = '';
    const toInt = (val) => Math.round(val);
    commands.forEach(cmd => {
        switch (cmd.code) {
            case 'M':
                xml += `<a:moveTo><a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/></a:moveTo>`;
                break;
            case 'L':
                xml += `<a:lnTo><a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/></a:lnTo>`;
                break;
            case 'C':
                xml += `<a:cubicBezTo>` +
                        `<a:pt x="${toInt(cmd.x1)}" y="${toInt(cmd.y1)}"/>` +
                        `<a:pt x="${toInt(cmd.x2)}" y="${toInt(cmd.y2)}"/>` +
                        `<a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/>` +
                        `</a:cubicBezTo>`;
                break;
            case 'Q':
                xml += `<a:quadBezTo>` +
                        `<a:pt x="${toInt(cmd.x1)}" y="${toInt(cmd.y1)}"/>` +
                        `<a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/>` +
                        `</a:quadBezTo>`;
                break;
            case 'Z':
                xml += `<a:close/>`;
                break;
        }
    });
    return xml;
}

// 基本幾何轉 Path 函數
// 圓與橢圓照 SVG 規格從 3 點鐘方向起筆、順時針經過下方：虛線的起點（甜甜圈圖、進度環）才會對上
function circleToPath(cx, cy, r) {
    return ellipseToPath(cx, cy, r, r);
}

function ellipseToPath(cx, cy, rx, ry) {
    const kx = 0.552284749831 * rx;
    const ky = 0.552284749831 * ry;
    return `M ${cx + rx} ${cy} ` +
           `C ${cx + rx} ${cy + ky} ${cx + kx} ${cy + ry} ${cx} ${cy + ry} ` +
           `C ${cx - kx} ${cy + ry} ${cx - rx} ${cy + ky} ${cx - rx} ${cy} ` +
           `C ${cx - rx} ${cy - ky} ${cx - kx} ${cy - ry} ${cx} ${cy - ry} ` +
           `C ${cx + kx} ${cy - ry} ${cx + rx} ${cy - ky} ${cx + rx} ${cy} Z`;
}

// rx、ry 依 SVG 規格：只寫一個時兩者相同，再各自限制在寬、高的一半以內；
// 圓角用三次貝茲（與 circleToPath 相同的 kappa），大圓角才會是正圓弧
function rectToPath(x, y, w, h, rx, ry) {
    if (rx === null && ry === null) { rx = 0; ry = 0; }
    else if (rx === null) rx = ry;
    else if (ry === null) ry = rx;
    rx = Math.max(0, Math.min(rx, w / 2));
    ry = Math.max(0, Math.min(ry, h / 2));
    if (rx === 0 || ry === 0) {
        return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
    }
    const kx = 0.552284749831 * rx;
    const ky = 0.552284749831 * ry;
    return `M ${x + rx} ${y} ` +
           `L ${x + w - rx} ${y} ` +
           `C ${x + w - rx + kx} ${y} ${x + w} ${y + ry - ky} ${x + w} ${y + ry} ` +
           `L ${x + w} ${y + h - ry} ` +
           `C ${x + w} ${y + h - ry + ky} ${x + w - rx + kx} ${y + h} ${x + w - rx} ${y + h} ` +
           `L ${x + rx} ${y + h} ` +
           `C ${x + rx - kx} ${y + h} ${x} ${y + h - ry + ky} ${x} ${y + h - ry} ` +
           `L ${x} ${y + ry} ` +
           `C ${x} ${y + ry - ky} ${x + rx - kx} ${y} ${x + rx} ${y} Z`;
}

function pointsToPath(pointsStr, isClosed = true) {
    if (!pointsStr) return '';
    const numbers = pointsStr.trim().split(/[\s,]+/).map(Number).filter(n => !isNaN(n));
    if (numbers.length < 4) return ''; // 至少需要 2 個點 (4 個座標數值)
    let pathD = `M ${numbers[0]} ${numbers[1]}`;
    for (let i = 2; i < numbers.length; i += 2) {
        if (i + 1 < numbers.length) {
            pathD += ` L ${numbers[i]} ${numbers[i + 1]}`;
        }
    }
    if (isClosed) {
        pathD += ' Z';
    }
    return pathD;
}

// 把每段三次／二次貝茲曲線切成 n 段三次貝茲（de Casteljau），形狀不變
function subdivideCurves(cmds, n) {
    const out = [];
    const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    let cur = null, start = null;
    for (const cmd of cmds) {
        const end = cmd.x !== undefined ? { x: cmd.x, y: cmd.y } : null;
        if ((cmd.code === 'C' || cmd.code === 'Q') && cur) {
            let a = cur, b, c, d = end;
            if (cmd.code === 'C') { b = { x: cmd.x1, y: cmd.y1 }; c = { x: cmd.x2, y: cmd.y2 }; }
            else { const q = { x: cmd.x1, y: cmd.y1 }; b = lerp(a, q, 2 / 3); c = lerp(d, q, 2 / 3); }
            for (let k = 0; k < n - 1; k++) {
                const t = 1 / (n - k);
                const ab = lerp(a, b, t), bc = lerp(b, c, t), cd = lerp(c, d, t);
                const abc = lerp(ab, bc, t), bcd = lerp(bc, cd, t), m = lerp(abc, bcd, t);
                out.push({ code: 'C', x1: ab.x, y1: ab.y, x2: abc.x, y2: abc.y, x: m.x, y: m.y });
                a = m; b = bcd; c = cd;
            }
            out.push({ code: 'C', x1: b.x, y1: b.y, x2: c.x, y2: c.y, x: d.x, y: d.y });
        } else {
            out.push(cmd);
        }
        if (cmd.code === 'M') { cur = end; start = end; }
        else if (cmd.code === 'Z') cur = start;
        else if (end) cur = end;
    }
    return out;
}

// 填色規則 nonzero（SVG 預設）：DrawingML 同一個 <a:path> 裡的子路徑一律奇偶填色，重疊處會鏤空。
// 把子路徑分成幾個 <a:path>（各自填色、互相疊加），讓結果與 nonzero 相同；與奇偶填色沒差別時回傳 null。
// - 子路徑一層包一層：同一塊實心區域（外框 + 裡面同方向的子路徑）與它的洞放在同一個 <a:path>
// - 子路徑部分重疊且方向都相同：nonzero 就是聯集，每個子路徑各自一個 <a:path>
// - 其他情況（方向相反又部分重疊）維持原樣
// 回傳 { groups: [[子路徑編號…]…], strokeOnly: [只描邊不填色的子路徑編號…] }
function nonzeroPathGroups(cmds) {
    const subs = [];
    for (const cmd of cmds) {
        if (cmd.code === 'M' || !subs.length) subs.push([]);
        subs[subs.length - 1].push(cmd);
    }
    if (subs.length < 2 || subs.length > 60) return null;
    // 每個子路徑攤平成多邊形（曲線取 8 個點）
    const polys = subs.map(sub => {
        const pts = [];
        let cur = null;
        for (const c of sub) {
            if (c.code === 'C' && cur) {
                for (let i = 1; i <= 8; i++) {
                    const t = i / 8, u = 1 - t;
                    pts.push([u * u * u * cur[0] + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x,
                        u * u * u * cur[1] + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y]);
                }
            } else if (c.code === 'Q' && cur) {
                for (let i = 1; i <= 8; i++) {
                    const t = i / 8, u = 1 - t;
                    pts.push([u * u * cur[0] + 2 * u * t * c.x1 + t * t * c.x, u * u * cur[1] + 2 * u * t * c.y1 + t * t * c.y]);
                }
            } else if (c.x !== undefined) {
                pts.push([c.x, c.y]);
            }
            if (c.x !== undefined) cur = [c.x, c.y];
        }
        return pts;
    });
    const area = pts => {
        let a = 0;
        for (let i = 0; i < pts.length; i++) {
            const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
            a += x1 * y2 - x2 * y1;
        }
        return a / 2;
    };
    const inside = (pt, poly) => {
        let hit = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const [xi, yi] = poly[i], [xj, yj] = poly[j];
            if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) hit = !hit;
        }
        return hit;
    };
    const areas = polys.map(area);
    if (areas.some(a => Math.abs(a) < 1e-6)) return null;
    if (polys.reduce((sum, p) => sum + p.length, 0) > 4000) return null;
    const sign = areas.map(a => Math.sign(a));
    // 兩個子路徑的邊有交叉或碰到（含共線重疊）就是部分重疊
    const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const onSeg = (a, b, c) => Math.min(a[0], b[0]) - 1e-9 <= c[0] && c[0] <= Math.max(a[0], b[0]) + 1e-9 &&
        Math.min(a[1], b[1]) - 1e-9 <= c[1] && c[1] <= Math.max(a[1], b[1]) + 1e-9;
    const segHit = (p1, p2, p3, p4) => {
        const d1 = orient(p3, p4, p1), d2 = orient(p3, p4, p2), d3 = orient(p1, p2, p3), d4 = orient(p1, p2, p4);
        if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
        return (d1 === 0 && onSeg(p3, p4, p1)) || (d2 === 0 && onSeg(p3, p4, p2)) ||
            (d3 === 0 && onSeg(p1, p2, p3)) || (d4 === 0 && onSeg(p1, p2, p4));
    };
    const boxes = polys.map(pts => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)],
        [Infinity, Infinity, -Infinity, -Infinity]));
    const crosses = (a, b) => {
        const A = polys[a], B = polys[b], ba = boxes[a], bb = boxes[b];
        if (ba[2] < bb[0] || bb[2] < ba[0] || ba[3] < bb[1] || bb[3] < ba[1]) return false;
        for (let i = 0; i < A.length; i++) {
            const p1 = A[i], p2 = A[(i + 1) % A.length];
            for (let j = 0; j < B.length; j++) if (segHit(p1, p2, B[j], B[(j + 1) % B.length])) return true;
        }
        return false;
    };
    // 邊沒有交叉時，j 不是整個在 i 裡面，就是整個在外面：看一個點就知道
    const n = subs.length;
    const contains = [...Array(n)].map(() => Array(n).fill(false));
    let partial = false;
    for (let i = 0; i < n && !partial; i++) {
        for (let j = i + 1; j < n; j++) {
            if (crosses(i, j)) { partial = true; break; }
            contains[i][j] = inside(polys[j][0], polys[i]);
            contains[j][i] = inside(polys[i][0], polys[j]);
            if (contains[i][j] && contains[j][i]) return null;
        }
    }
    if (partial) {
        return sign.every(v => v === sign[0]) ? { groups: subs.map((_, i) => [i]), strokeOnly: [] } : null;
    }
    // 直接外層：包住自己的子路徑中面積最小的那個
    const parent = [...Array(n)].map((_, j) => {
        let best = -1;
        for (let i = 0; i < n; i++) {
            if (contains[i][j] && (best < 0 || Math.abs(areas[i]) < Math.abs(areas[best]))) best = i;
        }
        return best;
    });
    const winding = Array(n).fill(null), depth = Array(n).fill(null);
    const visiting = new Set();
    let cyclic = false;
    const resolve = j => {
        if (winding[j] !== null) return;
        if (parent[j] < 0) { winding[j] = sign[j]; depth[j] = 0; return; }
        if (visiting.has(j)) { cyclic = true; winding[j] = 0; depth[j] = 0; return; }
        visiting.add(j);
        resolve(parent[j]);
        winding[j] = winding[parent[j]] + sign[j];
        depth[j] = depth[parent[j]] + 1;
    };
    for (let j = 0; j < n; j++) resolve(j);
    if (cyclic) return null;
    const filled = winding.map(w => w !== 0);
    if (filled.every((f, j) => f === (depth[j] % 2 === 0))) return null;
    const children = [...Array(n)].map(() => []);
    parent.forEach((p, j) => { if (p >= 0) children[p].push(j); });
    const groups = [], strokeOnly = [];
    for (let i = 0; i < n; i++) {
        if (!filled[i] || (parent[i] >= 0 && filled[parent[i]])) continue;
        const group = [i];
        const walk = k => children[k].forEach(c => {
            if (filled[c]) { strokeOnly.push(c); walk(c); }   // 同一塊實心區域：不當邊界，只保留描邊
            else group.push(c);                               // 洞：放進來當邊界（裡面的實心區域另成一組）
        });
        walk(i);
        groups.push(group.sort((a, b) => a - b));
    }
    return { groups, strokeOnly: strokeOnly.sort((a, b) => a - b), subs };
}

// 曲線攤平成多邊形（每段曲線取 steps 個點），每個子路徑一個多邊形
function flattenSubpaths(cmds, steps) {
    const polys = [];
    let pts = null, cur = null, start = null;
    for (const c of cmds) {
        if (c.code === 'M' || !pts) { pts = []; polys.push(pts); }
        if ((c.code === 'C' || c.code === 'Q') && cur) {
            for (let i = 1; i <= steps; i++) {
                const t = i / steps, u = 1 - t;
                pts.push(c.code === 'C'
                    ? [u * u * u * cur[0] + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x,
                        u * u * u * cur[1] + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y]
                    : [u * u * cur[0] + 2 * u * t * c.x1 + t * t * c.x, u * u * cur[1] + 2 * u * t * c.y1 + t * t * c.y]);
            }
        } else if (c.x !== undefined) {
            pts.push([c.x, c.y]);
        }
        if (c.code === 'M') { cur = [c.x, c.y]; start = cur; }
        else if (c.code === 'Z') cur = start;
        else if (c.x !== undefined) cur = [c.x, c.y];
    }
    return polys.map(poly => poly.filter((p, i) => i === 0 || Math.hypot(p[0] - poly[i - 1][0], p[1] - poly[i - 1][1]) > 1e-6))
        .filter(poly => poly.length >= 3);
}

function polygonArea(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
        a += x1 * y2 - x2 * y1;
    }
    return a / 2;
}

// Sutherland–Hodgman：多邊形裁進凸多邊形（clip 的面積為正）
function clipPolygonConvex(subject, clip) {
    let out = subject;
    for (let i = 0; i < clip.length && out.length; i++) {
        const a = clip[i], b = clip[(i + 1) % clip.length];
        const side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
        const input = out;
        out = [];
        for (let j = 0; j < input.length; j++) {
            const p = input[j], q = input[(j + 1) % input.length];
            const sp = side(p), sq = side(q);
            if (sp >= 0) out.push(p);
            if ((sp >= 0) !== (sq >= 0)) {
                const t = sp / (sp - sq);
                out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
            }
        }
    }
    return out;
}

// 把路徑的起點／終點沿切線往外延長 ext，讓 PowerPoint 的箭頭尖端落在 SVG 箭頭尖端的位置
function extendForArrows(cmds, arrows) {
    const hasPoint = c => c && c.x !== undefined && c.y !== undefined;
    const unit = (from, to) => {
        const len = Math.hypot(to.x - from.x, to.y - from.y);
        return len > 1e-9 ? { x: (to.x - from.x) / len, y: (to.y - from.y) / len } : null;
    };
    const last = cmds[cmds.length - 1];
    if (arrows.end && arrows.end.ext > 0.01 && hasPoint(last) && last.code !== 'M') {
        const control = last.code === 'C' ? { x: last.x2, y: last.y2 } : last.code === 'Q' ? { x: last.x1, y: last.y1 } : null;
        const prev = cmds.slice(0, -1).reverse().find(hasPoint);
        const dir = (control && unit(control, last)) || (prev && unit(prev, last));
        if (dir) cmds.push({ code: 'L', x: last.x + dir.x * arrows.end.ext, y: last.y + dir.y * arrows.end.ext });
    }
    const first = cmds[0], next = cmds[1];
    if (arrows.start && arrows.start.ext > 0.01 && first && first.code === 'M' && hasPoint(next)) {
        const control = next.code === 'C' || next.code === 'Q' ? { x: next.x1, y: next.y1 } : null;
        const dir = (control && unit(first, control)) || unit(first, next);
        if (dir) {
            cmds.splice(0, 1,
                { code: 'M', x: first.x - dir.x * arrows.start.ext, y: first.y - dir.y * arrows.start.ext },
                { code: 'L', x: first.x, y: first.y });
        }
    }
}

const GEOMETRY = {
    arcToCubicCurves, parseSvgPath, commandsToOoxmlPath, circleToPath,
    ellipseToPath, rectToPath, pointsToPath, subdivideCurves,
    nonzeroPathGroups, flattenSubpaths, polygonArea, clipPolygonConvex,
    extendForArrows
};

// 把上面的函式放進頁面（window.__pptMakerGeometry），給 page.evaluate 裡的轉換流程用。
// 函式是以原始碼送進瀏覽器，所以只能互相呼叫，不能用到這個檔案的其他變數
async function installSvgGeometry(page) {
    const source = Object.values(GEOMETRY).map(String).join('\n');
    await page.addScriptTag({ content: `window.__pptMakerGeometry = (() => {\n${source}\nreturn { ${Object.keys(GEOMETRY).join(', ')} };\n})();` });
}

module.exports = { ...GEOMETRY, installSvgGeometry };
