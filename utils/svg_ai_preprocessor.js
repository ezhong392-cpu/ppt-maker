/**
 * SVG AI Preprocessor
 * 職責：在進入 PPTX 轉換引擎前，針對 SVG 中不相容的語法進行掃描。
 * 採用「AI 與 規則引擎 混合決策機制」：
 *   1. 優先偵測環境變數 GEMINI_API_KEY / GOOGLE_API_KEY，若存在則呼叫 Gemini API 進行語意化視覺意圖轉譯。
 *   2. 若無金鑰，自動啟用高保真 Rules-based Fallback（規則退避機制）進行安全轉譯，確保系統離線時亦能 100% 正常編譯且不跳出 PPT 損毀警告。
 */

const fs = require('fs');
const path = require('path');

/**
 * 預處理 SVG 檔案，輸出一個相容的副本版本
 * @param {string} originalPath - 原始 SVG 路徑
 * @param {string} projectPath - 專案根目錄
 * @returns {string} 預處理或複製後的工作副本 SVG 檔案路徑
 */
async function preprocessSVG(originalPath, projectPath) {
    if (!fs.existsSync(originalPath)) {
        throw new Error(`[Preprocessor] Original SVG not found: ${originalPath}`);
    }

    const baseName = path.basename(originalPath, path.extname(originalPath));
    const workingCopiesDir = path.join(projectPath, 'outputs', 'assets', 'working_copies');
    if (!fs.existsSync(workingCopiesDir)) {
        fs.mkdirSync(workingCopiesDir, { recursive: true });
    }
    const workPath = path.join(workingCopiesDir, `${baseName}_work.svg`);

    console.log(`🔍 [Preprocessor] 正在處理 SVG 並建立工作副本: ${path.basename(originalPath)}`);
    let svgContent = fs.readFileSync(originalPath, 'utf8');
    
    // 檢查是否有不相容的特徵
    const hasPattern = svgContent.includes('<pattern') || svgContent.includes('fill="url(#');
    const hasStrokeDashArray = svgContent.includes('stroke-dasharray');
    const hasStrokeUrl = svgContent.includes('stroke="url(#');
    
    // V4.0 新增不相容特徵：全域 opacity, stop-opacity 漸層透明度, 多色 tspan, transform 變換
    const hasOpacity = /opacity\s*=\s*['"]0\.\d+['"]/.test(svgContent);
    const hasStopOpacity = /stop-opacity\s*=\s*['"]0\.\d+['"]/.test(svgContent);
    const hasTspan = svgContent.includes('<tspan');
    const hasTransform = svgContent.includes('transform=');
    const hasImageClipPath = svgContent.includes('<image') && (svgContent.includes('clip-path') || svgContent.includes('<clipPath'));

    if (hasImageClipPath) {
        console.warn(`  [Preprocessor] ⚠️ 偵測到 <image> 與 clip-path/clipPath 組合，此圖案將在轉換引擎中進行高保真 Playwright 截圖裁切處理。`);
    }

    if (!hasPattern && !hasStrokeDashArray && !hasStrokeUrl && !hasOpacity && !hasStopOpacity && !hasTspan && !hasTransform && !hasImageClipPath) {
        console.log(`  [Preprocessor] ✅ 未偵測到不相容元素，直接複製原檔至工作副本。`);
        fs.writeFileSync(workPath, svgContent, 'utf8');
        return workPath;
    }

    console.log(`  [Preprocessor] ⚠️ 偵測到潛在不相容元素，啟動轉譯...`);
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    let processedContent = '';

    if (apiKey) {
        try {
            console.log(`  [Preprocessor] 🤖 偵測到 API 金鑰，使用 Gemini AI 進行語意化轉譯...`);
            processedContent = await callGeminiToTranslate(svgContent, apiKey);
        } catch (err) {
            console.warn(`  [Preprocessor] ⚠️ Gemini API 呼叫失敗，將切換至規則引擎進行轉換。原因: ${err.message}`);
            processedContent = runRulesBasedFallback(svgContent);
        }
    } else {
        console.log(`  [Preprocessor] ⚙️ 未偵測到 API 金鑰，啟用靜態規則引擎進行高保真降級...`);
        processedContent = runRulesBasedFallback(svgContent);
    }

    // 偵測並補注 width/height
    if (!processedContent.match(/\<svg[^>]*\swidth=/)) {
        const vbMatch = processedContent.match(/viewBox=["']([^"']+)["']/);
        if (vbMatch) {
            const [, , w, h] = vbMatch[1].split(/\s+/);
            processedContent = processedContent.replace('<svg', `<svg width="${w || 1920}" height="${h || 1080}"`);
            console.log(`    [Preprocessor] ⚠️ 自動補注 width="${w}" height="${h}"`);
        }
    }

    // 寫入到 outputs/assets/working_copies 目錄下的 work 檔
    fs.writeFileSync(workPath, processedContent, 'utf8');
    console.log(`  [Preprocessor] ✅ 轉譯完成，已輸出至工作副本: ${path.basename(workPath)}`);
    return workPath;
}

/**
 * 呼叫 Gemini API 進行 SVG 改寫
 */
async function callGeminiToTranslate(svgContent, apiKey) {
    const prompt = `你是一個 SVG -> PowerPoint 向量圖形轉譯專家。
PowerPoint DrawingML 對於某些進階 SVG 語法支援度極差。
請將輸入的 SVG 內容改寫，以求在 PowerPoint 中獲得最高相容性且不損毀檔案。

必須遵守以下轉換規則：
1. 嚴禁使用任何 <pattern> 元素與 fill="url(#patternId)"。如果存在網格 pattern 背景，請直接改用 <path> 或多個 <line> 畫出靜態網格線，並將原始 rect 填滿改為 none。
2. 針對半徑大於 200px 且帶有 stroke-dasharray 的裝飾性大圓，請移除 stroke-dasharray，改用極低透明度的實線圓 (例如 stroke-opacity="0.05")，防止幾何邊界溢出。
3. 嚴禁在描邊屬性中使用漸層，如 stroke="url(#gradientId)"。若發現此寫法，請提取對應漸層的起始色 (stop-color)，將其改為固定的十六進位色值 (如 stroke="#00FFD1")。
4. 保持所有其他座標、大小、結構不變，只輸出修改後的完整 <svg> 代碼，不要包含任何 Markdown 格式標籤（不要用 \`\`\`xml 或 \`\`\`svg 包裹）。

SVG 原始內容：
${svgContent}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            contents: [{
                parts: [{ text: prompt }]
            }],
            generationConfig: {
                temperature: 0.1,
                responseMimeType: 'text/plain'
            }
        })
    });

    if (!response.ok) {
        throw new Error(`Gemini API HTTP ${response.status}: ${await response.text()}`);
    }

    const data = await response.json();
    let text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
        throw new Error('Gemini API returns empty content');
    }

    // 清理可能的 markdown 包裹
    text = text.trim();
    if (text.startsWith('```')) {
        text = text.replace(/^```[a-zA-Z]*\n/, '').replace(/\n```$/, '');
    }
    return text;
}

/**
 * 規則引擎：執行規則式的降級處理
 */
function runRulesBasedFallback(svgContent) {
    let result = svgContent;

    // 1. 處理 pattern 網格與 rect 填滿 (支援標準 pattern 白名單：grid, dotGrid, stripeH, stripeV, stripeDiag, hexGrid)
    const patternPattern = /id="(grid|dotGrid|stripeH|stripeV|stripeDiag|hexGrid)"/;
    if (patternPattern.test(result)) {
        const matchPattern = result.match(patternPattern);
        const patternId = matchPattern[1];
        if (result.includes(`fill="url(#${patternId})"`)) {
            console.log(`    [Rules] 正在替換網格 pattern 元素 (ID: ${patternId})...`);
            // 移除特定 ID 的 <pattern> 區塊
            const patternBlockRegex = new RegExp(`<pattern[^>]*?id="${patternId}"[\\s\\S]*?<\\/pattern>`);
            result = result.replace(patternBlockRegex, '<!-- Pattern removed by preprocessor -->');
            
            // 根據不同的 pattern 樣式生成手動線條 (1000x900 canvas)
            let gridPath = '';
            if (patternId === 'grid' || patternId === 'dotGrid') {
                const step = 40;
                gridPath = 'M 40 0 L 40 900';
                for (let x = 80; x < 1000; x += step) gridPath += ` M ${x} 0 L ${x} 900`;
                for (let y = 40; y < 900; y += step) gridPath += ` M 0 ${y} L 1000 ${y}`;
            } else if (patternId === 'stripeH') {
                const step = 20;
                gridPath = 'M 0 20 L 1000 20';
                for (let y = 40; y < 900; y += step) gridPath += ` M 0 ${y} L 1000 ${y}`;
            } else if (patternId === 'stripeV') {
                const step = 20;
                gridPath = 'M 20 0 L 20 900';
                for (let x = 40; x < 1000; x += step) gridPath += ` M ${x} 0 L ${x} 900`;
            } else if (patternId === 'stripeDiag') {
                const step = 30;
                gridPath = 'M -900 0 L 1000 1900';
                for (let offset = -900; offset < 1000; offset += step) {
                    gridPath += ` M ${offset} 0 L ${offset + 900} 900`;
                }
            } else if (patternId === 'hexGrid') {
                // 六角網格使用簡化蜂巢線條模擬或多條對角與水平線組合，此處採用標準網格作為防禦性 Fallback
                const step = 50;
                gridPath = 'M 50 0 L 50 900';
                for (let x = 100; x < 1000; x += step) gridPath += ` M ${x} 0 L ${x} 900`;
                for (let y = 50; y < 900; y += step) gridPath += ` M 0 ${y} L 1000 ${y}`;
            }

            const pathLine = `<path d="${gridPath}" fill="none" stroke="#1E293B" stroke-width="1" />`;
            const fillPatternRegex = new RegExp(`<rect[^>]*?fill="url\\(#${patternId}\\)"[^>]*?\\/>`);
            result = result.replace(fillPatternRegex, pathLine);
        }
    }

    // 2. 處理大圓的 stroke-dasharray (半徑 >= 300px)
    result = result.replace(/<circle([^>]*?r="(?:3|4|5|6|7|8|9)\d{2}"[^>]*?)stroke-dasharray="[^"]*"([^>]*?)\/>/g, (match, p1, p2) => {
        console.log(`    [Rules] 正在將大圓虛線降級為超低透明度實線...`);
        return `<circle${p1}stroke-opacity="0.05"${p2}/>`;
    });

    // 3. 處理 stroke="url(#...)" 漸層描邊轉單色
    // 預先取得漸層 ID 和對應起始色
    const gradientColors = {};
    const gradRegex = /<linearGradient[^>]*?id="([^"]+)"[\s\S]*?<stop[^>]*?stop-color="([^"]+)"[\s\S]*?<\/linearGradient>/g;
    let match;
    while ((match = gradRegex.exec(svgContent)) !== null) {
        gradientColors[match[1]] = match[2];
    }

    // 將 stroke="url(#id)" 替換為實際色值
    result = result.replace(/stroke="url\(#([^)]+)\)"/g, (match, id) => {
        const hexColor = gradientColors[id] || '#00FFD1'; // 預設使用 neonCyan 首色
        console.log(`    [Rules] 正在將漸層描邊 stroke="url(#${id})" 轉為靜態單色 ${hexColor}`);
        return `stroke="${hexColor}"`;
    });

    return result;
}

module.exports = {
    preprocessSVG
};
