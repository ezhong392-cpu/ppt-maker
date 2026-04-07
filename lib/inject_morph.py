import os
import sys
import zipfile
import shutil
import lxml.etree as ET

def inject_morph_to_slide(xml_content):
    # XML Namespaces
    namespaces = {
        'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
        'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
        'p': 'http://schemas.openxmlformats.org/presentationml/2006/main'
    }
    
    # 解析 XML
    root = ET.fromstring(xml_content)
    
    # 檢查是否已有 transition 節點，若無則建立
    transition = root.find('p:transition', namespaces)
    if transition is None:
        # 下一個節點通常是 p:timing
        timing = root.find('p:timing', namespaces)
        transition = ET.Element('{http://schemas.openxmlformats.org/presentationml/2006/main}transition', spd="slow")
        if timing is not None:
            timing.addprevious(transition)
        else:
            root.append(transition)
            
    # 注入 Morph 標籤
    morph = ET.SubElement(transition, '{http://schemas.openxmlformats.org/presentationml/2006/main}morph')
    
    return ET.tostring(root, pretty_print=True, xml_declaration=True, encoding='UTF-8')

def process_pptx(input_path, output_path):
    temp_dir = "temp_pptx_unpack"
    if os.path.exists(temp_dir):
        shutil.rmtree(temp_dir)
    os.makedirs(temp_dir)
    
    # 1. 解壓縮
    with zipfile.ZipFile(input_path, 'r') as zip_ref:
        zip_ref.extractall(temp_dir)
    
    # 2. 修改所有 slide XML
    slides_dir = os.path.join(temp_dir, 'ppt', 'slides')
    for slide_file in os.listdir(slides_dir):
        if slide_file.endswith('.xml'):
            slide_path = os.path.join(slides_dir, slide_file)
            print(f"Injecting Morph to {slide_file}...")
            with open(slide_path, 'rb') as f:
                content = f.read()
            
            try:
                new_content = inject_morph_to_slide(content)
                with open(slide_path, 'wb') as f:
                    f.write(new_content)
            except Exception as e:
                print(f"Error processing {slide_file}: {e}")
    
    # 3. 重新封裝
    with zipfile.ZipFile(output_path, 'w', zipfile.ZIP_DEFLATED) as zip_ref:
        for root, dirs, files in os.walk(temp_dir):
            for file in files:
                file_path = os.path.join(root, file)
                arcname = os.path.relpath(file_path, temp_dir)
                zip_ref.write(file_path, arcname)
    
    shutil.rmtree(temp_dir)
    print(f"Successfully created: {output_path}")

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python inject_morph.py <input.pptx> <output.pptx>")
        sys.exit(1)
    
    input_file = sys.argv[1]
    output_file = sys.argv[2]
    process_pptx(input_file, output_file)
