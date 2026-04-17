import os
import json
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE
import math

class AestheticMiner:
    def __init__(self, folder_path):
        self.folder_path = folder_path
        self.archetypes = {
            "themes": {},
            "anchors": []
        }

    def analyze_pptx(self, file_path):
        print(f"💎 Analyzing Aesthetic DNA: {os.path.basename(file_path)}")
        try:
            prs = Presentation(file_path)
        except Exception as e:
            print(f"❌ Error: {e}")
            return

        for slide in prs.slides:
            # 1. 密度分析 (Density Analysis)
            shape_count = len(slide.shapes)
            
            # 2. 提取物件樣式與引力關係
            for shape in slide.shapes:
                style = self.extract_style(shape)
                if style:
                    theme_name = os.path.basename(file_path).split('.')[0]
                    if theme_name not in self.archetypes["themes"]:
                        self.archetypes["themes"][theme_name] = []
                    self.archetypes["themes"][theme_name].append(style)

                # 3. 計算錨點引力 (Anchor Gravity)
                # 簡單邏輯：如果一個小形狀與一個大文字框重疊或鄰近，則建立錨點
                if shape.shape_type == MSO_SHAPE_TYPE.AUTO_SHAPE and not shape.has_text_frame:
                    anchor = self.find_anchor(shape, slide.shapes)
                    if anchor:
                        self.archetypes["anchors"].append(anchor)

    def extract_style(self, shape):
        """提取四層疊加樣式參數"""
        style = {
            "name": shape.name,
            "type": str(shape.shape_type),
            "layers": {}
        }
        
        # L2_Base: 填充
        try:
            if hasattr(shape, 'fill') and shape.fill.type is not None:
                style["layers"]["L2_Base"] = {"color": str(shape.fill.fore_color.rgb) if hasattr(shape.fill.fore_color, 'rgb') else "Inherit"}
        except: pass

        # L4_Shadow: 陰影 (需讀取 XML 較準確，python-pptx 支援有限)
        # 這裡先紀錄佔位，實際上 core 會根據範本 ID 進行匹配
        return style

    def find_anchor(self, deco_shape, all_shapes):
        """尋找裝飾物的衛星錨點"""
        for target in all_shapes:
            if target.has_text_frame and target.name != deco_shape.name:
                # 計算相對位移
                dx = (deco_shape.left - target.left) / target.width
                dy = (deco_shape.top - target.top) / target.height
                if abs(dx) < 1.5 and abs(dy) < 1.5: # 鄰近判斷
                    return {
                        "deco": deco_shape.name,
                        "anchor_to": target.name,
                        "offset_x": f"{dx:.2f}w",
                        "offset_y": f"{dy:.2f}h"
                    }
        return None

    def save(self, output_path):
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(self.archetypes, f, indent=4, ensure_ascii=False)
        print(f"✅ Aesthetic Archetypes saved to {output_path}")

if __name__ == "__main__":
    miner = AestheticMiner(r"D:\project\ppt\簡報範本訓練集")
    # 這裡演示掃描兩個具代表性的範本
    files = [
        r"D:\project\ppt\簡報範本訓練集\Drone Technologyppttemplatesfreedownload_PW_19728.pptx",
        r"D:\project\ppt\簡報範本訓練集\Financial Centrefreecreativeppttemplates_PW_20621.pptx"
    ]
    for f in files:
        if os.path.exists(f):
            miner.analyze_pptx(f)
    
    output = r"d:\project\ppt\.agents\skills\ppt-master\references\ooxml_db\05_Data_Mapping_Nodes\aesthetic_archetypes.json"
    miner.save(output)
