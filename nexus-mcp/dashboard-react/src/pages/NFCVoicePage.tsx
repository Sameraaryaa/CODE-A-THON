import { useState, useEffect, useRef, useCallback } from 'react'

interface TranscriptEntry { speaker: 'user' | 'nexus' | 'system'; text: string; time: string }

type AppPhase = 'waiting_uid' | 'language_ask' | 'scan_document' | 'processing' | 'explaining' | 'voice_chat' | 'session_end'
type Language = 'en-IN' | 'kn-IN' | 'hi-IN' | 'ta-IN'

const API = `${location.protocol}//${location.host}`

export default function NFCVoicePage() {
  const [phase, setPhase] = useState<AppPhase>('waiting_uid')
  const [judgeCode, setJudgeCode] = useState<string | null>(null)
  const [language, setLanguage] = useState<Language>('en-IN')
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([])
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [docContext, setDocContext] = useState('')
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [_verdictText, setVerdictText] = useState('')
  const [cameraActive, setCameraActive] = useState(false)
  const [countdown, setCountdown] = useState(0)

  const synthRef = useRef(window.speechSynthesis)
  const transcriptEndRef = useRef<HTMLDivElement>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const phaseRef = useRef(phase)

  useEffect(() => { phaseRef.current = phase }, [phase])

  const addT = useCallback((speaker: TranscriptEntry['speaker'], text: string) => {
    const time = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
    setTranscript(prev => [...prev, { speaker, text, time }])
  }, [])

  useEffect(() => { transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [transcript])

  // ─── Speech ───────────────────────────────────────────────────────
  const speak = useCallback((text: string, lang?: string): Promise<void> => {
    return new Promise(resolve => {
      synthRef.current.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.rate = 0.9; u.pitch = 1.0; u.lang = lang || language
      u.onstart = () => setIsSpeaking(true)
      u.onend = () => { setIsSpeaking(false); resolve() }
      u.onerror = () => { setIsSpeaking(false); resolve() }
      synthRef.current.speak(u)
    })
  }, [language])

  const listen = useCallback((lang?: string): Promise<string> => {
    return new Promise((resolve, reject) => {
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      if (!SR) { reject('Not supported'); return }
      const r = new SR(); r.continuous = false; r.interimResults = false; r.lang = lang || language
      r.onstart = () => setIsListening(true)
      r.onend = () => setIsListening(false)
      r.onerror = (e: any) => { setIsListening(false); reject(e.error) }
      r.onresult = (e: any) => { setIsListening(false); resolve(e.results[0][0].transcript as string) }
      r.start()
    })
  }, [language])

  // ─── WebSocket ────────────────────────────────────────────────────
  useEffect(() => {
    function connect() {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
      const ws = new WebSocket(`${proto}//${location.host}/ws`)
      wsRef.current = ws
      ws.onopen = () => console.log('[POS] WebSocket connected')
      ws.onmessage = (e) => {
        try {
          const d = JSON.parse(e.data)
          console.log('[POS] WS event:', d.type)
          if (d.type === 'session_complete' && phaseRef.current !== 'session_end' && phaseRef.current !== 'waiting_uid') {
            handleVerdictReceived(d)
          }
        } catch {}
      }
      ws.onclose = () => { console.log('[POS] WS reconnecting...'); setTimeout(connect, 2000) }
      ws.onerror = () => ws.close()
    }
    connect()
    return () => wsRef.current?.close()
  }, [])

  // ─── Auto-start on mount ─────────────────────────────────────────
  useEffect(() => {
    const s = new SpeechSynthesisUtterance(''); s.volume = 0; synthRef.current.speak(s)
    startUIDScan()
  }, [])

  // ─── Step 1: UID Scan ─────────────────────────────────────────────
  const startUIDScan = useCallback(async () => {
    if (!('NDEFReader' in window)) {
      addT('system', 'Unique Identification reader not available.')
      return
    }
    addT('system', 'Waiting for Unique Identification Card...')
    try {
      const ndef = new (window as any).NDEFReader(); await ndef.scan()
      ndef.onreading = (event: any) => {
        let tag = ''
        try {
          const dec = new TextDecoder()
          for (const rec of event.message.records) { if (rec.recordType === 'text') { tag = dec.decode(rec.data); break } }
        } catch {}
        if (tag.startsWith('JUDGE_NEXUS')) handleUIDDetected(tag)
        else addT('system', 'Unknown card. Use authorized ID card.')
      }
      ndef.onreadingerror = () => addT('system', 'Card read error — tap again.')
    } catch (err: any) { addT('system', `UID error: ${err.message}`) }
  }, [addT])

  // ─── Step 2: UID Detected → Ask language by VOICE ─────────────────
  const handleUIDDetected = useCallback(async (tag: string) => {
    setJudgeCode(tag)
    addT('system', `✅ ID Card verified → ${tag}`)
    setPhase('language_ask')

    // Ask in multiple languages so everyone understands
    await speak('Welcome. Which language do you prefer? English, Kannada, Hindi, or Tamil?', 'en-IN')
    await speak('ನಿಮ್ಮ ಭಾಷೆ ಯಾವುದು? ಕನ್ನಡ, ಇಂಗ್ಲಿಷ್, ಹಿಂದಿ, ಅಥವಾ ತಮಿಳ್?', 'kn-IN')

    // Listen for their spoken response
    try {
      const spoken = await listen('en-IN')
      addT('user', spoken)
      addT('system', 'Detecting language...')

      // Use Gemini to detect which language they said
      const res = await fetch(`${API}/api/detect-language`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spokenText: spoken }),
      })
      const data = await res.json()
      const detectedLang = data.language as Language
      setLanguage(detectedLang)

      const langNames: Record<string, string> = { 'en-IN': 'English', 'kn-IN': 'Kannada', 'hi-IN': 'Hindi', 'ta-IN': 'Tamil' }
      addT('system', `Language: ${langNames[detectedLang]}`)

      // Confirm in their language — camera opens automatically
      const confirmMsgs: Record<string, string> = {
        'en-IN': 'English selected. The camera is opening now. Please place the document in front of the camera.',
        'kn-IN': 'ಕನ್ನಡ ಆಯ್ಕೆ ಮಾಡಲಾಗಿದೆ. ಕ್ಯಾಮೆರಾ ತೆರೆಯುತ್ತಿದೆ. ದಯವಿಟ್ಟು ದಾಖಲೆಯನ್ನು ಕ್ಯಾಮೆರಾ ಮುಂದೆ ಇಡಿ.',
        'hi-IN': 'हिन्दी चुनी गई। कैमरा खुल रहा है। कृपया दस्तावेज़ को कैमरे के सामने रखें।',
        'ta-IN': 'தமிழ் தேர்ந்தெடுக்கப்பட்டது. கேமரா திறக்கிறது. ஆவணத்தை கேமரா முன் வையுங்கள்.',
      }
      await speak(confirmMsgs[detectedLang] || confirmMsgs['en-IN'], detectedLang)

      setPhase('scan_document')
      openLiveCamera()
    } catch {
      setLanguage('en-IN')
      await speak('Using English. The camera is opening now. Place the document in front.', 'en-IN')
      setPhase('scan_document')
      openLiveCamera()
    }
  }, [speak, listen, addT])

  // ─── Step 3: Live Camera → Auto-capture after 5 seconds ───────────
  const openLiveCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
      })
      streamRef.current = stream
      setCameraActive(true)
      // Video element will be connected via useEffect below
      addT('system', '📷 Camera active — place document in view. Capturing in 5 seconds...')

      // Countdown from 5
      setCountdown(5)
      let c = 5
      const timer = setInterval(() => {
        c--
        setCountdown(c)
        if (c <= 0) {
          clearInterval(timer)
          captureFrame()
        }
      }, 1000)
    } catch (err: any) {
      addT('system', `❌ Camera error: ${err.message}`)
    }
  }, [addT])

  // Connect stream to video element when it appears in DOM
  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current
      videoRef.current.play().catch(() => {})
    }
  }, [cameraActive])

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    setCameraActive(false)
  }, [])

  const captureFrame = useCallback(async () => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return

    canvas.width = video.videoWidth || 1280
    canvas.height = video.videoHeight || 720
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    stopCamera()

    addT('system', '📄 Document captured. Scanning...')
    setPhase('processing')

    const processingMsgs: Record<string, string> = {
      'en-IN': 'Document captured. The tribunal is analyzing. Please wait.',
      'kn-IN': 'ದಾಖಲೆ ಸೆರೆಹಿಡಿಯಲಾಗಿದೆ. ನ್ಯಾಯಾಲಯ ವಿಶ್ಲೇಷಿಸುತ್ತಿದೆ. ದಯವಿಟ್ಟು ನಿರೀಕ್ಷಿಸಿ.',
      'hi-IN': 'दस्तावेज़ कैप्चर हुआ। न्यायालय विश्लेषण कर रहा है। कृपया प्रतीक्षा करें।',
      'ta-IN': 'ஆவணம் பிடிக்கப்பட்டது. நீதிமன்றம் ஆய்வு செய்கிறது. தயவுசெய்து காத்திருங்கள்.',
    }
    await speak(processingMsgs[language] || processingMsgs['en-IN'])

    // Convert canvas to base64
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
    const b64 = dataUrl.split(',')[1]

    try {
      const res = await fetch(`${API}/api/document-vision`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_base64: b64, language, timestamp: new Date().toISOString() }),
      })
      if (res.ok) {
        const data = await res.json()
        setSessionId(data.sessionId)
        setDocContext(data.extractedText?.substring(0, 3000) || '')
        addT('system', `✅ Extracted ${data.extractedText?.length || 0} characters. Analyzing...`)
      } else {
        addT('system', '❌ Scan failed. Retrying...')
        setPhase('scan_document')
        openLiveCamera()
      }
    } catch (err: any) {
      addT('system', `❌ Error: ${err.message}`)
      setPhase('scan_document')
    }
  }, [language, speak, addT, stopCamera])

  // ─── Step 4: Verdict received → Brief explanation → Then questions ─
  const handleVerdictReceived = useCallback(async (d: any) => {
    // Clean verdict text — remove JSON artifacts
    let vText = ''
    if (typeof d.verdict === 'string') {
      vText = d.verdict
    } else if (d.verdict && typeof d.verdict === 'object') {
      const v = d.verdict
      vText = v.verdict || v.summary || v.text || v.analysis || v.conclusion || v.bubble || ''
      if (!vText) vText = Object.values(v).filter((x: any) => typeof x === 'string' && x.length > 10).join('. ')
    }
    // Strip any remaining JSON formatting
    vText = vText.replace(/[\{\}\[\]]/g, '').replace(/"\w+"\s*:/g, '').replace(/\\"/g, '"').replace(/\\n/g, '\n').trim()
    
    setVerdictText(vText)
    if (d.documentUrl) setPdfUrl(d.documentUrl)

    addT('nexus', `⚖️ Verdict delivered (Confidence: ${d.confidence || 0}%)`)
    setPhase('explaining')

    // Call Gemini to generate a brief, simple explanation in user's language
    let explained = false
    try {
      const res = await fetch(`${API}/api/explain-verdict`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verdict: vText, language, documentContext: docContext }),
      })
      if (res.ok) {
        const data = await res.json()
        if (data.explanation && data.explanation.length > 10) {
          addT('nexus', data.explanation)
          await speak(data.explanation)
          explained = true
        }
      }
    } catch (err) {
      console.error('Explain verdict failed:', err)
    }

    // Robust fallback: if Gemini explanation failed, speak a pre-written summary
    if (!explained) {
      const fallbackMsgs: Record<string, string> = {
        'en-IN': `The analysis is complete. The confidence level is ${d.confidence || 0} percent. Risk level is ${d.risk_level || 'medium'}. Please review the detailed report for more information.`,
        'kn-IN': `ವಿಶ್ಲೇಷಣೆ ಪೂರ್ಣವಾಗಿದೆ. ವಿಶ್ವಾಸ ಮಟ್ಟ ${d.confidence || 0} ಶೇಕಡಾ. ಅಪಾಯ ಮಟ್ಟ ${d.risk_level || 'ಮಧ್ಯಮ'}. ಹೆಚ್ಚಿನ ಮಾಹಿತಿಗಾಗಿ ವಿವರವಾದ ವರದಿ ನೋಡಿ.`,
        'hi-IN': `विश्लेषण पूरा हुआ। विश्वास स्तर ${d.confidence || 0} प्रतिशत है। जोखिम स्तर ${d.risk_level || 'मध्यम'} है। अधिक जानकारी के लिए विस्तृत रिपोर्ट देखें।`,
        'ta-IN': `பகுப்பாய்வு முடிந்தது. நம்பிக்கை நிலை ${d.confidence || 0} சதவீதம். ஆபத்து நிலை ${d.risk_level || 'நடுத்தரம'}. மேலும் தகவலுக்கு அறிக்கையைப் பாருங்கள்.`,
      }
      const msg = fallbackMsgs[language] || fallbackMsgs['en-IN']
      addT('nexus', msg)
      await speak(msg)
    }

    // Now ask if user has questions
    const askMsgs: Record<string, string> = {
      'en-IN': 'Do you have any questions about this? Please speak now.',
      'kn-IN': 'ಈ ಬಗ್ಗೆ ನಿಮಗೆ ಏನಾದರೂ ಪ್ರಶ್ನೆಗಳಿವೆಯೇ? ದಯವಿಟ್ಟು ಈಗ ಮಾತನಾಡಿ.',
      'hi-IN': 'क्या आपके कोई सवाल हैं? कृपया अभी बोलें।',
      'ta-IN': 'உங்களுக்கு ஏதேனும் கேள்விகள் உள்ளதா? தயவுசெய்து இப்போது பேசுங்கள்.',
    }
    await speak(askMsgs[language] || askMsgs['en-IN'])
    setPhase('voice_chat')
    startVoiceChatLoop()
  }, [speak, language, docContext, addT])

  // ─── Step 5: Voice Chat Loop ──────────────────────────────────────
  const startVoiceChatLoop = useCallback(async () => {
    const exitWords = ['no more', "that's all", 'no question', 'thank you', 'exit', 'bye', 'nahi', 'bas', 'saku', 'illa', 'vendaam', 'podhum']

    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        const q = await listen()
        addT('user', q)
        const lower = q.toLowerCase()
        if (exitWords.some(w => lower.includes(w))) { endSession(); return }

        addT('system', '💭 Thinking...')
        const res = await fetch(`${API}/api/voice-chat`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: q, language, sessionId, context: docContext }),
        })
        if (res.ok) {
          const data = await res.json()
          addT('nexus', data.reply)
          await speak(data.reply)
        } else { await speak('Sorry, please try again.') }
        await new Promise(r => setTimeout(r, 300))
      } catch {
        await new Promise(r => setTimeout(r, 1000))
      }
    }
  }, [listen, speak, addT, language, sessionId, docContext])

  const endSession = useCallback(async () => {
    setPhase('session_end')
    const msgs: Record<string, string> = {
      'en-IN': 'Thank you for using AGNI NETRA. Your report is on screen. Have a good day.',
      'kn-IN': 'ಅಗ್ನಿ ನೇತ್ರ ಬಳಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು. ನಿಮ್ಮ ವರದಿ ಪರದೆಯಲ್ಲಿದೆ. ಶುಭ ದಿನ.',
      'hi-IN': 'अग्नि नेत्र का उपयोग करने के लिए धन्यवाद। आपकी रिपोर्ट स्क्रीन पर है। शुभ दिन।',
      'ta-IN': 'அக்னி நேத்ரா பயன்படுத்தியதற்கு நன்றி. உங்கள் அறிக்கை திரையில் உள்ளது. நல்ல நாள்.',
    }
    const msg = msgs[language] || msgs['en-IN']
    addT('nexus', msg)
    await speak(msg)
  }, [speak, addT, language])

  // ─── Render ───────────────────────────────────────────────────────
  const accent = judgeCode ? '#22c55e' : '#f59e0b'

  return (
    <div style={{ height: '100vh', width: '100vw', display: 'flex', flexDirection: 'column', background: '#07080e', fontFamily: '"Inter", -apple-system, sans-serif', color: '#e4e4ef', overflow: 'hidden' }}>
      {/* Hidden canvas for frame capture */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {/* Header */}
      <div style={{ padding: '16px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ color: '#f59e0b', fontSize: 20 }}>◆</span>
          <span style={{ fontWeight: 700, fontSize: 16, letterSpacing: 1 }}>AGNI NETRA</span>
          <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 4, letterSpacing: 2, background: 'rgba(245,158,11,0.15)', color: '#f59e0b', fontWeight: 600 }}>AGNI NETRA TRIBUNAL</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: judgeCode ? '#22c55e' : '#55556a', display: 'inline-block' }} />
          <span style={{ color: '#8888a4' }}>{judgeCode ? 'Active' : 'Standby'}</span>
        </div>
      </div>

      {/* Main */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', padding: '0 24px' }}>
        {(isSpeaking || isListening) && (
          <div style={{ position: 'absolute', width: 200, height: 200, borderRadius: '50%', border: `2px solid ${isListening ? '#22d3ee' : accent}`, opacity: 0.3, animation: 'pulse 1.5s infinite' }} />
        )}

        {phase === 'waiting_uid' && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 64, marginBottom: 16, animation: 'pulse 2s infinite' }}>🪪</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#f59e0b', letterSpacing: 2 }}>TAP YOUR IDENTIFICATION CARD</div>
            <div style={{ fontSize: 13, color: '#55556a', marginTop: 12 }}>Place your card near the phone</div>
          </div>
        )}

        {phase === 'language_ask' && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 48, marginBottom: 16, animation: 'pulse 1.5s infinite' }}>🎙️</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#22d3ee' }}>SPEAK YOUR LANGUAGE</div>
            <div style={{ fontSize: 14, color: '#8888a4', marginTop: 8 }}>English? Kannada? Hindi? Tamil?</div>
          </div>
        )}

        {phase === 'scan_document' && (
          <div style={{ textAlign: 'center', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            {/* Video is always in DOM so ref connects */}
            <video ref={videoRef} autoPlay playsInline muted style={{
              width: '100%', maxWidth: 420, borderRadius: 12,
              border: cameraActive ? '3px solid #22c55e' : '3px solid #333',
              boxShadow: cameraActive ? '0 0 40px rgba(34,197,94,0.4)' : 'none',
              background: '#111',
            }} />
            {cameraActive && countdown > 0 ? (
              <>
                <div style={{ fontSize: 48, fontWeight: 900, color: '#22c55e', marginTop: 16, textShadow: '0 0 20px rgba(34,197,94,0.6)' }}>{countdown}</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#22c55e', animation: 'pulse 1s infinite' }}>HOLD DOCUMENT STEADY</div>
              </>
            ) : cameraActive ? (
              <div style={{ fontSize: 16, fontWeight: 700, color: '#f59e0b', marginTop: 16, animation: 'pulse 0.5s infinite' }}>📸 CAPTURING NOW...</div>
            ) : (
              <div style={{ fontSize: 16, fontWeight: 700, color: '#8888a4', marginTop: 16 }}>Opening camera...</div>
            )}
          </div>
        )}

        {phase === 'processing' && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 48, marginBottom: 16, animation: 'pulse 1.5s infinite' }}>🏛️</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#f59e0b' }}>TRIBUNAL IN SESSION</div>
            <div style={{ fontSize: 13, color: '#8888a4', marginTop: 8 }}>AI agents analyzing...</div>
            <div style={{ marginTop: 20, width: 200, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
              <div style={{ height: '100%', borderRadius: 2, background: 'linear-gradient(90deg, #f59e0b, #22c55e)', animation: 'loading 2s infinite ease-in-out' }} />
            </div>
          </div>
        )}

        {phase === 'explaining' && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>⚖️</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#22c55e' }}>EXPLAINING VERDICT</div>
            <div style={{ fontSize: 13, color: '#8888a4', marginTop: 8 }}>Listen carefully...</div>
          </div>
        )}

        {phase === 'voice_chat' && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>{isListening ? '🎙️' : '⚖️'}</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: isListening ? '#22d3ee' : '#22c55e' }}>{isListening ? 'LISTENING...' : 'ASK YOUR QUESTION'}</div>
            {pdfUrl && <a href={pdfUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', marginTop: 16, padding: '10px 20px', background: 'rgba(34,197,94,0.15)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 8, textDecoration: 'none', fontWeight: 600, fontSize: 13 }}>📄 Download Report</a>}
          </div>
        )}

        {phase === 'session_end' && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>🙏</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#22c55e' }}>SESSION COMPLETE</div>
            {pdfUrl && <a href={pdfUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', marginTop: 16, padding: '10px 20px', background: 'rgba(34,197,94,0.15)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 8, textDecoration: 'none', fontWeight: 600, fontSize: 13 }}>📄 Download Report</a>}
          </div>
        )}

        {/* Status pill */}
        <div style={{ position: 'absolute', bottom: 20, display: 'flex', alignItems: 'center', gap: 10, padding: '10px 24px', borderRadius: 100, background: 'rgba(255,255,255,0.04)', border: `1px solid ${isListening ? 'rgba(34,211,238,0.4)' : isSpeaking ? `${accent}40` : 'rgba(255,255,255,0.06)'}`, fontSize: 13, color: isListening ? '#22d3ee' : isSpeaking ? accent : '#8888a4' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: isListening ? '#22d3ee' : isSpeaking ? accent : '#55556a', animation: (isListening || isSpeaking) ? 'pulse 0.8s infinite' : 'none' }} />
          {isListening ? '🎙️ Listening...' : isSpeaking ? '🔊 Speaking...' : '⏸️ Idle'}
        </div>
      </div>

      {/* Transcript */}
      <div style={{ height: '28vh', borderTop: '1px solid rgba(255,255,255,0.06)', overflowY: 'auto', padding: '12px 24px', background: 'rgba(255,255,255,0.02)' }}>
        <div style={{ fontSize: 10, color: '#55556a', letterSpacing: 2, marginBottom: 8, textTransform: 'uppercase' }}>Transcript</div>
        {transcript.map((t, i) => (
          <div key={i} style={{ display: 'flex', gap: 12, padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.03)', animation: 'fadeIn 0.3s ease' }}>
            <span style={{ fontSize: 11, color: '#55556a', fontFamily: '"JetBrains Mono", monospace', minWidth: 60, flexShrink: 0 }}>{t.time}</span>
            <span style={{ fontSize: 10, fontWeight: 700, minWidth: 50, flexShrink: 0, textTransform: 'uppercase', letterSpacing: 1, color: t.speaker === 'user' ? '#22d3ee' : t.speaker === 'nexus' ? '#f59e0b' : '#55556a' }}>
              {t.speaker === 'user' ? '🎙️ USER' : t.speaker === 'nexus' ? '⚖️ AGNI' : '⚙️ SYS'}
            </span>
            <span style={{ fontSize: 13, color: '#c8c8d8', lineHeight: 1.5 }}>{t.text}</span>
          </div>
        ))}
        <div ref={transcriptEndRef} />
      </div>

      <style>{`
        @keyframes pulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.6;transform:scale(1.05)} }
        @keyframes fadeIn { from{opacity:0;transform:translateY(4px)} to{opacity:1;transform:translateY(0)} }
        @keyframes loading { 0%{width:10%;margin-left:0} 50%{width:60%;margin-left:20%} 100%{width:10%;margin-left:90%} }
      `}</style>
    </div>
  )
}
