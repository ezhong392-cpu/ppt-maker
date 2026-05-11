/**
 * SVG Assembler & Stylist
 * 負責將多個 SVG 零件組裝、變形並加上光影渲染
 */
export class SvgAssembler {
    constructor(viewBox = "0 0 64 64") {
        this.viewBox = viewBox;
    }

    /**
     * 建立帶有常用 Filter 和 Gradient 的定義區
     */
    createDefs() {
        // PPT 相容：不產生任何 <filter> 元素
        return `
            <defs>
                <!-- 立體漸層模板 -->
                <linearGradient id="gradPrimary" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stop-color="#38bdf8"/>
                    <stop offset="100%" stop-color="#0284c7"/>
                </linearGradient>

                <linearGradient id="gradAccent" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stop-color="#bae6fd"/>
                    <stop offset="100%" stop-color="#7dd3fc"/>
                </linearGradient>

                <!-- 高光疊加 -->
                <linearGradient id="highlight" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stop-color="white" stop-opacity="0.3"/>
                    <stop offset="50%" stop-color="white" stop-opacity="0"/>
                </linearGradient>
            </defs>
        `;
    }

    /**
     * 封裝一個零件並套用變形 (Transform)
     */
    wrapComponent(svgContent, transform = "", _filter = "") {
        return `
            <g transform="${transform}">
                ${svgContent}
            </g>
        `;
    }

    /**
     * 渲染最終 SVG (支援 2D / 3D 模式)
     */
    assemble(components, mode = '3d') {
        const defs = this.createDefs(); // 永遠輸出 gradient defs（PPT 支援）
        // PPT 相容：不再注入任何 filter
        
        let content = "";
        components.forEach(comp => {
            content += this.wrapComponent(comp.content, comp.transform || "");
        });

        return `
            <svg viewBox="${this.viewBox}" xmlns="http://www.w3.org/2000/svg">
                ${defs}
                ${content}
            </svg>
        `;
    }
}
