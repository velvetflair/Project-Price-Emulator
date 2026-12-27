// Vercel serverless function: sends a BRD to an AI model and returns feature scores as JSON.
//
// Works with OpenRouter (default) or any OpenAI-compatible API, or with Anthropic directly.
//   LLM_API_KEY   your OpenRouter key (or another OpenAI-compatible provider's key)        required*
//   LLM_MODEL     the model's slug, e.g. as shown on openrouter.ai/models                  required*
//   LLM_BASE_URL  optional, default https://openrouter.ai/api/v1
//   ACCESS_CODE   optional but strongly recommended: a team password checked on every request
// *Or set ANTHROPIC_API_KEY (and optionally ANTHROPIC_MODEL) to call Anthropic directly instead.
const PROMPT = (brd, clar = "") => `You are a senior software estimator. Break the business requirements document (BRD) below into deliverable features and score each one with this rubric. Do NOT estimate hours or prices; only scores.

RULES
- 15 to 60 features for a typical BRD. One feature = one coherent capability. Split anything bigger than 21 story points.
- Group features into 3 to 6 delivery milestones in build order (M1 = foundation).
- Include cross-cutting work the BRD implies (architecture, security, observability, testing, launch) as features.
- Every score must be justified by something in the BRD. Where the BRD is silent, assume the typical case and list that assumption.

SCORES
- s: story points, one of 1,2,3,5,8,13,21 (1-2 a small form or list; 5-8 several screens or rules; 13-21 a large subsystem).
- t: five technical scores 1-5, in this order: [logic and business rules, integration with other systems, data (volume, migration, sensitivity), security/performance/scale, ease of verification (5 = hard to test)].
  Anchors: logic 1 basic CRUD, 3 multi-state workflow, 5 pricing/rules engine. Integration 1 none, 3 one documented API, 5 several or restricted/legacy APIs. Data 1 new simple schema, 3 moderate with personal data, 5 migration, regulated or real-time. Security 1 standard, 3 defined SLAs and roles, 5 payments, tenant isolation, heavy load. Verification 1 easy to test, 5 AI output, non-deterministic or many edge cases.
- n: five red-tape scores 1-5, in this order: [requirement ambiguity, stakeholders and approvals, domain regulation, change volatility, coordination with other teams/vendors].
- crit: cost of failure to the client 1-5 (5 = money, legal or safety impact).
- nov: how new this is for a typical experienced agency 1-5.
- imp: business impact to the client 1-5 (1 routine housekeeping, 3 clearly useful to users, 5 core to the client’s revenue or main promise). Judge only from what the BRD says.
- ref: BRD section or requirement ids (short). why: one sentence, max 20 words, naming the evidence.

ALSO RETURN
- name: short project name.
- clientDependency 1-5: how much the client's business result depends on things outside our delivery (5 = mostly their own sales/marketing).
- assumptions: up to 6 short assumptions you made.
- questions: up to 6 questions to ask the client that would change the scores most.

Reply with JSON only, no prose, exactly this shape:
{"name":"","clientDependency":3,"milestones":[{"id":"M1","name":""}],"features":[{"id":"F01","ms":"M1","name":"","ref":"","s":5,"t":[1,1,1,1,1],"n":[1,1,1,1,1],"crit":1,"nov":1,"imp":1,"why":""}],"assumptions":[""],"questions":[""]}

BRD (may be a document, or spreadsheet rows with cells separated by " | "):
"""
${brd}
"""${clar ? `

SCOPE CLARIFICATIONS (answers to scoping questions, client decisions, change requests). They override the BRD wherever the two differ:
- Leave out anything they exclude, defer to a later phase or mark out of scope.
- Add work they introduce, and use their answers when scoring (a defined rule or a single approver lowers ambiguity; an excluded integration lowers integration).
- If an answer is marked proposed, recommended or awaiting approval, still use it, and list it under assumptions.
- Cite their question or item ids (for example Q12) in ref and why.
"""
${clar}
"""` : ""}`;

const MAX_CHARS = 90000;

async function callOpenAICompatible(prompt) {
  const base = (process.env.LLM_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/+$/, "");
  const model = process.env.LLM_MODEL;
  if (!model) throw { status: 500, code: "not_configured", message: "LLM_MODEL is not set" };
  const send = async (jsonMode) => {
    const body = { model, max_tokens: 16000, temperature: 0, messages: [{ role: "user", content: prompt }] };
    if (jsonMode) body.response_format = { type: "json_object" };
    return fetch(base + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.LLM_API_KEY,
        "Content-Type": "application/json",
        "X-Title": "BRD pricing simulator",
      },
      body: JSON.stringify(body),
    });
  };
  let r = await send(true);
  if (r.status === 400) r = await send(false); // some models don't support JSON mode
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw { status: r.status, code: r.status === 429 ? "rate_limited" : "error", message: d?.error?.message || "Model API error" };
  return d?.choices?.[0]?.message?.content || "";
}

async function callAnthropic(prompt) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5", max_tokens: 16000, temperature: 0, messages: [{ role: "user", content: prompt }] }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw { status: r.status, code: r.status === 429 || r.status === 529 ? "rate_limited" : "error", message: d?.error?.message || "Anthropic API error" };
  return (d.content || []).filter(c => c.type === "text").map(c => c.text).join("");
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST", code: "method" });
  const useOpenAI = !!process.env.LLM_API_KEY, useAnthropic = !!process.env.ANTHROPIC_API_KEY;
  if (!useOpenAI && !useAnthropic) return res.status(500).json({ error: "No model API key is set", code: "not_configured" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  if (process.env.ACCESS_CODE && body.code !== process.env.ACCESS_CODE)
    return res.status(401).json({ error: "Wrong access code", code: "bad_code" });
  const brd = String(body.brd || "").slice(0, MAX_CHARS);
  const clar = String(body.clar || "").slice(0, 40000);
  if (brd.split(/\s+/).length < 40) return res.status(400).json({ error: "BRD too short", code: "too_short" });

  try {
    const text = useOpenAI ? await callOpenAICompatible(PROMPT(brd, clar)) : await callAnthropic(PROMPT(brd, clar));
    const a = text.indexOf("{"), b = text.lastIndexOf("}");
    if (a < 0 || b < a) return res.status(502).json({ error: "No JSON in the answer", code: "bad_answer" });
    return res.status(200).json({ result: JSON.parse(text.slice(a, b + 1)) });
  } catch (e) {
    if (e && e.code) return res.status(e.status || 502).json({ error: e.message, code: e.code });
    return res.status(502).json({ error: String((e && e.message) || e), code: "error" });
  }
}
