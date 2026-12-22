const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { readMotion, applyMotion, requiredKindForAnimation, assertCompatibleTargetKind } = require('./slide_motion');
const { PRESENTATION, REL_NS, escapeXml, parsePart, resolveTarget, relativeTarget,
    readRelationships, writeRelationships, addRelationship } = require('./package_parts');

const JUMPS = { next: 'nextslide', previous: 'previousslide', first: 'firstslide',
    last: 'lastslide', back: 'lastslideviewed', end: 'endshow' };
const SECTION_URI = '{521415D9-36F7-43E2-AB2F-B90AF26B5E84}';
const SECTION_NS = 'http://schemas.microsoft.com/office/powerpoint/2010/main';
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.trim() &&
    !/[^\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(value);

function parseUrl(value) {
    if (!isText(value)) return null;
    try { return new URL(value); } catch { return null; }
}

function readShowConfig(projectPath, slideSvgs) {
    const file = path.join(projectPath, 'show.json');
    let raw;
    try { raw = fs.readFileSync(file, 'utf8'); } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
    }
    const fail = message => { throw new Error(`${file}: ${message}`); };
    let spec;
    try { spec = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch (error) { fail(error.message); }
    if (!isObject(spec)) fail('須為放映設定物件。');
    for (const key of Object.keys(spec)) {
        if (!['sections', 'hidden', 'shows', 'links', 'animations', 'transitions'].includes(key)) fail(`未知欄位 ${key}。`);
    }
    const stems = slideSvgs.map(svg => path.parse(svg).name);
    const order = new Map(stems.map((stem, index) => [stem, index]));
    const verifySlides = (list, label) => {
        if (!Array.isArray(list) || list.some(stem => !order.has(stem))) fail(`${label} 須列出存在的 SVG 檔名，省略 .svg。`);
        return list;
    };
    const hidden = new Set(verifySlides(spec.hidden ?? [], 'hidden'));
    const sections = spec.sections ?? [];
    if (!Array.isArray(sections)) fail('sections 須為章節陣列。');
    let last = -1;
    const sectionNames = new Set();
    const ranges = sections.map((section, index) => {
        const label = `sections[${index}]`;
        if (!isObject(section) || !isText(section.name) || sectionNames.has(section.name.trim())) fail(`${label}.name 須為唯一章節名稱。`);
        const start = order.get(section.start);
        if (start === undefined || start <= last || (index === 0 && start !== 0)) {
            fail(`${label}.start 須依 SVG 編譯順序遞增，且第一章須從第一頁開始。`);
        }
        last = start;
        sectionNames.add(section.name.trim());
        return { name: section.name.trim(), start };
    }).map(({ name, start }, index, all) => ({ name, slides: stems.slice(start, all[index + 1]?.start) }));
    const shows = new Map();
    const showNames = new Set();
    if (spec.shows !== undefined && !isObject(spec.shows)) fail('shows 須為自訂放映設定物件。');
    for (const [id, show] of Object.entries(spec.shows || {})) {
        if (!isText(id) || !isObject(show) || !isText(show.name) || showNames.has(show.name.trim())) {
            fail(`shows.${id}.name 須為唯一自訂放映名稱。`);
        }
        const slides = verifySlides(show.slides, `shows.${id}.slides`);
        if (!slides.length) fail(`shows.${id}.slides 須有至少一頁。`);
        showNames.add(show.name.trim());
        shows.set(id, { id: shows.size, name: show.name.trim(), slides });
    }
    const links = new Map();
    if (spec.links !== undefined && !isObject(spec.links)) fail('links 須為頁面與物件連結的對應物件。');
    for (const [stem, objects] of Object.entries(spec.links || {})) {
        if (!order.has(stem) || !isObject(objects)) fail(`links.${stem} 須使用存在的 SVG 檔名與物件連結設定。`);
        const page = new Map();
        for (const [id, link] of Object.entries(objects)) {
            const label = `links.${stem}.${id}`;
            if (!isText(id) || !isObject(link)) fail(`${label} 須使用 SVG 物件 id 與連結設定。`);
            const kinds = ['url', 'slide', 'action', 'show'].filter(key => Object.hasOwn(link, key));
            if (kinds.length !== 1 || Object.keys(link).some(key => ![...kinds, 'tooltip', 'return'].includes(key))) {
                fail(`${label} 須指定一種目標 url、slide、action 或 show。`);
            }
            if ((link.tooltip !== undefined && !isText(link.tooltip)) ||
                (link.return !== undefined && (kinds[0] !== 'show' || typeof link.return !== 'boolean'))) {
                fail(`${label} 的 tooltip 或 return 設定無效。`);
            }
            if (kinds[0] === 'url') {
                const url = parseUrl(link.url);
                if (!url || !['https:', 'http:', 'mailto:'].includes(url.protocol) || url.username || url.password) {
                    fail(`${label}.url 須為 HTTP、HTTPS 或 mailto 網址。`);
                }
                page.set(id, { ...link, url: url.href });
                continue;
            }
            if (kinds[0] === 'slide' && !order.has(link.slide)) fail(`${label}.slide 找不到 SVG。`);
            if (kinds[0] === 'action' && !Object.hasOwn(JUMPS, link.action)) fail(`${label}.action 無效。`);
            if (kinds[0] === 'show' && !shows.has(link.show)) fail(`${label}.show 找不到自訂放映。`);
            page.set(id, link);
        }
        links.set(stem, page);
    }
    return { file, stems, hidden, sections: ranges, shows, links, motion: readMotion(spec, order, fail) };
}

function verifyShowObjects(config, stem, objectNames, objectKinds = new Map(), motionGroups = new Map()) {
    const available = new Set([...objectNames.values(), ...motionGroups.keys()]);
    for (const anim of config?.motion?.get(stem)?.animations || []) {
        const { target, trigger } = anim;
        for (const name of trigger ? [target, trigger] : [target]) {
            if (!available.has(name)) throw new Error(`${config.file}: animations.${stem} 找不到可編譯的 SVG 物件 ${name}。`);
        }
        const requiredKind = requiredKindForAnimation(anim);
        if (requiredKind) {
            const actualKind = objectKinds.get(target) || 'general';
            const effectLabel = anim.effect === 'preset' ? anim.preset : anim.effect;
            assertCompatibleTargetKind(requiredKind, actualKind, target, `${config.file}: animations.${stem}`, effectLabel);
        }
    }
    const links = config?.links.get(stem);
    if (!links?.size) return;
    const names = [...objectNames.values()];
    for (const id of links.keys()) {
        if (names.filter(name => name === id).length !== 1) {
            throw new Error(`${config.file}: links.${stem}.${id} 須對應到唯一且可編譯的 SVG 物件 id。` +
                '一般 <g> 群組不支援連結，請指定群組內的圖形，或在最上層加一個帶 id 的透明矩形當點擊範圍。');
        }
    }
}

function updateShowLists(xml, config, slides) {
    if (config.shows.size) {
        const shows = [...config.shows.values()].map(({ id, name, slides: stems }) =>
            `<p:custShow name="${escapeXml(name)}" id="${id}"><p:sldLst>` +
            stems.map(stem => `<p:sld r:id="${slides.get(stem).rid}"/>`).join('') + '</p:sldLst></p:custShow>');
        xml = xml.replace(/(?=<p:(?:photoAlbum|custShowLst|defaultTextStyle|modifyVerifier|extLst)\b|<\/p:presentation>)/,
            () => `<p:custShowLst>${shows.join('')}</p:custShowLst>`);
    }
    if (config.sections.length) {
        const sections = config.sections.map(({ name, slides: stems }) =>
            `<p14:section name="${escapeXml(name)}" id="{${randomUUID().toUpperCase()}}"><p14:sldIdLst>` +
            stems.map(stem => `<p14:sldId id="${slides.get(stem).id}"/>`).join('') + '</p14:sldIdLst></p14:section>');
        const extension = `<p:ext uri="${SECTION_URI}"><p14:sectionLst xmlns:p14="${SECTION_NS}">${sections.join('')}</p14:sectionLst></p:ext>`;
        xml = xml.includes('</p:extLst>')
            ? xml.replace(/<\/p:extLst>(?=\s*<\/p:presentation>)/, close => extension + close)
            : xml.replace('</p:presentation>', close => `<p:extLst>${extension}</p:extLst>` + close);
    }
    return xml;
}

function clickXml(link, config, slides, part, relationships) {
    let action = '';
    let rid = '';
    if (link.url || link.slide) {
        const type = link.url ? 'hyperlink' : 'slide';
        const target = link.url || slides.get(link.slide).part;
        const expected = link.url ? target : relativeTarget(part, target);
        const existing = relationships.find(rel => rel.Type === REL_NS + type && rel.Target === expected &&
            (rel.TargetMode === 'External') === Boolean(link.url));
        rid = existing?.Id || addRelationship(relationships, type, part, target, Boolean(link.url));
        if (link.slide) action = 'hlinksldjump';
    } else if (link.show) {
        action = `customshow?id=${config.shows.get(link.show).id}${link.return ? '&return=true' : ''}`;
    } else {
        action = `hlinkshowjump?jump=${JUMPS[link.action]}`;
    }
    return `<a:hlinkClick r:id="${rid}"${action ? ` action="ppaction://${escapeXml(action)}"` : ''}` +
        `${link.tooltip ? ` tooltip="${escapeXml(link.tooltip)}"` : ''}/>`;
}

async function applySlideShow(zip, config, mediaMetaBySlide = new Map()) {
    const { presentation } = await parsePart(zip, PRESENTATION);
    const relationships = await readRelationships(zip, PRESENTATION);
    const targets = new Map(relationships.filter(rel => rel.Type === REL_NS + 'slide')
        .map(rel => [rel.Id, resolveTarget(PRESENTATION, rel.Target)]));
    const ids = presentation.sldIdLst[0].sldId;
    const slides = new Map(config.stems.map((stem, index) => {
        const { id, 'r:id': rid } = ids[index].$;
        return [stem, { id, rid, part: targets.get(rid) }];
    }));
    const stemByPart = new Map([...slides.entries()].map(([stem, info]) => [info.part, stem]));
    const mediaStems = [...mediaMetaBySlide.keys()].map(part => stemByPart.get(part)).filter(Boolean);
    const xml = await zip.file(PRESENTATION).async('string');
    if (config.sections.length || config.shows.size) zip.file(PRESENTATION, updateShowLists(xml, config, slides));
    for (const stem of new Set([...config.hidden, ...config.links.keys(), ...config.motion.keys(), ...mediaStems])) {
        const { part } = slides.get(stem);
        let xml = await zip.file(part).async('string');
        if (config.hidden.has(stem)) xml = xml.replace(/<p:sld\b(?=[\s>])/, '$& show="0"');
        const links = config.links.get(stem);
        if (links?.size) {
            const rels = await readRelationships(zip, part);
            const byName = new Map([...links].map(([id, link]) => [escapeXml(id), clickXml(link, config, slides, part, rels)]));
            xml = xml.replace(/<p:cNvPr\b[^>]*? name="([^"]*)"[^>]*?(?:\/>|>[^]*?<\/p:cNvPr>)/g, (tag, name) => {
                const link = byName.get(name);
                if (!link) return tag;
                byName.delete(name);
                return tag.endsWith('/>') ? tag.slice(0, -2) + '>' + link + '</p:cNvPr>'
                    : tag.replace('>', () => '>' + link);
            });
            if (byName.size) throw new Error(`${config.file}: ${stem} 找不到 PPTX 連結物件 ${[...byName.keys()].join(', ')}。`);
            writeRelationships(zip, part, rels);
        }
        zip.file(part, applyMotion(xml, config.motion.get(stem), stem, mediaMetaBySlide.get(part)));
    }
}

async function ensureMediaTimings(zip, mediaMetaBySlide = new Map()) {
    for (const [part, mediaMeta] of mediaMetaBySlide.entries()) {
        const xml = await zip.file(part).async('string');
        zip.file(part, applyMotion(xml, null, part, mediaMeta));
    }
}

module.exports = { readShowConfig, verifyShowObjects, applySlideShow, ensureMediaTimings };
