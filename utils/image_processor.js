const sharp = require('sharp');
const fs    = require('fs');
const path  = require('path');

/**
 * 根據 pre_crop 規格裁切圖片，輸出帶透明通道的 PNG。
 * @param {string} srcPath   原始圖片絕對路徑
 * @param {object} crop      { shape: 'circle'|'rect', x, y, w, h }
 * @param {string} outputDir 輸出目錄（預設 temp_harvest/processed/）
 * @returns {Promise<string>} 裁切後圖片的絕對路徑
 */
async function cropImage(srcPath, crop, outputDir) {
    fs.mkdirSync(outputDir, { recursive: true });
    const basename = path.basename(srcPath, path.extname(srcPath));
    const outPath  = path.join(outputDir, `${basename}_${crop.shape}_${crop.w}x${crop.h}.png`);

    if (crop.shape === 'circle') {
        const size = Math.min(crop.w, crop.h);
        const circleSvg = Buffer.from(
            `<svg><circle cx="${size/2}" cy="${size/2}" r="${size/2}"/></svg>`
        );
        await sharp(srcPath)
            .extract({ left: crop.x||0, top: crop.y||0, width: crop.w, height: crop.h })
            .resize(size, size)
            .composite([{ input: circleSvg, blend: 'dest-in' }])
            .png()
            .toFile(outPath);
    } else {
        await sharp(srcPath)
            .extract({ left: crop.x||0, top: crop.y||0, width: crop.w, height: crop.h })
            .png()
            .toFile(outPath);
    }
    return outPath;
}

module.exports = { cropImage };
