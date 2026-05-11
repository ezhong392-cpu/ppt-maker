/**
 * PPT-MASTER Core Constants (DNA)
 * 核心物理基因：定義 1920x1080 投影片的絕對規格。
 */

module.exports = {
    // 物理尺寸 (16:9)
    PHYSICAL: {
        WIDTH: 1920,
        HEIGHT: 1080,
        DPI: 192, // 10 Inch @ 192 DPI = 1920px
        INCH_W: 10,
        INCH_H: 5.625
    },
    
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
