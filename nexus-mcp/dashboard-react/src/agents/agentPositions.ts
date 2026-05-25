/**
 * AGNI NETRA — 20-Agent Courtroom Layout
 * 
 * 5 specialist groups + 1 Supreme Judge = 20 agents total
 * 
 * Layout (top-down view, Z goes deeper into courtroom):
 * 
 *           [JUDGE BENCH z=0]
 *        [Security x=0 z=-8] (3 agents)
 *   [Legal x=-10 z=-22]   [Research x=10 z=-22]
 *     (6 agents)              (4 agents)
 *   [Analysis x=-10 z=-38]  [Debate x=10 z=-38]
 *     (4 agents)              (2 agents)
 */

export const GROUP_CENTERS: Record<string, [number, number, number]> = {
  security:      [0,   0, -8],
  legal:         [-10, 0, -22],
  research:      [10,  0, -22],
  analysis:      [-10, 0, -38],
  debate:        [10,  0, -38],
  supreme_judge: [0,   6.5, 0],
};

// Map group keys to total expected agents in group
const GROUP_COUNTS: Record<string, number> = {
  security:      3,
  legal:         6,
  research:      4,
  analysis:      4,
  debate:        2,
  supreme_judge: 1,
};

export function getAgentGroup(agentId: string | number): string {
  const id = agentId.toString();
  if (id === 'supreme_judge') return 'supreme_judge';

  // Security group (3)
  if (['alert_router', 'threat_detector', 'access_guard'].includes(id)) return 'security';

  // Legal group (6)
  if (['ipc_classifier', 'it_act', 'aadhaar_act', 'pan_act', 'fir_drafter', 'victim_impact'].includes(id)) return 'legal';

  // Research group (4)
  if (['precedent_research', 'case_historian', 'statute_lookup', 'evidence_compiler'].includes(id)) return 'research';

  // Analysis group (4)
  if (['evidence_analyzer', 'nfc_evidence', 'signature_forensics', 'document_integrity'].includes(id)) return 'analysis';

  // Debate group (2)
  if (['debate', 'syndicate_flag'].includes(id)) return 'debate';

  return 'legal'; // fallback
}

// All 20 agents (19 specialists + 1 judge)
const REQUIRED_AGENTS = [
  // Security (3)
  'alert_router',
  'threat_detector',
  'access_guard',
  // Legal (6)
  'ipc_classifier',
  'it_act',
  'aadhaar_act',
  'pan_act',
  'fir_drafter',
  'victim_impact',
  // Research (4)
  'precedent_research',
  'case_historian',
  'statute_lookup',
  'evidence_compiler',
  // Analysis (4)
  'evidence_analyzer',
  'nfc_evidence',
  'signature_forensics',
  'document_integrity',
  // Debate (2)
  'debate',
  'syndicate_flag',
  // Judge (1)
  'supreme_judge',
];

const groupIndexCounter: Record<string, number> = {};

export const AGENT_POSITIONS: Record<string, [number, number, number]> = {};
export const AGENT_FACE_ANGLES: Record<string, number> = {};

REQUIRED_AGENTS.forEach((agentId) => {
  const group = getAgentGroup(agentId);
  const center = GROUP_CENTERS[group] || [0, 0, 0];
  
  if (group === 'supreme_judge') {
    AGENT_POSITIONS[agentId] = [center[0], center[1], center[2]];
    AGENT_FACE_ANGLES[agentId] = 0;
    return;
  }

  if (groupIndexCounter[group] === undefined) groupIndexCounter[group] = 0;
  const currentIdx = groupIndexCounter[group]++;
  const totalInGroup = GROUP_COUNTS[group];
  
  // Evenly distribute agents around the table center
  const angle = (currentIdx / totalInGroup) * Math.PI * 2;
  const radius = totalInGroup > 1 ? 2.5 : 0;
  
  AGENT_POSITIONS[agentId] = [
    center[0] + Math.cos(angle) * radius, 
    center[1], 
    center[2] + Math.sin(angle) * radius
  ];

  // Face the center of their own table
  if (totalInGroup > 1) {
    const pos = AGENT_POSITIONS[agentId];
    AGENT_FACE_ANGLES[agentId] = Math.atan2(center[0] - pos[0], center[2] - pos[2]);
  } else {
    AGENT_FACE_ANGLES[agentId] = 0;
  }
});

export const sharedMessengerPosition = {
  current: [0, 0, 0] as [number, number, number],
  direction: [0, 0, 1] as [number, number, number]
};
