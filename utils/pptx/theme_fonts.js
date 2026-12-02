const FONT_ROLES = [['heading', 'majorFont'], ['body', 'minorFont']];

function readThemeFonts(fonts, fail) {
    if (fonts === undefined) return null;
    const isFontName = value => typeof value === 'string' && value.trim() &&
        !/[^\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(value);
    if (!fonts || typeof fonts !== 'object' || Array.isArray(fonts) ||
        (fonts.name !== undefined && !isFontName(fonts.name))) {
        fail('theme.fonts 須為字型設定物件，name 須為非空白文字。');
    }
    const definition = { name: fonts.name?.trim() };
    for (const [role] of FONT_ROLES) {
        const { latin, eastAsian } = fonts[role] || {};
        if (!isFontName(latin) || !isFontName(eastAsian)) {
            fail(`theme.fonts.${role} 須提供 latin 與 eastAsian 字型名稱。`);
        }
        definition[role] = { latin: latin.trim(), eastAsian: eastAsian.trim() };
    }
    return definition;
}

function xmlAttribute(value) {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function applyThemeFonts(zip, fonts, part) {
    const xml = await zip.file(part).async('string');
    const updated = xml.replace(/<a:fontScheme\b[^>]*>[\s\S]*?<\/a:fontScheme>/, scheme => {
        if (fonts.name) scheme = scheme.replace(/(<a:fontScheme\s+name=")[^"]*(")/,
            (_, open, close) => open + xmlAttribute(fonts.name) + close);
        for (const [role, tag] of FONT_ROLES) {
            const latin = xmlAttribute(fonts[role].latin);
            const eastAsian = xmlAttribute(fonts[role].eastAsian);
            scheme = scheme.replace(new RegExp(`<a:${tag}>[\\s\\S]*?</a:${tag}>`), collection => {
                collection = collection.replace(/<a:latin\b[^>]*\/>/, () => `<a:latin typeface="${latin}"/>`)
                    .replace(/<a:ea\b[^>]*\/>/, () => `<a:ea typeface="${eastAsian}"/>`);
                for (const script of ['Hant', 'Hans']) {
                    const face = `<a:font script="${script}" typeface="${eastAsian}"/>`;
                    const current = new RegExp(`<a:font script="${script}"[^>]*\\/>`);
                    collection = current.test(collection) ? collection.replace(current, () => face)
                        : collection.replace(`</a:${tag}>`, () => face + `</a:${tag}>`);
                }
                return collection;
            });
        }
        return scheme;
    });
    zip.file(part, updated);
}

module.exports = { readThemeFonts, applyThemeFonts };
