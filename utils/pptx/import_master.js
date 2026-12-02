const path = require('node:path').posix;
const JSZip = require('jszip');
const { REL_NS, TYPES, PRESENTATION, relPart, resolveTarget, relativeTarget, parsePart,
    readRelationships, writeRelationships } = require('./package_parts');

async function inspectTemplate(bytes, index, names, label) {
    const zip = await JSZip.loadAsync(bytes);
    const presentation = (await parsePart(zip, PRESENTATION)).presentation;
    const size = presentation.sldSz?.[0]?.$;
    if (!size || Math.abs(Number(size.cx) / Number(size.cy) - 16 / 9) > 0.002) {
        throw new Error(`${label} 須使用 16:9 範本。`);
    }
    const masterAttributes = presentation.sldMasterIdLst?.[0]?.sldMasterId?.[index - 1]?.$ || {};
    const id = Object.entries(masterAttributes).find(([key]) => key.endsWith(':id'))?.[1];
    const rel = (await readRelationships(zip, PRESENTATION)).find(item => item.Id === id && item.Type === REL_NS + 'slideMaster');
    if (!rel) throw new Error(`${label} 找不到第 ${index} 套投影片母片。`);
    const masterPart = resolveTarget(PRESENTATION, rel.Target);
    const layouts = new Map();
    for (const item of await readRelationships(zip, masterPart)) {
        if (item.Type !== REL_NS + 'slideLayout') continue;
        const part = resolveTarget(masterPart, item.Target);
        const layout = (await parsePart(zip, part)).sldLayout;
        const common = layout.cSld[0];
        const name = common.$?.name || layout.$?.matchingName;
        if (!name || !names.includes(name)) continue;
        if (layouts.has(name)) throw new Error(`${label} 有多個名為「${name}」的版面。`);
        const placeholders = (common.spTree[0].sp || [])
            .map(shape => shape.nvSpPr?.[0]?.nvPr?.[0]?.ph?.[0])
            .filter(ph => ph !== undefined).map(ph => ({ type: ph.$?.type || 'obj', idx: ph.$?.idx }));
        const title = placeholders.find(ph => ['title', 'ctrTitle'].includes(ph.type));
        const body = ['body', 'subTitle', 'obj'].map(type => placeholders.find(ph => ph.type === type)).find(Boolean);
        layouts.set(name, { part, title, body });
    }
    for (const name of names) {
        if (!layouts.has(name)) throw new Error(`${label} 找不到「${name}」版面。`);
    }
    return { zip, masterPart, layouts };
}

async function copyTemplate(zip, registry, source, serial) {
    const { Types } = await parsePart(source.zip, TYPES);
    const override = new Map((Types.Override || []).map(node => [decodeURI(node.$.PartName).slice(1), node.$.ContentType]));
    const fallback = new Map((Types.Default || []).map(node => [node.$.Extension.toLowerCase(), node.$.ContentType]));
    const mapping = new Map();
    async function copy(part) {
        if (mapping.has(part)) return mapping.get(part);
        const dest = path.join(path.dirname(part), `pptmaker-import${serial}-${path.basename(part)}`);
        mapping.set(part, dest);
        const entry = source.zip.file(part);
        const type = override.get(part) || fallback.get(path.extname(part).slice(1).toLowerCase());
        if (!entry || !type) throw new Error(`PowerPoint 範本缺少部件或類型宣告 ${part}。`);
        if (part === source.masterPart) {
            let xml = await entry.async('string');
            xml = xml.replace(/<(?:[\w.-]+:)?sldLayoutId\s[^>]*>/g, tag =>
                tag.replace(/\sid=(["'])\d+\1/, (_, quote) => ` id=${quote}${registry.allocateId()}${quote}`));
            zip.file(dest, xml);
        } else {
            zip.file(dest, await entry.async('nodebuffer'));
        }
        registry.addType(dest, type);
        const relationships = await readRelationships(source.zip, part);
        for (const rel of relationships) {
            if (rel.TargetMode === 'External') continue;
            const [target, fragment] = rel.Target.split(/#(.*)/s);
            const linked = resolveTarget(part, target);
            if (rel.Type === REL_NS + 'slide') throw new Error('母片範本不能包含連往來源投影片的內部連結。');
            rel.Target = relativeTarget(dest, await copy(linked)) + (fragment === undefined ? '' : '#' + fragment);
        }
        if (source.zip.file(relPart(part))) writeRelationships(zip, dest, relationships);
        return dest;
    }
    registry.addMaster(await copy(source.masterPart));
    return mapping;
}

module.exports = { inspectTemplate, copyTemplate };
