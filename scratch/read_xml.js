const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');

async function main() {
    const pptxPath = "d:/project/ppt/ppt-master/outputs/presentation.pptx";
    if (!fs.existsSync(pptxPath)) {
        console.error("File not found");
        return;
    }
    const data = fs.readFileSync(pptxPath);
    const zip = await JSZip.loadAsync(data);
    const slideXml = await zip.file("ppt/slides/slide1.xml").async("string");
    
    // 尋找 custGeom 的片段，列印出來檢查
    const match = slideXml.match(/<a:custGeom>[\s\S]*?<\/a:custGeom>/);
    if (match) {
        console.log("=== Found custGeom ===");
        console.log(match[0].substring(0, 1000));
    } else {
        console.log("No custGeom found!");
    }
    
    // 存檔供詳細檢視
    fs.writeFileSync("d:/project/ppt/ppt-master/outputs/slide1.xml", slideXml, 'utf8');
    console.log("slide1.xml written to outputs/slide1.xml");
}

main().catch(console.error);
