const fs = require('fs');
const path = require('path');

/**
 * PPT-MAKER V2.1 Blueprint Manager (RAG Layout Engine)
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
     * @param {string|null} projectPath 專案根目錄，若未提供則預設使用 process.cwd()
     */
    init(projectPath = null) {
        if (this.cache) return;
        console.log(`🔍 [Blueprint] 正在初始化佈局索引庫...`);
        try {
            const rawData = fs.readFileSync(this.dbPath, 'utf8');
            this.cache = JSON.parse(rawData);
            
            // 優先權過濾：選擇具備現代感的範本關鍵字
            const curatedKeywords = ['Modern', 'Corporate', 'Tech', 'Minimal', 'Clean', 'Presentation'];

            // 輔助函式：建立特徵索引並指派優先權
            const loadRecords = (records, defaultRankVal = null) => {
                records.forEach(file => {
                    const isCurated = curatedKeywords.some(k => file.filename.toLowerCase().includes(k.toLowerCase()));
                    file.slides.forEach(slide => {
                        const signature = this.getSignature(slide);
                        if (!this.indexedDb.has(signature)) {
                            this.indexedDb.set(signature, []);
                        }
                        
                        // 若為專案專屬 DNA，指派 rank = 100；否則使用系統預設 10 或 1
                        const finalRank = (defaultRankVal !== null) ? defaultRankVal : (isCurated ? 10 : 1);
                        
                        this.indexedDb.get(signature).push({
                            id: `${file.filename}_S${slide.slide_index}`,
                            dimensions: file.dimensions,
                            shapes: slide.shapes,
                            rank: finalRank // 優先級評分
                        });
                    });
                });
            };

            // 1. 載入全域預設佈局庫
            loadRecords(this.cache);

            // 2. 載入專案隔離佈局庫 (如果存在)
            const targetProjPath = projectPath || process.cwd();
            if (targetProjPath) {
                const localDbPath = path.resolve(targetProjPath, 'scratch/template_dna/layout_db.json');
                if (fs.existsSync(localDbPath)) {
                    console.log(`🔍 [Blueprint] 發現專案專屬範本資料庫，載入中...: ${localDbPath}`);
                    try {
                        const localRaw = fs.readFileSync(localDbPath, 'utf8');
                        const localDb = JSON.parse(localRaw);
                        loadRecords(localDb, 100); // 設為最高優先權 100
                        console.log(`✅ [Blueprint] 專案專屬佈局載入成功。`);
                    } catch (localErr) {
                        console.error(`⚠️ [Blueprint] 讀取專案專屬資料庫失敗: ${localErr.message}`);
                    }
                }
            }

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
            // 優先挑選最高優先度 (rank) 的藍圖，若有專案專屬的 (rank 100) 則保證被優先使用
            const maxRank = Math.max(...candidates.map(c => c.rank || 1));
            const bestCandidates = candidates.filter(c => (c.rank || 1) === maxRank);
            return bestCandidates[Math.floor(Math.random() * bestCandidates.length)];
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
                
                // 模糊匹配中同樣挑選該分類下 rank 最高的藍圖
                const maxRank = Math.max(...list.map(c => c.rank || 1));
                const bestList = list.filter(c => (c.rank || 1) === maxRank);
                bestMatch = bestList[Math.floor(Math.random() * bestList.length)];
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
    }

    /**
     * 讀取並加載範本色彩與字型 DNA (aesthetic_archetypes.json)
     * @param {string} projectPath 專案根目錄
     * @returns {Object|null} 範本色彩與字型 DNA
     */
    loadAestheticDna(projectPath) {
        const localAestheticPath = path.resolve(projectPath, 'scratch/template_dna/aesthetic_archetypes.json');
        if (fs.existsSync(localAestheticPath)) {
            try {
                const data = JSON.parse(fs.readFileSync(localAestheticPath, 'utf8'));
                if (data && data.length > 0) {
                    return data[data.length - 1].archetypes;
                }
            } catch (e) {
                console.error(`[BlueprintManager] 讀取 aesthetic_archetypes 失敗: ${e.message}`);
            }
        }
        return null;
    }

    /**
     * 取得當前範本的投影片尺寸
     * @param {string} projectPath 專案根目錄
     * @returns {Object|null} { w: cx_emu, h: cy_emu, ratio }
     */
    getDimensions(projectPath) {
        const localDbPath = path.resolve(projectPath, 'scratch/template_dna/layout_db.json');
        if (fs.existsSync(localDbPath)) {
            try {
                const data = JSON.parse(fs.readFileSync(localDbPath, 'utf8'));
                if (data && data.length > 0) {
                    return data[data.length - 1].dimensions;
                }
            } catch (e) {
                console.error(`[BlueprintManager] 讀取 layout_db 尺寸失敗: ${e.message}`);
            }
        }
        return null;
    }
}

module.exports = new BlueprintManager();
