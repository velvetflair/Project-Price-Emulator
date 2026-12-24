# BRD pricing simulator (Vercel version)

A standalone copy of the simulator: the page in `public/`, plus one serverless function in `api/estimate.js` that sends the BRD to Claude through the Anthropic API.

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
vercel env add ANTHROPIC_API_KEY
vercel env add ACCESS_CODE
vercel --prod
```

## Environment variables

| Name | Required | What it is |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | An API key from console.anthropic.com. Each estimate is billed to this key. |
| `ACCESS_CODE` | Strongly recommended | A team password. Without it, anyone who finds the link can run estimates on your key. Colleagues type it into “Team access code”. |
| `ANTHROPIC_MODEL` | No | Defaults to `claude-sonnet-5-5`. Set `claude-opus-5-5` for the most careful scoring. |

## Notes
- The function may run for up to 300 seconds (`vercel.json`); a long BRD takes one to three minutes.
- Everything else (the formula, parameters, Simple and Detailed views) runs in the browser. Settings are kept in each person’s browser only.
- The Docomate example is not included in this copy, because the site is reachable from the public internet.
