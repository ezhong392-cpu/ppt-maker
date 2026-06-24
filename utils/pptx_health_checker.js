/**
 * PPTX Health Checker (GATE 3.1)
 * 用 JSZip 解壓 PPTX，對所有投影片 XML 進行健康檢查，並產出報告。
 */

const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const {
    validateXmlStructure,
    findNanValues,
    findInfinityValues,
    checkEmuRange,
    findOrphanPrstGeom,
    findEmptyCustGeom
} = require('./xml_validator');

/**
 * 執行健康檢查
 * @param {string} pptxPath PPTX 檔案路徑
 * @param {string} projectPath 專案目錄路徑
 * @returns {Promise<{ passed: boolean, fatals: number, warnings: number, issues: Array<any> }>}
 */
async function checkHealth(pptxPath, projectPath) {
    if (!fs.existsSync(pptxPath)) {
        throw new Error(`PPTX 檔案不存在: ${pptxPath}`);
    }

    const data = fs.readFileSync(pptxPath);
    const zip = await JSZip.loadAsync(data);
    
    // 找出所有 slide XML，路徑如 ppt/slides/slide1.xml
    const slideFiles = Object.keys(zip.files).filter(name => 
        name.startsWith('ppt/slides/slide') && name.endsWith('.xml')
    );

    const issues = [];
    let fatals = 0;
    let warnings = 0;

    for (const slideName of slideFiles) {
        const xml = await zip.files[slideName].async('text');

        // 1. 結構檢查 (H03)
        const structResult = validateXmlStructure(xml);
        if (!structResult.valid) {
            for (const err of structResult.errors) {
                issues.push({
                    rule: 'H03',
                    slide: slideName,
                    severity: 'FATAL',
                    message: `結構損壞: ${err}`
                });
                fatals++;
            }
        }

        // 2. NaN 檢查 (H01)
        const nanIssues = findNanValues(xml);
        for (const issue of nanIssues) {
            issues.push({
                rule: 'H01',
                slide: slideName,
                severity: 'FATAL',
                line: issue.line,
                attr: issue.attr,
                value: issue.value,
                message: `偵測到 NaN 數值: 屬性 ${issue.attr}="${issue.value}"`
            });
            fatals++;
        }

        // 3. Infinity 檢查 (H02)
        const infIssues = findInfinityValues(xml);
        for (const issue of infIssues) {
            issues.push({
                rule: 'H02',
                slide: slideName,
                severity: 'FATAL',
                line: issue.line,
                attr: issue.attr,
                value: issue.value,
                message: `偵測到 Infinity 數值: 屬性 ${issue.attr}="${issue.value}"`
            });
            fatals++;
        }

        // 4. EMU 越界檢查 (H04)
        const emuIssues = checkEmuRange(xml);
        for (const issue of emuIssues) {
            issues.push({
                rule: 'H04',
                slide: slideName,
                severity: 'WARNING',
                line: issue.line,
                attr: issue.attr,
                value: issue.value,
                message: `EMU 座標越界: 屬性 ${issue.attr}="${issue.value}"`
            });
            warnings++;
        }

        // 5. 孤兒 prstGeom 檢查 (H05)
        const orphanIssues = findOrphanPrstGeom(xml);
        for (const issue of orphanIssues) {
            issues.push({
                rule: 'H05',
                slide: slideName,
                severity: 'WARNING',
                line: issue.line,
                message: `殘留孤兒 prstGeom: ${issue.tag}`
            });
            warnings++;
        }

        // 6. 空 custGeom 檢查 (H06)
        const emptyGeomIssues = findEmptyCustGeom(xml);
        for (const issue of emptyGeomIssues) {
            issues.push({
                rule: 'H06',
                slide: slideName,
                severity: 'FATAL',
                line: issue.line,
                message: `空 custGeom 幾何形狀 (缺少 path 節點)`
            });
            fatals++;
        }
    }

    const passed = (fatals === 0);

    // 寫入報告到 scratch/audit/gate31_health_report.md
    const auditDir = path.join(projectPath, 'scratch', 'audit');
    if (!fs.existsSync(auditDir)) {
        fs.mkdirSync(auditDir, { recursive: true });
    }

    const reportPath = path.join(auditDir, 'gate31_health_report.md');
    const reportContent = generateReportMarkdown(pptxPath, passed, fatals, warnings, issues);
    fs.writeFileSync(reportPath, reportContent, 'utf8');

    return {
        passed,
        fatals,
        warnings,
        issues
    };
}

/**
 * 產生 Markdown 格式的健康檢查報告
 */
function generateReportMarkdown(pptxPath, passed, fatals, warnings, issues) {
    const filename = path.basename(pptxPath);
    let md = `# GATE 3.1 PPTX 健康檢查報告 🛡️\n\n`;
    md += `- **檔案名稱**: \`${filename}\`\n`;
    md += `- **檢查時間**: ${new Date().toISOString()}\n`;
    md += `- **檢查結果**: ${passed ? '🟢 PASS' : '🔴 FAIL'}\n`;
    md += `- **嚴重錯誤數 (FATAL)**: ${fatals}\n`;
    md += `- **警告數 (WARNING)**: ${warnings}\n\n`;

    if (issues.length === 0) {
        md += `### ✅ 未發現任何結構與數值問題！\n`;
    } else {
        md += `## 🔍 問題清單\n\n`;
        md += `| 規則 ID | 投影片 | 嚴重等級 | 行號 | 屬性 | 詳細訊息 |\n`;
        md += `| --- | --- | --- | --- | --- | --- |\n`;
        for (const issue of issues) {
            const lineStr = issue.line ? issue.line : '-';
            const attrStr = issue.attr ? issue.attr : '-';
            md += `| ${issue.rule} | ${issue.slide} | ${issue.severity === 'FATAL' ? '🔴 FATAL' : '🟡 WARNING'} | ${lineStr} | ${attrStr} | ${issue.message} |\n`;
        }
    }

    return md;
}

module.exports = {
    checkHealth
};
