const fs = require('fs');

const xml = fs.readFileSync("d:/project/ppt/ppt-master/outputs/slide1.xml", 'utf8');

// 找出所有 <a:off> 座標，找出超出投影片範圍的
// 投影片尺寸: 12192000 EMU (寬) x 6858000 EMU (高)
const SLIDE_W = 12192000;
const SLIDE_H = 6858000;

const offRegex = /<a:off x="(-?\d+)" y="(-?\d+)"\/>/g;
const extRegex = /<a:ext cx="(-?\d+)" cy="(-?\d+)"\/>/g;

let match;
let issues = [];

// 讀取所有 p:sp 並提取座標
const spRegex = /<p:sp>([\s\S]*?)<\/p:sp>/g;
while ((match = spRegex.exec(xml)) !== null) {
    const inner = match[1];
    const nameMatch = inner.match(/name="([^"]+)"/);
    const offMatch = inner.match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
    const extMatch = inner.match(/<a:ext cx="(-?\d+)" cy="(-?\d+)"/);
    
    if (offMatch && extMatch) {
        const x = parseInt(offMatch[1]);
        const y = parseInt(offMatch[2]);
        const cx = parseInt(extMatch[1]);
        const cy = parseInt(extMatch[2]);
        
        const x2 = x + cx;
        const y2 = y + cy;
        
        if (x < -100000 || y < -100000 || x2 > SLIDE_W * 2 || y2 > SLIDE_H * 2 || x > SLIDE_W * 2 || y > SLIDE_H * 2) {
            issues.push({
                name: nameMatch ? nameMatch[1] : 'unknown',
                x, y, cx, cy,
                x2, y2
            });
        }
    }
}

console.log(`=== Shapes with out-of-bounds coordinates (${issues.length} found) ===`);
issues.forEach(i => {
    console.log(`Name: ${i.name}`);
    console.log(`  off x=${i.x} y=${i.y}, ext cx=${i.cx} cy=${i.cy}`);
    console.log(`  bottom-right: x2=${i.x2} y2=${i.y2}`);
    console.log(`  Slide max: W=${SLIDE_W} H=${SLIDE_H}`);
    console.log();
});
