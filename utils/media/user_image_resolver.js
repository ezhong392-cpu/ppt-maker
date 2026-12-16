const fs   = require('fs');
const path = require('path');
const { displaySize } = require('./image_orientation');

const SUPPORTED_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'];

function listUserImages(projectPath) {
    const imgDir = path.join(projectPath, 'user_images');
    if (!fs.existsSync(imgDir)) return [];

    return fs.readdirSync(imgDir)
        .filter(f => SUPPORTED_EXTS.includes(path.extname(f).toLowerCase()))
        .map(f => {
            const absPath = path.join(imgDir, f);
            const stat = fs.statSync(absPath);
            // 顯示尺寸與長寬比（手機直拍照片已套用 EXIF 方向）：讓 <image> 的框照圖片比例畫，避免留白或被裁切
            let width = null, height = null;
            try {
                ({ width, height } = displaySize(absPath));
            } catch (e) { /* 讀不到尺寸時留空 */ }
            return {
                filename: f,
                ext: path.extname(f).toLowerCase(),
                sizeMB: (stat.size / 1024 / 1024).toFixed(2),
                width,
                height,
                aspectRatio: width && height ? Math.round(width / height * 1000) / 1000 : null,
                absPath
            };
        });
}

module.exports = { listUserImages };
