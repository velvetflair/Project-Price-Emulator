# BRD pricing simulator (Vercel version)

A standalone copy of the simulator: the page in `public/`, plus one serverless function in `api/estimate.js` that sends the BRD to an AI model through OpenRouter (or any OpenAI-compatible API, or Anthropic directly) and returns feature scores. All pricing is calculated in the browser.

## Deploy (about 5 minutes)

**Option A: Vercel website, no command line**
1. Put this folder in a GitHub repository (private is fine).
2. In Vercel: **Add New → Project**, import the repository, keep the default settings, and press **Deploy**.
3. In the project: **Settings → Environment Variables**, add the variables below, then **Deployments → Redeploy**.

**Option B: Vercel CLI**
```
npm i -g vercel
cd brd-pricing-simulator
vercel            # first deploy, answer the prompts
vercel env add LLM_API_KEY
vercel env add LLM_MODEL
vercel env add ACCESS_CODE
vercel --prod
```

## Environment variables (OpenRouter)

| Name | Required | What it is |
|---|---|---|
| `LLM_API_KEY` | Yes | Your OpenRouter API key (openrouter.ai → Keys). Each estimate is billed to it. |
| `LLM_MODEL` | Yes | The model’s slug, copied exactly from its page on openrouter.ai/models (the `author/model` text). |
| `ACCESS_CODE` | Strongly recommended | A team password. Without it, anyone who finds the link can run estimates on your key. Colleagues type it into “Team access code”. |
| `LLM_BASE_URL` | No | Only for a different OpenAI-compatible provider. Defaults to `https://openrouter.ai/api/v1`. |

**Choosing a model:** pick one that handles long documents (100k+ tokens of context) and supports structured (JSON) outputs; OpenRouter’s model pages show both. Test it on a BRD you have already priced and compare the scores before your team relies on it. Also check the model provider’s data policy, since BRDs are client documents; OpenRouter lets you exclude providers that store or train on requests in your account’s privacy settings.

**To use Anthropic directly instead:** leave `LLM_API_KEY` unset and set `ANTHROPIC_API_KEY` (and optionally `ANTHROPIC_MODEL`).

## Notes
- The function may run for up to 300 seconds (`vercel.json`); a long BRD takes one to three minutes.
- If a model rejects JSON mode, the function retries once without it.
- Settings, scores and checklist answers are kept in each person’s browser only.
- The Docomate and Chess Gen 2 examples are not included, because the site is reachable from the public internet.
