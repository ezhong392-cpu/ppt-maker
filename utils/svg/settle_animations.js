/**
 * SVG 裡的 CSS 動畫（@keyframes 淡入、長條長出來）跳到播完的樣子，無限循環的（脈動、旋轉）取消。
 * 剛載入時是第 0 秒：淡入的卡片還是透明、位置偏移。預覽截圖、設計檢查與編譯都用同一段，結果才會一致
 */

// 在瀏覽器裡執行（page.evaluate／addScriptTag），不能用到外面的變數；回傳處理了幾個動畫
function settleAnimationsInPage() {
    if (typeof document.getAnimations !== 'function') return 0;
    const animations = document.getAnimations();
    for (const a of animations) {
        try {
            const timing = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
            if (timing && Number.isFinite(timing.endTime)) a.finish(); else a.cancel();
        } catch (e) {
            try { a.cancel(); } catch (e2) {}
        }
    }
    return animations.length;
}

async function settleAnimations(page) {
    return page.evaluate(settleAnimationsInPage);
}

// 編譯時在頁面放一份，給轉換流程在搬動、複製元素（動畫會重播）之後再呼叫
async function installSettleAnimations(page) {
    await page.addScriptTag({ content: `window.__pptMakerSettleAnimations = ${settleAnimationsInPage.toString()};` });
}

module.exports = { settleAnimations, installSettleAnimations, settleAnimationsInPage };
