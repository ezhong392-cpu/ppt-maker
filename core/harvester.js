/**
 * PPT-MASTER Harvester (V3.0 Sovereign Render Decision Edition)
 * 職責：無頭瀏覽器精確截圖。
 *
 * ── V3.0 新增 ──────────────────────────────────────────────────
 * harvestAtmosphereGroup(url, slideIdx, ids, outputPath)
 *   只顯示指定的氛圍元素 ID，截整頁 1920×1080。
 *   解決 blur 超出元素邊界的溢出問題。
 *
 * harvestSingleElement(url, slideIdx, elementId, bounds, outputPath)
 *   只顯示目標元素，背景透明，按 bounds 精確裁切。
 *
 * ── V2.5 保留（向下相容）────────────────────────────────────────
 * harvestSlideBackground()  舊版整頁截圖，供 compile() 使用
 * harvestItem()             舊版單元素截圖
 */

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

class Harvester {
    constructor() {
        this.browser = null;
        this.context = null;
    }

    async init() {
        if (this.browser) return;
        console.log('🚀 [Harvester] 啟動精確截圖引擎 (V3.0 Headless)...');
        this.browser = await chromium.launch({
            args: ['--force-color-profile=srgb', '--disable-lcd-text']
        });
        this.context = await this.browser.newContext({
            viewport: { width: 1920, height: 1080 },
            deviceScaleFactor: 2  // Retina 高清
        });
    }

    /**
     * [V3.0] 氛圍層群組截圖
     * 只顯示 atmosphereIds 中的元素，截整頁 1920×1080 PNG。
     * 多個 blur 元素共用一次截圖，解決 blur 邊界溢出問題。
     *
     * @param {string} previewUrl    - preview.html 路徑
     * @param {number} slideIdx      - 第幾頁（0-indexed）
     * @param {string[]} atmosphereIds - 要顯示的元素 ID 陣列
     * @param {string} outputPath    - 輸出 PNG 路徑
     */
    async harvestAtmosphereGroup(previewUrl, slideIdx, atmosphereIds, outputPath, bgColor = 'FFFFFF') {
        if (!this.context) await this.init();
        const page = await this.context.newPage();
        try {
            await page.goto(previewUrl, { waitUntil: 'networkidle' });

            // Step 1：harvest mode + 啟動目標投影片 + 重置縮放
            await page.evaluate((idx) => {
                document.body.classList.add('is-harvest-mode');
                document.querySelectorAll('.slide-wrapper').forEach((el, i) => {
                    el.style.transform = 'none';
                    el.style.transformOrigin = 'top left';
                    el.classList.toggle('active', i === idx);
                });
            }, slideIdx);

            await page.waitForTimeout(800); // 等 blur CSS 渲染完成

            // Step 2：選擇性隱藏 + 修正黑底問題
            await page.evaluate(({ ids, bg }) => {
                const allowedSet = new Set(ids);

                // 2a. 先全部隱藏
                document.querySelectorAll('.layer-item').forEach(el => {
                    el.style.visibility = 'hidden';
                });

                // 2b. 只顯示 AI 指定的氛圍元素
                allowedSet.forEach(id => {
                    const el = document.getElementById(id);
                    if (el) el.style.visibility = 'visible';
                });

                // 2c. [V3.1 BugFix] 修正 .canvas-container 的黑色預設底色，
                //     改為 SLIDE_BG_COLOR，確保 blur/glow 混色正確且截圖無黑底
                const container = document.querySelector('.canvas-container');
                if (container) container.style.background = `#${bg}`;
                const canvas = document.querySelector('.slide-canvas');
                if (canvas) canvas.style.background = `#${bg}`;

            }, { ids: atmosphereIds, bg: bgColor });

            await page.waitForTimeout(400); // 等元素顯示渲染

            // Step 3：截整頁（1920×1080）
            // harvest mode 下 .slide-wrapper 從 (0,0) 開始 → clip(0,0,...) 精準對齊
            console.log(`  [ATM] 截整頁 (bg=#${bgColor}, ${atmosphereIds.length} 個元素: ${atmosphereIds.join(', ')})`);
            await page.screenshot({
                path: outputPath,
                clip: { x: 0, y: 0, width: 1920, height: 1080 },
                type: 'png',
                omitBackground: false  // 保留背景色（blur blend 需要）
            });

            return outputPath;
        } catch (err) {
            console.error(`❌ [Harvester] harvestAtmosphereGroup 失敗:`, err.message);
            return null;
        } finally {
            await page.close();
        }
    }

    /**
     * [V3.0] 單一元素精確截圖
     * 只顯示目標元素，背景透明，按 bounds 座標裁切。
     * 適用於有 backdrop-filter 或複雜遮罩的獨立元素。
     *
     * @param {string} previewUrl  - preview.html 路徑
     * @param {number} slideIdx    - 第幾頁（0-indexed）
     * @param {string} elementId   - 目標元素 ID
     * @param {object} bounds      - { x_px, y_px, w_px, h_px }（元素邊界）
     * @param {string} outputPath  - 輸出 PNG 路徑
     */
    async harvestSingleElement(previewUrl, slideIdx, elementId, bounds, outputPath) {
        if (!this.context) await this.init();
        const page = await this.context.newPage();
        try {
            await page.goto(previewUrl, { waitUntil: 'networkidle' });

            // Step 1：harvest mode + 啟動目標投影片
            await page.evaluate((idx) => {
                document.body.classList.add('is-harvest-mode');
                document.querySelectorAll('.slide-wrapper').forEach((el, i) => {
                    el.style.transform = 'none';
                    el.style.transformOrigin = 'top left';
                    el.classList.toggle('active', i === idx);
                });
            }, slideIdx);

            await page.waitForTimeout(600);

            // Step 2：隔離目標元素 + 透明化背景
            await page.evaluate((id) => {
                // 2a. 全部 layer-item 先隱藏
                document.querySelectorAll('.layer-item').forEach(el => {
                    el.style.visibility = 'hidden';
                });

                // 2b. 只顯示目標元素
                const target = document.getElementById(id);
                if (target) target.style.visibility = 'visible';

                // 2c. 清除畫布背景色（讓透明通道正確）
                const canvas = document.querySelector('.slide-canvas');
                if (canvas) canvas.style.background = 'transparent';

                // 2d. 清除所有父層背景
                ['canvas-container', 'slide-wrapper', 'main', 'workspace', 'body'].forEach(cls => {
                    (document.querySelectorAll(`.${cls}, #${cls}`)).forEach(el => {
                        el.style.background = 'transparent';
                    });
                });
                document.body.style.background = 'transparent';

            }, elementId);

            await page.waitForTimeout(300);

            // Step 3：按 bounds 精確裁切
            // harvest mode 下 canvas 從 viewport(0,0) 開始
            // 元素的 style.left = bounds.x_px → viewport x = bounds.x_px ✅
            const { x_px = 0, y_px = 0, w_px = 100, h_px = 100 } = bounds;
            console.log(`  [SGL] 截取 #${elementId} 於 (${x_px},${y_px}) ${w_px}×${h_px}px`);

            await page.screenshot({
                path: outputPath,
                clip: { x: x_px, y: y_px, width: w_px, height: h_px },
                type: 'png',
                omitBackground: true  // 真透明 PNG
            });

            return outputPath;
        } catch (err) {
            console.error(`❌ [Harvester] harvestSingleElement(${elementId}) 失敗:`, err.message);
            return null;
        } finally {
            await page.close();
        }
    }

    /**
     * [V2.5 保留，向下相容] 整頁背景截圖
     * @deprecated 建議改用 harvestAtmosphereGroup()
     * [V3.1 Fix] 補上重置黑底修正，對齊 V3.0 行為
     */
    async harvestSlideBackground(previewUrl, slideIdx, outputPath, bgColor = 'FFFFFF') {
        if (!this.context) await this.init();
        const page = await this.context.newPage();
        try {
            await page.goto(previewUrl, { waitUntil: 'networkidle' });
            await page.evaluate((idx) => {
                document.body.classList.add('is-harvest-mode');
                document.querySelectorAll('.slide-wrapper').forEach((el, i) => {
                    el.style.transform = 'none';
                    el.style.transformOrigin = 'top left';
                    el.classList.toggle('active', i === idx);
                });
            }, slideIdx);
            await page.waitForTimeout(800);
            await page.evaluate(({ bg }) => {
                document.querySelectorAll('.layer-item').forEach(el => {
                    const isComplex = el.getAttribute('data-complex') === 'true';
                    if (!isComplex) el.style.visibility = 'hidden';
                });
                // [V3.1 Fix] 重置黑底，對齊 V3.0 harvestAtmosphereGroup 的修正
                const container = document.querySelector('.canvas-container');
                if (container) container.style.background = `#${bg}`;
                const canvas = document.querySelector('.slide-canvas');
                if (canvas) canvas.style.background = `#${bg}`;
            }, { bg: bgColor });
            await page.screenshot({
                path: outputPath,
                clip: { x: 0, y: 0, width: 1920, height: 1080 },
                type: 'png',
                omitBackground: false
            });
            return outputPath;
        } catch (err) {
            console.error(`❌ [Harvester] harvestSlideBackground 失敗:`, err.message);
            return null;
        } finally {
            await page.close();
        }
    }

    /**
     * [V2.2 保留，向下相容] 逐元素收割
     * @deprecated 建議改用 harvestSingleElement()
     */
    async harvestItem(url, item, outputDir) {
        if (!this.context) await this.init();
        const page = await this.context.newPage();
        await page.goto(url, { waitUntil: 'networkidle' });
        const selector = item.selector || `#${item.id}`;
        const element = await page.$(selector);
        if (!element) {
            console.error(`❌ [Harvester] 找不到目標物件: ${selector}`);
            await page.close();
            return null;
        }
        console.log(`📸 [Harvester] 收割資產: ${item.id}`);
        await page.evaluate((sel) => {
            const target = document.querySelector(sel);
            if (!target) return;
            document.querySelectorAll('body *').forEach(el => {
                if (!el.contains(target) && !target.contains(el)) el.style.visibility = 'hidden';
            });
            let curr = target.parentElement;
            while (curr) {
                curr.style.background = 'transparent';
                curr.style.backdropFilter = 'none';
                curr.style.boxShadow = 'none';
                curr = curr.parentElement;
            }
            document.body.style.background = 'transparent';
            target.style.margin = '0';
            target.style.visibility = 'visible';
        }, selector);
        const outputPath = path.join(outputDir, `${item.id}.png`);
        await element.screenshot({ path: outputPath, omitBackground: true, type: 'png' });
        await page.close();
        return outputPath;
    }

    async close() {
        if (this.browser) await this.browser.close();
        this.browser = null;
        this.context = null;
    }
}

module.exports = new Harvester();
