export const CARD_DATABASE: any = {
  A1: {
    card_id: "A1",
    type: "AADHAAR",
    verdict_expected: "GENUINE",
    fraud_type: null,
    print_details: {
      name: "Rajesh Kumar Sharma",
      aadhaar_number: "4521 8736 9012",
      dob: "15/08/1985",
      gender: "Male",
      address: "42, 3rd Cross, Jayanagar, Bengaluru - 560041"
    },
    nfc_records: {
      TYPE: "AADHAAR",
      NAME: "Rajesh Kumar Sharma",
      ID: "4521 8736 9012",
      DOB: "15/08/1985",
      GENDER: "MALE",
      STATUS: "VALID",
      VALID_TILL: "31/12/2045"
    },
    qr_records: {
      NAME: "Rajesh Kumar Sharma",
      ID: "4521 8736 9012",
      DOB: "15/08/1985",
      DOC_TYPE: "AADHAAR",
      ISSUED: "12/03/2018"
    }
  },
  A2: {
    card_id: "A2",
    type: "AADHAAR",
    verdict_expected: "FRAUD",
    fraud_type: "NAME_MISMATCH",
    print_details: {
      name: "Priya Nair",
      aadhaar_number: "9021 3482 1104",
      dob: "12/03/1992",
      gender: "Female",
      address: "88, HSR Layout, Sector 3, Bengaluru - 560102"
    },
    nfc_records: {
      TYPE: "AADHAAR",
      NAME: "Priya Nair",
      ID: "9021 3482 1104",
      DOB: "12/03/1992",
      GENDER: "FEMALE",
      STATUS: "VALID",
      VALID_TILL: "31/12/2038"
    },
    qr_records: {
      NAME: "Meera Pillai", // Different name in QR! Mismatch recorded!
      ID: "9021 3482 1104",
      DOB: "12/03/1992",
      DOC_TYPE: "AADHAAR",
      ISSUED: "15/07/2019"
    }
  },
  A3: {
    card_id: "A3",
    type: "AADHAAR",
    verdict_expected: "FRAUD",
    fraud_type: "OCR_MISMATCH",
    print_details: {
      name: "Vikram Nair", // OCR check mismatch vs NFC/QR
      aadhaar_number: "1122 3344 5566",
      dob: "05/05/1975",
      gender: "Male",
      address: "12, Indiranagar Double Road, Bengaluru - 560038"
    },
    nfc_records: {
      TYPE: "AADHAAR",
      NAME: "Amit Sharma",
      ID: "1122 3344 5566",
      DOB: "05/05/1975",
      GENDER: "MALE",
      STATUS: "VALID",
      VALID_TILL: "31/12/2040"
    },
    qr_records: {
      NAME: "Amit Sharma",
      ID: "1122 3344 5566",
      DOB: "05/05/1975",
      DOC_TYPE: "AADHAAR",
      ISSUED: "01/01/2015"
    }
  },
  P1: {
    card_id: "P1",
    type: "PAN",
    verdict_expected: "GENUINE",
    fraud_type: null,
    print_details: {
      name: "Deepa Menon",
      pan_number: "APYPD9876Z",
      dob: "20/11/1990",
      father_name: "Gopal Menon"
    },
    nfc_records: {
      TYPE: "PAN",
      NAME: "Deepa Menon",
      ID: "APYPD9876Z",
      DOB: "20/11/1990",
      STATUS: "VALID",
      VALID_TILL: "31/12/2050",
      FATHER_NAME: "Gopal Menon"
    },
    qr_records: {
      NAME: "Deepa Menon",
      ID: "APYPD9876Z",
      DOB: "20/11/1990",
      DOC_TYPE: "PAN",
      FATHER_NAME: "Gopal Menon"
    }
  },
  P2: {
    card_id: "P2",
    type: "PAN",
    verdict_expected: "FRAUD",
    fraud_type: "NAME_MISMATCH",
    print_details: {
      name: "Karthik Rajan",
      pan_number: "BPYPK4321A",
      dob: "18/06/1988",
      father_name: "Rajan Iyer"
    },
    nfc_records: {
      TYPE: "PAN",
      NAME: "Karthik Rajan",
      ID: "BPYPK4321A",
      DOB: "18/06/1988",
      STATUS: "VALID",
      VALID_TILL: "31/12/2045",
      FATHER_NAME: "Rajan Iyer"
    },
    qr_records: {
      NAME: "Suresh Rajan", // Different name in QR! Mismatch!
      ID: "BPYPK4321A",
      DOB: "18/06/1988",
      DOC_TYPE: "PAN",
      FATHER_NAME: "Rajan Iyer"
    }
  },
  P3: {
    card_id: "P3",
    type: "PAN",
    verdict_expected: "FRAUD",
    fraud_type: "OCR_MISMATCH",
    print_details: {
      name: "Meena Patel", // OCR printed name mismatch vs NFC/QR
      pan_number: "CPYPL5678B",
      dob: "25/12/1983",
      father_name: "Dinesh Patel"
    },
    nfc_records: {
      TYPE: "PAN",
      NAME: "Lakshmi Patel",
      ID: "CPYPL5678B",
      DOB: "25/12/1983",
      STATUS: "VALID",
      VALID_TILL: "31/12/2048",
      FATHER_NAME: "Dinesh Patel"
    },
    qr_records: {
      NAME: "Lakshmi Patel",
      ID: "CPYPL5678B",
      DOB: "25/12/1983",
      DOC_TYPE: "PAN",
      FATHER_NAME: "Dinesh Patel"
    }
  }
};

export const LEGAL_DOCUMENTS: any = {
  DOC1: {
    doc_id: "DOC1",
    type: "PROPERTY_DEED",
    verdict_expected: "GENUINE",
    title: "Genuine Whitefield Property Deed",
    description: "Verified stamp duty challan, valid buyer/vendor signature stroke pressure, and fully matching title registration database indices.",
    value: "Rs 48,00,000",
    challan: "Rs 2,40,000 (Karnataka State Challan valid)",
    findings: [
      "Stamp duty values verify correctly under Circle Rate standards",
      "Signature dynamics show natural stroke pressure and flow",
      "Registered indices perfectly match the sub-registrar database ledger"
    ],
    risk_level: "low",
    fraud_score: 12
  },
  DOC2: {
    doc_id: "DOC2",
    type: "PROPERTY_DEED",
    verdict_expected: "FORGED",
    title: "Forged HSR Property Deed",
    description: "Highly suspicious deed containing vendor name mismatch on internal pages, digitally copied signatures, fabricated challan codes, and undervaluation of circular rate.",
    value: "Rs 18,00,000 (Grossly undervalued, circle rate demands Rs 35L)",
    challan: "Rs 90,000 (Fabricated challan serial format)",
    findings: [
      "CRITICAL: Mismatch in vendor registration name between Page 1 and Page 3",
      "HIGH: Signature analysis reveals edge-aliasing indicating digital copy-paste duplication",
      "HIGH: Challan identification code fails validation checks on K-Vikas database",
      "MEDIUM: Document value is 48% below minimum localized circle rate requirement"
    ],
    risk_level: "high",
    fraud_score: 88,
    consequence: "Illegal possession acquisition, Property Title Theft",
    ipc_sections: ["IPC 420 (Cheating)", "IPC 467 (Forgery of valuable security)", "IPC 468 (Forgery for cheating)"]
  },
  DOC3: {
    doc_id: "DOC3",
    type: "RENTAL_AGREEMENT",
    verdict_expected: "GENUINE",
    title: "Genuine Whitefield 2 BHK Rental Agreement",
    description: "Perfect e-stamp certificate, correct circle rates, valid lease dates, and matching tenant/landlord signatures.",
    findings: [
      "E-stamp duty certificate successfully validated via central treasury online gateway",
      "Stamp value perfectly matches the tenancy duration requirements",
      "Landlord (Radha) and Tenant (Vikram) signatures verified as genuine"
    ],
    risk_level: "low",
    fraud_score: 8
  },
  DOC4: {
    doc_id: "DOC4",
    type: "RENTAL_AGREEMENT",
    verdict_expected: "FORGED",
    title: "Altered Indiranagar 1 BHK Rental Agreement",
    description: "Tenant uploaded lease contract utilizing e-stamp duty certificate from another state, containing digitally copy-pasted signatures, and unrealistic Rent value.",
    findings: [
      "CRITICAL: e-Stamp paper certificate issued by Maharashtra state for a property registered in Bengaluru, Karnataka",
      "HIGH: Stroke aliasing and copy borders detected on Landlord signature boundaries",
      "MEDIUM: Unrealistic rent value (Rs 45,000 for 1 BHK) without local market parity"
    ],
    risk_level: "high",
    fraud_score: 92,
    consequence: "Fabricated tenancy certificate, Rental scamming",
    ipc_sections: ["IPC 465 (Forgery)", "IPC 468 (Forgery for cheating)", "IPC 471 (Using forged document as genuine)"]
  },
  DOC5: {
    doc_id: "DOC5",
    type: "AFFIDAVIT",
    verdict_expected: "GENUINE",
    title: "Genuine Inheritance Affidavit",
    description: "Inheritance declaration by Ananya Subramaniam. Verified notary license credentials and proper stamp duty register entry.",
    findings: [
      "Notary public seal and license registration code verified as active and valid",
      "Stamp duty register number matches the localized judicial entry indices",
      "Declarant signature conforms to historical bank register samples"
    ],
    risk_level: "low",
    fraud_score: 14
  },
  DOC6: {
    doc_id: "DOC6",
    type: "EMPLOYMENT_CONTRACT",
    verdict_expected: "FORGED",
    title: "Forged TCS Employment Offer Letter",
    description: "Forged appointment contract containing pasted HR signature, fake oval corporate seal, and implausible salary packages.",
    findings: [
      "CRITICAL: Digital overlay analysis reveals HR signature is pasted over the document boundary",
      "HIGH: Corporate seal is a digital reproduction failing high-resolution detail match",
      "HIGH: CTC structure of Rs 45,00,000 for a junior position is statistically highly anomalous"
    ],
    risk_level: "high",
    fraud_score: 85,
    consequence: "Corporate employment fraud, Salary fabrication",
    ipc_sections: ["IPC 465 (Forgery)", "IPC 468 (Forgery for cheating)", "IPC 471 (Using forged document as genuine)"]
  }
};

export const VERIFICATION_RULES: any = {
  CHECK_1: "NFC Data Integrity Check: Validates the SHA-256 local hash signature derived from Name, ID, DOB, and Status.",
  CHECK_2: "Cross-Device Data Normalization Check: Validates that NFC records, OCR print, and decrypted QR records match exactly.",
  CHECK_3: "Cryptographic Certificate Decryption Check: Audits the digital signature of the issuing authority.",
  CHECK_4: "OCR Document Text Analysis Check: Validates name matching using OpenCV structural analysis.",
  CHECK_5: "Document Validity & Lifecycle Audit: Audits expiration dates and status registration records.",
  CHECK_6: "Circle Rate & Challan Identification Audit: Audits legal document stamp duties, circular values, and sub-registrar indices."
};

// Core Demo Simulation Functions
export const runDemoVerification = async (cardId: string): Promise<any> => {
  return new Promise((resolve) => {
    setTimeout(() => {
      const card = CARD_DATABASE[cardId];
      if (!card) {
        resolve({ success: false, error: "Card not found" });
        return;
      }
      
      const checks: any = {
        nfc_vs_qr: cardId !== "A2" && cardId !== "P2",
        nfc_vs_ocr: cardId !== "A3" && cardId !== "P3",
        qr_vs_ocr: cardId !== "A3" && cardId !== "P3",
        id_match: true,
        status_valid: cardId !== "A3",
        hash_valid: cardId !== "A2"
      };
      
      const failedChecks = [];
      if (!checks.nfc_vs_qr) failedChecks.push("NFC vs QR name mismatch");
      if (!checks.nfc_vs_ocr) failedChecks.push("NFC vs OCR printed name mismatch");
      if (!checks.qr_vs_ocr) failedChecks.push("QR vs OCR printed name mismatch");
      if (!checks.hash_valid) failedChecks.push("NFC cryptographic hash integrity mismatch");
      
      resolve({
        success: true,
        verdict: card.verdict_expected,
        fraud_score: card.verdict_expected === "GENUINE" ? 5 : 94,
        fraud_type: card.fraud_type,
        failed_checks: failedChecks,
        checks: checks,
        case_id: "CASE-" + Math.floor(Math.random() * 100000),
        timestamp: new Date().toISOString()
      });
    }, 2500);
  });
};

export const runDemoDocumentAnalysis = async (docId: string): Promise<any> => {
  return new Promise((resolve) => {
    setTimeout(() => {
      const doc = LEGAL_DOCUMENTS[docId];
      if (!doc) {
        resolve({ success: false, error: "Document not found" });
        return;
      }
      resolve({
        success: true,
        verdict: doc.verdict_expected,
        fraud_score: doc.fraud_score,
        document_type: doc.type,
        findings: doc.findings,
        consequence: doc.consequence,
        ipc_sections: doc.ipc_sections || [],
        case_id: "CASE-" + Math.floor(Math.random() * 100000),
        timestamp: new Date().toISOString()
      });
    }, 2500);
  });
};
