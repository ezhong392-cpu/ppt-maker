/**
 * PPT-MASTER Renderer (V2.2 Computational Aristocracy)
 * 職責：原子化渲染引擎。負責將設計藍圖轉化為可被收割或編譯的抽象 Buffer。
 * 核心策略：混合渲染 (Hybrid Rendering) - 鎖定內容編輯權，收割大氣美感。
 */

const BlueprintManager = require('./BlueprintManager');
const DesignWisdom = require('./DesignWisdom');
const AestheticToolkit = require('./AestheticToolkit');
const Capacitor = require('./OOXML_Capacitor');

const CONST = {
    PHYSICAL: { WIDTH: 1920, HEIGHT: 1080, DPI: 192 },
    LAYERS: { BACKGROUND: 0, DECOR: 10, CONTENT: 50, OVERLAY: 100 },
    DEFAULTS: { FONT_FACE: 'Inter' }
};

class Renderer {
    constructor(context = {}) {
        this.context = context;
        this.buffer = [];
        this.styles = [];
        this.theme = { primary: '007AFF', bg: 'FFFFFF' };
        this._idCounter = 0;
        this.options = context.options || { themeName: 'LIGHT_LUXURY' };
        
        // 字級限制 (DPI 192 基準)
        this.FONT = { TITLE: 80, SUBTITLE: 32, BODY: 24 };
        this.minFontSize = 12;

        // OOXML EMU Mapping (1 pt = 12700 EMUs)
        this.EMU = (pt) => Math.round(pt * 12700);
    }

    /**
     * V2.2: 藍圖驅動渲染 (Blueprint-Driven Layout) - 混合大師版
     */
    useBlueprint(content) {
        const textCount = (content.title ? 1 : 0) + (content.subtitle ? 1 : 0) + (content.items ? content.items.length : 0);
        const picCount = 0; 

        console.log(`🎨 [Renderer] 啟動 V2.2 混合大師渲染程序 (T:${textCount})...`);
        let blueprint = BlueprintManager.query(textCount, picCount);

        if (!blueprint) {
            console.warn(`⚠️ [Renderer] 找不到合適藍圖，將採預設佈局。`);
            return;
        }

        const { items, theme, density, archetype } = DesignWisdom.mapContent(blueprint, content, this.options.themeName || 'LIGHT_LUXURY');
        this.theme = theme;

        // 1. 自動化底層渲染
        this.rect({
            x: 0, y: 0, w: 1920, h: 1080,
            fill: { color: theme.bg },
            layer: 0,
            dataset: { role: 'background-base', native: 'true' }
        });

        // 2. 渲染背景氛圍層 (Atmosphere Layer) - 基於畫布平衡演算法
        const weight = DesignWisdom.calculateVisualWeight(items);
        this.renderAtmosphere(archetype, weight);

        // 3. 執行內容渲染 (憲法鎖定：內容文字永遠原生)
        items.forEach(it => {
            this.text({
                ...it,
                content: it.text,
                layer: 50,
                dataset: { native: 'true' }
            });
        });
    }

    renderAtmosphere(archetype, weight) {
        const x = weight.x * 1920;
        const y = weight.y * 1080;
        if (archetype === 'GLASS_MODERN') {
            this.blob({ 
                id: 'bg-glass-main', x: x - 450, y: y - 450, w: 900, h: 900, 
                fill: { color: this.theme.primary, alpha: 0.15 }, 
                style: 'filter: blur(120px);', dataset: { complex: 'true' }
            });
            const altX = (1 - weight.x) * 1920;
            this.blob({ 
                id: 'bg-glass-alt', x: altX - 250, y: 1080 * 0.8, w: 500, h: 500, 
                fill: { color: this.theme.accent || this.theme.primary, alpha: 0.1 }, 
                style: 'filter: blur(80px);', dataset: { complex: 'true' }
            });
            this.complexDecor({
                id: 'bg-mesh-grid', x: 0, y: 0, w: 1920, h: 1080,
                style: 'background-image: radial-gradient(circle at 2px 2px, rgba(127,127,127,0.15) 1px, transparent 0); background-size: 40px 40px;',
                dataset: { complex: 'true' }
            });
        }
    }

    glassPanel(opts) {
        this.rect({
            ...opts, id: `${opts.id}-blur`,
            fill: { color: opts.fill.color, alpha: 0.1 },
            style: `backdrop-filter: blur(20px); border: 1px solid rgba(255,255,255,0.2); ${opts.style || ''}`,
            dataset: { complex: 'true' }
        });
        this.rect({
            ...opts, id: `${opts.id}-border`,
            fill: { color: 'FFFFFF', alpha: 0 },
            line: { color: 'FFFFFF', alpha: 0.3, width: 1 },
            dataset: { native: 'true' }
        });
    }

    generateId(type) {
        this._idCounter++;
        return `${type}-${this._idCounter}`;
    }

    renderElements(elements) {
        if (!elements || !Array.isArray(elements)) return;
        elements.forEach((el, idx) => {
            const type = el.type.toLowerCase();
            const id = el.id || `item-${type}-${idx}`;
            if (this[type]) this[type]({ ...el, id });
        });
    }

    getHexColor(colorStr) { return AestheticToolkit.getHexColor(colorStr); }
    checkContrast(fg, bg) { return AestheticToolkit.checkContrast(fg, bg || this.theme.bg); }

    rect(opts) {
        const id = opts.id || this.generateId('rect');
        const style = opts.style || '';
        const alpha = (opts.alpha !== undefined) ? opts.alpha : (opts.opacity !== undefined ? opts.opacity : 1);
        this.buffer.push({
            id, type: 'shape', shapeType: 'rect',
            layer: (opts.layer !== undefined) ? opts.layer : 10,
            isComplex: Capacitor.isTooComplex(style, 'rect', opts.dataset),
            options: {
                ...opts, x: opts.x || 0, y: opts.y || 0, w: opts.w || 100, h: opts.h || 100,
                fill: opts.fill ? { ...opts.fill, color: this.getHexColor(opts.fill.color) } : null,
                line: opts.line ? { ...opts.line, color: this.getHexColor(opts.line.color) } : null,
                style: `${style}; opacity: ${alpha};`,
                dataType: 'shape',
                dataset: opts.dataset || {},
                exportType: opts.export || (Capacitor.isTooComplex(style, 'rect', opts.dataset) ? 'image' : 'vector')
            }
        });
    }

    text(contentOrOpts, optsIfTraditional) {
        let content, opts;
        if (typeof contentOrOpts === 'object') { opts = contentOrOpts; content = opts.content || ""; }
        else { content = contentOrOpts; opts = optsIfTraditional || {}; }
        const id = opts.id || this.generateId('text');
        this.buffer.push({
            id, type: 'text', layer: opts.layer || 50, content,
            isComplex: false, // 文字絕對原生
            options: {
                ...opts, x: opts.x || 0, y: opts.y || 0, w: opts.w || 800,
                fontSize: Math.max(opts.fontSize || 24, 12),
                color: this.getHexColor(opts.color || this.theme.primary),
                fontFace: opts.fontFace || 'Inter',
                align: opts.align || 'left',
                dataType: 'text',
                dataset: { ...opts.dataset, native: 'true' },
                exportType: 'vector'
            }
        });
    }

    complexDecor(opts) {
        const id = opts.id || this.generateId('complex');
        const style = opts.style || '';
        const dataset = opts.dataset || {};
        // [V2.6 修正] 使用 OOXML_Capacitor 判斷是否真的需要截圖
        // 而非強制所有元素為 complex
        // ✓ 純色矩形 (solidFill) → native addShape
        // ✓ border-radius → native roundRect
        // ✓ border → native line
        // ✗ linear-gradient, radial-gradient, box-shadow, blur → screenshot
        const isComplex = Capacitor.isTooComplex(style, 'rect', dataset);
        this.buffer.push({
            id, type: 'shape', shapeType: 'rect', layer: opts.layer || 0,
            isComplex,
            options: {
                ...opts, x: opts.x || 0, y: opts.y || 0, w: opts.w || 1920, h: opts.h || 1080,
                style: `${style};`, dataType: 'shape',
                dataset: { ...dataset },
                exportType: isComplex ? 'image' : 'vector'
            }
        });
    }

    blob(opts) {
        const borderRadius = opts.borderRadius || "60% 40% 30% 70% / 60% 30% 70% 40%";
        this.complexDecor({ ...opts, style: `border-radius: ${borderRadius}; ${opts.style || ''}` });
    }

    image(srcOrOpts) {
        const opts = typeof srcOrOpts === 'object' ? srcOrOpts : { src: srcOrOpts };
        const id = opts.id || this.generateId('img');
        this.buffer.push({
            id, type: 'image', layer: opts.layer || 50,
            options: { ...opts, dataType: 'image', exportType: 'image' }
        });
    }

    /**
     * V3 AI Sovereign: 顯式渲染介面 (Explicit Coordinate Control)
     * 允許 AI 直接指定物理座標與風格，不經由自動佈局。
     */
    rawText(content, opt = {}) {
        const id = `txt_${++this._idCounter}`;
        const item = {
            id,
            type: 'text',
            content,
            layer: opt.layer || CONST.LAYERS.CONTENT,
            options: {
                x: opt.x || 0,
                y: opt.y || 0,
                w: opt.w || 500,
                h: opt.h || 100,
                fontSize: opt.fontSize || 24,
                color: opt.color ? this.getHexColor(opt.color) : 'FFFFFF',
                fontFace: opt.fontFace || 'Inter',
                bold: opt.bold || false,
                align: opt.align || 'left',
                lineHeight: opt.lineHeight || 1.1,
                style: opt.customStyle || '',
                dataset: { native: 'true' },
                exportType: 'vector'
            }
        };
        this.buffer.push(item);
        return id;
    }

    /**
     * V3 AI Sovereign: 高階大氣層 (Advanced Atmosphere)
     * 建立 NotebookLM 級別的多層次視覺深度。
     */
    atmosphereV3(settings = {}) {
        // [V3.1 Fix] CSS_CLASS_EXPANSION: 將 class 對應的實際 CSS 展開進 style 字串
        // 確保 isTooComplex() 與 GATE 2.5 都能掃描到危險屬性（radial-gradient、blur 等）

        // 1. 基底 Mesh Gradient
        // mesh-gradient-1 class 的實際 CSS：radial-gradient + filter:blur → 黑名單必中
        const MESH_GRADIENT_CSS = [
            'background: radial-gradient(at 0% 0%, #1A73E8 0, transparent 50%),',
            'radial-gradient(at 50% 0%, #00FF41 0, transparent 50%),',
            'radial-gradient(at 100% 0%, #FF1744 0, transparent 50%);',
            'filter: blur(60px); opacity: 0.4;'
        ].join(' ');
        this.buffer.push({
            id: 'atm_mesh',
            type: 'shape',
            isComplex: true,  // 強制 true，不依賴 isTooComplex 掃描
            layer: CONST.LAYERS.BACKGROUND,
            options: {
                x: 0, y: 0, w: 1920, h: 1080,
                class: 'mesh-gradient-1',
                // [V3.1] style 展開 class CSS，讓 GATE 2.5 可讀取到危險屬性
                style: MESH_GRADIENT_CSS + (settings.meshStyle ? ' ' + settings.meshStyle : ''),
                exportType: 'image'
            }
        });

        // 2. 隨機有機流體 (Blobs)
        // canvas-blob class CSS: filter:blur，已在 style 中內聯，無需額外展開
        const blobs = settings.blobs || [];
        blobs.forEach((b, i) => {
            this.buffer.push({
                id: `atm_blob_${i}`,
                type: 'shape',
                isComplex: true,  // 強制 true
                layer: CONST.LAYERS.DECOR,
                options: {
                    x: b.x, y: b.y, w: b.w, h: b.h,
                    class: 'canvas-blob',
                    // [V3.1] filter:blur 已內聯，isTooComplex 可正確掃到
                    style: `border-radius: 50%; background: ${b.color || '#1A73E8'}; opacity: ${b.alpha || 0.3}; filter: blur(80px);`,
                    exportType: 'image'
                }
            });
        });
    }

    /**
     * 建立玻璃面板容器 (Glass Panel)
     */
    glassPanel(x, y, w, h, opt = {}) {
        const id = `glass_${++this._idCounter}`;
        // [V3.1 Fix] CSS_CLASS_EXPANSION: glass-morphism 的 backdrop-filter 展開進 style
        // backdrop-filter 是 PPT 黑名單屬性，必須強制走截圖路徑
        const GLASS_MORPHISM_CSS = [
            'background: rgba(255,255,255,0.05);',
            'backdrop-filter: blur(20px);',
            '-webkit-backdrop-filter: blur(20px);',
            'border: 1px solid rgba(255,255,255,0.1);',
            'box-shadow: 0 8px 32px 0 rgba(0,0,0,0.37);'
        ].join(' ');
        this.buffer.push({
            id,
            type: 'shape',
            isComplex: true,  // 強制 true，backdrop-filter 永遠截圖
            layer: opt.layer || CONST.LAYERS.DECOR,
            options: {
                x, y, w, h,
                class: 'glass-morphism',
                rectRadius: opt.borderRadius || 20,
                // [V3.1] GLASS_MORPHISM_CSS 展開，確保 GATE 2.5 看到 backdrop-filter
                style: GLASS_MORPHISM_CSS + (opt.customStyle ? ' ' + opt.customStyle : ''),
                exportType: 'image'
            }
        });
        return id;
    }

    /**
     * 章節標記與排版節奏 (Semantic Marker)
     */
    marker(text, x, y) {
        this.rawText(text, {
            x, y, fontSize: 14, color: '00FFD1', 
            fontFace: 'JetBrains Mono', bold: true,
            customStyle: 'letter-spacing: 2px; text-transform: uppercase;'
        });
    }

    getSortedBuffer() {
        return [...this.buffer].sort((a, b) => (a.layer || 10) - (b.layer || 10));
    }

    finalize() {
        return {
            theme: this.theme,
            buffer: this.getSortedBuffer(),
            styles: this.styles
        };
    }



    clear() { this.buffer = []; }
}

module.exports = Renderer;
