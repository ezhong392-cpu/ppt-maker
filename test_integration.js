const fs = require('fs');
const path = require('path');
const Engine = require('./engine');

async function main() {
    console.log('🚀 開始進行 Skill 整合 Native Vector Pipeline 測試...');

    const projectPath = 'D:\\project\\ppt';
    const svgPath = 'C:\\Users\\emilyzhong\\Documents\\AI開發加速平台\\圖示\\麥味登_AI智慧行銷案例圖.svg';
    
    if (!fs.existsSync(svgPath)) {
        console.error(`❌ 找不到測試 SVG 檔案：${svgPath}`);
        process.exit(1);
    }

    // 建立臨時的 render_manifest.json
    const manifest = {
        generatedBy: 'Test Runner',
        version: '3.0',
        slides: [
            {
                slideIdx: 0,
                slideName: '麥味登 AI 智慧行銷案例圖',
                elements: [
                    {
                        id: 'mwd_case_study',
                        renderAs: 'PROGRAMMATIC_VECTOR',
                        ooxml: {
                            path: svgPath,
                            x_px: 0,
                            y_px: 0,
                            w_px: 1920,
                            h_px: 1080
                        }
                    }
                ]
            }
        ]
    };

    const tempManifestPath = path.join(projectPath, 'temp_manifest.json');
    fs.writeFileSync(tempManifestPath, JSON.stringify(manifest, null, 2), 'utf8');
    console.log(`📝 已寫入測試清單至 ${tempManifestPath}`);

    const engine = Engine;
    await engine.init(projectPath);
    
    // 覆寫輸出路徑為測試目錄，方便對齊
    engine.outputPath = 'D:\\project\\ppt\\test\\ppt\\outputs';
    if (!fs.existsSync(engine.outputPath)) {
        fs.mkdirSync(engine.outputPath, { recursive: true });
    }

    try {
        console.log('🏗️  執行 compileManifest...');
        const finalPptx = await engine.compileManifest(tempManifestPath, 'test_integration_result.pptx');
        console.log(`✅ 編譯成功！輸出路徑：${finalPptx}`);

        // 使用 PowerShell 匯出投影片圖片
        console.log('🧪 啟動 PowerPoint COM 元件匯出圖片進行驗證...');
        const { execSync } = require('child_process');
        const psCommand = `
$ppt = New-Object -ComObject PowerPoint.Application
try {
    $pres = $ppt.Presentations.Open('${finalPptx}', 1, 1, 0)
    $pres.Slides.Item(1).Export('D:\\project\\ppt\\test\\ppt\\outputs\\test_integration_result.png', 'PNG')
    $pres.Close()
    Write-Host "EXPORT_SUCCESS"
} catch {
    Write-Error $_
} finally {
    $ppt.Quit()
}
`;
        const encodedCommand = Buffer.from(psCommand, 'utf16le').toString('base64');
        const psResult = execSync(`powershell -NoProfile -EncodedCommand ${encodedCommand}`).toString();
        
        console.log(`PS 輸出: ${psResult}`);

        if (psResult.includes('EXPORT_SUCCESS')) {
            const pngPath = 'D:\\project\\ppt\\test\\ppt\\outputs\\test_integration_result.png';
            const artifactsDir = 'C:\\Users\\emilyzhong\\.gemini\\antigravity\\brain\\f49176a5-f2d3-4fcb-ab27-d03c4f404625\\artifacts';
            const destPng = path.join(artifactsDir, 'test_integration_result.png');
            
            if (fs.existsSync(pngPath)) {
                fs.copyFileSync(pngPath, destPng);
                console.log(`🎉 圖片已成功產出並複製至 Artifacts：${destPng}`);
            }
        } else {
            console.error('❌ PowerPoint 匯出失敗，可能投影片檔案毀損或 COM 元件出錯。');
        }

    } catch (err) {
        console.error('❌ 執行過程中發生錯誤：', err);
    } finally {
        // 清理臨時 manifest
        if (fs.existsSync(tempManifestPath)) {
            fs.unlinkSync(tempManifestPath);
        }
    }
}

main();
