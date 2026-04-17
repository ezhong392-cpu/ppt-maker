const fs = require('fs');
const path = require('path');

/**
 * PPT-MASTER V2.1 Blueprint Manager (RAG Layout Engine)
 * 職責：從資料庫中檢索專業佈局，支援動態插槽擴充。
 */
class BlueprintManager {
    constructor() {
        this.dbPath = path.resolve(__dirname, '../references/blueprint_db/template_coordinates_db.json');
        this.cache = null;
        this.indexedDb = new Map(); // key: "T{count}-P{count}", value: Array of slides
    }

    /**
     * 初始化：載入 JSON 並建立特徵索引
     */
    init() {
        if (this.cache) return;
        console.log(`🔍 [Blueprint] 正在初始化佈局索引庫...`);
        try {
            const rawData = fs.readFileSync(this.dbPath, 'utf8');
            this.cache = JSON.parse(rawData);
            
            // 優先權過濾：選擇具備現代感的範本關鍵字
            const curatedKeywords = ['Modern', 'Corporate', 'Tech', 'Minimal', 'Clean', 'Presentation'];

            this.cache.forEach(file => {
                const isCurated = curatedKeywords.some(k => file.filename.toLowerCase().includes(k.toLowerCase()));
                file.slides.forEach(slide => {
                    const signature = this.getSignature(slide);
                    if (!this.indexedDb.has(signature)) {
                        this.indexedDb.set(signature, []);
                    }
                    this.indexedDb.get(signature).push({
                        id: `${file.filename}_S${slide.slide_index}`,
                        dimensions: file.dimensions,
                        shapes: slide.shapes,
                        rank: isCurated ? 10 : 1 // 優先級評分
                    });
                });
            });
            console.log(`✅ [Blueprint] 索引完畢，共計 ${this.indexedDb.size} 組獨特佈局特徵。`);
        } catch (err) {

            console.error(`❌ [Blueprint] 初始化失敗: ${err.message}`);
        }
    }

    /**
     * 計算 Slide 特徵簽名
     * T: Text Box Count, P: Placeholder/Picture Count
     */
    getSignature(slide) {
        const textCount = slide.shapes.filter(s => s.type.includes('TEXT_BOX') && s.has_text).length;
        const picCount = slide.shapes.filter(s => s.type.includes('PICTURE') || s.type.includes('PLACEHOLDER')).length;
        return `T${textCount}-P${picCount}`;
    }

    /**
     * 檢索最匹配的藍圖
     */
    query(textCount, picCount) {
        if (!this.cache) this.init();
        const signature = `T${textCount}-P${picCount}`;
        const candidates = this.indexedDb.get(signature);

        if (candidates && candidates.length > 0) {
            // 隨機回傳一個候選者以增加變化
            return candidates[Math.floor(Math.random() * candidates.length)];
        }

        // 若無精準匹配，進行模糊搜索 (找數量最接近的)
        console.log(`⚠️ [Blueprint] 無精準匹配 "${signature}"，執行模糊檢索...`);
        let bestMatch = null;
        let minDiff = Infinity;

        for (const [sig, list] of this.indexedDb.entries()) {
            const [st, sp] = sig.replace('T','').split('-P').map(Number);
            const diff = Math.abs(st - textCount) + Math.abs(sp - picCount);
            if (diff < minDiff) {
                minDiff = diff;
                bestMatch = list[0];
            }
        }
        return bestMatch;
    }

    /**
     * 動態插槽擴充 (Replication Logic)
     * 若內容比藍圖多，則依據藍圖最後一個類似物件的間距進行複製
     */
    replicate(blueprint, targetTextCount) {
        const shapes = [...blueprint.shapes];
        const currentTexts = shapes.filter(s => s.type.includes('TEXT_BOX'));
        
        if (currentTexts.length >= targetTextCount) return blueprint;

        const diff = targetTextCount - currentTexts.length;
        const last = currentTexts[currentTexts.length - 1];
        
        // 簡單偏移邏輯：向下平移
        for (let i = 1; i <= diff; i++) {
            shapes.push({
                ...last,
                id: last.id + 100 + i,
                top: last.top + (0.1 * i), // 假設向下偏移 10%
                name: `${last.name} (Dynamic Copy ${i})`
            });
        }
        return { ...blueprint, shapes };
    }
}

module.exports = new BlueprintManager();
