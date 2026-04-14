/**
 * OOXML_Capacitor (V2.1.25)
 * 職責：判斷 CSS Style 是否能由 OOXML 原生支持，或必須進行「描圖收割」。
 */
class OOXML_Capacitor {
    constructor() {
        // 原生支援的屬性與數值範疇
        this.NATIVE_CAPABILITIES = {
            backgroundColor: ['solid', 'hex', 'rgb'],
            border: ['solid'],
            transform: ['rotate'],
            opacity: [1.0] // 只有完全不透明才視為 100% 原生穩定
        };
    }

    /**
     * 判定 CSS 樣式是否過於複雜 (需要收割為位元圖片)
     */
    isTooComplex(style, tagName) {
        if (!style) return false;
        const s = style.toLowerCase();

        const hasEffect = (key) => s.includes(key) && !s.includes(`${key} none`) && !s.includes(`${key}: none`);

        // 1. 濾鏡類：排除 none
        if (hasEffect('filter:') || hasEffect('backdrop-filter:')) return true;

        // 2. 混合模式類：排除 normal (預設值)
        if (s.includes('mix-blend-mode:') && !s.includes('normal')) return true;

        // 3. 遮罩與裁切類：排除 none
        if (hasEffect('mask-image:') || hasEffect('clip-path:')) return true;

        // 4. 背景漸層判定：排除 none
        if (s.includes('gradient') && !s.includes('gradient none') && !s.includes('none gradient')) return true;

        return false;
    }

    /**
     * 提取模糊半徑 (用於智能延展收割)
     */
    getBlurRadius(style) {
        if (!style) return 0;
        const match = style.match(/blur\((\d+)px\)/);
        return match ? parseInt(match[1]) : 0;
    }
}

module.exports = new OOXML_Capacitor();
