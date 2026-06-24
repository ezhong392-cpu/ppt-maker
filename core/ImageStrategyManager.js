/**
 * PPT-MAKER Image Strategy Manager (Phase 2 圖片處理策略管理器)
 */

const fs = require('fs');
const path = require('path');

class ImageStrategyManager {
    constructor() {
        this.decisions = {};
        this.strategyPath = '';
    }

    /**
     * 載入特定專案底下的圖片處理決策
     * @param {string} projectPath 專案根目錄
     */
    load(projectPath) {
        this.strategyPath = path.join(projectPath, 'scratch', 'template_dna', 'image_strategy.json');
        this.decisions = {};
        
        if (fs.existsSync(this.strategyPath)) {
            try {
                const data = JSON.parse(fs.readFileSync(this.strategyPath, 'utf8'));
                this.decisions = data.decisions || {};
                console.log(`[ImageStrategyManager] 成功載入圖片策略，共 ${Object.keys(this.decisions).length} 個決策。`);
            } catch (e) {
                console.error(`[ImageStrategyManager] 讀取策略檔案失敗: ${e.message}`);
            }
        } else {
            console.log(`[ImageStrategyManager] 找不到圖片策略檔案: ${this.strategyPath}，將使用預設策略。`);
        }
    }

    /**
     * 取得特定圖片的處理策略
     * @param {number|string} slideIndex 投影片頁碼 (0-indexed)
     * @param {number|string} shapeId 圖片形狀 ID
     * @returns {Object|null} 策略決策物件，例如 { action: "USER_PROVIDE", filename: "xxx.jpg" }
     */
    getStrategy(slideIndex, shapeId) {
        // 支援多種 key 格式以求防禦性匹配：
        // 1. "slide_X_img_Y"
        // 2. "slideX_imgY"
        const keysToTry = [
            `slide_${slideIndex}_img_${shapeId}`,
            `slide${slideIndex}_img${shapeId}`,
            `slide_${slideIndex}_img${shapeId}`,
            `slide${slideIndex}_img_${shapeId}`
        ];

        for (const key of keysToTry) {
            if (this.decisions[key]) {
                return this.decisions[key];
            }
        }

        return null;
    }
}

module.exports = new ImageStrategyManager();
