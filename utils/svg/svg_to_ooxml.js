/**
 * SVG to OOXML (OpenXML) Native Vector Conversion Engine
 * 職責：解析 SVG 向量路徑，並以後處理方式將其注入 PPTX 投影片 XML 中，實現 100% 精準無失真的原生 PowerPoint 幾何形狀與群組。
 */

const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const { arcToCubicCurves } = require('./svg_path_utils');
const { applySlideMaster } = require('../pptx/slide_master');
const { applySlideShow, ensureMediaTimings } = require('../pptx/slide_show');
const { applySpecialObjects } = require('../pptx/special_objects');

/**
 * 將 SVG path `d` 屬性字串 Token 化並解析為絕對座標指令陣列
 */
function parseSvgPath(dStr) {
    if (!dStr) return [];
    
    const tokenReg = /([a-df-z])|(-?\d*\.?\d+(?:[eE][+-]?\d+)?)/gi;
    const tokens = [];
    let match;
    while ((match = tokenReg.exec(dStr)) !== null) {
        if (match[1]) {
            tokens.push({ type: 'cmd', value: match[1] });
        } else if (match[2]) {
            tokens.push({ type: 'num', value: parseFloat(match[2]) });
        }
    }

    const commands = [];
    let i = 0;
    let currCmd = '';
    
    let cx = 0, cy = 0;
    let startX = 0, startY = 0; 
    let lastControlX = 0, lastControlY = 0; 

    while (i < tokens.length) {
        let tok = tokens[i];
        if (tok.type === 'cmd') {
            currCmd = tok.value;
            i++;
        } else {
            if (currCmd === 'M') currCmd = 'L';
            if (currCmd === 'm') currCmd = 'l';
        }

        const upperCmd = currCmd.toUpperCase();
        
        if (upperCmd === 'Z') {
            commands.push({ code: 'Z' });
            cx = startX;
            cy = startY;
            lastControlX = cx;
            lastControlY = cy;
            continue;
        }

        if (upperCmd === 'M' || upperCmd === 'L') {
            if (i + 1 >= tokens.length) break;
            let x = tokens[i++].value;
            let y = tokens[i++].value;
            
            if (currCmd === 'm' || currCmd === 'l') {
                x += cx;
                y += cy;
            }
            
            if (upperCmd === 'M') {
                startX = x;
                startY = y;
            }

            commands.push({ code: upperCmd, x, y });
            cx = x;
            cy = y;
            lastControlX = cx;
            lastControlY = cy;
        } 
        else if (upperCmd === 'T') {
            if (i + 1 >= tokens.length) break;
            let x = tokens[i++].value;
            let y = tokens[i++].value;
            
            if (currCmd === 't') {
                x += cx;
                y += cy;
            }
            
            // Calculate reflected control point
            let x1 = cx;
            let y1 = cy;
            if (commands.length > 0) {
                const prev = commands[commands.length - 1];
                if (prev.code === 'Q') {
                    x1 = cx * 2 - lastControlX;
                    y1 = cy * 2 - lastControlY;
                }
            }
            
            commands.push({ code: 'Q', x1, y1, x, y });
            lastControlX = x1;
            lastControlY = y1;
            cx = x;
            cy = y;
        }
        else if (upperCmd === 'H') {
            if (i >= tokens.length) break;
            let x = tokens[i++].value;
            if (currCmd === 'h') x += cx;
            
            commands.push({ code: 'L', x, y: cy });
            cx = x;
            lastControlX = cx;
            lastControlY = cy;
        } 
        else if (upperCmd === 'V') {
            if (i >= tokens.length) break;
            let y = tokens[i++].value;
            if (currCmd === 'v') y += cy;
            
            commands.push({ code: 'L', x: cx, y });
            cy = y;
            lastControlX = cx;
            lastControlY = cy;
        } 
        else if (upperCmd === 'C') {
            if (i + 5 >= tokens.length) break;
            let x1 = tokens[i++].value;
            let y1 = tokens[i++].value;
            let x2 = tokens[i++].value;
            let y2 = tokens[i++].value;
            let x  = tokens[i++].value;
            let y  = tokens[i++].value;
            
            if (currCmd === 'c') {
                x1 += cx; y1 += cy;
                x2 += cx; y2 += cy;
                x  += cx; y  += cy;
            }
            
            commands.push({ code: 'C', x1, y1, x2, y2, x, y });
            lastControlX = x2;
            lastControlY = y2;
            cx = x;
            cy = y;
        } 
        else if (upperCmd === 'S') {
            if (i + 3 >= tokens.length) break;
            let x2 = tokens[i++].value;
            let y2 = tokens[i++].value;
            let x  = tokens[i++].value;
            let y  = tokens[i++].value;
            
            if (currCmd === 's') {
                x2 += cx; y2 += cy;
                x  += cx; y  += cy;
            }

            let x1 = cx;
            let y1 = cy;
            if (commands.length > 0) {
                const prev = commands[commands.length - 1];
                if (prev.code === 'C') {
                    x1 = cx * 2 - lastControlX;
                    y1 = cy * 2 - lastControlY;
                }
            }
            
            commands.push({ code: 'C', x1, y1, x2, y2, x, y });
            lastControlX = x2;
            lastControlY = y2;
            cx = x;
            cy = y;
        } 
        else if (upperCmd === 'Q') {
            if (i + 3 >= tokens.length) break;
            let x1 = tokens[i++].value;
            let y1 = tokens[i++].value;
            let x  = tokens[i++].value;
            let y  = tokens[i++].value;
            
            if (currCmd === 'q') {
                x1 += cx; y1 += cy;
                x  += cx; y  += cy;
            }
            
            commands.push({ code: 'Q', x1, y1, x, y });
            lastControlX = x1;
            lastControlY = y1;
            cx = x;
            cy = y;
        }
        else if (upperCmd === 'A') {
            if (i + 6 >= tokens.length) break;
            const rx = tokens[i++].value;
            const ry = tokens[i++].value;
            const angle = tokens[i++].value;
            const largeArcFlag = tokens[i++].value;
            const sweepFlag = tokens[i++].value;
            let x = tokens[i++].value;
            let y = tokens[i++].value;

            if (currCmd === 'a') {
                x += cx;
                y += cy;
            }

            const curves = arcToCubicCurves(cx, cy, rx, ry, angle, largeArcFlag, sweepFlag, x, y);
            curves.forEach(c => {
                commands.push(c);
                if (c.code === 'C') {
                    lastControlX = c.x2;
                    lastControlY = c.y2;
                }
            });

            cx = x;
            cy = y;
        }
        else {
            i++;
        }
    }

    return commands;
}

/**
 * 將解析後的絕對指令轉換為 OOXML 的 `<a:path>` 內部 XML 字串
 */
function commandsToOoxmlPath(commands, viewBox) {
    let xml = '';
    const toInt = (val) => Math.round(val);

    commands.forEach(cmd => {
        switch (cmd.code) {
            case 'M':
                xml += `<a:moveTo><a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/></a:moveTo>`;
                break;
            case 'L':
                xml += `<a:lnTo><a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/></a:lnTo>`;
                break;
            case 'C':
                xml += `<a:cubicBezTo>` +
                       `<a:pt x="${toInt(cmd.x1)}" y="${toInt(cmd.y1)}"/>` +
                       `<a:pt x="${toInt(cmd.x2)}" y="${toInt(cmd.y2)}"/>` +
                       `<a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/>` +
                       `</a:cubicBezTo>`;
                break;
            case 'Q':
                xml += `<a:quadBezTo>` +
                       `<a:pt x="${toInt(cmd.x1)}" y="${toInt(cmd.y1)}"/>` +
                       `<a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/>` +
                       `</a:quadBezTo>`;
                break;
            case 'Z':
                xml += `<a:close/>`;
                break;
        }
    });
    
    return xml;
}

/**
 * 將單一的 path 的路徑轉為局部自訂幾何（custGeom）XML 格式
 */
function convertPathToLocalCustGeom(d, localBBox) {
    if (!d) return '';
    const cmds = parseSvgPath(d);
    
    const originX = localBBox ? localBBox.x : 0;
    const originY = localBBox ? localBBox.y : 0;
    const w = localBBox ? Math.max(1, Math.round(localBBox.w)) : 1000;
    const h = localBBox ? Math.max(1, Math.round(localBBox.h)) : 1000;

    const localCmds = cmds.map(cmd => {
        const newCmd = { ...cmd };
        if (newCmd.x !== undefined) newCmd.x -= originX;
        if (newCmd.y !== undefined) newCmd.y -= originY;
        if (newCmd.x1 !== undefined) newCmd.x1 -= originX;
        if (newCmd.y1 !== undefined) newCmd.y1 -= originY;
        if (newCmd.x2 !== undefined) newCmd.x2 -= originX;
        if (newCmd.y2 !== undefined) newCmd.y2 -= originY;
        return newCmd;
    });

    const ooxmlCmds = commandsToOoxmlPath(localCmds, { w, h });
    if (!ooxmlCmds) return '';

    return `<a:custGeom>` +
           `<a:avLst/>` +
           `<a:gdLst/>` +
           `<a:ahLst/>` +
           `<a:cxLst/>` +
           `<a:rect l="0" t="0" r="${w}" b="${h}"/>` +
           `<a:pathLst>` +
           `<a:path w="${w}" h="${h}" fill="norm">${ooxmlCmds}</a:path>` +
           `</a:pathLst>` +
           `</a:custGeom>`;
}

/**
 * 重組 XML 將帶有相同群組標記的 shapes 重構為 <p:grpSp> 群組
 */
function groupShapesInXml(xmlContent, startGroupId = 10000) {
    const spRegex = /<p:sp>([\s\S]*?)<\/p:sp>/g;
    let match;
    const groups = {};
    let maxId = 0;

    // 先找出最大的 id 確保群組 id 不會衝突
    const idRegex = /id="(\d+)"/g;
    let idMatch;
    while ((idMatch = idRegex.exec(xmlContent)) !== null) {
        const idVal = parseInt(idMatch[1]);
        if (idVal > maxId) maxId = idVal;
    }
    let nextId = Math.max(startGroupId, maxId + 1);

    spRegex.lastIndex = 0;
    
    const allSpMatches = [];
    while ((match = spRegex.exec(xmlContent)) !== null) {
        const fullXml = match[0];
        const innerXml = match[1];
        
        const nameMatch = innerXml.match(/name="([^"]+)"/);
        const name = nameMatch ? nameMatch[1] : '';
        
        const offMatch = innerXml.match(/<a:off\s+x="(-?\d+)"\s+y="(-?\d+)"/);
        const extMatch = innerXml.match(/<a:ext\s+cx="(-?\d+)"\s+cy="(-?\d+)"/);
        
        let x = 0, y = 0, cx = 0, cy = 0;
        if (offMatch && extMatch) {
            x = parseInt(offMatch[1]);
            y = parseInt(offMatch[2]);
            cx = parseInt(extMatch[1]);
            cy = parseInt(extMatch[2]);
        }
        
        allSpMatches.push({
            xml: fullXml,
            name: name,
            x, y, cx, cy
        });
    }

    allSpMatches.forEach(item => {
        const grpMatch = item.name.match(/^GRP_(.+?)_MEMBER_/);
        if (grpMatch) {
            const grpId = grpMatch[1];
            if (!groups[grpId]) {
                groups[grpId] = [];
            }
            groups[grpId].push(item);
        }
    });

    let newXml = xmlContent;

    for (const [grpId, members] of Object.entries(groups)) {
        if (members.length < 2) continue; // 小於兩個成員不構成群組

        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;

        members.forEach(m => {
            if (m.x < minX) minX = m.x;
            if (m.y < minY) minY = m.y;
            if (m.x + m.cx > maxX) maxX = m.x + m.cx;
            if (m.y + m.cy > maxY) maxY = m.y + m.cy;
        });

        const grpW = maxX - minX;
        const grpH = maxY - minY;

        // 1. 將所有成員的 XML 在 newXml 中替換為唯一預留字串，防範重複匹配誤刪
        members.forEach((m, idx) => {
            const placeholder = `<!-- TEMP_GRP_${grpId}_MEMBER_${idx}_PLACEHOLDER -->`;
            newXml = newXml.replace(m.xml, placeholder);
        });

        // 子形狀座標平移（從全局 EMU 轉為群組局部座標）
        function offsetShapeXml(shapeXml, dx, dy) {
            return shapeXml.replace(
                /<a:off\s+x="(-?\d+)"\s+y="(-?\d+)"/g,
                (_, x, y) => `<a:off x="${parseInt(x) - dx}" y="${parseInt(y) - dy}"`
            );
        }

        // 2. 連接子 shapes 的 XML（使用成員原本的 XML 內容，並將座標平移）
        const offsettedChildShapesXml = members
            .map(m => offsetShapeXml(m.xml, minX, minY))
            .join('');
        const groupIdVal = nextId++;
        
        const grpXml = `<p:grpSp>` +
            `<p:nvGrpSpPr>` +
            `<p:cNvPr id="${groupIdVal}" name="Group_${grpId}"/>` +
            `<p:cNvGrpSpPr/>` +
            `<p:nvPr/>` +
            `</p:nvGrpSpPr>` +
            `<p:grpSpPr>` +
            `<a:xfrm>` +
            `<a:off x="${minX}" y="${minY}"/>` +
            `<a:ext cx="${grpW}" cy="${grpH}"/>` +
            `<a:chOff x="0" y="0"/>` +
            `<a:chExt cx="${grpW}" cy="${grpH}"/>` +
            `</a:xfrm>` +
            `</p:grpSpPr>` +
            offsettedChildShapesXml +
            `</p:grpSp>`;

        // 3. 把第一個成員的預留字串替換為完整的群組 grpXml，其餘成員的預留字串替換為空字串以清除原本群組外的 Shape
        newXml = newXml.replace(`<!-- TEMP_GRP_${grpId}_MEMBER_0_PLACEHOLDER -->`, grpXml);
        for (let i = 1; i < members.length; i++) {
            newXml = newXml.replace(`<!-- TEMP_GRP_${grpId}_MEMBER_${i}_PLACEHOLDER -->`, '');
        }
    }

    return newXml;
}

/**
 * 後處理方法：讀取最終的 PPTX 檔案，將預留的 placeholder Shape 替換為自訂幾何 XML。
 */
/**
 * 在圖形 <p:spPr> 的 <a:ln> 內套用描邊漸層、線頭 (cap) 與轉角 (join)
 * DrawingML 子元素順序：填色 → prstDash → 轉角 → headEnd/tailEnd
 */
function applyLineStyle(spXml, { strokeGradXml, lineCap, lineJoinXml }) {
    if (!strokeGradXml && !lineCap && !lineJoinXml) return spXml;
    return spXml.replace(/(<p:spPr>(?:(?!<\/p:spPr>)[\s\S])*?)<a:ln\b([^>]*)>([\s\S]*?)<\/a:ln>/, (match, before, attrs, inner) => {
        if (inner.includes('<a:noFill')) return match;
        if (strokeGradXml) {
            inner = inner.replace(/<a:solidFill>[\s\S]*?<\/a:solidFill>/, () => strokeGradXml);
        }
        if (lineCap) {
            attrs = /\bcap="/.test(attrs) ? attrs.replace(/\bcap="[^"]*"/, `cap="${lineCap}"`) : `${attrs} cap="${lineCap}"`;
        }
        if (lineJoinXml) {
            inner = inner.replace(/<a:(?:round|bevel)\/>|<a:miter[^>]*\/>/g, '');
            const endIdx = inner.search(/<a:(?:headEnd|tailEnd)\b/);
            inner = endIdx >= 0 ? inner.slice(0, endIdx) + lineJoinXml + inner.slice(endIdx) : inner + lineJoinXml;
        }
        return `${before}<a:ln${attrs}>${inner}</a:ln>`;
    });
}

function escapeXmlAttribute(value) {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&apos;')
        .replace(/\r/g, '&#13;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;');
}

function applyObjectNamesAndConnections(xml, { objectNames, connections, specialObjects = [] }) {
    const specialPlaceholders = new Set(specialObjects.map(item => item.placeholderName));
    const propsPattern = /(<p:cNvPr id="(\d+)" name=")([^"]*)(")/g;
    const shapeIds = new Map();
    const connectorNames = new Map(connections.map(connection => [connection.objectName, connection]));
    let maxShapeId = 0;
    for (const [, , id, name] of xml.matchAll(propsPattern)) {
        shapeIds.set(name, id);
        maxShapeId = Math.max(maxShapeId, Number(id));
    }

    // PptxGenJS 用頁碼推算表格 ID，可能與同頁形狀或圖表 ID 重複。
    xml = xml.replace(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g, frame => {
        if (!frame.includes('<a:tbl>')) return frame;
        return frame.replace(/<p:cNvPr id="\d+" name="([^"]*)"/, (match, name) =>
            objectNames.has(name) ? `<p:cNvPr id="${++maxShapeId}" name="${name}"` : match
        );
    });

    if (connections.length) {
        xml = xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => {
            const name = /<p:cNvPr [^>]* name="([^"]*)"/.exec(shape)?.[1];
            const connection = connectorNames.get(name);
            if (!connection) return shape;
            const startId = shapeIds.get(connection.start.objectName);
            const endId = shapeIds.get(connection.end.objectName);
            const properties = shape.match(/<p:cNvPr\b[^>]*\/>|<p:cNvPr\b[^>]*>[\s\S]*?<\/p:cNvPr>/)?.[0];
            const shapeProperties = shape.match(/<p:spPr>[\s\S]*?<\/p:spPr>/)?.[0];
            if (!startId || !endId || !properties || !shapeProperties) {
                throw new Error(`無法在 PPTX 中建立連接線：${objectNames.get(name) || name}`);
            }
            connectorNames.delete(name);
            const lineProperties = applyLineStyle(shapeProperties, connection)
                .replace('prst="line"', 'prst="straightConnector1"');
            return '<p:cxnSp><p:nvCxnSpPr>' + properties + '<p:cNvCxnSpPr>' +
                `<a:stCxn id="${startId}" idx="${connection.start.index}"/>` +
                `<a:endCxn id="${endId}" idx="${connection.end.index}"/>` +
                '</p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr>' + lineProperties + '</p:cxnSp>';
        });
        if (connectorNames.size) throw new Error('PPTX 缺少連接線佔位物件。');
    }

    const names = new Map([...objectNames]
        .filter(([name]) => !specialPlaceholders.has(name))
        .map(([name, sourceId]) => [escapeXmlAttribute(name), escapeXmlAttribute(sourceId)]));
    return xml.replace(propsPattern, (match, prefix, id, name, suffix) =>
        names.has(name) ? prefix + names.get(name) + suffix : match
    );
}

async function postProcessPptx(pptxPath, replacements, slideObjects = new Map(), master = null, show = null) {
    if (!fs.existsSync(pptxPath)) {
        throw new Error(`PPTX file not found: ${pptxPath}`);
    }

    console.log(`📦 [OOXML Engine] 開始後處理 PPTX 檔案: ${path.basename(pptxPath)}`);
    const data = fs.readFileSync(pptxPath);
    
    const zip = await JSZip.loadAsync(data);
    const slideFiles = Object.keys(zip.files).filter(name => name.startsWith('ppt/slides/slide') && name.endsWith('.xml'));
    let replacedCount = 0;
    let slideModifiedTotal = false;

    for (const slideFile of slideFiles) {
        let xmlContent = await zip.file(slideFile).async('string');
        let slideModified = false;
        
        // 1. 替換自訂幾何與文字漸層
        for (const [placeholderName, replacementData] of Object.entries(replacements)) {
            if (xmlContent.includes(placeholderName)) {
                const escapedName = placeholderName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
                const spRegex = new RegExp(`(<p:sp>(?:(?!</?p:sp>)[\\s\\S])*?name="${escapedName}"(?:(?!</?p:sp>)[\\s\\S])*?</p:sp>)`, 'g');
                
                const custGeomXml = typeof replacementData === 'object' && replacementData ? replacementData.custGeomXml : replacementData;
                const gradFillXml = typeof replacementData === 'object' && replacementData ? (replacementData.gradFillXml || '') : '';

                xmlContent = xmlContent.replace(spRegex, (fullSpXml) => {
                      let updatedSpXml = fullSpXml;
                      if (placeholderName.startsWith('TEXT_GRAD_')) {
                          const solidFillRegex = /<a:solidFill[\s\S]*?<\/a:solidFill>|<a:solidFill[^>]*?\/>/g;
                          if (solidFillRegex.test(updatedSpXml)) {
                              slideModified = true;
                              replacedCount++;
                              updatedSpXml = updatedSpXml.replace(solidFillRegex, custGeomXml);
                          }
                      } else {
                          const prstGeomRegex = /<a:prstGeom[\s\S]*?<\/a:prstGeom>|<a:prstGeom[^>]*?\/>/g;
                          if (prstGeomRegex.test(updatedSpXml)) {
                              slideModified = true;
                              replacedCount++;
                              
                              // 1. 替換幾何形狀
                              updatedSpXml = updatedSpXml.replace(prstGeomRegex, custGeomXml);

                              // 2. 若有漸層填色，嚴格依照 XSD 順序替換填色標籤（幾何之後、線條之前）
                              // 只動緊接在幾何後面的形狀填色；<a:ln> 裡描邊的 solidFill 不能碰，
                              // 否則「漸層填色＋實色描邊」會變成漸層描邊、形狀沒有填色
                              if (gradFillXml) {
                                  // 幾何可能是 custGeom，也可能是原生 ellipse（prstGeom）
                                  const shapeFillRegex = /(<\/a:(?:custGeom|prstGeom)>)(?:<a:(solidFill|noFill)\b[^>]*\/>|<a:(solidFill|noFill)\b[^>]*>[\s\S]*?<\/a:\3>)?/;
                                  updatedSpXml = updatedSpXml.replace(shapeFillRegex, (m, geomEnd) => `${geomEnd}${gradFillXml}`);
                              }

                              // 3. 描邊：漸層、線頭與轉角（pptxgenjs 無法直接輸出）
                              if (typeof replacementData === 'object' && replacementData) {
                                  updatedSpXml = applyLineStyle(updatedSpXml, replacementData);
                              }
                          }
                      }
                      return updatedSpXml;
                });
            }
        }

        // 1.5 處理放射狀漸層替換 (_RADIALGRAD_)
        if (xmlContent.includes('_RADIALGRAD_')) {
            const radialSpRegex = /<p:sp>(?:(?!<\/p:sp>)[\s\S])*?name="[^"]*?_RADIALGRAD_[^"]*?"[\s\S]*?<\/p:sp>/g;
            xmlContent = xmlContent.replace(radialSpRegex, (spXml) => {
                // 將 spXml 中的 <a:lin .../> 替換成 <a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>
                if (spXml.includes('<a:lin') || spXml.includes('<a:gradFill')) {
                    let newSpXml = spXml;
                    // 如果原本是 a:lin 則移除，並加上 path="circle" 徑向漸層標記
                    newSpXml = newSpXml.replace(/<a:lin\s+[^>]*?\/>/g, '');
                    newSpXml = newSpXml.replace(/(<a:gradFill[^>]*>)([\s\S]*?)(<\/a:gradFill>)/g, (match, openTag, innerContent, closeTag) => {
                        slideModified = true;
                        replacedCount++;
                        // 確保內部不含有 <a:lin>，然後補上 <a:path> 結構
                        let newInner = innerContent.replace(/<a:lin\s+[^>]*?\/>/g, '');
                        if (!newInner.includes('<a:path')) {
                            newInner += `<a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>`;
                        }
                        return openTag + newInner + closeTag;
                    });
                    return newSpXml;
                }
                return spXml;
            });
        }

        // 2. 替換群組 XML 結構
        if (xmlContent.includes('GRP_')) {
            console.log(`   📦 檢測到群組標記，正在重組 XML 群組結構...`);
            const groupedXml = groupShapesInXml(xmlContent);
            if (groupedXml !== xmlContent) {
                xmlContent = groupedXml;
                slideModified = true;
                console.log(`   ✅ 群組結構重組成功！`);
            }
        }

        const objects = slideObjects.get(slideFile);
        if (objects) {
            xmlContent = applyObjectNamesAndConnections(xmlContent, objects);
            slideModified = true;
        }

        if (slideModified) {
            zip.file(slideFile, xmlContent);
            slideModifiedTotal = true;
        }
    }

    const mediaMetaBySlide = await applySpecialObjects(zip, slideObjects);
    if (mediaMetaBySlide.size || [...slideObjects.values()].some(obj => obj.specialObjects?.length)) {
        slideModifiedTotal = true;
    }
    if (master) {
        await applySlideMaster(zip, master);
        slideModifiedTotal = true;
    }
    if (show) {
        await applySlideShow(zip, show, mediaMetaBySlide);
        slideModifiedTotal = true;
    } else if (mediaMetaBySlide.size) {
        await ensureMediaTimings(zip, mediaMetaBySlide);
        slideModifiedTotal = true;
    }
    if (slideModifiedTotal) {
        const updatedBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
        fs.writeFileSync(pptxPath, updatedBuffer);
        console.log(`🎉 [OOXML Engine] 後處理完成，重新打包簡報！共替換 ${replacedCount} 個自訂幾何。`);
    } else {
        console.log(`⚠️  [OOXML Engine] 後處理完成，但未做任何修改。`);
    }
}

module.exports = {
    parseSvgPath,
    commandsToOoxmlPath,
    convertPathToLocalCustGeom,
    postProcessPptx
};
