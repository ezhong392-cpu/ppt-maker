/**
 * PPT-MAKER Slide Classifier (Phase 1 投影片語義角色分類引擎)
 */

const ROLE_TYPES = {
    COVER: 'COVER',
    TOC: 'TOC',
    SECTION_BREAK: 'SECTION_BREAK',
    CONTENT: 'CONTENT',
    DATA: 'DATA',
    VISUAL_SHOWCASE: 'VISUAL_SHOWCASE',
    CLOSING: 'CLOSING',
    UNKNOWN: 'UNKNOWN'
};

function classifySlideRole(shapes, slideIndex, totalSlides) {
    // 彙整文字內容
    const textBoxList = shapes.filter(s => s.has_text && s.text_runs);
    const fullText = textBoxList
        .map(s => s.text_runs.map(r => r.text).join(' '))
        .join(' ')
        .toLowerCase()
        .trim();

    // 取得所有的圖片與圖表
    const imageCount = shapes.filter(s => s.type && s.type.startsWith('PICTURE')).length;
    const graphicFrameCount = shapes.filter(s => s.type && s.type.startsWith('GRAPHIC_FRAME')).length;

    // 計算總圖片佔比面積
    const totalImageArea = shapes
        .filter(s => s.type && s.type.startsWith('PICTURE'))
        .reduce((sum, s) => sum + (s.width * s.height), 0);

    // 1. 位置判斷法
    if (slideIndex === 0) {
        return {
            type: ROLE_TYPES.COVER,
            confidence: 0.95,
            reasoning: '簡報第一頁，通常為封面'
        };
    }

    if (slideIndex === totalSlides - 1 && totalSlides > 1) {
        // 結尾頁關鍵字常有 "thank you", "q&a", "謝謝", "問與答", "聯絡"
        const closingKeywords = ['thank', 'q&a', '謝謝', '感謝', '聯絡', 'contact', 'qa', '問與答'];
        const matchesClosingKw = closingKeywords.some(kw => fullText.includes(kw));
        
        return {
            type: ROLE_TYPES.CLOSING,
            confidence: matchesClosingKw ? 0.95 : 0.80,
            reasoning: matchesClosingKw ? '簡報最後一頁且包含感謝與聯絡資訊關鍵字' : '簡報最後一頁，推測為結尾頁'
        };
    }

    // 2. 關鍵字判斷法
    const tocKeywords = ['目錄', '大綱', 'agenda', 'contents', '目錄大綱', 'index', 'directory'];
    if (tocKeywords.some(kw => fullText.includes(kw)) && slideIndex <= 2) {
        return {
            type: ROLE_TYPES.TOC,
            confidence: 0.90,
            reasoning: `前幾頁且包含目錄/大綱關鍵字: "${tocKeywords.find(kw => fullText.includes(kw))}"`
        };
    }

    const sectionKeywords = ['chapter', 'part', '章節', '階段', '單元', '主題'];
    // 章節過渡頁通常字數極少，且包含章節編號或主題
    if (sectionKeywords.some(kw => fullText.includes(kw)) && textBoxList.length <= 2 && fullText.length < 30) {
        return {
            type: ROLE_TYPES.SECTION_BREAK,
            confidence: 0.85,
            reasoning: '字數較少且包含章節/單元指示詞，推測為章節轉場頁'
        };
    }

    // 3. 圖表/數據判斷法 (DATA)
    // 包含圖表(graphicFrame)或是包含 "chart", "table", "數據", "圖表", "統計", "分析"
    const dataKeywords = ['chart', 'table', 'data', '數據', '圖表', '統計', '分析', '營收', '百分比', '%', '分析報告'];
    if (graphicFrameCount > 0 || (dataKeywords.some(kw => fullText.includes(kw)) && shapes.some(s => s.geom_type === 'custom' || s.geom_type === 'roundRect'))) {
        return {
            type: ROLE_TYPES.DATA,
            confidence: 0.85,
            reasoning: graphicFrameCount > 0 ? '包含原生圖表或表格元件' : '包含數據分析與統計指標關鍵字，推測為數據展示頁'
        };
    }

    // 4. 視覺展示判斷法 (VISUAL_SHOWCASE)
    // 圖片面積占比大於等於 50%，或者圖片多且文字極少
    if (totalImageArea >= 0.50 || (imageCount >= 2 && fullText.length < 50)) {
        return {
            type: ROLE_TYPES.VISUAL_SHOWCASE,
            confidence: 0.80,
            reasoning: `圖片佔比高 (${Math.round(totalImageArea * 100)}%) 且文字量少，推測為視覺配圖展示頁`
        };
    }

    // 5. 轉場頁/內文頁降級判斷 (CONTENT)
    if (textBoxList.length > 0) {
        return {
            type: ROLE_TYPES.CONTENT,
            confidence: 0.75,
            reasoning: '包含標題與標準內文文字區塊，符合標準內文排版'
        };
    }

    return {
        type: ROLE_TYPES.UNKNOWN,
        confidence: 0.50,
        reasoning: '無法比對出明確的版面特徵'
    };
}

module.exports = {
    ROLE_TYPES,
    classifySlideRole
};
