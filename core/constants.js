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
    }
};
