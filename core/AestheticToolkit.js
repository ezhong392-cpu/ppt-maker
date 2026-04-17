/**
 * PPT-MASTER Aesthetic Toolkit (V1.0)
 * 職責：中心化美學計算工具，提供色彩解析、編碼轉換與對比度校驗。
 * 遵循 SOLID 原則：將視覺邏輯與渲染行為解耦。
 */

class AestheticToolkit {
    /**
     * 萬能色彩解析器
     * 將各種 CSS 色彩格式轉化為專案統一的 { hex, alpha, isTransparent } 格式。
     */
    parseColor(colorStr) {
        if (!colorStr || colorStr === 'rgba(0, 0, 0, 0)' || colorStr === 'transparent' || colorStr === 'none') {
            return { hex: 'FFFFFF', alpha: 0, isTransparent: true };
        }
        
        // 1. 處理 RGBA / RGB
        const rgbaMatch = colorStr.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s\/]+([\d.]+))?\)/);
        if (rgbaMatch) {
            const hex = [rgbaMatch[1], rgbaMatch[2], rgbaMatch[3]]
                .map(x => parseInt(x).toString(16).padStart(2, '0'))
                .join('').toUpperCase();
            const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1;
            return { hex, alpha: a, isTransparent: a === 0 };
        }
        
        // 2. 處理 Hex
        let hex = colorStr.replace('#', '').toUpperCase();
        if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
        if (hex.length === 8) hex = hex.substring(0, 6);
        
        const isValidHex = /^[0-9A-F]{6}$/.test(hex);
        return { hex: isValidHex ? hex : 'FFFFFF', alpha: 1, isTransparent: !isValidHex };
    }

    /**
     * 取得標準 Hex 字串 (不含 #)
     */
    getHexColor(colorStr) {
        if (!colorStr) return "FFFFFF";
        if (typeof colorStr === 'object') {
            return this.getHexColor(colorStr.color || colorStr.hex || "FFFFFF");
        }
        
        const info = this.parseColor(colorStr.toString());
        return info.hex;
    }

    /**
     * V12.0 對比度檢測 (WCAG 4.5:1 標準)
     */
    checkContrast(fg, bg) {
        const fgHex = this.getHexColor(fg);
        const bgHex = this.getHexColor(bg);

        const getL = (hex) => {
            const r = parseInt(hex.slice(0, 2), 16) / 255;
            const g = parseInt(hex.slice(2, 4), 16) / 255;
            const b = parseInt(hex.slice(4, 6), 16) / 255;
            const a = [r, g, b].map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
            return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
        };

        const l1 = getL(fgHex);
        const l2 = getL(bgHex);
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        
        // 符合 WCAG AA 級標準 (4.5:1)
        return ratio >= 4.5;
    }

    /**
     * 亮度計算：用於決定翻轉色彩
     */
    getBrightness(colorStr) {
        const hex = this.getHexColor(colorStr);
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        return (r * 299 + g * 587 + b * 114) / 1000;
    }
}

module.exports = new AestheticToolkit();
