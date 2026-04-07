import zipfile
import re
import sys
import json
import os

def extract_colors(pptx_path):
    """
    解壓 PPTX 並提取主題色 (Theme Colors)
    """
    if not os.path.exists(pptx_path):
        return {"error": f"File not found: {pptx_path}"}

    try:
        with zipfile.ZipFile(pptx_path, 'r') as zip_ref:
            # 定義目標檔案: theme1.xml
            theme_path = 'ppt/theme/theme1.xml'
            if theme_path not in zip_ref.namelist():
                return {"error": "theme1.xml not found in PPTX"}

            with zip_ref.open(theme_path) as f:
                content = f.read().decode('utf-8')

                # 使用 Regex 尋找色彩定義 (clrScheme)
                # 每個色值通常在 <a:srgbClr val="XXXXXX"/> 或 <a:sysClr val="XXXXXX" .../>
                schemes = ["dk1", "lt1", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6"]
                colors = {}
                
                for s in schemes:
                    # 匹配標籤如 <a:accent1>...</a:accent1>
                    pattern = rf'<a:{s}>.*?val="([A-Fa-f0-9]{{6}})"'
                    match = re.search(pattern, content, re.DOTALL)
                    if match:
                        colors[s] = match.group(1).upper()
                    else:
                        colors[s] = "FFFFFF" # Default fallback

                return {
                    "status": "success",
                    "colors": {
                        "bg": colors["lt1"],
                        "primary": colors["accent1"],
                        "secondary": colors["dk1"],
                        "accent": colors["accent2"],
                        "accent3": colors["accent3"],
                        "accent4": colors["accent4"],
                        "accent5": colors["accent5"],
                        "accent6": colors["accent6"]
                    }
                }
    except Exception as e:
        return {"error": str(e)}

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No PPTX path provided"}))
        sys.exit(1)

    result = extract_colors(sys.argv[1])
    print(json.dumps(result, indent=2))
