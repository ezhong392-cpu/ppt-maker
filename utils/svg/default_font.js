/**
 * SVG 文字沒寫 font-family 時的預設字型
 *
 * 編譯後的 PowerPoint 用 DEFAULT_FONT。預覽、設計檢查與編譯時量文字寬度也要用同一套字型
 * （電腦上沒有時退到其他黑體與系統無襯線字），否則瀏覽器預設的襯線字（Times）英數比較窄，
 * 預覽圖與「文字超出卡片」檢查會低估文字寬度，PowerPoint 裡卻超框。
 */
const DEFAULT_FONT = 'Microsoft JhengHei';
const DEFAULT_FONT_STACK = `"${DEFAULT_FONT}", "微軟正黑體", "PingFang TC", "Noto Sans CJK TC", "Noto Sans TC", sans-serif`;

/**
 * 直接開啟的 SVG 檔（預覽、設計檢查）：在根元素最前面加一段預設字型
 * 放在 @layer 裡，SVG 自己的 <style> 一律優先；根元素寫了 font-family 屬性時也不蓋過
 */
async function applyDefaultFont(page) {
    await page.evaluate(stack => {
        const root = document.documentElement;
        if (!root || root.localName !== 'svg') return;
        const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
        style.setAttribute('data-ppt-maker-default-font', '');
        style.textContent = `@layer ppt-maker-default { :root:not([font-family]) { font-family: ${stack}; } }`;
        root.insertBefore(style, root.firstChild);
    }, DEFAULT_FONT_STACK);
}

module.exports = { DEFAULT_FONT, DEFAULT_FONT_STACK, applyDefaultFont };
