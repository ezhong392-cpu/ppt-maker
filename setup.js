const fs = require('fs');
const path = require('path');

const projectRoot = process.argv[2];
if (!projectRoot) {
  console.error('❌ 請提供專案根目錄路徑：node setup.js {ProjectRoot}');
  process.exit(1);
}

const dirs = [
  'templates',
  'scratch/template_dna',
  'scratch/blueprints',
  'scratch/content',
  'scratch/audit',
  'outputs/assets/designs',
  'outputs/assets/icons',
  'outputs/assets/screenshots',
  'outputs/assets/generated',
  'outputs/assets/working_copies',
  'outputs/audits',
  'outputs/temp',
  'user_images',
];

console.log(`\n⚙️ 開始初始化專案目錄結構於: ${projectRoot}`);

dirs.forEach(dir => {
  const fullPath = path.resolve(projectRoot, dir);
  try {
    if (!fs.existsSync(fullPath)) {
      fs.mkdirSync(fullPath, { recursive: true });
      console.log(`✅ 已建立：${fullPath}`);
    } else {
      console.log(`ℹ️ 已存在：${fullPath}`);
    }
  } catch (err) {
    console.error(`❌ 建立目錄失敗 ${fullPath}:`, err.message);
  }
});

console.log(`\n🎉 專案目錄結構初始化完成！\n`);
