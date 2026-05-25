import sys
import os
import fitz  # PyMuPDF
import json
import uuid

def pdf_to_images(pdf_path, output_dir):
    if not os.path.exists(output_dir):
        os.makedirs(output_dir, exist_ok=True)
    
    doc = fitz.open(pdf_path)
    image_paths = []
    
    for page_num in range(doc.page_count):
        page = doc[page_num]
        pix = page.get_pixmap(dpi=150)
        image_name = f"page_{page_num}_{uuid.uuid4().hex[:8]}.jpg"
        image_path = os.path.join(output_dir, image_name)
        pix.save(image_path)
        image_paths.append(image_path)
        
    doc.close()
    return image_paths

if __name__ == "__main__":
    try:
        if len(sys.argv) < 3:
            print(json.dumps({"success": False, "error": "Missing arguments"}))
            sys.exit(1)
            
        pdf_path = sys.argv[1]
        output_dir = sys.argv[2]
        
        paths = pdf_to_images(pdf_path, output_dir)
        print(json.dumps({"success": True, "image_paths": paths}))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)
