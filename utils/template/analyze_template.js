const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const JSZip = require('jszip');
const xml2js = require('xml2js');

// 載入分類器
const { classifySlideRole } = require('./template_slide_classifier');
const { classifyPicture } = require('./template_image_classifier');

// 輔助函式：將 XML 字串轉為 JSON 物件，並去除 namespace 前綴
function parseXml(xmlString) {
    return new Promise((resolve, reject) => {
        xml2js.parseString(xmlString, { tagNameProcessors: [xml2js.processors.stripPrefix] }, (err, result) => {
            if (err) reject(err);
            else resolve(result);
        });
    });
}

// 輔助函式：萃取 XML 節點中的色彩資訊（Hex / Scheme 主題 / System 色彩）
function getXmlColor(parent) {
    if (!parent) return null;
    
    const srgbClr = parent.srgbClr && parent.srgbClr[0];
    if (srgbClr && srgbClr.$ && srgbClr.$.val) {
        return { type: 'hex', val: '#' + srgbClr.$.val.toUpperCase() };
    }
    
    const schemeClr = parent.schemeClr && parent.schemeClr[0];
    if (schemeClr && schemeClr.$ && schemeClr.$.val) {
        let colorData = { type: 'scheme', val: schemeClr.$.val };
        // 讀取 schemeClr 底下的色彩微調屬性 (lumMod, lumOff, alpha)
        if (schemeClr.lumMod && schemeClr.lumMod[0] && schemeClr.lumMod[0].$) {
            colorData.lumMod = parseInt(schemeClr.lumMod[0].$.val) / 100000;
        }
        if (schemeClr.lumOff && schemeClr.lumOff[0] && schemeClr.lumOff[0].$) {
            colorData.lumOff = parseInt(schemeClr.lumOff[0].$.val) / 100000;
        }
        if (schemeClr.alpha && schemeClr.alpha[0] && schemeClr.alpha[0].$) {
            colorData.alpha = parseInt(schemeClr.alpha[0].$.val) / 100000;
        }
        return colorData;
    }
    
    const sysClr = parent.sysClr && parent.sysClr[0];
    if (sysClr && sysClr.$) {
        const val = sysClr.$.lastClr || (sysClr.$.val === 'windowText' ? '000000' : 'FFFFFF');
        return { type: 'sys', val: '#' + val.toUpperCase() };
    }
    
    return null;
}

// 輔助函式：取得 XML 節點的透明度 (Alpha)
function getXmlAlpha(parent) {
    if (!parent) return 1.0;
    
    const colorNode = (parent.srgbClr && parent.srgbClr[0]) || (parent.schemeClr && parent.schemeClr[0]) || (parent.sysClr && parent.sysClr[0]);
    if (colorNode && colorNode.alpha && colorNode.alpha[0] && colorNode.alpha[0].$) {
        const val = parseInt(colorNode.alpha[0].$.val);
        return parseFloat((val / 100000).toFixed(2));
    }
    return 1.0;
}

// 遞迴解析圖形樹中的所有形狀
function extractShapes(container, slideWidth, slideHeight, slideRelsMap) {
    let shapes = [];
    if (!container) return shapes;
    
    function processShape(node, typeStr, defaultName) {
        try {
            const nvPrNode = node.nvSpPr || node.nvPicPr || node.nvGrpSpPr || node.nvGraphicFramePr;
            const cNvPr = nvPrNode && nvPrNode[0] && nvPrNode[0].cNvPr && nvPrNode[0].cNvPr[0];
            if (!cNvPr) return;
            
            const id = cNvPr.$ && cNvPr.$.id;
            const name = cNvPr.$ && cNvPr.$.name || defaultName;
            
            const nvPr = nvPrNode[0].nvPr && nvPrNode[0].nvPr[0];
            const ph = nvPr && nvPr.ph && nvPr.ph[0];
            const is_placeholder = !!ph;
            const placeholder_type = is_placeholder ? ((ph.$ && ph.$.type) || 'OBJECT').toUpperCase() : undefined;
            
            const spPr = node.spPr && node.spPr[0] || node.grpSpPr && node.grpSpPr[0];
            if (!spPr) return;
            
            const xfrm = spPr.xfrm && spPr.xfrm[0];
            if (!xfrm) return;
            
            const off = xfrm.off && xfrm.off[0] && xfrm.off[0].$;
            const ext = xfrm.ext && xfrm.ext[0] && xfrm.ext[0].$;
            if (!off || !ext) return;
            
            const x = parseInt(off.x);
            const y = parseInt(off.y);
            const cx = parseInt(ext.cx);
            const cy = parseInt(ext.cy);
            
            const rotAttr = xfrm.$ && xfrm.$.rot;
            const rotation = rotAttr ? (parseInt(rotAttr) / 60000) : 0;
            
            const has_text = !!(node.txBody);
            
            // 1. 解析幾何形狀類型 (geom_type)
            let geom_type = 'rect'; // 預設矩形
            const prstGeom = spPr.prstGeom && spPr.prstGeom[0];
            if (prstGeom && prstGeom.$ && prstGeom.$.val) {
                geom_type = prstGeom.$.val;
            } else if (spPr.custGeom && spPr.custGeom[0]) {
                geom_type = 'custom';
            }
            
            // 2. 解析填滿樣式 (fill)
            let fill = null;
            let image_media_path = null;
            if (spPr.solidFill && spPr.solidFill[0]) {
                fill = {
                    type: 'solid',
                    color: getXmlColor(spPr.solidFill[0]),
                    alpha: getXmlAlpha(spPr.solidFill[0])
                };
            } else if (spPr.gradFill && spPr.gradFill[0]) {
                fill = { type: 'gradient' };
            } else if (spPr.blipFill && spPr.blipFill[0]) {
                fill = { type: 'picture' };
                if (spPr.blipFill[0].blip && spPr.blipFill[0].blip[0]) {
                    const blipNode = spPr.blipFill[0].blip[0];
                    const image_rel_id = blipNode.$ && (blipNode.$.embed || blipNode.$['r:embed']);
                    if (image_rel_id && slideRelsMap && slideRelsMap[image_rel_id]) {
                        const target = slideRelsMap[image_rel_id];
                        image_media_path = target.replace('../', 'ppt/');
                    }
                }
            } else if (spPr.noFill && spPr.noFill[0]) {
                fill = { type: 'none' };
            }
            
            // 3. 解析邊框樣式 (border)
            let border = null;
            const ln = spPr.ln && spPr.ln[0];
            if (ln) {
                const wEmu = ln.$ && ln.$.w ? parseInt(ln.$.w) : 0;
                const widthPt = wEmu > 0 ? parseFloat((wEmu / 12700).toFixed(2)) : 0;
                const dash = ln.prstDash && ln.prstDash[0] && ln.prstDash[0].$ && ln.prstDash[0].$.val || 'solid';
                
                let borderClr = null;
                if (ln.solidFill && ln.solidFill[0]) {
                    borderClr = getXmlColor(ln.solidFill[0]);
                }
                
                border = {
                    width: widthPt,
                    dash: dash,
                    color: borderClr
                };
            }
            
            // 4. 解析特效 (effects)
            let effects = null;
            const effectLst = spPr.effectLst && spPr.effectLst[0];
            if (effectLst) {
                effects = {};
                if (effectLst.outerShdw && effectLst.outerShdw[0]) {
                    const os = effectLst.outerShdw[0];
                    effects.shadow = {
                        type: 'outer',
                        blurRad: os.$ && os.$.blurRad ? parseFloat((parseInt(os.$.blurRad) / 12700).toFixed(2)) : 0,
                        dist: os.$ && os.$.dist ? parseFloat((parseInt(os.$.dist) / 12700).toFixed(2)) : 0,
                        dir: os.$ && os.$.dir ? parseInt(os.$.dir) / 60000 : 0,
                        color: getXmlColor(os)
                    };
                }
                if (effectLst.glow && effectLst.glow[0]) {
                    const gl = effectLst.glow[0];
                    effects.glow = {
                        rad: gl.$ && gl.$.rad ? parseFloat((parseInt(gl.$.rad) / 12700).toFixed(2)) : 0,
                        color: getXmlColor(gl)
                    };
                }
            }
            
            // 5. 解析文字詳細排版與段落 (text_style, text_runs)
            let text_style = null;
            let text_runs = [];
            if (has_text && node.txBody && node.txBody[0]) {
                const txBody = node.txBody[0];
                const bodyPr = txBody.bodyPr && txBody.bodyPr[0];
                const anchor = bodyPr && bodyPr.$ && bodyPr.$.anchor || 't'; // t = top, ctr = center, b = bottom
                
                text_style = {
                    anchor: anchor,
                    margins: {
                        left: bodyPr && bodyPr.$ && bodyPr.$.lIns ? parseFloat((parseInt(bodyPr.$.lIns) / 12700).toFixed(2)) : 0,
                        top: bodyPr && bodyPr.$ && bodyPr.$.tIns ? parseFloat((parseInt(bodyPr.$.tIns) / 12700).toFixed(2)) : 0,
                        right: bodyPr && bodyPr.$ && bodyPr.$.rIns ? parseFloat((parseInt(bodyPr.$.rIns) / 12700).toFixed(2)) : 0,
                        bottom: bodyPr && bodyPr.$ && bodyPr.$.bIns ? parseFloat((parseInt(bodyPr.$.bIns) / 12700).toFixed(2)) : 0
                    }
                };
                
                const pList = txBody.p || [];
                pList.forEach(p => {
                    const pPr = p.pPr && p.pPr[0];
                    const align = pPr && pPr.$ && pPr.$.algn || 'l'; // l = left, ctr = center, r = right, just = justified
                    
                    const rList = p.r || [];
                    rList.forEach(r => {
                        const rPr = r.rPr && r.rPr[0];
                        const text = r.t && r.t[0] || '';
                        if (text.trim() === '') return;
                        
                        const szAttr = rPr && rPr.$ && rPr.$.sz;
                        const fontSize = szAttr ? parseFloat((parseInt(szAttr) / 100).toFixed(1)) : 18;
                        const bold = rPr && rPr.$ && (rPr.$.b === '1' || rPr.$.b === 'true') ? true : false;
                        const italic = rPr && rPr.$ && (rPr.$.i === '1' || rPr.$.i === 'true') ? true : false;
                        const underline = rPr && rPr.$ && rPr.$.u && rPr.$.u !== 'none' ? true : false;
                        
                        let fontFace = '';
                        if (rPr && rPr.latin && rPr.latin[0] && rPr.latin[0].$) {
                            fontFace = rPr.latin[0].$.typeface;
                        }
                        
                        let color = null;
                        if (rPr && rPr.solidFill && rPr.solidFill[0]) {
                            color = getXmlColor(rPr.solidFill[0]);
                        }
                        
                        text_runs.push({
                            text,
                            fontSize,
                            bold,
                            italic,
                            underline,
                            fontFace,
                            color,
                            align
                        });
                    });
                });
            }
            
            const shape_data = {
                id: parseInt(id) || id,
                name: name,
                type: typeStr,
                geom_type: geom_type,
                is_placeholder: is_placeholder,
                left: x / slideWidth,
                top: y / slideHeight,
                width: cx / slideWidth,
                height: cy / slideHeight,
                rotation: rotation
            };
            
            if (is_placeholder) {
                shape_data.placeholder_type = placeholder_type;
            }
            if (has_text) {
                shape_data.has_text = true;
                shape_data.text_style = text_style;
                shape_data.text_runs = text_runs;
            }
            if (fill) {
                shape_data.fill = fill;
                if (fill.type === 'picture' && image_media_path) {
                    shape_data.fill.image_media_path = image_media_path;
                }
            }
            if (border) {
                shape_data.border = border;
            }
            if (effects) {
                shape_data.effects = effects;
            }
            
            shapes.push(shape_data);
        } catch (e) {
            // 忽略座標有問題的圖形
        }
    }
    
    // 解析一般圖形 (sp)
    if (container.sp) {
        container.sp.forEach(node => {
            const hasText = !!(node.txBody);
            const type = hasText ? "TEXT_BOX (17)" : "AUTO_SHAPE (1)";
            processShape(node, type, "Shape");
        });
    }
    // 解析圖片 (pic)
    if (container.pic) {
        container.pic.forEach(node => {
            processShape(node, "PICTURE (13)", "Picture");
        });
    }
    // 解析特殊元件如表格與圖表 (graphicFrame)
    if (container.graphicFrame) {
        container.graphicFrame.forEach(node => {
            processShape(node, "GRAPHIC_FRAME (15)", "GraphicFrame");
        });
    }
    // 遞迴解析群組圖形 (grpSp)
    if (container.grpSp) {
        container.grpSp.forEach(node => {
            processShape(node, "GROUP (6)", "Group");
            shapes = shapes.concat(extractShapes(node, slideWidth, slideHeight, slideRelsMap));
        });
    }
    
    return shapes;
}

// 提取主題色彩與字體設計
async function extractThemeArchetypes(zip) {
    const colors = {};
    const fonts = { major: 'Arial', minor: 'Arial' };
    
    const themePath = 'ppt/theme/theme1.xml';
    if (!zip.file(themePath)) return { colors, fonts };
    
    try {
        const themeXml = await zip.file(themePath).async('text');
        const themeObj = await parseXml(themeXml);
        
        const clrScheme = themeObj.theme && themeObj.theme.themeElements && themeObj.theme.themeElements[0] && themeObj.theme.themeElements[0].clrScheme && themeObj.theme.themeElements[0].clrScheme[0];
        if (clrScheme) {
            const schemeName = clrScheme.$ && clrScheme.$.name;
            colors.schemeName = schemeName;
            
            const colorKeys = ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
            colorKeys.forEach(key => {
                const node = clrScheme[key] && clrScheme[key][0];
                if (node) {
                    let hex = null;
                    if (node.srgbClr && node.srgbClr[0] && node.srgbClr[0].$) {
                        hex = node.srgbClr[0].$.val;
                    } else if (node.sysClr && node.sysClr[0] && node.sysClr[0].$) {
                        hex = node.sysClr[0].$.lastClr || (node.sysClr[0].$.val === 'windowText' ? '000000' : 'FFFFFF');
                    }
                    if (hex) {
                        colors[key] = '#' + hex.toUpperCase();
                    }
                }
            });
        }
        
        const fontScheme = themeObj.theme && themeObj.theme.themeElements && themeObj.theme.themeElements[0] && themeObj.theme.themeElements[0].fontScheme && themeObj.theme.themeElements[0].fontScheme[0];
        if (fontScheme) {
            const getLatinFont = (fontNode) => {
                const latin = fontNode && fontNode.latin && fontNode.latin[0];
                return latin && latin.$ && latin.$.typeface;
            };
            // 東亞字型：<a:ea> 為空時（Office 內建主題常見），改取繁體中文 script="Hant" 的字型
            const getEaFont = (fontNode) => {
                const ea = fontNode && fontNode.ea && fontNode.ea[0];
                const eaFace = ea && ea.$ && ea.$.typeface;
                if (eaFace) return eaFace;
                const hant = (fontNode && fontNode.font || []).find(f => f.$ && f.$.script === 'Hant');
                return (hant && hant.$.typeface) || '';
            };
            if (fontScheme.majorFont && fontScheme.majorFont[0]) {
                fonts.major = getLatinFont(fontScheme.majorFont[0]) || fonts.major;
                fonts.majorEa = getEaFont(fontScheme.majorFont[0]);
            }
            if (fontScheme.minorFont && fontScheme.minorFont[0]) {
                fonts.minor = getLatinFont(fontScheme.minorFont[0]) || fonts.minor;
                fonts.minorEa = getEaFont(fontScheme.minorFont[0]);
            }
        }
    } catch (e) {
        console.error(`[analyze_template] 解析 theme XML 失敗: ${e.message}`);
    }
    
    return { colors, fonts };
}

// 解析單個 PPTX 檔案
async function analyzePptx(file_path, scratchDir) {
    console.log(`[analyze_template] 正在解析簡報範本: ${path.basename(file_path)}`);
    try {
        const data = fs.readFileSync(file_path);
        const zip = await JSZip.loadAsync(data);
        
        // 確保提取圖片資料夾存在
        const extractedImagesDir = path.join(scratchDir, 'extracted_images');
        if (!fs.existsSync(extractedImagesDir)) {
            fs.mkdirSync(extractedImagesDir, { recursive: true });
        }
        
        // 1. 讀取簡報尺寸資訊
        const presXmlStr = await zip.file('ppt/presentation.xml').async('text');
        const presObj = await parseXml(presXmlStr);
        const sldSz = presObj.presentation && presObj.presentation.sldSz && presObj.presentation.sldSz[0] && presObj.presentation.sldSz[0].$;
        if (!sldSz) {
            throw new Error('無法在 presentation.xml 找到投影片尺寸屬性 sldSz');
        }
        
        const slideWidth = parseInt(sldSz.cx);
        const slideHeight = parseInt(sldSz.cy);
        const aspect_ratio = slideWidth / slideHeight;
        
        // 2. 獲取投影片關係對照表
        const relsXmlStr = await zip.file('ppt/_rels/presentation.xml.rels').async('text');
        const relsObj = await parseXml(relsXmlStr);
        const relMap = {};
        if (relsObj.Relationships && relsObj.Relationships.Relationship) {
            relsObj.Relationships.Relationship.forEach(rel => {
                const attr = rel.$;
                if (attr && attr.Id && attr.Target) {
                    relMap[attr.Id] = attr.Target;
                }
            });
        }
        
        // 3. 獲取投影片順序列表
        const sldIdLst = presObj.presentation && presObj.presentation.sldIdLst && presObj.presentation.sldIdLst[0] && presObj.presentation.sldIdLst[0].sldId;
        const slidePaths = [];
        if (sldIdLst) {
            sldIdLst.forEach(sldId => {
                const rId = sldId.$ && sldId.$['id'] || sldId.$ && sldId.$['r:id'];
                if (rId && relMap[rId]) {
                    let targetPath = relMap[rId];
                    if (!targetPath.startsWith('ppt/')) {
                        targetPath = 'ppt/' + targetPath;
                    }
                    slidePaths.push(targetPath);
                }
            });
        }
        
        // 如果無順序列表，降級 fallback
        if (slidePaths.length === 0) {
            Object.keys(zip.files).forEach(filename => {
                if (filename.startsWith('ppt/slides/slide') && filename.endsWith('.xml')) {
                    slidePaths.push(filename);
                }
            });
            slidePaths.sort((a, b) => {
                const na = parseInt(a.replace(/[^0-9]/g, '')) || 0;
                const nb = parseInt(b.replace(/[^0-9]/g, '')) || 0;
                return na - nb;
            });
        }
        
        // 4. 依序解析每一張投影片
        const slidesData = [];
        const imageDnaSlides = [];
        let totalImagesCount = 0;
        let totalAiRegeneratable = 0;
        let totalUserActionRequired = 0;
        const slidesWithImages = new Set();
        const roleDistribution = {};

        const totalSlides = slidePaths.length;
        
        for (let i = 0; i < totalSlides; i++) {
            const slidePath = slidePaths[i];
            const slideFile = zip.file(slidePath);
            if (!slideFile) continue;
            
            const slideXmlStr = await slideFile.async('text');
            const slideObj = await parseXml(slideXmlStr);
            
            // 讀取該 slide 的關係對照表
            const slideRelsPath = slidePath.replace('ppt/slides/', 'ppt/slides/_rels/') + '.rels';
            const slideRelsFile = zip.file(slideRelsPath);
            const slideRelsMap = {};
            if (slideRelsFile) {
                try {
                    const slideRelsXmlStr = await slideRelsFile.async('text');
                    const slideRelsObj = await parseXml(slideRelsXmlStr);
                    if (slideRelsObj.Relationships && slideRelsObj.Relationships.Relationship) {
                        slideRelsObj.Relationships.Relationship.forEach(rel => {
                            const attr = rel.$;
                            if (attr && attr.Id && attr.Target) {
                                slideRelsMap[attr.Id] = attr.Target;
                            }
                        });
                    }
                } catch (relErr) {
                    // 忽略關係解析失敗
                }
            }

            const cSld = slideObj.sld && slideObj.sld.cSld && slideObj.sld.cSld[0];
            const spTree = cSld && cSld.spTree && cSld.spTree[0];
            const shapes = extractShapes(spTree, slideWidth, slideHeight, slideRelsMap);
            
            // 語義角色判定
            const slideRole = classifySlideRole(shapes, i, totalSlides);
            roleDistribution[slideRole.type] = (roleDistribution[slideRole.type] || 0) + 1;

            const slideImages = [];

            // 處理圖片分類與提取
            for (const shape of shapes) {
                if (shape.type && shape.type.startsWith('PICTURE')) {
                    totalImagesCount++;
                    slidesWithImages.add(i);

                    let extractedImagePath = null;
                    // 提取嵌入圖片
                    if (shape.fill && shape.fill.type === 'picture' && shape.fill.image_media_path) {
                        const mediaFile = zip.file(shape.fill.image_media_path);
                        if (mediaFile) {
                            const imgExt = path.extname(shape.fill.image_media_path) || '.png';
                            const outImgName = `slide${i}_img${shape.id}${imgExt}`;
                            const outImgPath = path.join(extractedImagesDir, outImgName);
                            
                            const imgBuffer = await mediaFile.async('nodebuffer');
                            fs.writeFileSync(outImgPath, imgBuffer);
                            extractedImagePath = `template_dna/extracted_images/${outImgName}`;
                            
                            // 更新 shape 記錄
                            shape.fill.extracted_image_path = extractedImagePath;
                        }
                    }

                    // 圖片分類
                    const classification = classifyPicture(shape, slideRole.type);
                    if (classification.ai_regeneratable) {
                        totalAiRegeneratable++;
                    } else {
                        totalUserActionRequired++;
                    }

                    slideImages.push({
                        shape_id: shape.id,
                        name: shape.name,
                        host_slide_role: slideRole.type,
                        position_semantic: shape.left < 0.05 && shape.top < 0.05 && shape.width > 0.90 && shape.height > 0.90 ? 'SLIDE_BACKGROUND' : (shape.width > 0.35 && shape.height > 0.35 ? 'HERO_IMAGE' : 'CONTENT_IMAGE'),
                        area_ratio: parseFloat((shape.width * shape.height).toFixed(3)),
                        aspect_ratio: parseFloat((shape.width / shape.height).toFixed(2)) || 1.0,
                        extracted_image_path: extractedImagePath,
                        classification: {
                            type: classification.type,
                            confidence: classification.confidence,
                            reasoning: classification.reasoning
                        },
                        ai_regeneratable: classification.ai_regeneratable,
                        user_action_required: !classification.ai_regeneratable,
                        suggested_action: classification.suggested_action
                    });
                }
            }

            slidesData.push({
                slide_index: i,
                layout_name: "CustomTemplate",
                slide_role: slideRole,
                shapes: shapes
            });

            imageDnaSlides.push({
                slide_index: i,
                slide_role: slideRole,
                images: slideImages
            });
        }
        
        // 5. 萃取色彩/字型 DNA
        const themeArchetypes = await extractThemeArchetypes(zip);

        // 6. 組裝 Image DNA
        const imageDna = {
            summary: {
                total_slides: totalSlides,
                slide_role_distribution: roleDistribution,
                total_images: totalImagesCount,
                ai_regeneratable: totalAiRegeneratable,
                user_action_required: totalUserActionRequired,
                slides_with_images: Array.from(slidesWithImages).sort((a, b) => a - b)
            },
            slides: imageDnaSlides
        };
        
        return {
            filename: path.basename(file_path),
            dimensions: { w: slideWidth, h: slideHeight, ratio: aspect_ratio },
            slides: slidesData,
            archetypes: themeArchetypes,
            imageDna: imageDna
        };
    } catch (err) {
        console.error(`[analyze_template] 解析檔案 ${path.basename(file_path)} 失敗: ${err.message}`);
        console.error(err.stack);
        return null;
    }
}

/**
 * 分析 {projectRoot}/templates/*.pptx，把範本 DNA 寫到 {projectRoot}/template_dna/
 * 已分析過且未變更的範本會略過（以 SHA-256 判斷）
 * @returns {{ outDir: string, layoutDb: object[], aestheticArchetypes: object[] }}
 */
async function analyzeTemplates(projectRoot) {
    const templatesDir = path.join(projectRoot, 'templates');
    const scratchDir = path.join(projectRoot, 'template_dna');
    const extractedImagesDir = path.join(scratchDir, 'extracted_images');
    
    // 確保 templates 目錄存在，若不存在則建立
    if (!fs.existsSync(templatesDir)) {
        fs.mkdirSync(templatesDir, { recursive: true });
        console.log(`[analyze_template] 已建立範本輸入資料夾: ${templatesDir}`);
    }
    
    if (!fs.existsSync(scratchDir)) {
        fs.mkdirSync(scratchDir, { recursive: true });
    }
    
    const ingestedLogPath = path.join(scratchDir, 'ingested_log.json');
    const layoutDbPath = path.join(scratchDir, 'layout_db.json');
    const aestheticArchetypesPath = path.join(scratchDir, 'aesthetic_archetypes.json');
    const imageDnaPath = path.join(scratchDir, 'image_dna.json');
    
    // 讀取現有的 log 與資料庫，以支援增量更新與防重複
    let ingestedLog = {};
    if (fs.existsSync(ingestedLogPath)) {
        try { ingestedLog = JSON.parse(fs.readFileSync(ingestedLogPath, 'utf8')); } catch (e) {}
    }
    
    let layoutDb = [];
    if (fs.existsSync(layoutDbPath)) {
        try { layoutDb = JSON.parse(fs.readFileSync(layoutDbPath, 'utf8')); } catch (e) {}
    }
    
    let aestheticArchetypes = [];
    if (fs.existsSync(aestheticArchetypesPath)) {
        try { aestheticArchetypes = JSON.parse(fs.readFileSync(aestheticArchetypesPath, 'utf8')); } catch (e) {}
    }
    
    // 掃描 templates/*.pptx，並排除 Windows 系統暫存檔
    const files = fs.readdirSync(templatesDir).filter(f => f.endsWith('.pptx') && !f.startsWith('~$'));
    
    if (files.length === 0) {
        console.log(`ℹ️ [analyze_template] templates 資料夾中沒有發現任何 PPTX 範本檔案。`);
        return { outDir: scratchDir, layoutDb, aestheticArchetypes };
    }
    
    let updated = false;
    const currentFileHashes = {};
    
    for (const filename of files) {
        const filePath = path.join(templatesDir, filename);
        const fileBuffer = fs.readFileSync(filePath);
        const hash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
        currentFileHashes[filename] = hash;
        
        // 防衝突與去重檢查：如果 Hash 不同，或者 extracted_images/ 目錄空了，就強制重新提取
        const hasExtractedImages = fs.existsSync(extractedImagesDir) && fs.readdirSync(extractedImagesDir).length > 0;
        
        if (ingestedLog[filename] !== hash || !hasExtractedImages) {
            const result = await analyzePptx(filePath, scratchDir);
            if (result) {
                // 移除舊的資料記錄
                layoutDb = layoutDb.filter(item => item.filename !== filename);
                aestheticArchetypes = aestheticArchetypes.filter(item => item.filename !== filename);
                
                // 拆分儲存
                const { filename: fName, dimensions, slides, archetypes, imageDna } = result;
                layoutDb.push({ filename: fName, dimensions, slides });
                aestheticArchetypes.push({ filename: fName, archetypes });
                
                // 獨立輸出當前範本的 image_dna.json (供 GATE 0.5 AI 讀取)
                fs.writeFileSync(imageDnaPath, JSON.stringify(imageDna, null, 4), 'utf8');
                console.log(`💾 [analyze_template] 成功寫入圖片 DNA: ${imageDnaPath}`);
                
                ingestedLog[filename] = hash;
                updated = true;
                console.log(`✅ [analyze_template] 成功導入簡報 DNA: ${filename}`);
            }
        } else {
            console.log(`⏭️ [analyze_template] 檔案 ${filename} 無變更且圖片已提取，略過解析。`);
        }
    }
    
    // 清理已被刪除範本的殘留資料
    const originalLogFiles = Object.keys(ingestedLog);
    for (const f of originalLogFiles) {
        if (!currentFileHashes[f]) {
            console.log(`🗑️ [analyze_template] 檢測到已移除的範本，清理資料庫紀錄: ${f}`);
            layoutDb = layoutDb.filter(item => item.filename !== f);
            aestheticArchetypes = aestheticArchetypes.filter(item => item.filename !== f);
            delete ingestedLog[f];
            
            // 如果對應範本被刪，也清理 image_dna.json 與 extracted_images
            if (fs.existsSync(imageDnaPath)) fs.unlinkSync(imageDnaPath);
            if (fs.existsSync(extractedImagesDir)) {
                fs.readdirSync(extractedImagesDir).forEach(img => {
                    fs.unlinkSync(path.join(extractedImagesDir, img));
                });
            }
            updated = true;
        }
    }
    
    // 若有更新，將結果寫回專案內 template_dna 目錄下
    if (updated) {
        fs.writeFileSync(ingestedLogPath, JSON.stringify(ingestedLog, null, 4), 'utf8');
        fs.writeFileSync(layoutDbPath, JSON.stringify(layoutDb, null, 4), 'utf8');
        fs.writeFileSync(aestheticArchetypesPath, JSON.stringify(aestheticArchetypes, null, 4), 'utf8');
        console.log(`💾 [analyze_template] 成功寫入並更新簡報 DNA 資料庫。`);
    } else {
        console.log(`ℹ️ [analyze_template] 所有範本皆無變更，無須寫入。`);
    }
    return { outDir: scratchDir, layoutDb, aestheticArchetypes };
}

if (require.main === module) {
    analyzeTemplates(process.argv[2] || process.cwd()).catch(err => {
        console.error(`❌ [analyze_template] 執行失敗:`, err);
        process.exit(1);
    });
}

module.exports = { analyzeTemplates };
