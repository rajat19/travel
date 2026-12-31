# Natural-language trip search: the LLM upgrade (#11)

**Today:** the finder's "Describe your trip" box runs a rule-based parser, `src/lib/tripQuery.ts`. It works offline, costs nothing and needs no keys. It reads months, seasons, "next month", temperature words and °C/°F ranges, dry or rainy, passports (registry names plus a demonym map), entry types, length of stay and regions. Everything else is shown as "not understood". `scripts/tripQuery.test.ts` holds the cases.

![The search box with understood and not-understood chips](screenshots/nl-search.webp)

**What an LLM adds:** phrasing the rules miss ("somewhere I can wear shorts in Feb", "hot springs" read as a place and not a temperature), southern-hemisphere seasons, and typos. Facts the data doesn't have, such as flight time or coastline, stay "not understood" either way.

## Plugging it in

The LLM returns the **same shape** as the rules, so the UI doesn't change. `FinderSearch` calls the Worker first and falls back to `parseTripQuery` on any error, timeout or rate limit. The site keeps working with the Worker down.

```ts
// One schema for the Worker's structured output and the browser's check. null = the query didn't say.
const TripFilters = z.object({
  months: z.array(z.number().int().min(1).max(12)),
  tempMin: z.number().int().min(-10).max(40).nullable(), tempMax: z.number().int().min(-10).max(40).nullable(),
  rainMax: z.number().int().min(0).max(2000).nullable(), rainUnit: z.enum(['mm', 'days']).nullable(),
  humidityMax: z.number().int().min(0).max(100).nullable(),
  passport: z.string().nullable(), // a country name or demonym, resolved in the browser with findCountry() and the demonym map
  visa: z.array(z.enum(['free', 'voa', 'evisa'])),
  minDays: z.number().int().min(0).max(365).nullable(),
  continent: z.enum(['af', 'as', 'eu', 'na', 'sa', 'oc']).nullable(),
  ignored: z.array(z.string()), // phrases it couldn't map, shown as "not understood"
});
```

- **Worker:** `client.messages.parse({ model: 'claude-haiku-5-5', output_config: { effort: 'low', format: zodOutputFormat(TripFilters) }, ... })`, with thinking off (Haiku 5.5 allows that at `low` effort) and `max_tokens: 512`. Any `stop_reason` other than `end_turn` (`refusal`, `max_tokens`) returns a 502, and the browser falls back to the rules.
- **Browser:** checks the response with the same schema, because it's untrusted input. It builds the `Finder` from `DEFAULT_FINDER` plus the non-null fields. `readFinder` clamps every URL param anyway. The chip labels move out of `parseTripQuery` into a small shared function at that point.
- **Prompt:** a fixed system prompt holds the schema's meaning, the temperature words' ranges, the region list and three examples. It goes first and is cached. The query goes last as the user turn, capped at 200 characters.
- **zod** is already a dev dependency (zod 4, used by `build_data.ts`). The browser check would make it a runtime one (about 15 KB gzipped), or the browser could reuse `readFinder`'s clamping instead.

## The Worker proxy

- **Key:** the API key is a Worker secret (`wrangler secret put ANTHROPIC_API_KEY`). It never goes in the bundle or the repo.
- **Endpoint:** `POST /search {"q": "..."}`. CORS allows only `https://rajat19.github.io`.
- **Rate limiting:** the Workers rate-limiting binding, keyed on a hash of the client IP, for example 10 requests a minute. A monthly spend limit on the Anthropic workspace is the hard ceiling.
- **No PII stored:** the Worker logs no query text and no IPs, keeps no KV or database, and counts requests only. Queries still reach Anthropic's API under its standard retention policy, so the box should say "queries are sent to Claude".

## Rough cost

A query is about 1,100 tokens of system prompt and schema (cached) plus about 40 tokens of query, and about 150 tokens of JSON back. At Haiku 5.5's $0.10 per million input tokens and $0.50 per million output tokens:

| | Per query | Per 1,000 queries |
|---|---|---|
| Output, 150 tokens | $0.000075 | $0.075 |
| Input, no cache hit | $0.000115 | $0.115 |
| Input, cache hit (reads bill at about a tenth of input) | ~$0.000015 | ~$0.015 |
| **Total** | **$0.0001–0.0002** | **about $0.10–0.20** |

Even at ten times that for retries or longer prompts, 1,000 queries cost under $2. Cloudflare's free Workers plan covers 100,000 requests a day at the time of writing.

## What the user would need to provide

1. **A Cloudflare account** (the free plan is enough) and a `wrangler login` to deploy the Worker. It gets a `*.workers.dev` URL, or a custom route.
2. **An Anthropic API key** from a Claude Console workspace with a monthly spend limit set, for example $5. It's stored only as the Worker secret.
3. **Three decisions:** the rate limit, the privacy notice wording, and whether to ship zod to the browser.

The code change is then a `worker/` folder (about 80 lines), a `VITE_NL_SEARCH_URL` build variable in `deploy.yml` (a URL, not a secret) and the fallback call in `FinderSearch`. This PR adds no keys and no deploy config.
