/**
 * PPT-MAKER Engine Class (SSOT)
 * 職責：核心業務邏輯。讀取 SVG 設計稿並協調各模組完成 PPTX 編譯。
 * 此模組從 engine.js 拆分，engine.js 負責 CLI 路由，本模組負責實際業務邏輯。
 */

const fs = require('fs');
const path = require('path');
const PptxGenJS = require('pptxgenjs');
const SvgPptxEngine = require('../utils/svg/svg_to_pptx_engine');
const { postProcessPptx } = require('../utils/svg/svg_to_ooxml');
const SvgAiPreprocessor = require('../utils/svg/svg_ai_preprocessor');
const PptxHealthChecker = require('../utils/pptx/pptx_health_checker');
const PptxAutoPatcher = require('../utils/pptx/pptx_auto_patcher');
const { lintSlides } = require('../utils/lint/design_linter');

class Engine {
    constructor() {
        this.projectPath = '';
        this.outputPath = '';
        this.tempDir = '';
    }
    /**
     * [SSOT 策略編譯] 讀取 slides/slide_*.svg 設計稿，進行安全子集驗證後編譯為原生 PPTX
     * 相容舊目錄 assets/preview_slides/
     */
    async compileProject(projectPath, outputFileName = 'presentation.pptx', options = {}) {
        await this.init(projectPath);
        
        const slideSvgs = this.findSlideSvgs(this.projectPath);

        const outPptx = path.join(this.outputPath, outputFileName);
        const auditsDir = path.join(this.outputPath, 'audits');

        if (slideSvgs.length > 0) {
            console.log(`🔍 [SSOT Mode] 正在對 ${slideSvgs.length} 頁 SVG 進行安全子集嚴格校驗 (docs/SVG_SAFE_SUBSET.md)...`);
            for (const svgFile of slideSvgs) {
                const content = fs.readFileSync(svgFile, 'utf8');
                SvgAiPreprocessor.validateSVG(content, svgFile).forEach(w => console.warn(`⚠️ ${w}`));
            }
            console.log(`✅ [SSOT Mode] 所有 SVG 設計稿通過安全子集檢驗！`);

            console.log(`🎨 [OOXML Engine] 正在逐元素解析 SVG 幾何與文字節點，編譯為 100% 可編輯 PPTX 原生物件...`);
            const compiledPptx = await this._compileWithOoxml(slideSvgs, outPptx);
            await this._checkAndPatch(compiledPptx);

            // 自動產出真實渲染截圖供品質比對（options.screenshot === false 時略過，供測試使用）
            if (options.screenshot !== false) {
                if (process.platform !== 'win32') {
                    console.warn(`⚠️ 審查截圖需要 Windows + PowerPoint，已略過；可用 --preview 檢視設計稿`);
                } else {
                    try {
                        await this._screenshotPptxWithPowerPoint(compiledPptx, auditsDir);
                    } catch (shotErr) {
                        console.warn(`⚠️ 審查截圖產出略過（需要安裝 PowerPoint）: ${shotErr.message}；可用 --preview 檢視設計稿`);
                    }
                }
            }

            return compiledPptx;
        }

        throw new Error(`找不到可編譯的 SVG 設計稿 (請確認 ${this.slidesDir} 內是否存在 slide_n.svg)。`);
    }

    /**
     * 依序尋找 slides/ 與舊目錄 assets/preview_slides/ 內的 slide_n.svg，依頁碼排序
     */
    findSlideSvgs(projectPath) {
        const root = path.resolve(projectPath);
        const searchDirs = [
            path.join(root, 'slides'),
            path.join(root, 'assets', 'preview_slides')
        ];

        for (const dir of searchDirs) {
            const found = this._listNumberedSvgs(dir, 'slide_');
            if (found.length > 0) return found;
        }
        return [];
    }

    /**
     * 尋找 wireframes/ 內的 wireframe_n.svg（含 wireframe_0 全域規格頁），依頁碼排序
     */
    findWireframeSvgs(projectPath) {
        return this._listNumberedSvgs(path.join(path.resolve(projectPath), 'wireframes'), 'wireframe_');
    }

    _listNumberedSvgs(dir, prefix) {
        if (!fs.existsSync(dir)) return [];
        return fs.readdirSync(dir)
            .filter(f => f.toLowerCase().endsWith('.svg') && f.toLowerCase().startsWith(prefix))
            .sort((a, b) => {
                const numA = parseInt(a.match(/\d+/)?.[0] || '0', 10);
                const numB = parseInt(b.match(/\d+/)?.[0] || '0', 10);
                return numA - numB;
            })
            .map(f => path.join(dir, f));
    }

    /**
     * 編譯前預覽：用瀏覽器把線框稿與設計稿渲染成 PNG，存到 outputs/previews/
     * 不需要 PowerPoint，任何平台都能用；圖片相對路徑（如 user_images/）會正確載入
     */
    async previewProject(projectPath) {
        await this.init(projectPath);
        const wireframes = this.findWireframeSvgs(this.projectPath);
        const slides = this.findSlideSvgs(this.projectPath);
        if (wireframes.length === 0 && slides.length === 0) {
            throw new Error(`找不到可預覽的 SVG（請確認 wireframes/ 或 slides/ 內有 wireframe_n.svg / slide_n.svg）。`);
        }

        slides.forEach(f => {
            SvgAiPreprocessor.validateSVG(fs.readFileSync(f, 'utf8'), f).forEach(w => console.warn(`⚠️ ${w}`));
        });

        const previewsDir = path.join(this.outputPath, 'previews');
        fs.mkdirSync(previewsDir, { recursive: true });

        const { chromium } = require('playwright');
        const { pathToFileURL } = require('url');
        const browser = await chromium.launch();
        const outputs = [];
        let lintResults = [];
        try {
            const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
            for (const svgPath of [...wireframes, ...slides]) {
                await page.goto(pathToFileURL(svgPath).href, { waitUntil: 'load' });
                const pngPath = path.join(previewsDir, `${path.basename(svgPath, '.svg')}.png`);
                await page.screenshot({ path: pngPath });
                outputs.push(pngPath);
            }
            if (slides.length > 0) lintResults = await lintSlides(page, slides, this._findWireframe0());
        } finally {
            await browser.close();
        }
        return { files: outputs, lintResults };
    }

    /**
     * 設計檢查：找出文字超框、重疊、字級過小，並比對 wireframe_0 的色票與字體階層
     */
    async lintProject(projectPath) {
        await this.init(projectPath);
        const slides = this.findSlideSvgs(this.projectPath);
        if (slides.length === 0) {
            throw new Error(`找不到 SVG 設計稿 (請確認 ${this.slidesDir} 內是否存在 slide_n.svg)。`);
        }
        const { chromium } = require('playwright');
        const browser = await chromium.launch();
        try {
            const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
            return await lintSlides(page, slides, this._findWireframe0());
        } finally {
            await browser.close();
        }
    }

    /**
     * 分析 templates/ 內的範本 PPTX，並把主題色票與字型畫成 wireframes/wireframe_0.svg
     * wireframe_0.svg 已存在時不覆蓋，改存到 template_dna/wireframe_0_from_template.svg
     * @returns {Promise<{source, archetypes, wireframe0, overwritten}|null>} 沒有範本時回傳 null
     */
    async analyzeTemplate(projectPath) {
        await this.init(projectPath);
        const { analyzeTemplates } = require('../utils/template/analyze_template');
        const { buildWireframe0Svg } = require('../utils/template/wireframe0_generator');

        const { outDir, aestheticArchetypes } = await analyzeTemplates(this.projectPath);
        // 有多份範本時，以最近修改的那一份為準
        const templatesDir = path.join(this.projectPath, 'templates');
        const mtime = name => {
            try { return fs.statSync(path.join(templatesDir, name)).mtimeMs; } catch (e) { return 0; }
        };
        const latest = [...aestheticArchetypes].sort((a, b) => mtime(b.filename) - mtime(a.filename))[0];
        if (!latest) return null;

        const svg = buildWireframe0Svg(latest.archetypes, latest.filename);
        const target = path.join(this.wireframesDir, 'wireframe_0.svg');
        const exists = fs.existsSync(target);
        const outPath = exists ? path.join(outDir, 'wireframe_0_from_template.svg') : target;
        fs.writeFileSync(outPath, svg, 'utf8');
        return { source: latest.filename, archetypes: latest.archetypes, wireframe0: outPath, overwritten: !exists };
    }

    /**
     * 把 layouts/ 的版面骨架複製成 slides/slide_n.svg
     * @param {string} layout - 頁面類型代號或檔名，例如 "F"、"F_cover"、"cover"
     * @param {number} [pageNumber] - 頁碼，省略時接在現有最後一頁之後；該頁已存在時不覆蓋
     * @returns {Promise<string>} 新投影片的路徑
     */
    async addSlideFromLayout(projectPath, layout, pageNumber) {
        await this.init(projectPath);
        const layoutsDir = path.join(__dirname, '..', 'layouts');
        const available = fs.readdirSync(layoutsDir).filter(f => f.endsWith('.svg'));
        const key = String(layout || '').toLowerCase().replace(/\.svg$/, '');
        const file = available.find(f => {
            const name = f.toLowerCase().replace(/\.svg$/, '');
            return name === key || name.split('_')[0] === key || name.split('_').slice(1).join('_') === key;
        });
        if (!file) {
            throw new Error(`找不到版面骨架「${layout}」，可用的有：${available.map(f => f.replace('.svg', '')).join('、')}`);
        }

        const existing = this.findSlideSvgs(this.projectPath)
            .filter(f => path.dirname(f) === this.slidesDir)
            .map(f => parseInt(path.basename(f).match(/\d+/)?.[0] || '0', 10));
        const n = pageNumber || (existing.length ? Math.max(...existing) + 1 : 1);
        const target = path.join(this.slidesDir, `slide_${n}.svg`);
        if (fs.existsSync(target)) {
            throw new Error(`${target} 已存在，不覆蓋；請指定其他頁碼`);
        }
        fs.copyFileSync(path.join(layoutsDir, file), target);
        return target;
    }

    _findWireframe0() {
        return this.findWireframeSvgs(this.projectPath)
            .find(f => /^wireframe_0+\.svg$/i.test(path.basename(f))) || null;
    }

    /**
     * 主力轉譯策略：純 JS / OOXML 向量與文字解構編譯
     * 讀取 SVG 內每一個標籤節點，在 PPTX 對應座標建立可編輯的 OOXML 原生物件
     */
    async _compileWithOoxml(slideSvgs, outPptx) {
        const pres = new PptxGenJS();
        pres.defineLayout({ name: 'WIDE_16_9', width: 13.33, height: 7.5 });
        pres.layout = 'WIDE_16_9';

        const replacements = {};
        let pathCount = 0;

        for (let i = 0; i < slideSvgs.length; i++) {
            const svgPath = slideSvgs[i];
            const slide = pres.addSlide();
            slide.background = { color: 'FFFFFF' };

            const layout = { x_px: 0, y_px: 0, w_px: 1920, h_px: 1080 };
            const slideLayout = { W_IN: 13.33, H_IN: 7.5, W_PX: 1920, H_PX: 1080 };

            console.log(`  📄 正在解構第 ${i + 1} 頁 SVG 幾何圖元與文字節點...`);
            const res = await SvgPptxEngine.convertSvgToSlide(
                slide,
                pres,
                svgPath,
                layout,
                slideLayout,
                null,
                `SLIDE_${i + 1}`,
                pathCount
            );

            Object.assign(replacements, res.replacements);
            pathCount = res.nextPathCount;
            console.log(`  ✅ 第 ${i + 1} 頁已解構完成，共生成 ${res.shapeCount || Object.keys(res.replacements || {}).length} 個 PPT 原生物件！`);
        }

        console.log(`💾 正在寫入 PPTX 檔案: ${outPptx}`);
        await pres.writeFile({ fileName: outPptx });
        
        // 執行 OOXML DrawingML 幾何替換注入 (custGeom / gradFill)
        if (Object.keys(replacements).length > 0) {
            console.log(`💉 正在執行 OpenXML DrawingML 向量幾何注入...`);
            await postProcessPptx(outPptx, replacements);
        }

        console.log(`🎉 [OOXML Engine] 原生可編輯 PPTX 編譯完成: ${outPptx}`);
        return outPptx;
    }

    /**
     * PPTX XML 結構健康檢查；可自動修補的問題 (H01/H02/H04/H05) 修補後重新檢查，
     * 其餘 FATAL 問題直接中斷並保留報告於 outputs/audits/health_report.md
     */
    async _checkAndPatch(pptxPath) {
        console.log(`🛡️ [Health] 正在檢查 PPTX XML 結構...`);
        const result = await PptxHealthChecker.checkHealth(pptxPath, this.projectPath);
        if (result.passed) {
            console.log(`✅ [Health] XML 結構檢查通過`);
            return;
        }

        const unpatchable = result.issues.filter(i =>
            ['H03', 'H06'].includes(i.rule) && i.severity === 'FATAL'
        );
        if (unpatchable.length > 0) {
            throw new Error('[Health] 發現無法自動修補的 XML 結構問題 (H03/H06)，請閱讀 outputs/audits/health_report.md');
        }

        console.log(`🔧 [Health] 正在自動修補...`);
        await PptxAutoPatcher.patch(pptxPath, this.projectPath);
        const recheck = await PptxHealthChecker.checkHealth(pptxPath, this.projectPath);
        if (!recheck.passed) {
            throw new Error('[Health] 自動修補後仍未通過健康檢查，請閱讀 outputs/audits/health_report.md');
        }
        console.log(`✅ [Health] 自動修補完成，XML 結構檢查通過`);
    }

    /**
     * 使用 PowerPoint COM 自動化匯出真實投影片 PNG 供品質審查
     */
    async _screenshotPptxWithPowerPoint(pptxPath, auditsDir) {
        if (!fs.existsSync(auditsDir)) fs.mkdirSync(auditsDir, { recursive: true });
        const resolvedPptx = path.resolve(pptxPath);
        const resolvedAudits = path.resolve(auditsDir);

        const psScript = `
$ErrorActionPreference = "Stop"
$ppt = New-Object -ComObject PowerPoint.Application
$msoFalse = 0
try {
    $pres = $ppt.Presentations.Open('${resolvedPptx.replace(/\\/g, '\\\\')}', -1, $msoFalse, $msoFalse)
    for ($i = 1; $i -le $pres.Slides.Count; $i++) {
        $pngPath = Join-Path '${resolvedAudits.replace(/\\/g, '\\\\')}' ("slide_" + $i + ".png")
        if (Test-Path $pngPath) { Remove-Item $pngPath -Force }
        $pres.Slides.Item($i).Export($pngPath, "PNG", 1920, 1080)
    }
    $pres.Close()
} finally {
    $ppt.Quit()
    [System.GC]::Collect()
}
`;
        const { execSync } = require('child_process');
        const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
        execSync(`powershell -NoProfile -EncodedCommand ${encoded}`, { stdio: 'ignore' });
        console.log(`📸 [Audit] 已產出真實渲染截圖至: ${resolvedAudits}`);
    }

    async init(projectPath) {
        this.projectPath = path.resolve(projectPath);
        this.wireframesDir = path.join(this.projectPath, 'wireframes');
        this.slidesDir = path.join(this.projectPath, 'slides');
        this.outputPath = path.join(this.projectPath, 'outputs');
        this.auditsDir = path.join(this.outputPath, 'audits');
        this.tempDir = path.join(this.outputPath, 'temp', 'cache');
        
        const dirs = [
            this.wireframesDir,
            this.slidesDir,
            this.outputPath,
            this.auditsDir,
            this.tempDir
        ];
        
        dirs.forEach(d => {
            if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
        });
    }

    /**
     * 將 PPTX 匯出為逐頁 PNG（優先 PowerPoint，失敗時退回 LibreOffice）
     */
    async _screenshotPptxWithLibreOffice(pptxPath, outputDir) {
        const { execSync } = require('child_process');
        fs.mkdirSync(outputDir, { recursive: true });

        try {
            console.log("正在使用 PowerPoint 原生引擎產出全頁 PNG 預覽...");
            const psScript = `
                $ErrorActionPreference = "Stop"
                $ppt = New-Object -ComObject PowerPoint.Application
                $msoFalse = 0
                $ppt.Visible = $msoFalse
                $pres = $ppt.Presentations.Open('${pptxPath}', $msoFalse, $msoFalse, $msoFalse)
                $tempExport = Join-Path '${outputDir}' 'temp_export_ppt'
                $pres.SaveAs($tempExport, 18)
                $pres.Close()
                $ppt.Quit()
                Move-Item -Path (Join-Path $tempExport '*') -Destination '${outputDir}' -Force
                Remove-Item -Path $tempExport -Recurse
            `;
            execSync(`powershell -Command "${psScript.replace(/\n/g, ';').replace(/"/g, '\\"')}"`, { stdio: 'inherit' });
        } catch (e) {
            console.warn("PowerPoint 截圖失敗，退回使用 LibreOffice (僅能產生封面)...", e.message);
            const sofficePath = process.env.LIBRE_OFFICE_PATH
                || 'C:\\Program Files\\LibreOffice\\program\\soffice.exe';
            if (!fs.existsSync(sofficePath)) throw new Error(`找不到 LibreOffice 或 PowerPoint: ${sofficePath}`);
            execSync(`"${sofficePath}" --headless --convert-to png "${pptxPath}" --outdir "${outputDir}"`, { stdio: 'inherit' });
        }

        return fs.readdirSync(outputDir).filter(f => f.toLowerCase().endsWith('.png')).map(f => path.join(outputDir, f));
    }
}

module.exports = Engine;
