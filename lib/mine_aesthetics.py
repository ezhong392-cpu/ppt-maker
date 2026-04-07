import os
import json
import hashlib
from pptx import Presentation

# 設定路徑
TEMPLATE_DIR = r'd:\project\ppt\簡報範本訓練集'
SKILL_DIR = r'd:\project\ppt\.agents\skills\ppt-master'
LOG_FILE = os.path.join(SKILL_DIR, 'references', 'ingested_samples.json')
INTELLIGENCE_FILE = os.path.join(SKILL_DIR, 'references', 'design-intelligence.md')

def calculate_hash(filepath):
    """計算檔案的 SHA-256 雜湊值"""
    sha256_hash = hashlib.sha256()
    with open(filepath, "rb") as f:
        for byte_block in iter(lambda: f.read(4096), b""):
            sha256_hash.update(byte_block)
    return sha256_hash.hexdigest()

def extract_design_info(filepath):
    """從 PPTX 中提取佈局與顏色 DNA"""
    try:
        prs = Presentation(filepath)
        info = {
            'slide_count': len(prs.slides),
            'layouts': [],
            'colors': []
        }
        
        # 提取佈局幾何 (以第一頁為樣本)
        if len(prs.slides) > 0:
            slide = prs.slides[0]
            for shape in slide.shapes:
                if shape.is_placeholder:
                    info['layouts'].append({
                        'type': str(shape.placeholder_format.type),
                        'left_in': shape.left.inches,
                        'top_in': shape.top.inches,
                        'width_in': shape.width.inches,
                        'height_in': shape.height.inches
                    })
        
        # 由於 python-pptx 難以直接讀取複雜 Theme XML，我們簡單抓取主要的字體顏色作為參考
        # 此處後續可由 VLM 進一步視覺校正
        return info
    except Exception as e:
        return {"error": str(e)}

def main():
    if not os.path.exists(LOG_FILE) or os.path.getsize(LOG_FILE) == 0:
        os.makedirs(os.path.dirname(LOG_FILE), exist_ok=True)
        log = {}
    else:
        try:
            with open(LOG_FILE, 'r', encoding='utf-8') as f:
                log = json.load(f)
        except (json.JSONDecodeError, Exception):
            log = {}

    files = [f for f in os.listdir(TEMPLATE_DIR) if f.endswith('.pptx')]
    new_data = []

    print(f"Checking {len(files)} templates...")

    for filename in files:
        filepath = os.path.join(TEMPLATE_DIR, filename)
        file_hash = calculate_hash(filepath)
        
        if log.get(filename) == file_hash:
            # print(f"Skipping {filename} (Already ingested)")
            continue
            
        print(f"Ingesting {filename}...")
        design_info = extract_design_info(filepath)
        new_data.append({
            'filename': filename,
            'hash': file_hash,
            'info': design_info
        })
        # 提取 PPTX 縮圖 (從 ZIP 中讀取 docProps/thumbnail.jpeg)
        try:
            import zipfile
            with zipfile.ZipFile(filepath, 'r') as z:
                thumb_path = 'docProps/thumbnail.jpeg'
                if thumb_path in z.namelist():
                    thumb_target = os.path.join(SKILL_DIR, 'references', 'thumbnails', f"{os.path.splitext(filename)[0]}.jpg")
                    os.makedirs(os.path.dirname(thumb_target), exist_ok=True)
                    with open(thumb_target, 'wb') as f:
                        f.write(z.read(thumb_path))
        except Exception:
            pass # 縮圖提取失敗不影響物理採樣

        log[filename] = file_hash

    # 更新 Log
    with open(LOG_FILE, 'w', encoding='utf-8') as f:
        json.dump(log, f, indent=4, ensure_ascii=False)

    if new_data:
        print(f"Mining complete. Found {len(new_data)} new templates.")
        # 此處僅作為紀錄，後續將產出設計字典
    else:
        print("No new templates found.")

if __name__ == "__main__":
    main()
