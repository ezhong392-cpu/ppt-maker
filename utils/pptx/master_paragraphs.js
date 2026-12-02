const ALIGNMENTS = { left: 'l', center: 'ctr', right: 'r' };

function readParagraphStyles(spec, fail) {
    if (spec === undefined) return {};
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) fail('paragraphStyles 須為設定物件。');
    const read = (value, label) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label} 須為段落設定物件。`);
        const {
            align = 'left', lineSpacing = 1, spaceBefore = 0, spaceAfter = 0,
            marginLeft = 0, indent = 0, bullet = null
        } = value;
        if (typeof align !== 'string' || !Object.hasOwn(ALIGNMENTS, align) ||
            !Number.isFinite(lineSpacing) || lineSpacing < 0.25 ||
            lineSpacing > 4 || ![spaceBefore, spaceAfter, marginLeft].every(n => Number.isFinite(n) && n >= 0 && n <= 400) ||
            !Number.isFinite(indent) || indent < -marginLeft || indent > 400 ||
            (bullet !== null && (typeof bullet !== 'string' || [...bullet].length !== 1 ||
                /[^\u0021-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(bullet)))) {
            fail(`${label} 的對齊、行距、段距、縮排或項目符號無效。`);
        }
        return { align, lineSpacing, spaceBefore, spaceAfter, marginLeft, indent, bullet };
    };
    const result = {};
    if (spec.title !== undefined) result.title = [read(spec.title, 'paragraphStyles.title')];
    if (spec.body !== undefined) {
        if (!Array.isArray(spec.body) || spec.body.length === 0 || spec.body.length > 9) {
            fail('paragraphStyles.body 須包含 1 至 9 個依序定義的段落層級。');
        }
        result.body = spec.body.map((level, i) => read(level, `paragraphStyles.body[${i}]`));
    }
    return result;
}

function paragraphStyleTag(level, style, escapeXml, runProperties) {
    const emu = value => Math.round(value * 12700);
    const pts = value => Math.round(value * 100);
    const bullet = style.bullet === null ? '<a:buNone/>'
        : `<a:buFontTx/><a:buChar char="${escapeXml(style.bullet)}"/>`;
    return `<a:lvl${level}pPr algn="${ALIGNMENTS[style.align]}" marL="${emu(style.marginLeft)}" indent="${emu(style.indent)}">` +
        `<a:lnSpc><a:spcPct val="${Math.round(style.lineSpacing * 100000)}"/></a:lnSpc>` +
        `<a:spcBef><a:spcPts val="${pts(style.spaceBefore)}"/></a:spcBef>` +
        `<a:spcAft><a:spcPts val="${pts(style.spaceAfter)}"/></a:spcAft>${bullet}${runProperties}</a:lvl${level}pPr>`;
}

module.exports = { readParagraphStyles, paragraphStyleTag, ALIGNMENTS };
