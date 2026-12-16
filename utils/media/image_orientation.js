/**
 * 手機照片的 EXIF 方向（Orientation）處理
 *
 * 手機直拍的照片，像素常常是橫的，再用 EXIF 方向標記說「顯示時轉 90°」。
 * 瀏覽器（預覽）會照標記轉正，PowerPoint 只畫原始像素，照片就會躺下來，比例也不對。
 * 這裡在編譯時把這類照片轉正、另存一份不帶方向標記的 JPEG，兩邊看到的才會一樣。
 */
const fs = require('fs');
const path = require('path');
const { imageSize } = require('image-size');

// EXIF 方向 5～8 是轉 90°（或 270°）的照片，顯示的寬高跟像素寬高相反
const SWAPS_AXES = new Set([5, 6, 7, 8]);

/**
 * 照片顯示時的寬高（已套用 EXIF 方向）
 * @returns {{width: number, height: number, orientation: number}} 讀不到尺寸時拋出錯誤
 */
function displaySize(imgPath) {
    const { width, height, orientation } = imageSize(imgPath);
    const o = Number.isInteger(orientation) ? orientation : 1;
    return SWAPS_AXES.has(o) ? { width: height, height: width, orientation: o } : { width, height, orientation: o };
}

const uprightCache = new Map();

/**
 * 有 EXIF 方向標記（不是 1）的照片：用瀏覽器轉正後另存成 JPEG，回傳新路徑；其餘照原路徑回傳
 * 轉存時會重新壓縮（品質 0.95），EXIF 裡的拍攝資訊與 GPS 位置也一併拿掉
 * @param {string} imgPath 圖片路徑
 * @param {import('playwright').Page} page 用來轉檔的 Playwright 頁面
 * @param {string} outDir 轉正後的圖片要存放的暫存資料夾
 */
async function uprightCopy(imgPath, page, outDir) {
    let info;
    try {
        info = displaySize(imgPath);
    } catch (e) {
        return imgPath;
    }
    const ext = path.extname(imgPath).slice(1).toLowerCase();
    if (info.orientation === 1 || !['jpg', 'jpeg'].includes(ext)) return imgPath;

    const key = `${outDir}|${path.resolve(imgPath)}|${fs.statSync(imgPath).mtimeMs}`;
    const cached = uprightCache.get(key);
    if (cached && fs.existsSync(cached)) return cached;

    try {
        const dataUrl = `data:image/jpeg;base64,${fs.readFileSync(imgPath).toString('base64')}`;
        // 瀏覽器載入圖片時會照 EXIF 方向轉正（naturalWidth/Height 也是轉正後的尺寸），畫到畫布上再匯出
        const result = await page.evaluate(async (src) => {
            const img = new Image();
            img.src = src;
            await img.decode();
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);
            return { width: canvas.width, height: canvas.height, data: canvas.toDataURL('image/jpeg', 0.95) };
        }, dataUrl);
        if (result.width !== info.width || result.height !== info.height) {
            throw new Error(`轉正後是 ${result.width}×${result.height}，預期 ${info.width}×${info.height}`);
        }
        const outPath = path.join(outDir, `upright_${uprightCache.size}_${path.basename(imgPath, path.extname(imgPath))}.jpg`);
        fs.writeFileSync(outPath, Buffer.from(result.data.split(',')[1], 'base64'));
        uprightCache.set(key, outPath);
        return outPath;
    } catch (e) {
        console.warn(`  [SVG Engine] ⚠️ ${path.basename(imgPath)} 有 EXIF 方向標記（${info.orientation}），轉正失敗，PowerPoint 裡照片方向可能不對：${e.message}`);
        return imgPath;
    }
}

module.exports = { displaySize, uprightCopy };
