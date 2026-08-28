import os
import json
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE, PP_PLACEHOLDER
from pptx.util import Inches

def get_placeholder_name(ph_type):
    # Mapping placeholder types to human readable names
    for name, value in PP_PLACEHOLDER.__members__.items():
        if value == ph_type:
            return name
    return "UNKNOWN"

def analyze_pptx(file_path):
    print(f"Analyzing: {os.path.basename(file_path)}")
    try:
        prs = Presentation(file_path)
    except Exception as e:
        print(f"Error loading {file_path}: {e}")
        return None

    # Get slide dimensions (usually 16:9 or 4:3)
    slide_width = prs.slide_width
    slide_height = prs.slide_height
    aspect_ratio = slide_width / slide_height

    templates_data = []

    for i, slide in enumerate(prs.slides):
        slide_info = {
            "slide_index": i,
            "layout_name": slide.slide_layout.name,
            "shapes": []
        }

        for shape in slide.shapes:
            shape_data = {
                "id": shape.shape_id,
                "name": shape.name,
                "type": str(shape.shape_type),
                "is_placeholder": shape.is_placeholder,
                "left": shape.left / slide_width, # Normalized to 0-1
                "top": shape.top / slide_height,
                "width": shape.width / slide_width,
                "height": shape.height / slide_height,
                "rotation": shape.rotation
            }

            if shape.is_placeholder:
                shape_data["placeholder_type"] = get_placeholder_name(shape.placeholder_format.type)
            
            # Text properties if applicable
            if shape.has_text_frame:
                shape_data["has_text"] = True
                # Could extract font size/color if needed for deeper mining
            
            slide_info["shapes"].append(shape_data)
        
        templates_data.append(slide_info)

    return {
        "filename": os.path.basename(file_path),
        "dimensions": {"w": slide_width, "h": slide_height, "ratio": aspect_ratio},
        "slides": templates_data
    }

def main():
    folder_path = r"d:\project\ppt\簡報範本訓練集"
    output_path = r"d:\project\ppt\antigravity\template_coordinates_db.json"
    
    all_templates = []
    
    if not os.path.exists(folder_path):
        print(f"Folder not found: {folder_path}")
        return

    for filename in os.listdir(folder_path):
        if filename.endswith(".pptx") and not filename.startswith("~$"):
            file_path = os.path.join(folder_path, filename)
            result = analyze_pptx(file_path)
            if result:
                all_templates.append(result)

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(all_templates, f, indent=4, ensure_ascii=False)
    
    print(f"Successfully mined {len(all_templates)} templates. Data saved to {output_path}")

if __name__ == "__main__":
    main()
