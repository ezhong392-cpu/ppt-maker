/**
 * OOXML_Capacitor (V2.1.29 - Safety Valve Edition)
 * 職責：精準判定 CSS 樣式是否可由 OOXML 向量化渲染。
 * 決策優先級：1. 物理安全黑名單 (強制) > 2. 顯式標記 (人為) > 3. 智慧快篩 (數據驅動)
 */
const fs = require('fs');
const path = require('path');

class OOXML_Capacitor {
    constructor() {
        this.dbPath = path.join(__dirname, '../references/ooxml_db/05_Data_Mapping_Nodes/css_capability_db.json');
        this.config = this.loadConfig();
    }

    loadConfig() {
        try {
            if (fs.existsSync(this.dbPath)) {
                return JSON.parse(fs.readFileSync(this.dbPath, 'utf8'));
            }
        } catch (e) {
            console.error('⚠️ [Capacitor] 無法載入能力數據庫，切換至保守模式。');
        }
        return { strict_blacklist: {}, supported_properties: [] };
    }

    /**
     * @param {string} style - CSS 字串
     * @param {string} tagName - HTML 標籤
     * @param {object} dataset - 元素的 data-* 屬性
     */
    isTooComplex(style, tagName, dataset = {}) {
        // [V2.2 MASTER] 優先級 0：文字物件與顯式原生標記鎖定
        if (tagName === 'text' || dataset.native === 'true') {
            return false; // 強制 native
        }

        if (!style) return false;
        const s = style.toLowerCase();

        // ==========================================
        // 層級 1：物理極限黑名單 (Safety Gate) - 最高優先權
        // ==========================================
        const blacklist = this.config.strict_blacklist || {};
        for (const [key, reason] of Object.entries(blacklist)) {
            if (s.includes(key)) {
                // 如果是文字卻包含黑名單屬性，拋出警告但不截圖 (因為 PPT 文字原生能力更強)
                if (tagName === 'text') {
                    console.warn(`⚠️ [Capacitor] 文字包含複雜屬性 (${key})，將嘗試原生渲染。原因: ${reason}`);
                    return false;
                }
                return true; // 強制收割
            }
        }

        // ==========================================
        // 層級 2：顯式標記權限 (Intent Override)
        // ==========================================
        if (dataset.complex === 'true') return true;

        // ==========================================
        // 層級 3：智慧快篩 (Automated Fallback)
        // ==========================================
        const props = this.extractProperties(s);
        const supported = new Set(this.config.supported_properties || []);

        // 檢查屬性鍵是否都在支援名單
        for (const prop of props) {
            if (prop && !supported.has(prop)) {
                // 如果是 filter 或 background-image，進行進階檢查
                if (prop === 'filter' || prop === 'background-image' || prop === 'clip-path') {
                    if (this.checkAdvancedSupport(prop, s)) continue;
                }
                return true; // 發現不支援屬性，走收割路徑
            }
        }

        return false;
    }

    extractProperties(style) {
        return style.split(';')
            .filter(rule => rule.includes(':'))
            .map(rule => rule.split(':')[0].trim().toLowerCase());
    }

    checkAdvancedSupport(prop, style) {
        const rules = this.config.advanced_mapping_rules || {};
        const rule = rules[prop];
        if (!rule) return false;

        // 簡單判定：只要包含 deny 中的關鍵字就收割
        if (rule.deny && rule.deny.some(d => style.includes(d))) return false;
        
        // 如果包含 allow 中的關鍵字，則視為初步支持
        if (rule.allow && rule.allow.some(a => style.includes(a))) return true;

        return false;
    }

    getBlurRadius(style) {
        if (!style) return 0;
        const match = style.match(/blur\((\d+)px\)/);
        return match ? parseInt(match[1]) : 0;
    }
}

module.exports = new OOXML_Capacitor();
