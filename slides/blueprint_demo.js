/**
 * PPT-MASTER V2.2 Demo Slide: Hybrid Mastery (混合大師)
 * 職責：展示 V2.2 的畫布平衡演算法與底層氛圍噴繪能力。
 */
module.exports = {
  fillSlide: (renderer) => {
    // 🎭 V2.2 混合大師：只需提供內容，設計層次交給引擎與 DesignWisdom
    renderer.useBlueprint({
      title: "PPT-MASTER V2.2 混合大師架構",
      subtitle: "NotebookLM 級美學與 PPT 原生編輯權的完美共存",
      items: [
        "1. 內容鎖定：所有文字強制標記為 Native OOXML，保證 100% 可編輯。",
        "2. 氛圍收割：背景網格、流體塊與模糊陰影採 192 DPI 透明收割。",
        "3. 畫布平衡：DesignWisdom 會自動計算重心並將裝飾噴繪在互補位點。",
        "4. 真透明度：徹底解決 headless 渲染中的 alpha 通道黑底問題。"
      ]
    });

    // 手動添加一個毛玻璃面板示範 (Optional)
    renderer.glassPanel({
      id: 'demo-glass-card',
      x: 100, y: 850, w: 1720, h: 100,
      fill: { color: 'FFFFFF' },
      dataset: { role: 'status-bar' }
    });
  }
};
