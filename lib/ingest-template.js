const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

/**
 * PPT Master V8.1: 主題提取橋接器 (Theme Ingestor)
 * 從指定 PPTX 檔案中提取色值並儲存為 JSON。
 */

function ingest(pptxPath, outputPath) {
    const analyzerPath = path.join(__dirname, 'analyze_ooxml.py');
    console.log(`>>> [INGEST] 正在分析範本: ${path.basename(pptxPath)}...`);

    try {
        const result = execSync(`python "${analyzerPath}" "${pptxPath}"`).toString();
        const data = JSON.parse(result);

        if (data.status === 'success') {
            fs.writeFileSync(outputPath, JSON.stringify(data.colors, null, 2));
            console.log(`[OK] 主題提取成功！產出: ${path.basename(outputPath)}`);
            return data.colors;
        } else {
            console.error(`[ERR] 提取失敗: ${data.error}`);
        }
    } catch (e) {
        console.error(`[ERR] 橋接器執行失敗:`, e.message);
    }
    return null;
}

module.exports = ingest;
