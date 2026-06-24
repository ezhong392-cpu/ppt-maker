/**
 * PPT-MAKER Image Classifier (Phase 1 圖片特徵分類引擎)
 */

const IMAGE_TYPES = {
    TYPE_AI_DRAW: 'TYPE_AI_DRAW',       // AI 可重繪（幾何、線條、圖示、插圖）
    TYPE_PHOTO_REAL: 'TYPE_PHOTO_REAL', // 真實照片（人像、風景、寫實場景）
    TYPE_DECO_BG: 'TYPE_DECO_BG',       // 裝飾性背景，AI 可重新繪製相似風格
    TYPE_CHART: 'TYPE_CHART',           // 圖表/數據圖截圖
    TYPE_LOGO: 'TYPE_LOGO',             // 品牌識別
    TYPE_UNKNOWN: 'TYPE_UNKNOWN'        // 未知
};

function classifyPicture(shape, hostSlideRole) {
    const area = shape.width * shape.height;
    const aspectRatio = shape.width / shape.height;
    
    // 1. 全版滿鋪背景圖 (TYPE_DECO_BG)
    if (area >= 0.70) {
        return {
            type: IMAGE_TYPES.TYPE_DECO_BG,
            confidence: 0.90,
            reasoning: `圖片面積佔比達 ${Math.round(area * 100)}%，推測為背景裝飾圖，可用 AI 生成相似風格`,
            ai_regeneratable: true,
            suggested_action: 'AI 重新生成相同風格的背景圖'
        };
    }

    // 2. 品牌 Logo 判斷
    // 通常在角落，面積小，長寬比不極端，或名稱含有 logo
    const isAtCorner = (shape.left < 0.15 || shape.left > 0.80) && (shape.top < 0.15 || shape.top > 0.80);
    const shapeName = (shape.name || '').toLowerCase();
    if ((isAtCorner && area <= 0.08) || shapeName.includes('logo')) {
        return {
            type: IMAGE_TYPES.TYPE_LOGO,
            confidence: 0.85,
            reasoning: `位於版面角落且面積小 (${Math.round(area * 100)}%)，或名稱包含 logo，推測為品牌識別`,
            ai_regeneratable: false,
            suggested_action: '請提供對應的品牌 Logo 圖檔'
        };
    }

    // 3. 圖示 Icon 判斷
    // 長寬比接近 1:1，且面積非常小
    const isSquare = Math.abs(aspectRatio - 1.0) <= 0.15;
    if (isSquare && area <= 0.05) {
        return {
            type: IMAGE_TYPES.TYPE_AI_DRAW,
            confidence: 0.80,
            reasoning: '長寬比接近 1:1 且面積極小，推測為裝飾型 Icon，可用向量圖標替代',
            ai_regeneratable: true,
            suggested_action: '由 AI 生成或選用合適的 SVG 向量圖示替代'
        };
    }

    // 4. 圖表截圖判斷 (TYPE_CHART)
    // 所在投影片為數據/圖表頁，且圖片面積中等，或名稱包含 chart, table
    if (hostSlideRole === 'DATA' || shapeName.includes('chart') || shapeName.includes('table')) {
        return {
            type: IMAGE_TYPES.TYPE_CHART,
            confidence: 0.80,
            reasoning: `位於數據/圖表頁面，且名稱或脈絡與圖表相關，推測為數據圖表`,
            ai_regeneratable: false,
            suggested_action: '建議重製為原生 PPTX 圖表，或提供最新的數據圖表截圖'
        };
    }

    // 5. 預設降級：真實照片配圖 (TYPE_PHOTO_REAL)
    // 尤其是在 VISUAL_SHOWCASE 或者是 CONTENT 頁中，大面積的 Picture
    return {
        type: IMAGE_TYPES.TYPE_PHOTO_REAL,
        confidence: 0.70,
        reasoning: `位於 ${hostSlideRole} 頁面，中大型配圖，推測為具有情境的寫實照片`,
        ai_regeneratable: false,
        suggested_action: '請提供想替換的寫實照片，或讓 AI 留下空白位置'
    };
}

module.exports = {
    IMAGE_TYPES,
    classifyPicture
};
