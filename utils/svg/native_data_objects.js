const PALETTE = ['42745C', '2F6980', 'A8603D', '775786'];
const INK = '142E2A';
const INVALID_XML_TEXT = /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;

function addNativeDataObject(slide, pres, element, dimensions, objectName, svgPath, fontFace) {
    const { sourceId, nativeType, metadata, origin, scale } = element;
    const location = `${svgPath} #${sourceId || '(缺少 id)'}`;
    const fail = message => { throw new Error(`${location}: ${message}`); };
    if (!sourceId.trim()) fail('原生表格與圖表必須指定 SVG id。');
    if (!['table', 'column', 'line'].includes(nativeType)) fail('data-pptx-native 必須是 table、column 或 line。');
    if (metadata.length !== 1) fail('每個原生物件必須有一個直接子元素 <metadata>。');

    let spec;
    try {
        spec = JSON.parse(metadata[0]);
    } catch (error) {
        fail(`<metadata> 必須包含有效的 JSON。 ${error.message}`);
    }
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) fail('<metadata> 的 JSON 必須是物件。');
    const { box, fontSize = nativeType === 'table' ? 20 : 16 } = spec;
    if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) {
        fail('box 必須是 [x, y, width, height]，寬高須大於零。');
    }
    if (!Number.isFinite(fontSize) || fontSize <= 0) fail('fontSize 必須是正數（pt）。');
    const colors = readColors(spec.colors, fail);

    const [left, top, width, height] = box;
    const { W_PX, H_PX, W_IN, H_IN } = dimensions;
    const x = origin.x + left * scale.x;
    const y = origin.y + top * scale.y;
    const w = width * scale.x;
    const h = height * scale.y;
    if (x < 0 || y < 0 || x + w > W_PX || y + h > H_PX) fail('box 必須位於投影片內。');
    const placement = {
        x: x * W_IN / W_PX, y: y * H_IN / H_PX,
        w: w * W_IN / W_PX, h: h * H_IN / H_PX,
        objectName
    };

    if (nativeType === 'table') {
        addTable(slide, spec, placement, fontSize, fontFace, fail, colors);
    } else {
        addChart(slide, pres, nativeType, spec, placement, fontSize, fontFace, fail, colors);
    }
}

// 選填 colors：讓原生表格與圖表跟簡報配色一致，未指定的欄位沿用預設色
function readColors(colors, fail) {
    const hex = value => typeof value === 'string' && /^#?[0-9A-Fa-f]{6}$/.test(value);
    const clean = value => value.replace('#', '').toUpperCase();
    if (colors === undefined) return { text: INK, header: INK, headerText: 'FFFFFF', rows: ['F4F8F1', 'E7F0E8'], border: 'C8D9CB', series: PALETTE };
    if (!colors || typeof colors !== 'object' || Array.isArray(colors)) fail('colors 必須是物件。');
    for (const key of ['text', 'header', 'headerText', 'border']) {
        if (colors[key] !== undefined && !hex(colors[key])) fail(`colors.${key} 必須是 6 位色碼，例如 "#1F2933"。`);
    }
    for (const key of ['rows', 'series']) {
        if (colors[key] !== undefined && (!Array.isArray(colors[key]) || !colors[key].length || !colors[key].every(hex))) {
            fail(`colors.${key} 必須是 6 位色碼陣列。`);
        }
    }
    const text = colors.text ? clean(colors.text) : INK;
    return {
        text,
        header: colors.header ? clean(colors.header) : INK,
        headerText: colors.headerText ? clean(colors.headerText) : 'FFFFFF',
        rows: colors.rows ? colors.rows.map(clean) : ['F4F8F1', 'E7F0E8'],
        border: colors.border ? clean(colors.border) : 'C8D9CB',
        series: colors.series ? colors.series.map(clean) : PALETTE,
        // 只有明確指定時才改圖例與座標軸線，沒寫 colors 的圖表維持原樣
        legend: colors.text ? text : undefined,
        axisLine: colors.border ? clean(colors.border) : undefined
    };
}

function addTable(slide, { rows, columnWidths }, placement, fontSize, fontFace, fail, colors) {
    if (!Array.isArray(rows) || !Array.isArray(rows[0]) || rows[0].length === 0) {
        fail('rows 必須包含至少一列及一欄。');
    }
    const count = rows[0].length;
    if (!Array.isArray(columnWidths) && columnWidths !== undefined) fail('columnWidths 必須是欄寬權重陣列。');
    const widths = columnWidths || Array(count).fill(1);
    const totalWidth = widths.reduce((sum, value) => sum + value, 0);
    if (widths.length !== count || !widths.every(value => Number.isFinite(value) && value > 0) ||
        !Number.isFinite(totalWidth)) {
        fail('columnWidths 須為每欄提供一個正數。');
    }

    const cells = rows.map((row, i) => {
        if (!Array.isArray(row) || row.length !== count) fail(`rows 第 ${i + 1} 列欄數不一致。`);
        return row.map(cell => {
            const validText = typeof cell === 'string' && !INVALID_XML_TEXT.test(cell);
            if (cell !== null && !validText && !Number.isFinite(cell)) {
                fail(`rows 第 ${i + 1} 列含有無效儲存格，請使用字串、數字或 null。`);
            }
            return {
                text: cell === null ? '' : String(cell),
                options: {
                    bold: i === 0,
                    align: typeof cell === 'number' ? 'right' : 'left',
                    color: i === 0 ? colors.headerText : colors.text,
                    fill: { color: i === 0 ? colors.header : colors.rows[(i - 1) % colors.rows.length] }
                }
            };
        });
    });
    slide.addTable(cells, {
        ...placement, autoPage: false, fontFace, fontSize, valign: 'middle',
        border: { type: 'solid', color: colors.border, pt: 0.5 },
        margin: [0.08, 0.18, 0.08, 0.18],
        colW: widths.map(value => placement.w * (value / totalWidth)),
        rowH: placement.h / rows.length
    });
}

function addChart(slide, pres, kind, { categories, series }, placement, fontSize, fontFace, fail, colors) {
    const hasText = value => typeof value === 'string' && value.trim() && !INVALID_XML_TEXT.test(value);
    if (!Array.isArray(categories) || categories.length === 0 || !categories.every(hasText)) {
        fail('categories 必須是非空白的分類名稱陣列。');
    }
    if (!Array.isArray(series) || series.length === 0) fail('series 必須包含至少一組資料。');
    const data = series.map((entry, i) => {
        if (!entry || !hasText(entry.name) || !Array.isArray(entry.values) ||
            entry.values.length !== categories.length || !entry.values.every(Number.isFinite)) {
            fail(`series 第 ${i + 1} 組須有名稱，且每個分類須對應一個有限數值。`);
        }
        return {
            name: entry.name,
            labels: [...categories],
            // PptxGenJS 4.0.1 會把數字 0 當成空白儲存格；"0" 仍以數值型別寫入 XLSX。
            values: entry.values.map(value => value === 0 ? '0' : value)
        };
    });
    slide.addChart(kind === 'column' ? pres.ChartType.bar : pres.ChartType.line, data, {
        ...placement, chartColors: data.map((_, i) => colors.series[i % colors.series.length]),
        barDir: 'col', barGrouping: 'clustered',
        showLegend: series.length > 1, legendPos: 'b', showTitle: false,
        catAxisLabelFontFace: fontFace, valAxisLabelFontFace: fontFace, legendFontFace: fontFace,
        catAxisLabelFontSize: fontSize, valAxisLabelFontSize: fontSize, legendFontSize: fontSize,
        catAxisLabelColor: colors.text, valAxisLabelColor: colors.text, valAxisLabelFormatCode: 'General',
        lineSize: 2.5, lineDataSymbol: 'circle', lineDataSymbolSize: 6,
        valGridLine: { color: colors.border, size: 0.5 },
        ...(colors.legend && { legendColor: colors.legend }),
        ...(colors.axisLine && { catAxisLineColor: colors.axisLine, valAxisLineColor: colors.axisLine })
    });
}

module.exports = { addNativeDataObject };
