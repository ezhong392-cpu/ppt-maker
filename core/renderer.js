const path = require('path');
const CONST = require('./constants');
const BlueprintManager = require('./BlueprintManager');
const DesignWisdom = require('./DesignWisdom');
const Capacitor = require('./OOXML_Capacitor');


/**
 * PPT-MASTER Core Renderer (Cells)
 * 職責：原子化渲染單元。提供客觀、1:1 的資料結構生成。
 * 核心升級：移除所有非客觀組件掛載與魔法縮放。
 */
class Renderer {
    constructor(theme = {}, context = {}, options = {}) {
        this.theme = {
            primary: theme.primary || CONST.DEFAULTS.COLOR,
            accent: theme.accent || 'FF4081',
            bg: theme.bg || CONST.DEFAULTS.BG_COLOR
        };
        this.context = context; 
        this.options = options;
        this.buffer = [];
        this.styles = [];
        this._idCounter = 0; 
        
        // V2.1.9 Typography Scale (Projection Optimized)
        this.FONT = {
            HERO: 100,   // 大張力標題 (原 80)
            SUB: 48,     // 副標題 (原 32)
            BODY: 32,    // 內文 (原 24)
            DETAIL: 24   // 註解/細節 (原 16)
        };
        this.minFontSize = 20; // 投影守衛：低於此大小在遠處將難以閱讀

        
        // 8pt Grid Helper: 將座標單位 (Unit) 轉換為物理像素 (Pixel)
        this.grid = (val) => Math.max(0, val * 8);
        
        // OOXML EMU Mapping (1 pt = 12700 EMUs)
        this.EMU = (pt) => Math.round(pt * 12700);
    }

    /**
     * V2.1: 藍圖驅動渲染 (Blueprint-Driven Layout)
     * @param {Object} content { title: string, subtitle: string, items: string[] }
     */
    useBlueprint(content) {
        const textCount = (content.title ? 1 : 0) + (content.subtitle ? 1 : 0) + (content.items ? content.items.length : 0);
        const picCount = 0; // 目前圖片佔位符邏輯由智慧引擎判斷

        console.log(`🎨 [Renderer] 正在為內容 (T:${textCount}) 匹配最佳藍圖...`);
        let blueprint = BlueprintManager.query(textCount, picCount);

        if (!blueprint) {
            console.warn(`⚠️ [Renderer] 找不到合適藍圖，將採預設佈局。`);
            return;
        }

        // 若內容比藍圖多，執行動態擴充
        blueprint = BlueprintManager.replicate(blueprint, textCount);

        // 使用 DesignWisdom 進行語義對位
        const mappedItems = DesignWisdom.mapContent(blueprint, content);

        console.log(`✅ [Renderer] 成功選用藍圖: ${blueprint.id}`);

        // 批量渲染物件
        mappedItems.forEach(item => {
            this.text({
                id: item.id,
                content: item.text,
                x: item.x,
                y: item.y,
                w: item.w,
                h: item.h,
                fontSize: item.fontSize,
                align: 'left', // 暫定，未來可從藍圖獲取
                layer: CONST.LAYERS.CONTENT
            });
        });
    }

    /**
     * 生成唯一 ID

     */
    generateId(type) {
        this._idCounter++;
        const slideIdent = (this.context.name || '0').replace(/[^a-zA-Z0-9]/g, '');
        return `${type}-${slideIdent}-${this._idCounter}`;
    }

    /**
     * 原子物件渲染邏輯
     */
    renderElements(elements) {
        if (!elements || !Array.isArray(elements)) return;
        
        elements.forEach((el, idx) => {
            const type = el.type.toLowerCase();
            const id = el.id || `item-${this.context.name || '0'}-${type}-${idx}`;
            
            if (this[type] && typeof this[type] === 'function') {
                this[type]({ ...el, id });
            } else if (type === 'circle' && this.circle) {
                this.circle({ ...el, id });
            } else {
                console.warn(`[Renderer] Unsupported element type: ${type}`);
            }
        });
    }

    // --- 輔助工具 ---

    getHexColor(colorStr) {
        if (!colorStr) return "FFFFFF";
        let hex = colorStr.toString().replace('#', '');
        if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
        return hex.toUpperCase();
    }

    addStyle(css) {
        if (!this.styles.includes(css)) this.styles.push(css);
    }

    /**
     * V12.0 對比度檢測 (WCAG 4.5:1 標準)
     */
    checkContrast(fg, bg) {
        const getL = (hex) => {
            const r = parseInt(hex.slice(0, 2), 16) / 255;
            const g = parseInt(hex.slice(2, 4), 16) / 255;
            const b = parseInt(hex.slice(4, 6), 16) / 255;
            const a = [r, g, b].map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
            return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
        };
        const l1 = getL(fg);
        const l2 = getL(bg || this.theme.bg.replace('#',''));
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        
        // V12.6 強化：若比值小於 3.0，視為完全不可見；若小於 4.5，視為低對比警告。
        return ratio >= 4.5;
    }

    // --- 核心積木 (Primitives) ---

    /**
     * 矩形 / 基礎色塊
     */
    rect(opts) {
        const id = opts.id || this.generateId('rect');
        const style = opts.style || '';
        
        // 語義化修復：提取 alpha 與 rotation
        const alpha = (opts.alpha !== undefined) ? opts.alpha : (opts.opacity !== undefined ? opts.opacity : 1);
        const rotation = (opts.rotation !== undefined) ? opts.rotation : 0;

        this.buffer.push({
            id,
            type: 'shape',
            shapeType: 'rect',
            // V12.6 核心保護：Layer 0 僅限背景使用，一般物件最低為 1
            layer: (opts.layer !== undefined) ? Math.max(opts.layer === 0 ? 0 : 1, opts.layer) : 10,
            animation: opts.animation || null,
            alpha,
            rotation,
            // [V2.1.25] 動態映射判定：交由 Capacitor 決定是否需要描圖
            isComplex: Capacitor.isTooComplex(style, 'rect'),

            options: {
                ...opts,
                x: opts.x || 0,
                y: opts.y || 0,
                w: opts.w || 100,
                h: opts.h || 100,
                alpha,
                rotation,
                fill: opts.fill ? { ...opts.fill, color: this.getHexColor(opts.fill.color) } : { color: this.theme.primary },
                line: opts.line ? { ...opts.line, color: this.getHexColor(opts.line.color) } : null,
                class: opts.class || '',
                style: `${style}; opacity: ${alpha}; transform: rotate(${rotation}deg);`,
                dataType: 'shape',
                exportType: opts.export || 'vector'
            }
        });
    }

    /**
     * 文字物件
     */
    text(contentOrOpts, optsIfTraditional) {
        let content, opts;
        if (typeof contentOrOpts === 'object' && !optsIfTraditional) {
            opts = contentOrOpts;
            content = opts.content || "";
        } else {
            content = contentOrOpts;
            opts = optsIfTraditional || {};
        }

        const id = opts.id || this.generateId('text');
        const style = opts.style || '';
        
        // 語義化屬性
        const alpha = (opts.alpha !== undefined) ? opts.alpha : 1;
        const rotation = (opts.rotation !== undefined) ? opts.rotation : 0;

        this.buffer.push({
            id,
            type: 'text',
            layer: opts.layer || CONST.LAYERS.CONTENT,
            content: content,
            animation: opts.animation || null,
            alpha,
            rotation,
            // [V2.1.25] 文字映射判定
            isComplex: Capacitor.isTooComplex(style, 'text'),

            options: {
                ...opts,
                x: opts.x || 0,
                y: opts.y || 0,
                w: opts.w || 800,
                h: opts.h || (opts.fontSize ? opts.fontSize * 1.5 : 50), 
                alpha,
                rotation,
                fontSize: Math.max(opts.fontSize || this.FONT.BODY, this.minFontSize),

                color: (() => {
                    const target = this.getHexColor(opts.color || this.theme.primary);
                    const bg = this.getHexColor(this.theme.bg);
                    if (!this.checkContrast(target, bg)) {
                        console.warn(`[V15.0] Contrast Warning: Text "${content.substring(0, 10)}..." has low visibility on bg.`);
                    }
                    return target;
                })(),
                fontFace: opts.fontFace || CONST.DEFAULTS.FONT_FACE,
                align: opts.align || 'left',
                bold: opts.bold || false,
                class: opts.class || '',
                style: `line-height: 1.3; letter-spacing: 0.02em; ${style}; opacity: ${alpha}; transform: rotate(${rotation}deg);`,
                dataType: 'text',
                dataLayer: opts.layer || CONST.LAYERS.CONTENT,
                exportType: 'vector'
            }
        });
    }

    /**
     * 圓形 / 橢圓物件
     */
    circle(opts) {
        const id = opts.id || this.generateId('circle');
        const style = opts.style || '';
        const alpha = (opts.alpha !== undefined) ? opts.alpha : 1;
        const rotation = (opts.rotation !== undefined) ? opts.rotation : 0;

        this.buffer.push({
            id,
            type: 'shape',
            shapeType: 'ellipse',
            layer: (opts.layer !== undefined) ? opts.layer : 10,
            animation: opts.animation || null,
            alpha,
            rotation,
            // [V2.1.25] 圓形映射判定
            isComplex: Capacitor.isTooComplex(style, 'circle'),

            options: {
                ...opts,
                x: opts.x || 0,
                y: opts.y || 0,
                w: opts.w || 100,
                h: opts.h || 100,
                alpha,
                rotation,
                fill: opts.fill ? { ...opts.fill, color: this.getHexColor(opts.fill.color) } : { color: this.theme.primary },
                line: opts.line ? { ...opts.line, color: this.getHexColor(opts.line.color) } : null,
                class: opts.class || '',
                style: `${style}; opacity: ${alpha}; transform: rotate(${rotation}deg);`,
                dataType: 'shape',
                exportType: opts.export || 'vector'
            }
        });
    }

    /**
     * V2.1.8: 複雜美學裝飾 (Complex Aesthetics)
     * 支援：網格漸變、毛玻璃、流體背景
     */
    complexDecor(opts) {
        const id = opts.id || this.generateId('complex');
        const style = opts.style || '';
        const alpha = (opts.alpha !== undefined) ? opts.alpha : 1;
        
        this.buffer.push({
            id,
            type: 'shape',
            shapeType: 'rect',
            layer: (opts.layer !== undefined) ? opts.layer : 0, // 預設層為背景層
            alpha,
            // [V2.1.40] 大腦進化判定偵測
            isComplex: (() => {
                const res = Capacitor.isTooComplex(style, 'rect');
                if (id && id.includes('04technologyjs-2')) console.log(`🔍 [BRAIN DEBUG] Item ${id} Capacitor result: ${res}`);
                return res;
            })(),
            options: {
                ...opts,
                x: opts.x || 0,
                y: opts.y || 0,
                w: opts.w || 1920,
                h: opts.h || 1080,
                fill: opts.fill ? { ...opts.fill, color: this.getHexColor(opts.fill.color) } : null,
                class: `canvas-complex ${opts.class || ''}`,
                style: `${style}; opacity: ${alpha};`,
                dataType: 'shape',
                'data-complex': 'true', // 引導引擎執行截圖收割
                exportType: 'image'
            }
        });
    }

    /**
     * V2.1.8: 有機流體塊 (Organic Blobs)
     */
    blob(opts) {
        // 預設一組極具動感的 8 參數 border-radius
        const defaultBlob = "60% 40% 30% 70% / 60% 30% 70% 40%";
        const borderRadius = opts.borderRadius || defaultBlob;
        
        this.complexDecor({
            ...opts,
            class: `canvas-blob ${opts.class || ''}`,
            style: `border-radius: ${borderRadius}; ${opts.style || ''}`
        });
    }


    /**
     * 圖片物件
     */
    image(srcOrOpts, optsIfTraditional) {
        let src, opts;
        if (typeof srcOrOpts === 'object' && !optsIfTraditional) {
            opts = srcOrOpts;
            src = opts.src || opts.path;
        } else {
            src = srcOrOpts;
            opts = optsIfTraditional || {};
        }

        const id = opts.id || this.generateId('img');
        this.buffer.push({
            id,
            type: 'image',
            layer: opts.layer || CONST.LAYERS.CONTENT,
            animation: opts.animation || null,
            isComplex: !!opts.style, // 自動偵測複雜樣式
            options: {
                ...opts,
                x: opts.x || 0,
                y: opts.y || 0,
                w: opts.w || 400,
                h: opts.h || 300,
                src,
                path: src,
                class: opts.class || '',
                style: opts.style || '',
                dataType: 'image',
                exportType: 'image'
            }
        });
    }

    // --- 輸出處理 ---

    getSortedBuffer() {
        // 核心邏輯：先按 Layer 排序，若 Layer 相同，則將 type: 'text' 排在最後 (頂層)
        return [...this.buffer].sort((a, b) => {
            const la = (a.layer !== undefined) ? a.layer : 10;
            const lb = (b.layer !== undefined) ? b.layer : 10;
            
            // 核心邏輯：Layer 0 (背景) 永遠在最底層
            if (la === 0 && lb !== 0) return -1;
            if (la !== 0 && lb === 0) return 1;
            
            // 1. 先按 Layer 排序
            if (la !== lb) return la - lb;
            
            // 2. 若 Layer 相同，文字(text) 永遠在 向量(shape/image) 頂層
            if (a.type === 'text' && b.type !== 'text') return 1;
            if (a.type !== 'text' && b.type === 'text') return -1;
            
            return 0;
        });
    }

    clear() {
        this.buffer = [];
        this.styles = [];
    }
}

module.exports = Renderer;
