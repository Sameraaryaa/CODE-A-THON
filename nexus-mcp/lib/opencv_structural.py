import sys
import os
import cv2
import numpy as np
import json

def analyze_page(image_path):
    img = cv2.imread(image_path)
    if img is None:
        return {"error": f"Failed to load image: {image_path}"}

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    height, width = gray.shape

    # 1. Detect Seals using Circular Hough Transform
    blurred = cv2.medianBlur(gray, 5)
    # Param 2 is the accumulator threshold for circle centers. Lower = more circles.
    circles = cv2.HoughCircles(
        blurred, 
        cv2.HOUGH_GRADIENT, 
        dp=1.2, 
        minDist=100, 
        param1=50, 
        param2=35, 
        minRadius=30, 
        maxRadius=120
    )
    seals_count = len(circles[0]) if circles is not None else 0

    # 2. Detect Signatures using Contour Analysis
    # Threshold to binary inverted (black text on white page becomes white contours on black background)
    _, thresh = cv2.threshold(gray, 180, 255, cv2.THRESH_BINARY_INV)
    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    signatures_count = 0
    paste_indicators = 0
    
    # 3. Check for rectangular boundaries around signatures (digital paste indicators)
    for c in contours:
        x, y, w, h = cv2.boundingRect(c)
        area = cv2.contourArea(c)
        
        # A signature contour usually has medium-high area and is near the bottom
        # Let's check contours representing signatures
        if 800 < area < 40000:
            signatures_count += 1
            
            # Check if this contour is highly rectangular (indicating a copy-paste bounding box)
            aspect_ratio = float(w) / h
            rect_area = w * h
            extent = float(area) / rect_area # Ratio of contour area to bounding rect area
            
            # Box-like signature border indicator
            # Digital paste boxes have very clean rectangularity (extent > 0.85 and aspect ratio 1 to 4)
            if extent > 0.82 and 0.8 < aspect_ratio < 4.0:
                paste_indicators += 1

    # 4. Check Font Consistency
    # Analyze height distribution of small text components (individual letters/words)
    letter_heights = []
    for c in contours:
        x, y, w, h = cv2.boundingRect(c)
        # Filter for typical printed text character dimensions
        if 5 < h < 40 and 2 < w < 40:
            letter_heights.append(h)
            
    font_inconsistent = False
    std_dev_heights = 0.0
    if len(letter_heights) > 15:
        std_dev_heights = float(np.std(letter_heights))
        # High variation in letter heights suggests multiple mismatched fonts
        if std_dev_heights > 8.0:
            font_inconsistent = True

    # 5. Check Layout Template Match
    # Verify margins and layout center of mass balance
    left_margin_pixels = 0
    right_margin_pixels = 0
    # Scan central row for first non-white pixel
    mid_y = height // 2
    row_pixels = thresh[mid_y, :]
    non_zero = np.nonzero(row_pixels)[0]
    if len(non_zero) > 0:
        left_margin_pixels = int(non_zero[0])
        right_margin_pixels = int(width - non_zero[-1])
        
    layout_mismatch = False
    # If margins are wildly asymmetric (e.g. left margin is 5x right margin), layout template is compromised
    if left_margin_pixels > 0 and right_margin_pixels > 0:
        ratio = float(left_margin_pixels) / right_margin_pixels
        if ratio < 0.15 or ratio > 6.0:
            layout_mismatch = True

    return {
        "seals_count": seals_count,
        "signatures_count": signatures_count,
        "paste_indicators": paste_indicators,
        "font_inconsistent": font_inconsistent,
        "std_dev_font_heights": std_dev_heights,
        "layout_mismatch": layout_mismatch,
        "left_margin": left_margin_pixels,
        "right_margin": right_margin_pixels
    }

def analyze_document_structure(image_paths, doc_type):
    page_results = []
    total_seals = 0
    total_signatures = 0
    total_paste_indicators = 0
    font_issues = 0
    layout_issues = 0

    for path in image_paths:
        res = analyze_page(path)
        if "error" in res:
            page_results.append(res)
            continue
            
        page_results.append(res)
        total_seals += res["seals_count"]
        total_signatures += res["signatures_count"]
        total_paste_indicators += res["paste_indicators"]
        if res["font_inconsistent"]:
            font_issues += 1
        if res["layout_mismatch"]:
            layout_issues += 1

    # Compute Structural Score (0 to 100)
    # Start at 100, apply deducts for suspicious structural elements
    score = 100
    
    # Check 1: Missing seals for deed/agreement/power of attorney
    if total_seals == 0 and doc_type in ["property deed", "rental agreement", "power of attorney", "court order"]:
        score -= 20
        
    # Check 2: Missing signatures
    if total_signatures == 0:
        score -= 25
        
    # Check 3: Digital paste signature boxes detected
    if total_paste_indicators > 0:
        score -= (total_paste_indicators * 30)
        
    # Check 4: Font consistency
    if font_issues > 0:
        score -= 15
        
    # Check 5: Layout asymmetry or mismatch
    if layout_issues > 0:
        score -= 15

    score = max(0, min(100, score))

    return {
        "structural_score": score,
        "total_seals": total_seals,
        "total_signatures": total_signatures,
        "total_paste_indicators": total_paste_indicators,
        "font_issues_pages": font_issues,
        "layout_issues_pages": layout_issues,
        "pages_analyzed": len(image_paths),
        "page_details": page_results
    }

if __name__ == "__main__":
    try:
        input_data = sys.stdin.read()
        payload = json.loads(input_data)
        
        image_paths = payload.get("image_paths", [])
        doc_type = payload.get("doc_type", "unknown")
        
        result = analyze_document_structure(image_paths, doc_type)
        print(json.dumps({"success": True, "data": result}))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)
