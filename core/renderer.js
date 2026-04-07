const fs = require('fs');
const path = require('path');
const CONST = require('./constants');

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
        this._idCounter = 0; // 新增計數器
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
            layer: (opts.layer !== undefined) ? opts.layer : 10,
            animation: opts.animation || null,
            alpha,
            rotation,
            // 治本：只有 PPT 無法 native 實現的效果才標記為 Complex
            isComplex: (style && (
                style.includes('filter') || 
                style.includes('mix-blend-mode') ||
                style.includes('linear-gradient') ||
                style.includes('mask-image')
            )) || false,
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
                style: `${style}; opacity: ${alpha}; transform: rotate(${rotation}deg);`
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
            isComplex: (style && (
                (style.includes('text-stroke') && !style.includes('text-stroke: none')) || 
                (style.includes('text-shadow') && !style.includes('text-shadow: none')) || 
                (style.includes('filter') && !style.includes('filter: none')) || 
                style.includes('mix-blend-mode') ||
                style.includes('linear-gradient')
            )) || false,
            options: {
                ...opts,
                x: opts.x || 0,
                y: opts.y || 0,
                w: opts.w || 500,
                h: opts.h || 50,
                alpha,
                rotation,
                fontSize: opts.fontSize || CONST.DEFAULTS.FONT_SIZE,
                color: this.getHexColor(opts.color || this.theme.primary),
                fontFace: opts.fontFace || CONST.DEFAULTS.FONT_FACE,
                align: opts.align || 'left',
                bold: opts.bold || false,
                class: opts.class || '',
                style: `${style}; opacity: ${alpha}; transform: rotate(${rotation}deg);`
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
            isComplex: (style && (
                style.includes('filter') || 
                style.includes('mix-blend-mode') ||
                style.includes('linear-gradient')
            )) || false,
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
                style: `${style}; opacity: ${alpha}; transform: rotate(${rotation}deg);`
            }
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
                style: opts.style || ''
            }
        });
    }

    // --- 輸出處理 ---

    getSortedBuffer() {
        // 核心邏輯：先按 Layer 排序，若 Layer 相同，則將 type: 'text' 排在最後 (頂層)
        return [...this.buffer].sort((a, b) => {
            const la = (a.layer !== undefined) ? a.layer : 10;
            const lb = (b.layer !== undefined) ? b.layer : 10;
            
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
