const { escapeXml } = require('./package_parts');

const HEX = /^#?([0-9a-f]{6})$/i;
const SCHEME = ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
const COLOR_MAP = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2',
    ...Object.fromEntries(SCHEME.slice(4).map(slot => [slot, slot])) };
const PLACEHOLDERS = { picture: 'pic', table: 'tbl', chart: 'chart', content: 'obj' };

function color(value, label, fail) {
    if (typeof value === 'string' && SCHEME.includes(value)) return `<a:schemeClr val="${value}"/>`;
    const hex = typeof value === 'string' && HEX.exec(value);
    if (!hex) fail(`${label} 須為主題色槽或六位色碼。`);
    return `<a:srgbClr val="${hex[1].toUpperCase()}"/>`;
}

function readBackground(value, label, fail) {
    if (value === undefined) return '';
    if (typeof value === 'string') {
        return `<p:bg><p:bgPr><a:solidFill>${color(value, label, fail)}</a:solidFill><a:effectLst/></p:bgPr></p:bg>`;
    }
    const { angle = 0, stops } = value || {};
    if (!Number.isFinite(angle) || !Array.isArray(stops) || stops.length < 2) fail(`${label} 須提供至少兩個漸層停駐點。`);
    let last = -1;
    const gradients = stops.map(stop => {
        const { position, color: fill } = stop || {};
        const units = Math.round(position * 1000);
        if (!Number.isFinite(position) || units <= last || position < 0 || position > 100) {
            fail(`${label}.stops 的 position 須由小到大排列，介於 0 與 100。`);
        }
        last = units;
        return `<a:gs pos="${units}">${color(fill, label, fail)}</a:gs>`;
    });
    const direction = ((angle % 360) + 360) % 360;
    return `<p:bg><p:bgPr><a:gradFill rotWithShape="1"><a:gsLst>${gradients.join('')}</a:gsLst><a:lin ang="${Math.round(direction * 60000) % 21600000}" scaled="0"/></a:gradFill><a:effectLst/></p:bgPr></p:bg>`;
}

function setBackground(xml, background) {
    return xml.replace(/(<p:cSld\b[^>]*>)(\s*<p:bg>[^]*?<\/p:bg>)?/, (_, open) => open + background);
}

function readPalette(value, label, fail) {
    if (value === undefined) return '';
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label} 須為色槽對應物件。`);
    for (const [from, to] of Object.entries(value)) {
        if (!Object.hasOwn(COLOR_MAP, from) || !SCHEME.includes(to)) fail(`${label} 的色槽對應無效。`);
    }
    const attrs = Object.entries({ ...COLOR_MAP, ...value }).map(([from, to]) => `${from}="${to}"`);
    return `<p:clrMapOvr><a:overrideClrMapping ${attrs.join(' ')}/></p:clrMapOvr>`;
}

function setPalette(xml, palette) {
    if (!palette) return xml;
    const current = /<p:clrMapOvr\b[^>]*(?:\/>|>[^]*?<\/p:clrMapOvr>)/;
    return current.test(xml) ? xml.replace(current, palette) : xml.replace('</p:cSld>', '</p:cSld>' + palette);
}

function readEffects(value, fail) {
    if (value === undefined) return null;
    if (!Array.isArray(value) || value.length !== 3) fail('theme.effects 須依序定義三個效果槽。');
    return value.map((effect, index) => {
        if (effect === null) return '<a:effectStyle><a:effectLst/></a:effectStyle>';
        const { blur = 4, distance = 4, angle = 45, opacity = 0.35, color: fill = '000000' } = effect || {};
        if (!effect || typeof effect !== 'object' || Array.isArray(effect) ||
            ![blur, distance, angle, opacity].every(Number.isFinite) ||
            blur < 0 || blur > 100 || distance < 0 || distance > 100 || opacity < 0 || opacity > 1) {
            fail(`theme.effects[${index}] 的陰影設定無效。`);
        }
        const rgba = color(fill, 'theme.effects.color', fail).replace(/<(a:\w+Clr)([^>]*)\/>/,
            `<$1$2><a:alpha val="${Math.round(opacity * 100000)}"/></$1>`);
        const dir = Math.round(((angle % 360 + 360) % 360) * 60000) % 21600000;
        return `<a:effectStyle><a:effectLst><a:outerShdw blurRad="${Math.round(blur * 12700)}" dist="${Math.round(distance * 12700)}" dir="${dir}" algn="ctr" rotWithShape="0">${rgba}</a:outerShdw></a:effectLst></a:effectStyle>`;
    }).join('');
}

function effectReference(index) {
    if (!index) return '';
    const color = '<a:schemeClr val="phClr"/>';
    return `<p:style><a:lnRef idx="0">${color}</a:lnRef><a:fillRef idx="0">${color}</a:fillRef><a:effectRef idx="${index}"><a:schemeClr val="dk1"/></a:effectRef><a:fontRef idx="minor"><a:schemeClr val="tx1"/></a:fontRef></p:style>`;
}

function contentPlaceholder(id, { type, name, index, box }, transform, template) {
    const props = template ? `<p:spPr>${transform(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` : '<p:spPr/>';
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${escapeXml(name)}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${type}" idx="${index}"/></p:nvPr></p:nvSpPr>${props}<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="zh-TW"/></a:p></p:txBody></p:sp>`;
}

module.exports = { PLACEHOLDERS, COLOR_MAP, readBackground, setBackground, readPalette, setPalette, readEffects, effectReference, contentPlaceholder };
