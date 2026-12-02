const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { readThemeColors, applyThemeColors } = require('./theme_colors');
const { readThemeFonts, applyThemeFonts } = require('./theme_fonts');
const { readParagraphStyles, paragraphStyleTag, ALIGNMENTS } = require('./master_paragraphs');
const { PLACEHOLDERS, COLOR_MAP, readBackground, setBackground, readPalette, setPalette, readEffects,
    effectReference, contentPlaceholder } = require('./master_visuals');
const { REL_NS, PPT_TYPE, MASTER, THEME, escapeXml, resolveTarget, relativeTarget,
    readRelationships, writeRelationships, addRelationship, openMasterPackage, bindSlideLayout } = require('./package_parts');
const { inspectTemplate, copyTemplate } = require('./import_master');

const ROLES = {
    title: { type: 'title', name: 'Title' },
    body: { type: 'body', idx: 1, name: 'Body' },
    date: { type: 'dt', idx: 10, name: 'Date' },
    text: { type: 'ftr', idx: 11, name: 'Footer' },
    number: { type: 'sldNum', idx: 12, name: 'Slide Number' }
};
const FOOTERS = ['date', 'text', 'number'];
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' &&
    !/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(value);

async function readSlideMaster(projectPath, slideSvgs, dimensions) {
    const file = path.join(projectPath, 'master.json');
    let raw;
    try {
        raw = fs.readFileSync(file, 'utf8');
    } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
    }
    const fail = message => { throw new Error(`${file}: ${message}`); };
    let spec;
    try {
        spec = JSON.parse(raw.replace(/^\uFEFF/, ''));
    } catch (error) {
        fail(`請使用有效的 JSON。 ${error.message}`);
    }
    if (!isObject(spec)) fail('母片須為設定物件。');
    for (const key of ['layouts', 'slides', 'masters', 'imports']) {
        if (spec[key] !== undefined && !isObject(spec[key])) fail(`${key} 須為設定物件。`);
    }
    const layouts = new Map();
    let token = 0;
    function register(key, layout) {
        if (layouts.has(key)) fail(`版面代號 ${key} 重複。`);
        layouts.set(key, layout);
    }
    const root = readDefinition(spec, projectPath, dimensions, fail);
    const groups = [root];
    const groupsByName = new Set();
    function registerGroup(group, prefix) {
        for (const [key, layout] of group.layouts) {
            layout.owner = group;
            layout.token = `PPT_MAKER_LAYOUT_${++token}`;
            register(prefix + key, layout);
        }
    }
    registerGroup(root, '');
    for (const [id, entry] of Object.entries(spec.masters || {})) {
        const invalid = message => fail(`masters.${id}: ${message}`);
        if (!id || id.includes('/') || !isObject(entry) || !isObject(entry.layouts) ||
            !Object.keys(entry.layouts).length) invalid('須定義至少一個版面。');
        groupsByName.add(id);
        const group = readDefinition(entry, projectPath, dimensions, invalid);
        registerGroup(group, id + '/');
        groups.push(group);
    }
    const imports = [];
    for (const [id, entry] of Object.entries(spec.imports || {})) {
        const label = `${file}: imports.${id}`;
        if (!id || id.includes('/') || groupsByName.has(id) || !isObject(entry) || typeof entry.path !== 'string' ||
            path.isAbsolute(entry.path) || !/\.(pptx|potx)$/i.test(entry.path) ||
            !isObject(entry.layouts) || !Object.keys(entry.layouts).length) {
            fail(`imports.${id} 須使用唯一代號、專案內 PPTX 或 POTX 路徑及版面名稱對應。`);
        }
        const absolute = path.resolve(projectPath, entry.path);
        const relative = path.relative(projectPath, absolute);
        const index = entry.masterIndex ?? 1;
        const names = Object.values(entry.layouts);
        if (relative === '..' || relative.startsWith('..' + path.sep) || !Number.isInteger(index) || index < 1 ||
            names.some(name => !isText(name) || !name.trim())) fail(`imports.${id} 的路徑、母片序號或版面名稱無效。`);
        const source = await inspectTemplate(fs.readFileSync(absolute), index, names, label);
        imports.push(source);
        for (const [key, name] of Object.entries(entry.layouts)) {
            register(`${id}/${key}`, { ...source.layouts.get(name), source });
        }
    }
    if (!layouts.size) fail('須至少定義或匯入一個版面。');
    const slideNames = new Set(slideSvgs.map(svg => path.parse(svg).name));
    const bySlide = new Map();
    for (const [stem, key] of Object.entries(spec.slides || {})) {
        if (!slideNames.has(stem)) fail(`slides.${stem} 找不到同名 SVG。`);
        if (!layouts.has(key)) fail(`slides.${stem} 找不到指定版面 ${String(key)}。`);
        bySlide.set(stem, layouts.get(key));
    }
    return { layouts, bySlide, groups, imports, pages: new Map() };
}

function readDefinition(spec, projectPath, dimensions, fail) {
    const { W_PX, H_PX, W_IN, H_IN } = dimensions;
    const box = (value, label) => {
        if (!Array.isArray(value) || value.length !== 4 || !value.every(Number.isFinite)) {
            fail(`${label}.box 須為 [x, y, width, height]。`);
        }
        const [x, y, w, h] = value;
        if (x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > W_PX || y + h > H_PX) {
            fail(`${label}.box 須位於投影片內且寬高大於零。`);
        }
        const sx = W_IN * 914400 / W_PX;
        const sy = H_IN * 914400 / H_PX;
        return [x * sx, y * sy, w * sx, h * sy].map(Math.round);
    };
    const style = (entry, label, defaults) => {
        if (!isObject(entry)) fail(`${label} 須為設定物件。`);
        const { fontSize = defaults.fontSize, color = '142E2A', bold = defaults.bold,
            align = 'left' } = entry;
        if (!Number.isFinite(fontSize) || fontSize < 1 || fontSize > 4000 ||
            typeof color !== 'string' || !/^#?[0-9a-f]{6}$/i.test(color) ||
            typeof bold !== 'boolean' || !['left', 'center', 'right'].includes(align)) {
            fail(`${label} 的 fontSize、color、bold 或 align 無效。`);
        }
        return { box: box(entry.box, label), fontSize, color: color.replace(/^#/, '').toUpperCase(), bold, align,
            explicitAlign: entry.align !== undefined };
    };
    const decorations = (entries, label) => {
        if (entries === undefined) return [];
        if (!Array.isArray(entries)) fail(`${label} 須為矩形裝飾的陣列。`);
        const names = new Set();
        return entries.map((entry, index) => {
            const item = `${label}[${index}]`;
            if (!isObject(entry) || !isText(entry.name) || !entry.name.trim() || names.has(entry.name.trim()) ||
                typeof entry.fill !== 'string' || !/^#?[0-9a-f]{6}$/i.test(entry.fill)) {
                fail(`${item} 須有唯一名稱與六位十六進位填色。`);
            }
            const opacity = entry.opacity ?? 1;
            if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) fail(`${item}.opacity 須介於 0 與 1。`);
            const name = entry.name.trim();
            names.add(name);
            const effect = entry.effect ?? 0;
            if (!Number.isInteger(effect) || effect < 0 || effect > 3) fail(`${item}.effect 須介於 0 與 3。`);
            return { name, fill: entry.fill.replace(/^#/, ''), box: box(entry.box, item), opacity, effect };
        });
    };
    const sharedDecorations = decorations(spec.decorations, 'decorations');

    let logo = null;
    if (spec.logo !== undefined) {
        const entry = spec.logo;
        if (!isObject(entry) || typeof entry.path !== 'string' || path.isAbsolute(entry.path)) {
            fail('logo.path 須為專案內的相對圖片路徑。');
        }
        const absolute = path.resolve(projectPath, entry.path);
        const relative = path.relative(projectPath, absolute);
        const ext = path.extname(absolute).slice(1).toLowerCase();
        if (relative === '..' || relative.startsWith('..' + path.sep) || !['png', 'jpg', 'jpeg'].includes(ext)) {
            fail('logo.path 須指定專案內的 PNG 或 JPEG。');
        }
        if (entry.alt !== undefined && !isText(entry.alt)) fail('logo.alt 須為有效文字。');
        logo = { box: box(entry.box, 'logo'), ext, bytes: fs.readFileSync(absolute), alt: entry.alt || 'Shared Logo' };
    }

    const footers = new Map();
    if (spec.footer !== undefined) {
        if (!isObject(spec.footer)) fail('footer 須為設定物件。');
        for (const key of FOOTERS) {
            if (!Object.hasOwn(spec.footer, key)) continue;
            const entry = spec.footer[key];
            const props = style(entry, `footer.${key}`, { fontSize: 14, bold: false });
            if (key !== 'number' && (!isText(entry.text) || !entry.text.trim())) {
                fail(`footer.${key}.text 須為非空白文字。`);
            }
            footers.set(key, { ...props, text: key === 'number' ? '' : entry.text });
        }
    }

    const layouts = new Map();
    const names = new Set();
    for (const [key, entry] of Object.entries(spec.layouts || {})) {
        if (!isObject(entry) || !isText(entry.name) || !entry.name.trim() || names.has(entry.name.trim())) {
            fail(`layouts.${key}.name 須為唯一的非空白版面名稱。`);
        }
        const label = `layouts.${key}`;
        if (entry.type !== undefined && !['cover', 'content'].includes(entry.type)) {
            fail(`${label}.type 須為 cover 或 content。`);
        }
        const fields = entry.footers === undefined ? [] : entry.footers;
        if (!Array.isArray(fields) || new Set(fields).size !== fields.length || fields.some(field => !footers.has(field))) {
            fail(`${label}.footers 須列出已定義的頁尾欄位，且不得重複。`);
        }
        const title = style(entry.title, `${label}.title`, { fontSize: 40, bold: true });
        const body = entry.body === undefined ? null : style(entry.body, `${label}.body`, { fontSize: 22, bold: false });
        const name = entry.name.trim();
        names.add(name);
        if (entry.showMasterGraphics !== undefined && typeof entry.showMasterGraphics !== 'boolean') {
            fail(`${label}.showMasterGraphics 須為布林值。`);
        }
        const slots = entry.content ?? [];
        if (!Array.isArray(slots)) fail(`${label}.content 須為預留位置陣列。`);
        const slotNames = new Set();
        const contentSlots = slots.map((slot, index) => {
            if (!isObject(slot) || !Object.hasOwn(PLACEHOLDERS, slot.type) || !isText(slot.name) ||
                !slot.name.trim() || slotNames.has(slot.name.trim())) fail(`${label}.content[${index}] 須有合法類型與唯一名稱。`);
            slotNames.add(slot.name.trim());
            return { type: PLACEHOLDERS[slot.type], name: slot.name.trim(), box: box(slot.box, `${label}.content[${index}]`),
                index: 20 + index };
        });
        layouts.set(key, { name, type: entry.type, title, body, fields, contentSlots,
            showMasterGraphics: entry.showMasterGraphics !== false, background: readBackground(entry.background, label + '.background', fail),
            palette: readPalette(entry.colorMap, label + '.colorMap', fail),
            colorMap: entry.colorMap === undefined ? null : { ...COLOR_MAP, ...entry.colorMap },
            decorations: decorations(entry.decorations, `${label}.decorations`) });
    }
    if (spec.name !== undefined && (!isText(spec.name) || !spec.name.trim())) fail('name 須為非空白母片名稱。');
    return { name: spec.name?.trim(), logo, footers, layouts, decorations: sharedDecorations,
        background: readBackground(spec.background, 'background', fail), effects: readEffects(spec.theme?.effects, fail),
        theme: readThemeColors(spec.theme, fail), fonts: readThemeFonts(spec.theme?.fonts, fail),
        paragraphs: readParagraphStyles(spec.paragraphStyles, fail) };
}

function groupShapes(xml) {
    let id = 1;
    for (const match of xml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)) id = Math.max(id, Number(match[1]));
    return { getId: () => ++id, append: shapes => xml.replace('</p:spTree>', () => shapes.join('') + '</p:spTree>') };
}

function transform([x, y, w, h]) {
    return `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`;
}

function decoration(id, { name, fill, box, opacity, effect }) {
    const alpha = opacity === 1 ? '' : `<a:alpha val="${Math.round(opacity * 100000)}"/>`;
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${escapeXml(name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
        `<p:spPr>${transform(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` +
        `<a:solidFill><a:srgbClr val="${fill}">${alpha}</a:srgbClr></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr>` +
        effectReference(effect) + '</p:sp>';
}

function fontReferences(key, fonts) {
    if (!fonts || !['title', 'body'].includes(key)) {
        return '<a:latin typeface="Microsoft JhengHei"/><a:ea typeface="Microsoft JhengHei"/>';
    }
    const prefix = key === 'title' ? '+mj' : '+mn';
    return `<a:latin typeface="${prefix}-lt"/><a:ea typeface="${prefix}-ea"/>`;
}

function placeholder(id, key, options, value, { inherit = false, template = false, master = false, fonts, levels, native } = {}) {
    const { type, idx, name } = { ...ROLES[key], ...native };
    const phIdx = master && idx >= 10 ? idx - 8 : idx;
    const sizeAttr = key === 'date' ? ' sz="half"' : key === 'text' || key === 'number' ? ' sz="quarter"' : '';
    const role = `<p:ph type="${type}"${sizeAttr}${phIdx ? ` idx="${phIdx}"` : ''}/>`;
    const alignment = ALIGNMENTS[options.align];
    const size = Math.round(options.fontSize * 100);
    const runStyle = `sz="${size}" b="${Number(options.bold)}"`;
    const formatting = `<a:solidFill><a:srgbClr val="${options.color}"/></a:solidFill>${fontReferences(key, fonts)}`;
    const defRPr = `<a:defRPr ${runStyle}>${formatting}</a:defRPr>`;
    let listStyle = '<a:lstStyle/>';
    if (!inherit) {
        const localLevels = levels
            ? levels.map((_, index) => {
                const tag = `a:lvl${index + 1}pPr`;
                const align = options.explicitAlign ? ` algn="${alignment}"` : '';
                return `<${tag}${align}>${defRPr}</${tag}>`;
            }).join('')
            : `<a:lvl1pPr algn="${alignment}" marL="0" indent="0"><a:buNone/>${defRPr}</a:lvl1pPr>`;
        listStyle = `<a:lstStyle>${localLevels}</a:lstStyle>`;
    }
    const body = inherit ? '<a:bodyPr/>' : '<a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/>';
    const shapeProps = inherit ? '<p:spPr/>' : `<p:spPr>${transform(options.box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>`;
    const entries = Array.isArray(value) ? value : [{ text: value, level: 1 }];
    const paragraphs = entries.map(({ text, level }) => {
        const runs = key === 'number'
            ? `<a:fld id="{${randomUUID().toUpperCase()}}" type="slidenum"><a:rPr lang="zh-TW"/><a:t>${escapeXml(text)}</a:t></a:fld>`
            : text ? `<a:r><a:rPr lang="zh-TW"/><a:t>${escapeXml(text)}</a:t></a:r>` : '';
        const props = levels ? `<a:pPr lvl="${level - 1}"/>`
            : !template && (key === 'title' || key === 'body') ? '<a:pPr marL="0" indent="0"><a:buNone/></a:pPr>' : '';
        return `<a:p>${props}${runs}<a:endParaRPr lang="zh-TW"/></a:p>`;
    }).join('');
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>${role}</p:nvPr></p:nvSpPr>${shapeProps}<p:txBody>${body}${listStyle}${paragraphs}</p:txBody></p:sp>`;
}

function footerFlags(fields) {
    return `<p:hf hdr="0" dt="${Number(fields.includes('date'))}" ftr="${Number(fields.includes('text'))}" sldNum="${Number(fields.includes('number'))}"/>`;
}

function addLogo(zip, registry, relationships, part, serial, logo, id) {
    const filename = serial === 1 ? 'ppt-maker-master-logo' : `ppt-maker-master-logo-${serial}`;
    const asset = `ppt/media/${filename}.${logo.ext}`;
    const rid = addRelationship(relationships, 'image', part, asset);
    zip.file(asset, logo.bytes);
    registry.addType(asset, logo.ext === 'png' ? 'image/png' : 'image/jpeg');
    return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Shared Logo" descr="${escapeXml(logo.alt)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${transform(logo.box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
}

function masterArtwork(xml, master, logo) {
    const tree = groupShapes(xml);
    const fields = [...master.footers.keys()];
    const textSettings = key => ({ fonts: master.fonts, levels: master.paragraphs[key] });
    const shared = master.decorations.map(item => decoration(tree.getId(), item));
    if (logo) shared.push(logo(tree.getId()));
    const defaultLayout = [...master.layouts.values()].find(layout => layout.type !== 'cover') || master.layouts.values().next().value;
    for (const key of ['title', 'body']) {
        if (defaultLayout?.[key]) shared.push(placeholder(tree.getId(), key, defaultLayout[key], '',
            { template: true, ...textSettings(key) }));
    }
    for (const key of fields) {
        const field = master.footers.get(key);
        shared.push(placeholder(tree.getId(), key, field, key === 'number' ? '‹#›' : field.text,
            { template: true, master: true }));
    }
    let masterXml = tree.append(shared).replace(/<p:hf\b[^>]*\/>/, footerFlags(fields));
    for (const [key, levels] of Object.entries(master.paragraphs)) {
        const tag = `p:${key}Style`;
        const defRPr = `<a:defRPr>${fontReferences(key, master.fonts)}</a:defRPr>`;
        const styles = levels.map((style, index) => paragraphStyleTag(index + 1, style, escapeXml, defRPr));
        masterXml = masterXml.replace(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`),
            () => `<${tag}>${styles.join('')}</${tag}>`);
    }
    if (master.name) masterXml = masterXml.replace('<p:cSld>', () => `<p:cSld name="${escapeXml(master.name)}">`);
    return master.background ? setBackground(masterXml, master.background) : masterXml;
}

function layoutArtwork(xml, layout) {
    if (!layout) return xml.replace('<p:sldLayout ', '<p:sldLayout showMasterSp="0" ');
    const master = layout.owner;
    const visibility = layout.showMasterGraphics ? '' : 'showMasterSp="0" ';
    xml = xml.replace(`<p:cSld name="${layout.token}"`, () => `<p:cSld name="${escapeXml(layout.name)}"`)
        .replace('<p:sldLayout ', `<p:sldLayout type="${layout.type === 'cover' ? 'title' : 'cust'}" ${visibility}`);
    if (layout.background) xml = setBackground(xml, layout.background);
    xml = setPalette(xml, layout.palette);
    const tree = groupShapes(xml);
    const shapes = layout.decorations.map(item => decoration(tree.getId(), item));
    for (const key of ['title', 'body']) {
        if (layout[key]) shapes.push(placeholder(tree.getId(), key, layout[key], '',
            { template: true, fonts: master.fonts, levels: master.paragraphs[key] }));
    }
    for (const slot of layout.contentSlots) shapes.push(contentPlaceholder(tree.getId(), slot, transform, true));
    for (const key of layout.fields) {
        const field = master.footers.get(key);
        shapes.push(placeholder(tree.getId(), key, field, key === 'number' ? '‹#›' : field.text,
            { inherit: true, template: true }));
    }
    return tree.append(shapes).replace('</p:sldLayout>', () => footerFlags(layout.fields) + '</p:sldLayout>');
}

function generatedPage(xml, page, layout, content) {
    const master = layout.owner;
    if (layout.background || master.background) xml = setBackground(xml, '');
    xml = setPalette(xml, layout.palette);
    const tree = groupShapes(xml);
    const shapes = ['title', 'body'].filter(key => layout[key])
        .map(key => placeholder(tree.getId(), key, layout[key], content.get(key) || '',
            { inherit: true, fonts: master.fonts, levels: master.paragraphs[key] }));
    for (const slot of layout.contentSlots) shapes.push(contentPlaceholder(tree.getId(), slot, transform, false));
    for (const key of layout.fields) {
        const field = master.footers.get(key);
        shapes.push(placeholder(tree.getId(), key, field, key === 'number' ? String(page) : field.text,
            { inherit: true }));
    }
    return tree.append(shapes);
}

async function applySlideMaster(zip, config) {
    const registry = await openMasterPackage(zip);
    const original = await zip.file(MASTER).async('string');
    const theme = await zip.file(THEME).async('string');
    const relations = await readRelationships(zip, MASTER);
    const tokens = new Map([...config.layouts.values()].filter(layout => layout.token)
        .map(layout => [layout.token, layout]));
    const [root] = config.groups;
    const groups = new Map(config.groups.map(group => [group, { layouts: [], parts: [] }]));
    for (const relation of relations.filter(rel => rel.Type === REL_NS + 'slideLayout')) {
        const part = resolveTarget(MASTER, relation.Target);
        const xml = await zip.file(part).async('string');
        const layout = tokens.get(/<p:cSld name="([^"]+)"/.exec(xml)?.[1]);
        const owner = groups.get(layout?.owner || root);
        owner.layouts.push(relation);
        owner.parts.push(part);
        zip.file(part, layoutArtwork(xml, layout));
    }
    let serial = 0;
    for (const [master, entry] of groups) {
        serial++;
        const masterPart = `ppt/slideMasters/slideMaster${serial}.xml`;
        const themePart = serial === 1 ? THEME : `ppt/theme/theme${serial + 1}.xml`;
        const relationships = [...entry.layouts];
        addRelationship(relationships, 'theme', masterPart, themePart);
        if (serial > 1) {
            registry.addMaster(masterPart);
            registry.addType(masterPart, PPT_TYPE + 'slideMaster+xml');
            registry.addType(themePart, 'application/vnd.openxmlformats-officedocument.theme+xml');
            for (const part of entry.parts) {
                const layoutRels = await readRelationships(zip, part);
                layoutRels.find(rel => rel.Type === REL_NS + 'slideMaster').Target = relativeTarget(part, masterPart);
                writeRelationships(zip, part, layoutRels);
            }
        }
        entry.parts.push(masterPart);
        entry.themePart = themePart;
        const ids = entry.layouts.map(rel => `<p:sldLayoutId id="${registry.allocateId()}" r:id="${rel.Id}"/>`);
        const xml = original.replace(/<p:sldLayoutIdLst>[^]*?<\/p:sldLayoutIdLst>/,
            `<p:sldLayoutIdLst>${ids.join('')}</p:sldLayoutIdLst>`);
        const logo = master.logo && (id => addLogo(zip, registry, relationships, masterPart, serial, master.logo, id));
        zip.file(masterPart, masterArtwork(xml, master, logo));
        writeRelationships(zip, masterPart, relationships);
        zip.file(themePart, master.effects ? theme.replace(/<a:effectStyleLst>[^]*?<\/a:effectStyleLst>/,
            `<a:effectStyleLst>${master.effects}</a:effectStyleLst>`) : theme);
    }
    const imports = new Map();
    for (const source of config.imports) imports.set(source, await copyTemplate(zip, registry, source, imports.size + 1));

    const colorMaps = new Map();
    const pages = Object.keys(zip.files).map(part => /^ppt\/slides\/slide(\d+)\.xml$/.exec(part)).filter(Boolean);
    for (const [, pageText] of pages) {
        const page = Number(pageText);
        const part = `ppt/slides/slide${page}.xml`;
        const { layout, content } = config.pages.get(page) || {};
        if (layout?.source) {
            await bindSlideLayout(zip, page, imports.get(layout.source).get(layout.part));
            const tree = groupShapes(setBackground(await zip.file(part).async('string'), ''));
            const shapes = [...content].map(([key, value]) => placeholder(tree.getId(), key, {}, value,
                { inherit: true, native: layout[key] }));
            zip.file(part, tree.append(shapes));
            continue;
        }
        if (layout) zip.file(part, generatedPage(await zip.file(part).async('string'), page, layout, content));
        const owner = groups.get(layout?.owner || root);
        owner.parts.push(part);
        // 頁面內容（含圖表）要維持 SVG 原色，綁色時須避開版面 colorMap 改過的色槽。
        if (layout?.colorMap) colorMaps.set(part, layout.colorMap);
        if ((layout?.owner || root).theme?.colorToSlot.size) {
            for (const rel of await readRelationships(zip, part)) {
                if (rel.Type !== REL_NS + 'chart') continue;
                const chart = resolveTarget(part, rel.Target);
                owner.parts.push(chart);
                if (layout?.colorMap) colorMaps.set(chart, layout.colorMap);
            }
        }
    }
    for (const [master, { themePart, parts }] of groups) {
        if (master.theme) await applyThemeColors(zip, master.theme, themePart, [...new Set(parts)], colorMaps);
        if (master.fonts) await applyThemeFonts(zip, master.fonts, themePart);
    }
    registry.save();
}

module.exports = { readSlideMaster, applySlideMaster };
