const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const pptxPath = "d:/project/ppt/ppt-master/outputs/presentation.pptx";
const tempUnzipDir = "d:/project/ppt/.agents/skills/ppt-maker/scratch/temp_unzip";

if (fs.existsSync(tempUnzipDir)) {
    fs.rmSync(tempUnzipDir, { recursive: true, force: true });
}
fs.mkdirSync(tempUnzipDir, { recursive: true });

try {
    const tempZipPath = path.join(tempUnzipDir, "temp.zip");
    fs.copyFileSync(pptxPath, tempZipPath);
    console.log(`複製並解壓 ${tempZipPath} 到 ${tempUnzipDir}...`);
    execSync(`powershell -Command "Expand-Archive -Path '${tempZipPath}' -DestinationPath '${tempUnzipDir}' -Force"`);

    const slide1XmlPath = path.join(tempUnzipDir, "ppt/slides/slide1.xml");
    if (!fs.existsSync(slide1XmlPath)) {
        console.error("找不到 slide1.xml 檔案！");
        process.exit(1);
    }

    const xml = fs.readFileSync(slide1XmlPath, 'utf8');

    // 列出所有形狀的座標
    const allSpRegex = /<p:sp>([\s\S]*?)<\/p:sp>/g;
    let match;
    let items = [];

    while ((match = allSpRegex.exec(xml)) !== null) {
        const inner = match[1];
        const nameMatch = inner.match(/name="([^"]+)"/);
        const offMatch = inner.match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
        const extMatch = inner.match(/<a:ext cx="(-?\d+)" cy="(-?\d+)"/);
        
        const name = nameMatch ? nameMatch[1] : 'unknown';
        const x = offMatch ? parseInt(offMatch[1]) : 0;
        const y = offMatch ? parseInt(offMatch[2]) : 0;
        const cx = extMatch ? parseInt(extMatch[1]) : 0;
        const cy = extMatch ? parseInt(extMatch[2]) : 0;
        
        items.push({ name, x, y, cx, cy });
    }

    console.log(`Total shapes found in new slide1.xml: ${items.length}`);

    // 排序
    items.sort((a, b) => (b.cx * b.cy) - (a.cx * a.cy));

    console.log("\n=== Top 10 largest shapes in new slides ===");
    items.slice(0, 10).forEach(i => {
        console.log(`${i.name}: off(${i.x}, ${i.y}) ext(${i.cx} x ${i.cy})`);
        const maxVal = 6858000 * 1.05; // 投影片安全上限
        if (i.cx > 12192000 * 1.05 || i.cy > 6858000 * 1.05) {
            console.warn(`  ⚠️ 警報：形狀 ${i.name} 尺寸越界！`);
        }
    });

} catch (err) {
    console.error("執行失敗:", err);
} finally {
    if (fs.existsSync(tempUnzipDir)) {
        fs.rmSync(tempUnzipDir, { recursive: true, force: true });
    }
}
