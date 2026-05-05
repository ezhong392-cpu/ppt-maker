import os
from pptx import Presentation
import json

def learn_syntax(pptx_path):
    if not os.path.exists(pptx_path):
        return None
    
    prs = Presentation(pptx_path)
    patterns = {
        "filename": os.path.basename(pptx_path),
        "typography_rules": [],
        "shape_patterns": [],
        "connector_styles": []
    }
    
    for slide in prs.slides:
        for shape in slide.shapes:
            # 學習文字規律
            if hasattr(shape, "text_frame") and shape.text:
                for paragraph in shape.text_frame.paragraphs:
                    if paragraph.runs:
                        run = paragraph.runs[0]
                        patterns["typography_rules"].append({
                            "text_sample": shape.text[:20],
                            "font_size_pt": run.font.size.pt if run.font.size else None,
                            "is_bold": run.font.bold,
                            "color": str(run.font.color.rgb) if hasattr(run.font.color, 'rgb') else None
                        })
            
            # 學習形狀規律
            if shape.shape_type == 1: # AUTO_SHAPE
                patterns["shape_patterns"].append({
                    "name": shape.name,
                    "w_in": shape.width.inches,
                    "h_in": shape.height.inches,
                    "fill_type": str(shape.fill.type) if hasattr(shape.fill, 'type') else None
                })
                
            # 學習連接線規律
            if shape.shape_type == 4: # CONNECTOR
                patterns["connector_styles"].append({
                    "begin_cap": shape.connector_format.begin_arrowhead_style if hasattr(shape.connector_format, 'begin_arrowhead_style') else None,
                    "end_cap": shape.connector_format.end_arrowhead_style if hasattr(shape.connector_format, 'end_arrowhead_style') else None
                })

    return patterns

targets = [
    r"d:\project\ppt\簡報範本訓練集\SlideMembers_OurMilestonesFreePowerPointSlide-KeyAchievementsOverview_PW_15332.pptx",
    r"d:\project\ppt\簡報範本訓練集\SlideMembers_CompanyValuationwithPerformanceMetrics-FreePowerPointSlide_PW_15335.pptx"
]

results = []
for t in targets:
    res = learn_syntax(t)
    if res: results.append(res)

with open(r'd:\project\ppt\.agents\skills\ppt-maker\scratch\syntax_knowledge.json', 'w', encoding='utf-8') as f:
    json.dump(results, f, indent=4, ensure_ascii=False)

print(f"✅ 語法學習完成，已存入 scratch/syntax_knowledge.json")
