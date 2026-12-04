const path = require('node:path').posix;
const { Builder, parseStringPromise } = require('xml2js');

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const PPT_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.';
const TYPES = '[Content_Types].xml';
const PRESENTATION = 'ppt/presentation.xml';
const MASTER = 'ppt/slideMasters/slideMaster1.xml';
const THEME = 'ppt/theme/theme1.xml';
const builder = new Builder({ renderOpts: { pretty: false } });

const escapeXml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const attrs = node => node.$ || {};
const relPart = part => path.join(path.dirname(part), '_rels', path.basename(part) + '.rels');
const resolveTarget = (part, target) => path.resolve('/', path.dirname(part), decodeURI(target)).slice(1);
const relativeTarget = (part, target) => encodeURI(path.relative(path.dirname(part), target)).replace(/#/g, '%23');

async function parsePart(zip, name) {
    const entry = zip.file(name);
    if (!entry) throw new Error(`PowerPoint 套件缺少 ${name}。`);
    return parseStringPromise(await entry.async('string'), { tagNameProcessors: [key => key.replace(/^.*:/, '')] });
}

async function readRelationships(zip, name) {
    const part = relPart(name);
    if (!zip.file(part)) return [];
    const { Relationships } = await parsePart(zip, part);
    return (Relationships.Relationship || []).map(attrs);
}

function writeRelationships(zip, part, relationships) {
    const xml = builder.buildObject({ Relationships: {
        $: { xmlns: 'http://schemas.openxmlformats.org/package/2006/relationships' },
        Relationship: relationships.map(rel => ({ $: rel }))
    } });
    zip.file(relPart(part), xml);
}

function addRelationshipWithType(relationships, fullType, part, target, external = false) {
    const taken = new Set(relationships.map(rel => rel.Id));
    let index = 1;
    while (taken.has(`rId${index}`)) index++;
    const Id = `rId${index}`;
    const relation = { Id, Type: fullType, Target: external ? target : relativeTarget(part, target) };
    if (external) relation.TargetMode = 'External';
    relationships.push(relation);
    return Id;
}

function addRelationship(relationships, type, part, target, external = false) {
    return addRelationshipWithType(relationships, REL_NS + type, part, target, external);
}

function ensureDefaultContentType(typesXml, extension, contentType) {
    const ext = String(extension).replace(/^\./, '').toLowerCase();
    const exists = new RegExp(`<Default\\b[^>]*\\bExtension=["']${ext.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`, 'i').test(typesXml);
    if (exists) return typesXml;
    return typesXml.replace(/(<Types\b[^>]*>)/, `$1<Default Extension="${escapeXml(ext)}" ContentType="${escapeXml(contentType)}"/>`);
}

function ensureOverrideContentType(typesXml, part, contentType) {
    const partName = '/' + encodeURI(part);
    const escaped = partName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`<Override\\b[^>]*\\bPartName=["']${escaped}["']`, 'i').test(typesXml)) return typesXml;
    return typesXml.replace('</Types>', () =>
        `<Override PartName="${escapeXml(partName)}" ContentType="${escapeXml(contentType)}"/></Types>`);
}

async function openPackageTypes(zip) {
    let typesXml = await zip.file(TYPES).async('string');
    return {
        ensureDefault(ext, contentType) {
            typesXml = ensureDefaultContentType(typesXml, ext, contentType);
        },
        ensureOverride(part, contentType) {
            typesXml = ensureOverrideContentType(typesXml, part, contentType);
        },
        save() {
            zip.file(TYPES, typesXml);
        }
    };
}

async function createPartCopier(sourceZip, targetZip, targetTypes, prefix) {
    const { Types } = await parsePart(sourceZip, TYPES);
    const override = new Map((Types.Override || []).map(node => [decodeURI(node.$.PartName).slice(1), node.$.ContentType]));
    const fallback = new Map((Types.Default || []).map(node => [node.$.Extension.toLowerCase(), node.$.ContentType]));
    const mapping = new Map();
    let serial = 0;

    async function copyPart(part) {
        if (mapping.has(part)) return mapping.get(part);
        const entry = sourceZip.file(part);
        const ext = path.extname(part).slice(1).toLowerCase();
        const overrideType = override.get(part);
        const defaultType = fallback.get(ext);
        const type = overrideType || defaultType;
        if (!entry || !type) throw new Error(`來源 PPTX 缺少部件或內容類型宣告：${part}`);

        const dir = path.dirname(part);
        const base = path.basename(part);
        let dest = path.join(dir, `${prefix}-${base}`);
        while (targetZip.file(dest)) {
            dest = path.join(dir, `${prefix}-${++serial}-${base}`);
        }
        mapping.set(part, dest);
        targetZip.file(dest, await entry.async('nodebuffer'));

        if (overrideType) targetTypes.ensureOverride(dest, overrideType);
        else targetTypes.ensureDefault(ext, defaultType);

        const relationships = await readRelationships(sourceZip, part);
        if (relationships.length) {
            for (const rel of relationships) {
                if (rel.TargetMode === 'External') continue;
                const [target, fragment] = rel.Target.split(/#(.*)/s);
                const linked = resolveTarget(part, target);
                rel.Target = relativeTarget(dest, await copyPart(linked)) + (fragment === undefined ? '' : '#' + fragment);
            }
            writeRelationships(targetZip, dest, relationships);
        }
        return dest;
    }

    return { copyPart, mapping };
}

async function openMasterPackage(zip) {
    const relationships = await readRelationships(zip, PRESENTATION);
    let presentation = await zip.file(PRESENTATION).async('string');
    let types = await zip.file(TYPES).async('string');
    // PptxGenJS 宣告每頁都有獨立母片，實際上只寫入第一套。
    types = types.replace(/<Override PartName="\/(ppt\/slideMasters\/slideMaster\d+\.xml)"[^>]*\/>/g,
        (tag, part) => zip.file(part) ? tag : '');
    let nextId = 2147483648;
    const addType = (part, type) => {
        types = types.replace('</Types>', () =>
            `<Override PartName="/${escapeXml(encodeURI(part))}" ContentType="${escapeXml(type)}"/></Types>`);
    };
    return {
        addType,
        allocateId: () => ++nextId,
        addMaster(part) {
            const rid = addRelationship(relationships, 'slideMaster', PRESENTATION, part);
            presentation = presentation.replace('</p:sldMasterIdLst>',
                `<p:sldMasterId id="${++nextId}" r:id="${rid}"/></p:sldMasterIdLst>`);
        },
        save() {
            zip.file(TYPES, types);
            zip.file(PRESENTATION, presentation);
            writeRelationships(zip, PRESENTATION, relationships);
        }
    };
}

async function bindSlideLayout(zip, page, layoutPart) {
    const part = `ppt/slides/slide${page}.xml`;
    const rels = await readRelationships(zip, part);
    const layout = rels.find(rel => rel.Type === REL_NS + 'slideLayout');
    if (!layout) throw new Error(`投影片 ${page} 找不到版面關聯。`);
    layout.Target = relativeTarget(part, layoutPart);
    writeRelationships(zip, part, rels);
}

module.exports = { REL_NS, PPT_TYPE, TYPES, PRESENTATION, MASTER, THEME, escapeXml, relPart, resolveTarget,
    relativeTarget, parsePart, readRelationships, writeRelationships, addRelationship, addRelationshipWithType,
    ensureDefaultContentType, ensureOverrideContentType, openPackageTypes, createPartCopier,
    openMasterPackage, bindSlideLayout };
