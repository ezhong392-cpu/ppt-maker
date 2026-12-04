/**
 * SVG to PPTX Conversion Engine for Single Element (PROGRAMMATIC_VECTOR)
 * 職責：將一個特定的 SVG 元素檔案，解析並精確對位轉換為 PPTX 簡報當中的多個 PowerPoint 原生幾何（custGeom）與文字。
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { addNativeDataObject } = require('./native_data_objects');
const { SPECIAL_NATIVE_TYPES, parseSpecialNativeObject } = require('../pptx/special_objects');

// SVG 文字未宣告 font-family 時使用的預設字型
const DEFAULT_FONT = 'Microsoft JhengHei';

// 編譯時產生的暫存圖片（base64 解碼）放在系統暫存資料夾，
// pptxgenjs 在 writeFile 時才讀取圖片，所以由呼叫端在寫完 PPTX 後呼叫 cleanupTempImages()
let tempImageDir = null;
function getTempImageDir() {
    if (!tempImageDir) tempImageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-'));
    return tempImageDir;
}
function cleanupTempImages() {
    if (tempImageDir) {
        fs.rmSync(tempImageDir, { recursive: true, force: true });
        tempImageDir = null;
    }
}

/**
 * 將單一 SVG 檔案轉換並掛入投影片
 * @param {object} slide - pptxgenjs slide 物件
 * @param {object} pres  - pptxgenjs pres 物件（用於 ShapeType）
 * @param {string} svgPath  - SVG 檔案的完整路徑
 * @param {object} layout   - 元素在投影片上的版面配置 { x_px, y_px, w_px, h_px }
 * @param {object} slideLayout - 全局版面尺寸 { W_PX, H_PX, W_IN, H_IN }
 * @param {object} browser - 可選，共用的 Playwright 瀏覽器實例
 * @param {string} elementId - 元素 ID（用於命名與 Z-Index 排序）
 * @param {number} startPathCount - 累計的 pathCount 起點，避免 placeholder 命名衝突
 * @returns {object} { replacements, shapeCount, nextPathCount }
 */
async function convertSvgToSlide(slide, pres, svgPath, layout, slideLayout, browser, elementId = 'EL', startPathCount = 0) {
    if (!fs.existsSync(svgPath)) {
        throw new Error(`SVG file not found: ${svgPath}`);
    }

    const svgContent = fs.readFileSync(svgPath, 'utf8');

    // 1. 管理 Playwright 瀏覽器生命週期
    let localBrowser = null;
    let playwrightBrowser = browser;
    if (!playwrightBrowser) {
        const { chromium } = require('playwright');
        localBrowser = await chromium.launch({ headless: true });
        playwrightBrowser = localBrowser;
    }

    const page = await playwrightBrowser.newPage({
        viewport: { width: 1920, height: 1080 }
    });

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { width: 1920px; height: 1080px; overflow: hidden; background: transparent; }
                svg { display: block; position: absolute; top: 0; left: 0; }
            </style>
        </head>
        <body>
            ${svgContent}
        </body>
        </html>
    `;
    await page.setContent(htmlContent);

    // 2. 在瀏覽器內部執行高精度 DOM 遍歷與坐標映射
    const parsedData = await page.evaluate((layoutOpts) => {
        const svg = document.querySelector('svg');
        if (!svg) return null;

        const vb = svg.viewBox.baseVal;
        let svgX = 0, svgY = 0, svgW = 0, svgH = 0;
        if (vb && vb.width > 0 && vb.height > 0) {
            svgX = vb.x;
            svgY = vb.y;
            svgW = vb.width;
            svgH = vb.height;
        } else {
            const wAttr = parseFloat(svg.getAttribute('width'));
            const hAttr = parseFloat(svg.getAttribute('height'));
            const rect = svg.getBoundingClientRect();
            svgW = (wAttr > 0) ? wAttr : (rect.width > 0 ? rect.width : layoutOpts.w_px);
            svgH = (hAttr > 0) ? hAttr : (rect.height > 0 ? rect.height : layoutOpts.h_px);
        }

        // 最終防線：禁止 0、NaN 或負數
        if (!svgW || svgW <= 0) svgW = layoutOpts.w_px;
        if (!svgH || svgH <= 0) svgH = layoutOpts.h_px;

        // 計算坐報映射比例與偏移量
        let ratioX = layoutOpts.w_px / svgW;
        let ratioY = layoutOpts.h_px / svgH;

        if (!isFinite(ratioX) || !isFinite(ratioY)) {
            console.error('[SVG Engine] ratioX/ratioY 計算失敗，中止轉換');
            return null;
        }

        let alignX = 0;
        let alignY = 0;
        const par = svg.getAttribute('preserveAspectRatio') || 'xMidYMid meet';
        if (par.trim() !== 'none') {
            const isSlice = par.includes('slice');
            const uniformRatio = isSlice
                ? Math.max(ratioX, ratioY)   // cover
                : Math.min(ratioX, ratioY);  // contain
            
            alignX = par.includes('xMin') ? 0
                : par.includes('xMax') ? (layoutOpts.w_px - svgW * uniformRatio)
                : (layoutOpts.w_px - svgW * uniformRatio) / 2;
            
            alignY = par.includes('YMin') ? 0
                : par.includes('YMax') ? (layoutOpts.h_px - svgH * uniformRatio)
                : (layoutOpts.h_px - svgH * uniformRatio) / 2;
            
            ratioX = ratioY = uniformRatio;
        }
        
        const mapX = (x) => layoutOpts.x_px + alignX + (x - svgX) * ratioX;
        const mapY = (y) => layoutOpts.y_px + alignY + (y - svgY) * ratioY;
        const mapW = (w) => w * ratioX;
        const mapH = (h) => h * ratioY;

        const svgRect = svg.getBoundingClientRect();
        const mapXFromViewport = (vpX) => mapX((vpX - svgRect.left) / svgRect.width * svgW + svgX);
        const mapYFromViewport = (vpY) => mapY((vpY - svgRect.top) / svgRect.height * svgH + svgY);

        // 計算文字與邊線粗細縮放比例
        const strokeScale = Math.sqrt(ratioX * ratioY);
        const fontScale = ratioY;


        // --- 1. SVG 圓弧指令 (A/a) 轉三次貝茲曲線 (C) 演算法 ---
        function arcToCubicCurves(x1, y1, rx, ry, angle, largeArcFlag, sweepFlag, x2, y2) {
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

        // --- 2. SVG Path 解析器 ---
        function parseSvgPath(dStr) {
            if (!dStr) return [];
            const tokenReg = /([a-df-z])|(-?\d*\.?\d+(?:[eE][+-]?\d+)?)/gi;
            const tokens = [];
            let match;
            while ((match = tokenReg.exec(dStr)) !== null) {
                if (match[1]) tokens.push({ type: 'cmd', value: match[1] });
                else if (match[2]) tokens.push({ type: 'num', value: parseFloat(match[2]) });
            }

            const commands = [];
            let i = 0, currCmd = '';
            let cx = 0, cy = 0, startX = 0, startY = 0, lastControlX = 0, lastControlY = 0;

            while (i < tokens.length) {
                let tok = tokens[i];
                if (tok.type === 'cmd') {
                    currCmd = tok.value;
                    i++;
                } else {
                    if (currCmd === 'M') currCmd = 'L';
                    if (currCmd === 'm') currCmd = 'l';
                }

                const upperCmd = currCmd.toUpperCase();
                if (upperCmd === 'Z') {
                    commands.push({ code: 'Z' });
                    cx = startX; cy = startY;
                    lastControlX = cx; lastControlY = cy;
                    continue;
                }

                if (upperCmd === 'M' || upperCmd === 'L' || upperCmd === 'T') {
                    if (i + 1 >= tokens.length) break;
                    let x = tokens[i++].value, y = tokens[i++].value;
                    if (currCmd === 'm' || currCmd === 'l' || currCmd === 't') {
                        x += cx; y += cy;
                    }
                    if (upperCmd === 'M') { startX = x; startY = y; }
                    commands.push({ code: upperCmd, x, y });
                    cx = x; cy = y;
                    lastControlX = cx; lastControlY = cy;
                } 
                else if (upperCmd === 'H') {
                    if (i >= tokens.length) break;
                    let x = tokens[i++].value;
                    if (currCmd === 'h') x += cx;
                    commands.push({ code: 'L', x, y: cy });
                    cx = x; lastControlX = cx; lastControlY = cy;
                } 
                else if (upperCmd === 'V') {
                    if (i >= tokens.length) break;
                    let y = tokens[i++].value;
                    if (currCmd === 'v') y += cy;
                    commands.push({ code: 'L', x: cx, y });
                    cy = y; lastControlX = cx; lastControlY = cy;
                } 
                else if (upperCmd === 'C') {
                    if (i + 5 >= tokens.length) break;
                    let x1 = tokens[i++].value, y1 = tokens[i++].value;
                    let x2 = tokens[i++].value, y2 = tokens[i++].value;
                    let x  = tokens[i++].value, y  = tokens[i++].value;
                    if (currCmd === 'c') {
                        x1 += cx; y1 += cy; x2 += cx; y2 += cy; x += cx; y += cy;
                    }
                    commands.push({ code: 'C', x1, y1, x2, y2, x, y });
                    lastControlX = x2; lastControlY = y2; cx = x; cy = y;
                } 
                else if (upperCmd === 'S') {
                    if (i + 3 >= tokens.length) break;
                    let x2 = tokens[i++].value, y2 = tokens[i++].value;
                    let x  = tokens[i++].value, y  = tokens[i++].value;
                    if (currCmd === 's') { x2 += cx; y2 += cy; x += cx; y += cy; }
                    let x1 = cx, y1 = cy;
                    if (commands.length > 0) {
                        const prev = commands[commands.length - 1];
                        if (prev.code === 'C') { x1 = cx * 2 - lastControlX; y1 = cy * 2 - lastControlY; }
                    }
                    commands.push({ code: 'C', x1, y1, x2, y2, x, y });
                    lastControlX = x2; lastControlY = y2; cx = x; cy = y;
                } 
                else if (upperCmd === 'Q') {
                    if (i + 3 >= tokens.length) break;
                    let x1 = tokens[i++].value, y1 = tokens[i++].value;
                    let x  = tokens[i++].value, y  = tokens[i++].value;
                    if (currCmd === 'q') { x1 += cx; y1 += cy; x += cx; y += cy; }
                    commands.push({ code: 'Q', x1, y1, x, y });
                    lastControlX = x1; lastControlY = y1; cx = x; cy = y;
                }
                else if (upperCmd === 'A') {
                    if (i + 6 >= tokens.length) break;
                    const rx = Math.abs(tokens[i++].value);
                    const ry = Math.abs(tokens[i++].value);
                    const xAxisRotation = tokens[i++].value;
                    const largeArcFlag = tokens[i++].value;
                    const sweepFlag = tokens[i++].value;
                    let x = tokens[i++].value;
                    let y = tokens[i++].value;
                    
                    if (currCmd === 'a') {
                        x += cx;
                        y += cy;
                    }
                    
                    const bezierSegs = arcToCubicCurves(cx, cy, rx, ry, xAxisRotation, largeArcFlag, sweepFlag, x, y);
                    bezierSegs.forEach(seg => {
                        commands.push(seg);
                    });
                    
                    cx = x;
                    cy = y;
                    lastControlX = cx;
                    lastControlY = cy;
                }
                else i++;
            }
            return commands;
        }

        // --- 3. OOXML Path 產生器 ---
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

        // --- 4. 基本幾何轉 Path 函數 ---
        function circleToPath(cx, cy, r) {
            const k = 0.552284749831 * r;
            return `M ${cx - r} ${cy} ` +
                   `C ${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} ` +
                   `C ${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} ` +
                   `C ${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} ` +
                   `C ${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} Z`;
        }

        function ellipseToPath(cx, cy, rx, ry) {
            const kx = 0.552284749831 * rx;
            const ky = 0.552284749831 * ry;
            return `M ${cx - rx} ${cy} ` +
                   `C ${cx - rx} ${cy - ky} ${cx - kx} ${cy - ry} ${cx} ${cy - ry} ` +
                   `C ${cx + kx} ${cy - ry} ${cx + rx} ${cy - ky} ${cx + rx} ${cy} ` +
                   `C ${cx + rx} ${cy + ky} ${cx + kx} ${cy + ry} ${cx} ${cy + ry} ` +
                   `C ${cx - kx} ${cy + ry} ${cx - rx} ${cy + ky} ${cx - rx} ${cy} Z`;
        }

        function rectToPath(x, y, w, h, rx, ry) {
            rx = Math.min(rx, w / 2);
            ry = Math.min(ry, h / 2) || rx;
            if (rx === 0 && ry === 0) {
                return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
            }
            return `M ${x + rx} ${y} ` +
                   `L ${x + w - rx} ${y} ` +
                   `Q ${x + w} ${y} ${x + w} ${y + ry} ` +
                   `L ${x + w} ${y + h - ry} ` +
                   `Q ${x + w} ${y + h} ${x + w - rx} ${y + h} ` +
                   `L ${x + rx} ${y + h} ` +
                   `Q ${x} ${y + h} ${x} ${y + h - ry} ` +
                   `L ${x} ${y + ry} ` +
                   `Q ${x} ${y} ${x + rx} ${y} Z`;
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

        function resolveColor(computedVal, attrVal) {
            let colorStr = computedVal || attrVal || '';
            if (colorStr.trim().startsWith('var(')) {
                colorStr = attrVal || computedVal || '';
            }
            if (!colorStr || colorStr === 'none' || colorStr === 'transparent') {
                return { hex: 'none', alpha: 1 };
            }
            colorStr = colorStr.trim();
            if (colorStr.startsWith('#')) {
                let hex = colorStr.replace('#', '');
                if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
                return { hex: hex.toUpperCase(), alpha: 1 };
            }
            const rgbMatch = colorStr.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/i);
            if (rgbMatch) {
                const r = parseInt(rgbMatch[1]).toString(16).padStart(2, '0');
                const g = parseInt(rgbMatch[2]).toString(16).padStart(2, '0');
                const b = parseInt(rgbMatch[3]).toString(16).padStart(2, '0');
                const alpha = rgbMatch[4] !== undefined ? parseFloat(rgbMatch[4]) : 1;
                return { hex: (r + g + b).toUpperCase(), alpha };
            }
            const colors = {
                white: 'FFFFFF', black: '000000', red: 'FF0000', green: '00FF00', blue: '0000FF',
                yellow: 'FFFF00', gray: '808080', silver: 'C0C0C0', gold: 'FFD700', orange: 'FFA500'
            };
            if (colors[colorStr.toLowerCase()]) {
                return { hex: colors[colorStr.toLowerCase()], alpha: 1 };
            }
            return { hex: 'none', alpha: 1 };
        }

        function getAbsoluteCTM(el) {
            try {
                return el.getCTM() || svg.createSVGMatrix();
            } catch(e) {
                return svg.createSVGMatrix();
            }
        }

        function getImmediateGroup(node) {
            let curr = node;
            let immediateG = null;
            while (curr && curr.parentElement && curr.parentElement.tagName.toLowerCase() !== 'svg') {
                if (curr.parentElement.tagName.toLowerCase() === 'g') {
                    immediateG = curr.parentElement;
                }
                curr = curr.parentElement;
            }
            return immediateG;
        }

        // 解析 <linearGradient>/<radialGradient> 為停駐點、角度與放射中心（填色與描邊共用）
        function parseGradient(gradEl, node) {
            const stops = [];
            gradEl.querySelectorAll('stop').forEach(stop => {
                const stopStyle = window.getComputedStyle(stop);
                const resolvedStop = resolveColor(stopStyle.stopColor, stop.getAttribute('stop-color'));
                const offsetRaw = stop.getAttribute('offset') || '0';
                let offsetNum = 0;
                if (offsetRaw.endsWith('%')) {
                    offsetNum = parseFloat(offsetRaw) / 100;
                } else {
                    offsetNum = parseFloat(offsetRaw);
                }
                if (isNaN(offsetNum)) offsetNum = 0;

                stops.push({
                    offset: offsetNum,
                    color: resolvedStop.hex,
                    opacity: parseFloat(stop.getAttribute('stop-opacity') || stopStyle.stopOpacity || '1') * resolvedStop.alpha
                });
            });
            
            let angle = 90;
            let typeGradient = 'linear';
            let focus = null;
            const isRadial = gradEl.tagName.toLowerCase() === 'radialgradient';
            if (isRadial) {
                typeGradient = 'radial';
                // 將 cx/cy/r/fx/fy 換算為外框比例座標（0~1）；userSpaceOnUse 以元素外框換算
                const userSpace = gradEl.getAttribute('gradientUnits') === 'userSpaceOnUse';
                let bbox = { x: 0, y: 0, width: 1, height: 1 };
                if (userSpace) { try { bbox = node.getBBox(); } catch (e) {} }
                const frac = (name, def, origin, size) => {
                    const raw = gradEl.getAttribute(name);
                    const v = parseFloat(raw);
                    if (raw === null || isNaN(v)) return def;
                    if (raw.trim().endsWith('%')) return v / 100;
                    return userSpace ? (v - origin) / (size || 1) : v;
                };
                const clamp01 = v => Math.min(1, Math.max(0, v));
                const cx = frac('cx', 0.5, bbox.x, bbox.width);
                const cy = frac('cy', 0.5, bbox.y, bbox.height);
                const r = frac('r', 0.5, 0, userSpace ? (bbox.width + bbox.height) / 2 : 1);
                // PPT 只有一個中心點，以焦點（亮點位置）為準
                focus = { x: clamp01(frac('fx', cx, bbox.x, bbox.width)), y: clamp01(frac('fy', cy, bbox.y, bbox.height)) };

                // PPT 的 circle 漸層從中心延伸到最遠的外框角落，SVG 則在半徑 r 結束；
                // 縮放 offset 讓兩者在同一個距離收在同一個顏色。
                // 焦點偏離圓心時，SVG 在遠側要多走「焦點到圓心」的距離才到邊緣，以遠側為準
                const reach = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]]
                    .map(([px, py]) => Math.hypot(px - focus.x, py - focus.y)));
                const farEdge = r + Math.hypot(focus.x - cx, focus.y - cy);
                const scale = reach > 0 ? farEdge / reach : 1;
                stops.forEach(st => { st.offset = Math.min(1, st.offset * scale); });
                const last = stops[stops.length - 1];
                if (last && last.offset < 1) stops.push({ ...last, offset: 1 });
            } else if (gradEl.tagName.toLowerCase() === 'lineargradient') {
                const x1 = parseFloat(gradEl.getAttribute('x1') || '0');
                const y1 = parseFloat(gradEl.getAttribute('y1') || '0');
                const x2 = parseFloat(gradEl.getAttribute('x2') || (gradEl.getAttribute('x2') === null ? '1' : '100'));
                const y2 = parseFloat(gradEl.getAttribute('y2') || '0');
                const dy = y2 - y1;
                const dx = x2 - x1;
                // OOXML <a:lin ang> 與 SVG 同為 0°=左→右、順時針遞增，可直接沿用
                angle = Math.round(Math.atan2(dy, dx) * 180 / Math.PI);
                if (angle < 0) angle += 360;
                if (angle >= 360) angle -= 360;
            }
            
            return { typeGradient, angle, focus, stops };
        }

        // 漸層 → DrawingML <a:gradFill>；opacity 為元素本身的 fill/stroke 透明度
        function gradientToXml(info, opacity = 1) {
            let xml = `<a:gradFill rotWithShape="1"><a:gsLst>`;
            info.stops.forEach(st => {
                let offsetVal = st.offset;
                if (isNaN(offsetVal) || offsetVal === undefined || offsetVal === null) offsetVal = 0;
                const pos = Math.round(offsetVal * 100000);
                const finalOpacity = (st.opacity !== undefined ? st.opacity : 1) * (opacity !== undefined ? opacity : 1);
                const alphaXml = finalOpacity < 1 ? `<a:alpha val="${Math.round(finalOpacity * 100000)}"/>` : '';
                xml += `<a:gs pos="${pos}"><a:srgbClr val="${st.color}">${alphaXml}</a:srgbClr></a:gs>`;
            });
            xml += `</a:gsLst>`;

            if (info.typeGradient === 'radial' && info.focus) {
                // fillToRect 的 l/t/r/b 為中心點距外框四邊的比例，四者相同即為正中央
                const { x: fx, y: fy } = info.focus;
                const pct = v => Math.round(v * 100000);
                xml += `<a:path path="circle"><a:fillToRect l="${pct(fx)}" t="${pct(fy)}" r="${pct(1 - fx)}" b="${pct(1 - fy)}"/></a:path></a:gradFill>`;
            } else {
                let angleVal = info.angle;
                if (isNaN(angleVal) || angleVal === undefined || angleVal === null) angleVal = 90;
                xml += `<a:lin ang="${Math.round(angleVal * 60000)}" scaled="1"/></a:gradFill>`;
            }
            return xml;
        }

        const svgChildrenArray = Array.from(svg.children);
        const results = [];
        const placeholders = [];
        let masterPreview = false;

        function traverse(node) {
            const tagName = node.tagName ? node.tagName.toLowerCase() : '';
            if (!tagName) return;

            const grp = tagName === 'text' ? null : getImmediateGroup(node);
            const groupId = grp ? (grp.id || 'grp_' + svgChildrenArray.indexOf(grp)) : null;
            const sourceId = node.id;

            if (node.hasAttribute('data-pptx-master-preview')) {
                masterPreview = true;
                return;
            }
            if (node.hasAttribute('data-pptx-placeholder')) {
                const role = node.getAttribute('data-pptx-placeholder');
                const children = Array.from(node.children);
                const lines = children.length && role === 'body' && children.every(child =>
                    child.localName === 'tspan' && child.children.length === 0) &&
                    Array.from(node.childNodes).every(child => child.nodeType !== 3 || !child.textContent.trim());
                const paragraphs = children.length ? children.map(child => ({
                    text: child.textContent.trim(), level: Number(child.getAttribute('data-pptx-level') || '1')
                })) : [{ text: node.textContent.trim(), level: 1 }];
                placeholders.push({
                    role, paragraphs,
                    valid: tagName === 'text' && node.parentElement === svg && (!children.length || lines)
                });
                return;
            }

            if (node.hasAttribute('data-pptx-native')) {
                results.push({
                    tagName: 'native-data', sourceId,
                    nativeType: node.getAttribute('data-pptx-native'),
                    validGroup: tagName === 'g' && node.parentElement === svg &&
                        window.getComputedStyle(node).transform === 'none',
                    metadata: Array.from(node.children).filter(child => child.localName === 'metadata')
                        .map(child => child.textContent),
                    origin: { x: mapX(0), y: mapY(0) },
                    scale: { x: mapW(1), y: mapH(1) }
                });
                return;
            }

            // ─── 源頭阻絕 (Fail-Fast) ───
            const forbiddenTags = ['filter', 'pattern', 'mask', 'clippath'];
            if (forbiddenTags.includes(tagName)) {
                throw new Error(`[SVG-to-PPTX] 嚴格阻絕: 不支援的標籤 <${tagName}>。請修改 SVG，僅使用實體幾何或多層次實色形狀，禁止使用濾鏡、網格或遮罩！`);
            }

            const ignoreTags = ['defs', 'lineargradient', 'radialgradient', 'stop', 'style', 'metadata', 'svg', 'use'];
            if (ignoreTags.includes(tagName)) return;

            if (tagName === 'g') {
                for (const child of node.children) {
                    traverse(child);
                }
                return;
            }

            const style = window.getComputedStyle(node);
            const rawFillSrc = style.fill || node.getAttribute('fill') || 'none';
            let fill = 'none';
            let isGradient = false;
            let gradientInfo = null;
            let fillExtraOpacity = 1;

            if (rawFillSrc.startsWith('url(')) {
                const gradId = rawFillSrc.substring(4, rawFillSrc.length - 1).replace(/['"]/g, '').replace('#', '');
                const gradEl = document.getElementById(gradId);
                if (gradEl && gradEl.tagName.toLowerCase() === 'pattern') {
                    return; // 跳過使用 pattern 填滿的元素
                }
                isGradient = true;
                if (gradEl) {
                    gradientInfo = parseGradient(gradEl, node);
                    const stops = gradientInfo.stops;
                    
                    if (stops.length > 0) fill = stops[0].color;
                }
            } else {
                const resolvedFill = resolveColor(style.fill, node.getAttribute('fill'));
                fill = resolvedFill.hex;
                fillExtraOpacity = resolvedFill.alpha;
            }

            const rawStrokeSrc = style.stroke || node.getAttribute('stroke') || 'none';
            let stroke = 'none';
            let strokeExtraOpacity = 1;
            let strokeGradient = null;
            if (rawStrokeSrc.startsWith('url(')) {
                const gradId = rawStrokeSrc.substring(4, rawStrokeSrc.length - 1).replace(/['"]/g, '').replace('#', '');
                const gradEl = document.getElementById(gradId);
                if (gradEl && /gradient$/i.test(gradEl.tagName)) {
                    strokeGradient = parseGradient(gradEl, node);
                    if (strokeGradient.stops.length > 0) stroke = strokeGradient.stops[0].color;
                    else strokeGradient = null;
                }
            } else {
                const resolvedStroke = resolveColor(style.stroke, node.getAttribute('stroke'));
                stroke = resolvedStroke.hex;
                strokeExtraOpacity = resolvedStroke.alpha;
            }

            // 描邊寬度要乘上元素與祖先群組 transform 的縮放（scale(2) 的線條要變 2 倍粗）
            let transformScale = 1;
            for (let n = node; n && n !== svg; n = n.parentElement) {
                const t = n.transform && n.transform.baseVal && n.transform.baseVal.consolidate();
                if (t) transformScale *= Math.sqrt(Math.abs(t.matrix.a * t.matrix.d - t.matrix.b * t.matrix.c));
            }
            const strokeWidth = parseFloat(node.getAttribute('stroke-width') || style.strokeWidth || '0') * strokeScale * transformScale;

            // 線頭與轉角：對應 DrawingML <a:ln cap> 與 <a:round/>/<a:bevel/>/<a:miter/>
            const capAttr = (node.getAttribute('stroke-linecap') || style.strokeLinecap || 'butt').trim();
            const lineCap = { round: 'rnd', square: 'sq' }[capAttr] || 'flat';
            const joinAttr = (node.getAttribute('stroke-linejoin') || style.strokeLinejoin || 'miter').trim();
            const miterLimit = parseFloat(node.getAttribute('stroke-miterlimit') || style.strokeMiterlimit || '4') || 4;
            const lineJoinXml = joinAttr === 'round' ? '<a:round/>'
                : joinAttr === 'bevel' ? '<a:bevel/>'
                : `<a:miter lim="${Math.round(miterLimit * 100000)}"/>`;
            
            const globalOpacity = parseFloat(node.getAttribute('opacity') || style.opacity || '1');
            const fillOpacityAttr = node.getAttribute('fill-opacity') || style.fillOpacity;
            const fillOpacity = (fillOpacityAttr !== null && fillOpacityAttr !== undefined ? parseFloat(fillOpacityAttr) : 1) * globalOpacity * fillExtraOpacity;
            const strokeOpacityAttr = node.getAttribute('stroke-opacity') || style.strokeOpacity;
            const strokeOpacity = (strokeOpacityAttr !== null && strokeOpacityAttr !== undefined ? parseFloat(strokeOpacityAttr) : 1) * globalOpacity * strokeExtraOpacity;

            const dashArray = node.getAttribute('stroke-dasharray') || style.strokeDasharray || 'none';
            let isDashed = (dashArray !== 'none' && dashArray.trim() !== '');

            if (tagName === 'line' && (node.hasAttribute('data-pptx-from') || node.hasAttribute('data-pptx-to'))) {
                const matrix = getAbsoluteCTM(node);
                const point = (x, y) => {
                    const pt = new DOMPoint(x.baseVal.value, y.baseVal.value).matrixTransform(matrix);
                    return { x: mapXFromViewport(pt.x), y: mapYFromViewport(pt.y) };
                };
                const start = point(node.x1, node.y1);
                const end = point(node.x2, node.y2);
                results.push({
                    tagName: 'connector', sourceId, groupId,
                    from: node.getAttribute('data-pptx-from'), to: node.getAttribute('data-pptx-to'),
                    topLevel: node.parentElement === svg, start, end,
                    x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
                    w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y),
                    fill: 'none', stroke, strokeWidth, strokeOpacity, isDashed, lineCap,
                    solidStroke: !rawStrokeSrc.startsWith('url(')
                });
                return;
            }

            let d = '';
            let isPathType = false;

            // 終極虛線高保真還原：將所有虛線在瀏覽器端轉換為由密集實線段拼裝成的複合 path 幾何
            if (isDashed && typeof node.getTotalLength === 'function') {
                try {
                    const totalLength = node.getTotalLength();
                    const pattern = dashArray.split(/[\s,]+/).map(Number).filter(n => !isNaN(n) && n > 0);
                    if (pattern.length > 0 && totalLength > 0) {
                        let dashD = '';
                        let curr = 0;
                        let draw = true;
                        let pIdx = 0;
                        let iterations = 0;
                        while (curr < totalLength && iterations < 1500) {
                            iterations++;
                            let seg = pattern[pIdx];
                            if (curr + seg > totalLength) seg = totalLength - curr;
                            if (draw && seg > 0.1) {
                                const startPt = node.getPointAtLength(curr);
                                const endPt = node.getPointAtLength(curr + seg);
                                dashD += `M ${startPt.x.toFixed(2)} ${startPt.y.toFixed(2)} L ${endPt.x.toFixed(2)} ${endPt.y.toFixed(2)} `;
                            }
                            curr += seg;
                            draw = !draw;
                            pIdx = (pIdx + 1) % pattern.length;
                        }
                        if (dashD) {
                            d = dashD;
                            isPathType = true;
                            isDashed = false;
                        }
                    }
                } catch (e) {
                    console.error('Error generating dashed path:', e);
                }
            }

            if (!d) {
                if (tagName === 'path') {
                    d = node.getAttribute('d') || '';
                    isPathType = true;
                } else if (tagName === 'line') {
                    const x1 = parseFloat(node.getAttribute('x1') || '0');
                    const y1 = parseFloat(node.getAttribute('y1') || '0');
                    const x2 = parseFloat(node.getAttribute('x2') || '0');
                    const y2 = parseFloat(node.getAttribute('y2') || '0');
                    d = `M ${x1} ${y1} L ${x2} ${y2}`;
                    isPathType = true;
                } else if (tagName === 'circle') {
                    const cx = parseFloat(node.getAttribute('cx') || '0');
                    const cy = parseFloat(node.getAttribute('cy') || '0');
                    const r = parseFloat(node.getAttribute('r') || '0');
                    d = circleToPath(cx, cy, r);
                    isPathType = true;
                } else if (tagName === 'ellipse') {
                    const cx = parseFloat(node.getAttribute('cx') || '0');
                    const cy = parseFloat(node.getAttribute('cy') || '0');
                    const rx = parseFloat(node.getAttribute('rx') || '0');
                    const ry = parseFloat(node.getAttribute('ry') || '0');
                    d = ellipseToPath(cx, cy, rx, ry);
                    isPathType = true;
                } else if (tagName === 'rect') {
                    const x = parseFloat(node.getAttribute('x') || '0');
                    const y = parseFloat(node.getAttribute('y') || '0');
                    const w = parseFloat(node.getAttribute('width') || '0');
                    const h = parseFloat(node.getAttribute('height') || '0');
                    const rx = node.getAttribute('rx') ? parseFloat(node.getAttribute('rx')) : 0;
                    const ry = node.getAttribute('ry') ? parseFloat(node.getAttribute('ry')) : 0;
                    d = rectToPath(x, y, w, h, rx, ry);
                    isPathType = true;
                } else if (tagName === 'polygon') {
                    const pts = node.getAttribute('points') || '';
                    d = pointsToPath(pts, true);
                    isPathType = true;
                } else if (tagName === 'polyline') {
                    const pts = node.getAttribute('points') || '';
                    d = pointsToPath(pts, false);
                    isPathType = true;
                } else if (tagName === 'image') {
                    const href = node.getAttribute('href') || node.getAttribute('xlink:href') || '';
                    let x = parseFloat(node.getAttribute('x') || '0');
                    let y = parseFloat(node.getAttribute('y') || '0');
                    let w = parseFloat(node.getAttribute('width') || '0');
                    let h = parseFloat(node.getAttribute('height') || '0');

                    let bbox = { x, y, width: w, height: h };
                    try { bbox = node.getBBox(); } catch(e) {}

                    const matrix = getAbsoluteCTM(node);
                    const pt = svg.createSVGPoint();
                    const corners = [
                        { x: bbox.x,            y: bbox.y             },
                        { x: bbox.x + bbox.width, y: bbox.y             },
                        { x: bbox.x,            y: bbox.y + bbox.height },
                        { x: bbox.x + bbox.width, y: bbox.y + bbox.height },
                    ];
                    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                    corners.forEach(c => {
                        pt.x = c.x; pt.y = c.y;
                        const trans = pt.matrixTransform(matrix);
                        const mappedX = mapXFromViewport(trans.x);
                        const mappedY = mapYFromViewport(trans.y);
                        if (mappedX < minX) minX = mappedX;
                        if (mappedY < minY) minY = mappedY;
                        if (mappedX > maxX) maxX = mappedX;
                        if (mappedY > maxY) maxY = mappedY;
                    });

                    const opacity = parseFloat(node.getAttribute('opacity') || style.opacity || '1');

                    results.push({
                        tagName: 'image',
                        href,
                        x: minX,
                        y: minY,
                        w: maxX - minX,
                        h: maxY - minY,
                        transparency: Math.round((1 - opacity) * 100),
                        groupId,
                        sourceId
                    });
                }
            }

            if (tagName === 'text') {
                let bbox = { x: 0, y: 0, width: 0, height: 0 };
                try { bbox = node.getBBox(); } catch(e) {}
                
                const matrix = getAbsoluteCTM(node);
                const pt = svg.createSVGPoint();
                const corners = [
                    { x: bbox.x, y: bbox.y },
                    { x: bbox.x + bbox.width, y: bbox.y },
                    { x: bbox.x, y: bbox.y + bbox.height },
                    { x: bbox.x + bbox.width, y: bbox.y + bbox.height }
                ];
                let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                corners.forEach(c => {
                    pt.x = c.x; pt.y = c.y;
                    const trans = pt.matrixTransform(matrix);
                    const mappedX = mapXFromViewport(trans.x);
                    const mappedY = mapYFromViewport(trans.y);
                    if (mappedX < minX) minX = mappedX;
                    if (mappedY < minY) minY = mappedY;
                    if (mappedX > maxX) maxX = mappedX;
                    if (mappedY > maxY) maxY = mappedY;
                });

                const textAnchor = node.getAttribute('text-anchor') || style.textAnchor || 'start';

                // 取 SVG 實際宣告的字型（含祖先繼承），未宣告或為通用字族時回傳空字串，交由預設字型處理
                const declaredFont = (el) => {
                    const generic = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui'];
                    for (let n = el; n && n.getAttribute; n = n.parentElement) {
                        const v = n.getAttribute('font-family') || (n.style && n.style.fontFamily);
                        if (v) {
                            const first = v.split(',')[0].trim().replace(/^['"]|['"]$/g, '');
                            return generic.includes(first.toLowerCase()) ? '' : first;
                        }
                    }
                    return '';
                };

                const resolveTextClr = (val, attrVal) => {
                    const resolved = resolveColor(val, attrVal);
                    if (resolved.hex === 'none') {
                        // Check if it's a gradient
                        const fillStr = (val || attrVal || '').trim();
                        if (fillStr.startsWith('url(')) {
                            const gradId = fillStr.substring(4, fillStr.length - 1).replace(/['"]/g, '').replace('#', '');
                            const gradEl = document.getElementById(gradId);
                            if (gradEl) {
                                const firstStop = gradEl.querySelector('stop');
                                if (firstStop) {
                                    const stopStyle = window.getComputedStyle(firstStop);
                                    return resolveColor(stopStyle.stopColor, firstStop.getAttribute('stop-color')).hex;
                                }
                            }
                        }
                        return '000000';
                    }
                    return resolved.hex;
                };

                const textRuns = [];
                if (node.childNodes.length === 0) {
                    textRuns.push({
                        text: node.textContent,
                        color: resolveTextClr(style.fill, node.getAttribute('fill'))
                    });
                } else {
                    Array.from(node.childNodes).forEach(child => {
                        if (child.nodeType === Node.TEXT_NODE) {
                            const txt = child.textContent;
                            if (txt) {
                                textRuns.push({
                                    text: txt,
                                    color: resolveTextClr(style.fill, node.getAttribute('fill'))
                                });
                            }
                        } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName.toLowerCase() === 'tspan') {
                            const childStyle = window.getComputedStyle(child);
                            const txt = child.textContent;
                            const tspanFill = child.getAttribute('fill') || childStyle.fill || style.fill || node.getAttribute('fill') || 'none';
                            const stopColorHex = resolveTextClr(childStyle.fill, child.getAttribute('fill') || tspanFill);

                            if (txt) {
                                textRuns.push({
                                    text: txt,
                                    color: stopColorHex,
                                    fontFamily: declaredFont(child),
                                    bold: child.getAttribute('font-weight') === 'bold' || childStyle.fontWeight === 'bold' || parseInt(childStyle.fontWeight) >= 700
                                });
                            }
                        }
                    });
                }
                
                results.push({
                    tagName: 'text',
                    x: minX,
                    y: minY,
                    w: maxX - minX,
                    h: maxY - minY,
                    fill, stroke, strokeWidth, opacity: fillOpacity,
                    isGradient, gradientInfo,
                    textInfo: {
                        content: node.textContent,
                        paragraphs: node.hasAttribute('data-pptx-paragraphs')
                            ? Array.from(node.children, span => span.textContent.trim()) : null,
                        // 段落間距：取各 tspan 的 y 差平均，讓 PowerPoint 行距跟 SVG 預覽一致
                        paragraphGap: (() => {
                            if (!node.hasAttribute('data-pptx-paragraphs')) return null;
                            const ys = Array.from(node.children, span => parseFloat(span.getAttribute('y')));
                            if (ys.length < 2 || ys.some(Number.isNaN)) return null;
                            return (ys[ys.length - 1] - ys[0]) / (ys.length - 1) * fontScale;
                        })(),
                        fontSize: parseFloat(style.fontSize || '16') * fontScale,
                        fontFamily: declaredFont(node),
                        fontWeight: style.fontWeight || 'normal',
                        bold: style.fontWeight === 'bold' || parseInt(style.fontWeight) >= 700 || node.getAttribute('font-weight') === '900',
                        color: fill,
                        textAnchor
                    },
                    textRuns,
                    groupId,
                    sourceId
                });
            } 
            else if (isPathType && d) {
                const rawCmds = parseSvgPath(d);
                const matrix = getAbsoluteCTM(node);
                const pt = svg.createSVGPoint();

                // 檢查是否為無旋轉的完美圓形或橢圓，若是則直接使用 preset ellipse 渲染以維持平滑度
                const isRotated = (Math.abs(matrix.b) > 0.001 || Math.abs(matrix.c) > 0.001);
                const isCirclePreset = !isRotated && (tagName === 'circle' || tagName === 'ellipse') && (dashArray === 'none' || dashArray.trim() === '');

                // 進行 CTM 變換並對位映射到 PPTX 投影片
                const transformedCmds = rawCmds.map(cmd => {
                    const newCmd = { ...cmd };
                    if (newCmd.x !== undefined && newCmd.y !== undefined) {
                        pt.x = newCmd.x; pt.y = newCmd.y;
                        const trans = pt.matrixTransform(matrix);
                        newCmd.x = mapXFromViewport(trans.x);
                        newCmd.y = mapYFromViewport(trans.y);
                    }
                    if (newCmd.x1 !== undefined && newCmd.y1 !== undefined) {
                        pt.x = newCmd.x1; pt.y = newCmd.y1;
                        const trans = pt.matrixTransform(matrix);
                        newCmd.x1 = mapXFromViewport(trans.x);
                        newCmd.y1 = mapYFromViewport(trans.y);
                    }
                    if (newCmd.x2 !== undefined && newCmd.y2 !== undefined) {
                        pt.x = newCmd.x2; pt.y = newCmd.y2;
                        const trans = pt.matrixTransform(matrix);
                        newCmd.x2 = mapXFromViewport(trans.x);
                        newCmd.y2 = mapYFromViewport(trans.y);
                    }
                    return newCmd;
                });

                let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                transformedCmds.forEach(cmd => {
                    ['x', 'x1', 'x2'].forEach(k => {
                        if (cmd[k] !== undefined) {
                            if (cmd[k] < minX) minX = cmd[k];
                            if (cmd[k] > maxX) maxX = cmd[k];
                        }
                    });
                    ['y', 'y1', 'y2'].forEach(k => {
                        if (cmd[k] !== undefined) {
                            if (cmd[k] < minY) minY = cmd[k];
                            if (cmd[k] > maxY) maxY = cmd[k];
                        }
                    });
                });

                if (minX === Infinity || maxX === -Infinity) return;

                const rootX = minX;
                const rootY = minY;
                const rootW = Math.max(1, maxX - minX);
                const rootH = Math.max(1, maxY - minY);

                const OOXML_MAX_COORD = 27273042;
                const maxDimPx = Math.max(rootW, rootH);
                // 動態縮小 scale，確保 maxDimPx * scale <= OOXML_MAX_COORD
                const COORD_SCALE = maxDimPx > 0
                    ? Math.min(1000, Math.floor(OOXML_MAX_COORD / maxDimPx))
                    : 1000;

                const wInt = Math.min(OOXML_MAX_COORD, Math.max(10, Math.round(rootW * COORD_SCALE)));
                const hInt = Math.min(OOXML_MAX_COORD, Math.max(10, Math.round(rootH * COORD_SCALE)));
                
                const localCmds = transformedCmds.map(cmd => {
                    const newCmd = { ...cmd };
                    ['x', 'y', 'x1', 'y1', 'x2', 'y2'].forEach(k => {
                        if (newCmd[k] !== undefined) {
                            const isX = k.startsWith('x');
                            const origin = isX ? rootX : rootY;
                            const limit = isX ? wInt : hInt;
                            let val = Math.round((cmd[k] - origin) * COORD_SCALE);
                            // 確保座標為非負數且在 wInt/hInt 邊界範圍內，防止 PPT 毀損
                            newCmd[k] = Math.max(0, Math.min(limit, val));
                        }
                    });
                    return newCmd;
                });
                const ooxmlCmdsXml = commandsToOoxmlPath(localCmds);

                let custGeomXml = '';
                if (ooxmlCmdsXml) {
                    custGeomXml = `<a:custGeom>` +
                        `<a:avLst/>` +
                        `<a:gdLst/>` +
                        `<a:ahLst/>` +
                        `<a:cxnLst/>` +
                        `<a:rect l="0" t="0" r="${wInt}" b="${hInt}"/>` +
                        `<a:pathLst>` +
                        `<a:path w="${wInt}" h="${hInt}" fill="norm">${ooxmlCmdsXml}</a:path>` +
                        `</a:pathLst>` +
                        `</a:custGeom>`;
                }

                const gradFillXml = isGradient && gradientInfo ? gradientToXml(gradientInfo, fillOpacity) : '';
                const strokeGradXml = strokeGradient ? gradientToXml(strokeGradient, strokeOpacity) : '';

                results.push({
                    tagName: 'path',
                    x: rootX,
                    y: rootY,
                    w: rootW,
                    h: rootH,
                    fill, stroke, strokeWidth, 
                    fillOpacity, strokeOpacity,
                    isDashed,
                    isGradient, gradientInfo,
                    custGeomXml,
                    gradFillXml,
                    strokeGradXml,
                    lineCap,
                    lineJoinXml,
                    isCirclePreset,
                    groupId,
                    sourceId,
                    isConnectionTarget: node.parentElement === svg &&
                        (tagName === 'rect' || tagName === 'circle' || tagName === 'ellipse') &&
                        (dashArray === 'none' || !dashArray.trim()) && !isRotated &&
                        matrix.a > 0 && matrix.d > 0 && maxX > minX && maxY > minY
                });
            }

            if (tagName !== 'text') {
                for (const child of node.children) traverse(child);
            }
        }

        for (const child of svg.children) traverse(child);

        return {
            viewBox: { width: svgW, height: svgH },
            elements: results,
            placeholders,
            masterPreview,
            invalidConnectorTag: svg.querySelector('[data-pptx-from]:not(line), [data-pptx-to]:not(line)')?.localName
        };
    }, layout); // 傳遞 layout 參數進瀏覽器環境

    await page.close();

    // 如果是內部啟動的瀏覽器則將其關閉
    if (localBrowser) {
        await localBrowser.close();
    }

    if (!parsedData || !parsedData.elements) {
        return { replacements: {}, objectNames: new Map(), connections: [], placeholders: new Map(),
            shapeCount: 0, nextPathCount: startPathCount };
    }
    if (parsedData.invalidConnectorTag) {
        throw new Error(`${svgPath}: 連接線屬性只能用在 <line>，目前用在 <${parsedData.invalidConnectorTag}>。`);
    }
    const placeholders = new Map();
    for (const { role, paragraphs, valid } of parsedData.placeholders) {
        if (!valid || !['title', 'body'].includes(role) || placeholders.has(role)) {
            throw new Error(`${svgPath}: 母片預留位置須為頂層 <text>。title、body 各一個，分段時只可在 body 使用純文字 <tspan>。`);
        }
        if (paragraphs.some(({ level }) => !Number.isInteger(level) || level < 1 || level > 9)) {
            throw new Error(`${svgPath}: data-pptx-level 須為 1 至 9 的整數。`);
        }
        placeholders.set(role, paragraphs);
    }

    // 3. 一一對應並生成 PowerPoint 原生物件
    const W_IN = slideLayout.W_IN || 13.33;
    const H_IN = slideLayout.H_IN || 7.5;
    const W_PX = slideLayout.W_PX || 1920;
    const H_PX = slideLayout.H_PX || 1080;

    const toInX = (x) => x * W_IN / W_PX;
    const toInY = (y) => y * H_IN / H_PX;
    const toInW = (w) => Math.max(0.005, w * W_IN / W_PX);
    const toInH = (h) => Math.max(0.005, h * H_IN / H_PX);

    const replacements = {};
    const objectNames = new Map();
    const objectKinds = new Map();
    const specialObjects = [];
    const targetNames = new Map();
    const connectors = [];
    let pathCount = startPathCount;
    let shapeCount = 0;
    const projectPath = path.dirname(path.dirname(svgPath));

    for (let index = 0; index < parsedData.elements.length; index++) {
        const elem = parsedData.elements[index];
        const { tagName, x, y, w, h, fill, stroke, strokeWidth, textInfo, textRuns, custGeomXml, isGradient, gradientInfo, fillOpacity, strokeOpacity, isDashed, groupId } = elem;
        const previousShapeCount = shapeCount;

        // 加強版命名：結合 elementId 確保全域唯一性，並保留 GRP_ 標記供群組化
        let finalObjectName = groupId ? `GRP_${elementId}_${groupId}_MEMBER_${index}` : `ITEM_${elementId}_${index}`;
        if (isGradient && gradientInfo && gradientInfo.typeGradient === 'radial') {
            finalObjectName += `_RADIALGRAD_`;
        }
        if (tagName === 'native-data') {
            if (!elem.validGroup) {
                throw new Error(`${svgPath} #${elem.sourceId}: data-pptx-native 須標記未套用 transform 的頂層 <g>。`);
            }
            if (SPECIAL_NATIVE_TYPES.has(elem.nativeType)) {
                const placeholderName = `SPECIAL_${elem.nativeType.toUpperCase()}_${pathCount++}`;
                const descriptor = parseSpecialNativeObject(
                    slide, pres, elem, { W_PX, H_PX, W_IN, H_IN },
                    placeholderName, svgPath, projectPath
                );
                specialObjects.push(descriptor);
                objectNames.set(placeholderName, elem.sourceId);
                objectKinds.set(elem.sourceId, elem.nativeType);
                shapeCount++;
                continue;
            }
            addNativeDataObject(slide, pres, elem, { W_PX, H_PX, W_IN, H_IN },
                finalObjectName, svgPath, DEFAULT_FONT);
            objectNames.set(finalObjectName, elem.sourceId);
            objectKinds.set(elem.sourceId, elem.nativeType);
            shapeCount++;
            continue;
        }

        const shapeOpts = {
            x: toInX(x),
            y: toInY(y),
            w: toInW(w),
            h: toInH(h),
            objectName: finalObjectName
        };

        // 投影片邊界守衛（最後防線）- 排除剛好滿版 1920x1080 的背景元素
        const maxAllowedW = W_IN * 2.0;
        const maxAllowedH = H_IN * 2.0;
        const isFullPageBg = Math.abs(w - W_PX) < 50 && Math.abs(h - H_PX) < 50;
        if (!isFullPageBg && (shapeOpts.w > maxAllowedW || shapeOpts.h > maxAllowedH)) {
            if (tagName === 'connector') {
                throw new Error(`${svgPath}: 連接線 ${elem.sourceId || index + 1} 超出轉換尺寸限制。`);
            }
            console.warn(`  [BOUNDARY GUARD] ${finalObjectName} 尺寸超出投影片 (${shapeOpts.w} x ${shapeOpts.h} IN)，已自動略過`);
            continue;
        }

        if (fill === 'none') {
            shapeOpts.fill = { type: 'none' };
        } else if (isGradient && gradientInfo) {
            shapeOpts.fill = {
                type: 'gradient',
                typeGradient: gradientInfo.typeGradient || 'linear',
                angle: gradientInfo.angle,
                stops: gradientInfo.stops.map(st => ({
                    offset: st.offset,
                    color: st.color,
                    transparency: st.opacity !== undefined ? Math.round((1 - st.opacity) * 100) : 0
                }))
            };
        } else {
            const transVal = fillOpacity !== undefined ? Math.round((1 - fillOpacity) * 100) : 0;
            shapeOpts.fill = { 
                color: fill,
                transparency: Math.min(100, Math.max(0, transVal))
            };
        }

        if (stroke !== 'none' && strokeWidth > 0) {
            const lineTransVal = strokeOpacity !== undefined ? Math.round((1 - strokeOpacity) * 100) : 0;
            shapeOpts.line = {
                color: stroke,
                width: Math.max(0.5, strokeWidth * 0.5), // 字體大小或邊線通常轉換後會稍大，乘 0.5 校準
                transparency: Math.min(100, Math.max(0, lineTransVal)),
                dashType: isDashed ? 'dash' : 'solid'
            };
        } else {
            // 強制消除幽靈邊框 (Ghost Border fix)
            shapeOpts.line = { type: 'none', width: 0 };
        }

        // 3.1 文字元素 (text)
        if (tagName === 'connector') {
            if (!elem.topLevel || stroke === 'none' || !(strokeWidth > 0) || !elem.solidStroke) {
                throw new Error(`${svgPath}: 連接線 ${elem.sourceId || index + 1} 必須是頂層 <line> 並設定實色描邊。`);
            }
            if (w === 0 && h === 0) {
                throw new Error(`${svgPath}: 連接線 ${elem.sourceId || index + 1} 的起點與終點重合。`);
            }
            slide.addShape(pres.ShapeType.line, {
                ...shapeOpts, w: toInX(w), h: toInY(h),
                flipH: elem.end.x < elem.start.x, flipV: elem.end.y < elem.start.y
            });
            connectors.push({ ...elem, objectName: shapeOpts.objectName });
            shapeCount++;
        } else if (tagName === 'text' && textInfo) {
            const fontSizePt = Math.max(8, textInfo.fontSize * 0.5); // 將 px 轉 pt，通常為 0.5 倍
            
            let alignVal = 'left';
            if (textInfo.textAnchor === 'middle') alignVal = 'center';
            else if (textInfo.textAnchor === 'end') alignVal = 'right';

            // 基於文字對齊與寬度係數的座標對齊
            const rawW = w;
            const rawH = h;
            const boxW = rawW * 1.4;
            const boxH = rawH * 1.25;

            let boxX = x;
            if (textInfo.textAnchor === 'middle') {
                const centerX = x + rawW / 2;
                boxX = centerX - (boxW / 2);
            } else if (textInfo.textAnchor === 'end') {
                const rightX = x + rawW;
                boxX = rightX - boxW;
            }

            const boxY = y - (textInfo.fontSize * 0.08);

            let textObjectName = finalObjectName;
            if (isGradient && gradientInfo) {
                const textGradPlaceholder = `TEXT_GRAD_${pathCount++}`;
                textObjectName = textGradPlaceholder;
                
                let gradFillXml = `<a:gradFill rotWithShape="1">` +
                    `<a:gsLst>`;
                gradientInfo.stops.forEach(st => {
                    let offsetVal = st.offset;
                    if (isNaN(offsetVal) || offsetVal === undefined || offsetVal === null) offsetVal = 0;
                    const pos = Math.round(offsetVal * 100000);
                    const finalOpacity = st.opacity !== undefined ? (st.opacity * (fillOpacity !== undefined ? fillOpacity : 1)) : (fillOpacity !== undefined ? fillOpacity : 1);
                    let alphaXml = '';
                    if (finalOpacity < 1) {
                        alphaXml = `<a:alpha val="${Math.round(finalOpacity * 100000)}"/>`;
                    }
                    gradFillXml += `<a:gs pos="${pos}"><a:srgbClr val="${st.color}">${alphaXml}</a:srgbClr></a:gs>`;
                });
                gradFillXml += `</a:gsLst>`;
                
                let angleVal = gradientInfo.angle;
                if (isNaN(angleVal) || angleVal === undefined || angleVal === null) angleVal = 90;
                const angVal = Math.round(angleVal * 60000);
                
                gradFillXml += `<a:lin ang="${angVal}" scaled="1"/>` +
                    `</a:gradFill>`;
                
                replacements[textGradPlaceholder] = gradFillXml;
            }

            const textOpts = {
                x: toInX(boxX),
                y: toInY(boxY), 
                w: toInW(boxW), 
                h: toInH(boxH),
                fontSize: fontSizePt,
                fontFace: textInfo.fontFamily || DEFAULT_FONT,
                bold: textInfo.bold,
                align: alignVal,
                margin: 0,
                wrap: false,
                valign: 'middle',
                objectName: textObjectName
            };
            // fill-opacity / opacity → 文字透明度（例如 opacity 4~8% 的背景錨點字）
            const textOpacity = elem.opacity !== undefined ? elem.opacity : 1;
            if (textOpacity < 1) textOpts.transparency = Math.min(100, Math.max(0, Math.round((1 - textOpacity) * 100)));

            if (textInfo.paragraphs) {
                if (!textInfo.paragraphs.length || textInfo.paragraphs.some(text => !text))
                    throw new Error(`${svgPath}: data-pptx-paragraphs 需要非空的 tspan 段落。`);
                textOpts.color = textInfo.color !== 'none' ? textInfo.color : '000000';
                if (textInfo.paragraphGap > 0) textOpts.lineSpacing = textInfo.paragraphGap * 0.5;
                slide.addText(textInfo.paragraphs.join('\n'), textOpts);
            } else if (textRuns && textRuns.length > 1) {
                const runs = textRuns.map(run => ({
                    text: run.text,
                    options: {
                        color: run.color,
                        bold: run.bold !== undefined ? run.bold : textInfo.bold,
                        fontFace: run.fontFamily || textInfo.fontFamily || DEFAULT_FONT,
                        ...(textOpts.transparency ? { transparency: textOpts.transparency } : {})
                    }
                }));
                // pptxgenjs 會把外層 bold 套到每個 run，run 設 false 也蓋不掉；多段文字時字重只交給各個 run
                delete textOpts.bold;
                slide.addText(runs, textOpts);
            } else {
                textOpts.color = textInfo.color !== 'none' ? textInfo.color : '000000';
                slide.addText(textInfo.content, textOpts);
            }
            shapeOpts.objectName = textObjectName;
            shapeCount++;
        }
        
        // 3.2 向量幾何路徑元素 (path)
        else if (tagName === 'path') {
            if (elem.isCirclePreset) {
                // 直接使用 PPTX 原生 ellipse Preset Shape，避免 custGeom Bezier 曲線造成的鋸齒變形
                if (elem.gradFillXml || elem.strokeGradXml) {
                    // pptxgenjs 不支援漸層：先以首色實色佔位，後處理時再替換為 gradFill
                    const placeholderName = `${finalObjectName}_GRAD_ELLIPSE_${pathCount++}`;
                    shapeOpts.objectName = placeholderName;
                    if (elem.gradFillXml) shapeOpts.fill = { color: gradientInfo.stops[0].color };
                    replacements[placeholderName] = {
                        custGeomXml: '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>',
                        gradFillXml: elem.gradFillXml,
                        strokeGradXml: elem.strokeGradXml
                    };
                }
                slide.addShape(pres.ShapeType.ellipse, shapeOpts);
                shapeCount++;
            } else {
                if (!custGeomXml) continue;

                const placeholderName = elem.isGradient ? `${finalObjectName}_GRAD_PATH_${pathCount++}` : `${finalObjectName}_PATH_${pathCount++}`;
                shapeOpts.objectName = placeholderName;

                slide.addShape(pres.ShapeType.rect, shapeOpts);
                replacements[placeholderName] = {
                    custGeomXml: elem.custGeomXml,
                    gradFillXml: elem.gradFillXml || '',
                    strokeGradXml: elem.strokeGradXml || '',
                    lineCap: stroke !== 'none' && strokeWidth > 0 ? elem.lineCap : '',
                    lineJoinXml: stroke !== 'none' && strokeWidth > 0 ? elem.lineJoinXml : ''
                };
                shapeCount++;
            }
        }
        
        // 3.3 圖片元素 (image)
        else if (tagName === 'image' && elem.href) {
            let imgPath = '';
            if (elem.href.startsWith('data:image/')) {
                // Base64 處理，解碼寫入臨時目錄
                try {
                    const match = elem.href.match(/^data:image\/(\w+);base64,(.+)$/);
                    if (match) {
                        const ext = match[1];
                        const base64Data = match[2];
                        const tempFile = path.join(getTempImageDir(), `svg_embedded_${Date.now()}_${index}.${ext}`);
                        fs.writeFileSync(tempFile, Buffer.from(base64Data, 'base64'));
                        imgPath = tempFile;
                    }
                } catch (e) {
                    console.error(`  [SVG Engine] ❌ Base64 解碼失敗:`, e);
                }
            } else {
                // 本地相對路徑處理
                const possiblePaths = [
                    path.resolve(path.dirname(svgPath), elem.href),
                    path.resolve(svgPath, '..', '..', 'user_images', path.basename(elem.href)),
                    path.resolve(svgPath, '..', '..', elem.href)
                ];
                for (let p of possiblePaths) {
                    if (fs.existsSync(p)) {
                        imgPath = p;
                        break;
                    }
                }
            }

            if (imgPath && fs.existsSync(imgPath)) {
                const imgOpts = {
                    path: imgPath,
                    x: shapeOpts.x,
                    y: shapeOpts.y,
                    w: shapeOpts.w,
                    h: shapeOpts.h,
                    sizing: { type: 'contain', position: 'center' },
                    objectName: shapeOpts.objectName,
                    ...(elem.transparency !== undefined && { transparency: elem.transparency })
                };
                slide.addImage(imgOpts);
                shapeCount++;
            } else {
                console.warn(`  [SVG Engine] ⚠️ 圖片資源不存在，跳過: ${elem.href}`);
            }
        }

        if (elem.sourceId && shapeCount > previousShapeCount) {
            objectNames.set(shapeOpts.objectName, elem.sourceId);
            const targets = targetNames.get(elem.sourceId) || [];
            targets.push({
                x, y, w, h, objectName: shapeOpts.objectName,
                isConnectionTarget: elem.isConnectionTarget,
                isCirclePreset: elem.isCirclePreset
            });
            targetNames.set(elem.sourceId, targets);
        }
    }

    const sites = {
        top: { x: 0.5, y: 0, custom: 0, ellipse: 0 },
        left: { x: 0, y: 0.5, custom: 1, ellipse: 2 },
        bottom: { x: 0.5, y: 1, custom: 2, ellipse: 4 },
        right: { x: 1, y: 0.5, custom: 3, ellipse: 6 }
    };
    const customSites = '<a:cxnLst>' +
        '<a:cxn ang="3cd4"><a:pos x="hc" y="t"/></a:cxn>' +
        '<a:cxn ang="cd2"><a:pos x="l" y="vc"/></a:cxn>' +
        '<a:cxn ang="cd4"><a:pos x="hc" y="b"/></a:cxn>' +
        '<a:cxn ang="0"><a:pos x="r" y="vc"/></a:cxn></a:cxnLst>';
    const connections = connectors.map(connector => {
        const label = connector.sourceId || connector.objectName;
        const resolve = (reference, point) => {
            const endpoint = /^(.*):(top|left|bottom|right)$/.exec(reference || '');
            if (!endpoint || !endpoint[1]) {
                throw new Error(`${svgPath}: 連接線 ${label} 的端點須使用「物件ID:top|left|bottom|right」。`);
            }
            const [, sourceId, side] = endpoint;
            const targets = targetNames.get(sourceId);
            const target = targets?.[0];
            if (targets?.length !== 1 || !target.isConnectionTarget) {
                throw new Error(`${svgPath}: 連接線 ${label} 的端點 ${reference} 須指向同頁唯一且可連接的頂層矩形、圓形或橢圓形。`);
            }
            const site = sites[side];
            const expectedX = target.x + target.w * site.x;
            const expectedY = target.y + target.h * site.y;
            if (Math.hypot(point.x - expectedX, point.y - expectedY) > 1) {
                throw new Error(`${svgPath}: 連接線 ${label} 的 SVG 線端未對齊 ${reference}。請將端點放在該邊中央。`);
            }
            if (!target.isCirclePreset) {
                const replacement = replacements[target.objectName];
                replacement.custGeomXml = replacement.custGeomXml.replace('<a:cxnLst/>', customSites);
            }
            return { objectName: target.objectName, index: target.isCirclePreset ? site.ellipse : site.custom };
        };
        return {
            objectName: connector.objectName,
            lineCap: connector.lineCap,
            start: resolve(connector.from, connector.start),
            end: resolve(connector.to, connector.end)
        };
    });

    return { replacements, objectNames, objectKinds, specialObjects, connections, placeholders, masterPreview: parsedData.masterPreview,
        shapeCount, nextPathCount: pathCount };
}

module.exports = {
    convertSvgToSlide,
    cleanupTempImages
};
