import sys
import os
import json
import re

def process_card_ocr(image_path, doc_type):
    try:
        import cv2
        import numpy as np
        import pytesseract
    except ImportError as e:
        return {"success": False, "error": f"Missing python dependency: {str(e)}"}

    if not os.path.exists(image_path):
        return {"success": False, "error": f"Image file not found: {image_path}"}

    try:
        # Load image
        img = cv2.imread(image_path)
        if img is None:
            return {"success": False, "error": "Failed to read image with OpenCV"}

        h, w, _ = img.shape

        # Grayscale conversion
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

        # CLAHE (Contrast Limited Adaptive Histogram Equalization)
        clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
        gray = clahe.apply(gray)

        # Adaptive thresholding
        thresh = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]

        # Tesseract configurations
        # Aadhaar config = --psm 6 (assume uniform block of text), lang = eng+hin
        # PAN config = --psm 7 (assume single text line) or psm 6, lang = eng
        ocr_name = ""
        confidence = 0.0

        if doc_type.upper() == "AADHAAR":
            # For Aadhaar: Crop middle-right region if high quality, otherwise run full card
            # Middle-right region: y from 0.25 to 0.70, x from 0.40 to 0.95
            y1, y2 = int(h * 0.25), int(h * 0.70)
            x1, x2 = int(w * 0.40), int(w * 0.95)
            cropped = thresh[y1:y2, x1:x2]

            # Run Tesseract OCR on cropped region
            try:
                custom_config = r'--psm 6'
                text = pytesseract.image_to_string(cropped, lang='eng+hin', config=custom_config)
            except Exception:
                # Fallback to full image
                custom_config = r'--psm 6'
                text = pytesseract.image_to_string(thresh, lang='eng+hin', config=custom_config)

            # Extract name: Look for name line.
            # In Aadhaar, the name is typically the first major line in English/Hindi
            # after the banner and below the photo region.
            lines = [line.strip() for line in text.split('\n') if line.strip()]
            candidate_names = []
            for line in lines:
                # Remove common Aadhaar noise
                clean = re.sub(r'[^a-zA-Z\s]', '', line).strip()
                if len(clean) > 8 and not any(k in clean.upper() for k in ["GOVERNMENT", "INDIA", "UNIQUE", "AUTHORITY", "UIDAI", "MALE", "FEMALE", "YEAR", "DOB", "FATHER"]):
                    # Check if it has a sensible name length and is uppercase-led
                    if re.match(r'^[A-Z][a-z]+(\s[A-Z][a-z]+)+$', clean):
                        candidate_names.append(clean)
                    elif clean.isupper() and len(clean.split()) >= 2:
                        candidate_names.append(clean)

            if candidate_names:
                ocr_name = candidate_names[0]
                confidence = 88.0
            else:
                # Final regex search on raw lines
                for line in lines:
                    clean = re.sub(r'[^a-zA-Z\s]', '', line).strip()
                    if len(clean) > 5 and not any(k in clean.upper() for k in ["GOVERNMENT", "INDIA", "MALE", "FEMALE", "DOB"]):
                        ocr_name = clean
                        confidence = 70.0
                        break

        elif doc_type.upper() == "PAN":
            # For PAN: Center region contains name, father's name, DOB.
            # Crop center region: y from 0.25 to 0.75, x from 0.10 to 0.90
            y1, y2 = int(h * 0.25), int(h * 0.75)
            x1, x2 = int(w * 0.10), int(w * 0.90)
            cropped = thresh[y1:y2, x1:x2]

            try:
                custom_config = r'--psm 6'
                text = pytesseract.image_to_string(cropped, lang='eng', config=custom_config)
            except Exception:
                custom_config = r'--psm 6'
                text = pytesseract.image_to_string(thresh, lang='eng', config=custom_config)

            # PAN cards have names in ALL CAPS. Usually name is the first line or under "Name" title.
            lines = [line.strip() for line in text.split('\n') if line.strip()]
            candidate_names = []
            for line in lines:
                clean = re.sub(r'[^a-zA-Z\s]', '', line).strip()
                if clean.isupper() and len(clean.split()) >= 2:
                    if not any(k in clean for k in ["INCOME", "TAX", "DEPARTMENT", "GOVT", "INDIA", "CARD", "PERMANENT", "ACCOUNT", "NUMBER"]):
                        candidate_names.append(clean)

            if candidate_names:
                ocr_name = candidate_names[0]
                confidence = 90.0
            else:
                for line in lines:
                    clean = re.sub(r'[^a-zA-Z\s]', '', line).strip()
                    if len(clean) > 5:
                        ocr_name = clean.upper()
                        confidence = 70.0
                        break

        # Post-processing: clean ocr_name
        ocr_name = re.sub(r'\s+', ' ', ocr_name).strip()

        return {
            "success": True,
            "ocr_name": ocr_name,
            "confidence": confidence,
            "raw_text": text if 'text' in locals() else ""
        }

    except Exception as e:
        return {"success": False, "error": f"OCR extraction error: {str(e)}"}

if __name__ == "__main__":
    # Accept JSON input via stdin
    try:
        input_data = json.loads(sys.stdin.read())
        image_path = input_data.get("image_path")
        doc_type = input_data.get("doc_type", "AADHAAR")
        
        result = process_card_ocr(image_path, doc_type)
        print(json.dumps(result))
    except Exception as e:
        print(json.dumps({"success": False, "error": f"Script execution failed: {str(e)}"}))
