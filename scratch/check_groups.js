const fs = require('fs');

const xml = fs.readFileSync("d:/project/ppt/ppt-master/outputs/slide1.xml", 'utf8');

// 檢查是否所有 <p:sp> 都正常閉合，並且 <p:grpSp> 結構正確
console.log("=== Checking p:grpSp ===");
const grpRegex = /<p:grpSp>([\s\S]*?)<\/p:grpSp>/g;
let match;
let grpCount = 0;
while ((match = grpRegex.exec(xml)) !== null) {
    grpCount++;
    console.log(`\n--- Group #${grpCount} ---`);
    const inner = match[1];
    // 輸出群組屬性
    const nvGrpMatch = inner.match(/<p:nvGrpSpPr>[\s\S]*?<\/p:nvGrpSpPr>/);
    if (nvGrpMatch) console.log("nvGrpSpPr:", nvGrpMatch[0].replace(/\s+/g, ' '));
    const grpSpPrMatch = inner.match(/<p:grpSpPr>[\s\S]*?<\/p:grpSpPr>/);
    if (grpSpPrMatch) console.log("grpSpPr:", grpSpPrMatch[0].replace(/\s+/g, ' '));
    
    // 計算群組內的 shapes
    const shapeMatches = inner.match(/<p:sp>/g);
    console.log(`Contains ${shapeMatches ? shapeMatches.length : 0} shapes.`);
}

console.log(`\nTotal Groups Found: ${grpCount}`);

// 檢查所有 custGeom 屬性是否有 NaN 或異常值
console.log("\n=== Checking custGeom for NaN or empty values ===");
const custGeoms = xml.match(/<a:custGeom>[\s\S]*?<\/a:custGeom>/g) || [];
let invalidCount = 0;
custGeoms.forEach((cg, idx) => {
    if (cg.includes("NaN") || cg.includes("undefined") || cg.includes("null")) {
        console.log(`Invalid custGeom #${idx}:`, cg);
        invalidCount++;
    }
});
console.log(`Total Invalid custGeoms: ${invalidCount}`);

// 檢查整個 XML 檔案的標籤配對
const tags = [];
const tagRegex = /<\/?(p:[a-zA-Z0-9]+|a:[a-zA-Z0-9]+)(?:\s[^>]*?)?>/g;
let tagMatch;
let tagMismatch = false;
// 簡化版的配對檢查只看 p: 和 a: 標籤
while ((tagMatch = tagRegex.exec(xml)) !== null) {
    const fullTag = tagMatch[0];
    const tagName = tagMatch[1];
    const isClose = fullTag.startsWith('</');
    const isSelfClose = fullTag.endsWith('/>');
    
    if (isSelfClose) continue;
    
    if (isClose) {
        const last = tags.pop();
        if (last !== tagName) {
            console.log(`Tag Mismatch! Expected </${last}> but got ${fullTag}`);
            tagMismatch = true;
            break;
        }
    } else {
        tags.push(tagName);
    }
}
if (!tagMismatch) {
    console.log("Basic XML tag nesting is correct!");
}
