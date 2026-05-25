/**
 * Courtroom50 — Rectangular 20-Agent Courtroom
 *
 * 5 specialist groups + 1 Supreme Judge = 20 agents total
 * Walking messenger down the center aisle, cinematic camera.
 * Shows live discussion panels above each group and group verdicts.
 */
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { ContactShadows, Text, Plane, Stars, Html, Float } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import { useFrame } from '@react-three/fiber' // DHARMARAKSHA NEW
import * as THREE from 'three' // DHARMARAKSHA NEW
import AgentAvatar from './AgentAvatar'
import type { AvatarState } from './AgentAvatar'
import CameraController from './CameraController'
import Messenger from './Messenger'
import type { MessengerPhase } from './Messenger'
import { AGENT_POSITIONS, GROUP_CENTERS, AGENT_FACE_ANGLES, getAgentGroup } from '../agents/agentPositions'
import { useAgents } from '../context/AgentContext' // DHARMARAKSHA NEW

// Firebase real-time database imports
import { ref, onValue, update } from 'firebase/database'
import { db } from '../lib/firebase'

interface AgentStateData {
  state: AvatarState
  bubble: string
  name: string
  category: string
  color: string
}

interface Courtroom50Props {
  wsMessage: any | null
  cameraFollow: boolean
  caseFile?: any
  fraudHeatmapUrl?: string
  docType?: string
  fraudSeverityScore?: number

  // Sentinel data source props
  case_type?: "CARD_FRAUD" | "LEGAL_DOC_FRAUD"
  doc_type?: string
  fraud_type?: string
  case_id?: string
  evidence?: any
  verdict?: string
}

// Group discussion feed entry
interface GroupFeedEntry {
  agentName: string
  text: string
  state: 'speaking' | 'complete'
  time: number  // timestamp for ordering
}

const DEFAULT_STATE: AgentStateData = { state: 'idle', bubble: '', name: '', category: '', color: '#666' }

// Map group keys to display config — 20 agents across 5 groups
const GROUP_CONFIG: Record<string, { label: string; color: string; agentCount: number }> = {
  security: { label: '🛡️ Security',  color: '#E24B4A', agentCount: 3 },
  legal:    { label: '⚖️ Legal',     color: '#1D9E75', agentCount: 6 },
  research: { label: '🔬 Research',  color: '#7F77DD', agentCount: 4 },
  analysis: { label: '📊 Analysis',  color: '#D85A30', agentCount: 4 },
  debate:   { label: '⚔️ Debate',    color: '#BA7517', agentCount: 2 },
}

// ─── Live Discussion Panel (floating above each group table) ───
function GroupDiscussionPanel({
  center, color, feed, completedCount, totalCount, verdictStatus
}: {
  center: [number, number, number]
  color: string
  feed: GroupFeedEntry[]
  completedCount: number
  totalCount: number
  verdictStatus: string
}) {
  // Only show if there's activity
  if (feed.length === 0) return null

  const allDone = completedCount >= totalCount && totalCount > 0
  const latestEntries = feed.slice(-3) // Show last 3 entries

  return (
    <Html
      position={[center[0], center[1] + 5.5, center[2]]}
      center
      sprite
      zIndexRange={[100, 0]}
      style={{ pointerEvents: 'none' }}
    >
      <div style={{
        background: allDone
          ? (verdictStatus === "FRAUDULENT"
              ? 'linear-gradient(135deg, rgba(239,68,68,0.15), rgba(8,8,20,0.92))'
              : verdictStatus === "SUSPICIOUS"
                ? 'linear-gradient(135deg, rgba(245,158,11,0.15), rgba(8,8,20,0.92))'
                : 'linear-gradient(135deg, rgba(6,182,212,0.15), rgba(8,8,20,0.92))')
          : 'linear-gradient(135deg, rgba(8,8,20,0.92), rgba(20,20,35,0.95))',
        border: `1.5px solid ${allDone ? (verdictStatus === "FRAUDULENT" ? '#ef4444' : verdictStatus === "SUSPICIOUS" ? '#f59e0b' : '#06b6d4') : color}55`,
        borderRadius: 10,
        padding: '8px 12px',
        minWidth: 200,
        maxWidth: 260,
        backdropFilter: 'blur(12px)',
        boxShadow: `0 0 24px ${allDone ? (verdictStatus === "FRAUDULENT" ? '#ef4444' : verdictStatus === "SUSPICIOUS" ? '#f59e0b' : '#06b6d4') : color}25, 0 4px 16px rgba(0,0,0,0.5)`,
        fontFamily: "'Inter', sans-serif",
      }}>
        {/* Header: progress */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          borderBottom: `1px solid ${color}30`, paddingBottom: 5, marginBottom: 5,
        }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: allDone ? (verdictStatus === "FRAUDULENT" ? '#ef4444' : verdictStatus === "SUSPICIOUS" ? '#f59e0b' : '#06b6d4') : color, letterSpacing: 0.5 }}>
            {allDone ? '✅ COMPLETE' : '💬 LIVE'}
          </span>
          <span style={{ fontSize: 9, color: '#94a3b8', fontFamily: "'JetBrains Mono', monospace" }}>
            {completedCount}/{totalCount}
          </span>
        </div>

        {/* Feed entries */}
        {latestEntries.map((entry, i) => (
          <div key={i} style={{
            marginBottom: i < latestEntries.length - 1 ? 4 : 0,
            padding: '3px 0',
            borderBottom: i < latestEntries.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
          }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 4, marginBottom: 1,
            }}>
              <span style={{
                width: 5, height: 5, borderRadius: '50%',
                background: entry.state === 'complete' ? (verdictStatus === "FRAUDULENT" ? '#ef4444' : verdictStatus === "SUSPICIOUS" ? '#f59e0b' : '#06b6d4') : color,
                display: 'inline-block', flexShrink: 0,
                boxShadow: entry.state === 'speaking' ? `0 0 6px ${color}` : 'none',
                animation: entry.state === 'speaking' ? 'pulse 1.5s infinite' : 'none',
              }} />
              <span style={{ fontSize: 9, fontWeight: 600, color: entry.state === 'complete' ? (verdictStatus === "FRAUDULENT" ? '#fca5a5' : verdictStatus === "SUSPICIOUS" ? '#fde047' : '#99f6e4') : '#e2e8f0' }}>
                {entry.agentName.length > 22 ? entry.agentName.substring(0, 20) + '..' : entry.agentName}
              </span>
            </div>
            <div style={{
              fontSize: 9, color: '#94a3b8', lineHeight: 1.3, paddingLeft: 9,
              maxHeight: 28, overflow: 'hidden',
            }}>
              {entry.text.length > 90 ? entry.text.substring(0, 88) + '...' : entry.text}
            </div>
          </div>
        ))}

        {/* Progress bar */}
        <div style={{
          marginTop: 5, height: 2, background: 'rgba(255,255,255,0.08)', borderRadius: 1, overflow: 'hidden',
        }}>
          <div style={{
            height: '100%', width: `${(completedCount / Math.max(totalCount, 1)) * 100}%`,
            background: allDone ? (verdictStatus === "FRAUDULENT" ? '#ef4444' : verdictStatus === "SUSPICIOUS" ? '#f59e0b' : '#06b6d4') : `linear-gradient(90deg, ${color}, ${color}aa)`,
            borderRadius: 1, transition: 'width 0.6s ease',
          }} />
        </div>
      </div>
    </Html>
  )
}

// ─── Round table per group ───
function GroupTable({ center, tableR, color, label }: { center: [number, number, number], tableR: number, color: string, label: string }) {
  return (
    <group position={[center[0], center[1] + 0.01, center[2]]}>
      {/* Floor ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[tableR + 2, tableR + 2.2, 48]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.2} transparent opacity={0.4} />
      </mesh>

      {/* Table top */}
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[tableR, tableR, 0.07, 24]} />
        <meshStandardMaterial color="#2a1c12" metalness={0.15} roughness={0.5} />
      </mesh>
      {/* Table edge */}
      <mesh position={[0, 0.72, 0]}>
        <torusGeometry args={[tableR, 0.02, 8, 32]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.15} metalness={0.5} roughness={0.3} />
      </mesh>
      {/* Pedestal */}
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.3, 0.7, 12]} />
        <meshStandardMaterial color="#1a1210" metalness={0.3} roughness={0.5} />
      </mesh>
      {/* Center disc */}
      <mesh position={[0, 0.77, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[tableR * 0.45, 24]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.1} transparent opacity={0.35} />
      </mesh>

      {/* Label */}
      <Text position={[0, 1.1, tableR + 2.8]} fontSize={0.4} color={color} anchorX="center" anchorY="middle" outlineWidth={0.02} outlineColor="#000" fontWeight="bold">
        {label}
      </Text>
    </group>
  )
}

export default function Courtroom50({ 
  wsMessage, 
  cameraFollow,
  caseFile,
  docType,

  case_type,
  doc_type,
  fraud_type,
  case_id,
  evidence,
  verdict
}: Courtroom50Props) {
  const [agentStates, setAgentStates] = useState<Record<string, AgentStateData>>({})
  const [speakingAgentId, setSpeakingAgentId] = useState<string | null>(null)
  const [messengerPhase, setMessengerPhase] = useState<MessengerPhase>('idle')

  // ─── Group discussion feed state ───
  const [groupFeeds, setGroupFeeds] = useState<Record<string, GroupFeedEntry[]>>({})
  const [groupCompleted, setGroupCompleted] = useState<Record<string, Set<string>>>({})
  const [docTypeState, setDocTypeState] = useState<string>('AADHAAR')

  // ─── Sentinel Real-Time State & Listeners ───
  const [tribunalProgress, setTribunalProgress] = useState(0)
  const [currentAgent, setCurrentAgent] = useState("")
  const [_firReady, setFirReady] = useState(false)
  const [verdictRevealed, setVerdictRevealed] = useState(false)

  // Listen to Firebase Realtime DB at /nexus_sentinel/tribunal_status
  useEffect(() => {
    if (!case_id) return;

    const statusRef = ref(db, "/nexus_sentinel/tribunal_status");
    const unsubscribe = onValue(statusRef, (snapshot) => {
      const val = snapshot.val();
      if (val) {
        setTribunalProgress(val.progress || 0);
        setCurrentAgent(val.current_agent || "");
        setFirReady(!!val.fir_ready);
      }
    });

    return () => unsubscribe();
  }, [case_id]);

  // Handle verdict reveal when progress hits 100
  useEffect(() => {
    if (tribunalProgress >= 100) {
      setVerdictRevealed(true);
    } else {
      setVerdictRevealed(false);
    }
  }, [tribunalProgress]);

  // Tribunal Auto-Simulation Driver for the host view
  useEffect(() => {
    if (!case_id) return;

    const statusRef = ref(db, "/nexus_sentinel/tribunal_status");
    let hasStarted = false;

    const checkAndStart = onValue(statusRef, (snapshot) => {
      if (hasStarted) return;
      hasStarted = true;
      const val = snapshot.val();

      if (!val || !val.active || val.progress === 0) {
        startSimulation();
      }
    }, { onlyOnce: true });

    const startSimulation = async () => {
      // 1. Initialize tribunal_status in Firebase RTDB
      await update(ref(db, "/nexus_sentinel"), {
        tribunal_status: {
          active: true,
          progress: 0,
          current_agent: "",
          fir_ready: false
        }
      });

      // 2. Trigger real backend multi-agent pipeline
      try {
        await fetch(`${location.protocol}//${location.host}/api/pipeline/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            session_id: case_id,
            input: `Sentinel detected severe document forgery/alteration. Case ID: ${case_id}, Type: ${case_type}, Details: ${fraud_type}`,
            username: "Sentinel_System"
          })
        });
      } catch (e) {
        console.warn("Backend start pipeline trigger warning:", e);
      }

      // 3. Step-by-step 1.5s simulation timer
      const agentsToAnimate = [
        'ipc_classifier',
        'it_act',
        'aadhaar_act',
        'pan_act',
        'nfc_evidence',
        'victim_impact',
        'syndicate_flag',
        'fir_drafter',
        'evidence_analyzer',
        'precedent_research',
        'debate',
        'alert_router'
      ];

      let currentIdx = 0;
      const intervalId = setInterval(async () => {
        if (currentIdx < agentsToAnimate.length) {
          const nextAgent = agentsToAnimate[currentIdx];
          const nextProgress = Math.round(((currentIdx + 1) / agentsToAnimate.length) * 100);
          
          await update(ref(db, "/nexus_sentinel/tribunal_status"), {
            progress: nextProgress,
            current_agent: nextAgent
          });
          currentIdx++;
        } else {
          clearInterval(intervalId);
          // Set fir_ready = true when debate concludes
          await update(ref(db, "/nexus_sentinel/tribunal_status"), {
            progress: 100,
            fir_ready: true
          });
        }
      }, 1500);

      return () => clearInterval(intervalId);
    };

    return () => checkAndStart();
  }, [case_id, case_type, fraud_type]);

  const computedVerdict = useMemo(() => {
    if (verdict) return verdict.toUpperCase();
    const score = evidence?.fraud_score || 0;
    if (score >= 60) return "FRAUD";
    if (score >= 30) return "SUSPICIOUS";
    return "GENUINE";
  }, [verdict, evidence]);

  const getVerdictStatus = () => {
    if (case_id) {
      const cv = computedVerdict;
      if (cv.includes("FRAUD") || cv.includes("FORGED")) return "FRAUDULENT";
      if (cv.includes("SUSPICIOUS")) return "SUSPICIOUS";
      return "GENUINE";
    }
    const verdict = wsMessage?.verdict || wsMessage?.data?.verdict || caseFile?.verdict || "";
    const risk = wsMessage?.risk_level || wsMessage?.riskLevel || caseFile?.riskLevel || caseFile?.risk_level || "low";
    
    const vUpper = verdict.toUpperCase();
    if (vUpper.includes("FRAUD") || risk.toUpperCase() === "HIGH") return "FRAUDULENT";
    if (vUpper.includes("SUSPICIOUS") || risk.toUpperCase() === "MEDIUM") return "SUSPICIOUS";
    if (vUpper.includes("GENUINE") || risk.toUpperCase() === "LOW") return "GENUINE";
    
    return "GENUINE";
  };
  
  const verdictStatus = getVerdictStatus();

  const handleEvent = useCallback((d: any) => {
    if (!d || !d.type) return
    switch (d.type) {
      case 'session_start':
      case 'SESSION_START':
        setAgentStates({}); setSpeakingAgentId(null); setMessengerPhase('idle')
        setGroupFeeds({}); setGroupCompleted({})
        if (d.topic) {
          const match = d.topic.match(/Document:\s*([A-Z_]+)/i)
          if (match) {
            setDocTypeState(match[1])
          } else {
            const tUpper = d.topic.toUpperCase();
            if (tUpper.includes("PROPERTY_DEED")) setDocTypeState("PROPERTY_DEED")
            else if (tUpper.includes("RENTAL_AGREEMENT")) setDocTypeState("RENTAL_AGREEMENT")
            else if (tUpper.includes("COURT_ORDER")) setDocTypeState("COURT_ORDER")
            else if (tUpper.includes("AFFIDAVIT")) setDocTypeState("AFFIDAVIT")
            else if (tUpper.includes("POWER OF ATTORNEY") || tUpper.includes("POA")) setDocTypeState("POA")
            else if (tUpper.includes("EMPLOYMENT_CONTRACT")) setDocTypeState("EMPLOYMENT_CONTRACT")
            else if (tUpper.includes("PAN")) setDocTypeState("PAN")
            else setDocTypeState("AADHAAR")
          }
        }
        break

      case 'AGENT_ROSTER':
        setMessengerPhase('to_security')
        if (d.agents && Array.isArray(d.agents)) {
          setAgentStates(prev => {
            const next = { ...prev }
            d.agents.forEach((a: any) => {
              next[a.id] = { state: 'active', bubble: '', name: a.name, category: a.category, color: a.color }
            })
            return next
          })
        }
        break

      case 'AGENT_START':
        if (d.agentId) {
          setSpeakingAgentId(d.agentId)
          const agentName = d.name || d.agentId.replace(/_/g, ' ')
          setAgentStates(prev => ({
            ...prev,
            [d.agentId]: {
              ...prev[d.agentId], state: 'speaking' as AvatarState,
              name: agentName,
              category: d.category || prev[d.agentId]?.category || '',
              color: d.color || prev[d.agentId]?.color || '#666',
              bubble: '💭 Analyzing...', },
          }))

          // Add to group feed — show agent started analyzing
          const groupKey = getAgentGroup(d.agentId)
          setGroupFeeds(prev => {
            const feed = [...(prev[groupKey] || [])]
            feed.push({
              agentName,
              text: '💭 Analyzing...',
              state: 'speaking',
              time: Date.now(),
            })
            return { ...prev, [groupKey]: feed.slice(-6) }
          })

          if (['research','legal','analysis','indian_context'].includes(d.category)) {
            setMessengerPhase(prev => prev === 'to_security' ? 'to_specialists' : prev)
          }
          if (d.category === 'debate') setMessengerPhase('to_debate')
          if (d.agentId === 'supreme_judge') setMessengerPhase('to_judge')
        }
        break

      case 'AGENT_COMPLETE':
        if (d.agentId) {
          setSpeakingAgentId(prev => prev === d.agentId ? null : prev)
          const completeName = d.name || d.agentId.replace(/_/g, ' ')
          const bubbleText = d.bubble || ''
          setAgentStates(prev => ({
            ...prev,
            [d.agentId]: { ...prev[d.agentId], state: 'complete' as AvatarState, bubble: bubbleText },
          }))

          // Update group feed — replace speaking with verdict text
          const grpKey = getAgentGroup(d.agentId)
          setGroupFeeds(prev => {
            const feed = [...(prev[grpKey] || [])]
            // Remove the "Analyzing..." entry for this agent and add completion
            const filtered = feed.filter(e => !(e.agentName === completeName && e.state === 'speaking'))
            filtered.push({
              agentName: completeName,
              text: bubbleText || '✅ Analysis complete',
              state: 'complete',
              time: Date.now(),
            })
            return { ...prev, [grpKey]: filtered.slice(-6) }
          })

          // Track group completion count
          setGroupCompleted(prev => {
            const set = new Set(prev[grpKey] || [])
            set.add(d.agentId)
            return { ...prev, [grpKey]: set }
          })
        }
        break

      case 'session_complete':
      case 'COMPLETE':
        setSpeakingAgentId(null); setMessengerPhase('idle')
        setAgentStates(prev => {
          const next = { ...prev }
          if (next['supreme_judge']) next['supreme_judge'] = { ...next['supreme_judge'], state: 'speaking', bubble: '⚖️ Verdict' }
          return next
        })
        setTimeout(() => {
          setAgentStates(prev => {
            const next: Record<string, AgentStateData> = {}
            Object.entries(prev).forEach(([id, data]) => {
              next[id] = { ...data, state: id === 'supreme_judge' ? 'complete' : 'idle' }
            })
            return next
          })
        }, 5000)
        break

      case 'phase':
        if (d.phase === 'security_agents') setMessengerPhase('to_security')
        if (d.phase === 'parallel_specialists') setMessengerPhase('to_specialists')
        if (d.phase === 'debate') setMessengerPhase('to_debate')
        if (d.phase === 'verdict') setMessengerPhase('to_judge')
        break
    }
  }, [])

  useEffect(() => { if (wsMessage) handleEvent(wsMessage) }, [wsMessage, handleEvent])

  const allAgentIds = Object.keys(AGENT_POSITIONS)

  // Compute group panel data
  const groupPanels = useMemo(() => {
    return Object.entries(GROUP_CONFIG).map(([groupKey, config]) => {
      const center = GROUP_CENTERS[groupKey]
      if (!center) return null
      const feed = groupFeeds[groupKey] || []
      const completed = groupCompleted[groupKey]?.size || 0
      return {
        groupKey,
        center,
        color: config.color,
        feed,
        completedCount: completed,
        totalCount: config.agentCount,
      }
    }).filter(Boolean) as {
      groupKey: string; center: [number, number, number]; color: string;
      feed: GroupFeedEntry[]; completedCount: number; totalCount: number
    }[]
  }, [groupFeeds, groupCompleted])

  const displayLine2 = useMemo(() => {
    if (case_type === "CARD_FRAUD") {
      return `${(doc_type || "AADHAAR").toUpperCase()} FRAUD CASE`;
    } else if (case_type === "LEGAL_DOC_FRAUD") {
      const cleanDoc = (doc_type || "PROPERTY_DEED").replace(/_/g, " ").toUpperCase();
      return `${cleanDoc} FORGERY`;
    }
    return `${(docType || docTypeState || "AADHAAR").toUpperCase()} FRAUD CASE`;
  }, [case_type, doc_type, docType, docTypeState]);

  const displayLine3 = useMemo(() => {
    if (case_id) {
      return `Case: ${case_id.substring(0, 8).toUpperCase()}`;
    }
    const cid = caseFile?.case_id || wsMessage?.session_id || wsMessage?.sessionId || "UNKNOWN";
    return `CASE ID: ${cid.substring(0, 8).toUpperCase()}`;
  }, [case_id, caseFile, wsMessage]);

  const docColor = useMemo(() => {
    if (case_id) {
      const cv = computedVerdict;
      if (cv.includes("FRAUD") || cv.includes("FORGED")) return "#ef4444"; // red
      if (cv.includes("SUSPICIOUS")) return "#f59e0b"; // amber
      return "#06b6d4"; // cyan
    }
    return verdictStatus === "FRAUDULENT" ? "#ef4444" : verdictStatus === "SUSPICIOUS" ? "#f59e0b" : "#06b6d4";
  }, [case_id, computedVerdict, verdictStatus]);

  const docSize: [number, number, number] = useMemo(() => {
    if (case_type === "LEGAL_DOC_FRAUD") {
      return [4.5, 0.1, 3.2]; // slightly larger for A4
    }
    return [4, 0.1, 2.5]; // standard size
  }, [case_type]);

  const targetScore = evidence?.fraud_score || 0;
  const animatedScore = (tribunalProgress / 100) * targetScore;

  const gaugeColor = useMemo(() => {
    if (animatedScore <= 30) return "#22c55e"; // green
    if (animatedScore <= 60) return "#f59e0b"; // amber
    if (animatedScore <= 80) return "#f97316"; // orange
    return "#ef4444"; // red
  }, [animatedScore]);

  const washColor = useMemo(() => {
    if (!verdictRevealed) return null;
    const v = computedVerdict;
    if (v.includes("FRAUD") || v.includes("FORGED")) return "#EF4444"; // red
    if (v.includes("SUSPICIOUS")) return "#F59E0B"; // amber
    return "#00BCD4"; // cyan
  }, [verdictRevealed, computedVerdict]);

  const renderEvidenceBoard = () => {
    if (!case_id) return null;

    if (case_type === "CARD_FRAUD") {
      const checks = evidence?.failed_checks || [];
      const isFailed = (checkName: string) => checks.some((c: string) => c.toLowerCase().includes(checkName.toLowerCase()));

      return (
        <Html position={[-6, 2.8, -16]} center sprite zIndexRange={[100, 0]}>
          <div style={{
            background: 'rgba(10, 15, 30, 0.95)',
            border: '2px solid #00BCD4',
            borderRadius: '12px',
            padding: '16px',
            color: '#fff',
            width: '320px',
            fontFamily: "'Inter', sans-serif",
            backdropFilter: 'blur(10px)',
            boxShadow: '0 0 20px rgba(0, 188, 212, 0.3)',
          }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '13px', fontWeight: 800, color: '#00BCD4', borderBottom: '1px solid rgba(0, 188, 212, 0.2)', paddingBottom: '6px' }}>
              🔍 CARD INTEGRITY CROSS-CHECK
            </h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#8888a4' }}>
                  <th style={{ textAlign: 'left', paddingBottom: '6px' }}>Audit Target</th>
                  <th style={{ textAlign: 'left', paddingBottom: '6px' }}>Extracted</th>
                  <th style={{ textAlign: 'right', paddingBottom: '6px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ color: isFailed("nfc") ? '#ef4444' : '#22c55e', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ padding: '8px 0', fontWeight: 600 }}>NFC Name</td>
                  <td style={{ padding: '8px 0' }}>{evidence?.nfc_name || 'UNKNOWN'}</td>
                  <td style={{ padding: '8px 0', textAlign: 'right', fontWeight: 800 }}>{isFailed("nfc") ? 'FAIL' : 'PASS'}</td>
                </tr>
                <tr style={{ color: isFailed("qr") ? '#ef4444' : '#22c55e', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ padding: '8px 0', fontWeight: 600 }}>QR Name</td>
                  <td style={{ padding: '8px 0' }}>{evidence?.qr_name || 'UNKNOWN'}</td>
                  <td style={{ padding: '8px 0', textAlign: 'right', fontWeight: 800 }}>{isFailed("qr") ? 'FAIL' : 'PASS'}</td>
                </tr>
                <tr style={{ color: isFailed("ocr") ? '#ef4444' : '#22c55e' }}>
                  <td style={{ padding: '8px 0', fontWeight: 600 }}>OCR Name</td>
                  <td style={{ padding: '8px 0' }}>{evidence?.ocr_name || 'UNKNOWN'}</td>
                  <td style={{ padding: '8px 0', textAlign: 'right', fontWeight: 800 }}>{isFailed("ocr") ? 'FAIL' : 'PASS'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Html>
      );
    } else {
      const findings = evidence?.findings || [];
      
      return (
        <Html position={[-6, 2.8, -16]} center sprite zIndexRange={[100, 0]}>
          <div style={{
            background: 'rgba(15, 10, 25, 0.95)',
            border: '2px solid #8B5CF6',
            borderRadius: '12px',
            padding: '16px',
            color: '#fff',
            width: '320px',
            fontFamily: "'Inter', sans-serif",
            backdropFilter: 'blur(10px)',
            boxShadow: '0 0 20px rgba(139, 92, 246, 0.3)',
          }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '13px', fontWeight: 800, color: '#A78BFA', borderBottom: '1px solid rgba(139, 92, 246, 0.2)', paddingBottom: '6px' }}>
              ⚖️ DOCUMENT FORENSIC FINDINGS
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '11px', maxHeight: '180px', overflowY: 'auto' }}>
              {findings.length > 0 ? (
                findings.map((f: string, idx: number) => {
                  let emoji = "🟡";
                  if (f.toUpperCase().includes("CRITICAL")) emoji = "🔴";
                  else if (f.toUpperCase().includes("HIGH")) emoji = "🟠";

                  return (
                    <div key={idx} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '6px' }}>
                      <span style={{ fontSize: '12px' }}>{emoji}</span>
                      <span style={{ lineHeight: '1.4' }}>{f}</span>
                    </div>
                  );
                })
              ) : (
                <div style={{ color: '#8888a4', fontStyle: 'italic', textAlign: 'center', padding: '12px 0' }}>
                  No forensic anomalies detected in document content.
                </div>
              )}
            </div>
          </div>
        </Html>
      );
    }
  };

  return (
    <>
      <EffectComposer>
        <Bloom luminanceThreshold={0.4} luminanceSmoothing={0.8} intensity={0.5} mipmapBlur />
        <Vignette eskil={false} offset={0.2} darkness={0.45} />
      </EffectComposer>

      <CameraController speakingAgentId={speakingAgentId} messengerPhase={messengerPhase} enabled={cameraFollow} />

      <fog attach="fog" args={['#1a140e', 25, 90]} />

      {/* ═══ LIGHTING ═══ */}
      <ambientLight intensity={washColor ? 1.5 : 0.5} color={washColor || "#fff5e8"} />
      <hemisphereLight args={[washColor || '#c0a080', washColor ? '#1a0508' : '#0a0508', 0.4]} />
      <directionalLight position={[10, 30, 15]} intensity={1.3} color="#fff0d0" castShadow shadow-mapSize={2048} />
      {washColor && (
        <pointLight position={[0, 10, -20]} color={washColor} intensity={3.5} distance={50} decay={1.5} />
      )}

      {/* Group lights — matched to 5 group centers */}
      <pointLight position={[0, 5, -8]}    color="#E24B4A" intensity={0.8} distance={14} decay={2} />
      <pointLight position={[-10, 5, -22]} color="#1D9E75" intensity={0.8} distance={14} decay={2} />
      <pointLight position={[10, 5, -22]}  color="#7F77DD" intensity={0.8} distance={14} decay={2} />
      <pointLight position={[-10, 5, -38]} color="#D85A30" intensity={0.7} distance={14} decay={2} />
      <pointLight position={[10, 5, -38]}  color="#BA7517" intensity={0.9} distance={14} decay={2} />

      {/* Judge spotlight */}
      <spotLight position={[0, 15, 4]} angle={0.3} penumbra={0.8} intensity={3} color="#d4af37" castShadow />

      <Stars radius={100} depth={60} count={1200} factor={3} fade speed={0.3} />

      {/* ═══ ENVIRONMENT ═══ */}
      <group position={[0, -0.5, 0]}>
        {/* Floor */}
        <Plane args={[60, 70]} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -20]} receiveShadow>
          <meshStandardMaterial color="#2a1a0e" metalness={0.15} roughness={0.6} />
        </Plane>
        <gridHelper args={[60, 40, '#3a2a18', '#2e1e12']} position={[0, 0.01, -20]} />
        <ContactShadows position={[0, 0.02, -20]} opacity={0.35} scale={70} blur={2} color="#1a0e06" />

        {/* Center aisle line — golden stripe for messenger path */}
        <mesh position={[0, 0.03, -20]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.1, 55]} />
          <meshStandardMaterial color="#d4af37" emissive="#d4af37" emissiveIntensity={0.15} transparent opacity={0.3} />
        </mesh>

        {/* Back wall */}
        <mesh position={[0, 7, -56]} receiveShadow>
          <boxGeometry args={[50, 16, 0.5]} />
          <meshStandardMaterial color="#1a1410" metalness={0.15} roughness={0.8} />
        </mesh>
        <mesh position={[0, 14.9, -55.74]}>
          <boxGeometry args={[50, 0.06, 0.06]} />
          <meshStandardMaterial color="#d4af37" emissive="#d4af37" emissiveIntensity={0.3} metalness={0.9} />
        </mesh>

        {/* Side walls */}
        <mesh position={[-25, 6, -20]}>
          <boxGeometry args={[0.3, 14, 60]} />
          <meshStandardMaterial color="#14100c" roughness={0.9} transparent opacity={0.6} />
        </mesh>
        <mesh position={[25, 6, -20]}>
          <boxGeometry args={[0.3, 14, 60]} />
          <meshStandardMaterial color="#14100c" roughness={0.9} transparent opacity={0.6} />
        </mesh>

        {/* ═══ Case Title Text Display ═══ */}
        <Text position={[0, 12.5, -55.7]} fontSize={1.8} color="#d4af37" outlineWidth={0.03} outlineColor="#000" letterSpacing={0.25} fontWeight="bold">
          AGNI NETRA
        </Text>
        <Text position={[0, 11.0, -55.7]} fontSize={0.7} color="#a08050" outlineWidth={0.015} outlineColor="#000" fontWeight="bold" letterSpacing={0.15}>
          {displayLine2}
        </Text>
        <Text position={[0, 9.8, -55.7]} fontSize={0.45} color="#8888a4" letterSpacing={0.2}>
          {displayLine3}
        </Text>

        {/* ═══ FRAUD SEVERITY GAUGE ═══ */}
        {case_id && (
          <group position={[0, 8.2, -55.7]}>
            <Text position={[0, 0.8, 0]} fontSize={0.3} color="#8888a4" letterSpacing={0.1}>
              FRAUD SEVERITY SCORE
            </Text>
            <Text position={[0, 0, 0]} fontSize={1.2} color={gaugeColor} fontWeight="bold">
              {Math.round(animatedScore)}
            </Text>
            <mesh position={[0, -0.6, 0]}>
              <boxGeometry args={[4, 0.1, 0.1]} />
              <meshStandardMaterial color="#222" />
            </mesh>
            <mesh position={[-2 + (animatedScore / 100) * 2, -0.6, 0.01]}>
              <boxGeometry args={[(animatedScore / 100) * 4, 0.12, 0.12]} />
              <meshStandardMaterial color={gaugeColor} emissive={gaugeColor} emissiveIntensity={0.5} />
            </mesh>
          </group>
        )}

        {/* ═══ JUDGE BENCH ═══ */}
        <mesh position={[0, 3, 0]} castShadow receiveShadow>
          <boxGeometry args={[7, 6.5, 2.5]} />
          <meshStandardMaterial color="#1a1210" metalness={0.3} roughness={0.4} />
        </mesh>
        <mesh position={[0, 6.3, 0]}>
          <boxGeometry args={[7.1, 0.06, 2.6]} />
          <meshStandardMaterial color="#d4af37" emissive="#d4af37" emissiveIntensity={0.5} metalness={0.9} roughness={0.15} />
        </mesh>
        <Text position={[0, 3.5, 1.26]} fontSize={0.35} color="#d4af37" fontWeight="bold" letterSpacing={0.12} outlineWidth={0.01} outlineColor="#000">
          SUPREME JUDGE
        </Text>

        {/* ═══ GROUP TABLES (5 groups, 20 agents) ═══ */}
        <GroupTable center={GROUP_CENTERS.security} tableR={1.8} color="#E24B4A" label="🛡 SECURITY" />
        <GroupTable center={GROUP_CENTERS.legal}    tableR={2.5} color="#1D9E75" label="⚖ LEGAL" />
        <GroupTable center={GROUP_CENTERS.research} tableR={2.2} color="#7F77DD" label="🔬 RESEARCH" />
        <GroupTable center={GROUP_CENTERS.analysis} tableR={2.2} color="#D85A30" label="📊 ANALYSIS" />
        <GroupTable center={GROUP_CENTERS.debate}   tableR={1.8} color="#BA7517" label="⚔ DEBATE" />
      </group>

      {/* Floating Thin Flat Box in Center of Courtroom */}
      <Float speed={1.5} rotationIntensity={0.2} floatIntensity={0.5} floatingRange={[1.2, 1.8]}>
        <mesh position={[0, 1.5, -20]} castShadow receiveShadow>
          <boxGeometry args={docSize} />
          <meshStandardMaterial 
            color={docColor} 
            emissive={docColor} 
            emissiveIntensity={0.6} 
            roughness={0.2} 
            metalness={0.8}
            transparent
            opacity={0.85}
          />
        </mesh>
        {/* Soft matching glow under it */}
        <pointLight position={[0, 1.4, -20]} color={docColor} intensity={2.0} distance={6} decay={2} />
      </Float>

      {/* Evidence Board floating in mid-air */}
      {renderEvidenceBoard()}

      {/* ═══ LIVE DISCUSSION PANELS (floating above each group) ═══ */}
      {groupPanels.map(panel => (
        <GroupDiscussionPanel
          key={panel.groupKey}
          center={panel.center}
          color={panel.color}
          feed={panel.feed}
          completedCount={panel.completedCount}
          totalCount={panel.totalCount}
          verdictStatus={verdictStatus}
        />
      ))}

      {/* ═══ MESSENGER ═══ */}
      <Messenger phase={messengerPhase} />

      {/* ═══ 20 AGENTS ═══ */}
      {allAgentIds.map(agentId => {
        const pos = AGENT_POSITIONS[agentId]
        const s = agentStates[agentId] || DEFAULT_STATE
        return (
          <AgentAvatar
            key={agentId}
            agentId={agentId}
            name={s.name || agentId.replace(/_/g, ' ')}
            category={s.category}
            color={s.color || '#666'}
            position={pos}
            state={s.state}
            bubble={s.bubble}
            faceAngle={AGENT_FACE_ANGLES[agentId] || 0}
          />
        )
      })}

      {/* DHARMARAKSHA NEW — Specialist Agent Spheres */}
      <DharmarakshaAgentOrbs verdictStatus={verdictStatus} case_id={case_id} currentAgent={currentAgent} />
    </>
  )
}

// ═══════════════════════════════════════════════════════════════════
// DHARMARAKSHA NEW — Floating Specialist agent orbs above the courtroom
// ═══════════════════════════════════════════════════════════════════

const SENSOR_AGENT_LABELS = [
  'Alert Router',
  'Threat Detector',
  'Access Guard',
  'IPC Classifier',
  'IT Act',
  'Aadhaar Act',
  'PAN Act',
  'FIR Drafter',
  'Victim Impact',
  'Precedent Research',
  'Case Historian',
  'Statute Lookup',
  'Evidence Compiler',
  'Evidence Analyzer',
  'NFC Evidence',
  'Signature Forensics',
  'Document Integrity',
  'Debate',
  'Syndicate Flag',
] as const

const SENSOR_AGENT_IDS = [
  'alert_router',
  'threat_detector',
  'access_guard',
  'ipc_classifier',
  'it_act',
  'aadhaar_act',
  'pan_act',
  'fir_drafter',
  'victim_impact',
  'precedent_research',
  'case_historian',
  'statute_lookup',
  'evidence_compiler',
  'evidence_analyzer',
  'nfc_evidence',
  'signature_forensics',
  'document_integrity',
  'debate',
  'syndicate_flag',
] as const

// 19 positions in an arc above the back wall
const ORB_POSITIONS: [number, number, number][] = [
  [-18, 10.0, -54],
  [-16, 10.4, -54],
  [-14, 10.8, -54],
  [-12, 11.1, -54],
  [-10, 11.4, -54],
  [-8,  11.7, -54],
  [-6,  11.9, -54],
  [-4,  12.1, -54],
  [-2,  12.3, -54],
  [ 0,  12.4, -54],
  [ 2,  12.3, -54],
  [ 4,  12.1, -54],
  [ 6,  11.9, -54],
  [ 8,  11.7, -54],
  [ 10, 11.4, -54],
  [ 12, 11.1, -54],
  [ 14, 10.8, -54],
  [ 16, 10.4, -54],
  [ 18, 10.0, -54],
]

function DharmarakshaAgentOrbs({ 
  verdictStatus,
  case_id,
  currentAgent
}: { 
  verdictStatus: string;
  case_id?: string;
  currentAgent?: string;
}) {
  const { activeAgents, eventStatus } = useAgents()

  const getGlowColor = () => {
    if (verdictStatus === "FRAUDULENT") return '#ef4444';
    if (verdictStatus === "SUSPICIOUS") return '#f59e0b';
    return '#06b6d4'; // GENUINE
  };
  const glowColorHex = getGlowColor();

  const isOrbActive = (agentId: string, index: number) => {
    if (case_id) {
      const currentAgentIdx = SENSOR_AGENT_IDS.indexOf(currentAgent as any);
      return index <= currentAgentIdx;
    }
    return (activeAgents as any).has(agentId);
  };

  const hasAnyActive = () => {
    if (case_id) return !!currentAgent;
    return activeAgents.size > 0;
  };

  if (!case_id && eventStatus !== 'processing' && activeAgents.size === 0) return null

  return (
    <group>
      {/* Label */}
      <Text
        position={[0, 14.2, -54]}
        fontSize={0.35}
        color={glowColorHex}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.01}
        outlineColor="#000"
        letterSpacing={0.3}
      >
        ⚡ AGNI NETRA SPECIALIST PIPELINE
      </Text>

      {/* Connecting line between orbs */}
      <mesh position={[0, 11.8, -54.1]}>
        <boxGeometry args={[23, 0.02, 0.02]} />
        <meshStandardMaterial
          color={glowColorHex}
          emissive={glowColorHex}
          emissiveIntensity={hasAnyActive() ? 0.4 : 0}
          transparent
          opacity={0.3}
        />
      </mesh>

      {SENSOR_AGENT_IDS.map((agentId, i) => (
        <DharmaOrb
          key={agentId}
          position={ORB_POSITIONS[i]}
          label={SENSOR_AGENT_LABELS[i]}
          active={isOrbActive(agentId, i)}
          index={i}
          verdictStatus={verdictStatus}
        />
      ))}
    </group>
  )
}

function DharmaOrb({
  position,
  label,
  active,
  index,
  verdictStatus,
}: {
  position: [number, number, number]
  label: string
  active: boolean
  index: number
  verdictStatus: string
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  const glowRef = useRef<THREE.Mesh>(null)
  const targetIntensity = active ? 2.0 : 0
  const currentIntensity = useRef(0)

  const getGlowColor = () => {
    if (verdictStatus === "FRAUDULENT") return '#ef4444';
    if (verdictStatus === "SUSPICIOUS") return '#f59e0b';
    return '#06b6d4'; // GENUINE
  };
  const glowColorHex = getGlowColor();

  useFrame((_state, delta) => {
    // Smooth lerp for emissive intensity
    currentIntensity.current += (targetIntensity - currentIntensity.current) * Math.min(delta * 4, 1)

    if (meshRef.current) {
      const mat = meshRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = currentIntensity.current
      mat.emissive = active ? new THREE.Color(glowColorHex) : new THREE.Color('#000000')

      // Gentle float animation when active
      if (active) {
        meshRef.current.position.y = position[1] + Math.sin(Date.now() * 0.003 + index) * 0.15
      }
    }

    if (glowRef.current) {
      const gMat = glowRef.current.material as THREE.MeshStandardMaterial
      gMat.opacity = currentIntensity.current * 0.12
      glowRef.current.scale.setScalar(1 + currentIntensity.current * 0.3)
    }
  })

  return (
    <group position={position}>
      {/* Outer glow sphere */}
      <mesh ref={glowRef}>
        <sphereGeometry args={[0.4, 16, 16]} />
        <meshStandardMaterial
          color={glowColorHex}
          emissive={glowColorHex}
          emissiveIntensity={0.5}
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>

      {/* Core orb */}
      <mesh ref={meshRef} castShadow>
        <sphereGeometry args={[0.12, 16, 16]} />
        <meshStandardMaterial
          color={active ? glowColorHex : '#333'}
          emissive="#000000"
          emissiveIntensity={0}
          metalness={0.8}
          roughness={0.2}
        />
      </mesh>

      {/* Point light when active */}
      {active && (
        <pointLight color={glowColorHex} intensity={1.5} distance={4} decay={2} />
      )}

      {/* Label */}
      <Text
        position={[0, -0.4, 0]}
        fontSize={0.18}
        color={active ? (verdictStatus === "FRAUDULENT" ? '#fca5a5' : verdictStatus === "SUSPICIOUS" ? '#fde047' : '#99f6e4') : '#44446a'}
        anchorX="center"
        anchorY="top"
        outlineWidth={0.005}
        outlineColor="#000"
        letterSpacing={0.08}
      >
        {label}
      </Text>
    </group>
  )
}
