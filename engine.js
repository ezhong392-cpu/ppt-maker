/**
 * PPT-MAKER Engine (V3.1.0 Sovereign Render Decision Edition)
 * 職責：全案調度中心。
 *
 * ── V3.1.0 新增 ────────────────────────────────────────────────
 * - 修復 manifest、資產與 LibreOffice 路徑衝突。
 * - 新增 _getEffectiveFontFace 語系分流機制 (中文字使用微軟正黑體，英數使用 Arial/指定字體)。
 *
 * ── V3.0 新增 ──────────────────────────────────────────────────
 * compileManifest(manifestPath):
 *   讀取 AI 在 GATE 2.5 寫下的 render_manifest.json，照單全收。
 *   不做任何渲染路徑判斷 ── 決策者是 AI，engine 只是執行者。
 *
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
const { cropImage } = require('./utils/image_processor');
const { listUserImages } = require('./utils/user_image_resolver');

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

    // [V3.2] 動態字型優先級鏈：manifest 指定 > 範本 DNA > CJK/拉丁 fallback
    _getEffectiveFontFace(content = '', manifestFont = '', dnaFont = '') {
        if (manifestFont && manifestFont.trim()) return manifestFont.trim();
        if (dnaFont && dnaFont.trim()) return dnaFont.trim();
        return /[\u4e00-\u9fa5\u3000-\u303f\uff00-\uffef]/.test(content) ? 'Microsoft JhengHei' : 'Arial';
    }
    _hasCJK(content = '') {
        return /[\u4e00-\u9fa5\u3000-\u303f\uff00-\uffef]/.test(content);
    }

    async _screenshotPptxWithLibreOffice(pptxPath, outputDir) {
        const { execSync } = require('child_process');
        const sofficePath = process.env.LIBRE_OFFICE_PATH
            || 'C:\\Program Files\\LibreOffice\\program\\soffice.exe';
        if (!fs.existsSync(sofficePath)) throw new Error(`找不到 LibreOffice: ${sofficePath}`);
        fs.mkdirSync(outputDir, { recursive: true });
        execSync(`"${sofficePath}" --headless --convert-to png "${pptxPath}" --outdir "${outputDir}"`, { stdio: 'inherit' });
        return fs.readdirSync(outputDir).filter(f => f.endsWith('.png')).map(f => path.join(outputDir, f));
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

        // 載入常數與經理人
        const { PHYSICAL } = require('./core/constants');
        const BlueprintManager = require('./core/BlueprintManager');
        const ImageStrategyManager = require('./core/ImageStrategyManager');
        ImageStrategyManager.load(this.projectPath);

        // [V3.2] 讀取範本字型 DNA
        const aestheticDna = BlueprintManager.loadAestheticDna(this.projectPath);
        this._templateDnaFont = aestheticDna?.[0]?.primary_font || '';

        // [V3.2] Emoji 過濾器
        this._stripEmoji = str => (str || '').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE00}-\u{FEFF}]/gu, '');

        // 讀取範本投影片尺寸 DNA
        const templateDim = BlueprintManager.getDimensions(this.projectPath);
        if (templateDim) {
            // EMU 轉為英吋：1 英吋 = 914400 EMU
            const templateCx = templateDim.w;
            const templateCy = templateDim.h;
            
            PHYSICAL.INCH_W = parseFloat((templateCx / 914400).toFixed(4));
            PHYSICAL.INCH_H = parseFloat((templateCy / 914400).toFixed(4));
            
            // 保持原本解析度比例來決定虛擬的寬高像素 (寬度基準通常維持 1920)
            const ratio = templateCx / templateCy;
            PHYSICAL.WIDTH = 1920;
            PHYSICAL.HEIGHT = Math.round(1920 / ratio);
            
            console.log(`📐 [Engine] 成功繼承範本尺寸: ${PHYSICAL.INCH_W}" × ${PHYSICAL.INCH_H}" (EMU: ${templateCx}×${templateCy}), 映射虛擬像素: ${PHYSICAL.WIDTH}×${PHYSICAL.HEIGHT}`);
        } else {
            // 預設 16:9
            PHYSICAL.WIDTH = 1920;
            PHYSICAL.HEIGHT = 1080;
            PHYSICAL.INCH_W = 13.33;
            PHYSICAL.INCH_H = 7.5;
        }

        // 動態定義 PPTX layout 尺寸
        pres.defineLayout({
            name: 'TEMPLATE_LAYOUT',
            width: PHYSICAL.INCH_W,
            height: PHYSICAL.INCH_H
        });
        pres.layout = 'TEMPLATE_LAYOUT';

        const W_IN = PHYSICAL.INCH_W;
        const H_IN = PHYSICAL.INCH_H;
        const W_PX = PHYSICAL.WIDTH;
        const H_PX = PHYSICAL.HEIGHT;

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
            'OVAL':               'ellipse',
            'triangle':           'triangle',
            'ISOSCELES_TRIANGLE':  'triangle',
            'trapezoid':          'trapezoid',
            'TRAPEZOID':          'trapezoid',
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
                    
                    // evidence 稽核
                    const NON_OOXML = new Set(['ICON_ASSET','SVG_DECORATION','CODE_ASSET','AI_IMAGE','SCREENSHOT_ATMOSPHERE','SCREENSHOT_SINGLE']);
                    if (NON_OOXML.has(renderAs) && !elem.evidence) {
                        console.warn(`  [AUDIT-WARN] ${elem.id} (${renderAs}) 缺少 evidence 欄位`);
                    }
                    
                    // 群組前綴命名支援：若該元素屬於某個群組，則將其 objectName 命名為 GRP_{groupId}_MEMBER_{elem.id}
                    const baseName = elem.id;
                    const objectName = elem.groupId ? `GRP_${elem.groupId}_MEMBER_${baseName}` : baseName;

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
                                svgPath = await SvgAiPreprocessor.preprocessSVG(svgPath, this.projectPath);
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
                                    w: toInX(o.w_px || 100), h: toInY(o.h_px || 100),
                                    objectName: objectName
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
                            const rawShape = o.shapeType || 'rect';
                            const shapeKey = SHAPE_MAP[rawShape]
                                          || SHAPE_MAP[rawShape.toUpperCase()]
                                          || SHAPE_MAP[rawShape.toLowerCase()]
                                          || 'rect';
                            
                            const parsed = this._parseCssToShape(o.style || '', o);
                            
                            const shapeOpts = {
                                x: toInX(o.x_px || 0), y: toInY(o.y_px || 0),
                                w: toInX(o.w_px || 100), h: toInY(o.h_px || 100),
                                fill: o.fill || parsed.fill,
                                line: o.line || parsed.line,
                                shadow: o.shadow || parsed.shadow,
                                rectRadius: o.rectRadius !== undefined ? o.rectRadius : parsed.rectRadius,
                                objectName: objectName
                            };

                            // 移除未定義的屬性避免污染
                            if (shapeOpts.fill && typeof shapeOpts.fill.color === 'string') {
                                shapeOpts.fill.color = shapeOpts.fill.color.replace('#', '');
                            }
                            if (shapeOpts.line && typeof shapeOpts.line.color === 'string') {
                                shapeOpts.line.color = shapeOpts.line.color.replace('#', '');
                            }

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
                            let blocks = [];
                            let numLines = 1;
                            
                            // [V3.2] 字型選擇與 Emoji 過濾
                            const rawContent = t.content || (t.textRuns || []).map(r => r.text).join('');
                            const designFont = this._getEffectiveFontFace(rawContent, t.fontFace, this._templateDnaFont);
                            
                            // [D-7] 字級硬地板警告
                            const isTitle = elem.id.toLowerCase().includes('title') || elem.id.toLowerCase().includes('h1');
                            const floor = isTitle ? 72 : 48;
                            if ((t.fontSize_px || 24) < floor) {
                                console.warn(`  [FONT-WARN] ${elem.id}: ${t.fontSize_px || 24}px < 基準 ${floor}px`);
                            }

                            if (t.textRuns && Array.isArray(t.textRuns)) {
                                // 支援 textRuns 陣列（適用於語法高亮等分段多色文字）
                                blocks = t.textRuns.map((run, idx) => {
                                    const runText = this._stripEmoji(run.text);
                                    const runFont = this._getEffectiveFontFace(runText, run.fontFace || t.fontFace, this._templateDnaFont);
                                    return {
                                        text: runText,
                                        options: {
                                            color: (run.color || t.color || 'FFFFFF').replace('#', ''),
                                            bold: run.bold !== undefined ? run.bold : (t.bold || false),
                                            italic: run.italic || false,
                                            fontFace: runFont
                                        }
                                    };
                                });
                                // 計算總行數以估算高度
                                const fullText = t.textRuns.map(r => r.text).join('');
                                numLines = fullText.split('\n').length;
                            } else {
                                const content = this._stripEmoji(String(t.content || ''));
                                const lines = content.split('\n');
                                blocks = lines.map((l, i) => ({
                                    text: l, options: { breakLine: i < lines.length - 1 }
                                }));
                                numLines = lines.length;
                            }

                            const lineH = t.lineHeight || 1.2;
                            const minH = (t.fontSize_px || 24) * numLines * lineH * 1.4;
                            const effectiveH = Math.max(t.h_px || 60, minH);

                            const textOpts = {
                                x: toInX(t.x_px || 0), y: toInY(t.y_px || 0),
                                w: toInX(t.w_px || 400), h: toInY(effectiveH),
                                fontSize: toPt(t.fontSize_px || 24),
                                color: (t.color || 'FFFFFF').replace('#', ''),
                                fontFace: designFont,
                                align: t.align || 'left',
                                bold: t.bold || false,
                                valign: 'top', wrap: true, margin: 0,
                                lineSpacingMultiple: lineH,
                                paraSpaceAfter: 0, paraSpaceBefore: 0,
                                objectName: objectName,
                            };

                            // [NEW] 文字透明度支援
                            if (t.transparency !== undefined) {
                                textOpts.transparency = t.transparency;
                            }

                            slide.addText(blocks, textOpts);
                            console.log(`  [TXT] ${elem.id} → 成功渲染文字塊 (共 ${blocks.length} 個分段)`);
                            break;
                        }

                        // ── OOXML 原生線條 ───────────────────────────────
                        case 'OOXML_LINE': {
                            const o = elem.ooxml || {};
                            const lineColor = (o.line?.color || '000000').replace('#', '');
                            const lineWidthPt = o.line?.width || 1;
                            // 線寬轉英吋：1pt ≈ 1/72 英吋
                            const lineWidthIn = lineWidthPt / 72;
                            
                            // 獲取絕對值寬高，並考慮負值時的座標平移
                            let wPx = o.w_px || 0;
                            let hPx = o.h_px || 0;
                            let xPx = o.x_px || 0;
                            let yPx = o.y_px || 0;

                            if (wPx < 0) {
                                xPx += wPx; // 負寬度，將起點 x 向左移
                                wPx = Math.abs(wPx);
                            }
                            if (hPx < 0) {
                                yPx += hPx; // 負高度，將起點 y 向上移
                                hPx = Math.abs(hPx);
                            }

                            // 判斷是水平線還是垂直線
                            const isHorizontal = hPx === 0;
                            const isVertical = wPx === 0;
                            
                            const dashType = o.line?.dashType || 'solid';
                            if (dashType !== 'solid') {
                                // 虛線仍用 pres.ShapeType.line，但強制給予極小的非零寬高以防 PPT 損壞
                                const dLineOpts = {
                                    x: toInX(xPx),
                                    y: toInY(yPx),
                                    w: isVertical ? lineWidthIn : toInX(wPx),
                                    h: isHorizontal ? lineWidthIn : toInY(hPx),
                                    line: {
                                        color: lineColor,
                                        width: lineWidthPt,
                                        dashType: dashType
                                    },
                                    objectName: objectName
                                };
                                // 確保寬高絕對不為 0
                                if (dLineOpts.w <= 0) dLineOpts.w = lineWidthIn;
                                if (dLineOpts.h <= 0) dLineOpts.h = lineWidthIn;
                                slide.addShape(pres.ShapeType.line, dLineOpts);
                            } else {
                                // 實線改用細長矩形模擬
                                const shapeOpts = {
                                    x: toInX(xPx),
                                    y: toInY(yPx),
                                    w: isVertical ? lineWidthIn : toInX(wPx),
                                    h: isHorizontal ? lineWidthIn : toInY(hPx),
                                    fill: { color: lineColor },
                                    line: { color: lineColor, width: 0 },
                                    objectName: objectName
                                };
                                // 確保寬高絕對不為 0
                                if (shapeOpts.w <= 0) shapeOpts.w = lineWidthIn;
                                if (shapeOpts.h <= 0) shapeOpts.h = lineWidthIn;
                                slide.addShape(pres.ShapeType.rect, shapeOpts);
                            }
                            console.log(`  [LIN] ${elem.id} → ${dashType !== 'solid' ? 'dashed-line' : 'rect-line'} color:#${lineColor} width:${lineWidthPt}`);
                            break;
                        }

                        // ── 使用者自訂圖片 ─────────────────────────────────
                        case 'USER_IMAGE': {
                            const o = elem.ooxml || {};
                            let imgPath = o.path;
                            if (!imgPath && o.filename) {
                                imgPath = path.join(this.projectPath, 'user_images', o.filename);
                            }
                            if (!imgPath || !fs.existsSync(imgPath)) {
                                console.warn(`  [USR] ❌ ${elem.id} 使用者圖檔不存在: ${imgPath}`);
                                break;
                            }

                            // 滿版背景模式：使用 slide.background，不佔用座標層
                            if (o.background_mode) {
                                slide.background = { path: imgPath };
                                console.log(`  [USR] 🖼️ ${elem.id} → 滿版背景`);
                                break;
                            }

                            // pre_crop：先用 sharp 裁切，再送入 PPTX
                            let finalImgPath = imgPath;
                            if (o.pre_crop) {
                                const processedDir = path.join(this.tempDir, 'processed');
                                finalImgPath = await cropImage(imgPath, o.pre_crop, processedDir);
                                console.log(`  [CROP] ✂️ ${elem.id} → ${path.basename(finalImgPath)}`);
                            }

                            const imgOpts = {
                                path: finalImgPath,
                                x: toInX(o.x_px || 0),
                                y: toInY(o.y_px || 0),
                                w: toInW ? toInW(o.w_px || 960) : toInX(o.w_px || 960),
                                h: toInH ? toInH(o.h_px || 540) : toInY(o.h_px || 540),
                                sizing:     o.sizing || { type: 'contain', position: 'center' },
                                objectName: objectName,
                                ...(o.transparency !== undefined && { transparency: o.transparency }),
                                ...(o.rounding     !== undefined && { rounding:     o.rounding     }),
                                ...(o.border       !== undefined && { border:       o.border       }),
                            };
                            slide.addImage(imgOpts);
                            console.log(`  [USR] ✅ ${elem.id} → user_images/${o.filename || path.basename(imgPath)}`);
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
                            const subFolder = renderAs === 'ICON_ASSET' ? 'icons' : '';
                            const assetPath = path.join(this.outputPath, 'assets', subFolder, `${elem.id}.svg`);
                            if (fs.existsSync(assetPath)) {
                                slide.addImage({
                                    path: assetPath,
                                    x: toInX(o.x_px || 0), y: toInY(o.y_px || 0),
                                    w: toInX(o.w_px || 100), h: toInY(o.h_px || 100)
                                });
                                console.log(`  [SVG] ✅ 嵌入向量資產 (${renderAs}): ${subFolder}/${elem.id}.svg`);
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
            if (this.replacements) {
                Object.assign(replacements, this.replacements);
            }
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

            // ─── GATE 3.1: 自動 XML 結構健康度檢查與修補 ───
            console.log(`🛡️ [GATE 3.1] 開始對產出的 PPTX 進行結構健康檢查...`);
            const PptxHealthChecker = require('./utils/pptx_health_checker');
            const PptxAutoPatcher = require('./utils/pptx_auto_patcher');

            let healthResult = await PptxHealthChecker.checkHealth(finalPath, this.projectPath);
            if (!healthResult.passed) {
                const patchable = healthResult.issues.filter(i =>
                    ['H01', 'H02', 'H04', 'H05'].includes(i.rule)
                );
                const unpatchable = healthResult.issues.filter(i =>
                    ['H03', 'H06'].includes(i.rule) && i.severity === 'FATAL'
                );

                if (patchable.length > 0 && unpatchable.length === 0) {
                    console.log(`🔧 [GATE 3.1] 偵測到 ${patchable.length} 個可自動修補問題，正在修補...`);
                    await PptxAutoPatcher.patch(finalPath, this.projectPath);
                    
                    console.log(`🛡️ [GATE 3.1] 修補完成，重新進行健康檢查...`);
                    const recheck = await PptxHealthChecker.checkHealth(finalPath, this.projectPath);
                    if (!recheck.passed) {
                        throw new Error('[GATE 3.1] 自動修補後仍無法通過健康檢查，請 AI 讀取 gate31_health_report.md 進行根本修復');
                    }
                    console.log(`✅ [GATE 3.1] 自動修補成功，XML 健康檢查通過！`);
                } else {
                    console.error(`❌ [GATE 3.1] 發現無法自動修補的 XML 結構問題 (H03 或 H06)`);
                    throw new Error('[GATE 3.1] 發現無法自動修補的 XML 結構問題，請 AI 讀取 gate31_health_report.md');
                }
            } else {
                console.log(`✅ [GATE 3.1] XML 結構檢查通過，未發現任何嚴重錯誤。`);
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
        const { PHYSICAL } = require('./core/constants');
        const w = PHYSICAL.WIDTH;
        const h = PHYSICAL.HEIGHT;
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
            width: ${w}px; height: ${h}px; 
        }
        #canvas { 
            width: ${w}px; height: ${h}px; 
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
        
        const tempDir = path.join(this.outputPath, 'temp');
        const sandboxDir = path.join(tempDir, '.sandbox');
        if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
        if (!fs.existsSync(sandboxDir)) fs.mkdirSync(sandboxDir, { recursive: true });

        await Harvester.init();
        for (const slideData of manifest.slides) {
            console.log(`  [COMPOSITE] 正在合成第 ${slideData.slideIdx + 1} 頁...`);
            
            const auditSandboxPath = path.join(sandboxDir, `audit_slide_${slideData.slideIdx + 1}.html`);
            const auditContent = this.generateAuditSandbox(slideData, tempDir);
            fs.writeFileSync(auditSandboxPath, auditContent);

            const auditOutputPath = path.join(tempDir, `audit_slide_${slideData.slideIdx + 1}.png`);
            await Harvester.harvestSingleElement(`file://${auditSandboxPath}`, '#canvas', auditOutputPath);

            // 生成整張投影片的複合型 SVG 審核檔 (audit_slide_{n}.svg) 到 .sandbox 目錄下供 AI 讀取，不污染 temp 根目錄
            try {
                const auditSvgPath = path.join(sandboxDir, `audit_slide_${slideData.slideIdx + 1}.svg`);
                const svgContent = this.generateAuditSvg(slideData, tempDir);
                fs.writeFileSync(auditSvgPath, svgContent, 'utf8');
                console.log(`  [AUDIT] ✅ SVG 審核圖已保存至 .sandbox：${path.basename(auditSvgPath)}`);
            } catch (svgErr) {
                console.error(`  [AUDIT] ❌ 生成 SVG 審核圖失敗:`, svgErr.message);
            }
        }
        await Harvester.close();
        console.log(`✅ [Engine V3.5.1] 合成審核圖已完成 (PNG/HTML/SVG)，存放於: ${tempDir}`);
    }

    /**
     * 生成審核用沙盒 HTML (V3.5.2 增強版：包含原生文字與形狀)
     */
    generateAuditSandbox(slideData, tempDir) {
        const { PHYSICAL } = require('./core/constants');
        const w = PHYSICAL.WIDTH;
        const h = PHYSICAL.HEIGHT;
        // 1. 處理背景色
        const bgElem = slideData.elements.find(e => e.renderAs === 'SLIDE_BG_COLOR');
        const bgColor = bgElem ? (bgElem.color || '#000000') : '#000000';

        // 2. 處理 Web 資產 (PNG / OOXML_IMAGE / USER_IMAGE)
        const assetElements = slideData.elements.filter(e => e.renderAs === 'SCREENSHOT_ATMOSPHERE' || e.renderAs === 'SCREENSHOT_SINGLE' || e.renderAs === 'OOXML_IMAGE' || e.renderAs === 'USER_IMAGE');
        const assetHtml = assetElements.map(e => {
            const o = e.ooxml || {};
            let relativePath = '';
            if (e.renderAs === 'OOXML_IMAGE') {
                relativePath = `../../assets/${path.basename(o.path)}`;
            } else if (e.renderAs === 'USER_IMAGE') {
                relativePath = `../../user_images/${o.filename}`;
            } else {
                relativePath = `../../assets/${e.screenshotGroup || e.id}.png`;
            }
            return `<img src="${relativePath}" style="position:absolute; left:${o.x_px || 0}px; top:${o.y_px || 0}px; width:${o.w_px || w}px; height:${o.h_px || h}px; z-index:${e.zIndex || 0};">`;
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
                font-family: ${t.fontFace ? `'${t.fontFace}', sans-serif` : "'Microsoft JhengHei', sans-serif"};
                font-weight: ${t.bold ? 'bold' : 'normal'};
                text-align: ${t.align || 'left'};
                line-height: ${t.lineHeight || 1.2};
                z-index: ${e.zIndex || 1000};
                white-space: pre-wrap;
                word-wrap: break-word;
                opacity: ${t.transparency !== undefined ? (100 - t.transparency) / 100 : 1};
            `;
            
            let contentHtml = '';
            if (t.textRuns && Array.isArray(t.textRuns)) {
                contentHtml = t.textRuns.map(run => {
                    const runColor = run.color ? (run.color.startsWith('#') ? run.color : '#' + run.color) : (t.color ? (t.color.startsWith('#') ? t.color : '#' + t.color) : '#FFFFFF');
                    const runWeight = run.bold ? 'bold' : (t.bold ? 'bold' : 'normal');
                    const runStyle = run.italic ? 'italic' : 'normal';
                    const runFont = run.fontFace || t.fontFace || 'Consolas';
                    return `<span style="color: ${runColor}; font-weight: ${runWeight}; font-style: ${runStyle}; font-family: '${runFont}', monospace;">${run.text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span>`;
                }).join('');
            } else {
                contentHtml = (t.content || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            }
            
            return `<div style="${style.replace(/\n/g, '')}">${contentHtml}</div>`;
        }).join('\n');

        // 4. 處理原生形狀 (OOXML_SHAPE)
        const shapeElements = slideData.elements.filter(e => e.renderAs === 'OOXML_SHAPE');
        const shapeHtml = shapeElements.map(e => {
            const o = e.ooxml || {};
            let fillColor = '';
            if (o.fill) {
                if (typeof o.fill === 'string') {
                    fillColor = o.fill;
                } else if (o.fill.color) {
                    fillColor = o.fill.color;
                }
            }
            if (fillColor && !fillColor.startsWith('#')) {
                fillColor = '#' + fillColor;
            }
            const bgStyle = fillColor ? `background-color: ${fillColor};` : '';
            // 簡易模擬形狀（主要用於佈局檢查）
            const style = `
                position: absolute; 
                left: ${o.x_px || 0}px; top: ${o.y_px || 0}px; 
                width: ${o.w_px || 100}px; height: ${o.h_px || 100}px;
                z-index: ${e.zIndex || 500};
                ${bgStyle}
                ${o.style || ''}
            `;
            return `<div style="${style.replace(/\n/g, '')}"></div>`;
        }).join('\n');

        // 4b. 處理原生線條 (OOXML_LINE)
        const lineElements = slideData.elements.filter(e => e.renderAs === 'OOXML_LINE');
        const lineHtml = lineElements.map(e => {
            const o = e.ooxml || {};
            const strokeColor = o.line && o.line.color ? (o.line.color.startsWith('#') ? o.line.color : '#' + o.line.color) : '#000000';
            const strokeWidth = o.line && o.line.width ? o.line.width : 1;
            const isDashed = o.line && o.line.dashType && o.line.dashType !== 'solid';
            
            // 用 SVG 來精準繪製線條
            return `
                <svg style="position: absolute; left: ${o.x_px || 0}px; top: ${o.y_px || 0}px; width: ${Math.max(2, o.w_px || 2)}px; height: ${Math.max(2, o.h_px || 2)}px; z-index: ${e.zIndex || 10}; overflow: visible;">
                    <line x1="0" y1="0" x2="${o.w_px || 0}" y2="${o.h_px || 0}" stroke="${strokeColor}" stroke-width="${strokeWidth}" ${isDashed ? 'stroke-dasharray="4 4"' : ''}/>
                </svg>
            `.replace(/\n/g, '');
        }).join('\n');

        // 5. [NEW] 處理向量資產 (ICON_ASSET / SVG_DECORATION)
        const svgElements = slideData.elements.filter(e => e.renderAs === 'ICON_ASSET' || e.renderAs === 'SVG_DECORATION');
        const svgHtml = svgElements.map(e => {
            const subFolder = e.renderAs === 'ICON_ASSET' ? 'icons/' : '';
            const assetPath = `../../assets/${subFolder}${e.id}.svg`;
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
        body { margin: 0; background: ${bgColor}; overflow: hidden; width: ${w}px; height: ${h}px; }
        #canvas { width: ${w}px; height: ${h}px; position: relative; background: ${bgColor}; }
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
        ${lineHtml}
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
        const { PHYSICAL } = require('./core/constants');
        const w = PHYSICAL.WIDTH;
        const h = PHYSICAL.HEIGHT;
        // 1. 處理背景色
        const bgElem = slideData.elements.find(e => e.renderAs === 'SLIDE_BG_COLOR');
        const bgColor = bgElem ? bgElem.color || '#0A0F24' : '#0A0F24';

        let svgBody = `<rect width="${w}" height="${h}" fill="${bgColor}" />\n`;

        // 按元素渲染排序 (大約依照 zIndex)
        const sortedElems = [...slideData.elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

        for (const elem of sortedElems) {
            const renderAs = (elem.renderAs || '').toUpperCase();
            const o = elem.ooxml || {};

            // ── A. 裝飾背景或單一資產 ──
            if (renderAs === 'SCREENSHOT_ATMOSPHERE' || renderAs === 'SCREENSHOT_SINGLE' || renderAs === 'OOXML_IMAGE' || renderAs === 'USER_IMAGE') {
                let assetPath = '';
                if (renderAs === 'OOXML_IMAGE') {
                    assetPath = o.path;
                } else if (renderAs === 'USER_IMAGE') {
                    assetPath = path.join(this.projectPath, 'user_images', o.filename);
                } else {
                    assetPath = path.join(this.outputPath, 'assets', `${elem.screenshotGroup || elem.id}.png`);
                }
                if (fs.existsSync(assetPath)) {
                    // 將實體 PNG 轉換成 inline base64 嵌入 SVG 確保可移植性
                    const base64 = fs.readFileSync(assetPath).toString('base64');
                    svgBody += `<image href="data:image/png;base64,${base64}" x="${o.x_px || 0}" y="${o.y_px || 0}" width="${o.w_px || w}" height="${o.h_px || h}" />\n`;
                }
            }
            // ── B. 原生形狀 ──
            else if (renderAs === 'OOXML_SHAPE') {
                let fill = '#FFFFFF';
                if (o.fill) {
                    if (typeof o.fill === 'string') fill = o.fill;
                    else if (o.fill.color) fill = o.fill.color;
                } else {
                    const colorMatch = (o.style || '').match(/background-color\s*:\s*([^;]+)/);
                    if (colorMatch) fill = colorMatch[1].trim();
                }
                if (fill && !fill.startsWith('#')) fill = '#' + fill;
                
                svgBody += `<rect x="${o.x_px || 0}" y="${o.y_px || 0}" width="${o.w_px || 100}" height="${o.h_px || 100}" fill="${fill}" />\n`;
            }
            // ── C. 向量圖示 (ICON_ASSET / SVG_DECORATION) ──
            else if (renderAs === 'ICON_ASSET' || renderAs === 'SVG_DECORATION') {
                const subFolder = renderAs === 'ICON_ASSET' ? 'icons' : '';
                const assetPath = path.join(this.outputPath, 'assets', subFolder, `${elem.id}.svg`);
                if (fs.existsSync(assetPath)) {
                    let inlineSvg = fs.readFileSync(assetPath, 'utf8');
                    // 移除 xml 宣告
                    inlineSvg = inlineSvg.replace(/<\?xml[^>]*\?>/gi, '').trim();
                    
                    // 動態解析 viewBox 或 width/height 作為基礎尺寸
                    let baseW = 1000;
                    let baseH = 900;
                    
                    const vbMatch = inlineSvg.match(/viewBox=["']([^"']+)["']/i);
                    if (vbMatch) {
                        const parts = vbMatch[1].trim().split(/\s+/);
                        if (parts.length === 4) {
                            const w = parseFloat(parts[2]);
                            const h = parseFloat(parts[3]);
                            if (!isNaN(w) && w > 0 && !isNaN(h) && h > 0) {
                                baseW = w;
                                baseH = h;
                            }
                        }
                    } else {
                        const wMatch = inlineSvg.match(/width=["']([^"']+)["']/i);
                        const hMatch = inlineSvg.match(/height=["']([^"']+)["']/i);
                        if (wMatch && hMatch) {
                            const w = parseFloat(wMatch[1]);
                            const h = parseFloat(hMatch[1]);
                            if (!isNaN(w) && w > 0 && !isNaN(h) && h > 0) {
                                baseW = w;
                                baseH = h;
                            }
                        }
                    }

                    // 將 inline SVG 放入 <svg> 容器內作定位
                    svgBody += `<g transform="translate(${o.x_px || 0}, ${o.y_px || 0}) scale(${(o.w_px || 100) / baseW}, ${(o.h_px || 100) / baseH})">\n${inlineSvg}\n</g>\n`;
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
        return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">\n${svgBody}</svg>`;
    }





    /**
     * [V3.5.2] GATE 3.5: PPTX 真實截圖審核 (Real PPTX Screenshot Audit)
     * 使用 LibreOffice headless 模式將實體 PPTX 轉為 PNG，供 AI 三方比對。
     */
    async screenshotAudit(pptxPath) {
        const auditDir = path.join(this.outputPath, 'audits');
        console.log(`📸 [Engine V3.5.2] 正在呼叫 LibreOffice 進行實體 PPTX 截圖...`);
        console.log(`   PPTX 路徑: ${pptxPath}`);
        console.log(`   輸出目錄: ${auditDir}`);
        try {
            const files = await this._screenshotPptxWithLibreOffice(pptxPath, auditDir);
            console.log(`✅ [Engine V3.5.2] PPTX 截圖成功，共 ${files.length} 頁，存放於: ${auditDir}`);
        } catch (err) {
            console.error(`❌ [Engine V3.5.2] LibreOffice 截圖失敗:`, err.message);
            throw err;
        }
    }

}

const _engine = new Engine();
module.exports = _engine;

// ─── CLI 主程式入口 ───────────────────────────────────────────────
// 使用方式:
//   node engine.js --manifest [projectPath] [outputFileName]
if (require.main === module) {
    const args = process.argv.slice(2);
    const cmd = args[0];
    const target = args[1];
    const outName = args[2] || 'presentation.pptx';

    if (!cmd || !target) {
        console.log('使用方式:');
        console.log('  node engine.js --manifest [projectPath] [outputFileName]');
        console.log('  node engine.js --list-user-images [projectPath]');
        process.exit(1);
    }

    (async () => {
        try {
            if (cmd === '--screenshot-template') {
                const projectPath = path.resolve(target);
                await _engine.init(projectPath);
                // 尋找範本 PPTX（依序查找）
                const searchDirs = [
                    path.join(projectPath, 'scratch/template_dna/source.pptx'),
                    path.join(projectPath, 'templates')
                ];
                let templatePath = null;
                for (const c of searchDirs) {
                    if (!fs.existsSync(c)) continue;
                    templatePath = fs.statSync(c).isDirectory()
                        ? fs.readdirSync(c).filter(f => f.endsWith('.pptx')).map(f => path.join(c, f))[0]
                        : c;
                    if (templatePath) break;
                }
                if (!templatePath) {
                    console.error('找不到範本 PPTX，請放置於 scratch/template_dna/source.pptx');
                    process.exit(1);
                }
                const screenshotDir = path.join(projectPath, 'scratch/template_dna/screenshots');
                const files = await _engine._screenshotPptxWithLibreOffice(templatePath, screenshotDir);
                console.log(`✅ 範本截圖完成，共 ${files.length} 頁`);
                files.forEach(f => console.log(`  - ${f}`));
                process.exit(0);
            } else if (cmd === '--print-scale') {
                const projectPath = path.resolve(target);
                const BlueprintManager = require('./core/BlueprintManager');
                const templateDim = BlueprintManager.getDimensions(projectPath);
                let inch_h = 7.5, px_h = 1080;
                if (templateDim) {
                    inch_h = parseFloat((templateDim.h / 914400).toFixed(4));
                    px_h = Math.round(1920 / (templateDim.w / templateDim.h));
                }
                const toPt = px => Math.round(px * inch_h * 72 / px_h);
                const params = {
                    template_inch_h: inch_h, virtual_px_h: px_h,
                    px_floor: { TITLE: 72, SUBTITLE: 56, BODY: 48, CAPTION: 40 },
                    pt_result: { "72px(TITLE)": toPt(72)+"pt", "56px(SUBTITLE)": toPt(56)+"pt", "48px(BODY)": toPt(48)+"pt", "40px(CAPTION)": toPt(40)+"pt" }
                };
                const outPath = path.join(projectPath, 'scratch/template_dna/scale_params.json');
                fs.mkdirSync(path.dirname(outPath), { recursive: true });
                fs.writeFileSync(outPath, JSON.stringify(params, null, 2));
                console.log(JSON.stringify(params, null, 2));
                process.exit(0);
            } else if (cmd === '--list-user-images') {
                const projectPath = path.resolve(target);
                const images = listUserImages(projectPath);
                console.log(JSON.stringify(images, null, 2));
                process.exit(0);
            } else if (cmd === '--manifest') {
                // V3.0：AI manifest 驅動模式
                const projectPath = path.resolve(target);
                const manifestPath = path.join(projectPath, 'render_manifest.json');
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
                const manifestPath = path.join(projectPath, 'render_manifest.json');
                await _engine.init(projectPath);
                await _engine.captureAssets(manifestPath);

            } else if (cmd === '--audit-layout') {
                // V3.5：佈局審核模式
                const projectPath = path.resolve(target);
                const manifestPath = path.join(projectPath, 'render_manifest.json');
                await _engine.init(projectPath);
                await _engine.auditLayout(manifestPath);

            } else if (cmd === '--screenshot-audit') {
                // V3.5.2：真實 PPTX 截圖審核模式
                const projectPath = path.resolve(target);
                const outFileName = args[2] || 'presentation.pptx';
                const pptxPath = path.join(projectPath, 'outputs', outFileName);
                if (!fs.existsSync(pptxPath)) {
                    console.error(`❌ 找不到編譯後的 PPTX: ${pptxPath}`);
                    process.exit(1);
                }
                await _engine.init(projectPath);
                await _engine.screenshotAudit(pptxPath);



             } else if (cmd === '--xml-health-check') {
                // GATE 3.1: XML 結構健康檢查
                const projectPath = path.resolve(target);
                const outFileName = args[2] || 'presentation.pptx';
                const pptxPath = path.join(projectPath, 'outputs', outFileName);
                if (!fs.existsSync(pptxPath)) {
                    console.error(`❌ 找不到欲檢查的 PPTX 檔案: ${pptxPath}`);
                    process.exit(1);
                }
                await _engine.init(projectPath);
                console.log(`🛡️ [CLI] 執行健康度獨立檢查: ${pptxPath}`);
                const PptxHealthChecker = require('./utils/pptx_health_checker');
                const result = await PptxHealthChecker.checkHealth(pptxPath, projectPath);
                console.log(`\n📊 檢查結果：${result.passed ? '🟢 PASS' : '🔴 FAIL'} (Fatal: ${result.fatals}, Warning: ${result.warnings})`);
                console.log(`📝 詳細報告已輸出至: ${path.join(projectPath, 'scratch', 'audit', 'gate31_health_report.md')}`);
                if (!result.passed) {
                    process.exit(1);
                }

            } else if (cmd === '--auto-patch') {
                // GATE 3.1: XML 結構自動修補
                const projectPath = path.resolve(target);
                const outFileName = args[2] || 'presentation.pptx';
                const pptxPath = path.join(projectPath, 'outputs', outFileName);
                if (!fs.existsSync(pptxPath)) {
                    console.error(`❌ 找不到欲修補的 PPTX 檔案: ${pptxPath}`);
                    process.exit(1);
                }
                await _engine.init(projectPath);
                console.log(`🔧 [CLI] 執行獨立自動修補: ${pptxPath}`);
                const PptxAutoPatcher = require('./utils/pptx_auto_patcher');
                const patched = await PptxAutoPatcher.patch(pptxPath, projectPath);
                if (patched) {
                    console.log(`✅ 已完成自動修補！`);
                    // 重新跑一次健康檢查
                    const PptxHealthChecker = require('./utils/pptx_health_checker');
                    const recheck = await PptxHealthChecker.checkHealth(pptxPath, projectPath);
                    console.log(`📊 重新檢查結果：${recheck.passed ? '🟢 PASS' : '🔴 FAIL'}`);
                } else {
                    console.log(`ℹ️ 無需修補任何項目或找不到修補對象。`);
                }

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
