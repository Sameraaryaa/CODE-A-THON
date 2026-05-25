@echo off
title NEXUS SENTINEL 3-Phone Verification Launcher
color 0A

echo ===================================================================
echo   ⚖️  NEXUS SENTINEL: 3-PHONE TRIBUNAL SYSTEM LAUNCHER
echo ===================================================================
echo.
echo This launcher script starts all components required for the:
echo - Phone 1 NFC Reader Station
echo - Phone 2 Camera Scanner Station
echo - Phone 3 Operator Control View + 3D Courtroom Canvas
echo - Telegram Forensic Bot
echo - Local SQLite / Real-Time Database Sync & Multi-Agent Pipeline
echo.
echo ===================================================================
echo.

:: 1. Start Express Backend Server on Port 3001
echo [1/4] Booting NEXUS Express Backend (Port 3001)...
start "NEXUS Express Backend" cmd /k "npm run dev"
echo Waiting 5 seconds for Express to boot SQLite databases...
timeout /t 5 /nobreak > NUL

:: 2. Start React Dashboard Dev Server on Port 5173
echo.
echo [2/4] Starting React Dev Server (Port 5173)...
start "NEXUS React Dev Server" cmd /k "cd dashboard-react && npm run dev"

:: 3. Start Telegram Forensic Bot
echo.
echo [3/4] Launching Telegram Forensic Bot...
start "NEXUS Telegram Bot" cmd /k "python telegram_bot.py"

:: 4. Start Network Tunnel (Exposing APIs & Dashboard)
echo.
echo [4/4] Activating Network Exposer...
echo.
echo -------------------------------------------------------------------
echo SELECT NETWORK TUNNEL METHOD:
echo [1] Ngrok (Requires verified account & 'ngrok config add-authtoken')
echo [2] LocalTunnel (Zero-Config, Free, NO Signup or Token required)
echo [3] Cloudflare Tunnel (Zero-Config, Free, Extremely Low Latency!)
echo -------------------------------------------------------------------
set /p TUNNEL_CHOICE="Enter selection (1, 2, or 3, default is 3): "

if "%TUNNEL_CHOICE%"=="1" (
    echo Starting Ngrok Tunnel on Port 3001...
    start "NEXUS Ngrok Tunnel" cmd /k "ngrok http 3001"
) else if "%TUNNEL_CHOICE%"=="2" (
    echo Starting zero-config LocalTunnel on Port 3001...
    start "NEXUS LocalTunnel" cmd /k "npx localtunnel --port 3001"
) else (
    echo Starting zero-config Cloudflare Tunnel on Port 3001...
    start "NEXUS Cloudflare Tunnel" cmd /k "npx cloudflared tunnel --url http://localhost:3001"
)

echo.
echo ===================================================================
echo ✅ SENTINEL SYSTEM INITIALIZED SUCCESSFULLY!
echo ===================================================================
echo.
echo Four background terminal windows have been launched.
echo.
echo 📱 MOBILE & REMOTE CONNECTIONS INSTRUCTIONS:
echo 1. Check the newly opened network tunnel terminal window.
echo 2. Locate your public tunnel domain link:
echo    - For Cloudflare: e.g., https://xxxx.trycloudflare.com
echo    - For Ngrok: e.g., https://xxxx.ngrok-free.app
echo    - For LocalTunnel: e.g., https://xxxx.loca.lt
echo 3. Refer to "README_SENTINEL_NGROK.md" for the precise URLs to
echo    open on each of your 3 phones and your desktop!
echo.
echo Press any key to exit this launcher.
echo ===================================================================
pause
