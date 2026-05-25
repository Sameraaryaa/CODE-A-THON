/**
 * NEXUS Smart Agent Router
 * Routes queries to the right subset of 50 agents based on input content and type.
 * Security agents always run. Specialists activate by keyword. Debate agents
 * activate when enough specialists are present.
 */
import { AGENT_REGISTRY } from '../agents/registry';

/**
 * Given user input and its classified type, return an ordered list of agent IDs to run.
 * The supreme_judge is always appended last.
 */
export function routeAgents(input: string, inputType: string): string[] {
  const inputLower = input.toLowerCase();
  const selected = new Set<string>();

  // ── 1. Security agents ALWAYS run (6 agents) ──────────────
  AGENT_REGISTRY.filter(a => a.alwaysRun).forEach(a => selected.add(a.id));

  // ── 2. Core analysis agents always run (4 agents) ──────────
  ['fact_checker', 'claim_extractor', 'bias_detector', 'sentiment_analyst'].forEach(id => selected.add(id));

  // ── 3. Legal document or fraud detection → activate ALL categories (full 50-agent tribunal) ─
  if (inputType === 'legal_document' || inputType === 'fraud_detection') {
    // All legal + indian_context + analysis agents
    AGENT_REGISTRY.filter(a => a.category === 'legal').forEach(a => selected.add(a.id));
    AGENT_REGISTRY.filter(a => a.category === 'indian_context').forEach(a => selected.add(a.id));
    AGENT_REGISTRY.filter(a => a.category === 'analysis').forEach(a => selected.add(a.id));
    // ALL research agents also run on documents (they provide financial, social, political context)
    AGENT_REGISTRY.filter(a => a.category === 'research').forEach(a => selected.add(a.id));
    // ALL debate agents engage on full documents
    AGENT_REGISTRY.filter(a => a.category === 'debate' && a.id !== 'supreme_judge').forEach(a => selected.add(a.id));
  }

  // ── 4. Keyword routing for non-document queries ─
  AGENT_REGISTRY.filter(a =>
    !a.alwaysRun &&
    a.category !== 'debate' &&
    a.id !== 'supreme_judge' &&
    a.keywords.length > 0
  ).forEach(agent => {
    if (agent.keywords.some(kw => inputLower.includes(kw.toLowerCase()))) {
      selected.add(agent.id);
    }
  });

  // ── 5. Debate agents: full set if >=10 specialists, minimum if fewer ─
  if (selected.size >= 10) {
    AGENT_REGISTRY.filter(a => a.category === 'debate' && a.id !== 'supreme_judge').forEach(a => selected.add(a.id));
  } else {
    ['prosecutor', 'defense_counsel', 'devils_advocate', 'mediator'].forEach(id => selected.add(id));
  }

  // ── 6. Cap at 49 agents (keep supreme_judge separate) ─────
  const capped = Array.from(selected).slice(0, 49);

  // ── 7. Supreme Judge always runs last ─────────────────────
  return [...capped, 'supreme_judge'];
}
