/**
 * PPT-MAKER Engine (V3.0 Sovereign Render Decision Edition)
 * 職責：全案調度中心。
 *
 * ── V3.0 新增 ──────────────────────────────────────────────────
 * compileManifest(manifestPath):
 *   讀取 AI 在 GATE 2.5 寫下的 render_manifest.json，照單全收。
 *   不做任何渲染路徑判斷 ── 決策者是 AI，engine 只是執行者。
 *
 * ── V2.6 保留（向下相容）───────────────────────────────────────
 * compile(dataList):
 *   舊版自動編譯，保留供 legacy 使用。
 *
 * 座標換算基準 (LAYOUT_WIDE = 13.33" × 7.5"):
 *   toInX = px × 13.33 / 1920
 *   toInY = px × 7.5  / 1080
 *   toPt  = px × 7.5 × 72 / 1080 (≈ px × 0.5)
 */

const fs = require('fs');
const path = require('path');
const PptxGenJS = require('pptxgenjs');
const Harvester = require('./core/harvester');
const SvgPptxEngine = require('./utils/svg_to_pptx_engine');
const { postProcessPptx } = require('./utils/svg_to_ooxml');
const SvgAiPreprocessor = require('./utils/svg_ai_preprocessor');

class Engine {
    constructor() {
        this.projectPath = '';
        this.outputPath = '';
        this.tempDir = '';
    }

    async init(projectPath) {
        this.projectPath = path.resolve(projectPath);
        this.tempDir = path.join(this.projectPath, 'temp_harvest');
        this.outputPath = path.join(this.projectPath, 'outputs');
        
        if (!fs.existsSync(this.tempDir)) fs.mkdirSync(this.tempDir, { recursive: true });
        if (!fs.existsSync(this.outputPath)) fs.mkdirSync(this.outputPath, { recursive: true });
    }

    /**
     * GATE 3: 混合編譯 (Double-track Hybrid Compilation)
     */
    /**
     * [V2.6] CSS customStyle 解析器
     * 從 customStyle 字串萃取 opacity 與 font-family
     */
    _parseCustomStyle(style = '') {
        const result = { opacity: 1 };
        if (!style) return result;
        const opacityMatch = style.match(/opacity\s*:\s*([\d.]+)/);
        if (opacityMatch) result.opacity = parseFloat(opacityMatch[1]);
        return result;
    }

    /**
     * [V2.6] CJK-aware 字體選擇
     * 中文內容強制用 Microsoft JhengHei，避免 Outfit/Inter 渲染亂碼
     */
    _getEffectiveFontFace(content, customStyle = '', optFontFace = '') {
        // [V2.6] 統一使用 Microsoft JhengHei（Windows 內建，支援中英文）
        // 原因：Outfit/Inter/Calibri 等非系統字體在 PowerPoint 中無法渲染
        // Microsoft JhengHei 完整支援：
        //   - CJK 繁體中文 ✓
        //   - Basic Latin (英數) ✓
        //   - 符號與標點 ✓
        return 'Microsoft JhengHei';
    }

    /**
     * [V2.7] 增強型 CSS style => pptxGenJS shape 屬性
     * 支援: solidFill, roundRect, border, opacity, shadow
     */
    _parseCssToShape(style = '', opt = {}) {
        const shape = {};

        // 1. solidFill & Transparency (支援 rgba)
        const rgbaMatch = style.match(/background(?:-color)?\s*:\s*rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/i);
        const hexMatch = style.match(/background(?:-color)?\s*:\s*#([0-9A-Fa-f]{6})/i);
        const whiteMatch = /background(?:-color)?\s*:\s*(white|#fff\b|#ffffff)/i.test(style);

        if (rgbaMatch) {
            const r = parseInt(rgbaMatch[1]).toString(16).padStart(2, '0');
            const g = parseInt(rgbaMatch[2]).toString(16).padStart(2, '0');
            const b = parseInt(rgbaMatch[3]).toString(16).padStart(2, '0');
            shape.fill = { 
                color: (r + g + b).toUpperCase(), 
                transparency: Math.round((1 - parseFloat(rgbaMatch[4])) * 100) 
            };
        } else if (hexMatch) {
            shape.fill = { color: hexMatch[1].toUpperCase() };
        } else if (whiteMatch) {
            shape.fill = { color: 'FFFFFF' };
        }

        // 全域 opacity 疊加
        const opacityMatch = style.match(/opacity\s*:\s*([\d.]+)/);
        if (opacityMatch) {
            const alpha = parseFloat(opacityMatch[1]);
            if (shape.fill) {
                // 如果已有透明度，則進行疊加 (相乘)
                const currentTrans = (shape.fill.transparency || 0) / 100;
                const finalAlpha = (1 - currentTrans) * alpha;
                shape.fill.transparency = Math.round((1 - finalAlpha) * 100);
            } else {
                shape.fill = { type: 'none' };
            }
        }

        // 2. border-radius => rectRadius
        const radiusMatch = style.match(/border-radius\s*:\s*([\d.]+)px/);
        if (radiusMatch) {
            const radiusPx = parseFloat(radiusMatch[1]);
            const minDim = Math.min(opt.w || opt.w_px || 100, opt.h || opt.h_px || 100);
            shape.rectRadius = Math.min(0.5, radiusPx / minDim);
        }

        // 3. border => line (支援單邊邊框拆解)
        const borderMatch = style.match(/(?:^|;)\s*border\s*:\s*([\d.]+)px\s+\w+\s+(rgba\(.*?\)|#?[0-9A-Fa-f]{3,6})/i);
        if (borderMatch) {
            shape.line = this._parseBorderPart(borderMatch[1], borderMatch[2]);
        } else {
            // 偵測單邊邊框
            const sides = ['left', 'right', 'top', 'bottom'];
            shape.borderSides = {};
            let hasSide = false;
            sides.forEach(s => {
                const re = new RegExp(`border-${s}\\s*:\\s*([\\d.]+)px\\s+\\w+\\s+(rgba\\(.*?\\)|#?[0-9A-Fa-f]{3,6})`, 'i');
                const m = style.match(re);
                if (m) {
                    shape.borderSides[s] = this._parseBorderPart(m[1], m[2]);
                    hasSide = true;
                }
            });
            if (!hasSide) delete shape.borderSides;
        }

        // 4. box-shadow => shadow
        // 對比核心映射規則: 透明 91%, 模糊 73pt, 距離 5pt, 角度 90
        const shadowMatch = style.match(/box-shadow\s*:\s*([\d.-]+)px\s+([\d.-]+)px\s+([\d.-]+)px\s+(?:[\d.-]+px\s+)?(rgba\(.*?\)|#?[0-9A-Fa-f]{3,6})/i);
        if (shadowMatch) {
            const offsetX = parseFloat(shadowMatch[1]);
            const offsetY = parseFloat(shadowMatch[2]);
            const blurPx = parseFloat(shadowMatch[3]);
            const colorStr = shadowMatch[4];
            
            let color = '000000';
            let opacity = 0.15;
            
            if (colorStr.startsWith('rgba')) {
                const cm = colorStr.match(/rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/i);
                if (cm) {
                    color = (parseInt(cm[1]).toString(16).padStart(2, '0') + 
                             parseInt(cm[2]).toString(16).padStart(2, '0') + 
                             parseInt(cm[3]).toString(16).padStart(2, '0')).toUpperCase();
                    opacity = parseFloat(cm[4]);
                }
            } else {
                color = colorStr.replace('#', '').toUpperCase();
            }

            // 換算公式 (基於使用者建議與經驗值)
            // CSS Blur -> PPT Blur: 大約 1:1 或 1:3 視效果而定
            // 使用者建議: 24px -> 73pt
            const scale = 73 / 24; 

            shape.shadow = {
                type: 'outer',
                color: color,
                opacity: opacity,
                blur: Math.round(blurPx * scale),
                offset: Math.round(Math.sqrt(offsetX*offsetX + offsetY*offsetY) * 1.5),
                angle: Math.round(Math.atan2(offsetY, offsetX) * 180 / Math.PI)
            };
        }

        return shape;
    }

    _parseBorderPart(widthStr, colorStr) {
        let color = '000000';
        let trans = 0;
        if (colorStr.startsWith('rgba')) {
            const cm = colorStr.match(/rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/i);
            if (cm) {
                color = (parseInt(cm[1]).toString(16).padStart(2, '0') + 
                         parseInt(cm[2]).toString(16).padStart(2, '0') + 
                         parseInt(cm[3]).toString(16).padStart(2, '0')).toUpperCase();
                trans = Math.round((1 - parseFloat(cm[4])) * 100);
            }
        } else {
            color = colorStr.replace('#', '').toUpperCase();
            if (color.length === 3) color = color.split('').map(c => c + c).join('');
        }
        return {
            color: color,
            width: Math.max(1, Math.round(parseFloat(widthStr))),
            transparency: trans
        };
    }

    /**
     * [V2.6] 顏色混合：將帶 opacity 的前景色混合到白色背景
     */
    _blendToWhite(hexColor, opacity) {
        if (opacity >= 1 || !hexColor || hexColor.length < 6) return hexColor;
        try {
            const r = parseInt(hexColor.slice(0, 2), 16);
            const g = parseInt(hexColor.slice(2, 4), 16);
            const b = parseInt(hexColor.slice(4, 6), 16);
            const blendR = Math.round(255 + (r - 255) * opacity);
            const blendG = Math.round(255 + (g - 255) * opacity);
            const blendB = Math.round(255 + (b - 255) * opacity);
            return [blendR, blendG, blendB].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
        } catch (e) { return hexColor; }
    }

    async compileManifest(manifestPath, outputFileName = 'presentation.pptx') {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        console.log(`🏗️ [Engine V3.0] 讀取 AI manifest (${manifest.slides.length} 頁)...`);
        console.log(`   生成者: ${manifest.generatedBy} | 版本: ${manifest.version}`);

        const pres = new PptxGenJS();
        pres.layout = 'LAYOUT_WIDE';

        const W_IN = 13.33, H_IN = 7.5, W_PX = 1920, H_PX = 1080;
        const toInX = (px) => Math.round(px * W_IN / W_PX * 10000) / 10000;
        const toInY = (px) => Math.round(px * H_IN / H_PX * 10000) / 10000;
        const toPt  = (px) => Math.max(8, Math.round(px * H_IN * 72 / H_PX));

        // ShapeType 字串 → pptxgenjs 常數映射表
        const SHAPE_MAP = {
            'RECTANGLE':          'rect',
            'rect':               'rect',
            'ROUNDED_RECTANGLE':  'roundRect',
            'roundRect':          'roundRect',
            'ellipse':            'ellipse',
            'oval':               'ellipse',
            'line':               'line',
            'triangle':           'triangle',
            'diamond':            'diamond',
            'star5':              'star5',
            'star6':              'star6',
            'hexagon':            'hexagon',
        };

        // [V3.1 Fix] 全清截圖快取（不限副檔名）
        if (fs.existsSync(this.tempDir)) {
            const old = fs.readdirSync(this.tempDir);
            old.forEach(f => fs.unlinkSync(path.join(this.tempDir, f)));
            if (old.length > 0) {
                console.log(`🗑️  [Engine V3.1] 全清 temp_harvest 殘留 (${old.length} 檔，防止新舊模式干擾)`);
            }
        }

        const previewUrl = `file://${path.join(this.outputPath, 'preview.html')}`;
        await Harvester.init();

        // 已完成的截圖群組快取（同一 screenshotGroup 只截一次）
        const screenshotGroupCache = {};
        
        // 向量轉換需要的共用變數與生命週期
        const replacements = {};
        let pathCount = 0;
        let sharedBrowser = null;

        try {
            const { chromium } = require('playwright');
            sharedBrowser = await chromium.launch({ headless: true });

            for (const slideData of manifest.slides) {
                const slide = pres.addSlide();
                // 原生白底防禦原則
                slide.background = { color: 'FFFFFF' };
                console.log(`\n📋 [Engine] 第 ${slideData.slideIdx + 1} 頁：${slideData.slideName || ''}`);

                // [V3.1] 預先收集本頁的 SLIDE_BG_COLOR，供 harvestAtmosphereGroup 使用
                const slideBgColor = (slideData.elements.find(e => e.renderAs === 'SLIDE_BG_COLOR')?.color || 'FFFFFF').replace('#', '');

                for (const elem of slideData.elements) {
                    const renderAs = (elem.renderAs || '').toUpperCase().replace(/-/g, '_');
                    switch (renderAs) {

                        // ── 投影片底色 ──────────────────────────────────
                        case 'SLIDE_BG_COLOR': {
                            const bgCol = (elem.color || 'FFFFFF').replace('#', '');
                            slide.background = { color: bgCol || 'FFFFFF' };
                            console.log(`  [BG]  ${elem.id} → slide.background #${bgCol || 'FFFFFF'}`);
                            break;
                        }

                        // ── 程式化向量轉換 ───────────────────────────────
                        case 'PROGRAMMATIC_VECTOR': {
                            const o = elem.ooxml || {};
                            let svgPath = o.path;
                            if (!svgPath) {
                                console.warn(`  [WARN] ${elem.id} 缺少 SVG 路徑`);
                                break;
                            }

                            // 執行 AI 預處理層相容性轉譯
                            try {
                                svgPath = await SvgAiPreprocessor.preprocessSVG(svgPath);
                            } catch (prepErr) {
                                console.warn(`  [WARN] SVG 預處理失敗，使用原始檔案。原因: ${prepErr.message}`);
                            }

                            console.log(`  [VEC] 正在解析並原生化向量圖 ${elem.id} (${svgPath})...`);
                            const layout = {
                                x_px: o.x_px || 0,
                                y_px: o.y_px || 0,
                                w_px: o.w_px || 1920,
                                h_px: o.h_px || 1080
                            };
                            const slideLayout = { W_IN, H_IN, W_PX, H_PX };
                            const result = await SvgPptxEngine.convertSvgToSlide(
                                slide,
                                pres,
                                svgPath,
                                layout,
                                slideLayout,
                                sharedBrowser,
                                elem.id,
                                pathCount
                            );
                            
                            // 合併 replacements
                            Object.assign(replacements, result.replacements);
                            pathCount = result.nextPathCount;
                            console.log(`  [VEC] ✅ 向量圖 ${elem.id} 已分解為 ${result.shapeCount} 個原生物件`);
                            break;
                        }

                        // ── 氛圍層群組截圖（一組共用一張）──────────────
                        case 'SCREENSHOT_ATMOSPHERE': {
                            const group = elem.screenshotGroup;
                            if (!group) { console.warn(`  [WARN] ${elem.id} 缺少 screenshotGroup`); break; }

                            if (!screenshotGroupCache[group]) {
                                const assetPath = path.join(this.outputPath, 'assets', `${group}.png`);
                                if (fs.existsSync(assetPath)) {
                                    slide.addImage({ path: assetPath, x: 0, y: 0, w: W_IN, h: H_IN });
                                    screenshotGroupCache[group] = assetPath;
                                    console.log(`  [ATM] ✅ 使用預截資產: ${group}.png`);
                                } else {
                                    console.warn(`  [ATM] ❌ 找不到預截資產: ${assetPath}`);
                                }
                            } else {
                                console.log(`  [ATM] ⏭️  ${elem.id} 已由群組 ${group} 涵蓋`);
                            }
                            break;
                        }

                        // ── 單一元素精確截圖 ─────────────────────────────
                        case 'SCREENSHOT_SINGLE': {
                            const o = elem.ooxml || {};
                            const assetPath = path.join(this.outputPath, 'assets', `${elem.id}.png`);
                            if (fs.existsSync(assetPath)) {
                                slide.addImage({
                                    path: assetPath,
                                    x: toInX(o.x_px || 0), y: toInY(o.y_px || 0),
                                    w: toInX(o.w_px || 100), h: toInY(o.h_px || 100)
                                });
                                console.log(`  [SGL] ✅ 使用預截資產: ${elem.id}.png`);
                            } else {
                                console.warn(`  [SGL] ❌ 找不到預截資產: ${assetPath}`);
                            }
                            break;
                        }

                        // ── OOXML 原生形狀 ───────────────────────────────
                        case 'OOXML_SHAPE': {
                            const o = elem.ooxml || {};
                            const shapeKey = SHAPE_MAP[o.shapeType] || 'rect';
                            
                            // [V3.1] 主動解析 style 字串中的進階屬性 (陰影、圓角、透明色)
                            const parsed = this._parseCssToShape(o.style || '', o);
                            
                            const shapeOpts = {
                                x: toInX(o.x_px || 0), y: toInY(o.y_px || 0),
                                w: toInX(o.w_px || 100), h: toInY(o.h_px || 100),
                                ...parsed // 覆蓋解析出的屬性 (fill, line, rectRadius, shadow)
                            };

                            // 1. 繪製主體
                            slide.addShape(pres.ShapeType[shapeKey] || pres.ShapeType.rect, shapeOpts);

                            // 2. [V3.1] 處理單邊邊框拆解 (矩形 + 線條)
                            if (parsed.borderSides) {
                                Object.entries(parsed.borderSides).forEach(([side, lineOpt]) => {
                                    const lineShape = {
                                        line: lineOpt,
                                        x: shapeOpts.x, y: shapeOpts.y,
                                        w: shapeOpts.w, h: shapeOpts.h
                                    };
                                    // 調整線條座標使其僅顯示在該側
                                    if (side === 'left')   { lineShape.w = 0.01; }
                                    if (side === 'right')  { lineShape.x += shapeOpts.w; lineShape.w = 0.01; }
                                    if (side === 'top')    { lineShape.h = 0.01; }
                                    if (side === 'bottom') { lineShape.y += shapeOpts.h; lineShape.h = 0.01; }
                                    
                                    slide.addShape(pres.ShapeType.line, lineShape);
                                });
                            }

                            console.log(`  [SHP] ${elem.id} → ${shapeKey} fill:#${shapeOpts.fill?.color || 'N/A'} shadow:${!!shapeOpts.shadow}`);
                            break;
                        }

                        // ── OOXML 原生文字 ───────────────────────────────
                        case 'OOXML_TEXT': {
                            const t = elem.ooxml || {};
                            const content = String(t.content || '');
                            const lines = content.split('\n');
                            const blocks = lines.map((l, i) => ({
                                text: l, options: { breakLine: i < lines.length - 1 }
                            }));
                            const numLines = lines.length;
                            const lineH = t.lineHeight || 1.2;
                            const minH = (t.fontSize_px || 24) * numLines * lineH * 1.4;
                            const effectiveH = Math.max(t.h_px || 60, minH);

                            const textOpts = {
                                x: toInX(t.x_px || 0), y: toInY(t.y_px || 0),
                                w: toInX(t.w_px || 400), h: toInY(effectiveH),
                                fontSize: toPt(t.fontSize_px || 24),
                                color: (t.color || 'FFFFFF').replace('#', ''),
                                fontFace: t.fontFace || 'Microsoft JhengHei',
                                align: t.align || 'left',
                                bold: t.bold || false,
                                valign: 'top', wrap: true, margin: 0,
                                lineSpacingMultiple: lineH,
                                paraSpaceAfter: 0, paraSpaceBefore: 0,
                            };

                            // [NEW] 文字透明度支援
                            if (t.transparency !== undefined) {
                                textOpts.transparency = t.transparency;
                            }

                            slide.addText(blocks, textOpts);
                            console.log(`  [TXT] ${elem.id} → "${content.slice(0,20)}..." (transp:${t.transparency || 0}%)`);
                            break;
                        }

                        // ── 嵌入圖片 ─────────────────────────────────────
                        case 'OOXML_IMAGE': {
                            const o = elem.ooxml || {};
                            if (!o.path || !fs.existsSync(o.path)) {
                                console.warn(`  [IMG] ❌ ${elem.id} 圖片不存在或未指定路徑: ${o.path}`);
                                break;
                            }
                            slide.addImage({
                                path: o.path,
                                x: toInX(o.x_px || 0), y: toInY(o.y_px || 0),
                                w: toInX(o.w_px || 100), h: toInY(o.h_px || 100)
                            });
                            console.log(`  [IMG] ✅ ${elem.id}`);
                            break;
                        }

                        // ── 向量圖示 (SVG) ──────────────────────────────────
                        case 'ICON_ASSET':
                        case 'SVG_DECORATION': {
                            const o = elem.ooxml || {};
                            const assetPath = path.join(this.outputPath, 'assets', `${elem.id}.svg`);
                            if (fs.existsSync(assetPath)) {
                                slide.addImage({
                                    path: assetPath,
                                    x: toInX(o.x_px || 0), y: toInY(o.y_px || 0),
                                    w: toInX(o.w_px || 100), h: toInY(o.h_px || 100)
                                });
                                console.log(`  [SVG] ✅ 嵌入向量資產: ${elem.id}.svg`);
                            } else {
                                console.warn(`  [SVG] ❌ 找不到向量資產: ${assetPath}`);
                            }
                            break;
                        }

                        // ── 跳過 ─────────────────────────────────────────
                        case 'SKIP':
                            console.log(`  [SKP] ${elem.id} → 跳過`);
                            break;

                        default:
                            console.warn(`  [WARN] 未知 renderAs: ${renderAs}，元素: ${elem.id}`);
                    }
                }
            }

            const finalPath = path.join(this.outputPath, outputFileName);
            try {
                await pres.writeFile({ fileName: finalPath });
            } catch (writeErr) {
                throw new Error(`[Engine] pres.writeFile 失敗，後處理已中止: ${writeErr.message}`);
            }
            console.log(`\n✅ [Engine V3.0] 初始 PPTX 寫入完成，準備執行向量後處理...`);

            // 執行後處理 (OOXML 向量與文字漸層後置替換)
            if (Object.keys(replacements).length > 0) {
                console.log(`🔧 [Engine] 執行後處理替換，共 ${Object.keys(replacements).length} 個物件...`);
                try {
                    await postProcessPptx(finalPath, replacements);
                } catch (postErr) {
                    console.error(`❌ [Engine] 後處理（custGeom 替換）失敗，PPTX 可能不完整！`);
                    console.error(`   原因: ${postErr.message}`);
                    // 不 rethrow，保留初始 PPTX 供 debug
                }
            }

            console.log(`\n🎉 [Engine V3.0] 編譯完成: ${finalPath}`);
            return finalPath;
        } finally {
            if (sharedBrowser) {
                await sharedBrowser.close();
            }
            await Harvester.close();
        }
    }

    /**
     * [V3.5.1] GATE 2: 原子化資產捕捉 (Atomic Asset Capture)
     * 為每個資產建立獨立沙盒環境，確保無污染渲染。
     */
    async captureAssets(manifestPath) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        console.log(`📸 [Engine V3.5.1] 開始原子化資產捕捉 (${manifest.slides.length} 頁)...`);
        
        const assetDir = path.join(this.outputPath, 'assets');
        const tempDir = path.join(this.outputPath, 'temp');
        if (!fs.existsSync(assetDir)) fs.mkdirSync(assetDir, { recursive: true });
        if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

        await Harvester.init();
        const screenshotGroupCache = {};

        for (const slideData of manifest.slides) {
            const slideBgColor = (slideData.elements.find(e => e.renderAs === 'SLIDE_BG_COLOR')?.color || 'FFFFFF').replace('#', '');
            
            for (const elem of slideData.elements) {
                if (elem.renderAs === 'SCREENSHOT_ATMOSPHERE' || elem.renderAs === 'SCREENSHOT_SINGLE') {
                    const assetId = elem.screenshotGroup || elem.id;
                    if (screenshotGroupCache[assetId]) continue;

                    console.log(`  [SANDBOX] 正在準備資產: ${assetId}...`);
                    const sandboxPath = this.generateAssetSandbox(elem, slideBgColor, tempDir);
                    const outputPath = path.join(assetDir, `${assetId}.png`);

                    // 執行真空捕捉
                    await Harvester.harvestSingleElement(`file://${sandboxPath}`, '#canvas', outputPath);
                    
                    screenshotGroupCache[assetId] = outputPath;
                }
            }
        }
        await Harvester.close();
        console.log(`✅ [Engine V3.5.1] 所有資產已原子化捕捉完成，存放於: ${assetDir}`);
    }

    /**
     * [V3.5.1] 生成原子資產沙盒 HTML
     */
    generateAssetSandbox(elem, bgColor, tempDir) {
        const assetId = elem.screenshotGroup || elem.id;
        const htmlPath = path.join(tempDir, `sandbox_${assetId}.html`);
        
        const htmlContent = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { 
            margin: 0; padding: 0; 
            background: transparent !important; 
            overflow: hidden; 
            width: 1920px; height: 1080px; 
        }
        #canvas { 
            width: 1920px; height: 1080px; 
            position: relative; 
            overflow: hidden; 
            background: transparent;
        }
        ${elem.css || ''}
    </style>
</head>
<body>
    <div id="canvas">
        ${elem.html || `<div id="${elem.id}" class="${elem.class || ''}">${elem.content || ''}</div>`}
    </div>
</body>
</html>`;

        fs.writeFileSync(htmlPath, htmlContent);
        return htmlPath;
    }

    /**
     * [V3.5.1] GATE 2.5: 佈局審核模式 (Layout Audit - Composite)
     * 使用已收割的實體 PNG 資產進行最終合成預覽，供 AI 自我修正。
     */
    async auditLayout(manifestPath) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        console.log(`🔍 [Engine V3.5.1] 開始實體資產合成審核 (${manifest.slides.length} 頁)...`);
        
        const auditDir = path.join(this.outputPath, 'audits');
        const tempDir = path.join(this.outputPath, 'temp');
        if (!fs.existsSync(auditDir)) fs.mkdirSync(auditDir, { recursive: true });
        if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

        await Harvester.init();
        for (const slideData of manifest.slides) {
            console.log(`  [COMPOSITE] 正在合成第 ${slideData.slideIdx + 1} 頁...`);
            
            const auditSandboxPath = path.join(tempDir, `audit_slide_${slideData.slideIdx + 1}.html`);
            const auditContent = this.generateAuditSandbox(slideData, tempDir);
            fs.writeFileSync(auditSandboxPath, auditContent);

            const auditOutputPath = path.join(auditDir, `audit_slide_${slideData.slideIdx + 1}.png`);
            await Harvester.harvestSingleElement(`file://${auditSandboxPath}`, '#canvas', auditOutputPath);


            // 生成整張投影片的複合型 SVG 審核檔 (audit_slide_{n}.svg)
            try {
                const auditSvgPath = path.join(auditDir, `audit_slide_${slideData.slideIdx + 1}.svg`);
                const svgContent = this.generateAuditSvg(slideData, tempDir);
                fs.writeFileSync(auditSvgPath, svgContent, 'utf8');
                console.log(`  [AUDIT] ✅ SVG 審核圖已保存：${path.basename(auditSvgPath)}`);
            } catch (svgErr) {
                console.error(`  [AUDIT] ❌ 生成 SVG 審核圖失敗:`, svgErr.message);
            }
        }
        await Harvester.close();
        console.log(`✅ [Engine V3.5.1] 合成審核圖已完成 (PNG/HTML/SVG)，存放於: ${auditDir}`);
    }

    /**
     * 生成審核用沙盒 HTML (V3.5.2 增強版：包含原生文字與形狀)
     */
    generateAuditSandbox(slideData, tempDir) {
        // 1. 處理背景色
        const bgElem = slideData.elements.find(e => e.renderAs === 'SLIDE_BG_COLOR');
        const bgColor = bgElem ? (bgElem.color || '#000000') : '#000000';

        // 2. 處理 Web 資產 (PNG / OOXML_IMAGE)
        const assetElements = slideData.elements.filter(e => e.renderAs === 'SCREENSHOT_ATMOSPHERE' || e.renderAs === 'SCREENSHOT_SINGLE' || e.renderAs === 'OOXML_IMAGE');
        const assetHtml = assetElements.map(e => {
            const o = e.ooxml || {};
            const assetPath = e.renderAs === 'OOXML_IMAGE' ? o.path : `../assets/${e.screenshotGroup || e.id}.png`;
            // 修正：路徑如果是相對專案目錄的，在 temp/ 下需要正確導向
            // 這裡假設 o.path 是 outputs/assets/xxx.png，則需要 ../../xxx.png? 不，temp 在 outputs/ 下，所以 ../assets/xxx.png 是對的
            const relativePath = e.renderAs === 'OOXML_IMAGE' ? `../assets/${path.basename(o.path)}` : `../assets/${e.screenshotGroup || e.id}.png`;
            return `<img src="${relativePath}" style="position:absolute; left:${o.x_px || 0}px; top:${o.y_px || 0}px; width:${o.w_px || 1920}px; height:${o.h_px || 1080}px; z-index:${e.zIndex || 0};">`;
        }).join('\n');

        // 3. 處理原生文字 (OOXML_TEXT)
        const textElements = slideData.elements.filter(e => e.renderAs === 'OOXML_TEXT');
        const textHtml = textElements.map(e => {
            const t = e.ooxml || {};
            const style = `
                position: absolute; 
                left: ${t.x_px || 0}px; top: ${t.y_px || 0}px; 
                width: ${t.w_px || 400}px; height: auto;
                font-size: ${t.fontSize_px || 24}px;
                color: ${t.color ? (t.color.startsWith('#') ? t.color : '#' + t.color) : '#FFFFFF'};
                font-family: 'Microsoft JhengHei', sans-serif;
                font-weight: ${t.bold ? 'bold' : 'normal'};
                text-align: ${t.align || 'left'};
                line-height: ${t.lineHeight || 1.2};
                z-index: ${e.zIndex || 1000};
                white-space: pre-wrap;
                word-wrap: break-word;
                opacity: ${t.transparency !== undefined ? (100 - t.transparency) / 100 : 1};
            `;
            return `<div style="${style.replace(/\n/g, '')}">${t.content || ''}</div>`;
        }).join('\n');

        // 4. 處理原生形狀 (OOXML_SHAPE)
        const shapeElements = slideData.elements.filter(e => e.renderAs === 'OOXML_SHAPE');
        const shapeHtml = shapeElements.map(e => {
            const o = e.ooxml || {};
            // 簡易模擬形狀（主要用於佈局檢查）
            const style = `
                position: absolute; 
                left: ${o.x_px || 0}px; top: ${o.y_px || 0}px; 
                width: ${o.w_px || 100}px; height: ${o.h_px || 100}px;
                z-index: ${e.zIndex || 500};
                ${o.style || ''}
            `;
            return `<div style="${style.replace(/\n/g, '')}"></div>`;
        }).join('\n');

        // 5. [NEW] 處理向量資產 (ICON_ASSET / SVG_DECORATION)
        const svgElements = slideData.elements.filter(e => e.renderAs === 'ICON_ASSET' || e.renderAs === 'SVG_DECORATION');
        const svgHtml = svgElements.map(e => {
            const assetPath = `../assets/${e.id}.svg`;
            const o = e.ooxml || {};
            return `<img src="${assetPath}" style="position:absolute; left:${o.x_px || 0}px; top:${o.y_px || 0}px; width:${o.w_px || 100}px; height:${o.h_px || 100}px; z-index:${e.zIndex || 800};">`;
        }).join('\n');

        // 6. [NEW] 處理程式化向量原生轉換 (PROGRAMMATIC_VECTOR)
        const progElements = slideData.elements.filter(e => e.renderAs === 'PROGRAMMATIC_VECTOR');
        const progHtml = progElements.map(e => {
            const o = e.ooxml || {};
            let src = o.path || '';
            if (src && !src.startsWith('http') && !src.startsWith('file:')) {
                src = `file:///${src.replace(/\\/g, '/')}`;
            }
            return `<img src="${src}" style="position:absolute; left:${o.x_px || 0}px; top:${o.y_px || 0}px; width:${o.w_px || 100}px; height:${o.h_px || 100}px; z-index:${e.zIndex || 900};">`;
        }).join('\n');

        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { margin: 0; background: ${bgColor}; overflow: hidden; width: 1920px; height: 1080px; }
        #canvas { width: 1920px; height: 1080px; position: relative; background: ${bgColor}; }
        .audit-tag {
            position: absolute; bottom: 20px; right: 20px;
            background: rgba(0,0,0,0.5); color: #fff; padding: 5px 10px;
            font-family: monospace; font-size: 12px; z-index: 9999;
            border-radius: 4px;
        }
    </style>
</head>
<body>
    <div id="canvas">
        ${shapeHtml}
        ${assetHtml}
        ${svgHtml}
        ${progHtml}
        ${textHtml}
        <div class="audit-tag">V3.5.3 FULL AUDIT | SLIDE ${slideData.slideIdx + 1}</div>
    </div>
</body>
</html>`;
    }

    /**
     * 生成審核用 SVG，將整頁的所有元素包裝成一個標準 SVG 圖檔，方便使用者高保真預覽。
     */
    generateAuditSvg(slideData, tempDir) {
        // 1. 處理背景色
        const bgElem = slideData.elements.find(e => e.renderAs === 'SLIDE_BG_COLOR');
        const bgColor = bgElem ? bgElem.color || '#0A0F24' : '#0A0F24';

        let svgBody = `<rect width="1920" height="1080" fill="${bgColor}" />\n`;

        // 按元素渲染排序 (大約依照 zIndex)
        const sortedElems = [...slideData.elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

        for (const elem of sortedElems) {
            const renderAs = (elem.renderAs || '').toUpperCase();
            const o = elem.ooxml || {};

            // ── A. 裝飾背景或單一資產 ──
            if (renderAs === 'SCREENSHOT_ATMOSPHERE' || renderAs === 'SCREENSHOT_SINGLE' || renderAs === 'OOXML_IMAGE') {
                const assetPath = renderAs === 'OOXML_IMAGE' ? o.path : path.join(this.outputPath, 'assets', `${elem.screenshotGroup || elem.id}.png`);
                if (fs.existsSync(assetPath)) {
                    // 將實體 PNG 轉換成 inline base64 嵌入 SVG 確保可移植性
                    const base64 = fs.readFileSync(assetPath).toString('base64');
                    svgBody += `<image href="data:image/png;base64,${base64}" x="${o.x_px || 0}" y="${o.y_px || 0}" width="${o.w_px || 1920}" height="${o.h_px || 1080}" />\n`;
                }
            }
            // ── B. 原生形狀 ──
            else if (renderAs === 'OOXML_SHAPE') {
                // 從 style 中解析 background-color
                let fill = '#FFFFFF';
                const colorMatch = (o.style || '').match(/background-color\s*:\s*([^;]+)/);
                if (colorMatch) fill = colorMatch[1].trim();
                
                svgBody += `<rect x="${o.x_px || 0}" y="${o.y_px || 0}" width="${o.w_px || 100}" height="${o.h_px || 100}" fill="${fill}" />\n`;
            }
            // ── C. 向量圖示 (ICON_ASSET / SVG_DECORATION) ──
            else if (renderAs === 'ICON_ASSET' || renderAs === 'SVG_DECORATION') {
                const assetPath = path.join(this.outputPath, 'assets', `${elem.id}.svg`);
                if (fs.existsSync(assetPath)) {
                    let inlineSvg = fs.readFileSync(assetPath, 'utf8');
                    // 移除 xml 宣告
                    inlineSvg = inlineSvg.replace(/<\?xml[^>]*\?>/gi, '').trim();
                    // 將 inline SVG 放入 <svg> 容器內作定位
                    svgBody += `<g transform="translate(${o.x_px || 0}, ${o.y_px || 0}) scale(${(o.w_px || 100) / 1000}, ${(o.h_px || 100) / 900})">\n${inlineSvg}\n</g>\n`;
                }
            }
            // ── D. 程式化向量原生轉換 (PROGRAMMATIC_VECTOR) ──
            else if (renderAs === 'PROGRAMMATIC_VECTOR') {
                let src = o.path || '';
                if (fs.existsSync(src)) {
                    // 將實體 SVG 轉換成 base64 編碼，使用 <image> 標籤進行完美沙盒縮放
                    const base64 = fs.readFileSync(src).toString('base64');
                    svgBody += `<image href="data:image/svg+xml;base64,${base64}" x="${o.x_px || 0}" y="${o.y_px || 0}" width="${o.w_px || 100}" height="${o.h_px || 100}" />\n`;
                }
            }
            // ── E. 原生文字 (OOXML_TEXT) ──
            else if (renderAs === 'OOXML_TEXT') {
                const fontColor = o.color ? (o.color.startsWith('#') ? o.color : '#' + o.color) : '#FFFFFF';
                const fontSize = o.fontSize_px || 24;
                const fontWeight = o.bold ? 'bold' : 'normal';
                const textAnchor = o.align === 'center' ? 'middle' : (o.align === 'right' ? 'end' : 'start');
                const xPos = o.align === 'center' ? (o.x_px || 0) + (o.w_px || 0) / 2 : (o.align === 'right' ? (o.x_px || 0) + (o.w_px || 0) : (o.x_px || 0));
                
                const lines = String(o.content || '').split('\n');
                svgBody += `<text x="${xPos}" y="${o.y_px || 0}" fill="${fontColor}" font-family="Microsoft JhengHei, sans-serif" font-size="${fontSize}" font-weight="${fontWeight}" text-anchor="${textAnchor}">\n`;
                lines.forEach((l, idx) => {
                    svgBody += `  <tspan x="${xPos}" dy="${idx === 0 ? fontSize : fontSize * (o.lineHeight || 1.2)}">${l}</tspan>\n`;
                });
                svgBody += `</text>\n`;
            }
        }
        return `<svg viewBox="0 0 1920 1080" width="1920" height="1080" xmlns="http://www.w3.org/2000/svg">\n${svgBody}</svg>`;
    }

    /**
     * [V2.6 保留，向下相容] 自動判斷模式編譯
     * @deprecated 建議改用 compileManifest() + AI GATE 2.5
     */
    async compile(dataList, outputFileName = 'presentation.pptx') {
        const pres = new PptxGenJS();
        // [V2.6] OOXML DB 標準 16:9 = 13.33 × 7.5 inches = LAYOUT_WIDE
        // 換算: x_in = px × 13.33/1920, y_in = px × 7.5/1080
        // 字體: fontSize_pt = px × 7.5 × 72 / 1080 = px × 0.5
        pres.layout = 'LAYOUT_WIDE';

        // [V2.6] 換算函式（基於 OOXML DB slide_size_config.md：cx=12192000 EMU = 13.33"）
        const W_IN = 13.33, H_IN = 7.5, W_PX = 1920, H_PX = 1080;
        const toInX = (px) => Math.round(px * W_IN / W_PX * 10000) / 10000;
        const toInY = (px) => Math.round(px * H_IN / H_PX * 10000) / 10000;
        // 字體換算驗證: 160px → 80pt (hero大標), 40px → 20pt (內文) ✓
        const toPt = (px) => Math.max(8, Math.round(px * H_IN * 72 / H_PX)); // = px × 0.5

        console.log(`🏗️ [Engine] 開始全量編譯 (V2.6 OOXML-Native Mode)...`);
        console.log(`   Layout: LAYOUT_WIDE (${W_IN}" × ${H_IN}"), fontSize = px × 0.5`);

        // [V2.6] 每次編譯自動清除快取
        if (fs.existsSync(this.tempDir)) {
            const oldFiles = fs.readdirSync(this.tempDir).filter(f => f.endsWith('.png'));
            oldFiles.forEach(f => fs.unlinkSync(path.join(this.tempDir, f)));
            console.log(`🗑️  [Engine] 清除 temp_harvest 快取 (${oldFiles.length} 檔)`);
        }

        const previewUrl = `file://${path.join(this.outputPath, 'preview.html')}`;
        await Harvester.init();

        for (let slideIdx = 0; slideIdx < dataList.length; slideIdx++) {
            const data = dataList[slideIdx];
            const slide = pres.addSlide();
            const sortedItems = (data.items || []).sort((a, b) => (a.layer || 0) - (b.layer || 0));

            // =============================================
            // [V2.6] 背景層：智能分流
            //   純色矩形 (solidFill only) → OOXML 原生 addShape
            //   複雜元素 (gradient/blur/shadow) → 整頁截圖
            // =============================================
            const complexItems = sortedItems.filter(it => it.isComplex === true);
            const hasComplex = complexItems.length > 0;

            if (hasComplex) {
                console.log(`🖼️  [Engine] 第 ${slideIdx + 1} 頁：截整頁背景圖 (${complexItems.length} 個複雜元素)...`);
                const bgPath = path.join(this.tempDir, `bg_slide_${slideIdx + 1}.png`);
                const harvested = await Harvester.harvestSlideBackground(previewUrl, slideIdx, bgPath);
                if (harvested) {
                    slide.addImage({ path: bgPath, x: 0, y: 0, w: W_IN, h: H_IN });
                    console.log(`✅ 第 ${slideIdx + 1} 頁背景截圖 OK`);
                }
            } else {
                slide.background = { color: (data.theme?.bg || 'FFFFFF').replace('#', '') };
            }

            // =============================================
            // [V2.6] Native Shape Layer: isComplex===false shapes
            //   White rounded rect -> addShape(roundRect)
            //   Solid color rect   -> addShape(rect)
            //   Border/line        -> addShape + line
            // =============================================
            const nativeShapes = sortedItems.filter(
                it => it.type === 'shape' && it.isComplex === false
            );
            for (const item of nativeShapes) {
                const opt = item.options || {};
                const style = opt.style || '';
                if (!style) continue;

                const sp = this._parseCssToShape(style, opt);
                if (!sp.fill && !sp.line) continue;

                const useRounded = !!sp.rectRadius;
                const shapeKey = useRounded ? 'ROUNDED_RECTANGLE' : 'RECTANGLE';
                console.log(`  [] Native shape: ${item.id} (${shapeKey}, #${sp.fill?.color || 'none'})`);

                const shapeOpts = {
                    x: toInX(opt.x || 0),
                    y: toInY(opt.y || 0),
                    w: toInX(opt.w || 100),
                    h: toInY(opt.h || 100),
                    fill: sp.fill || { color: 'FFFFFF' },
                };
                if (sp.line) shapeOpts.line = sp.line;
                if (useRounded) shapeOpts.rectRadius = sp.rectRadius;

                slide.addShape(
                    pres.ShapeType[shapeKey] || pres.ShapeType.RECTANGLE,
                    shapeOpts
                );
            }

            // =============================================
            // [V2.6] Text Layer
            const textItems = sortedItems.filter(it => it.type === 'text');

            for (const item of textItems) {
                const opt = item.options || {};
                const content = String(item.content || '').trim();
                if (!content) continue;

                // [V2.6] CJK-aware 字體—中文強制 JhengHei，Latin 才用 customStyle 字體
                const fontFace = this._getEffectiveFontFace(
                    content,
                    opt.style || opt.customStyle || '',
                    opt.fontFace || ''
                );
                const fontSizePt = toPt(opt.fontSize || 24);

                // [V2.6] opacity 混合（水印文字效果）
                let colorHex = (opt.color || '0F172A').replace('#', '');
                const { opacity } = this._parseCustomStyle(opt.style || opt.customStyle || '');
                if (opacity < 0.99) colorHex = this._blendToWhite(colorHex, opacity);

                // 文字框高度：保證多行文字不截斷
                const numLines = (content.match(/\n/g) || []).length + 1;
                const lineHeight = parseFloat(opt.lineHeight || '1.2');
                const estimatedMinH = (opt.fontSize || 24) * numLines * lineHeight * 1.4;
                const effectiveH = Math.max(opt.h || 100, estimatedMinH);

                // 換行符轉 pptxgenjs 格式
                const lines = content.split('\n');
                const textBlocks = lines.map((line, idx) => ({
                    text: line,
                    options: { breakLine: idx < lines.length - 1 }
                }));

                slide.addText(textBlocks, {
                    x: toInX(opt.x || 0),
                    y: toInY(opt.y || 0),
                    w: toInX(opt.w || 400),
                    h: toInY(effectiveH),
                    fontSize: fontSizePt,
                    color: colorHex,
                    fontFace: fontFace,
                    align: opt.align || 'left',
                    bold: opt.bold || false,
                    valign: 'top',
                    margin: 0,
                    wrap: true,
                    lineSpacingMultiple: lineHeight,
                    paraSpaceAfter: 0,
                    paraSpaceBefore: 0,
                });
            }
        }

        const finalPath = path.join(this.outputPath, outputFileName);
        await pres.writeFile({ fileName: finalPath });
        console.log(`✅ [Engine] 編譯完成: ${finalPath}`);
        
        await Harvester.close();
        return finalPath;
    }

    /**
     * GATE 2: 生成 Web 預覽 (V2.3 AI Sovereign Preview)
     */
    async preview(dataList) {
        console.log(`🌐 [Engine] 正在生成高品質 Web 預覽 (共 ${dataList.length} 頁)...`);
        
        const templatePath = path.join(__dirname, 'lib', 'canvas.template.html');
        if (!fs.existsSync(templatePath)) {
            throw new Error(`[Engine] 找不到預覽模板: ${templatePath}`);
        }

        let html = fs.readFileSync(templatePath, 'utf8');
        
        // 注入數據清單
        const sessionData = JSON.stringify(dataList);
        html = html.replace('// [[INJECT_DATA_HERE]]', `window.DATA = { slides: ${sessionData} };`);
        
        const previewPath = path.join(this.outputPath, 'preview.html');
        fs.writeFileSync(previewPath, html);
        
        console.log(`✅ [Engine] 預覽生成成功: ${previewPath}`);
        return previewPath;
    }

}

const _engine = new Engine();
module.exports = _engine;

// ─── CLI 主程式入口 ───────────────────────────────────────────────
// 使用方式:
//   node engine.js --manifest [projectPath] [outputFileName]
//   node engine.js --preview  [slidePath]
//   node engine.js --compile  [slidePath]   (舊版，向下相容)
if (require.main === module) {
    const args = process.argv.slice(2);
    const cmd = args[0];
    const target = args[1];
    const outName = args[2] || 'presentation.pptx';

    if (!cmd || !target) {
        console.log('使用方式:');
        console.log('  node engine.js --manifest [projectPath] [outputFileName]');
        console.log('  node engine.js --preview  [slidePath]');
        console.log('  node engine.js --compile  [slidePath]');
        process.exit(1);
    }

    (async () => {
        try {
            if (cmd === '--manifest') {
                // V3.0：AI manifest 驅動模式
                const projectPath = path.resolve(target);
                const manifestPath = path.join(projectPath, 'outputs', 'render_manifest.json');
                if (!fs.existsSync(manifestPath)) {
                    console.error(`❌ 找不到 render_manifest.json: ${manifestPath}`);
                    console.error('  請先完成 GATE 2.5（AI 決策），生成 manifest 後再執行。');
                    process.exit(1);
                }
                await _engine.init(projectPath);
                const outPath = await _engine.compileManifest(manifestPath, outName);
                console.log(`\n🎉 完成！輸出檔案：${outPath}`);

            } else if (cmd === '--capture-assets') {
                // V3.5：資產捕捉模式
                const projectPath = path.resolve(target);
                const manifestPath = path.join(projectPath, 'outputs', 'render_manifest.json');
                await _engine.init(projectPath);
                await _engine.captureAssets(manifestPath);

            } else if (cmd === '--audit-layout') {
                // V3.5：佈局審核模式
                const projectPath = path.resolve(target);
                const manifestPath = path.join(projectPath, 'outputs', 'render_manifest.json');
                await _engine.init(projectPath);
                await _engine.auditLayout(manifestPath);

            } else if (cmd === '--preview') {
                // 預覽模式（支援單頁與多頁）
                const slidePath = path.resolve(target);
                const projectPath = path.dirname(slidePath);
                await _engine.init(projectPath);
                const slide = require(slidePath);
                const Renderer = require('./core/renderer');
                
                let dataList = [];
                if (typeof slide.getSlides === 'function') {
                    console.log(`📦 [Engine] 偵測到多頁預覽數據，共 ${slide.getSlides().length} 頁`);
                    slide.getSlides().forEach((d, i) => {
                        const renderer = new Renderer();
                        slide.fillSlide(renderer, d);
                        dataList.push({ ...renderer.finalize(), name: `Slide ${i+1}` });
                    });
                } else if (typeof slide.fillSlide === 'function') {
                    const renderer = new Renderer();
                    slide.fillSlide(renderer);
                    dataList.push(renderer.finalize());
                }

                await _engine.preview(dataList);
                console.log(`\n🌐 預覽已生成，請開啟 outputs/preview.html`);

            } else if (cmd === '--compile') {
                // 舊版自動判斷模式（向下相容）
                const slidePath = path.resolve(target);
                const projectPath = path.dirname(slidePath);
                await _engine.init(projectPath);
                const slide = require(slidePath);
                const Renderer = require('./core/renderer');
                
                let dataList = [];
                if (typeof slide.getSlides === 'function') {
                    // [V2.2 Multi-Slide Patch]
                    console.log(`📦 [Engine] 偵測到多頁數據，共 ${slide.getSlides().length} 頁`);
                    slide.getSlides().forEach((d, i) => {
                        const renderer = new Renderer();
                        slide.fillSlide(renderer, d);
                        dataList.push({ ...renderer.finalize(), name: `Slide ${i+1}` });
                    });
                } else if (typeof slide.fillSlide === 'function') {
                    const renderer = new Renderer();
                    slide.fillSlide(renderer);
                    dataList.push(renderer.finalize());
                }

                await _engine.compile(dataList, outName);

            } else {
                console.error(`❌ 未知命令: ${cmd}`);
                process.exit(1);
            }
        } catch (err) {
            console.error(`❌ 執行失敗:`, err.message);
            console.error(err.stack);
            process.exit(1);
        }
    })();
}
