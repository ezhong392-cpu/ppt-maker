const CONST = require('./constants');

/**
 * PPT-MAKER V2.1 Design Wisdom (Semantic Mapping Engine)
 * 職責：決定「誰是標題、誰是內文」，並動態計算字級。
 */
class DesignWisdom {
    constructor() {
        this.SCALE = 1.618;
        this.BASE_SIZE = 28;
        
        // 🎨 主題庫：定義配色、系統字體組合與視覺原型
        this.ThemeLibrary = {
            'DARK_TECH': {
                bg: '000000',
                primary: '7F00FF',
                text: 'FFFFFF',
                fonts: { title: 'Impact, Segoe UI Black', body: 'Consolas, Courier New' },
                archetype: 'CYBER_GLOW'
            },
            'LIGHT_LUXURY': {
                bg: 'FAFAFA',
                primary: '003366',
                text: '1A1A1A',
                fonts: { title: 'Microsoft JhengHei UI, Segoe UI Light', body: 'Microsoft JhengHei, Segoe UI' },
                archetype: 'GLASS_MODERN'
            },
            'CORP_BLUE': {
                bg: 'FFFFFF',
                primary: '005BB7',
                text: '202104',
                fonts: { title: 'Arial Black, Segoe UI', body: 'Arial, Segoe UI' },
                archetype: 'LUXURY_MINIMAL'
            }
        };
    }

    /**
     * 密度檢測：使用 10x10 矩陣計算空間占用率 (White Space Guard)
     */
    calculateDensity(shapes) {
        const grid = Array(10).fill(0).map(() => Array(10).fill(0));
        let occupiedCells = 0;

        shapes.forEach(s => {
            const startX = Math.floor(s.left * 10);
            const startY = Math.floor(s.top * 10);
            const endX = Math.ceil((s.left + s.width) * 10);
            const endY = Math.ceil((s.top + s.height) * 10);

            for (let y = Math.max(0, startY); y < Math.min(10, endY); y++) {
                for (let x = Math.max(0, startX); x < Math.min(10, x); x++) {
                    if (grid[y][x] === 0) {
                        grid[y][x] = 1;
                        occupiedCells++;
                    }
                }
            }
        });

        const density = occupiedCells / 100;
        console.log(`📊 [DesignWisdom] 空間占用率: ${(density * 100).toFixed(1)}%`);
        return density;
    }

    /**
     * 取得指定主題的完整配置
     */
    getTheme(name = 'DARK_TECH') {
        return this.ThemeLibrary[name] || this.ThemeLibrary['DARK_TECH'];
    }


    /**
     * 為藍圖中的 Shapes 分配語義權重，並執行「智慧碰撞求解」與「字級共識」
     */
    assignSemantics(shapes) {
        const validShapes = shapes.filter(s => s.type.includes('TEXT_BOX') && s.width > 0.12);
        const sorted = [...validShapes].sort((a, b) => {
            if (Math.abs(a.top - b.top) > 0.05) return a.top - b.top;
            return b.width - a.width;
        });

        let semanticallyTyped = sorted.map((box, idx) => {
            let role = 'BODY';
            if (idx === 0) role = 'TITLE';
            else if (idx === 1 && box.top < 0.45) role = 'SUBTITLE';
            
            return {
                ...box,
                role,
                idealFontSize: this.calculateOptimalFontSize(box, role, shapes)
            };
        });

        // [V2.2] 內文共識治理 (Sibling Consensus)
        const bodies = semanticallyTyped.filter(it => it.role === 'BODY');
        if (bodies.length > 1) {
            console.log(`📏 [DesignWisdom] 執行內文共識治理 (N:${bodies.length})...`);
            // 取中位數理想字級
            const sizes = bodies.map(b => b.idealFontSize).sort((a, b) => a - b);
            const consensusSize = sizes[Math.floor(sizes.length / 2)];
            bodies.forEach(b => {
                b.idealFontSize = Math.min(b.idealFontSize, consensusSize);
            });
        }

        // --- [V2.1.31] 智慧碰撞求解器 (Iterative Collision Solver) ---
        const pageType = this.getPageType(shapes);
        const floors = pageType === 'TYPE_B' ? CONST.LAYOUT.FONT_FLOOR.TYPE_B : CONST.LAYOUT.FONT_FLOOR.TYPE_A;
        
        const MAX_ITERATIONS = 5;
        const MIN_FONT_SIZE = floors.BODY; // 動態設定碰撞下限
        let iteration = 0;
        let hasOverlap = true;

        console.log(`🧠 [DesignWisdom] 啟動佈局談判 (Pass: 0)...`);

        while (hasOverlap && iteration < MAX_ITERATIONS) {
            hasOverlap = false;
            iteration++;
            let changed = false;

            for (let i = 0; i < semanticallyTyped.length; i++) {
                for (let j = i + 1; j < semanticallyTyped.length; j++) {
                    const a = semanticallyTyped[i];
                    const b = semanticallyTyped[j];
                    
                    // 核心碰撞偵測
                    const isOverlapping = !(a.left + a.width < b.left || a.left > b.left + b.width || 
                                           a.top + a.height < b.top || a.top > b.top + b.height);
                    
                    if (isOverlapping) {
                        hasOverlap = true;
                        // 執行對等壓減：如果重疊，兩者皆縮小，但 BODY 縮小較多
                        const shrinkFactor = (b.role === 'TITLE' || b.role === 'SUBTITLE') ? 0.9 : 0.8;
                        const newSize = Math.max(MIN_FONT_SIZE, Math.floor(b.idealFontSize * shrinkFactor));
                        
                        if (newSize < b.idealFontSize) {
                            b.idealFontSize = newSize;
                            changed = true;
                        }
                    }
                }
            }
            if (!changed) break; // 若無法再縮小，則強制結束協商
        }

        if (iteration >= MAX_ITERATIONS) console.warn(`⚠️ [DesignWisdom] 達到佈局協商上限 (${MAX_ITERATIONS})，已提供最佳解。`);
        else console.log(`✅ [DesignWisdom] 佈局協商於第 ${iteration} 次成功收斂。`);

        return semanticallyTyped;
    }

    /**
     * [V2.2] 畫布平衡計算法
     * 職責：計算內容物件的「視覺重心」，回傳裝飾層應對位的補償座標。
     */
    calculateVisualWeight(mappedItems) {
        if (!mappedItems || mappedItems.length === 0) return { x: 0.8, y: 0.2 }; // 預設右上
        
        let avgX = 0, avgY = 0;
        mappedItems.forEach(it => {
            const weight = it.role === 'TITLE' ? 2 : 1;
            avgX += (it.x / 1920) * weight;
            avgY += (it.y / 1080) * weight;
        });
        
        const totalWeight = mappedItems.reduce((acc, it) => acc + (it.role === 'TITLE' ? 2 : 1), 0);
        const centroidX = avgX / totalWeight;
        const centroidY = avgY / totalWeight;

        // 回傳互補座標 (若重心在左，裝飾在右)
        return {
            x: centroidX > 0.5 ? 0.2 : 0.8,
            y: centroidY > 0.5 ? 0.2 : 0.8
        };
    }

    calculateOptimalFontSize(box, role, shapes = []) {
        const boxHeightPx = box.height * CONST.PHYSICAL.HEIGHT;
        const boxWidthPx = box.width * CONST.PHYSICAL.WIDTH;
        let fontSize = this.BASE_SIZE;
        
        switch (role) {
            case 'TITLE': fontSize = Math.min(100, boxHeightPx * 0.55); break;
            case 'SUBTITLE': fontSize = Math.min(56, boxHeightPx * 0.45); break;
            default: fontSize = Math.min(36, boxHeightPx * 0.35, boxWidthPx * 0.15);
        }

        // [V3.6] 頁面類型硬地板複核
        const pageType = this.getPageType(shapes);
        const floors = pageType === 'TYPE_B' ? CONST.LAYOUT.FONT_FLOOR.TYPE_B : CONST.LAYOUT.FONT_FLOOR.TYPE_A;
        
        const floor = role === 'TITLE' ? floors.TITLE : 
                      role === 'SUBTITLE' ? floors.SUBTITLE : floors.BODY;
        
        return Math.max(floor, Math.floor(fontSize));
    }

    /**
     * [V3.6] 頁面類型判定：文字主導 (Type A) 或 圖像主導 (Type B)
     */
    getPageType(shapes) {
        if (!shapes) return 'TYPE_A';
        const imgShapes = shapes.filter(s => s.type.includes('PICTURE') || s.type.includes('IMAGE'));
        let totalImgArea = 0;
        imgShapes.forEach(s => {
            totalImgArea += (s.width * s.height);
        });
        
        return totalImgArea >= CONST.LAYOUT.IMAGE_DOMINANT_THRESHOLD ? 'TYPE_B' : 'TYPE_A';
    }

    /**
     * 封裝：將使用者內容與藍圖結合
     */
    mapContent(blueprint, content, themeName = 'LIGHT_LUXURY', customDna = null) {
        const theme = this.getTheme(themeName);
        const density = this.calculateDensity(blueprint.shapes);
        const semanticallyTyped = this.assignSemantics(blueprint.shapes);
        const mapped = [];

        let fontTitle = theme.fonts.title;
        let fontBody = theme.fonts.body;
        let colorTitle = theme.primary;
        let colorBody = theme.text;

        // 若有範本專屬 DNA，優先繼承
        if (customDna) {
            if (customDna.fonts) {
                fontTitle = customDna.fonts.major || fontTitle;
                fontBody = customDna.fonts.minor || fontBody;
            }
            if (customDna.colors) {
                // 用主題色 (accent1) 作為標題色，用主字體色 (dk1/dk2) 作為內文色
                colorTitle = (customDna.colors.accent1 || customDna.colors.dk1 || colorTitle).replace('#', '');
                colorBody = (customDna.colors.dk2 || customDna.colors.lt2 || colorBody).replace('#', '');
            }
        }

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
                    // 注入主題字體 (優先使用範本 DNA)
                    fontFace: (slot.role === 'TITLE' || slot.role === 'SUBTITLE') ? fontTitle : fontBody,
                    color: (slot.role === 'TITLE' || slot.role === 'SUBTITLE') ? colorTitle : colorBody,
                    // 注入錨點與層次資訊 (未來可優化)
                    anchor: slot.anchor || null
                });
            }
        });

        return { items: mapped, theme, density, archetype: theme.archetype };
    }
}


module.exports = new DesignWisdom();
