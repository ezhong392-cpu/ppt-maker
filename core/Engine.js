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
const { readSlideMaster } = require('../utils/pptx/slide_master');
const { readShowConfig, verifyShowObjects } = require('../utils/pptx/slide_show');
const SvgAiPreprocessor = require('../utils/svg/svg_ai_preprocessor');
const { applyDefaultFont } = require('../utils/svg/default_font');
const { settleAnimations } = require('../utils/svg/settle_animations');
const PptxHealthChecker = require('../utils/pptx/pptx_health_checker');
const PptxAutoPatcher = require('../utils/pptx/pptx_auto_patcher');
const { lintSlides } = require('../utils/lint/design_linter');
const { previewMotion, clearMotionFiles } = require('../utils/pptx/motion_preview');

function readSpeakerNotes(svgPath) {
    const notesPath = path.join(path.dirname(svgPath), '..', 'notes', `${path.parse(svgPath).name}.txt`);
    let notes;
    try {
        const bytes = fs.readFileSync(notesPath);
        notes = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (error) {
        if (error.code === 'ENOENT') return '';
        if (error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA') {
            throw new Error(`講者備忘稿必須以 UTF-8 儲存: ${notesPath}`, { cause: error });
        }
        throw error;
    }

    if (/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(notes)) {
        throw new Error(`講者備忘稿含有 XML 不支援的字元: ${notesPath}`);
    }
    return notes.replace(/\r\n?/g, '\n').replace(/\n$/, '');
}

class Engine {
    constructor() {
        this.projectPath = '';
        this.outputPath = '';
    }
    /**
     * [SSOT 策略編譯] 讀取 slides/slide_*.svg 設計稿，進行安全子集驗證後編譯為原生 PPTX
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
            if (options.screenshot !== false) await this._auditScreenshots(compiledPptx, auditsDir);

            return compiledPptx;
        }

        throw new Error(`找不到可編譯的 SVG 設計稿 (請確認 ${this.slidesDir} 內是否存在 slide_n.svg)。`);
    }

    /**
     * 尋找 slides/ 內的 slide_n.svg，依頁碼排序
     */
    findSlideSvgs(projectPath) {
        return this._listNumberedSvgs(path.join(path.resolve(projectPath), 'slides'), 'slide_');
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
                await applyDefaultFont(page);
                await settleAnimations(page);
                // 畫布不是 1920x1080（例如 1280x720）時放大到整個截圖，與編譯後撐滿投影片一致
                await page.evaluate(() => {
                    const root = document.documentElement;
                    if (!root || root.localName !== 'svg') return;
                    if (!root.getAttribute('viewBox')) {
                        // 只有寫成數字（px）的寬高能當座標範圍；100%、mm 這類就維持原樣
                        const px = name => /^\s*(\d+\.?\d*|\.\d+)(px)?\s*$/.test(root.getAttribute(name) || '') ? parseFloat(root.getAttribute(name)) : NaN;
                        const w = px('width'), h = px('height');
                        if (!(w > 0 && h > 0)) return;
                        root.setAttribute('viewBox', `0 0 ${w} ${h}`);
                    }
                    root.setAttribute('width', '100%');
                    root.setAttribute('height', '100%');
                });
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
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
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
            .map(f => parseInt(path.basename(f).match(/\d+/)?.[0] || '0', 10));
        const n = pageNumber || (existing.length ? Math.max(...existing) + 1 : 1);
        const target = path.join(this.slidesDir, `slide_${n}.svg`);
        if (fs.existsSync(target)) {
            throw new Error(`${target} 已存在，不覆蓋；請指定其他頁碼`);
        }
        fs.mkdirSync(this.slidesDir, { recursive: true });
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
        const layout = { x_px: 0, y_px: 0, w_px: 1920, h_px: 1080 };
        const slideLayout = { W_IN: 13.33, H_IN: 7.5, W_PX: 1920, H_PX: 1080 };
        const projectPath = path.dirname(path.dirname(slideSvgs[0]));
        let show = readShowConfig(projectPath, slideSvgs);
        const master = await readSlideMaster(projectPath, slideSvgs, slideLayout);
        if (master) {
            for (const { token } of master.layouts.values()) {
                if (token) pres.defineSlideMaster({ title: token });
            }
        }

        const replacements = {};
        const slideObjects = new Map();
        let pathCount = 0;

        fs.mkdirSync(path.dirname(outPptx), { recursive: true });
        try {
            for (let i = 0; i < slideSvgs.length; i++) {
                const svgPath = slideSvgs[i];
                const stem = path.parse(svgPath).name;
                const customLayout = master?.bySlide.get(stem);
                const slide = pres.addSlide(customLayout?.token ? { masterName: customLayout.token } : undefined);
                slide.background = { color: 'FFFFFF' };

                console.log(`  📄 正在解構第 ${i + 1} 頁 SVG 幾何圖元與文字節點...`);
                // show.json 指名的物件就算在 SVG 裡設成隱藏也要轉換：進場動畫的對象照常顯示（放映時會先藏起來），
                // 其他（連結、觸發、離場與強調動畫）轉成完全透明
                const anims = show?.motion?.get(stem)?.animations || [];
                const isEntrance = anim => anim.effect === 'preset' ? /^entr\./.test(anim.preset || '')
                    : ['appear', 'fadeIn', 'flyIn', 'floatIn', 'wipeIn', 'inkReplay'].includes(anim.effect);
                const revealIds = anims.filter(isEntrance).map(anim => anim.target);
                const ghostIds = [...(show?.links.get(stem)?.keys() || []), ...anims.flatMap(anim => [anim.target, anim.trigger])]
                    .filter(id => id && !revealIds.includes(id));
                const res = await SvgPptxEngine.convertSvgToSlide(
                    slide,
                    pres,
                    svgPath,
                    layout,
                    slideLayout,
                    null,
                    `SLIDE_${i + 1}`,
                    pathCount,
                    { revealIds, ghostIds, motionIds: anims.flatMap(anim => [anim.target, anim.trigger]).filter(Boolean) }
                );
                if (!customLayout && (res.placeholders?.size || res.masterPreview)) {
                    throw new Error(`${svgPath}: 請先在 master.json 的 slides 指定版面，才能使用母片標記。`);
                }
                if (customLayout?.title && res.titleObject) {
                    throw new Error(`${svgPath}: 這頁套用的版面已有標題預留位置，請把 data-pptx-title="true" 換成 data-pptx-placeholder="title"。`);
                }
                if (customLayout) {
                    for (const [role, paragraphs] of res.placeholders) {
                        if (!customLayout[role]) throw new Error(`${svgPath}: 版面缺少 ${role} 預留位置。`);
                        const available = customLayout.owner?.paragraphs[role]?.length || 1;
                        if (paragraphs.some(({ level }) => level > available)) {
                            throw new Error(`${svgPath}: ${role} 段落層級超出 master.json 的設定。`);
                        }
                    }
                    master.pages.set(i + 1, { layout: customLayout, content: res.placeholders });
                }

                // SVG 裡 <a href> 的網址連結併進放映設定；show.json 對同一個物件寫了連結時以 show.json 為準
                if (res.anchorLinks?.length) {
                    show = show || {
                        file: 'SVG 的 <a> 連結', stems: slideSvgs.map(file => path.parse(file).name),
                        hidden: new Set(), sections: [], shows: new Map(), links: new Map(), motion: new Map()
                    };
                    const links = show.links.get(stem) || new Map();
                    for (const { id, url } of res.anchorLinks) {
                        if (!links.has(id)) links.set(id, { url });
                    }
                    show.links.set(stem, links);
                }
                verifyShowObjects(show, stem, res.objectNames, res.objectKinds, res.motionGroups);
                Object.assign(replacements, res.replacements);
                if (res.objectNames?.size || res.motionGroups?.size || res.connections?.length || res.specialObjects?.length || res.titleObject) {
                    slideObjects.set(`ppt/slides/slide${i + 1}.xml`, res);
                }
                pathCount = res.nextPathCount;
                const notes = readSpeakerNotes(svgPath);
                if (notes.trim()) slide.addNotes(notes);
                console.log(`  ✅ 第 ${i + 1} 頁已解構完成，共生成 ${res.shapeCount || Object.keys(res.replacements || {}).length} 個 PPT 原生物件！`);
            }

            console.log(`💾 正在寫入 PPTX 檔案: ${outPptx}`);
            await pres.writeFile({ fileName: outPptx });
        } finally {
            SvgPptxEngine.cleanupTempImages();
        }
        
        // 執行 OOXML DrawingML 幾何替換注入 (custGeom / gradFill)
        // 每次都要後處理：除了幾何注入，還要修正 pptxgenjs 輸出的段落屬性順序
        console.log(`💉 正在執行 OpenXML DrawingML 向量幾何注入...`);
        await postProcessPptx(outPptx, replacements, slideObjects, master, show);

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
     * 產出審查截圖 outputs/audits/slide_n.png：Windows 優先用 PowerPoint，
     * 沒有 PowerPoint 或不是 Windows 時改用 LibreOffice；兩者都沒有就略過並提示
     */
    async _auditScreenshots(pptxPath, auditsDir) {
        if (fs.existsSync(auditsDir)) {
            // 清掉上一次的截圖，避免頁數變少時留下過期的頁面
            fs.readdirSync(auditsDir).filter(f => /^slide_\d+\.png$/i.test(f)).forEach(f => fs.rmSync(path.join(auditsDir, f)));
        }
        clearMotionFiles(auditsDir);
        if (process.platform === 'win32') {
            try {
                return await this.screenshotPptx(pptxPath, auditsDir);
            } catch (shotErr) {
                console.warn(`⚠️ PowerPoint 截圖失敗（${shotErr.message}），改用 LibreOffice`);
            }
        }
        try {
            const files = await this.screenshotPptxWithLibreOffice(pptxPath, auditsDir);
            console.warn(`⚠️ 審查截圖由 LibreOffice 產出，渲染與 PowerPoint 不完全相同（例如漸層描邊、漸層文字、空心字可能顯示成實色）；對照時以位置、換行與圖形是否消失為主，細節請在 PowerPoint 確認`);
            return files;
        } catch (loErr) {
            console.warn(`⚠️ 審查截圖已略過：需要 Windows + PowerPoint，或安裝 LibreOffice 與 Poppler（pdftoppm）。${loErr.message}；可用 --preview 檢視設計稿`);
            return [];
        }
    }

    /**
     * 動畫檢查：用 PowerPoint 播放編譯好的簡報，產出 outputs/audits/motion_preview.mp4 與逐頁拼圖 motion_slide_n.png
     * @returns {Promise<{video: string, sheets: string[], warnings: string[]}|null>} 簡報沒有動畫時回傳 null
     */
    async previewMotion(projectPath, outputFileName = 'presentation.pptx') {
        await this.init(projectPath);
        const slideSvgs = this.findSlideSvgs(this.projectPath);
        const show = slideSvgs.length ? readShowConfig(this.projectPath, slideSvgs) : null;
        if (![...(show?.motion.values() || [])].some(page => page.animations?.length || page.transition?.type === 'morph')) return null;
        if (process.platform !== 'win32') throw new Error('動畫檢查需要 Windows 與 PowerPoint');
        const pptxPath = path.join(this.outputPath, outputFileName);
        if (!fs.existsSync(pptxPath)) throw new Error(`找不到 ${pptxPath}，請先執行 --compile`);
        const compiledAt = fs.statSync(pptxPath).mtimeMs;
        if ([...slideSvgs, show.file].some(file => fs.statSync(file).mtimeMs > compiledAt)) {
            throw new Error('設計稿或 show.json 在編譯之後改過，請先重新執行 --compile');
        }
        return previewMotion(pptxPath, show, path.join(this.outputPath, 'audits'));
    }

    /**
     * 找 LibreOffice 執行檔：環境變數 SOFFICE_PATH → PATH 上的 soffice / libreoffice → 各平台預設安裝位置
     */
    _findSoffice() {
        const { execFileSync } = require('child_process');
        const candidates = [
            process.env.SOFFICE_PATH,
            'soffice', 'libreoffice',
            '/Applications/LibreOffice.app/Contents/MacOS/soffice',
            'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
            'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe'
        ].filter(Boolean);
        for (const cmd of candidates) {
            try {
                execFileSync(cmd, ['--version'], { stdio: 'ignore', timeout: 30000 });
                return cmd;
            } catch (e) { /* 試下一個 */ }
        }
        return null;
    }

    /**
     * 使用 LibreOffice 把 PPTX 轉成 PDF，再用 pdftoppm 逐頁轉成 1920x1080 PNG（Linux / macOS 的備援）
     * @returns {string[]} 匯出的 PNG 路徑
     */
    async screenshotPptxWithLibreOffice(pptxPath, auditsDir) {
        const os = require('os');
        const { execFileSync } = require('child_process');
        const { pathToFileURL } = require('url');
        const soffice = this._findSoffice();
        if (!soffice) throw new Error('找不到 LibreOffice（soffice），可用環境變數 SOFFICE_PATH 指定');

        fs.mkdirSync(auditsDir, { recursive: true });
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-audit-'));
        try {
            // 獨立的使用者設定檔：使用者開著 LibreOffice 時，headless 轉檔才不會靜悄悄地失敗
            const profile = pathToFileURL(path.join(tmp, 'profile')).href;
            execFileSync(soffice, [`-env:UserInstallation=${profile}`, '--headless', '--convert-to', 'pdf', '--outdir', tmp, path.resolve(pptxPath)],
                { stdio: 'ignore', timeout: 180000 });
            const pdf = path.join(tmp, `${path.basename(pptxPath, path.extname(pptxPath))}.pdf`);
            if (!fs.existsSync(pdf)) throw new Error('LibreOffice 沒有產出 PDF');
            try {
                execFileSync('pdftoppm', ['-png', '-scale-to-x', '1920', '-scale-to-y', '1080', pdf, path.join(tmp, 'page')],
                    { stdio: 'ignore', timeout: 180000 });
            } catch (e) {
                throw new Error(`pdftoppm 執行失敗（需要安裝 Poppler）：${e.message}`);
            }
            // pdftoppm 輸出 page-1.png 或 page-01.png（依頁數補零），改名成 slide_n.png
            const files = fs.readdirSync(tmp)
                .map(f => ({ f, m: f.match(/^page-(\d+)\.png$/) }))
                .filter(x => x.m)
                .sort((a, b) => a.m[1] - b.m[1])
                .map(({ f, m }) => {
                    const dest = path.join(auditsDir, `slide_${parseInt(m[1], 10)}.png`);
                    fs.copyFileSync(path.join(tmp, f), dest);
                    return dest;
                });
            if (files.length === 0) throw new Error('pdftoppm 沒有產出任何頁面');
            console.log(`📸 已產出截圖至: ${path.resolve(auditsDir)}`);
            return files;
        } finally {
            fs.rmSync(tmp, { recursive: true, force: true });
        }
    }

    /**
     * 使用 PowerPoint COM 自動化把 PPTX 逐頁匯出為 PNG（需要 Windows + PowerPoint）
     * @returns {string[]} 匯出的 PNG 路徑
     */
    async screenshotPptx(pptxPath, auditsDir) {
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
        console.log(`📸 已產出截圖至: ${resolvedAudits}`);
        return fs.readdirSync(resolvedAudits)
            .filter(f => /^slide_\d+\.png$/i.test(f))
            .map(f => path.join(resolvedAudits, f));
    }

    /**
     * 設定專案路徑。只設定路徑、不建立資料夾，各指令寫檔前自行建立需要的資料夾
     */
    async init(projectPath) {
        this.projectPath = path.resolve(projectPath);
        this.wireframesDir = path.join(this.projectPath, 'wireframes');
        this.slidesDir = path.join(this.projectPath, 'slides');
        this.outputPath = path.join(this.projectPath, 'outputs');
        this.auditsDir = path.join(this.outputPath, 'audits');
    }
}

module.exports = Engine;
