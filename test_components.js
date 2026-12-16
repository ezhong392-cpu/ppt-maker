/**
 * 小元件轉換回歸測試：圓角、群組透明度、原生虛線、漸層鏈、路徑指令與文字樣式。
 * 每頁用獨一無二的顏色或文字標記元素，編譯後直接檢查輸出的 DrawingML。
 * 測試專案建立在系統暫存目錄，不會在 repo 內留下任何檔案。
 *
 * 使用方式: node test_components.js
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const zlib = require('zlib');
const JSZip = require('jszip');
const Engine = require('./core/Engine');
const { applyEffect, applyLineStyle } = require('./utils/svg/svg_to_ooxml');
const { chromium } = require('playwright');
const { imageSize } = require('image-size');
const { listUserImages } = require('./utils/media/user_image_resolver');
const { applyDefaultFont } = require('./utils/svg/default_font');

const SVG_HEAD = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1920" height="1080" viewBox="0 0 1920 1080">';

// 產生一張純色 RGB PNG（圖片擺放測試用，只需要正確的寬高）
function makePng(width, height) {
    const crcTable = Array.from({ length: 256 }, (_, n) => {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        return c >>> 0;
    });
    const crc32 = buf => (buf.reduce((c, b) => crcTable[(c ^ b) & 0xFF] ^ (c >>> 8), 0xFFFFFFFF) ^ 0xFFFFFFFF) >>> 0;
    const chunk = (type, data) => {
        const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
        const out = Buffer.alloc(body.length + 8);
        out.writeUInt32BE(data.length, 0);
        body.copy(out, 4);
        out.writeUInt32BE(crc32(body), body.length + 4);
        return out;
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // 8 bit
    ihdr[9] = 2; // RGB
    const raw = Buffer.alloc((width * 3 + 1) * height, 0x80);
    for (let y = 0; y < height; y++) raw[y * (width * 3 + 1)] = 0; // 每列的濾波類型
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
        chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))
    ]);
}
const WIDE_PNG = makePng(400, 200); // 2:1

// 手機直拍照片：像素是橫的 400x200（左紅右藍），EXIF 方向標記說顯示時順時針轉 90°（看起來是 200x400、上紅下藍）
async function makeSidewaysPhoto(browser) {
    const page = await browser.newPage();
    const dataUrl = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 400; canvas.height = 200;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FF0000'; ctx.fillRect(0, 0, 200, 200);
        ctx.fillStyle = '#0000FF'; ctx.fillRect(200, 0, 200, 200);
        return canvas.toDataURL('image/jpeg', 0.95);
    });
    await page.close();
    const jpeg = Buffer.from(dataUrl.split(',')[1], 'base64');
    // APP1 Exif：TIFF 檔頭（大端序）＋只有一筆 Orientation=6 的 IFD0
    const tiff = Buffer.alloc(26);
    tiff.write('MM', 0, 'ascii'); tiff.writeUInt16BE(42, 2); tiff.writeUInt32BE(8, 4);
    tiff.writeUInt16BE(1, 8);
    tiff.writeUInt16BE(0x0112, 10); tiff.writeUInt16BE(3, 12); tiff.writeUInt32BE(1, 14); tiff.writeUInt16BE(6, 18);
    tiff.writeUInt32BE(0, 22);
    const payload = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff]);
    const marker = Buffer.alloc(4);
    marker.writeUInt16BE(0xFFE1, 0); marker.writeUInt16BE(payload.length + 2, 2);
    return Buffer.concat([jpeg.subarray(0, 2), marker, payload, jpeg.subarray(2)]);
}

// 在瀏覽器裡讀圖片某一點的顏色（不帶 EXIF 的圖片，瀏覽器畫出來就是原始像素）
async function pixelAt(browser, buffer, points) {
    const page = await browser.newPage();
    const result = await page.evaluate(async ({ src, points }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        return points.map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3)));
    }, { src: `data:image/jpeg;base64,${buffer.toString('base64')}`, points });
    await page.close();
    return result;
}

const SLIDES = {
    // 第 1 頁：圓角、群組透明度、虛線
    slide_1: `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <rect x="100" y="100" width="360" height="60" rx="100" fill="#A10001"/>
  <rect x="100" y="200" width="300" height="120" ry="30" fill="#A10002"/>
  <rect x="100" y="400" width="300" height="300" rx="150" fill="#A10003"/>
  <g opacity="0.5"><g opacity="0.4"><rect x="600" y="100" width="100" height="100" fill="#A10004"/></g></g>
  <g opacity="0.3"><text x="600" y="300" font-size="40" fill="#A10005">GroupFadedText</text></g>
  <rect x="800" y="100" width="360" height="200" rx="20" fill="#A10006" stroke="#A10007" stroke-width="4" stroke-dasharray="12 8"/>
  <line x1="800" y1="400" x2="1300" y2="400" stroke="#A10008" stroke-width="8" stroke-dasharray="0 20" stroke-linecap="round"/>
  <circle cx="1500" cy="300" r="100" fill="none" stroke="#A10009" stroke-width="6" stroke-dasharray="40 20 10"/>
  <circle cx="300" cy="1000" r="50" fill="none" stroke="#A10012" stroke-width="10" stroke-dasharray="78.54 235.62" stroke-dashoffset="-78.54" transform="rotate(-90 300 1000)"/>
  <circle cx="500" cy="1000" r="50" fill="none" stroke="#A10013" stroke-width="10" pathLength="100" stroke-dasharray="25 100"/>
  <rect x="700" y="950" width="200" height="100" fill="none" stroke="#A10014" stroke-width="10" stroke-dasharray="60 30" stroke-dashoffset="45"/>
  <line x1="1000" y1="1000" x2="1300" y2="1000" stroke="#A10015" stroke-width="10" stroke-dasharray="20 40" stroke-dashoffset="30"/>
  <radialGradient id="ringGrad"><stop offset="0" stop-color="#A10016"/><stop offset="1" stop-color="#A10017"/></radialGradient>
  <circle cx="1450" cy="1000" r="50" fill="none" stroke="url(#ringGrad)" stroke-width="10" stroke-dasharray="78.54 235.62"/>
  <style>.cssPill { rx: 30px; } .cssFont { font-family: 'Noto Serif CJK TC', serif; }</style>
  <rect class="cssPill" x="100" y="800" width="400" height="60" fill="#A1000A"/>
  <ellipse cx="800" cy="850" rx="50" fill="#A1000B"/>
  <rect x="50%" y="95%" width="10%" height="2%" fill="#A1001B"/>
  <circle cx="90%" cy="5%" r="1%" fill="#A1001C"/>
  <text class="cssFont" x="1000" y="850" font-size="40" fill="#A1000C">ClassFont</text>
  <text x="1400" y="850" font-size="40" fill="#A1000D">DefaultFont</text>
  <style>.eyebrow { text-transform: uppercase; letter-spacing: 2px; } .title { text-transform: capitalize; }</style>
  <text class="eyebrow" x="1400" y="950" font-size="24" fill="#A10018">before <tspan fill="#A10019">after</tspan></text>
  <text class="title" x="1400" y="1000" font-size="24" fill="#A1001A">quarterly sales review</text>
  <defs>
    <symbol id="tick" viewBox="0 0 24 24"><path d="M6 12 L10 16 L18 8" fill="none" stroke="currentColor" stroke-width="2"/></symbol>
    <g id="dotIcon"><circle cx="0" cy="0" r="10"/></g>
  </defs>
  <use href="#tick" x="1600" y="700" width="48" height="48" color="#A1000E"/>
  <use href="#dotIcon" x="1700" y="720" fill="#A1000F"/>
  <use xlink:href="#dotIcon" x="1750" y="720" fill="#A10010"/>
  <symbol id="fullCanvas" viewBox="0 0 192 108"><rect x="10" y="100" width="10" height="5" fill="#A10011"/></symbol>
  <use href="#fullCanvas"/>
  <svg x="1800" y="900" width="48" height="48" viewBox="0 0 24 24" fill="#A1001D"><rect x="0" y="0" width="24" height="12"/></svg>
</svg>`,
    // 第 2 頁：漸層鏈、gradientTransform、userSpaceOnUse、停駐點不足
    slide_2: `${SVG_HEAD}
  <defs>
    <linearGradient id="base"><stop offset="0" stop-color="#B20001"/><stop offset="1" stop-color="#B20002"/></linearGradient>
    <linearGradient id="viaHref" href="#base" x1="0" y1="0" x2="0" y2="1"/>
    <linearGradient id="viaXlink" xlink:href="#base"/>
    <linearGradient id="rot" x1="0" y1="0" x2="1" y2="0" gradientTransform="rotate(90)"><stop offset="0" stop-color="#B20003"/><stop offset="1" stop-color="#B20004"/></linearGradient>
    <linearGradient id="user" gradientUnits="userSpaceOnUse" x1="100" y1="0" x2="1100" y2="0"><stop offset="0" stop-color="#B20005"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient>
    <linearGradient id="half" x1="0" y1="0" x2="0.5" y2="0"><stop offset="0" stop-color="#B20007"/><stop offset="1" stop-color="#B20008"/></linearGradient>
    <linearGradient id="single"><stop offset="0" stop-color="#B20009" stop-opacity="0.5"/></linearGradient>
    <linearGradient id="empty"/>
    <linearGradient id="turn"><stop offset="0" stop-color="#B2000B"/><stop offset="1" stop-color="#B2000C"/></linearGradient>
    <linearGradient id="flip"><stop offset="0" stop-color="#B2000D"/><stop offset="1" stop-color="#B2000E"/></linearGradient>
    <linearGradient id="userTurn" gradientUnits="userSpaceOnUse" x1="100" y1="0" x2="500" y2="0"><stop offset="0" stop-color="#B2000F"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient>
    <linearGradient id="diag"><stop offset="0" stop-color="#B20010"/><stop offset="1" stop-color="#B20011"/></linearGradient>
    <radialGradient id="figma" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(1400 750) rotate(90) scale(100 200)"><stop offset="0" stop-color="#B20012"/><stop offset="1" stop-color="#B20013"/></radialGradient>
    <radialGradient id="shrink" gradientTransform="scale(0.5)"><stop offset="0" stop-color="#B20014"/><stop offset="1" stop-color="#B20015"/></radialGradient>
  </defs>
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <rect x="100" y="100" width="400" height="100" fill="url(#viaHref)"/>
  <rect x="600" y="100" width="400" height="100" fill="url(#viaXlink)"/>
  <rect x="1100" y="100" width="400" height="100" fill="url(#rot)"/>
  <rect x="100" y="300" width="500" height="100" fill="url(#user)"/>
  <rect x="700" y="300" width="400" height="100" fill="url(#half)"/>
  <rect x="100" y="500" width="400" height="100" fill="url(#single)"/>
  <rect x="600" y="500" width="400" height="100" fill="url(#empty)" stroke="#B2000A" stroke-width="2"/>
  <rect x="1300" y="500" width="400" height="100" fill="url(#turn)" transform="rotate(90 1500 550)"/>
  <g transform="translate(1800 0) scale(-1 1)"><rect x="0" y="800" width="300" height="100" fill="url(#flip)"/></g>
  <rect x="100" y="700" width="400" height="100" fill="url(#userTurn)" transform="rotate(90 300 750)"/>
  <rect x="800" y="750" width="200" height="200" fill="url(#diag)" transform="rotate(45 900 850)"/>
  <rect x="1200" y="650" width="400" height="200" fill="url(#figma)"/>
  <rect x="1650" y="650" width="200" height="200" fill="url(#shrink)"/>
</svg>`,
    // 第 3 頁：路徑指令
    slide_3: `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <path d="M100 300a100 100 0 01200 0" fill="none" stroke="#C30001" stroke-width="8"/>
  <path d="M400 300 Q 450 150 500 300 T 600 300 T 700 300" fill="none" stroke="#C30002" stroke-width="8"/>
  <path d="M800 300 L 900 200 Z 5 5" fill="#C30003"/>
  <path d="M1000 600l50-50.5.5 50.5" fill="none" stroke="#C30004" stroke-width="6"/>
  <path d="M1200 300 A 50 50 0 0 1 1200 300 L 1300 300" fill="none" stroke="#C30005" stroke-width="6"/>
  <path d="M100 700 H 400 V 1000 H 100 Z M 175 775 H 325 V 925 H 175 Z" fill="#C30010" stroke="#000000" stroke-width="2"/>
  <path d="M500 700 H 800 V 1000 H 500 Z M 575 775 V 925 H 725 V 775 Z" fill="#C30011"/>
  <path d="M900 700 H 1100 V 900 H 900 Z M 1000 800 H 1200 V 1000 H 1000 Z" fill="#C30012"/>
  <path d="M1300 700 H 1600 V 1000 H 1300 Z M 1375 775 H 1525 V 925 H 1375 Z" fill="#C30013" fill-rule="evenodd"/>
  <path d="M1650 600 H 1700 V 700 H 1800 V 600 H 1850 V 750 H 1650 Z M 1660 650 H 1840 V 670 H 1660 Z" fill="#C30014"/>
  <path d="M1700 800 H 1740 V 1000 H 1700 Z M 1620 880 H 1820 V 920 H 1620 Z" fill="#C30015"/>
</svg>`,
    // 第 4 頁：文字
    slide_4: `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <text x="100" y="200" font-size="40" fill="#111111">Revenue <tspan font-size="120" font-weight="bold">32</tspan><tspan font-size="48">%</tspan></text>
  <text x="100" y="320" font-size="32" fill="#111111">
    <tspan x="100" dy="0">LineOne</tspan>
    <tspan x="100" dy="48">LineTwo</tspan>
    <tspan x="100" dy="48">LineThree</tspan>
  </text>
  <text x="0" y="0" font-size="36" fill="#111111" transform="translate(1000 600) rotate(-90)">RotatedLabel</text>
  <text x="1100" y="200" font-size="36" fill="#111111" letter-spacing="12">SpacedText</text>
  <text x="1100" y="300" font-size="36" fill="#111111" font-style="italic">ItalicText</text>
  <text x="1100" y="400" font-size="36" fill="#111111" text-decoration="underline">UnderlineText</text>
  <text x="1100" y="500" font-size="36" fill="#111111" font-weight="600">SemiboldText</text>
  <g transform="translate(100 700) scale(1.5)"><text x="0" y="40" font-size="40" fill="#111111">ScaledText</text></g>
  <text x="100" y="900" font-size="28" fill="none" stroke="#D40001" stroke-width="2">HollowText</text>
  <text x="1100" y="700" font-size="40" fill="#111111">E = mc<tspan dy="-12" font-size="24">2</tspan></text>
  <text x="1100" y="780" font-size="96" fill="#111111">上<tspan baseline-shift="super" font-size="56">S</tspan>標</text>
  <text x="1100" y="900" font-size="96" fill="#111111">成長 32<tspan dy="-40" font-size="40">P</tspan></text>
  <text x="1500" y="900" font-size="40" fill="#111111"><tspan x="1500" font-size="20">小字一</tspan><tspan x="1500" dy="24" font-size="20">小字二</tspan></text>
  <text x="1500" y="600" font-size="40" fill="#111111">腳註一<tspan x="1500" y="660" baseline-shift="super" font-size="24">腳註二</tspan></text>
  <text x="1840" y="100" font-size="40" fill="#111111" writing-mode="vertical-rl"><tspan>直書第一欄</tspan><tspan x="1780" y="100">第二欄</tspan></text>
</svg>`,
    // 第 5 頁：圖片的 preserveAspectRatio（2:1 的圖片放進方形或扁長的框）
    slide_5: `${SVG_HEAD}
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <image href="../user_images/wide.png" x="100" y="100" width="500" height="500"/>
  <image href="data:image/png;base64,${WIDE_PNG.toString('base64')}" x="700" y="100" width="500" height="500" preserveAspectRatio="xMidYMid slice"/>
  <image href="../user_images/wide.png" x="1300" y="100" width="500" height="500" preserveAspectRatio="none"/>
  <image href="../user_images/wide.png" x="100" y="700" width="800" height="200" preserveAspectRatio="xMaxYMax slice"/>
  <image href="../user_images/wide.png" x="1000" y="700" width="800" height="200" preserveAspectRatio="xMinYMin meet"/>
  <image href="../user_images/wide.png" x="1500" y="300" width="200" height="200" transform="rotate(15 1600 400)" preserveAspectRatio="xMidYMid slice"/>
  <image href="../user_images/phone.jpg" x="640" y="610" width="60" height="80"/>
  <defs><clipPath id="avatarClip"><circle cx="300" cy="1000" r="50"/></clipPath></defs>
  <clipPath id="roundClip"><rect x="400" y="900" width="200" height="200" rx="20"/></clipPath>
  <clipPath id="away"><circle cx="1800" cy="50" r="10" fill="#E70001"/></clipPath>
  <image href="../user_images/wide.png" x="250" y="950" width="100" height="100" preserveAspectRatio="xMidYMid slice" clip-path="url(#avatarClip)"/>
  <g clip-path="url(#roundClip)"><image href="../user_images/wide.png" x="400" y="900" width="200" height="200"/></g>
  <image href="../user_images/wide.png" x="700" y="950" width="100" height="100" clip-path="url(#away)"/>
  <style>.cssClip { clip-path: url(#avatarClip2); }</style>
  <clipPath id="avatarClip2"><circle cx="950" cy="1000" r="50"/></clipPath>
  <image class="cssClip" href="../user_images/wide.png" x="900" y="950" width="100" height="100" preserveAspectRatio="xMidYMid slice"/>
  <defs><circle id="clipCircle" cx="1150" cy="1000" r="50"/></defs>
  <clipPath id="useClip"><use href="#clipCircle"/></clipPath>
  <image href="../user_images/wide.png" x="1100" y="950" width="100" height="100" preserveAspectRatio="xMidYMid slice" clip-path="url(#useClip)"/>
</svg>`,
    // 第 6 頁：marker 箭頭 → 原生線端；feDropShadow → 原生陰影
    slide_6: `${SVG_HEAD}
  <defs>
    <marker id="mid" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z"/></marker>
    <marker id="tip" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="2" markerHeight="2" orient="auto"><polygon points="0,0 10,5 0,10"/></marker>
    <marker id="open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><polyline points="1,1 9,5 1,9" fill="none" stroke="#000"/></marker>
    <marker id="dot" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3"><circle cx="5" cy="5" r="5"/></marker>
    <marker id="stealth" viewBox="0 0 12 10" refX="12" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L12,5 L0,10 L3,5 Z"/></marker>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#0F172A" flood-opacity="0.18"/></filter>
    <filter id="hard"><feDropShadow dx="10" dy="10" stdDeviation="0" flood-color="#000000"/></filter>
    <marker id="midDot" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3"><circle cx="5" cy="5" r="5" fill="#E60012"/></marker>
    <marker id="midDot2" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3"><circle cx="5" cy="5" r="5" fill="#E60044"/></marker>
    <clipPath id="pill"><rect x="300" y="1020" width="200" height="40" rx="20"/></clipPath>
    <clipPath id="leftHalf"><rect x="960" y="700" width="40" height="120"/></clipPath>
    <linearGradient id="clipGrad"><stop offset="0" stop-color="#E6002D"/><stop offset="1" stop-color="#0000FF"/></linearGradient>
    <clipPath id="armsWin"><rect x="1300" y="700" width="200" height="30"/></clipPath>
    <clipPath id="halfWin"><rect x="700" y="1000" width="200" height="40"/></clipPath>
    <linearGradient id="fbGrad"><stop offset="0" stop-color="#E60026"/><stop offset="1" stop-color="#0000FF"/></linearGradient>
    <filter id="clear"><feDropShadow dx="4" dy="4" stdDeviation="2" flood-color="transparent"/></filter>
  </defs>
  <style>:root { font-family: Georgia; } .cardcss { filter: drop-shadow(0 8px 16px rgba(0, 0, 0, 0.25)); }
    a text { fill: #2563EB; text-decoration: underline; } svg svg .iconbg { fill: #E60020; } .zl { fill: none; } line.zlm { opacity: 0.5; } .thickln { stroke-width: 8px; stroke-dasharray: 12 4; stroke-opacity: .5; stroke-linecap: butt; } .cssTextOver { font-family: 'Noto Serif CJK TC'; text-anchor: middle; }
    @keyframes fadeInK { from { opacity: 0; transform: translateY(40px); } to { opacity: 1; transform: none; } }
    @keyframes spinK { to { transform: rotate(45deg); } }
    .fadeIn { animation: fadeInK 3s both; } .lateIn { opacity: 0; animation: fadeInK 3s 1s forwards; }
    .spin { transform-origin: 1230px 150px; animation: spinK 4s linear infinite; }
    @keyframes popK { from { stroke-opacity: 0; } to { stroke-opacity: 1; } } .pop { animation: popK 3s both; }</style>
  <rect width="1920" height="1080" fill="#FFFFFF"/>
  <text x="100" y="80" font-size="40" fill="#E60014" stroke="#123456" stroke-width="3">OutlinedT</text>
  <text x="500" y="80" font-size="40" fill="#E60015" stroke="#FFFFFF" stroke-width="8" paint-order="stroke">HaloT</text>
  <text x="800" y="80" font-size="40" fill="#E60016" textLength="400">SpacedT</text>
  <text x="1300" y="80" font-size="40" fill="#E60017" textLength="150" lengthAdjust="spacingAndGlyphs">SqueezedLongT</text>
  <g transform="translate(1700 120) scale(4 1)"><path d="M0 0 L40 0" stroke="#E60018" stroke-width="6" vector-effect="non-scaling-stroke"/></g>
  <line x1="200" y1="150" x2="900" y2="150" stroke="#E60001" stroke-width="4" marker-start="url(#mid)" marker-end="url(#mid)"/>
  <line x1="200" y1="300" x2="900" y2="300" stroke="#E60002" stroke-width="6" marker-end="url(#tip)"/>
  <polyline points="200,450 500,450 500,550" fill="none" stroke="#E60003" stroke-width="3" marker-end="url(#open)"/>
  <line x1="200" y1="650" x2="900" y2="650" stroke="#E60004" stroke-width="4" marker-start="url(#dot)" marker-end="url(#dot)"/>
  <path d="M 200 800 L 900 800" stroke="#E60005" stroke-width="4" marker-end="url(#stealth)"/>
  <rect id="boxA" x="1100" y="400" width="200" height="200" fill="#E60006"/>
  <rect id="boxB" x="1600" y="400" width="200" height="200" fill="#E60007"/>
  <line id="arrowAB" x1="1300" y1="500" x2="1600" y2="500" stroke="#E60008" stroke-width="4" marker-end="url(#tip)" data-pptx-from="boxA:right" data-pptx-to="boxB:left"/>
  <rect x="100" y="900" width="200" height="100" fill="#E60009" stroke="#E6000A" stroke-width="2" filter="url(#soft)"/>
  <g filter="url(#soft)"><rect x="400" y="900" width="200" height="100" fill="#E6000B"/><circle cx="550" cy="950" r="20" fill="#E6000C"/></g>
  <g transform="translate(700 900) scale(2)"><rect width="100" height="50" fill="#E6000D" filter="url(#soft)"/></g>
  <rect x="1000" y="900" width="200" height="100" fill="#E6000E" filter="url(#hard)"/>
  <text x="1300" y="950" font-size="40" fill="#E6000F" filter="url(#soft)">ShadowText</text>
  <rect x="100" y="1020" width="100" height="40" fill="#E60010" filter="url(#clear)"/>
  <rect class="cardcss" x="1300" y="1020" width="80" height="40" fill="#E60013"/>
  <a href="https://example.com/guide"><rect x="1700" y="200" width="150" height="60" fill="#E60019"/><text x="1720" y="240" font-size="24" fill="#FFFFFF">LinkT</text></a>
  <a href="#nowhere"><rect id="localLink" x="1700" y="280" width="150" height="40" fill="#E6001E"/></a>
  <text x="1700" y="360" font-size="24" fill="#E6001F">See <a href="mailto:team@example.com">mail</a></text>
  <rect x="1500" y="200" width="50" height="50" fill="#E6001A" style="display:none"/>
  <g display="none"><rect x="1500" y="260" width="50" height="50" fill="#E6001B"/></g>
  <rect x="1500" y="320" width="50" height="50" fill="#E6001C" visibility="hidden"/>
  <g visibility="hidden"><rect x="1500" y="380" width="50" height="50" fill="#E6001D" visibility="visible"/></g>
  <polyline display="none" points="1200,700 1300,750 1400,700" fill="none" stroke="#000" marker-mid="url(#midDot)"/>
  <svg x="1700" y="560" width="96" height="96" viewBox="0 0 24 24"><rect class="iconbg" width="100%" height="100%"/></svg>
  <a href="https://example.com/styled"><text x="1700" y="720" font-size="24">StyledLinkT</text></a>
  <rect x="1500" y="440" width="50" height="50" stroke="#E60021" style="fill: oklch(0.65 0.2 145)"/>
  <rect x="1100" y="640" width="60" height="40" fill="url(#missingGrad) #E60022"/>
  <rect x="1180" y="640" width="60" height="40" fill="none" stroke="url(#missingGrad) #E60023" stroke-width="4"/>
  <g style="transform: scale(2)"><rect x="300" y="10" width="20" height="10" fill="#E60024" stroke="#E60025" stroke-width="2"/><text x="300" y="30" font-size="20" fill="#E6003E">CssScaleT</text></g>
  <rect x="1500" y="520" width="40" height="40" fill="#E6003F" filter="url(#soft)" style="filter: none"/>
  <circle cx="1600" cy="540" r="30" fill="#E60040" clip-path="url(#halfWin)" style="clip-path: none"/>
  <rect x="1660" y="520" width="40" height="40" fill="url(#missingGrad) #E6004180"/>
  <rect x="1260" y="640" width="60" height="40" fill="url(#fbGrad) #000000"/>
  <rect x="300" y="1020" width="120" height="40" fill="#E60027" clip-path="url(#pill)"/>
  <rect x="600" y="1020" width="50" height="40" fill="#E60028" stroke="#000000" stroke-width="2" clip-path="url(#pill)"/>
  <circle cx="800" cy="1040" r="40" fill="#E60029" clip-path="url(#halfWin)"/>
  <path d="M1300 700 h60 v80 h80 v-80 h60 v120 h-200 z" fill="#E6002C" clip-path="url(#armsWin)"/>
  <circle cx="1000" cy="760" r="40" fill="url(#clipGrad)" clip-path="url(#leftHalf)"/>
  <line class="zl" x1="1650" y1="1070" x2="1650" y2="1070" stroke="#E6002E" stroke-width="10" stroke-linecap="round"/>
  <path d="M1680 1070 h0" stroke="#E6002F" stroke-width="10" stroke-linecap="square"/>
  <path id="milestones" d="M1400 1075 h0 M1430 1075 h0 M1460 1075 h0" stroke="#E60030" stroke-width="8" stroke-linecap="round" filter="url(#soft)"/>
  <svg x="1750" y="20" width="48" height="48" viewBox="0 0 24 24"><line x1="2" y1="12" x2="22" y2="12" stroke="#E60039" stroke-width="5%"/></svg>
  <line x1="1710" y1="1070" x2="1710" y2="1070" stroke="#E60031" stroke-width="10" stroke-linecap="round" style="opacity:.3"/>
  <line x1="1740" y1="1070" x2="1740" y2="1070" stroke="#E60032" stroke-width="10" stroke-linecap="round" style="display:none"/>
  <line class="zlm" x1="1770" y1="1070" x2="1770" y2="1070" stroke="#E60034" stroke-width="10" stroke-linecap="round"/>
  <line x1="1800" y1="1070" x2="1800" y2="1070" stroke="#E60033" stroke-width="10" stroke-linecap="round" marker-end="url(#dot)"/>
  <line class="thickln" x1="40" y1="900" x2="240" y2="900" stroke="#E60035" stroke-width="2" stroke-dasharray="2 2" stroke-linecap="round"/>
  <line x1="40" y1="930" x2="240" y2="930" stroke="#E60036" stroke-width="0.5%"/>
  <line x1="40" y1="960" x2="240" y2="960" stroke="#E60038" stroke-width="0.25em" font-size="16"/>
  <rect x="40" y="980" width="40" height="30" fill="#E60037" fill-opacity="50%"/>
  <rect class="fadeIn" x="1000" y="120" width="60" height="60" fill="#E6003A"/>
  <symbol id="popDot" viewBox="0 0 20 20"><line class="pop" x1="10" y1="10" x2="10" y2="10" stroke="#E6003D" stroke-width="10" stroke-linecap="round"/></symbol>
  <use href="#popDot" x="1300" y="120" width="20" height="20"/>
  <rect class="lateIn" x="1100" y="120" width="60" height="60" fill="#E6003B"/>
  <rect class="spin" x="1200" y="120" width="60" height="60" fill="#E6003C"/>
  <g font-family="Georgia"><text class="cssTextOver" x="400" y="140" font-size="20" text-anchor="start">CssOverT</text></g>
  <rect x="1550" y="760" width="40" height="40" fill="url(#boxA) #E6002B"/>
  <svg x="1700" y="760" width="48" height="48" viewBox="0 0 24 24"><text x="50%" y="50%" font-size="10" fill="#E6002A">NestPct</text></svg>
  <polyline points="1200,1050 1400,1000 1600,1050" fill="none" stroke="#E60011" stroke-width="4" marker-mid="url(#midDot)"/>
  <image href="../user_images/wide.png" x="1500" y="900" width="200" height="100" filter="url(#soft)"/>
  <g style="display:none"><svg x="1800" y="600" width="40" height="40" viewBox="0 0 20 20"><rect id="hiddenIconRect" width="20" height="20" fill="#E60042"/></svg><polyline id="hiddenMidLine" points="1800,660 1830,680 1860,660" fill="none" stroke="#E60043" stroke-width="2" marker-mid="url(#midDot2)"/></g>
</svg>`
};

function listShapes(slideXml) {
    return slideXml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) || [];
}

function findShapeWithColor(shapes, hex) {
    const found = shapes.find(sp => sp.includes(`val="${hex}"`));
    assert.ok(found, `找不到含有顏色 #${hex} 的圖形`);
    return found;
}

function findShapeWithText(shapes, text) {
    const found = shapes.find(sp => sp.includes(`>${text}</a:t>`));
    assert.ok(found, `找不到文字「${text}」`);
    return found;
}

const gradientPositions = sp => [...sp.matchAll(/<a:gs pos="(\d+)">/g)].map(m => parseInt(m[1], 10));
const firstMoveTo = sp => (sp.match(/<a:moveTo><a:pt x="(\d+)" y="(\d+)"\/><\/a:moveTo>/) || []).slice(1).map(Number);
const runOf = (sp, text) => (sp.match(new RegExp(`<a:r>(?:(?!</a:r>)[\\s\\S])*>${text}</a:t>`)) || [''])[0];
const fontSize = run => parseInt((run.match(/ sz="(\d+)"/) || [])[1], 10);

async function main() {
    const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-components-'));
    const slidesDir = path.join(projectPath, 'slides');
    fs.mkdirSync(slidesDir, { recursive: true });
    for (const [name, svg] of Object.entries(SLIDES)) {
        fs.writeFileSync(path.join(slidesDir, `${name}.svg`), svg, 'utf8');
    }
    fs.writeFileSync(path.join(projectPath, 'show.json'), JSON.stringify({
        animations: { slide_6: [{ target: 'hiddenIconRect', effect: 'fadeIn' }, { target: 'hiddenMidLine', effect: 'fadeIn' }] }
    }), 'utf8');
    fs.mkdirSync(path.join(projectPath, 'user_images'));
    fs.writeFileSync(path.join(projectPath, 'user_images', 'wide.png'), WIDE_PNG);
    const browser = await chromium.launch({ headless: true });
    fs.writeFileSync(path.join(projectPath, 'user_images', 'phone.jpg'), await makeSidewaysPhoto(browser));

    try {
        console.log('🧪 編譯小元件測試專案（略過截圖）...');
        const engine = new Engine();
        const pptxPath = await engine.compileProject(projectPath, 'components.pptx', { screenshot: false });
        const zip = await JSZip.loadAsync(fs.readFileSync(pptxPath));
        const slideXml = async n => zip.file(`ppt/slides/slide${n}.xml`).async('string');
        const [s1, s2, s3, s4] = await Promise.all([1, 2, 3, 4].map(slideXml));
        const [slide1, slide2, slide3, slide4] = [s1, s2, s3, s4].map(listShapes);

        // ─── 圓角 ───
        // 外框座標放大 1000 倍：圓角半徑 30px → 30000
        // SVG 規格：rx、ry 各自限制在寬、高的一半以內 → rx 100、ry 30 的橢圓角（與瀏覽器預覽一致）
        const pill = findShapeWithColor(slide1, 'A10001');
        assert.deepStrictEqual(firstMoveTo(pill), [100000, 0], 'rx 小於寬度一半時保留 100');
        const firstCorner = (pill.match(/<a:cubicBezTo>(?:<a:pt [^>]*\/>){2}<a:pt x="(\d+)" y="(\d+)"\/>/) || []).slice(1).map(Number);
        assert.deepStrictEqual(firstCorner, [360000, 30000], '只設 rx 時 ry 沿用 rx，再限制在高度一半（30）');
        assert.deepStrictEqual(firstMoveTo(findShapeWithColor(slide1, 'A10002')), [30000, 0], '只設 ry 時 rx 應等於 ry');
        const bigRadius = findShapeWithColor(slide1, 'A10003');
        assert.ok(bigRadius.includes('<a:cubicBezTo>') && !bigRadius.includes('<a:quadBezTo>'), '圓角應用三次貝茲畫圓弧');
        // <style> 寫的幾何與字型：CSS 的 rx、只寫 rx 的橢圓、class 指定的字型
        assert.deepStrictEqual(firstMoveTo(findShapeWithColor(slide1, 'A1000A')), [30000, 0], 'CSS 的 rx: 30px 應變成圓角');
        const autoEllipse = findShapeWithColor(slide1, 'A1000B');
        const ellipseHeight = parseInt((autoEllipse.match(/<a:ext cx="\d+" cy="(\d+)"/) || [])[1], 10);
        assert.ok(Math.abs(ellipseHeight - 100 * 6350) <= 2, `只寫 rx 的橢圓，ry 應等於 rx（高 100px），實際 ${ellipseHeight}`);
        const classFont = findShapeWithText(slide1, 'ClassFont');
        assert.ok(classFont.includes('typeface="Noto Serif CJK TC"'), 'class 指定的字型應保留');
        assert.ok(!findShapeWithText(slide1, 'DefaultFont').includes('Noto Serif CJK TC'), '沒指定字型的文字不應沿用 class 的字型');
        // 百分比座標（width="100%" 的背景很常見）：以畫布寬高換算，r 以對角線 /√2 換算
        const pctRect = findShapeWithColor(slide1, 'A1001B');
        const pctNum = (sp, attr) => parseInt((sp.match(new RegExp(` ${attr}="(\\d+)"`)) || [])[1], 10);
        const pxEmuX = px => px * 13.33 / 1920 * 914400;
        assert.ok(Math.abs(pctNum(pctRect, 'x') - pxEmuX(960)) < 1000 && Math.abs(pctNum(pctRect, 'cx') - pxEmuX(192)) < 1000,
            `x="50%" width="10%" 應換成 960px、192px：${pctNum(pctRect, 'x')}、${pctNum(pctRect, 'cx')}`);
        const pctCircle = findShapeWithColor(slide1, 'A1001C');
        assert.ok(Math.abs(pctNum(pctCircle, 'cy') - Math.hypot(1920, 1080) / Math.SQRT2 * 0.02 * 6350) < 1000, 'r="1%" 依對角線換算');
        // CSS text-transform：照瀏覽器顯示的大小寫輸出
        const eyebrow = findShapeWithText(slide1, 'BEFORE ');
        assert.ok(eyebrow.includes('>AFTER</a:t>'), 'uppercase 也要套到 tspan');
        findShapeWithText(slide1, 'Quarterly Sales Review');
        console.log('✓ 圓角規則（膠囊形、只設 ry、大圓角、CSS rx、只寫 rx 的橢圓）、class 字型與 text-transform');

        // <use>：<symbol> 依寬高縮放、currentColor、同一個圖示用兩次各自的填色
        const tick = findShapeWithColor(slide1, 'A1000E');
        const tickX = parseInt((tick.match(/<a:off x="(\d+)"/) || [])[1], 10);
        assert.ok(Math.abs(tickX - 1612 * 13.33 / 1920 * 914400) < 1000, `symbol 縮放 2 倍後起點應在 x=1612px，實際 ${tickX}`);
        assert.ok(findShapeWithColor(slide1, 'A1000F') && findShapeWithColor(slide1, 'A10010'), '同一個圖示 <use> 兩次，應各自保留填色');
        // 沒寫寬高的 <use> 跟瀏覽器一樣撐滿畫布：viewBox 192 寬 → 放大 10 倍
        const fullCanvas = findShapeWithColor(slide1, 'A10011');
        const fcX = parseInt((fullCanvas.match(/<a:off x="(\d+)"/) || [])[1], 10);
        const fcW = parseInt((fullCanvas.match(/<a:ext cx="(\d+)"/) || [])[1], 10);
        assert.ok(Math.abs(fcX - 100 * 13.33 / 1920 * 914400) < 1000 && Math.abs(fcW - 100 * 13.33 / 1920 * 914400) < 1000,
            `沒寫寬高的 symbol 應撐滿畫布：x=${fcX} w=${fcW}`);
        // 巢狀 <svg>（直接貼進來的圖示）：依 viewBox 縮放 2 倍，放在 x/y
        const nestedIcon = findShapeWithColor(slide1, 'A1001D');
        const nestedNum = attr => parseInt((nestedIcon.match(new RegExp(` ${attr}="(\\d+)"`)) || [])[1], 10);
        assert.ok(Math.abs(nestedNum('x') - 1800 * 13.33 / 1920 * 914400) < 1000 && Math.abs(nestedNum('cy') - 24 * 6350) < 200,
            `巢狀 svg 的圖示應在 x=1800、高 24px：${nestedNum('x')}、${nestedNum('cy')}`);
        console.log('✓ <use>／<symbol> 展開（縮放、currentColor、重複使用、預設撐滿畫布）與巢狀 <svg>');

        // ─── 群組透明度 ───
        assert.ok(findShapeWithColor(slide1, 'A10004').includes('<a:alpha val="20000"/>'), '巢狀群組 opacity 0.5 × 0.4 應輸出 alpha 20000');
        assert.ok(findShapeWithText(slide1, 'GroupFadedText').includes('<a:alpha val="30000"/>'), '群組 opacity 應套到文字');
        console.log('✓ 群組透明度（含巢狀與文字）');

        // ─── 原生虛線 ───
        const dashedCard = findShapeWithColor(slide1, 'A10006');
        assert.ok(/<p:spPr>[\s\S]*<\/a:custGeom><a:solidFill><a:srgbClr val="A10006"/.test(dashedCard), '有填色的虛線框應保留填色');
        assert.ok(dashedCard.includes('<a:custDash><a:ds d="300000" sp="200000"/></a:custDash>'), 'dasharray 12 8、線寬 4 → 3 倍與 2 倍線寬');
        assert.ok(!dashedCard.includes('<a:prstDash'), '自訂虛線不應殘留 prstDash');
        const dotted = findShapeWithColor(slide1, 'A10008');
        assert.ok(dotted.includes('cap="rnd"'), '點線應保留圓頭');
        // 0 20、線寬 8、圓頭：DrawingML 的線頭畫在虛線長度內 → 虛線 8（1 倍）、間距 12（1.5 倍）
        assert.ok(dotted.includes('<a:ds d="100000" sp="150000"/>'), '圓頭點線應換算成 1 倍線寬的點與 1.5 倍間距');
        const dashedCircle = findShapeWithColor(slide1, 'A10009');
        // 虛線圓改用自訂幾何，照 SVG 從 3 點鐘方向起筆（PowerPoint 的橢圓從 9 點鐘方向起筆，虛線會差半圈）
        assert.ok(!dashedCircle.includes('prst="ellipse"') && dashedCircle.includes('<a:custGeom>'), '虛線圓應改用自訂幾何');
        assert.deepStrictEqual(firstMoveTo(dashedCircle), [200000, 100000], '圓從 3 點鐘方向起筆');
        assert.ok(dashedCircle.includes('<a:ds d="666667" sp="333333"/><a:ds d="166667" sp="666667"/>'), '奇數個 dasharray 數值應重複一次');
        // 甜甜圈的一段（offset 往後推 1/4 圈、整個轉 -90°）→ 3 點鐘到 6 點鐘的圓弧，不用虛線
        const donut = findShapeWithColor(slide1, 'A10012');
        assert.ok(!donut.includes('<a:custDash>') && !donut.includes('<a:close/>') && !donut.includes('prstGeom'), `甜甜圈的一段應畫成開放的圓弧：${donut}`);
        assert.deepStrictEqual(firstMoveTo(donut), [50000, 0], '圓弧從 3 點鐘方向開始');
        const lastPoint = sp => { const pts = [...sp.matchAll(/<a:pt x="(-?\d+)" y="(-?\d+)"\/>/g)]; return pts[pts.length - 1].slice(1).map(Number); };
        const donutEnd = lastPoint(donut);
        assert.ok(Math.abs(donutEnd[0]) <= 2 && Math.abs(donutEnd[1] - 50000) <= 2, `圓弧在 6 點鐘方向結束：${donutEnd}`);
        // pathLength="100"：25 代表四分之一圈
        const ring = findShapeWithColor(slide1, 'A10013');
        const ringEnd = lastPoint(ring);
        assert.ok(!ring.includes('<a:custDash>') && Math.abs(ringEnd[0]) <= 50 && Math.abs(ringEnd[1] - 50000) <= 50, `pathLength 的進度環應畫到四分之一圈：${ringEnd}`);
        // stroke-dashoffset：DrawingML 沒有偏移，把樣式轉到偏移後的位置（落在虛線中間 → 切成頭尾兩段；落在間距 → 開頭補 0 長度虛線）
        assert.ok(findShapeWithColor(slide1, 'A10014').includes('<a:custDash><a:ds d="150000" sp="300000"/><a:ds d="450000" sp="1"/></a:custDash>'), 'offset 落在虛線中間');
        assert.ok(findShapeWithColor(slide1, 'A10016').includes('<a:custDash>'), '漸層描邊的進度環維持虛線（漸層以整個圓的外框計算）');
        assert.ok(findShapeWithColor(slide1, 'A10015').includes('<a:custDash><a:ds d="1" sp="300000"/><a:ds d="200000" sp="100000"/></a:custDash>'), 'offset 落在間距中間');
        console.log('✓ 原生虛線（保留填色、圓點、虛線圓、奇數 dasharray、dashoffset、甜甜圈與進度環畫成圓弧）');

        // ─── 漸層 ───
        const viaHref = findShapeWithColor(slide2, 'B20001');
        assert.ok(viaHref.includes('<a:lin ang="5400000"'), 'href 繼承停駐點時，方向應取自身的 x1/y1/x2/y2');
        assert.ok(viaHref.includes('val="B20002"'), 'href 應繼承所有停駐點');
        const viaXlink = slide2.filter(sp => sp.includes('val="B20001"'))[1];
        assert.ok(viaXlink && viaXlink.includes('<a:lin ang="0"'), 'xlink:href 也應繼承停駐點');
        assert.ok(!s2.includes('<a:gsLst></a:gsLst>'), '不可輸出空的 <a:gsLst>');
        assert.ok(findShapeWithColor(slide2, 'B20003').includes('<a:lin ang="5400000"'), 'gradientTransform rotate(90) 應變成由上到下');
        const userSpace = findShapeWithColor(slide2, 'B20005');
        assert.ok(userSpace.includes('scaled="0"'), 'userSpaceOnUse 應以實際角度輸出');
        // 漸層 100→1100，外框 100→600：右緣只走到一半，顏色停在中間色
        assert.deepStrictEqual(gradientPositions(userSpace), [0, 100000], 'userSpaceOnUse 外框兩端各一個停駐點');
        assert.ok(!userSpace.includes('val="FFFFFF"') && userSpace.includes('val="D98082"'), '外框沒有走到漸層終點，不應出現終點色');
        const half = findShapeWithColor(slide2, 'B20007');
        assert.deepStrictEqual(gradientPositions(half), [0, 50000, 100000], 'x2=0.5 時終點色應停在外框一半處');
        const single = findShapeWithColor(slide2, 'B20009');
        assert.ok(!single.includes('<a:gradFill') && single.includes('<a:alpha val="50000"/>'), '只有一個停駐點的漸層應變成實色並保留透明度');
        const empty = findShapeWithColor(slide2, 'B2000A');
        assert.ok(!/<\/a:custGeom><a:(?:solidFill|gradFill)/.test(empty), '沒有停駐點的漸層應不填色');
        // 圖形攤平成投影片座標，漸層方向要跟著元素的旋轉、翻轉走
        const turned = findShapeWithColor(slide2, 'B2000B');
        assert.ok(turned.includes('<a:lin ang="5400000" scaled="0"/>'), `旋轉 90° 的元素，左→右漸層應變成上→下：${turned}`);
        assert.deepStrictEqual(gradientPositions(turned), [0, 100000]);
        const flipped = findShapeWithColor(slide2, 'B2000D');
        assert.ok(flipped.includes('<a:lin ang="10800000" scaled="0"/>'), '水平翻轉的元素，漸層應變成右→左');
        const userTurned = findShapeWithColor(slide2, 'B2000F');
        assert.ok(userTurned.includes('<a:lin ang="5400000" scaled="0"/>') && userTurned.includes('val="FFFFFF"'),
            `userSpaceOnUse 漸層也應跟著元素旋轉：${userTurned}`);
        // 正方形轉 45°：外框比正方形大，漸層 0~1 落在外框對角線的 25%~75%
        const diag = findShapeWithColor(slide2, 'B20010');
        assert.ok(diag.includes('<a:lin ang="2700000" scaled="0"/>'), '旋轉 45° 的漸層角度應為 45°');
        assert.deepStrictEqual(gradientPositions(diag), [0, 25000, 75000, 100000], '旋轉後外框變大，停駐點應內縮');
        // 放射漸層的 gradientTransform：Figma 的 cx=0 cy=0 r=1 + translate/rotate/scale，橢圓與外框同比例 → 等同置中的預設放射
        const figma = findShapeWithColor(slide2, 'B20012');
        assert.ok(figma.includes('<a:fillToRect l="50000" t="50000" r="50000" b="50000"/>'), `Figma 寫法的中心應在外框正中央：${figma}`);
        assert.deepStrictEqual(gradientPositions(figma), [0, 70711, 100000], 'Figma 寫法的半徑應撐到外框邊緣');
        // scale(0.5)：中心移到 (0.25, 0.25)、半徑剩 0.25
        const shrink = findShapeWithColor(slide2, 'B20014');
        assert.ok(shrink.includes('<a:fillToRect l="25000" t="25000" r="75000" b="75000"/>'), `縮小後中心應在左上四分之一：${shrink}`);
        assert.deepStrictEqual(gradientPositions(shrink), [0, 23570, 100000], '縮小後半徑只剩一半');
        console.log('✓ 漸層（href 繼承、gradientTransform、userSpaceOnUse、部分長度、停駐點不足、旋轉翻轉、放射漸層變換）');

        // ─── 路徑指令 ───
        assert.ok(findShapeWithColor(slide3, 'C30001').includes('<a:cubicBezTo>'), '壓縮旗標的圓弧不應消失');
        assert.strictEqual((findShapeWithColor(slide3, 'C30002').match(/<a:quadBezTo>/g) || []).length, 3, 'Q 後面接兩個 T 應輸出 3 段二次曲線');
        const broken = findShapeWithColor(slide3, 'C30003');
        assert.strictEqual((broken.match(/<a:close\/>/g) || []).length, 1, 'Z 後面直接接數字應停在錯誤前');
        assert.strictEqual((findShapeWithColor(slide3, 'C30004').match(/<a:lnTo>/g) || []).length, 2, '「-50.5.5」應拆成 -50.5 與 .5');
        const zeroArc = findShapeWithColor(slide3, 'C30005');
        assert.ok(!zeroArc.includes('NaN') && !zeroArc.includes('<a:cubicBezTo>'), '起點等於終點的圓弧應略過');
        // 填色規則 nonzero：DrawingML 同一個 <a:path> 一律奇偶填色，子路徑分組成幾個 <a:path> 才會一樣
        const pathFills = sp => [...sp.matchAll(/<a:path [^>]*fill="(\w+)">([\s\S]*?)<\/a:path>/g)].map(m => `${m[1]}:${(m[2].match(/<a:moveTo>/g) || []).length}`);
        assert.deepStrictEqual(pathFills(findShapeWithColor(slide3, 'C30010')), ['norm:1', 'none:1'], '同方向的內框：外框實心填滿，內框只留描邊');
        assert.deepStrictEqual(pathFills(findShapeWithColor(slide3, 'C30011')), ['norm:2'], '反方向的內框是洞，維持同一個 <a:path>');
        assert.deepStrictEqual(pathFills(findShapeWithColor(slide3, 'C30012')), ['norm:1', 'norm:1'], '同方向部分重疊：各自填色（聯集）');
        assert.deepStrictEqual(pathFills(findShapeWithColor(slide3, 'C30013')), ['norm:2'], 'fill-rule="evenodd" 維持原樣');
        // 頂點都在裡面、邊卻穿出去（U 形裡橫一條）、或沒有頂點在對方裡面的十字：都算部分重疊，各自填色
        assert.deepStrictEqual(pathFills(findShapeWithColor(slide3, 'C30014')), ['norm:1', 'norm:1'], 'U 形與橫條：橫條中段不能消失');
        assert.deepStrictEqual(pathFills(findShapeWithColor(slide3, 'C30015')), ['norm:1', 'norm:1'], '十字的中央要填滿');
        console.log('✓ 路徑指令（壓縮旗標、T、語法錯誤、緊湊小數、零長度圓弧、nonzero 填色規則）');

        // ─── 文字 ───
        const revenue = findShapeWithText(slide4, '32');
        assert.strictEqual(fontSize(runOf(revenue, 'Revenue ')), 2000, '40px → 20pt');
        assert.strictEqual(fontSize(runOf(revenue, '32')), 6000, 'tspan 的 120px → 60pt');
        assert.strictEqual(fontSize(runOf(revenue, '%')), 2400, 'tspan 的 48px → 24pt');
        assert.ok(runOf(revenue, '32').includes('b="1"'), 'tspan 的粗體應保留');

        const lines = findShapeWithText(slide4, 'LineTwo');
        const paragraphs = lines.match(/<a:p>[\s\S]*?<\/a:p>/g);
        assert.strictEqual(paragraphs.length, 3, 'x＋dy 換行的三個 tspan 應成為三個段落');
        assert.ok(!/<a:t>\s*<\/a:t>/.test(lines), '不應產生只有空白的文字');
        assert.ok(/<a:lnSpc><a:spcPts val="2400"\/><\/a:lnSpc>/.test(lines), 'dy 48px 應換算成 24pt 行距');

        assert.ok(/<a:xfrm rot="16200000"/.test(findShapeWithText(slide4, 'RotatedLabel')), 'rotate(-90) 的文字框應旋轉 270°');
        assert.ok(findShapeWithText(slide4, 'SpacedText').includes('spc="600"'), 'letter-spacing 12px → 6pt');
        assert.ok(findShapeWithText(slide4, 'ItalicText').includes(' i="1"'), '斜體應保留');
        assert.ok(findShapeWithText(slide4, 'UnderlineText').includes(' u="sng"'), '底線應保留');
        assert.ok(findShapeWithText(slide4, 'SemiboldText').includes(' b="1"'), 'font-weight 600 應視為粗體');
        assert.strictEqual(fontSize(runOf(findShapeWithText(slide4, 'ScaledText'), 'ScaledText')), 3000, 'scale(1.5) 的 40px → 60px → 30pt');
        const hollow = findShapeWithText(slide4, 'HollowText');
        assert.ok(/<a:rPr[^>]*><a:ln w="\d+"><a:solidFill><a:srgbClr val="D40001"\/>/.test(hollow), '空心字應輸出文字外框');
        assert.ok(hollow.includes('<a:alpha val="0"/>'), '空心字的填色應全透明');
        const vertical = findShapeWithText(slide4, '直書第一欄');
        assert.ok(/<a:bodyPr[^>]* vert="eaVert"/.test(vertical), 'writing-mode="vertical-rl" 應轉成東亞直書');
        assert.strictEqual((vertical.match(/<a:p>/g) || []).length, 2, '直書換欄（x 改變）應成為兩個段落');
        const formula = findShapeWithText(slide4, '2');
        assert.strictEqual((formula.match(/<a:p>/g) || []).length, 1, '小幅 dy 的上標應留在同一行');
        const shifted = findShapeWithText(slide4, 'S');
        assert.strictEqual((shifted.match(/<a:p>/g) || []).length, 1, 'baseline-shift 的上標不應換行（之前會變成兩段且行距 9pt，文字疊在一起）');
        assert.ok(!/<a:lnSpc>/.test(shifted), '單行文字不應設行距');
        assert.strictEqual(fontSize(runOf(shifted, 'S')), 2800, '上標保留自己的字級');
        assert.strictEqual((findShapeWithText(slide4, 'P').match(/<a:p>/g) || []).length, 1, '小字單位往上 40px（大於自身字級一半、小於整行字級一半）仍在同一行');
        assert.strictEqual((findShapeWithText(slide4, '小字一').match(/<a:p>/g) || []).length, 2, 'x＋dy 的小字換行即使 dy 小於外層字級一半也要換行');
        assert.strictEqual((findShapeWithText(slide4, '腳註一').match(/<a:p>/g) || []).length, 2, '帶 x／y 重新定位的 tspan 即使有 baseline-shift 也要換行');

        for (const xml of [s1, s2, s3, s4]) {
            for (const paragraph of xml.match(/<a:p>[\s\S]*?<\/a:p>/g) || []) {
                assert.ok((paragraph.match(/<a:pPr\b/g) || []).length <= 1, '每個段落最多一個 <a:pPr>');
                assert.ok(!/<\/a:r>[\s\S]*<a:pPr\b/.test(paragraph), '<a:pPr> 不可出現在文字之後');
            }
        }
        // 預覽與設計檢查直接開 SVG 檔：沒寫字型的文字也要用編譯後的預設字型量寬度，SVG 自己指定的字型不能被蓋掉
        const fontPage = await browser.newPage();
        try {
            const families = async root => {
                await fontPage.goto('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg"${root}>
  <style>.serif { font-family: Georgia; }</style>
  <text id="plain">A</text><text id="attr" font-family="Arial">A</text><text id="css" class="serif">A</text></svg>`));
                await applyDefaultFont(fontPage);
                return fontPage.evaluate(() => ['plain', 'attr', 'css'].map(id => getComputedStyle(document.getElementById(id)).fontFamily.split(',')[0].replace(/"/g, '')));
            };
            assert.deepStrictEqual(await families(''), ['Microsoft JhengHei', 'Arial', 'Georgia'], '沒寫字型的文字用預設字型，指定的字型保留');
            assert.deepStrictEqual(await families(' font-family="Verdana"'), ['Verdana', 'Arial', 'Georgia'], '根元素寫了字型就照它');
        } finally {
            await fontPage.close();
        }
        console.log('✓ 文字（tspan 字級、多行、旋轉、字距、斜體、底線、字重 600、縮放群組、空心字、上標、直書、段落屬性順序、預覽預設字型）');

        // ─── 圖片：preserveAspectRatio ───
        const s5 = await slideXml(5);
        const pics = (s5.match(/<p:pic>[\s\S]*?<\/p:pic>/g) || []).map(pic => {
            const num = name => parseInt((pic.match(new RegExp(` ${name}="(-?\\d+)"`)) || [])[1], 10);
            const crop = pic.match(/<a:srcRect l="(-?\d+)" r="(-?\d+)" t="(-?\d+)" b="(-?\d+)"\/>/);
            return { x: num('x'), y: num('y'), cx: num('cx'), cy: num('cy'), rot: num('rot') || 0, crop: crop ? crop.slice(1).map(Number) : null };
        });
        assert.strictEqual(pics.length, 11, `應有 11 張圖片（含 base64；整張被裁掉的不算），實際 ${pics.length}`);
        const emuX = px => px * 13.33 / 1920 * 914400, emuY = px => px * 6350;
        const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 2, `${label}：預期 ${Math.round(expected)}，實際 ${actual}`);
        // 預設 meet：2:1 圖片放進 500x500 → 500x250、垂直置中，不裁切
        near(pics[0].cy, emuY(250), 'meet 高度'); near(pics[0].y, emuY(225), 'meet 垂直置中'); near(pics[0].cx, emuX(500), 'meet 寬度');
        assert.strictEqual(pics[0].crop, null, 'meet 不應裁切');
        // slice：外框等於 500x500，左右各裁 25%
        near(pics[1].cx, emuX(500), 'slice 寬度'); near(pics[1].cy, emuY(500), 'slice 高度');
        assert.deepStrictEqual(pics[1].crop, [25000, 25000, 0, 0], 'slice 置中裁切左右各 25%');
        // none：拉伸填滿
        near(pics[2].cy, emuY(500), 'none 高度'); assert.strictEqual(pics[2].crop, null, 'none 不應裁切');
        // xMaxYMax slice：800x200 的框，圖片放大成 800x400，保留下半部
        assert.deepStrictEqual(pics[3].crop, [0, 0, 50000, 0], 'xMaxYMax slice 裁掉上半部');
        // xMinYMin meet：800x200 的框，圖片 400x200 靠左上
        near(pics[4].x, emuX(1000), 'xMin 靠左'); near(pics[4].cx, emuX(400), 'meet 寬度 400');
        // 旋轉 15° 的 slice：圖片框是未旋轉的 200x200、中心不變，交給 PowerPoint 旋轉
        assert.strictEqual(pics[5].rot, 900000, `旋轉角度：${pics[5].rot}`);
        near(pics[5].cx, emuX(200), '旋轉圖片寬度'); near(pics[5].cy, emuY(200), '旋轉圖片高度');
        near(pics[5].x + pics[5].cx / 2, emuX(1600), '旋轉圖片中心 x'); near(pics[5].y + pics[5].cy / 2, emuY(400), '旋轉圖片中心 y');
        assert.deepStrictEqual(pics[5].crop, [25000, 25000, 0, 0], '旋轉後仍保留 slice 裁切');
        // 手機直拍照片（EXIF 方向 6）：照顯示尺寸 200x400 擺放 → 60x80 的框裡是 40x80、水平置中
        near(pics[6].cx, emuX(40), '直拍照片寬度'); near(pics[6].cy, emuY(80), '直拍照片高度'); near(pics[6].x, emuX(650), '直拍照片置中');
        const phone = listUserImages(projectPath).find(img => img.filename === 'phone.jpg');
        assert.ok(phone && phone.width === 200 && phone.height === 400, `列出照片時應回報顯示尺寸 200x400：${JSON.stringify(phone)}`);
        // 嵌入的是轉正後的照片：不帶方向標記、像素就是 200x400、上紅下藍
        const embedId = (s5.match(/<p:pic>[\s\S]*?<\/p:pic>/g)[6].match(/r:embed="([^"]+)"/) || [])[1];
        const rels = await zip.file('ppt/slides/_rels/slide5.xml.rels').async('string');
        const target = (rels.match(new RegExp(`Id="${embedId}"[^>]*Target="([^"]+)"`)) || rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${embedId}"`)) || [])[1];
        const media = await zip.file(path.posix.join('ppt/slides', target)).async('nodebuffer');
        const info = imageSize(media);
        assert.ok(info.width === 200 && info.height === 400 && !(info.orientation > 1), `嵌入的照片應已轉正：${JSON.stringify(info)}`);
        const [top, bottom] = await pixelAt(browser, media, [[100, 50], [100, 350]]);
        assert.ok(top[0] > 200 && top[2] < 60 && bottom[2] > 200 && bottom[0] < 60, `轉正方向應為上紅下藍：上 ${top}、下 ${bottom}`);
        // 裁切外形：圓形頭像（slice）→ 圖片框 100x100、外形是自訂幾何、照片照樣左右各裁 25%
        const picXml = s5.match(/<p:pic>[\s\S]*?<\/p:pic>/g);
        near(pics[7].cx, emuX(100), '頭像寬度'); near(pics[7].cy, emuY(100), '頭像高度'); near(pics[7].x, emuX(250), '頭像位置');
        assert.ok(picXml[7].includes('<a:custGeom>') && !picXml[7].includes('<a:prstGeom'), '圓形裁切的照片外形應是自訂幾何');
        assert.ok(picXml[7].includes('<a:cubicBezTo>'), '圓形外形應有曲線');
        assert.deepStrictEqual(pics[7].crop, [25000, 25000, 0, 0], '頭像仍照 slice 裁切');
        // 群組上的圓角裁切＋meet：外形只保留照片實際範圍（200x100），crop 不可為負值
        near(pics[8].cx, emuX(200), '圓角相片寬度'); near(pics[8].cy, emuY(100), '圓角相片高度（meet 的實際範圍）');
        near(pics[8].y, emuY(950), '圓角相片位置');
        assert.ok(picXml[8].includes('<a:custGeom>'), '群組的 clip-path 也要套到照片上');
        assert.ok(!pics[8].crop || pics[8].crop.every(v => v >= 0), `crop 不可為負值：${pics[8].crop}`);
        assert.ok(!s5.includes('E70001'), '<clipPath> 裡的圖形不應畫出來');
        assert.ok(picXml[9].includes('<a:custGeom>'), '<style> 的 class 設定的 clip-path 也要生效');
        assert.ok(picXml[10].includes('<a:custGeom>'), '<clipPath> 裡用 <use> 引用的圖形也要算進外形');
        near(pics[10].cx, emuX(100), 'use 外形寬度');
        console.log('✓ 圖片（preserveAspectRatio：meet、slice、none、對齊方式、base64、旋轉、手機直拍照片、裁切外形）');

        // ─── 箭頭：marker → 原生 headEnd／tailEnd ───
        const s6 = await slideXml(6);
        const slide6 = listShapes(s6);
        const lineEnds = sp => (sp.match(/<a:(?:headEnd|tailEnd)\b[^>]*\/>/g) || []).join('');
        const both = findShapeWithColor(slide6, 'E60001');
        assert.strictEqual(lineEnds(both), '<a:headEnd type="triangle" w="lg" len="lg"/><a:tailEnd type="triangle" w="lg" len="lg"/>', `雙向箭頭：${lineEnds(both)}`);
        assert.ok(/<a:miter[^>]*\/><a:headEnd/.test(both), '線端要排在轉角設定之後');
        // refX 在箭頭中間：線段兩端各往外延長半個箭頭（10 × 0.6 × 4 / 2 = 12px）
        assert.deepStrictEqual(firstMoveTo(both), [0, 0]);
        assert.ok(both.includes('<a:lnTo><a:pt x="12000" y="0"/></a:lnTo>') && both.includes('<a:pt x="724000" y="0"/>'), '箭頭中心對齊時線段要延長到尖端');
        const small = findShapeWithColor(slide6, 'E60002');
        assert.strictEqual(lineEnds(small), '<a:tailEnd type="triangle" w="sm" len="sm"/>', `線寬 2 倍的小箭頭：${lineEnds(small)}`);
        assert.ok(!small.includes('x="700001"') && small.includes('<a:lnTo><a:pt x="700000" y="0"/></a:lnTo>'), '尖端在端點時不延長');
        assert.strictEqual(lineEnds(findShapeWithColor(slide6, 'E60003')), '<a:tailEnd type="arrow" w="med" len="med"/>', '只有描邊的 marker 是開口箭頭');
        assert.strictEqual(lineEnds(findShapeWithColor(slide6, 'E60004')), '<a:headEnd type="oval" w="med" len="med"/><a:tailEnd type="oval" w="med" len="med"/>', '圓形 marker 是圓點');
        assert.ok(lineEnds(findShapeWithColor(slide6, 'E60005')).includes('type="stealth"'), '凹四邊形 marker 是燕尾箭頭');
        const connector = (s6.match(/<p:cxnSp>[\s\S]*?<\/p:cxnSp>/) || [''])[0];
        assert.ok(connector.includes('<a:tailEnd type="triangle"'), '連接線也要有箭頭');
        // marker-mid（折線圖的資料點）：中間頂點各放一份 marker 的圖形，直徑 3 × 線寬 4 = 12px，中心在 (1400, 1000)
        const midDot = findShapeWithColor(slide6, 'E60012');
        const midNum = attr => parseInt((midDot.match(new RegExp(` ${attr}="(\\d+)"`)) || [])[1], 10);
        assert.ok(Math.abs(midNum('cy') - 12 * 6350) < 200 && Math.abs(midNum('y') - 994 * 6350) < 200,
            `marker-mid 的圓點應在頂點、直徑 12px：y=${midNum('y')} 高=${midNum('cy')}`);
        assert.strictEqual(slide6.filter(sp => sp.includes('val="E60012"')).length, 1, '只有中間一個頂點');
        console.log('✓ 箭頭（marker → 原生線端：三角、開口、圓點、燕尾、大小、對齊尖端、連接線；marker-mid 資料點）');

        // ─── 陰影：feDropShadow → 原生 outerShdw ───
        const shadowOf = sp => (sp.match(/<a:effectLst>[\s\S]*?<\/a:effectLst>/) || [''])[0];
        const soft = findShapeWithColor(slide6, 'E60009');
        assert.ok(shadowOf(soft).includes('<a:outerShdw blurRad="152400" dist="50800" dir="5400000" algn="ctr" rotWithShape="0">'),
            `柔和陰影：模糊 12×2px、往下 8px：${shadowOf(soft)}`);
        assert.ok(shadowOf(soft).includes('<a:srgbClr val="0F172A"><a:alpha val="18000"/></a:srgbClr>'), '陰影顏色與透明度');
        assert.ok(/<\/a:ln><a:effectLst>/.test(soft), 'effectLst 要排在 <a:ln> 之後');
        // 群組的陰影只給第一個圖形（PowerPoint 的陰影是逐個圖形畫，全部都加會變成好幾層）
        assert.ok(shadowOf(findShapeWithColor(slide6, 'E6000B')), '群組的第一個圖形要有陰影');
        assert.ok(!shadowOf(findShapeWithColor(slide6, 'E6000C')), '群組的其他圖形不加陰影');
        // 放大 2 倍的群組：位移與模糊跟著放大
        assert.ok(shadowOf(findShapeWithColor(slide6, 'E6000D')).includes('blurRad="304800" dist="101600"'), '縮放後陰影也要放大');
        const hard = shadowOf(findShapeWithColor(slide6, 'E6000E'));
        assert.ok(hard.includes('blurRad="0" dist="89803" dir="2700000"') && !hard.includes('<a:alpha'), `硬陰影：往右下 45°、不透明：${hard}`);
        assert.ok(!shadowOf(findShapeWithText(slide6, 'ShadowText')), '文字的陰影濾鏡會被忽略');
        assert.ok(!shadowOf(findShapeWithColor(slide6, 'E60010')), '透明的陰影顏色不應變成黑色陰影');
        assert.ok(findShapeWithText(slide6, 'ShadowText').includes('typeface="Georgia"'), '<style> 裡 :root 指定的字型也要保留');
        // CSS 的 filter: drop-shadow()：模糊長度等於 stdDeviation
        const cssShadow = shadowOf(findShapeWithColor(slide6, 'E60013'));
        assert.ok(cssShadow.includes('blurRad="203200" dist="50800" dir="5400000"') && cssShadow.includes('<a:alpha val="25000"/>'),
            `CSS drop-shadow 也要變成原生陰影：${cssShadow}`);
        const shadowPic = (s6.match(/<p:pic>[\s\S]*?<\/p:pic>/) || [''])[0];
        assert.ok(/<p:spPr>[\s\S]*<a:prstGeom[\s\S]*<a:effectLst><a:outerShdw[\s\S]*<\/p:spPr>/.test(shadowPic), '照片的陰影要放在 spPr 裡、外形之後');
        console.log('✓ 陰影（feDropShadow、CSS drop-shadow → 原生陰影：位移、模糊、顏色、群組、縮放、照片）');

        // ─── <a href> → 點擊連結；隱藏的元素不輸出 ───
        const rels6 = await zip.file('ppt/slides/_rels/slide6.xml.rels').async('string');
        const relTarget = sp => {
            const rid = (sp.match(/<a:hlinkClick r:id="([^"]+)"/) || [])[1];
            return rid && (rels6.match(new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"`)) || [])[1];
        };
        assert.strictEqual(relTarget(findShapeWithColor(slide6, 'E60019')), 'https://example.com/guide', '<a> 裡的圖形要能點擊開網址');
        assert.strictEqual(relTarget(findShapeWithText(slide6, 'LinkT')), 'https://example.com/guide', '<a> 裡的文字框也要能點擊');
        assert.ok(!findShapeWithColor(slide6, 'E6001E').includes('hlinkClick'), '頁內錨點（#...）不加連結，但圖形照樣輸出');
        assert.strictEqual(relTarget(slide6.find(sp => sp.includes('mail</a:t>'))), 'mailto:team@example.com',
            '文字裡的 <a> 讓整個文字框可點擊');
        for (const hex of ['E6001A', 'E6001B', 'E6001C']) {
            assert.ok(!slide6.some(sp => sp.includes(`val="${hex}"`)), `隱藏的元素（${hex}）不應出現在 PPTX`);
        }
        assert.ok(findShapeWithColor(slide6, 'E6001D'), '隱藏群組裡設回 visible 的圖形要照常輸出');
        assert.strictEqual(slide6.filter(sp => sp.includes('val="E60012"')).length, 1, '隱藏折線的 marker-mid 不輸出');
        assert.strictEqual(slide6.filter(sp => sp.includes('val="E60044"')).length, 1, 'display:none 進場動畫折線的 marker-mid 要輸出');
        assert.ok(findShapeWithColor(slide6, 'E60042'), 'display:none 進場動畫群組裡的巢狀 <svg> 圖形不應消失');
        assert.strictEqual(fontSize(runOf(findShapeWithText(slide6, 'CssScaleT'), 'CssScaleT')), 2000, 'CSS transform: scale(2) 也要放大文字字級（20px × 2 → 20pt）');
        assert.ok(!shadowOf(findShapeWithColor(slide6, 'E6003F')), 'CSS filter: none 要蓋過屬性上的 filter');
        assert.ok(findShapeWithColor(slide6, 'E60040').includes('prst="ellipse"'), 'CSS clip-path: none 要蓋過屬性上的 clip-path');
        assert.ok(/<a:srgbClr val="E60041"><a:alpha val="50000"\/>/.test(findShapeWithColor(slide6, 'E60041')), '8 碼 Hex 備用色要拆出顏色與透明度');
        // OOXML schema 順序防禦：applyEffect／applyLineStyle 排在 scene3d／extLst 之前
        const effXml = applyEffect('<p:spPr bwMode="auto"><a:prstGeom prst="rect"/><a:scene3d/><a:extLst/></p:spPr>', '<a:effectLst><a:outerShdw/></a:effectLst>');
        assert.ok(effXml.includes('<a:prstGeom prst="rect"/><a:effectLst><a:outerShdw/></a:effectLst><a:scene3d/><a:extLst/>'), `applyEffect 順序應在 scene3d/extLst 之前：${effXml}`);
        const lnXml = applyLineStyle('<p:spPr><a:ln w="12700"><a:solidFill/><a:extLst/></a:ln></p:spPr>', { lineJoinXml: '<a:round/>' });
        assert.ok(lnXml.includes('<a:solidFill/><a:round/><a:extLst/>'), `applyLineStyle 轉角應在 extLst 之前：${lnXml}`);
        // 巢狀 svg 裡的百分比照它自己的 viewBox 算（96px 的圖示底板，不是整張畫布）
        const iconBg = findShapeWithColor(slide6, 'E60020');
        const iconW = parseInt((iconBg.match(/<a:ext cx="(\d+)"/) || [])[1], 10);
        assert.ok(Math.abs(iconW - 96 * 6350) < 2000, `巢狀 svg 裡 width="100%" 應是 96px：${iconW}`);
        // <style> 裡 a text 的規則在 <a> 換成群組後仍然有效
        const styledRun = (findShapeWithText(slide6, 'StyledLinkT').match(/<a:rPr[^>]*>[\s\S]*?<\/a:rPr>/) || [''])[0];
        assert.ok(styledRun.includes('2563EB') && styledRun.includes('u="sng"'), `a text 的樣式要保留：${styledRun}`);
        // oklch() 這類新的顏色寫法換算成 sRGB（之前會變成沒有填色）
        const oklchFill = (findShapeWithColor(slide6, 'E60021').match(/<\/a:custGeom>[\s\S]*?<a:ln[\s>]/) || [''])[0];
        assert.ok(/<a:solidFill><a:srgbClr val="[0-9A-F]{6}"/.test(oklchFill), `oklch() 填色要換算成實色：${oklchFill}`);
        // url(#id) 後面的備用顏色：漸層不存在時用它，存在時照樣是漸層
        assert.ok(/<a:solidFill><a:srgbClr val="E60022"/.test(findShapeWithColor(slide6, 'E60022')), '找不到漸層時用備用填色');
        assert.ok(/<a:ln[^>]*><a:solidFill><a:srgbClr val="E60023"/.test(findShapeWithColor(slide6, 'E60023')), '找不到漸層時用備用描邊色');
        assert.ok(findShapeWithColor(slide6, 'E60026').includes('<a:gradFill'), '漸層存在時不受備用顏色影響');
        // CSS 的 transform: scale(2) 也要放大線寬：2px × 2 = 4px → 2pt
        assert.ok(findShapeWithColor(slide6, 'E60025').includes('<a:ln w="25400"'), 'CSS transform 的縮放也要乘到線寬');
        // 圖形的 clip-path：裁切外形是單一凸形時算出交集
        const extOf = sp => (sp.match(/<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/) || []).slice(1).map(Number);
        const bar = findShapeWithColor(slide6, 'E60027');
        const [, barY, barW, barH] = extOf(bar);
        assert.ok(bar.includes('<a:custGeom>') && (bar.match(/<a:lnTo>/g) || []).length > 8,
            '圓角軌道裡的進度條要裁出圓角（左邊變成多段折線）');
        assert.ok(Math.abs(barW - 120 * 6350) < 6000 && Math.abs(barH - 40 * 6350) < 2000 && Math.abs(barY - 1020 * 6350) < 2000,
            `進度條外框不變：${barW}×${barH}`);
        assert.ok(!slide6.some(sp => sp.includes('val="E60028"')), '整個落在裁切範圍外的圖形不輸出（有描邊也一樣）');
        const [, halfY, halfW, halfH] = extOf(findShapeWithColor(slide6, 'E60029'));
        assert.ok(Math.abs(halfH - 40 * 6350) < 2000 && Math.abs(halfW - 80 * 6350) < 6000 && Math.abs(halfY - 1000 * 6350) < 2000,
            `被矩形裁掉下半的圓只剩上半：${halfW}×${halfH}`);
        // 線性漸層的圖形也能裁：漸層固定在原本的位置（左半圓只到漸層的一半，右緣不是終點的藍色）
        const gradHalf = findShapeWithColor(slide6, 'E6002D');
        const gradColors = [...gradHalf.matchAll(/<a:gs pos="\d+"><a:srgbClr val="([0-9A-F]{6})"/g)].map(m => m[1]);
        assert.ok(gradHalf.includes('<a:gradFill') && Math.abs(extOf(gradHalf)[2] - 40 * 6350) < 3000 && gradColors[gradColors.length - 1] !== '0000FF',
            `裁切後的漸層要固定在原位：寬 ${extOf(gradHalf)[2]}，色 ${gradColors}`);
        // 長度 0 的圓頭／方頭線段：換成同色的實心圓點、方點（直徑 = 線寬 10px）
        const zDot = findShapeWithColor(slide6, 'E6002E');
        assert.ok(/<a:solidFill><a:srgbClr val="E6002E"/.test(zDot) && Math.abs(extOf(zDot)[3] - 10 * 6350) < 1000, `圓頭的 0 長度線段要變成圓點：${extOf(zDot)}`);
        const zSquare = findShapeWithColor(slide6, 'E6002F');
        assert.ok(/<a:solidFill><a:srgbClr val="E6002F"/.test(zSquare) && Math.abs(extOf(zSquare)[2] - 10 * 6350) < 1000, '方頭的 0 長度線段要變成方點');
        // 一條路徑畫好幾個點：換成一個由三個圓組成的填色圖形（id、陰影維持在同一個物件）
        const multiDots = slide6.filter(sp => sp.includes('val="E60030"'));
        assert.ok(multiDots.length === 1 && (multiDots[0].match(/<a:moveTo>/g) || []).length === 3 && Math.abs(extOf(multiDots[0])[3] - 8 * 6350) < 1000
            && /<a:solidFill><a:srgbClr val="E60030"/.test(multiDots[0]) && multiDots[0].includes('name="milestones"') && multiDots[0].includes('<a:outerShdw'),
            `一條路徑的三個點要變成一個有陰影的圖形：${multiDots.length} 個`);
        // 巢狀 svg 裡的百分比線寬以圖示自己的 viewBox 算：24×24 的 5% = 1.2，放大 2 倍 = 2.4px
        const nestedPctW = Number((findShapeWithColor(slide6, 'E60039').match(/<a:ln w="(\d+)"/) || [])[1]);
        assert.ok(Math.abs(nestedPctW - 2.4 * 6350) < 300, `巢狀 svg 的百分比線寬依圖示的 viewBox 換算：${nestedPctW}`);
        // 線上 inline style 的透明度與隱藏、用標籤選的 CSS 透明度都要跟著點
        assert.ok(/<a:srgbClr val="E60031"><a:alpha val="30000"\/>/.test(findShapeWithColor(slide6, 'E60031')), '線的 style="opacity:.3" 要套到圓點');
        assert.ok(!slide6.some(sp => sp.includes('val="E60032"')), 'style="display:none" 的線換成圓點後仍然隱藏');
        assert.ok(/<a:srgbClr val="E60034"><a:alpha val="50000"\/>/.test(findShapeWithColor(slide6, 'E60034')), 'line.zlm { opacity } 要套到圓點');
        // 線寬、虛線、線頭、透明度用算好的樣式：<style> 規則蓋過屬性，em 換成 px，百分比依對角線 ÷ √2
        const cssLine = findShapeWithColor(slide6, 'E60035');
        const cssDash = [...cssLine.matchAll(/<a:ds d="(\d+)" sp="(\d+)"\/>/g)].map(m => [Number(m[1]), Number(m[2])]);
        assert.ok(cssLine.includes('<a:ln w="50800"') && /<a:alpha val="50000"\/>/.test(cssLine) && !/cap="rnd"/.test(cssLine)
            && cssDash.length === 1 && cssDash[0][0] === 3 * cssDash[0][1],
            `<style> 的 stroke-width、stroke-dasharray、stroke-opacity、stroke-linecap 要蓋過屬性：${cssLine.match(/<a:ln [\s\S]*?<\/a:ln>/)}`);
        const pctW = Number((findShapeWithColor(slide6, 'E60036').match(/<a:ln w="(\d+)"/) || [])[1]);
        assert.ok(Math.abs(pctW - Math.sqrt((1920 * 1920 + 1080 * 1080) / 2) * 0.005 * 6350) < 200, `stroke-width="0.5%" 依對角線換算：${pctW}`);
        assert.ok(findShapeWithColor(slide6, 'E60038').includes('<a:ln w="25400"'), 'stroke-width="0.25em"（字級 16）= 4px');
        assert.ok(/<a:srgbClr val="E60037"><a:alpha val="50000"\/>/.test(findShapeWithColor(slide6, 'E60037')), 'fill-opacity="50%" = 0.5');
        // 文字的 <style> 規則蓋過自己的 text-anchor 屬性與祖先的 font-family 屬性
        const cssText = findShapeWithText(slide6, 'CssOverT');
        const [cssTextX, , cssTextW] = extOf(cssText);
        assert.ok(cssText.includes('typeface="Noto Serif CJK TC"') && cssText.includes('algn="ctr"') && Math.abs(cssTextX + cssTextW / 2 - 400 * 6350) < 3000,
            `class 的 font-family、text-anchor 要蓋過屬性：${cssText.match(/typeface="[^"]+"/)}、中心 ${(cssTextX + cssTextW / 2) / 6350}`);
        // CSS 動畫取播完的樣子（不是第 0 秒的透明、位移）；無限循環的回到原本樣式
        for (const hex of ['E6003A', 'E6003B']) {
            const sp = findShapeWithColor(slide6, hex);
            assert.ok(!sp.includes('<a:alpha') && Math.abs(extOf(sp)[1] - 120 * 6350) < 2000, `淡入動畫的圖形要取播完的樣子 #${hex}：${extOf(sp)}`);
        }
        // <use> 複製出來的元素動畫會重播：換成圓點前要再跳到播完，不能把第 0 秒的透明寫死
        assert.ok(!findShapeWithColor(slide6, 'E6003D').includes('<a:alpha'), '<use> 裡有動畫的 0 長度線段，圓點要取播完的樣子');
        const spun = findShapeWithColor(slide6, 'E6003C');
        assert.ok(!/<a:xfrm rot=/.test(spun) && Math.abs(extOf(spun)[2] - 60 * 6350) < 2000 && Math.abs(extOf(spun)[0] - 1200 * 6350) < 2000,
            `無限循環的旋轉動畫回到原本樣式：${extOf(spun)}`);
        // 有 marker 的不換（換成圓點會丟掉 marker）
        assert.ok(!/prst="ellipse"/.test(findShapeWithColor(slide6, 'E60033')), '有 marker 的 0 長度線段不換成圓點');
        // 凹的圖形會被裁成兩塊時不裁（避免沿邊界的細線），維持原樣並提醒
        assert.ok(Math.abs(extOf(findShapeWithColor(slide6, 'E6002C'))[3] - 120 * 6350) < 2000, '裁成好幾塊的凹圖形維持原樣');
        // url(#id) 指到的不是漸層（例如一般圖形）時也用備用顏色
        assert.ok(/<a:solidFill><a:srgbClr val="E6002B"/.test(findShapeWithColor(slide6, 'E6002B')), 'url() 指到非漸層時用備用顏色');
        // 巢狀 svg 裡文字的百分比位置照它自己的 viewBox 算（50% = 圖示中間）
        const nestX = extOf(findShapeWithText(slide6, 'NestPct'))[0] / 6350;
        assert.ok(nestX > 1690 && nestX < 1760, `巢狀 svg 裡 x="50%" 的文字要在圖示裡：x=${nestX}`);
        console.log('✓ <a href> 點擊連結、隱藏元素、備用顏色、CSS 縮放的線寬、圖形裁切');

        // ─── 文字外框、textLength、non-scaling-stroke ───
        const runProps = text => (findShapeWithText(slide6, text).match(/<a:rPr[^>]*>[\s\S]*?<\/a:rPr>/) || [''])[0];
        assert.ok(runProps('OutlinedT').includes('<a:ln w="19050"><a:solidFill><a:srgbClr val="123456"/>'),
            `有填色又有描邊的字要保留外框（3px → 1.5pt）：${runProps('OutlinedT')}`);
        assert.ok(!runProps('HaloT').includes('<a:ln'), 'paint-order: stroke 的光暈描邊不轉成外框（會蓋住字）');
        const spc = parseInt((runProps('SpacedT').match(/ spc="(-?\d+)"/) || [])[1], 10);
        assert.ok(spc > 0, `textLength 拉寬的文字要加字距：${runProps('SpacedT')}`);
        const squeezedSz = parseInt((runProps('SqueezedLongT').match(/ sz="(\d+)"/) || [])[1], 10);
        assert.ok(squeezedSz < 2000 && squeezedSz > 800 && !/ spc="-/.test(runProps('SqueezedLongT')),
            `spacingAndGlyphs 壓窄的文字要縮小字級、不用負字距：sz=${squeezedSz}`);
        assert.ok(findShapeWithColor(slide6, 'E60018').includes('<a:ln w="38100"'), 'non-scaling-stroke 的線寬不跟著 scale 放大');
        console.log('✓ 文字外框、textLength、non-scaling-stroke');

        // ─── 預覽：1280x720 的畫布也要放大到整張截圖 ───
        const previewPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-preview-'));
        try {
            fs.mkdirSync(path.join(previewPath, 'slides'));
            fs.writeFileSync(path.join(previewPath, 'slides', 'slide_1.svg'),
                '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#FF0000"/></svg>');
            const { files } = await new Engine().previewProject(previewPath);
            const [corner] = await pixelAt(browser, fs.readFileSync(files[0]), [[1900, 1060]]);
            assert.ok(corner[0] > 200 && corner[1] < 60, `720p 畫布的預覽應撐滿 1920x1080：右下角 ${corner}`);
        } finally {
            fs.rmSync(previewPath, { recursive: true, force: true });
        }
        console.log('✓ 預覽（非 1920x1080 畫布放大）');

        // ─── 審查截圖的 LibreOffice 備援（沒裝 LibreOffice 時略過）───
        if (engine._findSoffice()) {
            const auditsDir = path.join(projectPath, 'outputs', 'audits');
            fs.mkdirSync(auditsDir, { recursive: true });
            fs.writeFileSync(path.join(auditsDir, 'slide_9.png'), 'stale');
            await engine._auditScreenshots(pptxPath, auditsDir);
            const shots = fs.readdirSync(auditsDir).filter(f => /^slide_\d+\.png$/.test(f)).sort();
            assert.deepStrictEqual(shots, ['slide_1.png', 'slide_2.png', 'slide_3.png', 'slide_4.png', 'slide_5.png', 'slide_6.png'], `應逐頁產出截圖並清掉舊檔：${shots}`);
            const png = fs.readFileSync(path.join(auditsDir, 'slide_1.png'));
            assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1920, 1080], '截圖應為 1920x1080');
            console.log('✓ 審查截圖（LibreOffice 備援）');
        } else {
            console.log('- 審查截圖（LibreOffice 備援）：沒有安裝 LibreOffice，略過');
        }

        console.log('🎉 所有小元件轉換測試順利通過！');
    } finally {
        await browser.close();
        fs.rmSync(projectPath, { recursive: true, force: true });
    }
}

main().catch(err => {
    console.error('❌ 測試失敗:', err.message);
    console.error(err.stack);
    process.exit(1);
});
