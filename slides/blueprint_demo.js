/**
 * PPT-MASTER V2.1 Demo Slide: Blueprint Integration
 */
module.exports = {
  fillSlide: (renderer) => {
    // 🎭 V2.1 新美學邏輯：僅提供內容，座標交給藍圖
    renderer.useBlueprint({
      title: "PPT-MASTER V2.1 藍圖架構",
      subtitle: "解決 AI 2D 空間直覺缺失的終極方案",
      items: [
        "1. 特徵檢索：基於物件數量的 SQL 精準匹配",
        "2. 設計智慧：自動分配標題、副標與字級",
        "3. 狀態鎖定：瀏覽器實時座標收割與 1:1 鎖定",
        "4. 混血組裝：動態擴充插槽以適應任意長度內容"
      ]
    });

    // 依然支援傳統手動物件添加 (Layer 0 背景)
    renderer.rect({
      x: 0, y: 0, w: 1920, h: 1080,
      fill: { color: '0D1117' },
      layer: 0
    });
  }
};
