/**
 * SVG 幾何工具函式庫 (SVG Helpers)
 * 提供純數學計算與 SVG 字串片段生成。
 */

const SVG_FILTERS = {
  neon: `
    <filter id="filter_neon">
      <feGaussianBlur stdDeviation="4" result="blur"/>
      <feComposite in="SourceGraphic" in2="blur" operator="over"/>
    </filter>`,
  stone: `
    <filter id="filter_stone">
      <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="4" result="noise"/>
      <feDiffuseLighting in="noise" lightingColor="#aaa" surfaceScale="2">
        <feDistantLight azimuth="45" elevation="60"/>
      </feDiffuseLighting>
    </filter>`,
  glass: `
    <filter id="filter_glass">
      <feGaussianBlur stdDeviation="2"/>
      <feColorMatrix type="saturate" values="1.5"/>
    </filter>`,
  glow: `
    <filter id="filter_glow">
      <feGaussianBlur stdDeviation="8" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>`
};

/**
 * 計算星形點座標
 */
function getStarPoints(cx, cy, outerR, innerR, numPoints) {
  let points = [];
  for (let i = 0; i < numPoints * 2; i++) {
    let r = i % 2 === 0 ? outerR : innerR;
    let angle = (Math.PI * i) / numPoints;
    let x = cx + r * Math.sin(angle);
    let y = cy - r * Math.cos(angle);
    points.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return points.join(' ');
}

/**
 * 生成齒輪路徑
 */
function getGearPath(cx, cy, outerR, innerR, numTeeth) {
  // 簡易實現：圓形與齒的組合路徑
  // TODO: 完整實作漸開線齒輪路徑
  return ''; 
}

const RENDER_MODE = {
  WEB_ASSET: 'web_asset',    // 截成 PNG → 可用 filter
  PPT_NATIVE: 'ppt_native',  // 直接嵌入 PPT → 禁用 filter
};

/**
 * 包裝 SVG 字串
 */
function wrapSVG(content, filterKey = null, mode = RENDER_MODE.WEB_ASSET) {
  if (mode === RENDER_MODE.PPT_NATIVE && filterKey) {
    console.warn(`[svg_helpers] WARN: filter "${filterKey}" 被略過（PPT_NATIVE 模式）`);
    filterKey = null; // 強制清除
  }

  const filterDef = filterKey ? SVG_FILTERS[filterKey] : '';
  const filterAttr = filterKey ? `filter="url(#filter_${filterKey})"` : '';
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
      <defs>${filterDef}</defs>
      <g ${filterAttr}>
        ${content}
      </g>
    </svg>`.trim();
}

module.exports = {
  RENDER_MODE,
  SVG_FILTERS,
  getStarPoints,
  getGearPath,
  wrapSVG
};
