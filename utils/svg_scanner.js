/**
 * SVG Scanner
 * 職責：純掃描 SVG 檔案，不進行 OOXML 轉換或做任何決策。
 * 分析 SVG 中的所有物件（包含展開後的組群 <g> 與層級關係），評估其特徵與轉換難度（Easy/Medium/Hard），
 * 並將 Markdown 清單輸出至專案目錄中的 `{專案目錄}/scratch/content/svg_scan_{id}.md`。
 * 
 * 難度規則：
 * - Easy: 純色 fill、無 opacity、無 transform
 * - Medium: fill-opacity、stroke-dasharray、簡單 gradient（如無透明 stop 的 linearGradient）
 * - Hard: 巢狀 transform + gradient、多色 tspan、fill="url(#)" + opacity 疊加、漸層透明度 stop-opacity
 */

const fs = require('fs');
const path = require('path');

/**
 * 簡易的 SVG 節點解析器（使用正則/簡易狀態機以避免繁重的 parser 依賴）
 */
function parseSVG(svgText) {
    // 移除註解
    let cleaned = svgText.replace(/<!--[\s\S]*?-->/g, '');
    
    // 簡單的 XML tag 提取
    const tagRegex = /<([a-zA-Z0-9:-]+)([^>]*?)(\/?)>/g;
    const elements = [];
    let match;
    
    // 用於跟踪層級結構
    let elementStack = [];
    let idCounter = 1;

    // 先提取 definitions 內部的 gradients 等
    const gradients = {};
    const gradRegex = /<(linearGradient|radialGradient)([^>]*?)>([\s\S]*?)<\/\1>/gi;
    while ((match = gradRegex.exec(cleaned)) !== null) {
        const type = match[1].toLowerCase();
        const attrsText = match[2];
        const innerText = match[3];
        const attrs = parseAttributes(attrsText);
        const id = attrs.id;
        
        if (id) {
            // 提取 stops
            const stops = [];
            const stopRegex = /<stop([^>]*?)\/?>/gi;
            let stopMatch;
            while ((stopMatch = stopRegex.exec(innerText)) !== null) {
                stops.push(parseAttributes(stopMatch[1]));
            }
            gradients[id] = { type, attrs, stops };
        }
    }

    // 重置正則
    tagRegex.lastIndex = 0;
    
    // 逐個標籤掃描
    while ((match = tagRegex.exec(cleaned)) !== null) {
        const tagName = match[1].toLowerCase();
        const attrsText = match[2];
        const isSelfClosing = match[3] === '/' || ['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'image', 'stop', 'use'].includes(tagName);
        
        // 處理閉合標籤
        if (tagName.startsWith('/')) {
            const actualTagName = tagName.substring(1);
            // 尋找最近的匹配標籤並彈出
            const idx = elementStack.map(e => e.name).lastIndexOf(actualTagName);
            if (idx !== -1) {
                elementStack = elementStack.slice(0, idx);
            }
            continue;
        }

        const attrs = parseAttributes(attrsText);
        const elementId = attrs.id || `${tagName}_${idCounter++}`;
        
        const el = {
            id: elementId,
            name: tagName,
            attrs: attrs,
            depth: elementStack.length,
            parentIds: elementStack.map(e => e.id)
        };

        if (['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'g'].includes(tagName)) {
            elements.push(el);
        }

        if (!isSelfClosing) {
            elementStack.push({ name: tagName, id: elementId });
        }
    }

    return { elements, gradients };
}

/**
 * 解析 XML 屬性字串為鍵值對
 */
function parseAttributes(attrsText) {
    const attrs = {};
    const attrRegex = /([a-zA-Z0-9:-]+)\s*=\s*(['"])([\s\S]*?)\2/g;
    let match;
    while ((match = attrRegex.exec(attrsText)) !== null) {
        attrs[match[1]] = match[3];
    }
    return attrs;
}

/**
 * 評估單個 SVG 元素的難度等級
 */
function evaluateDifficulty(el, gradients) {
    const attrs = el.attrs || {};
    const fill = attrs.fill || '';
    const stroke = attrs.stroke || '';
    const opacity = attrs.opacity;
    const fillOpacity = attrs['fill-opacity'];
    const strokeOpacity = attrs['stroke-opacity'];
    const strokeDashArray = attrs['stroke-dasharray'];
    const transform = attrs.transform;
    const parentIds = el.parentIds || [];

    let reasons = [];
    let score = 0; // 0: Easy, 1: Medium, >= 2: Hard

    // 檢查全域與層級的不透明度
    if (opacity !== undefined && parseFloat(opacity) < 1) {
        score = Math.max(score, 2); // Hard: opacity 疊加
        reasons.push(`全域不透明度 opacity=${opacity}`);
    }

    // 檢查 transform
    if (transform) {
        // 如果是簡單的平移 (translate)，算 Medium
        if (transform.trim().startsWith('translate') && !transform.includes('rotate') && !transform.includes('scale') && !transform.includes('matrix')) {
            score = Math.max(score, 1);
            reasons.push(`簡單平移 transform="${transform}"`);
        } else {
            score = Math.max(score, 2); // Hard: 複雜 transform
            reasons.push(`複雜變換 transform="${transform}"`);
        }
    }

    // 檢查 fill 和 stroke 是否為漸層
    const fillGradMatch = fill.match(/url\(#([^)]+)\)/);
    const strokeGradMatch = stroke.match(/url\(#([^)]+)\)/);

    if (fillGradMatch) {
        const gradId = fillGradMatch[1];
        const grad = gradients[gradId];
        if (grad) {
            // 檢查漸層中是否有 stop-opacity
            const hasStopOpacity = grad.stops.some(s => s['stop-opacity'] !== undefined && parseFloat(s['stop-opacity']) < 1);
            if (hasStopOpacity) {
                score = Math.max(score, 2); // Hard
                reasons.push(`填充漸層 ${gradId} 含有 stop-opacity`);
            } else {
                score = Math.max(score, 1); // Medium
                reasons.push(`填充漸層 ${gradId}`);
            }
        } else {
            score = Math.max(score, 1);
            reasons.push(`填充引用未知漸層 ${gradId}`);
        }
    }

    if (strokeGradMatch) {
        score = Math.max(score, 2); // Hard: PowerPoint stroke 漸層支援度極差
        reasons.push(`描邊漸層 stroke="url(#${strokeGradMatch[1]})"`);
    }

    // 檢查其他 Medium 特徵
    if (fillOpacity !== undefined && parseFloat(fillOpacity) < 1) {
        score = Math.max(score, 1);
        reasons.push(`填色不透明度 fill-opacity=${fillOpacity}`);
    }
    if (strokeOpacity !== undefined && parseFloat(strokeOpacity) < 1) {
        score = Math.max(score, 1);
        reasons.push(`描邊不透明度 stroke-opacity=${strokeOpacity}`);
    }
    if (strokeDashArray) {
        score = Math.max(score, 1);
        reasons.push(`虛線描邊 stroke-dasharray="${strokeDashArray}"`);
    }

    // 檢查 text 元素中的 tspan 或多色特性
    if (el.name === 'text') {
        score = Math.max(score, 1); // text 預設 Medium，若有複雜 textRuns 為 Hard
        reasons.push(`文字元素`);
    }

    // 巢狀結構檢查：如果父元素有 transform 且自身也有，算 Hard
    if (parentIds.length > 0) {
        score = Math.max(score, 1); // 有層級
    }

    let difficulty = 'Easy';
    if (score === 1) difficulty = 'Medium';
    if (score >= 2) difficulty = 'Hard';

    return {
        difficulty,
        reasons: reasons.length > 0 ? reasons.join(', ') : '無特殊樣式與變換'
    };
}

/**
 * 掃描指定的 SVG 檔案並生成 Markdown 報告
 * @param {string} svgPath - SVG 檔案絕對路徑
 * @param {string} outputDir - Markdown 報告輸出目錄
 * @returns {string} 產生的 Markdown 報告路徑
 */
function scanSVG(svgPath, outputDir) {
    if (!fs.existsSync(svgPath)) {
        throw new Error(`[Scanner] Target SVG not found: ${svgPath}`);
    }

    const svgText = fs.readFileSync(svgPath, 'utf8');
    const { elements, gradients } = parseSVG(svgText);
    
    // 讀取 viewBox
    const vbMatch = svgText.match(/viewBox=["']([^"']+)["']/i);
    const viewBox = vbMatch ? vbMatch[1] : '未指定';
    
    const svgFilename = path.basename(svgPath);
    const id = path.basename(svgPath, path.extname(svgPath));
    const reportPath = path.join(outputDir, `svg_scan_${id}.md`);

    let md = `# SVG 結構掃描報告: ${svgFilename}\n\n`;
    md += `- **檔案名稱**: ${svgFilename}\n`;
    md += `- **viewBox**: \`${viewBox}\`\n`;
    md += `- **總物件數**: ${elements.length}\n`;
    md += `- **漸層定義數**: ${Object.keys(gradients).length}\n\n`;
    
    md += `## 📋 元素特徵與難度清單\n\n`;
    md += `| 層級 | 元素 ID | 類型 | 難度 | 特徵描述 |\n`;
    md += `|---|---|---|---|---|\n`;

    elements.forEach(el => {
        const { difficulty, reasons } = evaluateDifficulty(el, gradients);
        const indent = '—'.repeat(el.depth);
        const prefix = indent ? `${indent} ` : '';
        md += `| ${el.depth} | ${prefix}${el.id} | \`${el.name}\` | **${difficulty}** | ${reasons} |\n`;
    });

    md += `\n---\n*報告產生時間: ${new Date().toISOString()} | 由 svg_scanner.js 自動產生*\n`;

    // 確保輸出目錄存在
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }
    
    fs.writeFileSync(reportPath, md, 'utf8');
    console.log(`🔍 [Scanner] 已完成 SVG 掃描，報告輸出至: ${reportPath}`);
    return reportPath;
}

module.exports = {
    scanSVG,
    parseSVG
};
