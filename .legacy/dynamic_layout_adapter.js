const fs = require('fs');
const path = require('path');

/**
 * DynamicLayoutAdapter - 處理內容驅動的佈局組裝
 * 
 * 核心思維：從 17+ 範本中動態挑選最適合的座標組件。
 */
class DynamicLayoutAdapter {
    constructor(dbPath, layoutSize = { w: 10, h: 5.625 }) {
        this.size = layoutSize;
        this.rawDb = [];
        this.index = {
            byType: {}, // 按 Slide Type 分類
            byComplexity: {} // 按 物件數量 分類
        };

        if (dbPath && fs.existsSync(dbPath)) {
            this.loadDatabase(dbPath);
        }
    }

    /**
     * 載入並索引佈局資料庫 (支援無縫擴充)
     */
    loadDatabase(dbPath) {
        try {
            this.rawDb = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
            console.log(`>>> [LAYOUT DB] 成功解析 ${this.rawDb.length} 個範本。`);

            // 建立索引以加速動態搜尋
            this.rawDb.forEach(template => {
                template.slides.forEach(slide => {
                    const type = slide.type || 'UNKNOWN';
                    if (!this.index.byType[type]) this.index.byType[type] = [];
                    this.index.byType[type].push(slide);
                });
            });
        } catch (e) {
            console.error(">>> [LAYOUT ERROR] 佈局資料庫解析失敗:", e.message);
        }
    }

    /**
     * 內容指紋分析 (Content Fingerprint)
     */
    getFingerprint(slideConfig) {
        return {
            type: slideConfig.type || 'CONTENT',
            elementCount: (slideConfig.items || []).length,
            hasImage: slideConfig.hasImage || false
        };
    }

    /**
     * 尋找最匹配的座標組 (Dynamic Assembly Core)
     */
    findBestMatch(fingerprint) {
        const candidates = this.index.byType[fingerprint.type] || this.index.byType['CONTENT'] || [];
        
        if (candidates.length === 0) return null;

        // 簡單優先級排序：物件數量最接近的
        return candidates.sort((a, b) => {
            const diffA = Math.abs(a.shapes.length - fingerprint.elementCount);
            const diffB = Math.abs(b.shapes.length - fingerprint.elementCount);
            return diffA - diffB;
        })[0];
    }

    /**
     * 座標轉換 (Normalization -> Physical Inches)
     */
    toPhysical(normalizedValue, dimension) {
        const scale = dimension === 'x' || dimension === 'w' ? this.size.w : this.size.h;
        return (normalizedValue * scale).toFixed(2) * 1;
    }

    /**
     * 取得特定物件的座標建議
     */
    getComponentRect(slideType, componentName, fallbackRect) {
        const match = this.findBestMatch({ type: slideType });
        if (!match) return fallbackRect;

        // 嘗試在範本中尋找語意最接近的 shape
        const shape = match.shapes.find(s => s.name && s.name.toUpperCase().includes(componentName.toUpperCase())) || match.shapes[0];

        return {
            x: this.toPhysical(shape.left, 'x'),
            y: this.toPhysical(shape.top, 'y'),
            w: this.toPhysical(shape.width, 'w'),
            h: this.toPhysical(shape.height, 'h')
        };
    }
}

module.exports = DynamicLayoutAdapter;
