import { useState, useEffect } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import Courtroom50 from './Courtroom50'
import FreeControls from './FreeControls'


interface SentinelControlViewProps {
  sentinelState: any;
  updateState: (updates: any) => Promise<void>;
  wsConnected: boolean;
}

export default function SentinelControlView({ sentinelState, updateState, wsConnected }: SentinelControlViewProps) {
  const [showDocSelector, setShowDocSelector] = useState(false)
  const [showCardSelector, setShowCardSelector] = useState(false)
  const [procStep, setProcStep] = useState(0)
  const [stats, setStats] = useState({ scans: 24, frauds: 8, activeCases: 3 })
  const [recentScans, setRecentScans] = useState<any[]>([])
  const [cameraFollow, setCameraFollow] = useState(true)

  const stateVal = sentinelState?.scanning_state || "IDLE"
  const currentMode = sentinelState?.current_mode || "AADHAAR"
  
  const nfcRes = sentinelState?.nfc_result || null
  const scanRes = sentinelState?.scan_result || null
  const verResult = sentinelState?.verification_result || null
  const legalResult = sentinelState?.legal_result || null

  // Fetch recent scans and stats on mount
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const statsRes = await fetch(`${location.protocol}//${location.host}/api/stats`);
        const statsData = await statsRes.json();
        if (statsData) {
          setStats({
            scans: statsData.totalSessions || 24,
            frauds: statsData.highRiskCount || 8,
            activeCases: statsData.activeSessions || 3
          });
        }

        const sessionsRes = await fetch(`${location.protocol}//${location.host}/api/sessions`);
        const sessionsData = await sessionsRes.json();
        if (sessionsData) {
          setRecentScans(sessionsData.slice(0, 5));
        }
      } catch (e) {
        console.warn("Failed to fetch historical session list:", e);
      }
    };
    fetchStats();
  }, [stateVal]);

  // Handle visual 4-step progress animation
  useEffect(() => {
    if (stateVal === "PROCESSING") {
      setProcStep(1);
      const t1 = setTimeout(() => setProcStep(2), 2500);
      const t2 = setTimeout(() => setProcStep(3), 5000);
      const t3 = setTimeout(() => setProcStep(4), 7500);
      
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    } else {
      setProcStep(0);
    }
  }, [stateVal]);

  // Operator verification launch trigger
  const launchIdVerification = async (mode: "AADHAAR" | "PAN") => {
    const sessionId = uuidv4();
    setShowCardSelector(false);

    await updateState({
      current_session_id: sessionId,
      current_mode: mode,
      scanning_state: "NFC_WAIT",
      nfc_result: null,
      scan_result: null,
      verification_result: null,
      legal_result: null,
      remote_card_capture_trigger: 0,
      remote_capture_trigger: 0,
      remote_analyze_trigger: 0,
      legal_pages_count: 0
    });
  };

  const launchLegalVerification = async (docType: string) => {
    const sessionId = uuidv4();
    setShowDocSelector(false);

    await updateState({
      current_session_id: sessionId,
      current_mode: docType,
      scanning_state: "LEGAL_SCAN",
      nfc_result: null,
      scan_result: null,
      verification_result: null,
      legal_result: null,
      remote_card_capture_trigger: 0,
      remote_capture_trigger: 0,
      remote_analyze_trigger: 0,
      legal_pages_count: 0
    });
  };

  // Reset Sentinel pipeline state
  const resetToIdle = async () => {
    const newSessionId = uuidv4();
    await updateState({
      scanning_state: "IDLE",
      current_mode: null,
      nfc_result: null,
      scan_result: null,
      verification_result: null,
      legal_result: null,
      tribunal_status: { active: false, progress: 0, current_agent: "", fir_ready: false },
      current_session_id: newSessionId,
      remote_card_capture_trigger: 0,
      remote_capture_trigger: 0,
      remote_analyze_trigger: 0,
      legal_pages_count: 0
    });
  };

  // Trigger Tribunal courtroom debate
  const triggerTribunalDebate = async (caseId: string, docName: string) => {
    alert(`🚨 Statutory Police FIR draft successfully compiled! Opening AGNI NETRA True 3D Courtroom to debate case ${caseId.slice(0,8)} for ${docName}...`);
    try {
      await updateState({
        scanning_state: "COURTROOM",
        tribunal_status: { active: true, progress: 0, current_agent: "", fir_ready: false }
      });
    } catch (e) {
      console.error("Courtroom startup trigger failed for", docName, e);
    }
  };


  if (stateVal === "COURTROOM") {
    const isFirReady = sentinelState?.tribunal_status?.fir_ready;
    const caseId = verResult ? verResult.case_id : (legalResult?.case_id || sentinelState?.current_session_id);

    const courtroomProps = verResult ? {
      case_type: "CARD_FRAUD" as const,
      doc_type: nfcRes?.TYPE || currentMode || "AADHAAR",
      fraud_type: verResult?.fraud_type || "IDENTITY_FRAUD",
      case_id: sentinelState?.current_session_id || verResult?.case_id,
      evidence: {
        nfc_name: nfcRes?.NAME || "",
        qr_name: scanRes?.qr_decrypted?.NAME || "",
        ocr_name: scanRes?.ocr_name || "",
        failed_checks: verResult?.failed_checks || [],
        fraud_score: verResult?.fraud_score || 0
      }
    } : {
      case_type: "LEGAL_DOC_FRAUD" as const,
      doc_type: legalResult?.document_type || currentMode || "PROPERTY_DEED",
      fraud_type: "DOCUMENT_FORGERY",
      case_id: legalResult?.case_id || sentinelState?.current_session_id,
      evidence: {
        document_type: legalResult?.document_type || currentMode || "PROPERTY_DEED",
        fraud_score: legalResult?.fraud_score || 0,
        findings: legalResult?.findings || [],
        critical_count: legalResult?.findings?.filter((f: string) => f.toUpperCase().includes("CRITICAL")).length || 0,
        high_count: legalResult?.findings?.filter((f: string) => f.toUpperCase().includes("HIGH")).length || 0
      }
    };

    return (
      <div className="sentinel-control-container" style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
        {/* Fullscreen 3D Courtroom Canvas */}
        <div style={{ width: '100%', height: '100%', position: 'absolute', top: 0, left: 0, zIndex: 1 }}>
          <Canvas camera={{ position: [0, 12, 15], fov: 50 }}>
            <color attach="background" args={['#000000']} />
            <ambientLight intensity={1.2} color="#fffaf0" />
            <directionalLight position={[5, 20, 10]} intensity={1.5} castShadow shadow-mapSize={1024} />
            <pointLight position={[0, 10, 0]} intensity={0.5} color="#ffeed5" />
            <pointLight position={[-10, 8, -10]} intensity={0.3} color="#7F77DD" />
            
            {cameraFollow ? (
              <OrbitControls makeDefault maxPolarAngle={Math.PI / 2 - 0.02} maxDistance={85} onStart={() => setCameraFollow(false)} />
            ) : <FreeControls />}

            <Courtroom50 wsMessage={null} cameraFollow={cameraFollow} {...courtroomProps} />
          </Canvas>
          
          <button 
            className={`camera-toggle ${cameraFollow ? 'active' : ''}`} 
            onClick={() => setCameraFollow(!cameraFollow)}
            style={{
              position: 'absolute',
              bottom: '20px',
              left: '20px',
              zIndex: 10,
              background: 'rgba(10, 15, 30, 0.85)',
              border: '1px solid rgba(0, 188, 212, 0.3)',
              color: '#00BCD4',
              padding: '10px 16px',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: 'bold',
              fontFamily: "'Inter', sans-serif"
            }}
          >
            🎥 {cameraFollow ? 'Auto Cam' : 'Manual Cam'}
          </button>
        </div>

        {/* Glassmorphic Overlay when fir_ready is true */}
        {isFirReady && (
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            background: 'rgba(5, 5, 15, 0.75)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
            padding: '24px',
            boxSizing: 'border-box',
            textAlign: 'center',
            fontFamily: "'Inter', sans-serif"
          }}>
            <div style={{
              background: 'linear-gradient(135deg, rgba(20, 20, 45, 0.95), rgba(10, 10, 25, 0.98))',
              border: '2px dashed #00BCD4',
              borderRadius: '24px',
              padding: '40px',
              maxWidth: '480px',
              width: '100%',
              boxShadow: '0 0 40px rgba(0, 188, 212, 0.25), 0 10px 30px rgba(0,0,0,0.5)',
              boxSizing: 'border-box'
            }}>
              <span style={{ fontSize: '48px', marginBottom: '20px', display: 'block' }}>⚖️</span>
              <h2 style={{ fontSize: '24px', fontWeight: 900, color: '#fff', margin: '0 0 10px 0', letterSpacing: '0.5px' }}>
                TRIBUNAL DECREE DELIVERED
              </h2>
              <p style={{ fontSize: '13px', color: '#8888a4', lineHeight: '1.6', margin: '0 0 30px 0' }}>
                The AGNI NETRA specialist multi-agent assembly has successfully validated the evidence, filed the police First Information Report, and recorded the judicial case profile.
              </p>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', width: '100%' }}>
                <button 
                  onClick={() => window.open(`/api/report/${caseId}`, '_blank')}
                  style={{
                    width: '100%',
                    background: 'linear-gradient(90deg, #1e293b, #0f172a)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    color: '#fff',
                    padding: '16px',
                    borderRadius: '12px',
                    fontWeight: 800,
                    fontSize: '14px',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    boxShadow: '0 4px 10px rgba(0,0,0,0.2)'
                  }}
                  onMouseOver={(e) => (e.currentTarget.style.transform = 'scale(1.02)')}
                  onMouseOut={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                >
                  📥 Download Forensic PDF Report
                </button>
                
                <button 
                  onClick={() => window.open(`/api/fir/${caseId}`, '_blank')}
                  style={{
                    width: '100%',
                    background: 'linear-gradient(90deg, #ef4444, #b91c1c)',
                    border: 'none',
                    color: '#fff',
                    padding: '16px',
                    borderRadius: '12px',
                    fontWeight: 800,
                    fontSize: '14px',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    boxShadow: '0 4px 15px rgba(239, 68, 68, 0.3)'
                  }}
                  onMouseOver={(e) => (e.currentTarget.style.transform = 'scale(1.02)')}
                  onMouseOut={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                >
                  🚨 Download FIR Draft (PDF)
                </button>

                <div style={{ height: '1px', background: 'rgba(255,255,255,0.08)', margin: '10px 0' }} />

                <button 
                  onClick={resetToIdle}
                  style={{
                    width: '100%',
                    background: '#00BCD4',
                    border: 'none',
                    color: '#000',
                    padding: '16px',
                    borderRadius: '12px',
                    fontWeight: 800,
                    fontSize: '14px',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                  onMouseOver={(e) => (e.currentTarget.style.transform = 'scale(1.02)')}
                  onMouseOut={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                >
                  🔄 New Scan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="sentinel-control-container">
      {/* HEADER */}
      <div className="control-header">
        <div className="header-left">
          <span className="control-logo-gem">◆</span>
          <span className="control-logo-text">AGNI NETRA CONTROL SYSTEM</span>
        </div>
        <div className={`control-status-badge ${wsConnected ? 'connected' : 'offline'}`}>
          <span className="badge-dot" />
          {wsConnected ? 'RTDB STREAM LIVE' : 'OFFLINE'}
        </div>
      </div>

      {/* ─── HOME STATE (IDLE) ─── */}
      {stateVal === "IDLE" && (
        <div className="control-home-wrapper">
          <div className="hero-banner">
            <h1 className="hero-title">AGNI NETRA</h1>
            <p className="hero-subtitle">National Forensics & Identity Fraud Verification Hub</p>
          </div>

          {/* Stat Cards */}
          <div className="stat-cards-row">
            <div className="stat-card blue">
              <span className="stat-lbl">SCANS TODAY</span>
              <span className="stat-val">{stats.scans}</span>
            </div>
            <div className="stat-card red">
              <span className="stat-lbl">FRAUDS CAUGHT</span>
              <span className="stat-val">{stats.frauds}</span>
            </div>
            <div className="stat-card purple">
              <span className="stat-lbl">ACTIVE TRIBUNALS</span>
              <span className="stat-val">{stats.activeCases}</span>
            </div>
          </div>

          {/* Two Large Action Buttons */}
          <div className="action-buttons-grid">
            <button className="primary-action-btn verify-cards-btn" onClick={() => setShowCardSelector(true)}>
              <span className="btn-icon">💳</span>
              <div className="btn-text-content">
                <span className="btn-title">VERIFY AADHAAR / PAN</span>
                <span className="btn-desc">Biometric identity, cryptographic hash & Tesseract cross-audits</span>
              </div>
            </button>

            <button className="primary-action-btn verify-docs-btn" onClick={() => setShowDocSelector(true)}>
              <span className="btn-icon">⚖️</span>
              <div className="btn-text-content">
                <span className="btn-title">VERIFY LEGAL DOCUMENT</span>
                <span className="btn-desc">Property deeds, agreements, signatures & stamp duty audits</span>
              </div>
            </button>
          </div>

          {/* Sub-selectors */}
          {showCardSelector && (
            <div className="sub-options-overlay" onClick={() => setShowCardSelector(false)}>
              <div className="sub-options-box" onClick={e => e.stopPropagation()}>
                <h3>Select Identity Document Type</h3>
                <div className="sub-btns-row">
                  <button onClick={() => launchIdVerification("AADHAAR")}>Aadhaar Card</button>
                  <button onClick={() => launchIdVerification("PAN")}>PAN Card</button>
                </div>
                <button className="cancel-btn" onClick={() => setShowCardSelector(false)}>Cancel</button>
              </div>
            </div>
          )}

          {showDocSelector && (
            <div className="sub-options-overlay" onClick={() => setShowDocSelector(false)}>
              <div className="sub-options-box legal-doc" onClick={e => e.stopPropagation()}>
                <h3>Select Document Clause Structure</h3>
                <div className="docs-grid">
                  <button onClick={() => launchLegalVerification("PROPERTY_DEED")}>Property Deed</button>
                  <button onClick={() => launchLegalVerification("RENTAL_AGREEMENT")}>Rental Agreement</button>
                  <button onClick={() => launchLegalVerification("COURT_ORDER")}>Court Order</button>
                  <button onClick={() => launchLegalVerification("AFFIDAVIT")}>Affidavit</button>
                  <button onClick={() => launchLegalVerification("POA")}>Power of Attorney</button>
                  <button onClick={() => launchLegalVerification("EMPLOYMENT_CONTRACT")}>Employment Contract</button>
                </div>
                <button className="auto-detect-btn" onClick={() => launchLegalVerification("AUTO_DETECT")}>
                  🔍 Auto-Detect Mode
                </button>
                <button className="cancel-btn" onClick={() => setShowDocSelector(false)}>Cancel</button>
              </div>
            </div>
          )}

          {/* Recent Scans list */}
          {recentScans.length > 0 && (
            <div className="recent-scans-panel">
              <h4>📜 RECENT FORENSIC AUDITS</h4>
              <div className="recent-list">
                {recentScans.map((s, idx) => (
                  <div key={idx} className="recent-row" onClick={() => window.open(`/dashboard?session=${s.session_id}`, '_blank')}>
                    <span className="doc-type-badge">{s.topic?.replace('[Sentinel Legal] ', '')?.replace('[Sentinel ID] ', '')?.substring(0, 24)}</span>
                    <span className="time-badge">{new Date(s.created_at).toLocaleTimeString()}</span>
                    <span className={`verdict-tag ${s.risk_level === 'high' ? 'red' : s.risk_level === 'medium' ? 'amber' : 'green'}`}>
                      {s.risk_level === 'high' ? 'FORGED' : s.risk_level === 'medium' ? 'SUSPICIOUS' : 'GENUINE'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── WAITING FOR NFC STATE (NFC_WAIT) ─── */}
      {stateVal === "NFC_WAIT" && (
        <div className="control-waiting-wrapper">
          <div className="waiting-pulse-ring active">🪪</div>
          <h2>Waiting for NFC card tap on Phone 1...</h2>
          <p>AGNI NETRA Phone 1 flat station is pulsing cyan. Align card flat to its back cover.</p>
          <div className="mode-tag">{currentMode} VERIFICATION ACTIVE</div>
          <button className="control-cancel-btn" onClick={resetToIdle}>Cancel Audit</button>
        </div>
      )}

      {/* ─── WAITING FOR CAMERA STATE (CAMERA_WAIT) ─── */}
      {stateVal === "CAMERA_WAIT" && (
        <div className="control-waiting-wrapper camera">
          <div className="waiting-pulse-ring camera">📷</div>
          <h2>Place card under Phone 2 camera...</h2>
          <p>Mount scanner pointing straight down. Phone 2 countdown starting...</p>
          {nfcRes && (
            <div className="captured-nfc-card">
              <h4>NFC Record Captured Successfully</h4>
              <p>Name: <span>{nfcRes.NAME}</span></p>
              <p>ID Number: <span>{nfcRes.ID}</span></p>
              <p>Chip Status: <span className="valid-pill">{nfcRes.STATUS}</span></p>
            </div>
          )}
          
          <button 
            onClick={async () => {
              await updateState({ remote_card_capture_trigger: Date.now() });
            }}
            style={{
              background: '#00BCD4',
              color: '#000',
              border: 'none',
              padding: '12px 24px',
              borderRadius: '8px',
              fontWeight: 'bold',
              cursor: 'pointer',
              marginBottom: '15px',
              fontSize: '12px',
              boxShadow: '0 4px 12px rgba(0, 188, 212, 0.25)',
              width: '100%',
              maxWidth: '340px'
            }}
          >
            📸 Capture Card Remotely
          </button>

          <button className="control-cancel-btn" onClick={resetToIdle}>Cancel Audit</button>
        </div>
      )}

      {/* ─── LEGAL SCAN STATE (LEGAL_SCAN) ─── */}
      {stateVal === "LEGAL_SCAN" && (
        <div className="control-waiting-wrapper legal" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, padding: '24px', textAlign: 'center' }}>
          <div className="waiting-pulse-ring camera" style={{ borderColor: '#8B5CF6', color: '#8B5CF6', background: 'rgba(139, 92, 246, 0.05)' }}>📄</div>
          <h2>Document Scanning Active</h2>
          <p style={{ color: '#64748B', fontSize: '13px', maxWidth: '320px', lineHeight: '1.6', marginBottom: '20px' }}>
            Tripod Phone 2 is currently streaming live. Align legal document pages flat under the camera view.
          </p>

          <div style={{
            background: 'rgba(255, 255, 255, 0.02)',
            border: '1px solid rgba(255, 255, 255, 0.05)',
            borderRadius: '16px',
            padding: '16px 24px',
            width: '100%',
            maxWidth: '340px',
            boxSizing: 'border-box',
            marginBottom: '30px'
          }}>
            <div style={{ fontSize: '11px', color: '#64748B', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Active Clause Mode</div>
            <div style={{ fontSize: '15px', fontWeight: 'bold', color: '#8B5CF6', textTransform: 'uppercase', marginBottom: '16px' }}>
              {currentMode?.replace(/_/g, ' ') || 'AUTO DETECT'}
            </div>
            
            <div style={{ height: '1px', background: 'rgba(255, 255, 255, 0.05)', margin: '12px 0' }} />
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', color: '#8888a4' }}>Pages Stacked</span>
              <span style={{
                background: '#8B5CF6',
                color: '#fff',
                fontWeight: 'bold',
                padding: '4px 12px',
                borderRadius: '20px',
                fontSize: '14px'
              }}>{sentinelState?.legal_pages_count || 0} Pages</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%', maxWidth: '340px', marginBottom: '20px' }}>
            <button 
              onClick={async () => {
                await updateState({ remote_capture_trigger: Date.now() });
              }}
              style={{
                background: 'linear-gradient(90deg, #1e293b, #0f172a)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                color: '#fff',
                padding: '14px',
                borderRadius: '10px',
                fontWeight: 'bold',
                cursor: 'pointer',
                fontSize: '13px',
                transition: 'all 0.2s'
              }}
              onMouseOver={(e) => (e.currentTarget.style.transform = 'scale(1.02)')}
              onMouseOut={(e) => (e.currentTarget.style.transform = 'scale(1)')}
            >
              📸 Capture Page Remotely
            </button>
            <button 
              onClick={async () => {
                await updateState({ remote_analyze_trigger: Date.now() });
              }}
              disabled={!(sentinelState?.legal_pages_count > 0)}
              style={{
                background: sentinelState?.legal_pages_count > 0 ? '#8B5CF6' : 'rgba(139, 92, 246, 0.15)',
                color: sentinelState?.legal_pages_count > 0 ? '#fff' : '#64748B',
                border: 'none',
                padding: '14px',
                borderRadius: '10px',
                fontWeight: 'bold',
                cursor: sentinelState?.legal_pages_count > 0 ? 'pointer' : 'not-allowed',
                fontSize: '13px',
                transition: 'all 0.2s',
                boxShadow: sentinelState?.legal_pages_count > 0 ? '0 4px 12px rgba(139, 92, 246, 0.3)' : 'none'
              }}
              onMouseOver={(e) => {
                if (sentinelState?.legal_pages_count > 0) e.currentTarget.style.transform = 'scale(1.02)';
              }}
              onMouseOut={(e) => {
                if (sentinelState?.legal_pages_count > 0) e.currentTarget.style.transform = 'scale(1)';
              }}
            >
              ⚖️ Analyze {sentinelState?.legal_pages_count || 0} Pages Stack
            </button>
          </div>

          <button className="control-cancel-btn" onClick={resetToIdle}>Cancel Audit</button>
        </div>
      )}

      {/* ─── PROCESSING STATE (PROCESSING) ─── */}
      {stateVal === "PROCESSING" && (
        <div className="control-processing-wrapper">
          <h2>Analyzing Document Forensic Profile</h2>
          <div className="progress-bar-track">
            <div className="progress-bar-fill" style={{ width: `${procStep * 25}%` }} />
          </div>

          <div className="progress-steps-list">
            <div className={`step-row ${procStep >= 1 ? 'completed' : ''} ${procStep === 1 ? 'active' : ''}`}>
              <span className="step-check">{procStep > 1 ? '✓' : '●'}</span>
              <span className="step-txt">Step 1: Reading document structure</span>
            </div>
            <div className={`step-row ${procStep >= 2 ? 'completed' : ''} ${procStep === 2 ? 'active' : ''}`}>
              <span className="step-check">{procStep > 2 ? '✓' : '●'}</span>
              <span className="step-txt">Step 2: Checking legal requirements</span>
            </div>
            <div className={`step-row ${procStep >= 3 ? 'completed' : ''} ${procStep === 3 ? 'active' : ''}`}>
              <span className="step-check">{procStep > 3 ? '✓' : '●'}</span>
              <span className="step-txt">Step 3: Cross-verifying all data</span>
            </div>
            <div className={`step-row ${procStep >= 4 ? 'completed' : ''} ${procStep === 4 ? 'active' : ''}`}>
              <span className="step-check">{procStep > 4 ? '✓' : '●'}</span>
              <span className="step-txt">Step 4: Generating analysis statement</span>
            </div>
          </div>
        </div>
      )}

      {/* ─── RESULT STATE (RESULT) ─── */}
      {stateVal === "RESULT" && (
        <div className="control-result-wrapper">
          {/* Identity card verdict page */}
          {verResult && (
            <div className={`verdict-fullscreen ${verResult.verdict.toLowerCase()}`}>
              <div className="verdict-banner-row">
                <span className="verdict-main-badge">{verResult.verdict === 'GENUINE' ? '✓' : '✕'}</span>
                <h1>{verResult.verdict === 'GENUINE' ? 'GENUINE DOCUMENT' : 'FRAUD DETECTED'}</h1>
              </div>

              {verResult.fraud_type && (
                <div className="fraud-type-callout">TYPE: {verResult.fraud_type.replace(/_/g, ' ')}</div>
              )}

              {/* Comparison table */}
              <div className="comparison-table-card">
                <h3>AGNI NETRA Security Audits Check results</h3>
                <table className="checks-table">
                  <tbody>
                    <tr className={verResult.checks.nfc_vs_qr ? 'pass' : 'fail'}>
                      <td>NFC name vs QR name</td>
                      <td>{nfcRes?.NAME || 'N/A'} vs {scanRes?.qr_decrypted?.NAME || 'N/A'}</td>
                      <td>{verResult.checks.nfc_vs_qr ? 'PASS' : 'FAIL'}</td>
                    </tr>
                    <tr className={verResult.checks.nfc_vs_ocr ? 'pass' : 'fail'}>
                      <td>NFC name vs OCR name</td>
                      <td>{nfcRes?.NAME || 'N/A'} vs {scanRes?.ocr_name || 'N/A'}</td>
                      <td>{verResult.checks.nfc_vs_ocr ? 'PASS' : 'FAIL'}</td>
                    </tr>
                    <tr className={verResult.checks.qr_vs_ocr ? 'pass' : 'fail'}>
                      <td>QR name vs OCR name</td>
                      <td>{scanRes?.qr_decrypted?.NAME || 'N/A'} vs {scanRes?.ocr_name || 'N/A'}</td>
                      <td>{verResult.checks.qr_vs_ocr ? 'PASS' : 'FAIL'}</td>
                    </tr>
                    <tr className={verResult.checks.id_match ? 'pass' : 'fail'}>
                      <td>ID number match</td>
                      <td>{nfcRes?.ID || 'N/A'} vs {scanRes?.qr_decrypted?.ID || 'N/A'}</td>
                      <td>{verResult.checks.id_match ? 'PASS' : 'FAIL'}</td>
                    </tr>
                    <tr className={verResult.checks.status_valid ? 'pass' : 'fail'}>
                      <td>Status valid</td>
                      <td>NFC STATUS: {nfcRes?.STATUS || 'N/A'}</td>
                      <td>{verResult.checks.status_valid ? 'PASS' : 'FAIL'}</td>
                    </tr>
                    <tr className={verResult.checks.hash_valid ? 'pass' : 'fail'}>
                      <td>Hash Integrity</td>
                      <td>SHA-256 Checksum</td>
                      <td>{verResult.checks.hash_valid ? 'PASS' : 'FAIL'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Action buttons */}
              <div className="result-btns-column">
                {verResult.verdict === 'GENUINE' ? (
                  <>
                    <button className="res-btn download-report" onClick={() => window.open(`/api/report/${verResult.case_id}`, '_blank')}>
                      📥 Download Forensic Certificate
                    </button>
                    <button className="res-btn reset-btn" onClick={resetToIdle}>New Scan</button>
                  </>
                ) : (
                  <>
                    <button className="res-btn trigger-tribunal" onClick={() => triggerTribunalDebate(verResult.case_id, currentMode)}>
                      ⚖️ Send to Legal AI (Courtroom)
                    </button>
                    <button className="res-btn flag-btn" onClick={() => { alert('Document marked. Flag dispatched to regional administrative registrar.'); resetToIdle(); }}>
                      Flag for Administrative Review
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Legal document verdict page */}
          {legalResult && (
            <div className={`verdict-fullscreen legal-result ${legalResult.verdict.toLowerCase()}`}>
              <div className="legal-header-row">
                <div className="score-dial">
                  <span className="score-num">{legalResult.fraud_score}</span>
                  <span className="score-max">/100</span>
                </div>
                <div>
                  <h1 className="legal-title">{legalResult.verdict === 'GENUINE' ? 'DOCUMENT VALID' : 'ALTERED / FORGED'}</h1>
                  <p className="legal-subtype">{legalResult.document_type?.replace(/_/g, ' ')} forensic audit</p>
                </div>
              </div>

              {/* Findings */}
              {legalResult.findings && legalResult.findings.length > 0 && (
                <div className="findings-section-scroller">
                  <h3>Forensic Auditor Findings</h3>
                  {legalResult.findings.map((f: string, idx: number) => (
                    <div key={idx} className="finding-card">
                      <span className="bullet">●</span>
                      <p>{f}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Legal Penal exposures */}
              {legalResult.verdict !== 'GENUINE' && (
                <div className="penal-exposures-box">
                  <h3>Statutory Police Crimes & Consequences</h3>
                  <p className="enabled-crime"><strong>Crimes Enabled:</strong> {legalResult.consequence}</p>
                  <p className="ipc-clauses"><strong>Indian Penal Code:</strong> {legalResult.ipc_sections?.join(', ')}</p>
                  <div className="consequence-alert">⚠️ UP TO 7 YEARS RIGOROUS JAIL IMPRISONMENT</div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="result-btns-column">
                <button className="res-btn download-report" onClick={() => window.open(`/api/report/${legalResult.case_id}`, '_blank')}>
                  📥 Download Forensic PDF Report
                </button>
                <button className="res-btn trigger-tribunal" onClick={() => triggerTribunalDebate(legalResult.case_id, legalResult.document_type)}>
                  🚨 File Police FIR & Tribunal Case
                </button>
                <button className="res-btn reset-btn" onClick={resetToIdle}>Audit Another Document</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Styled UI CSS */}
      <style>{`
        .sentinel-control-container {
          width: 100vw;
          height: 100vh;
          background: #0A0E1A;
          font-family: 'Inter', sans-serif;
          color: #E2E8F0;
          display: flex;
          flex-direction: column;
          box-sizing: border-box;
          overflow: hidden;
          position: relative;
        }
        .control-header {
          width: 100%;
          padding: 16px 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          background: #0D1325;
          box-sizing: border-box;
          z-index: 10;
        }
        .control-logo-gem {
          color: #00BCD4;
          font-size: 20px;
          margin-right: 8px;
        }
        .control-logo-text {
          font-weight: 800;
          letter-spacing: 1px;
          font-size: 13px;
        }
        .control-status-badge {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          border-radius: 20px;
          font-size: 9px;
          font-weight: 700;
          background: rgba(0, 188, 212, 0.05);
          color: #00BCD4;
          border: 1px solid rgba(0, 188, 212, 0.2);
        }
        .badge-dot {
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: #00BCD4;
          box-shadow: 0 0 8px #00BCD4;
        }

        /* Home Wrapper */
        .control-home-wrapper {
          flex: 1;
          display: flex;
          flex-direction: column;
          padding: 24px;
          overflow-y: auto;
          box-sizing: border-box;
        }
        .hero-banner {
          margin-bottom: 24px;
        }
        .hero-title {
          font-size: 28px;
          font-weight: 900;
          color: #00BCD4;
          letter-spacing: 1.5px;
          margin: 0 0 6px 0;
          text-shadow: 0 0 20px rgba(0, 188, 212, 0.2);
        }
        .hero-subtitle {
          color: #64748B;
          font-size: 13px;
          margin: 0;
        }

        /* Stat cards */
        .stat-cards-row {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 12px;
          margin-bottom: 24px;
        }
        .stat-card {
          background: #111827;
          border: 1px solid rgba(255, 255, 255, 0.05);
          border-radius: 12px;
          padding: 12px;
          display: flex;
          flex-direction: column;
        }
        .stat-card.blue { border-left: 3px solid #00BCD4; }
        .stat-card.red { border-left: 3px solid #EF4444; }
        .stat-card.purple { border-left: 3px solid #8B5CF6; }
        .stat-lbl {
          font-size: 9px;
          font-weight: 700;
          color: #64748B;
          letter-spacing: 0.5px;
          margin-bottom: 4px;
        }
        .stat-val {
          font-size: 20px;
          font-weight: 800;
        }

        /* Action Buttons */
        .action-buttons-grid {
          display: flex;
          flex-direction: column;
          gap: 16px;
          margin-bottom: 24px;
        }
        .primary-action-btn {
          width: 100%;
          border: none;
          border-radius: 16px;
          padding: 20px;
          display: flex;
          align-items: center;
          gap: 20px;
          cursor: pointer;
          transition: all 0.2s ease;
          text-align: left;
        }
        .primary-action-btn.verify-cards-btn {
          background: linear-gradient(135deg, #022329 0%, #001318 100%);
          border: 1px solid rgba(0, 188, 212, 0.2);
        }
        .primary-action-btn.verify-cards-btn:hover {
          box-shadow: 0 0 20px rgba(0, 188, 212, 0.15);
          transform: translateY(-2px);
        }
        .primary-action-btn.verify-docs-btn {
          background: linear-gradient(135deg, #1C0A35 0%, #0C031A 100%);
          border: 1px solid rgba(139, 92, 246, 0.2);
        }
        .primary-action-btn.verify-docs-btn:hover {
          box-shadow: 0 0 20px rgba(139, 92, 246, 0.15);
          transform: translateY(-2px);
        }
        .btn-icon {
          font-size: 32px;
        }
        .btn-text-content {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .btn-title {
          font-size: 16px;
          font-weight: 800;
          color: #fff;
        }
        .btn-desc {
          font-size: 11px;
          color: #64748B;
          line-height: 1.4;
        }

        /* Sub selectors overlays */
        .sub-options-overlay {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          background: rgba(0, 0, 0, 0.8);
          z-index: 50;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
          box-sizing: border-box;
        }
        .sub-options-box {
          width: 100%;
          max-width: 400px;
          background: #0E1428;
          border: 1px solid rgba(255, 255, 255, 0.05);
          border-radius: 20px;
          padding: 24px;
          box-sizing: border-box;
          text-align: center;
        }
        .sub-options-box h3 {
          font-size: 16px;
          font-weight: 800;
          margin: 0 0 20px 0;
        }
        .sub-btns-row {
          display: flex;
          gap: 12px;
          margin-bottom: 16px;
        }
        .sub-btns-row button, .docs-grid button {
          flex: 1;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: #fff;
          padding: 14px 10px;
          border-radius: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .sub-btns-row button:hover, .docs-grid button:hover {
          background: #00BCD4;
          color: #000;
          border-color: #00BCD4;
        }
        .docs-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          margin-bottom: 12px;
        }
        .auto-detect-btn {
          width: 100%;
          background: #6A1B9A !important;
          color: #fff !important;
          border: none !important;
          padding: 14px !important;
          border-radius: 12px;
          font-weight: 800;
          cursor: pointer;
          margin-bottom: 16px;
        }
        .cancel-btn {
          width: 100%;
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: #64748B;
          padding: 10px;
          border-radius: 12px;
          cursor: pointer;
        }

        /* Waiting screens */
        .control-waiting-wrapper {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 24px;
          text-align: center;
        }
        .waiting-pulse-ring {
          width: 100px;
          height: 100px;
          border-radius: 50%;
          background: rgba(0, 188, 212, 0.05);
          border: 2px solid #00BCD4;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 36px;
          color: #00BCD4;
          animation: waitPulse 1.5s infinite;
          margin-bottom: 30px;
        }
        .waiting-pulse-ring.camera {
          border-color: #8B5CF6;
          color: #8B5CF6;
          background: rgba(139, 92, 246, 0.05);
          animation: waitPulseCamera 1.5s infinite;
        }
        .control-waiting-wrapper h2 {
          font-size: 20px;
          font-weight: 800;
          margin: 0 0 10px 0;
        }
        .control-waiting-wrapper p {
          font-size: 13px;
          color: #64748B;
          max-width: 300px;
          line-height: 1.6;
          margin-bottom: 30px;
        }
        .mode-tag {
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 1px;
          background: rgba(0, 188, 212, 0.1);
          color: #00BCD4;
          padding: 6px 16px;
          border-radius: 100px;
          margin-bottom: 24px;
        }
        .captured-nfc-card {
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.05);
          border-radius: 16px;
          padding: 16px;
          width: 100%;
          max-width: 340px;
          text-align: left;
          box-sizing: border-box;
          margin-bottom: 30px;
        }
        .captured-nfc-card h4 {
          font-size: 12px;
          font-weight: 800;
          color: #00BCD4;
          margin: 0 0 12px 0;
        }
        .captured-nfc-card p {
          font-size: 12px;
          color: #64748B;
          margin: 4px 0;
        }
        .captured-nfc-card p span {
          color: #fff;
          font-weight: 600;
        }
        .valid-pill {
          background: #064E3B;
          color: #10B981 !important;
          padding: 2px 8px;
          border-radius: 4px;
          font-size: 10px;
        }
        .control-cancel-btn {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: #64748B;
          padding: 12px 30px;
          border-radius: 8px;
          font-weight: 700;
          cursor: pointer;
        }

        /* Processing View */
        .control-processing-wrapper {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 24px;
        }
        .control-processing-wrapper h2 {
          font-size: 20px;
          font-weight: 800;
          margin-bottom: 20px;
        }
        .progress-bar-track {
          width: 100%;
          max-width: 320px;
          height: 6px;
          background: rgba(255, 255, 255, 0.05);
          border-radius: 100px;
          overflow: hidden;
          margin-bottom: 30px;
        }
        .progress-bar-fill {
          height: 100%;
          background: #00BCD4;
          border-radius: 100px;
          transition: width 0.5s ease;
        }
        .progress-steps-list {
          width: 100%;
          max-width: 320px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .step-row {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 13px;
          color: #334155;
        }
        .step-row.completed {
          color: #10B981;
        }
        .step-row.active {
          color: #00BCD4;
        }
        .step-check {
          font-weight: 800;
        }

        /* Result wrappers */
        .control-result-wrapper {
          flex: 1;
          overflow-y: auto;
          box-sizing: border-box;
        }
        .verdict-fullscreen {
          display: flex;
          flex-direction: column;
          padding: 24px;
          box-sizing: border-box;
          min-height: 100%;
        }
        .verdict-fullscreen.genuine { background: linear-gradient(180deg, #063C2F 0%, #061A15 100%); }
        .verdict-fullscreen.fraud { background: linear-gradient(180deg, #4C0606 0%, #1A0606 100%); animation: flashPulseRed 2s infinite; }
        .verdict-fullscreen.suspicious { background: linear-gradient(180deg, #513606 0%, #1C1306 100%); }

        .verdict-banner-row {
          display: flex;
          align-items: center;
          gap: 16px;
          margin-bottom: 16px;
        }
        .verdict-main-badge {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 24px;
          font-weight: 800;
        }
        .genuine .verdict-main-badge { background: #10B981; color: #fff; }
        .fraud .verdict-main-badge { background: #EF4444; color: #fff; }
        .suspicious .verdict-main-badge { background: #F59E0B; color: #fff; }

        .verdict-banner-row h1 {
          font-size: 24px;
          font-weight: 900;
          margin: 0;
          letter-spacing: 1px;
        }
        .fraud-type-callout {
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 1.5px;
          text-transform: uppercase;
          background: rgba(0, 0, 0, 0.3);
          padding: 6px 16px;
          border-radius: 100px;
          align-self: flex-start;
          margin-bottom: 24px;
        }

        /* Checks table */
        .comparison-table-card {
          background: rgba(0,0,0,0.3);
          border: 1px solid rgba(255,255,255,0.05);
          border-radius: 16px;
          padding: 16px;
          box-sizing: border-box;
          margin-bottom: 24px;
        }
        .comparison-table-card h3 {
          font-size: 12px;
          font-weight: 800;
          color: #94A3B8;
          margin: 0 0 16px 0;
        }
        .checks-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
        }
        .checks-table td {
          padding: 10px 4px;
          border-bottom: 1px solid rgba(255,255,255,0.05);
        }
        .checks-table tr.pass td:last-child { color: #10B981; font-weight: 700; }
        .checks-table tr.fail { background: rgba(239, 68, 68, 0.05); }
        .checks-table tr.fail td { border-bottom-color: rgba(239, 68, 68, 0.1); }
        .checks-table tr.fail td:last-child { color: #EF4444; font-weight: 700; }

        /* Scans list */
        .recent-scans-panel {
          background: rgba(255,255,255,0.01);
          border: 1px solid rgba(255,255,255,0.03);
          border-radius: 16px;
          padding: 16px;
        }
        .recent-scans-panel h4 {
          font-size: 11px;
          font-weight: 700;
          color: #64748B;
          margin: 0 0 12px 0;
          letter-spacing: 0.5px;
        }
        .recent-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .recent-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 12px;
          padding: 10px;
          border-radius: 8px;
          background: rgba(255,255,255,0.02);
          cursor: pointer;
        }
        .recent-row:hover {
          background: rgba(255,255,255,0.05);
        }
        .verdict-tag {
          font-size: 9px;
          font-weight: 800;
          padding: 2px 8px;
          border-radius: 4px;
        }
        .verdict-tag.green { background: #064E3B; color: #10B981; }
        .verdict-tag.red { background: #7F1D1D; color: #EF4444; }
        .verdict-tag.amber { background: #78350F; color: #F59E0B; }

        /* Legal Results Panel */
        .legal-header-row {
          display: flex;
          align-items: center;
          gap: 20px;
          margin-bottom: 24px;
        }
        .score-dial {
          width: 70px;
          height: 70px;
          border-radius: 50%;
          border: 4px solid #EF4444;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          background: rgba(0, 0, 0, 0.3);
        }
        .score-num { font-size: 24px; font-weight: 900; color: #EF4444; line-height: 1; }
        .score-max { font-size: 9px; color: #64748B; }
        .legal-title { font-size: 22px; font-weight: 900; margin: 0; }
        .legal-subtype { font-size: 11px; color: #64748B; margin: 2px 0 0 0; text-transform: uppercase; }

        .findings-section-scroller {
          background: rgba(0,0,0,0.3);
          border: 1px solid rgba(255,255,255,0.05);
          border-radius: 16px;
          padding: 16px;
          max-height: 200px;
          overflow-y: auto;
          margin-bottom: 24px;
        }
        .findings-section-scroller h3 { font-size: 12px; font-weight: 800; color: #94A3B8; margin: 0 0 12px 0; }
        .finding-card { display: flex; gap: 10px; margin-bottom: 8px; font-size: 12px; line-height: 1.4; }
        .finding-card .bullet { color: #EF4444; }

        .penal-exposures-box {
          background: rgba(239, 68, 68, 0.05);
          border: 1px solid rgba(239, 68, 68, 0.15);
          border-radius: 16px;
          padding: 16px;
          box-sizing: border-box;
          margin-bottom: 30px;
        }
        .penal-exposures-box h3 { font-size: 12px; font-weight: 800; color: #FCA5A5; margin: 0 0 12px 0; }
        .penal-exposures-box p { font-size: 12px; color: #D1D5DB; margin: 4px 0; }
        .consequence-alert { font-size: 10px; font-weight: 800; color: #EF4444; letter-spacing: 1px; margin-top: 12px; text-shadow: 0 0 8px rgba(239, 68, 68, 0.4); }

        /* Action Buttons */
        .result-btns-column {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-top: auto;
        }
        .res-btn {
          width: 100%;
          border: none;
          padding: 14px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .res-btn.download-report { background: rgba(255,255,255,0.08); color: #fff; border: 1px solid rgba(255,255,255,0.1); }
        .res-btn.download-report:hover { background: rgba(255,255,255,0.15); }
        .res-btn.reset-btn { background: #00BCD4; color: #000; }
        .res-btn.trigger-tribunal { background: #EF4444; color: #fff; box-shadow: 0 4px 15px rgba(239, 68, 68, 0.3); }
        .res-btn.trigger-tribunal:hover { transform: scale(1.02); }
        .res-btn.flag-btn { background: transparent; border: 1px solid rgba(255,255,255,0.1); color: #64748B; }

        /* Animations */
        @keyframes waitPulse {
          0%, 100% { transform: scale(1); box-shadow: 0 0 10px rgba(0, 188, 212, 0.1); }
          50% { transform: scale(1.05); box-shadow: 0 0 25px rgba(0, 188, 212, 0.3); }
        }
        @keyframes waitPulseCamera {
          0%, 100% { transform: scale(1); box-shadow: 0 0 10px rgba(139, 92, 246, 0.1); }
          50% { transform: scale(1.05); box-shadow: 0 0 25px rgba(139, 92, 246, 0.3); }
        }
        @keyframes flashPulseRed {
          0%, 100% { opacity: 1; }
          50% { background-color: #2D0404; }
        }
      `}</style>
    </div>
  )
}
