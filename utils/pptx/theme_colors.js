const COLOR_SLOTS = ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3',
    'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
const RGB = /^#?([0-9a-f]{6})$/i;

function readThemeColors(theme, fail) {
    if (theme === undefined || (theme && typeof theme === 'object' && !Array.isArray(theme) &&
        theme.colors === undefined && (theme.fonts !== undefined || theme.effects !== undefined) &&
        theme.bind === undefined)) return null;
    if (!theme || typeof theme !== 'object' || Array.isArray(theme) ||
        !theme.colors || typeof theme.colors !== 'object' || Array.isArray(theme.colors) ||
        !Object.keys(theme.colors).length) {
        fail('theme.colors 須設定至少一個 PowerPoint 主題色槽。');
    }
    if (theme.name !== undefined &&
        (typeof theme.name !== 'string' || !theme.name.trim() ||
            /[^\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(theme.name))) {
        fail('theme.name 須為非空白的色票名稱。');
    }
    const colors = new Map();
    for (const [slot, value] of Object.entries(theme.colors)) {
        const match = typeof value === 'string' && RGB.exec(value);
        if (!COLOR_SLOTS.includes(slot) || !match) {
            fail(`theme.colors.${slot} 須使用有效色槽及六位十六進位色碼。`);
        }
        colors.set(slot, match[1].toUpperCase());
    }
    const bind = theme.bind === undefined ? [...colors.keys()] : theme.bind;
    if (!Array.isArray(bind) || new Set(bind).size !== bind.length || bind.some(slot => !colors.has(slot))) {
        fail('theme.bind 須列出 theme.colors 已設定且不重複的色槽。');
    }
    const colorToSlot = new Map();
    for (const slot of bind) {
        const color = colors.get(slot);
        if (colorToSlot.has(color)) fail(`主題色 ${color} 對應多個色槽。請在 theme.bind 只選其中一個。`);
        colorToSlot.set(color, slot);
    }
    return { name: theme.name?.trim(), colors, colorToSlot };
}

function escapeXmlAttribute(value) {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// colorMap 是頁面套用的色槽對應（例如 accent1 → accent3）。綁色時要找出「對應後仍是同一色槽」的名稱，
// 找不到就保留原本的色碼，避免頁面內容在 PPTX 裡換成別的顏色。
function mappedName(slot, colorMap) {
    // dk1/lt1/dk2/lt2 直接指向主題色，不經過對應。
    if (!colorMap || !Object.hasOwn(colorMap, slot) || colorMap[slot] === slot) return slot;
    return Object.keys(colorMap).find(name => colorMap[name] === slot) || null;
}

function bindColors(xml, colorToSlot, colorMap) {
    return xml.replace(/<a:srgbClr\s+val="([0-9a-f]{6})"\s*(\/>|>([\s\S]*?)<\/a:srgbClr>)/gi,
        (match, color, ending, transforms) => {
            const themeSlot = colorToSlot.get(color.toUpperCase());
            const slot = themeSlot && mappedName(themeSlot, colorMap);
            if (!slot) return match;
            return ending === '/>' ? `<a:schemeClr val="${slot}"/>`
                : `<a:schemeClr val="${slot}">${transforms}</a:schemeClr>`;
        });
}

async function applyThemeColors(zip, theme, themePart, parts, colorMaps = new Map()) {
    const original = await zip.file(themePart).async('string');
    const updated = original.replace(/<a:clrScheme\b[^>]*>[\s\S]*?<\/a:clrScheme>/, scheme => {
        if (theme.name) scheme = scheme.replace(/(<a:clrScheme\s+name=")[^"]*(")/,
            (_, open, close) => open + escapeXmlAttribute(theme.name) + close);
        for (const [slot, hex] of theme.colors) {
            scheme = scheme.replace(new RegExp(`<a:${slot}>[\\s\\S]*?</a:${slot}>`),
                `<a:${slot}><a:srgbClr val="${hex}"/></a:${slot}>`);
        }
        return scheme;
    });
    zip.file(themePart, updated);

    if (!theme.colorToSlot.size) return;
    await Promise.all(parts.map(async part => {
        const xml = await zip.file(part).async('string');
        const updatedPart = bindColors(xml, theme.colorToSlot, colorMaps.get(part));
        if (updatedPart !== xml) zip.file(part, updatedPart);
    }));
}

module.exports = { readThemeColors, applyThemeColors, bindColors };
