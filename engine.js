/**
 * PPT-MAKER Engine CLI 入口
 * 職責：CLI 路由。解析命令列參數，呼叫對應的 Engine 方法。
 *
 * 使用方式:
 *   node engine.js --preview [projectPath]
 *   node engine.js --lint [projectPath]
 *   node engine.js --add-slide [projectPath] [layout] [pageNumber]
 *   node engine.js --compile [projectPath]
 *   node engine.js --validate [projectPath]
 *   node engine.js --xml-health-check [projectPath] [outputFileName]
 *   node engine.js --auto-patch [projectPath] [outputFileName]
 *   node engine.js --screenshot-template [projectPath]
 *   node engine.js --analyze-template [projectPath]
 *   node engine.js --list-user-images [projectPath]
 */

const fs = require('fs');
const path = require('path');
const Engine = require('./core/Engine');
const { listUserImages } = require('./utils/media/user_image_resolver');
const { printLintReport } = require('./utils/lint/design_linter');

const _engine = new Engine();
module.exports = _engine;

// ─── CLI 主程式入口 ───────────────────────────────────────────────
if (require.main === module) {
    const args = process.argv.slice(2);
    const cmd = args[0];
    const target = args[1];
    const outName = args[2] || 'presentation.pptx';

    if (!cmd || !target) {
        console.log('使用方式:');
        console.log('  node engine.js --preview [projectPath]');
        console.log('  node engine.js --lint [projectPath]');
        console.log('  node engine.js --add-slide [projectPath] [layout] [pageNumber]');
        console.log('  node engine.js --compile [projectPath] [outputFileName]');
        console.log('  node engine.js --validate [projectPath]');
        console.log('  node engine.js --xml-health-check [projectPath] [outputFileName]');
        console.log('  node engine.js --auto-patch [projectPath] [outputFileName]');
        console.log('  node engine.js --screenshot-template [projectPath]');
        console.log('  node engine.js --analyze-template [projectPath]');
        console.log('  node engine.js --list-user-images [projectPath]');
        process.exit(1);
    }

    (async () => {
        try {
            if (cmd === '--analyze-template') {
                const result = await _engine.analyzeTemplate(path.resolve(target));
                if (!result) {
                    console.error(`❌ 找不到範本，請把 PPTX 放在 ${path.join(path.resolve(target), 'templates')}`);
                    process.exit(1);
                }
                const { colors, fonts } = result.archetypes;
                console.log(`🧬 範本：${result.source}`);
                console.log(`   色票：${Object.entries(colors).filter(([k]) => /^(dk|lt|accent)/.test(k)).map(([k, v]) => `${k} ${v}`).join('、')}`);
                console.log(`   字型：標題 ${fonts.majorEa || fonts.major}、內文 ${fonts.minorEa || fonts.minor}`);
                console.log(result.overwritten === false
                    ? `⚠️ wireframes/wireframe_0.svg 已存在，未覆蓋；範本規格頁另存為 ${result.wireframe0}`
                    : `✅ 已產生 ${result.wireframe0}`);
                process.exit(0);

            } else if (cmd === '--screenshot-template') {
                const projectPath = path.resolve(target);
                await _engine.init(projectPath);
                const templatesDir = path.join(projectPath, 'templates');
                const templatePath = fs.existsSync(templatesDir)
                    ? fs.readdirSync(templatesDir).filter(f => f.endsWith('.pptx') && !f.startsWith('~$')).map(f => path.join(templatesDir, f))[0]
                    : null;
                if (!templatePath) {
                    console.error(`找不到範本 PPTX，請放置於 ${templatesDir}`);
                    process.exit(1);
                }
                const screenshotDir = path.join(projectPath, 'template_dna', 'screenshots');
                const files = await _engine._screenshotPptxWithLibreOffice(templatePath, screenshotDir);
                console.log(`✅ 範本截圖完成，共 ${files.length} 頁`);
                files.forEach(f => console.log(`  - ${f}`));
                process.exit(0);

            } else if (cmd === '--list-user-images') {
                const projectPath = path.resolve(target);
                const images = listUserImages(projectPath);
                console.log(JSON.stringify(images, null, 2));
                process.exit(0);

            } else if (cmd === '--preview') {
                const { files, lintResults } = await _engine.previewProject(path.resolve(target));
                console.log(`🖼️ 預覽完成，共 ${files.length} 張：`);
                files.forEach(f => console.log(`  - ${f}`));
                if (lintResults.length > 0) printLintReport(lintResults);

            } else if (cmd === '--lint') {
                const results = await _engine.lintProject(path.resolve(target));
                if (printLintReport(results) > 0) process.exit(1);

            } else if (cmd === '--add-slide') {
                const pageNumber = args[3] ? parseInt(args[3], 10) : undefined;
                const created = await _engine.addSlideFromLayout(path.resolve(target), args[2], pageNumber);
                console.log(`✅ 已建立 ${created}，接著把文字與顏色換成實際內容`);

            } else if (cmd === '--compile') {
                const projectPath = path.resolve(target);
                const outPath = await _engine.compileProject(projectPath, outName);
                console.log(`\n🎉 編譯完成！輸出檔案：${outPath}`);

            } else if (cmd === '--validate') {
                const projectPath = path.resolve(target);
                const slideSvgs = _engine.findSlideSvgs(projectPath);
                if (slideSvgs.length === 0) {
                    console.error(`❌ 找不到 SVG 設計稿，請確認 ${path.join(projectPath, 'slides')} 內是否存在 slide_n.svg`);
                    process.exit(1);
                }
                const { validateSVG } = require('./utils/svg/svg_ai_preprocessor');
                console.log(`🔍 [CLI] 執行 ${slideSvgs.length} 頁 SVG 安全子集檢驗...`);
                slideSvgs.forEach(f => {
                    validateSVG(fs.readFileSync(f, 'utf8'), f).forEach(w => console.warn(`⚠️ ${w}`));
                });
                console.log(`✅ [Validate] 檢驗通過！設計稿格式正常，可直接供使用者檢視或輸出。`);

            } else if (cmd === '--xml-health-check') {
                const projectPath = path.resolve(target);
                const pptxPath = path.join(projectPath, 'outputs', outName);
                if (!fs.existsSync(pptxPath)) {
                    console.error(`❌ 找不到欲檢查的 PPTX 檔案: ${pptxPath}`);
                    process.exit(1);
                }
                await _engine.init(projectPath);
                console.log(`🛡️ [CLI] 執行健康度獨立檢查: ${pptxPath}`);
                const PptxHealthChecker = require('./utils/pptx/pptx_health_checker');
                const result = await PptxHealthChecker.checkHealth(pptxPath, projectPath);
                console.log(`\n📊 檢查結果：${result.passed ? '🟢 PASS' : '🔴 FAIL'} (Fatal: ${result.fatals}, Warning: ${result.warnings})`);
                console.log(`📝 詳細報告已輸出至: ${path.join(projectPath, 'outputs', 'audits', 'health_report.md')}`);
                if (!result.passed) {
                    process.exit(1);
                }

            } else if (cmd === '--auto-patch') {
                const projectPath = path.resolve(target);
                const pptxPath = path.join(projectPath, 'outputs', outName);
                if (!fs.existsSync(pptxPath)) {
                    console.error(`❌ 找不到欲修補的 PPTX 檔案: ${pptxPath}`);
                    process.exit(1);
                }
                await _engine.init(projectPath);
                console.log(`🔧 [CLI] 執行獨立自動修補: ${pptxPath}`);
                const PptxAutoPatcher = require('./utils/pptx/pptx_auto_patcher');
                const patched = await PptxAutoPatcher.patch(pptxPath, projectPath);
                if (patched) {
                    console.log(`✅ 已完成自動修補！`);
                    const PptxHealthChecker = require('./utils/pptx/pptx_health_checker');
                    const recheck = await PptxHealthChecker.checkHealth(pptxPath, projectPath);
                    console.log(`📊 重新檢查結果：${recheck.passed ? '🟢 PASS' : '🔴 FAIL'}`);
                } else {
                    console.log(`ℹ️ 無需修補任何項目或找不到修補對象。`);
                }

            } else {
                console.error(`❌ 未知命令: ${cmd}`);
                process.exit(1);
            }
        } catch (err) {
            console.error(`❌ 執行失敗:`, err.message);
            console.error(err.stack);
            process.exit(1);
        }
    })();
}
