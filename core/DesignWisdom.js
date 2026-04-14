const CONST = require('./constants');

/**
 * PPT-MASTER V2.1 Design Wisdom (Semantic Mapping Engine)
 * 職責：決定「誰是標題、誰是內文」，並動態計算字級。
 */
class DesignWisdom {
    constructor() {
        this.SCALE = 1.618;
        this.BASE_SIZE = 28;
        
        // 🎨 主題庫：定義配色與系統字體組合
        this.ThemeLibrary = {
            'DARK_TECH': {
                bg: '000000',
                primary: '7F00FF',
                text: 'FFFFFF',
                fonts: { title: 'Impact, Segoe UI Black', body: 'Consolas, Courier New' }
            },
            'LIGHT_LUXURY': {
                bg: 'FAFAFA',
                primary: '003366',
                text: '1A1A1A',
                fonts: { title: 'Microsoft JhengHei UI, Segoe UI Light', body: 'Microsoft JhengHei, Segoe UI' }
            },
            'CORP_BLUE': {
                bg: 'FFFFFF',
                primary: '005BB7',
                text: '202104',
                fonts: { title: 'Arial Black, Segoe UI', body: 'Arial, Segoe UI' }
            }
        };
    }

    /**
     * 取得指定主題的完整配置
     */
    getTheme(name = 'DARK_TECH') {
        return this.ThemeLibrary[name] || this.ThemeLibrary['DARK_TECH'];
    }


    /**
     * 為藍圖中的 Shapes 分配語義權重
     */
    assignSemantics(shapes) {
        // ... (保持先前的物理過濾與碰撞偵測邏輯)
        const validShapes = shapes.filter(s => s.type.includes('TEXT_BOX') && s.width > 0.12);
        const sorted = [...validShapes].sort((a, b) => {
            if (Math.abs(a.top - b.top) > 0.05) return a.top - b.top;
            return b.width - a.width;
        });

        const semanticallyTyped = sorted.map((box, idx) => {
            let role = 'BODY';
            if (idx === 0) role = 'TITLE';
            else if (idx === 1 && box.top < 0.45) role = 'SUBTITLE';
            
            return {
                ...box,
                role,
                idealFontSize: this.calculateOptimalFontSize(box, role)
            };
        });

        for (let i = 0; i < semanticallyTyped.length; i++) {
            for (let j = i + 1; j < semanticallyTyped.length; j++) {
                const a = semanticallyTyped[i];
                const b = semanticallyTyped[j];
                const isOverlapping = !(a.left + a.width < b.left || a.left > b.left + b.width || 
                                       a.top + a.height < b.top || a.top > b.top + b.height);
                if (isOverlapping) semanticallyTyped[j].idealFontSize *= 0.7;
            }
        }
        return semanticallyTyped;
    }

    calculateOptimalFontSize(box, role) {
        const boxHeightPx = box.height * CONST.PHYSICAL.HEIGHT;
        const boxWidthPx = box.width * CONST.PHYSICAL.WIDTH;
        let fontSize = this.BASE_SIZE;
        switch (role) {
            case 'TITLE': fontSize = Math.min(100, boxHeightPx * 0.55); break;
            case 'SUBTITLE': fontSize = Math.min(56, boxHeightPx * 0.45); break;
            default: fontSize = Math.min(36, boxHeightPx * 0.35, boxWidthPx * 0.15);
        }
        return Math.max(16, Math.floor(fontSize));
    }

    /**
     * 封裝：將使用者內容與藍圖結合
     */
    mapContent(blueprint, content, themeName = 'DARK_K_PUNK') {
        const theme = this.getTheme(themeName);
        const semanticallyTyped = this.assignSemantics(blueprint.shapes);
        const mapped = [];

        semanticallyTyped.forEach(slot => {
            let text = '';
            if (slot.role === 'TITLE' && content.title) text = content.title;
            else if (slot.role === 'SUBTITLE' && content.subtitle) text = content.subtitle;
            else if (content.items && content.items.length > 0) text = content.items.shift();

            if (text) {
                mapped.push({
                    id: slot.id,
                    role: slot.role,
                    text: text,
                    x: slot.left * CONST.PHYSICAL.WIDTH,
                    y: slot.top * CONST.PHYSICAL.HEIGHT,
                    w: slot.width * CONST.PHYSICAL.WIDTH,
                    h: slot.height * CONST.PHYSICAL.HEIGHT,
                    fontSize: slot.idealFontSize,
                    // 注入主題字體
                    fontFace: (slot.role === 'TITLE' || slot.role === 'SUBTITLE') ? theme.fonts.title : theme.fonts.body,
                    color: (slot.role === 'TITLE' || slot.role === 'SUBTITLE') ? theme.primary : theme.text
                });
            }
        });

        return { items: mapped, theme };
    }
}


module.exports = new DesignWisdom();
