/**
 * PPTX Auto Patcher
 * 自動修補 PPTX 中可修復的結構與數值錯誤（H01, H02, H04, H05），並進行安全備份。
 */

const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const { checkHealth } = require('./pptx_health_checker');

/**
 * 執行自動修補
 * @param {string} pptxPath PPTX 檔案路徑
 * @param {string} projectPath 專案目錄路徑
 * @returns {Promise<boolean>} 是否修補成功
 */
async function patch(pptxPath, projectPath) {
    if (!fs.existsSync(pptxPath)) {
        throw new Error(`PPTX 檔案不存在，無法修補: ${pptxPath}`);
    }

    // 1. 建立安全備份
    const backupDir = path.join(projectPath, 'outputs', 'backup');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }
    const backupPath = path.join(backupDir, 'presentation_pre_patch.pptx');
    fs.copyFileSync(pptxPath, backupPath);

    // 2. 載入健康報告
    const reportPath = path.join(projectPath, 'outputs', 'audits', 'health_report.md');
    if (!fs.existsSync(reportPath)) {
        // 若報告不存在，先跑一次 checkHealth 產出報告
        await checkHealth(pptxPath, projectPath);
    }

    // 3. 用 JSZip 讀取與解壓
    const data = fs.readFileSync(pptxPath);
    const zip = await JSZip.loadAsync(data);

    // 取得 slide XML 檔案清單
    const slideFiles = Object.keys(zip.files).filter(name => 
        name.startsWith('ppt/slides/slide') && name.endsWith('.xml')
    );

    let patchCount = 0;
    const patchLogs = [];

    const MIN_EMU = 0; // 當越界時，安全下限收斂到 0
    const MAX_EMU = 91440000; // 安全上限收斂到 10 碼 EMU 以內

    for (const slideName of slideFiles) {
        let xml = await zip.files[slideName].async('text');
        let modified = false;

        // --- 修補 H01: NaN 數值 ---
        // 匹配 x="NaN" 或是 cx="NaN" 等，替換為 0
        const nanRegex = /(\b(?:cx|cy|x|y|w|h)\s*=\s*")NaN(")/g;
        if (nanRegex.test(xml)) {
            xml = xml.replace(nanRegex, '$10$2');
            modified = true;
            patchCount++;
            patchLogs.push(`[H01] 修復 ${slideName} 中的 NaN 數值為 "0"`);
        }

        // --- 修補 H02: Infinity 數值 ---
        // 匹配 x="Infinity" 或 y="-Infinity" 等，替換為臨界合理值
        const infRegex = /(\b(?:cx|cy|x|y|w|h)\s*=\s*")(-?Infinity)(")/g;
        if (infRegex.test(xml)) {
            xml = xml.replace(infRegex, (match, prefix, value, suffix) => {
                const isNeg = value.startsWith('-');
                const replacement = isNeg ? MIN_EMU : MAX_EMU;
                patchLogs.push(`[H02] 修復 ${slideName} 中的 ${value} 為 "${replacement}"`);
                return `${prefix}${replacement}${suffix}`;
            });
            modified = true;
            patchCount++;
        }

        // --- 修補 H04: EMU 座標越界 ---
        // 對所有非 3D 標籤內的 cx, cy, x, y, w, h 數值進行邊界校正 (clamp)
        const tagWithEmuRegex = /<([a-zA-Z0-9_:.-]+)\b([^>]*)>/g;
        if (/\b(?:cx|cy|x|y|w|h)\s*=\s*"-?\d+"/.test(xml)) {
            let locMod = false;
            xml = xml.replace(tagWithEmuRegex, (fullTag, tagName, attrs) => {
                if (tagName.startsWith('am3d:')) return fullTag;
                const nextAttrs = attrs.replace(/(\b(?:cx|cy|x|y|w|h)\s*=\s*")(-?\d+)(")/g, (match, prefix, value, suffix) => {
                    const valInt = parseInt(value, 10);
                    if (valInt < -9144000 || valInt > 91440000) {
                        const clamped = Math.max(-9144000, Math.min(valInt, MAX_EMU));
                        locMod = true;
                        patchLogs.push(`[H04] ${slideName} 屬性值 ${value} 超出安全邊界，自動 Clamp 至 ${clamped}`);
                        return `${prefix}${clamped}${suffix}`;
                    }
                    return match;
                });
                return `<${tagName}${nextAttrs}>`;
            });
            if (locMod) {
                modified = true;
                patchCount++;
            }
        }

        // --- 修補 H05: 孤兒 prstGeom (殘留空幾何) ---
        // 將無效的自閉合 <a:prstGeom prst="xxx"/> 替換為合法的矩形並加上空調整值列表 <a:avLst/>
        const orphanRegex = /<a:prstGeom\s+prst="([^"]+)"[^>]*\/>|<a:prstGeom\s+prst="([^"]+)"><\/a:prstGeom>/g;
        if (orphanRegex.test(xml)) {
            xml = xml.replace(orphanRegex, (match, prst1, prst2) => {
                const prstName = prst1 || prst2 || 'rect';
                patchLogs.push(`[H05] 修復 ${slideName} 的孤兒 prstGeom="${prstName}"，補齊開合結構與 avLst`);
                return `<a:prstGeom prst="${prstName}"><a:avLst/></a:prstGeom>`;
            });
            modified = true;
            patchCount++;
        }

        if (modified) {
            zip.file(slideName, xml);
        }
    }

    if (patchCount > 0) {
        // 重新封裝並覆寫 PPTX 檔案
        const newBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
        fs.writeFileSync(pptxPath, newBuffer);
    }

    // 寫入 patch 日誌到 outputs/audits/patch_log.md
    const logDir = path.join(projectPath, 'outputs', 'audits');
    if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
    }
    const logPath = path.join(logDir, 'patch_log.md');
    const logContent = generatePatchLogMarkdown(pptxPath, patchCount, patchLogs);
    fs.writeFileSync(logPath, logContent, 'utf8');

    return patchCount > 0;
}

/**
 * 產生修補日誌 Markdown
 */
function generatePatchLogMarkdown(pptxPath, patchCount, logs) {
    const filename = path.basename(pptxPath);
    let md = `# PPTX 自動修補日誌 🔧\n\n`;
    md += `- **檔案名稱**: \`${filename}\`\n`;
    md += `- **修補時間**: ${new Date().toISOString()}\n`;
    md += `- **總共修復項目數**: ${patchCount}\n\n`;

    if (logs.length === 0) {
        md += `### ✅ 沒有需要修補的項目（檔案健康度良好）。\n`;
    } else {
        md += `## 📝 修補歷程記錄\n\n`;
        for (const log of logs) {
            md += `- ${log}\n`;
        }
    }

    return md;
}

module.exports = {
    patch
};
