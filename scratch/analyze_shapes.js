const fs = require('fs');

const xml = fs.readFileSync("d:/project/ppt/ppt-master/outputs/slide1.xml", 'utf8');

// 列出所有形狀的座標（包含群組內部的子形狀）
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

console.log(`Total shapes found: ${items.length}`);

// 找最大的 cx/cy（最大形狀）
items.sort((a, b) => (b.cx * b.cy) - (a.cx * a.cy));

console.log("\n=== Top 10 largest shapes by area ===");
items.slice(0, 10).forEach(i => {
    console.log(`${i.name}: off(${i.x}, ${i.y}) ext(${i.cx} x ${i.cy})`);
});

// 找出所有群組的座標
const grpSpRegex = /<p:grpSp>([\s\S]*?)<\/p:grpSp>/g;
let grpCount = 0;
while ((match = grpSpRegex.exec(xml)) !== null) {
    grpCount++;
    const inner = match[1];
    const nameMatch = inner.match(/name="([^"]+)"/);
    const offMatch = inner.match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
    const extMatch = inner.match(/<a:ext cx="(-?\d+)" cy="(-?\d+)"/);
    const chOffMatch = inner.match(/<a:chOff x="(-?\d+)" y="(-?\d+)"/);
    const chExtMatch = inner.match(/<a:chExt cx="(-?\d+)" cy="(-?\d+)"/);
    
    console.log(`\n=== Group #${grpCount}: ${nameMatch ? nameMatch[1] : 'unknown'} ===`);
    if (offMatch) console.log(`  Group off: x=${offMatch[1]} y=${offMatch[2]}`);
    if (extMatch) console.log(`  Group ext: cx=${extMatch[1]} cy=${extMatch[2]}`);
    if (chOffMatch) console.log(`  chOff: x=${chOffMatch[1]} y=${chOffMatch[2]}`);
    if (chExtMatch) console.log(`  chExt: cx=${chExtMatch[1]} cy=${chExtMatch[2]}`);
    
    // 計算群組外部範圍（EMU）
    if (offMatch && extMatch) {
        const gx = parseInt(offMatch[1]);
        const gy = parseInt(offMatch[2]);
        const gcx = parseInt(extMatch[1]);
        const gcy = parseInt(extMatch[2]);
        
        const gx2 = gx + gcx;
        const gy2 = gy + gcy;
        
        console.log(`  Bottom-right corner: (${gx2}, ${gy2})`);
        // 轉換為 inches (914400 EMU = 1 inch)
        console.log(`  In inches: x=${(gx/914400).toFixed(2)}" y=${(gy/914400).toFixed(2)}" w=${(gcx/914400).toFixed(2)}" h=${(gcy/914400).toFixed(2)}"`);
        console.log(`  In px (192dpi): x=${(gx/914400*192).toFixed(0)} y=${(gy/914400*192).toFixed(0)} w=${(gcx/914400*192).toFixed(0)} h=${(gcy/914400*192).toFixed(0)}`);
    }
}
