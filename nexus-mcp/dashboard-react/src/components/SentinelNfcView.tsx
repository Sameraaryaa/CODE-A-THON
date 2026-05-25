import { useState, useEffect, useCallback } from 'react'
import { CARD_DATABASE } from '../data/sentinelSeedData'

interface SentinelNfcViewProps {
  sentinelState: any;
  updateState: (updates: any) => Promise<void>;
  wsConnected: boolean;
}

export default function SentinelNfcView({ sentinelState, updateState, wsConnected }: SentinelNfcViewProps) {
  const [successName, setSuccessName] = useState<string | null>(null)
  const [nfcError, setNfcError] = useState<{ type: string; msg: string } | null>(null)
  const [flashSuccess, setFlashSuccess] = useState(false)
  const [isReadingNfc, setIsReadingNfc] = useState(false)
  const [nfcScanningActive, setNfcScanningActive] = useState(false)
  const [deckMode, setDeckMode] = useState<'SIMULATE' | 'WRITE'>('SIMULATE')
  const [writeStatus, setWriteStatus] = useState<string | null>(null)

  const stateVal = sentinelState?.scanning_state || "IDLE"
  const currentMode = sentinelState?.current_mode || "AADHAAR"
  const currentSessionId = sentinelState?.current_session_id || ""

  // Cryptographic SHA-256 for local NEXUS_HASH matching
  const sha256 = async (message: string) => {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex.substring(0, 8).toUpperCase();
  };

  const handleNfcRead = useCallback(async (nfcData: any) => {
    try {
      setIsReadingNfc(true);
      setNfcError(null);

      // 1. CHECK A: STATUS Validation
      const status = (nfcData.STATUS || "").toUpperCase();
      if (status === "EXPIRED") {
        setNfcError({ type: "EXPIRED", msg: "EXPIRED DOCUMENT" });
        await updateState({
          scanning_state: "RESULT",
          verification_result: {
            verdict: "FRAUD",
            fraud_score: 95,
            fraud_type: "DOCUMENT_EXPIRED",
            failed_checks: ["NFC Document Expired"],
            checks: {
              nfc_vs_qr: false, nfc_vs_ocr: false, qr_vs_ocr: false,
              id_match: false, status_valid: false, hash_valid: true
            },
            case_id: currentSessionId,
            timestamp: new Date().toISOString()
          }
        });
        setIsReadingNfc(false);
        return;
      }

      if (status === "REVOKED") {
        setNfcError({ type: "REVOKED", msg: "REVOKED DOCUMENT" });
        await updateState({
          scanning_state: "RESULT",
          verification_result: {
            verdict: "FRAUD",
            fraud_score: 97,
            fraud_type: "DOCUMENT_REVOKED",
            failed_checks: ["NFC Document Revoked"],
            checks: {
              nfc_vs_qr: false, nfc_vs_ocr: false, qr_vs_ocr: false,
              id_match: false, status_valid: false, hash_valid: true
            },
            case_id: currentSessionId,
            timestamp: new Date().toISOString()
          }
        });
        setIsReadingNfc(false);
        return;
      }

      // 2. CHECK B: Compute & Verify NEXUS_HASH locally
      const hashSource = `${nfcData.NAME}|${nfcData.ID}|${nfcData.DOB}|${nfcData.STATUS}|${nfcData.VALID_TILL}`;
      const computedHash = await sha256(hashSource);
      const isHashValid = computedHash === (nfcData.NEXUS_HASH || "").toUpperCase();

      if (!isHashValid) {
        setNfcError({ type: "TAMPERED", msg: "NFC DATA TAMPERED" });
        await updateState({
          scanning_state: "RESULT",
          verification_result: {
            verdict: "FRAUD",
            fraud_score: 99,
            fraud_type: "NFC_DATA_TAMPERED",
            failed_checks: ["NFC cryptographic hash integrity mismatch"],
            checks: {
              nfc_vs_qr: false, nfc_vs_ocr: false, qr_vs_ocr: false,
              id_match: false, status_valid: true, hash_valid: false
            },
            case_id: currentSessionId,
            timestamp: new Date().toISOString()
          }
        });
        setIsReadingNfc(false);
        return;
      }

      // If all NFC checks pass
      setSuccessName(nfcData.NAME);
      setFlashSuccess(true);

      // Write results to Firebase /nfc_result and update state
      await updateState({
        nfc_result: {
          ...nfcData,
          computed_hash: computedHash,
          timestamp: Date.now(),
          session_id: currentSessionId
        },
        scanning_state: "CAMERA_WAIT"
      });

      setTimeout(() => {
        setFlashSuccess(false);
        setSuccessName(null);
      }, 3500);

    } catch (e: any) {
      setNfcError({ type: "ERROR", msg: e.message || "Failed to process NFC card" });
    } finally {
      setIsReadingNfc(false);
    }
  }, [currentSessionId, updateState]);

  // NDEF Web NFC Reader Setup
  useEffect(() => {
    if (stateVal !== "NFC_WAIT" || !('NDEFReader' in window)) {
      setNfcScanningActive(false);
      return;
    }

    let ndef: any = null;
    let active = true;

    const startScan = async () => {
      try {
        ndef = new (window as any).NDEFReader();
        await ndef.scan();
        if (active) setNfcScanningActive(true);
        ndef.onreading = (event: any) => {
          if (!active) return;
          try {
            const decoder = new TextDecoder();
            for (const record of event.message.records) {
              const rawPayload = decoder.decode(record.data);
              const jsonMatch = rawPayload.match(/\{.*\}/);
              if (jsonMatch) {
                const nfcJson = JSON.parse(jsonMatch[0]);
                handleNfcRead(nfcJson);
                break;
              }
            }
          } catch (err) {
            console.error("NFC reading error:", err);
          }
        };
      } catch (err) {
        console.warn("Silent NFC scanning failed to auto-start:", err);
      }
    };

    startScan();

    return () => {
      active = false;
      setNfcScanningActive(false);
    };
  }, [stateVal, handleNfcRead]);

  // Manual gesture-activated NFC Reader scan
  const activatePhysicalNfcReader = async () => {
    if (!('NDEFReader' in window)) {
      alert("Web NFC is not supported on this browser or device. Please ensure you are using Chrome on Android over a secure HTTPS connection.");
      return;
    }

    try {
      setIsReadingNfc(true);
      setNfcError(null);
      const ndef = new (window as any).NDEFReader();
      await ndef.scan();
      setNfcScanningActive(true);
      
      ndef.onreading = (event: any) => {
        try {
          const decoder = new TextDecoder();
          for (const record of event.message.records) {
            const rawPayload = decoder.decode(record.data);
            const jsonMatch = rawPayload.match(/\{.*\}/);
            if (jsonMatch) {
              const nfcJson = JSON.parse(jsonMatch[0]);
              handleNfcRead(nfcJson);
              break;
            }
          }
        } catch (err: any) {
          console.error("NFC parse error:", err);
          setNfcError({ type: "TAMPERED", msg: "Invalid NFC Card Format" });
        }
      };

      ndef.onreadingerror = () => {
        setNfcError({ type: "ERROR", msg: "NFC Read Tag Error" });
      };

    } catch (err: any) {
      console.warn("Manual NFC scan failed:", err);
      setNfcError({ type: "ERROR", msg: err.message || "Permission Denied" });
    } finally {
      setIsReadingNfc(false);
    }
  };

  // Demo Simulated Cards Trigger
  const triggerDemoCard = async (cardId: 'A1' | 'A2' | 'A3' | 'P1' | 'P2' | 'P3') => {
    if (deckMode === 'WRITE') {
      await writePhysicalCard(cardId);
      return;
    }
    const card = CARD_DATABASE[cardId];
    if (!card) return;

    let mockCard = { ...card.nfc_records };
    
    // Compute local valid NEXUS_HASH, or use custom tampered hash for Card A2
    if (card.verdict_expected === "GENUINE") {
      const hashSource = `${mockCard.NAME}|${mockCard.ID}|${mockCard.DOB}|${mockCard.STATUS}|${mockCard.VALID_TILL}`;
      mockCard.NEXUS_HASH = await sha256(hashSource);
    } else if (cardId === 'A2') {
      mockCard.NEXUS_HASH = "A5F9B2C3"; // Tampered hash trigger
    } else {
      const hashSource = `${mockCard.NAME}|${mockCard.ID}|${mockCard.DOB}|${mockCard.STATUS}|${mockCard.VALID_TILL}`;
      mockCard.NEXUS_HASH = await sha256(hashSource);
    }

    handleNfcRead(mockCard);
  };

  // Program Physical NFC Card (NDEF Writer)
  const writePhysicalCard = async (cardId: 'A1' | 'A2' | 'A3' | 'P1' | 'P2' | 'P3') => {
    if (!('NDEFReader' in window)) {
      alert("Web NFC is not supported on this browser or device. Please ensure you are using Chrome on Android over a secure HTTPS connection.");
      return;
    }

    const card = CARD_DATABASE[cardId];
    if (!card) return;

    let mockCard = { ...card.nfc_records };
    
    // Compute local valid NEXUS_HASH, or use custom tampered hash for Card A2
    if (card.verdict_expected === "GENUINE") {
      const hashSource = `${mockCard.NAME}|${mockCard.ID}|${mockCard.DOB}|${mockCard.STATUS}|${mockCard.VALID_TILL}`;
      mockCard.NEXUS_HASH = await sha256(hashSource);
    } else if (cardId === 'A2') {
      mockCard.NEXUS_HASH = "A5F9B2C3"; // Tampered hash trigger
    } else {
      const hashSource = `${mockCard.NAME}|${mockCard.ID}|${mockCard.DOB}|${mockCard.STATUS}|${mockCard.VALID_TILL}`;
      mockCard.NEXUS_HASH = await sha256(hashSource);
    }

    try {
      setIsReadingNfc(true);
      setNfcError(null);
      setWriteStatus(`APPROVE SYSTEM DIALOG & TAP TAG NOW...`);
      
      const ndef = new (window as any).NDEFReader();
      await ndef.write(JSON.stringify(mockCard));
      
      setWriteStatus("SUCCESS");
      setSuccessName(`Physical Tag Programmed for: ${mockCard.NAME}`);
      setFlashSuccess(true);
      
      setTimeout(() => {
        setFlashSuccess(false);
        setSuccessName(null);
        setWriteStatus(null);
      }, 3500);
      
    } catch (err: any) {
      console.warn("Write NFC failed:", err);
      setNfcError({ type: "ERROR", msg: err.message || "Failed to program card" });
      setWriteStatus(null);
    } finally {
      setIsReadingNfc(false);
    }
  };

  return (
    <div className={`sentinel-nfc-container ${stateVal === 'NFC_WAIT' ? 'nfc-wait-active' : ''}`}>
      {flashSuccess ? (
        <div className="nfc-fullscreen success-screen">
          <div className="nfc-success-badge">✓</div>
          <h2>NFC Read Success</h2>
          <p className="cardholder-name">{successName}</p>
          <div className="spinner-nfc" />
          <p className="status-tip">Waiting for Phone 2 camera scan...</p>
        </div>
      ) : nfcError ? (
        <div className={`nfc-fullscreen error-screen ${nfcError.type.toLowerCase()}`}>
          <div className="error-icon">✕</div>
          <h2>{nfcError.msg}</h2>
          <p className="error-sub">FRAUD RECORDED IMMEDIATELY</p>
          <button className="nfc-btn" onClick={() => setNfcError(null)}>Dismiss Status Alert</button>
        </div>
      ) : (
        <div className="nfc-main-view">
          {/* Header */}
          <div className="nfc-header">
            <div className="nfc-header-left">
              <span className="nfc-logo-gem">◆</span>
              <span className="nfc-logo-text">AGNI NETRA</span>
            </div>
            <div className={`nfc-status-badge ${wsConnected ? 'connected' : 'offline'}`}>
              <span className="badge-dot" />
              {wsConnected ? 'RTDB LIVE' : 'OFFLINE'}
            </div>
          </div>

          {/* Central Station Panel */}
          <div className="nfc-central-box">
            {stateVal === "NFC_WAIT" ? (
              <div className="nfc-prompt-active" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div className="nfc-pulse-ring-outer">
                  <div className="nfc-pulse-ring-inner">
                    <div className="nfc-icon-pulse">🪪</div>
                  </div>
                </div>
                <h1 className="tap-text">TAP CARD NOW</h1>
                <p className="tap-sub">Hold Aadhaar or PAN flat against back of this station</p>
                <div className="mode-pill">{currentMode} STATION ACTIVE</div>
                
                {!nfcScanningActive ? (
                  <button 
                    onClick={activatePhysicalNfcReader}
                    style={{
                      marginTop: '20px',
                      background: '#00BCD4',
                      color: '#000',
                      border: 'none',
                      padding: '12px 24px',
                      borderRadius: '8px',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(0, 188, 212, 0.3)',
                      width: '100%',
                      maxWidth: '240px',
                      transition: 'all 0.2s'
                    }}
                    onMouseOver={(e) => (e.currentTarget.style.transform = 'scale(1.03)')}
                    onMouseOut={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                  >
                    📡 Click to Activate NFC Sensor
                  </button>
                ) : (
                  <div className="mode-pill" style={{ marginTop: '20px', background: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.3)', color: '#10B981' }}>
                    🟢 SENSOR ACTIVE - READY FOR TAP
                  </div>
                )}
              </div>
            ) : (
              <div className="nfc-prompt-idle">
                <div className="nfc-idle-ring">
                  <div className="nfc-icon-idle">🪪</div>
                </div>
                <h1 className="idle-text">NFC STATION STANDBY</h1>
                <p className="idle-sub">Waiting for operator launch trigger on Control Phone...</p>
                <div className="idle-status">Waiting for activation...</div>
              </div>
            )}
          </div>

          {/* Failsafe Simulated Card Deck for Judges Demo */}
          <div className="demo-deck-section" style={{ maxHeight: '220px', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 className="demo-deck-title" style={{ margin: 0 }}>📲 SIMULATOR & WRITER PANEL</h3>
              <div style={{ display: 'flex', background: 'rgba(255, 255, 255, 0.05)', borderRadius: '6px', padding: '2px' }}>
                <button 
                  onClick={() => setDeckMode('SIMULATE')}
                  style={{
                    background: deckMode === 'SIMULATE' ? '#00BCD4' : 'transparent',
                    color: deckMode === 'SIMULATE' ? '#000' : '#E2E8F0',
                    border: 'none', padding: '4px 10px', borderRadius: '4px', fontSize: '9px', fontWeight: 'bold', cursor: 'pointer', transition: 'all 0.2s'
                  }}
                >
                  📟 SIMULATE
                </button>
                <button 
                  onClick={() => setDeckMode('WRITE')}
                  style={{
                    background: deckMode === 'WRITE' ? '#FF9800' : 'transparent',
                    color: deckMode === 'WRITE' ? '#000' : '#E2E8F0',
                    border: 'none', padding: '4px 10px', borderRadius: '4px', fontSize: '9px', fontWeight: 'bold', cursor: 'pointer', transition: 'all 0.2s'
                  }}
                >
                  ✍️ PROGRAM TAG
                </button>
              </div>
            </div>

            {writeStatus && (
              <div style={{ background: 'rgba(255, 152, 0, 0.1)', border: '1px solid rgba(255, 152, 0, 0.3)', borderRadius: '8px', padding: '8px', marginBottom: '10px', textAlign: 'center', color: '#FF9800', fontSize: '11px', fontWeight: 'bold', animation: 'iconPulse 1.5s infinite ease-in-out' }}>
                📡 {writeStatus}
              </div>
            )}

            <div className="demo-cards-grid">
              <button 
                className="demo-card-btn genuine-aadhaar"
                onClick={() => triggerDemoCard('A1')}
                disabled={stateVal !== "NFC_WAIT" || isReadingNfc}
              >
                🪪 {deckMode === 'WRITE' ? '✍️ WRITE A1' : '🪪 CARD A1'}<br /><span>Genuine Aadhaar (Rajesh S.)</span>
              </button>
              <button 
                className="demo-card-btn tampered-aadhaar"
                onClick={() => triggerDemoCard('A2')}
                disabled={stateVal !== "NFC_WAIT" || isReadingNfc}
              >
                🚨 {deckMode === 'WRITE' ? '✍️ WRITE A2' : '🚨 CARD A2'}<br /><span>Tampered Aadhaar (Name Fraud - Priya N.)</span>
              </button>
              <button 
                className="demo-card-btn expired-aadhaar"
                onClick={() => triggerDemoCard('A3')}
                disabled={stateVal !== "NFC_WAIT" || isReadingNfc}
              >
                ⚠️ {deckMode === 'WRITE' ? '✍️ WRITE A3' : '⚠️ CARD A3'}<br /><span>Tampered Aadhaar (OCR Fraud - Amit S.)</span>
              </button>
              <button 
                className="demo-card-btn genuine-pan"
                onClick={() => triggerDemoCard('P1')}
                disabled={stateVal !== "NFC_WAIT" || isReadingNfc}
              >
                💳 {deckMode === 'WRITE' ? '✍️ WRITE P1' : '💳 CARD P1'}<br /><span>Genuine PAN Card (Deepa M.)</span>
              </button>
              <button 
                className="demo-card-btn tampered-aadhaar"
                onClick={() => triggerDemoCard('P2')}
                disabled={stateVal !== "NFC_WAIT" || isReadingNfc}
                style={{ borderColor: 'rgba(239, 68, 68, 0.2)' }}
              >
                🚨 {deckMode === 'WRITE' ? '✍️ WRITE P2' : '🚨 CARD P2'}<br /><span>Tampered PAN Card (Name Fraud - Karthik R.)</span>
              </button>
              <button 
                className="demo-card-btn expired-aadhaar"
                onClick={() => triggerDemoCard('P3')}
                disabled={stateVal !== "NFC_WAIT" || isReadingNfc}
                style={{ borderColor: 'rgba(245, 158, 11, 0.2)' }}
              >
                ⚠️ {deckMode === 'WRITE' ? '✍️ WRITE P3' : '⚠️ CARD P3'}<br /><span>Tampered PAN Card (OCR Fraud - Lakshmi P.)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Styled UI stylesheet */}
      <style>{`
        .sentinel-nfc-container {
          width: 100vw;
          height: 100vh;
          background: #04060E;
          font-family: 'Inter', sans-serif;
          color: #E2E8F0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          position: relative;
          transition: background-color 0.8s ease;
        }
        .nfc-wait-active {
          background: radial-gradient(circle at center, #061A2B 0%, #04060E 100%);
        }
        .nfc-header {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          padding: 20px 24px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          box-sizing: border-box;
          z-index: 10;
        }
        .nfc-header-left {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .nfc-logo-gem {
          color: #00BCD4;
          font-size: 24px;
          text-shadow: 0 0 10px rgba(0, 188, 212, 0.5);
        }
        .nfc-logo-text {
          font-weight: 800;
          letter-spacing: 1.5px;
          font-size: 14px;
        }
        .nfc-status-badge {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 12px;
          border-radius: 20px;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 1px;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.05);
        }
        .nfc-status-badge.connected {
          color: #00BCD4;
          border-color: rgba(0, 188, 212, 0.2);
          background: rgba(0, 188, 212, 0.05);
        }
        .nfc-status-badge.connected .badge-dot {
          background: #00BCD4;
          box-shadow: 0 0 8px #00BCD4;
        }
        .nfc-status-badge.offline {
          color: #EF4444;
          border-color: rgba(239, 68, 68, 0.2);
          background: rgba(239, 68, 68, 0.05);
        }
        .nfc-status-badge.offline .badge-dot {
          background: #EF4444;
        }
        .badge-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
        }
        .nfc-main-view {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: space-between;
          height: 100%;
          width: 100%;
          padding: 100px 24px 40px 24px;
          box-sizing: border-box;
        }
        .nfc-central-box {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
        }
        
        /* Central Pulse Animation */
        .nfc-pulse-ring-outer {
          width: 180px;
          height: 180px;
          border-radius: 50%;
          border: 2px solid rgba(0, 188, 212, 0.2);
          display: flex;
          align-items: center;
          justify-content: center;
          animation: ringPulse 2s infinite ease-out;
        }
        .nfc-pulse-ring-inner {
          width: 130px;
          height: 130px;
          border-radius: 50%;
          border: 2px solid rgba(0, 188, 212, 0.5);
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(0, 188, 212, 0.05);
        }
        .nfc-icon-pulse {
          font-size: 54px;
          color: #00BCD4;
          text-shadow: 0 0 20px rgba(0, 188, 212, 0.6);
          animation: iconPulse 1.5s infinite ease-in-out;
        }
        
        /* Idle Central Ring */
        .nfc-idle-ring {
          width: 130px;
          height: 130px;
          border-radius: 50%;
          border: 2px dashed rgba(255, 255, 255, 0.1);
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(255, 255, 255, 0.01);
        }
        .nfc-icon-idle {
          font-size: 48px;
          color: #475569;
        }
        
        .tap-text {
          font-size: 32px;
          font-weight: 900;
          color: #00BCD4;
          margin: 24px 0 8px 0;
          letter-spacing: 2px;
          text-shadow: 0 0 15px rgba(0, 188, 212, 0.3);
        }
        .tap-sub {
          color: #94A3B8;
          font-size: 14px;
          max-width: 280px;
          text-align: center;
          line-height: 1.6;
        }
        .mode-pill {
          margin-top: 20px;
          background: rgba(0, 188, 212, 0.1);
          border: 1px solid rgba(0, 188, 212, 0.3);
          color: #00BCD4;
          font-size: 11px;
          padding: 6px 16px;
          border-radius: 100px;
          font-weight: 700;
          letter-spacing: 1px;
        }
        
        .idle-text {
          font-size: 20px;
          font-weight: 800;
          color: #64748B;
          margin: 24px 0 8px 0;
          letter-spacing: 1px;
        }
        .idle-sub {
          color: #475569;
          font-size: 13px;
          max-width: 280px;
          text-align: center;
          line-height: 1.5;
        }
        .idle-status {
          margin-top: 20px;
          font-size: 10px;
          color: #475569;
          font-weight: 600;
          letter-spacing: 1.5px;
          text-transform: uppercase;
        }

        /* Demo Deck */
        .demo-deck-section {
          width: 100%;
          max-width: 480px;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.05);
          border-radius: 16px;
          padding: 16px;
          box-sizing: border-box;
          backdrop-filter: blur(10px);
        }
        .demo-deck-title {
          font-size: 10px;
          font-weight: 700;
          color: #94A3B8;
          margin-bottom: 12px;
          letter-spacing: 1px;
          text-align: center;
        }
        .demo-cards-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        .demo-card-btn {
          padding: 12px 8px;
          border-radius: 10px;
          font-size: 11px;
          font-weight: 700;
          border: 1px solid transparent;
          cursor: pointer;
          transition: all 0.2s ease;
          text-align: center;
          line-height: 1.4;
          background: #0B0F19;
          color: #E2E8F0;
        }
        .demo-card-btn span {
          font-size: 8px;
          font-weight: 400;
          color: #64748B;
        }
        .demo-card-btn:disabled {
          opacity: 0.3;
          cursor: not-allowed;
        }
        .demo-card-btn.genuine-aadhaar:hover:not(:disabled) {
          border-color: rgba(34, 197, 94, 0.3);
          background: rgba(34, 197, 94, 0.05);
        }
        .demo-card-btn.tampered-aadhaar:hover:not(:disabled) {
          border-color: rgba(239, 68, 68, 0.3);
          background: rgba(239, 68, 68, 0.05);
        }
        .demo-card-btn.expired-aadhaar:hover:not(:disabled) {
          border-color: rgba(245, 158, 11, 0.3);
          background: rgba(245, 158, 11, 0.05);
        }
        .demo-card-btn.genuine-pan:hover:not(:disabled) {
          border-color: rgba(0, 188, 212, 0.3);
          background: rgba(0, 188, 212, 0.05);
        }
        
        /* Fullscreen Screen overlays */
        .nfc-fullscreen {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          z-index: 100;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 24px;
          box-sizing: border-box;
          animation: overlayFadeIn 0.3s ease;
        }
        .success-screen {
          background: #022C22;
        }
        .error-screen.expired {
          background: #78350F;
        }
        .error-screen.revoked, .error-screen.tampered {
          background: #7F1D1D;
        }
        .nfc-success-badge, .error-icon {
          width: 90px;
          height: 90px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 42px;
          font-weight: 800;
          margin-bottom: 24px;
        }
        .nfc-success-badge {
          background: #10B981;
          color: #fff;
          box-shadow: 0 0 30px rgba(16, 185, 129, 0.5);
        }
        .error-icon {
          background: #EF4444;
          color: #fff;
          box-shadow: 0 0 30px rgba(239, 68, 68, 0.5);
        }
        .cardholder-name {
          font-size: 28px;
          font-weight: 900;
          color: #fff;
          margin: 8px 0 24px 0;
          text-align: center;
        }
        .error-sub {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 2px;
          background: rgba(0, 0, 0, 0.2);
          padding: 6px 16px;
          border-radius: 100px;
          margin-bottom: 30px;
        }
        .status-tip {
          font-size: 13px;
          color: #A7F3D0;
          margin-top: 20px;
        }
        .nfc-btn {
          background: #fff;
          color: #000;
          border: none;
          padding: 12px 30px;
          font-size: 13px;
          font-weight: 800;
          border-radius: 8px;
          cursor: pointer;
          transition: transform 0.2s ease;
        }
        .nfc-btn:hover {
          transform: scale(1.05);
        }
        
        .spinner-nfc {
          width: 32px;
          height: 32px;
          border: 3px solid rgba(255, 255, 255, 0.1);
          border-top-color: #fff;
          border-radius: 50%;
          animation: spin 1s infinite linear;
        }

        /* Animations */
        @keyframes ringPulse {
          0% { transform: scale(1); opacity: 0.8; }
          50% { transform: scale(1.08); opacity: 1; border-color: rgba(0, 188, 212, 0.5); }
          100% { transform: scale(1); opacity: 0.8; }
        }
        @keyframes iconPulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.1); }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
        @keyframes overlayFadeIn {
          from { opacity: 0; transform: scale(1.05); }
          to { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  )
}
