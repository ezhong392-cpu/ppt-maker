/**
 * XML Validator for PPTX Slides
 * 零依賴、全自主實現的 XML 結構與數值健康度檢查工具。
 */

/**
 * 驗證 XML 結構開合與基本完整性 (H03 標籤未閉合偵測)
 * @param {string} xml 
 * @returns {{ valid: boolean, errors: string[] }}
 */
function validateXmlStructure(xml) {
    const errors = [];
    const stack = [];
    // 正則匹配 XML 標籤：自閉合、開標籤、關標籤、註解/聲明
    // <(/)?([a-zA-Z0-9_:]+)([^>]*?)(\/)?>
    const tagReg = /<(\/)?([a-zA-Z0-9_:]+)([^>]*?)(\/)?>/g;
    let match;

    // 用於計算行號的輔助變數
    const getLineNumber = (index) => {
        return xml.substring(0, index).split('\n').length;
    };

    while ((match = tagReg.exec(xml)) !== null) {
        const fullTag = match[0];
        const isClose = !!match[1];
        const tagName = match[2];
        const isSelfClosing = !!match[4];

        // 排除 <?xml ... ?> 或 <!-- ... --> 或 <!DOCTYPE ... > 等聲明/註解
        if (fullTag.startsWith('<?') || fullTag.startsWith('<!--') || fullTag.startsWith('<!')) {
            continue;
        }

        const line = getLineNumber(match.index);

        if (isSelfClosing) {
            // 自閉合標籤，不需要進 stack
            continue;
        }

        if (isClose) {
            // 關閉標籤，與 stack 頂端比對
            if (stack.length === 0) {
                errors.push(`第 ${line} 行: 發現孤兒關閉標籤 </${tagName}>，此處沒有對應的開啟標籤`);
            } else {
                const last = stack.pop();
                if (last.name !== tagName) {
                    errors.push(`第 ${line} 行: 標籤閉合順序錯誤。預期關閉 </${last.name}> (開啟於第 ${last.line} 行)，卻發現 </${tagName}>`);
                }
            }
        } else {
            // 開啟標籤，推入 stack
            stack.push({ name: tagName, line });
        }
    }

    // 檢查剩餘未閉合標籤
    while (stack.length > 0) {
        const unclosed = stack.pop();
        errors.push(`發現未閉合標籤 <${unclosed.name}> (開啟於第 ${unclosed.line} 行)`);
    }

    return {
        valid: errors.length === 0,
        errors
    };
}

/**
 * 偵測屬性值中含有 NaN 的異常位置 (H01 NaN 偵測)
 * @param {string} xml 
 * @returns {Array<{ attr: string, line: number, value: string }>}
 */
function findNanValues(xml) {
    const issues = [];
    const lines = xml.split('\n');
    // 匹配屬性例如 x="NaN", y="NaN", cx="NaN", cy="NaN", 或任何值中包含 NaN 的屬性
    const nanReg = /([a-zA-Z0-9_:]+)\s*=\s*"[^"]*NaN[^"]*"/g;

    for (let i = 0; i < lines.length; i++) {
        const lineContent = lines[i];
        let match;
        // 重置正則 index
        nanReg.lastIndex = 0;
        while ((match = nanReg.exec(lineContent)) !== null) {
            issues.push({
                attr: match[1],
                line: i + 1,
                value: match[0].split('=')[1].replace(/"/g, '').trim()
            });
        }
    }
    return issues;
}

/**
 * 偵測屬性值中含有 Infinity 值的異常位置 (H02 Infinity 偵測)
 * @param {string} xml 
 * @returns {Array<{ attr: string, line: number, value: string }>}
 */
function findInfinityValues(xml) {
    const issues = [];
    const lines = xml.split('\n');
    const infReg = /([a-zA-Z0-9_:]+)\s*=\s*"[^"]*(?:Infinity|-Infinity)[^"]*"/g;

    for (let i = 0; i < lines.length; i++) {
        const lineContent = lines[i];
        let match;
        infReg.lastIndex = 0;
        while ((match = infReg.exec(lineContent)) !== null) {
            issues.push({
                attr: match[1],
                line: i + 1,
                value: match[0].split('=')[1].replace(/"/g, '').trim()
            });
        }
    }
    return issues;
}

/**
 * 驗證 EMU 座標數值範圍 (H04 EMU 範圍越界，安全上限 91,440,000)
 * @param {string} xml 
 * @returns {Array<{ attr: string, line: number, value: number }>}
 */
function checkEmuRange(xml) {
    const issues = [];
    const lines = xml.split('\n');
    // 常見的 OOXML EMU 屬性：cx, cy, x, y, w, h
    const emuAttrReg = /\b(cx|cy|x|y|w|h)\s*=\s*"(-?\d+)"/g;
    const MIN_EMU = -9144000;
    const MAX_EMU = 91440000;

    for (let i = 0; i < lines.length; i++) {
        // 3D 模型相機與燈光座標（<am3d:*>）採用 3D 空間座標系，不適用 2D 投影片 EMU 邊界檢查
        const lineContent = lines[i].replace(/<am3d:[^>]*>/g, '');
        let match;
        emuAttrReg.lastIndex = 0;
        while ((match = emuAttrReg.exec(lineContent)) !== null) {
            const attr = match[1];
            const val = parseInt(match[2], 10);
            if (val < MIN_EMU || val > MAX_EMU) {
                issues.push({
                    attr,
                    line: i + 1,
                    value: val
                });
            }
        }
    }
    return issues;
}

/**
 * 偵測孤兒 prstGeom (H05 孤兒 prstGeom 偵測，即後處理替換失敗遺留)
 * @param {string} xml 
 * @returns {Array<{ line: number, tag: string }>}
 */
function findOrphanPrstGeom(xml) {
    const issues = [];
    const lines = xml.split('\n');
    // 匹配像是 <a:prstGeom prst="rect"> 或者是自閉合 <a:prstGeom prst="rect"/> 但沒有包含 <a:avLst/> 的元素
    // 在 PPTX 中，如果 placeholder 本身是 rect，而我們嘗試替換成向量卻殘留了原有的 prst="rect" 且沒有合法的內含結構，就會被判定為孤兒
    // 這邊簡單定義：如果存在 `<a:prstGeom prst="rect"/>` 或 `<a:prstGeom prst="roundRect"/>` 等
    // 或者是含有 name="[PATH_COUNT_X]" 之 placeholder 的 sp 容器中仍然保有 prstGeom 且無子元素
    const orphanReg = /<a:prstGeom\s+prst="[^"]+"[^>]*\/>|<a:prstGeom\s+prst="[^"]+"><\/a:prstGeom>/g;

    for (let i = 0; i < lines.length; i++) {
        const lineContent = lines[i];
        let match;
        orphanReg.lastIndex = 0;
        while ((match = orphanReg.exec(lineContent)) !== null) {
            issues.push({
                line: i + 1,
                tag: match[0]
            });
        }
    }
    return issues;
}

/**
 * 偵測空的 custGeom (H06 空 custGeom 偵測，即 pathLst 為空)
 * @param {string} xml 
 * @returns {Array<{ line: number }>}
 */
function findEmptyCustGeom(xml) {
    const issues = [];
    // 跨行匹配 <a:custGeom> ... </a:custGeom> 或 <custGeom> ... </custGeom>
    const custGeomReg = /<(?:\w+:)?custGeom>([\s\S]*?)<\/(?:\w+:)?custGeom>/g;
    let match;

    const getLineNumber = (index) => {
        return xml.substring(0, index).split('\n').length;
    };

    while ((match = custGeomReg.exec(xml)) !== null) {
        const content = match[1];
        // 如果內容中沒有任何以 path 開頭的標籤（例如 <a:path 或 <path 且不是自閉合的 pathLst）
        // 我們用正則匹配 <a:path 或者是 <path 元素
        const hasPath = /<(?:\w+:)?path\b/i.test(content);
        if (!hasPath) {
            issues.push({
                line: getLineNumber(match.index)
            });
        }
    }
    return issues;
}

module.exports = {
    validateXmlStructure,
    findNanValues,
    findInfinityValues,
    checkEmuRange,
    findOrphanPrstGeom,
    findEmptyCustGeom
};
