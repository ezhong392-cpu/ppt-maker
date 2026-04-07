const fs = require('fs');
const path = require('path');

/**
 * PPT Master V9.3.3: 約束驅動沙盒渲染器 (High-Fidelity Nerve System)
 * 核心升級：
 * 1. 語義化 ID 聯動 (Semantic DNA)
 * 2. 智慧座標歸一化 (1920x1080 絕對像素)
 * 3. 文字天花板保護 (Layer Protection)
 */
class Renderer {
    constructor(theme, context = {}, options = {}) {
        this.theme = theme;
        this.context = context; // 包含 name, index 等
        this.options = options;
        this.buffer = [];
        this.styles = []; 
        this.CANVAS_W = 1920;
        this.CANVAS_H = 1080;
        this.GRID_W = 10;
        this.GRID_H = 5.625;
        this.SAFE_FONTS = ['Microsoft JhengHei', 'Arial', 'Roboto', 'PingFang TC'];
        
        // 自動掛載組件
        const components = require('./components');
        for (let key in components) {
            if (typeof components[key] === 'function') {
                this[key] = (...args) => components[key](this, ...args);
                const shorthand = key.replace(/^draw/, '').charAt(0).toLowerCase() + key.replace(/^draw/, '').slice(1);
                this[shorthand] = (...args) => components[key](this, ...args);
            }
        }
    }

    renderElements(elements) {
        if (!elements || !Array.isArray(elements)) return;
        
        elements.forEach((el, idx) => {
            const type = el.type.toLowerCase();
            // 為每個元素預生成語義化 ID
            const semanticId = `item-${this.context.name || '0'}-${type}-${idx}`;
            
            if (this[type] && typeof this[type] === 'function') {
                this[type]({ ...el, id: semanticId });
            } else if (type === 'custom' && el.render) {
                // 文字天花板預警：如果 custom 元件包含文字，確保其層級不低於 3
                const safeLayer = (el.layer || 1);
                el.render(this);
                
                // 標記最後一個加入 buffer 的項目 ID
                if (this.buffer.length > 0) {
                    this.buffer[this.buffer.length - 1].id = semanticId;
                }
            }
        });
    }

    // --- 座標與顏色轉換 ---

    norm(val, totalPx, gridMax) {
        if (val === undefined || val === null) return 0;
        // V9.3.3: 優先支持 1920 絕對座標，除非數值極小 (< 15) 則判定為舊版相對座標
        if (typeof val === 'string' && val.endsWith('%')) return (parseFloat(val) / 100) * totalPx;
        if (typeof val === 'number' && val <= gridMax * 1.5) return (val / gridMax) * totalPx;
        return val;
    }

    getHexColor(colorStr) {
        if (!colorStr) return "FFFFFF";
        let hex = colorStr.toString().replace('#', '');
        if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
        return hex.toUpperCase();
    }

    isStandardFont(fontFace) {
        if (!fontFace) return true;
        return this.SAFE_FONTS.some(f => fontFace.includes(f));
    }

    addStyle(css) {
        if (!this.styles.includes(css)) this.styles.push(css);
    }

    // --- 核心繪圖指令 (帶有 V9.3.3 標籤) ---

    rect(opts) {
        const x = this.norm(opts.x, this.CANVAS_W, this.GRID_W);
        const y = this.norm(opts.y, this.CANVAS_H, this.GRID_H);
        const w = this.norm(opts.w, this.CANVAS_W, this.GRID_W);
        const h = this.norm(opts.h, this.CANVAS_H, this.GRID_H);
        const id = opts.id || `rect-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
        
        const needsImage = opts.isGlass || opts.blur || opts.shadow || (opts.fill && opts.fill.type === 'gradient') || opts.class;
        
        this.buffer.push({
            id,
            type: 'shape',
            shapeType: 'rect',
            layer: opts.layer || 1,
            animation: opts.animation || null, 
            options: {
                ...opts, x, y, w, h,
                export: opts.export || (needsImage ? 'image' : 'vector'),
                fill: opts.fill ? { ...opts.fill, color: this.getHexColor(opts.fill.color) } : null,
                line: opts.line ? { ...opts.line, color: this.getHexColor(opts.line.color) } : null
            }
        });
    }

    circle(opts) {
        const x = this.norm(opts.x, this.CANVAS_W, this.GRID_W);
        const y = this.norm(opts.y, this.CANVAS_H, this.GRID_H);
        const w = this.norm(opts.w, this.CANVAS_W, this.GRID_W);
        const h = this.norm(opts.h, this.CANVAS_H, this.GRID_H);
        const id = opts.id || `circle-${Date.now()}`;

        this.buffer.push({
            id,
            type: 'shape',
            shapeType: 'ellipse',
            layer: opts.layer || 1,
            options: { ...opts, x, y, w, h, export: opts.export || 'image' }
        });
    }

    text(contentOrOpts, optsIfTraditional) {
        let content, opts;
        if (typeof contentOrOpts === 'object' && !optsIfTraditional) {
            opts = contentOrOpts;
            content = opts.content || "";
        } else {
            content = contentOrOpts;
            opts = optsIfTraditional || {};
        }

        const x = this.norm(opts.x, this.CANVAS_W, this.GRID_W);
        const y = this.norm(opts.y, this.CANVAS_H, this.GRID_H);
        const w = this.norm(opts.w, this.CANVAS_W, this.GRID_W);
        const h = this.norm(opts.h, this.CANVAS_H, this.GRID_H);
        const id = opts.id || `text-${Date.now()}`;
        
        const isSafe = this.isStandardFont(opts.fontFace);
        const needsImage = !isSafe || opts.glow || opts.gradientText || opts.class;

        // V9.3.3 文字天花板保護：強制提升文字層級，確保不被色塊遮擋
        let layer = opts.layer || 4;
        if (layer < 4) layer = 4; 

        this.buffer.push({
            id,
            type: 'text',
            layer: layer, 
            content: content,
            animation: opts.animation || null,
            options: {
                ...opts, x, y, w, h,
                export: opts.export || (needsImage ? 'image' : 'text'),
                fontSize: opts.fontSize || 18,
                color: this.getHexColor(opts.color || this.theme.primary),
                fontFace: opts.fontFace || 'Microsoft JhengHei'
            }
        });
    }

    image(srcOrOpts, optsIfTraditional) {
        let src, opts;
        if (typeof srcOrOpts === 'object' && !optsIfTraditional) {
            opts = srcOrOpts;
            src = opts.src || opts.path;
        } else {
            src = srcOrOpts;
            opts = optsIfTraditional || {};
        }

        const x = this.norm(opts.x, this.CANVAS_W, this.GRID_W);
        const y = this.norm(opts.y, this.CANVAS_H, this.GRID_H);
        const w = this.norm(opts.w, this.CANVAS_W, this.GRID_W);
        const h = this.norm(opts.h, this.CANVAS_H, this.GRID_H);
        const id = opts.id || `img-${Date.now()}`;

        this.buffer.push({
            id,
            type: 'image',
            layer: opts.layer || 2,
            animation: opts.animation || null,
            options: { ...opts, x, y, w, h, src, path: src, export: 'image' }
        });
    }

    // --- 輸出引擎 ---

    getSortedBuffer() {
        // V9.4.0: 文字絕對頂層保護
        // 核心邏輯：先按 Layer 排序，若 Layer 相同，則將 type: 'text' 排在最後 (最後渲染 = 最頂層)
        const buf = [...this.buffer].sort((a, b) => {
            const la = a.layer || 0;
            const lb = b.layer || 0;
            if (la !== lb) return la - lb;
            if (a.type === 'text' && b.type !== 'text') return 1;
            if (a.type !== 'text' && b.type === 'text') return -1;
            return 0;
        });
        return buf;
    }


    exportToHTML() {
        const sorted = this.getSortedBuffer();
        const customStyles = this.styles.join('\n');
        
        return {
            title: this.options.name || 'PPT V9.3 Preview',
            theme: this.theme,
            slides: [{
                name: this.context.name || 'Slide',
                theme: this.theme,
                buffer: sorted,
                customStyles: customStyles
            }]
        };
    }

    clear() {
        this.buffer = [];
        this.styles = [];
    }
}

module.exports = Renderer;
