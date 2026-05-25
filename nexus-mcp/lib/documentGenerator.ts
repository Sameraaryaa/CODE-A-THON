/**
 * NEXUS Legal Document Generator — PDF via Python (PyMuPDF)
 */

import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

import type { SentinelCaseFile } from '../agents/types';

export async function saveDocumentToFile(
  sessionId: string,
  caseFile: SentinelCaseFile,
  specialistResults: Record<string, string>,
  judgeVerdict: string,
  confidence: number,
  riskLevel: string,
  riskScore: number,
  agentCount: number,
  durationMs: number,
  telegramUser?: string
): Promise<string> {
  const dir = path.join(process.cwd(), 'generated_documents');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const filename = `NEXUS_Report_${sessionId}.pdf`;
  const filePath = path.join(dir, filename);

  const payload = {
    sessionId,
    caseFile,
    specialistResults,
    judgeVerdict,
    confidence,
    riskLevel,
    riskScore,
    agentCount,
    durationMs,
    telegramUser: telegramUser || 'System User',
    timestamp: new Date().toISOString(),
    outputPath: filePath,
  };

  const scriptPath = path.join(process.cwd(), 'lib', 'pdf_generator.py');

  try {
    const output = execSync(`python "${scriptPath}"`, {
      input: JSON.stringify(payload),
      encoding: 'utf-8',
      maxBuffer: 15 * 1024 * 1024,
    });
    console.log(`📄 [DOCUMENT] Premium 5-page PDF saved: ${filePath}`);
    console.log(output.trim());
    return filePath;
  } catch (error: any) {
    console.error("❌ Failed to generate PDF:", error.message || error);
    fs.writeFileSync(filePath + '.txt', JSON.stringify(payload, null, 2));
    return filePath + '.txt';
  }
}

