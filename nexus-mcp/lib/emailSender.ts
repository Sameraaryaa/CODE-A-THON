/**
 * NEXUS Direct Email Sender — Nodemailer-based Gmail integration
 * 
 * This bypasses Composio's unreliable Gmail OAuth and sends emails directly
 * using Gmail SMTP with an App Password.
 * 
 * Setup: Add these to your .env file:
 *   GMAIL_USER=your_gmail@gmail.com
 *   GMAIL_APP_PASSWORD=your_16_char_app_password
 * 
 * To create an App Password:
 * 1. Go to https://myaccount.google.com/apppasswords
 * 2. Create one for "Mail" on "Other (NEXUS)"
 * 3. Copy the 16-character password to .env
 */

import * as nodemailer from 'nodemailer';

interface EmailPayload {
  to: string;
  sessionId: string;
  topic: string;
  verdict: string;
  confidence: number;
  riskLevel: string;
  riskScore: number;
  driveLink: string;
  username: string;
}

// Create reusable transporter (lazy init)
let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter {
  if (transporter) return transporter;

  const user = process.env.GMAIL_USER || process.env.ADMIN_EMAIL || '';
  const pass = process.env.GMAIL_APP_PASSWORD || '';

  if (!user || !pass) {
    throw new Error('GMAIL_USER or GMAIL_APP_PASSWORD not set in .env');
  }

  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });

  return transporter;
}

export async function sendDirectEmail(payload: EmailPayload): Promise<void> {
  const { to, sessionId, topic, verdict, confidence, riskLevel, riskScore, driveLink, username } = payload;

  const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  const caseRef = `NEXUS/AI/${new Date().getFullYear()}/${sessionId.substring(0, 8).toUpperCase()}`;
  const riskColor = riskLevel === 'high' ? '#dc2626' : riskLevel === 'medium' ? '#f59e0b' : '#22c55e';

  const subject = `⚖️ NEXUS Legal Report — ${caseRef} [${riskLevel.toUpperCase()} Risk]`;

  const htmlBody = `
<div style="font-family: 'Segoe UI', Helvetica, Arial, sans-serif; max-width: 640px; margin: 0 auto; background: #f8fafc;">
  
  <!-- Header -->
  <div style="background: linear-gradient(135deg, #1a365d, #2d3748); padding: 28px 24px; text-align: center;">
    <h1 style="color: #d4af37; margin: 0; font-size: 24px; letter-spacing: 2px;">⚖️ NEXUS TRIBUNAL</h1>
    <p style="color: #94a3b8; margin: 6px 0 0; font-size: 13px;">AI-Powered Multi-Agent Legal Investigation</p>
  </div>

  <!-- Body -->
  <div style="background: white; padding: 28px 24px; border: 1px solid #e2e8f0;">
    <h2 style="color: #1a365d; margin-top: 0; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px;">
      📋 Investigation Report
    </h2>

    <!-- Info Table -->
    <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 14px;">
      <tr>
        <td style="padding: 10px 14px; background: #f1f5f9; font-weight: 700; border: 1px solid #e2e8f0; width: 35%; color: #334155;">Reference No.</td>
        <td style="padding: 10px 14px; border: 1px solid #e2e8f0; font-family: monospace;">${caseRef}</td>
      </tr>
      <tr>
        <td style="padding: 10px 14px; background: #f1f5f9; font-weight: 700; border: 1px solid #e2e8f0; color: #334155;">Date</td>
        <td style="padding: 10px 14px; border: 1px solid #e2e8f0;">${dateStr}</td>
      </tr>
      <tr>
        <td style="padding: 10px 14px; background: #f1f5f9; font-weight: 700; border: 1px solid #e2e8f0; color: #334155;">User</td>
        <td style="padding: 10px 14px; border: 1px solid #e2e8f0;">${username}</td>
      </tr>
      <tr>
        <td style="padding: 10px 14px; background: #f1f5f9; font-weight: 700; border: 1px solid #e2e8f0; color: #334155;">Topic</td>
        <td style="padding: 10px 14px; border: 1px solid #e2e8f0;">${topic}</td>
      </tr>
      <tr>
        <td style="padding: 10px 14px; background: #f1f5f9; font-weight: 700; border: 1px solid #e2e8f0; color: #334155;">Confidence</td>
        <td style="padding: 10px 14px; border: 1px solid #e2e8f0;"><strong>${confidence}%</strong></td>
      </tr>
      <tr>
        <td style="padding: 10px 14px; background: #f1f5f9; font-weight: 700; border: 1px solid #e2e8f0; color: #334155;">Risk Level</td>
        <td style="padding: 10px 14px; border: 1px solid #e2e8f0;">
          <span style="background: ${riskColor}; color: white; padding: 4px 12px; border-radius: 4px; font-weight: 700; font-size: 12px;">${riskLevel.toUpperCase()}</span>
          <span style="margin-left: 8px; color: #64748b;">(Score: ${riskScore}/10)</span>
        </td>
      </tr>
    </table>

    ${driveLink ? `
    <!-- Download Button -->
    <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 16px 20px; margin-bottom: 24px; text-align: center;">
      <strong style="color: #1e40af;">📄 Your PDF Report is ready:</strong><br/>
      <a href="${driveLink}" style="display: inline-block; margin-top: 10px; padding: 10px 28px; background: #1a365d; color: white; text-decoration: none; border-radius: 6px; font-weight: 700; font-size: 14px;">
        📥 Download Report
      </a>
    </div>` : ''}

    <!-- Verdict Summary -->
    <h3 style="color: #334155; margin-bottom: 10px;">📜 Verdict Summary</h3>
    <div style="background: #f8fafc; border-left: 4px solid #1a365d; padding: 14px 18px; font-size: 13px; line-height: 1.7; color: #475569; border-radius: 0 6px 6px 0;">
      ${verdict.substring(0, 1500).replace(/\n/g, '<br/>')}
    </div>
  </div>

  <!-- Footer -->
  <div style="padding: 18px 24px; text-align: center; color: #94a3b8; font-size: 11px; border-top: 1px solid #e2e8f0; background: #f8fafc; border-radius: 0 0 8px 8px;">
    Generated by <strong>NEXUS Legal Intelligence Platform</strong> • ${dateStr}<br/>
    Session: ${sessionId.substring(0, 8)} • 51 AI Agents<br/>
    <em>This is an AI-generated document for informational purposes only. Consult a qualified legal professional.</em>
  </div>
</div>`;

  console.log(`✉️ [EMAIL] Sending report to: ${to}`);

  try {
    const transport = getTransporter();
    const fromName = 'NEXUS Tribunal';
    const fromEmail = process.env.GMAIL_USER || process.env.ADMIN_EMAIL || '';

    await transport.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject,
      html: htmlBody,
    });

    console.log(`✅ [EMAIL] Report email sent successfully to ${to}`);
  } catch (err: any) {
    console.error(`❌ [EMAIL] Nodemailer send failed: ${err.message}`);
    throw err;
  }
}
