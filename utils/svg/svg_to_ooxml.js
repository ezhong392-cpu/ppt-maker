/**
 * SVG to OOXML (OpenXML) Native Vector Conversion Engine
 * 職責：編譯後處理 PPTX。把瀏覽器端算好的自訂幾何、漸層、線條樣式注入投影片 XML，修正段落屬性順序，
 * 並重組群組、物件名稱、連接線、母片與放映設定。路徑解析在 svg_to_pptx_engine.js 的瀏覽器端完成。
 */

const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const { escapeXml } = require('../pptx/package_parts');
const { applySlideMaster } = require('../pptx/slide_master');
const { applySlideShow, ensureMediaTimings } = require('../pptx/slide_show');
const { applySpecialObjects, extractSpTreeObjects } = require('../pptx/special_objects');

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

/** 物件的外框（EMU）。旋轉過的物件取旋轉後的範圍，群組中心才會落在看到的正中央。 */
function objectBounds(xml) {
    const xfrm = /<(?:a|p):xfrm\b([^>]*)>\s*<a:off x="(-?\d+)" y="(-?\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(xml);
    if (!xfrm) return null;
    const [x, y, w, h] = xfrm.slice(2).map(Number);
    const angle = Number(/\brot="(-?\d+)"/.exec(xfrm[1])?.[1] || 0) / 60000 * Math.PI / 180;
    const cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
    const halfW = (w * cos + h * sin) / 2, halfH = (w * sin + h * cos) / 2;
    const cx = x + w / 2, cy = y + h / 2;
    return [cx - halfW, cy - halfH, cx + halfW, cy + halfH];
}

/**
 * 把動畫指名的 <g> 包成一個 PowerPoint 群組，名稱用 SVG 的 id，動畫就能以整組為對象。
 * 群組內沿用投影片座標（chOff/chExt 與 off/ext 相同），成員不必改位置。
 */
function wrapMotionGroups(xml, motionGroups) {
    for (const [groupId, names] of motionGroups) {
        const members = extractSpTreeObjects(xml).map(item => item.xml)
            .filter(item => names.some(name => item.includes(`name="${name}"`)));
        const boxes = members.map(objectBounds).filter(Boolean);
        if (!boxes.length) throw new Error(`PPTX 缺少群組 ${groupId} 的物件。`);
        const left = Math.round(Math.min(...boxes.map(b => b[0]))), top = Math.round(Math.min(...boxes.map(b => b[1])));
        const width = Math.max(1, Math.round(Math.max(...boxes.map(b => b[2]))) - left);
        const height = Math.max(1, Math.round(Math.max(...boxes.map(b => b[3]))) - top);
        const id = Math.max(...Array.from(xml.matchAll(/<(?:p|p14):cNvPr id="(\d+)"/g), m => Number(m[1]))) + 1;
        const group = `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id}" name="${escapeXmlAttribute(groupId)}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
            `<p:grpSpPr><a:xfrm><a:off x="${left}" y="${top}"/><a:ext cx="${width}" cy="${height}"/>` +
            `<a:chOff x="${left}" y="${top}"/><a:chExt cx="${width}" cy="${height}"/></a:xfrm></p:grpSpPr>` +
            members.join('') + '</p:grpSp>';
        // 先移除後面的成員，最後才把第一個換成群組，免得在群組裡又找到同一段 XML
        for (const member of members.slice(1)) xml = xml.replace(member, '');
        xml = xml.replace(members[0], () => group);
    }
    return xml;
}

/**
 * 後處理方法：讀取最終的 PPTX 檔案，將預留的 placeholder Shape 替換為自訂幾何 XML。
 */
/**
 * 在圖形 <p:spPr> 的 <a:ln> 內套用描邊漸層、線頭 (cap) 與轉角 (join)
 * DrawingML 子元素順序：填色 → prstDash/custDash → 轉角 → headEnd → tailEnd
 */
function applyLineStyle(spXml, { strokeGradXml, lineCap, lineJoinXml, dashXml, lineEndsXml }) {
    if (!strokeGradXml && !lineCap && !lineJoinXml && !dashXml && !lineEndsXml) return spXml;
    return spXml.replace(/(<p:spPr>(?:(?!<\/p:spPr>)[\s\S])*?)<a:ln\b([^>]*)>([\s\S]*?)<\/a:ln>/, (match, before, attrs, inner) => {
        if (inner.includes('<a:noFill')) return match;
        if (strokeGradXml) {
            inner = inner.replace(/<a:solidFill>[\s\S]*?<\/a:solidFill>/, () => strokeGradXml);
        }
        if (dashXml) {
            // 虛線樣式緊接在線條填色之後（prstDash 與 custDash 二選一）
            inner = inner.replace(/<a:prstDash\b[^>]*\/>|<a:custDash>[\s\S]*?<\/a:custDash>/g, '');
            const fillEnd = inner.search(/<\/a:(?:solidFill|gradFill)>/);
            if (fillEnd >= 0) {
                const closeTag = inner.slice(fillEnd).match(/^<\/a:(?:solidFill|gradFill)>/)[0];
                const at = fillEnd + closeTag.length;
                inner = inner.slice(0, at) + dashXml + inner.slice(at);
            } else {
                inner = dashXml + inner;
            }
        }
        if (lineCap) {
            attrs = /\bcap="/.test(attrs) ? attrs.replace(/\bcap="[^"]*"/, `cap="${lineCap}"`) : `${attrs} cap="${lineCap}"`;
        }
        if (lineJoinXml) {
            inner = inner.replace(/<a:(?:round|bevel)\/>|<a:miter[^>]*\/>/g, '');
            const endIdx = inner.search(/<a:(?:headEnd|tailEnd|extLst)\b/);
            inner = endIdx >= 0 ? inner.slice(0, endIdx) + lineJoinXml + inner.slice(endIdx) : inner + lineJoinXml;
        }
        if (lineEndsXml) {
            // 箭頭在 <a:ln> 的最後（只能接 extLst）
            inner = inner.replace(/<a:(?:headEnd|tailEnd)\b[^>]*\/>/g, '');
            const extIdx = inner.search(/<a:extLst\b/);
            inner = extIdx >= 0 ? inner.slice(0, extIdx) + lineEndsXml + inner.slice(extIdx) : inner + lineEndsXml;
        }
        return `${before}<a:ln${attrs}>${inner}</a:ln>`;
    });
}

/**
 * pptxgenjs 會在同一段落的每個 run 前面都輸出 <a:pPr>（例如「營收 <tspan>32</tspan>%」），
 * 但 DrawingML 規定 <a:pPr> 只能出現一次且必須在段落最前面；保留第一個，移除 run 之後的重複項
 */
function dedupeParagraphProperties(xml) {
    return xml.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (match, inner) => {
        const first = inner.search(/<a:(?:r|br|fld)\b/);
        if (first < 0) return match;
        const rest = inner.slice(first);
        const cleaned = rest.replace(/<a:pPr\b[^>]*\/>|<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/g, '');
        return cleaned === rest ? match : `<a:p>${inner.slice(0, first)}${cleaned}</a:p>`;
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

/**
 * 把效果（陰影）放進形狀或圖片的 <p:spPr>：依 schema 順序排在 <a:ln> 之後，或 <a:scene3d>/<a:sp3d>/<a:extLst> 之前
 */
function applyEffect(xml, effectXml) {
    return xml.replace(/<p:spPr([^>]*)>([\s\S]*?)<\/p:spPr>/, (match, attrs, inner) => {
        let body = inner.replace(/<a:effectLst\/>|<a:effectLst>[\s\S]*?<\/a:effectLst>/g, '');
        const ln = /<a:ln\b[^>]*\/>|<a:ln\b[^>]*>[\s\S]*?<\/a:ln>/.exec(body);
        if (ln) {
            body = body.slice(0, ln.index + ln[0].length) + effectXml + body.slice(ln.index + ln[0].length);
        } else {
            const afterIdx = body.search(/<a:(?:scene3d|sp3d|extLst)\b/);
            body = afterIdx >= 0 ? body.slice(0, afterIdx) + effectXml + body.slice(afterIdx) : body + effectXml;
        }
        return `<p:spPr${attrs}>${body}</p:spPr>`;
    });
}

/**
 * 把標題文字框變成 PowerPoint 認得的標題（大綱、跳頁清單、自訂放映與螢幕報讀都讀它）。
 * 標題會繼承母片的標題樣式，所以沒寫明的段距、字元樣式與自動縮放都補上預設值，外觀才和一般文字框一樣。
 */
function markTitle(xml, objectName) {
    let found = false;
    const result = xml.replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?<\/p:sp>/g, shape => {
        if (found || !shape.includes(`name="${objectName}"`)) return shape;
        found = true;
        return shape
            .replace(/<p:cNvSpPr\b[^>]*?(?:\/>|>[\s\S]*?<\/p:cNvSpPr>)/, '<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>')
            .replace(/<p:nvPr>\s*<\/p:nvPr>|<p:nvPr\/>/, '<p:nvPr><p:ph type="title"/></p:nvPr>')
            .replace(/(<a:bodyPr\b[^>]*>)\s*(<\/a:bodyPr>)/, '$1<a:noAutofit/>$2')
            .replace(/(<a:pPr\b[^>]*[^>\/]>)(<a:lnSpc>[\s\S]*?<\/a:lnSpc>)?/g, (match, open, spacing) => open +
                (spacing || '<a:lnSpc><a:spcPct val="100000"/></a:lnSpc>') +
                '<a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft>')
            .replace(/<a:rPr\b([^>]*?)(\/?)>/g, (match, attrs, end) => '<a:rPr' + attrs + Object
                .entries({ b: 0, i: 0, u: 'none', strike: 'noStrike', cap: 'none', spc: 0, baseline: 0 })
                .filter(([name]) => !new RegExp(`\\s${name}=`).test(attrs))
                .map(([name, value]) => ` ${name}="${value}"`).join('') + end + '>');
    });
    if (!found) throw new Error(`PPTX 缺少標題文字框：${objectName}`);
    return result;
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
    const unplaced = new Set(Object.keys(replacements)); // 還沒找到佔位物件的圖形
    let slideModifiedTotal = false;

    for (const slideFile of slideFiles) {
        let xmlContent = await zip.file(slideFile).async('string');
        let slideModified = false;

        const dedupedXml = dedupeParagraphProperties(xmlContent);
        if (dedupedXml !== xmlContent) {
            xmlContent = dedupedXml;
            slideModified = true;
        }
        
        // 1. 替換自訂幾何與文字漸層
        for (const [objectName, replacementData] of Object.entries(replacements)) {
            // 物件名稱含群組 id，PptxGenJS 寫檔時會跳脫 & < > " '，要用同樣的寫法才找得到
            const placeholderName = escapeXml(objectName);
            if (xmlContent.includes(`name="${placeholderName}"`)) {
                unplaced.delete(objectName);
                const escapedName = placeholderName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');

                // 圖片：裁切外形換掉 <p:pic> 的矩形，陰影加進 spPr
                if (replacementData && typeof replacementData === 'object' && (replacementData.picGeomXml || replacementData.picEffectOnly)) {
                    const picRegex = new RegExp(`<p:pic>(?:(?!</?p:pic>)[\\s\\S])*?name="${escapedName}"(?:(?!</?p:pic>)[\\s\\S])*?</p:pic>`, 'g');
                    xmlContent = xmlContent.replace(picRegex, picXml => {
                        let updated = replacementData.picGeomXml
                            ? picXml.replace(/<a:prstGeom[\s\S]*?<\/a:prstGeom>|<a:prstGeom[^>]*?\/>/, replacementData.picGeomXml)
                            : picXml;
                        if (replacementData.effectXml) updated = applyEffect(updated, replacementData.effectXml);
                        if (updated !== picXml) { slideModified = true; replacedCount++; }
                        return updated;
                    });
                    continue;
                }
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
                                  if (replacementData.effectXml) updatedSpXml = applyEffect(updatedSpXml, replacementData.effectXml);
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
            if (objects.titleObject) xmlContent = markTitle(xmlContent, objects.titleObject);
            if (objects.motionGroups?.size) xmlContent = wrapMotionGroups(xmlContent, objects.motionGroups);
            xmlContent = applyObjectNamesAndConnections(xmlContent, objects);
            slideModified = true;
        }

        if (slideModified) {
            zip.file(slideFile, xmlContent);
            slideModifiedTotal = true;
        }
    }

    if (unplaced.size) {
        // 沒換到的圖形會以暫時的方塊留在簡報裡，寧可停下來
        throw new Error(`PPTX 缺少 ${unplaced.size} 個圖形的佔位物件：${[...unplaced].slice(0, 3).join('、')}`);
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
    applyEffect,
    applyLineStyle,
    dedupeParagraphProperties,
    postProcessPptx
};
