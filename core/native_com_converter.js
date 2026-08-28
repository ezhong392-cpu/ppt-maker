/**
 * Native PowerPoint COM Converter
 * 職責：直接調用系統 PowerPoint 原生向量解譯引擎，將 SVG 設計稿無損轉換為原生 PPTX 圖形與文字。
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

class NativeComConverter {
    /**
     * 編譯一組 SVG 檔案為原生 PPTX 簡報
     * @param {string[]} svgPaths - 按順序排列的 SVG 檔案完整路徑陣列
     * @param {string} outputPptx - 輸出的 PPTX 完整路徑
     * @param {string} auditDir - 輸出的審查 PNG 圖片目錄
     * @returns {object} { success: boolean, outputPptx: string, screenshots: string[] }
     */
    static convert(svgPaths, outputPptx, auditDir) {
        if (!svgPaths || svgPaths.length === 0) {
            throw new Error('[NativeComConverter] 沒有可供轉換的 SVG 檔案。');
        }

        const validSvgPaths = svgPaths.filter(p => fs.existsSync(p));
        if (validSvgPaths.length === 0) {
            throw new Error('[NativeComConverter] 找不到任何有效的 SVG 檔案。');
        }

        // 確保輸出目錄存在
        const outDir = path.dirname(outputPptx);
        if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
        if (auditDir && !fs.existsSync(auditDir)) fs.mkdirSync(auditDir, { recursive: true });

        const svgListJson = JSON.stringify(validSvgPaths.map(p => p.replace(/\\/g, '/')));
        const cleanOutPptx = outputPptx.replace(/\\/g, '/');
        const cleanAuditDir = auditDir ? auditDir.replace(/\\/g, '/') : '';

        // 生成高強健性的 PowerShell 自動化腳本
        const psScript = `
$ErrorActionPreference = "Stop"
$svgList = ConvertFrom-Json '${svgListJson}'
$outPptx = '${cleanOutPptx}'
$auditDir = '${cleanAuditDir}'

$ppt = New-Object -ComObject PowerPoint.Application
$msoFalse = 0
$msoTrue = -1

try {
    $pres = $ppt.Presentations.Add($msoFalse)
    $pres.PageSetup.SlideSize = 7 # 16:9 寬螢幕
    $slideW = $pres.PageSetup.SlideWidth
    $slideH = $pres.PageSetup.SlideHeight

    for ($idx = 0; $idx -lt $svgList.Count; $idx++) {
        $svgPath = $svgList[$idx]
        $slideIdx = $idx + 1
        $slide = $pres.Slides.Add($slideIdx, 12) # 12 = ppLayoutBlank

        # 插入全幅向量 SVG
        $shape = $slide.Shapes.AddPicture($svgPath, $msoFalse, $msoTrue, 0, 0, $slideW, $slideH)
        
        # 執行 Ungroup (等同 PowerPoint 介面的「轉換成圖形」)
        try {
            $shapeRange = $shape.Ungroup()
            
            # 微調文字框排版屬性，消除邊距
            for ($s = 1; $s -le $shapeRange.Count; $s++) {
                $sub = $shapeRange.Item($s)
                if ($sub.HasTextFrame -eq -1) {
                    $tf = $sub.TextFrame
                    $tf.MarginLeft = 0
                    $tf.MarginRight = 0
                    $tf.MarginTop = 0
                    $tf.MarginBottom = 0
                    $tf.WordWrap = 0
                }
            }
        } catch {
            Write-Warning "投影片 $slideIdx Ungroup 略過或失敗: $_"
        }

        # 匯出審查 PNG
        if ($auditDir -ne "") {
            $pngPath = Join-Path $auditDir ("slide_" + $slideIdx + ".png")
            if (Test-Path $pngPath) { Remove-Item $pngPath -Force }
            $slide.Export($pngPath, "PNG", 1920, 1080)
        }
    }

    if (Test-Path $outPptx) { Remove-Item $outPptx -Force }
    $pres.SaveAs($outPptx)
    $pres.Close()
    Write-Output "CONVERT_SUCCESS"
} catch {
    Write-Error $_
} finally {
    $ppt.Quit()
    [System.GC]::Collect()
    [System.GC]::WaitForPendingFinalizers()
}
`;

        const encodedCommand = Buffer.from(psScript, 'utf16le').toString('base64');
        console.log(`🚀 [NativeComConverter] 正在啟動 PowerPoint 官方向量引擎進行 100% 保真轉換...`);
        const result = execSync(`powershell -NoProfile -EncodedCommand ${encodedCommand}`, { encoding: 'utf8' });

        if (!result.includes('CONVERT_SUCCESS')) {
            throw new Error(`[NativeComConverter] 轉換失敗，PowerShell 輸出:\n${result}`);
        }

        console.log(`✅ [NativeComConverter] 原生向量轉譯完成: ${outputPptx}`);

        const screenshots = auditDir && fs.existsSync(auditDir)
            ? fs.readdirSync(auditDir).filter(f => f.endsWith('.png')).map(f => path.join(auditDir, f))
            : [];

        return {
            success: true,
            outputPptx,
            screenshots
        };
    }
}

module.exports = NativeComConverter;
