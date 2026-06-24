const fs   = require('fs');
const path = require('path');

const SUPPORTED_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'];

function listUserImages(projectPath) {
    const imgDir = path.join(projectPath, 'user_images');
    if (!fs.existsSync(imgDir)) return [];

    return fs.readdirSync(imgDir)
        .filter(f => SUPPORTED_EXTS.includes(path.extname(f).toLowerCase()))
        .map(f => {
            const absPath = path.join(imgDir, f);
            const stat = fs.statSync(absPath);
            return {
                filename: f,
                ext: path.extname(f).toLowerCase(),
                sizeMB: (stat.size / 1024 / 1024).toFixed(2),
                absPath
            };
        });
}

module.exports = { listUserImages };
