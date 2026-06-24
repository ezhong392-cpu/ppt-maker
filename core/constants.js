/**
 * PPT-MAKER Core Constants (DNA)
 * 核心物理基因：定義 1920x1080 投影片的絕對規格。
 */

module.exports = {
    // 物理尺寸 (支援動態變更)
    PHYSICAL: (() => {
        let width = 1920;
        let height = 1080;
        let inch_w = 13.33;
        let inch_h = 7.5;
        return {
            get WIDTH() { return width; },
            set WIDTH(val) { width = val; },
            get HEIGHT() { return height; },
            set HEIGHT(val) { height = val; },
            get INCH_W() { return inch_w; },
            set INCH_W(val) { inch_w = val; },
            get INCH_H() { return inch_h; },
            set INCH_H(val) { inch_h = val; },
            DPI: 192
        };
    })(),
    
    // 預設樣式
    DEFAULTS: {
        FONT_FACE: 'Arial Black',
        FONT_SIZE: 32,
        COLOR: 'FFFFFF',
        BG_COLOR: '000000'
    },

    // 渲染層級
    LAYERS: {
        BACKGROUND: 0,
        DECORATION: 10,
        CONTENT: 50,
        TOPMOST: 100
    },

    // [V3.6] 版面佈局與密度規範
    LAYOUT: {
        ICON_MIN_RATIO_BY_BULLETS: {
            LOW:  0.40,   // bullet 1–2
            MID:  0.28,   // bullet 3–4
            HIGH: 0.18    // bullet 5+
        },
        ICON_SAFE_ZONE: { MIN: 0.20, MAX: 0.80 }, // 中心點安全區 (版面比例)
        // 字級硬地板：依頁面類型分開定義
        FONT_FLOOR: {
            TYPE_A: { TITLE: 36, SUBTITLE: 28, BODY: 24, CAPTION: 20 }, // 文字主導
            TYPE_B: { TITLE: 24, SUBTITLE: 18, BODY: 14, CAPTION: 12 }  // 圖像主導
        },
        IMAGE_DOMINANT_THRESHOLD: 0.40 // 圖片面積超過版面 40% → Type B
    }
};
