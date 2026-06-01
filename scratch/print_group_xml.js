const fs = require('fs');

const xml = fs.readFileSync("d:/project/ppt/ppt-master/outputs/slide1.xml", 'utf8');

const grpRegex = /<p:grpSp>[\s\S]*?<\/p:grpSp>/g;
let match;
let count = 0;
while ((match = grpRegex.exec(xml)) !== null) {
    count++;
    fs.writeFileSync(`d:/project/ppt/ppt-master/outputs/group_${count}.xml`, match[0], 'utf8');
    console.log(`group_${count}.xml written.`);
}
