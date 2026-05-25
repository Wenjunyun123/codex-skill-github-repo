# Data Source Playbook

Use this file when the user provides mixed data sources or when the conclusion depends on source reliability.

## Sensor Tower / Mobile Intelligence

Primary use:

- Downloads and revenue.
- Revenue/download ratio.
- Platform split: iOS vs Android.
- Country distribution.
- Keyword coverage and ranking.
- Competitor benchmarking.
- Category leaders and rising apps.

Interpretation:

| Pattern | Meaning |
|---|---|
| high downloads + high revenue | broad commercial demand |
| low downloads + meaningful revenue | high willingness to pay; valuable small vertical signal |
| high downloads + low revenue | weak monetization or ad-supported/free behavior |
| one app captures nearly all revenue | market may be winner-take-most; entry risk |
| several small apps earn | stronger MVP signal |
| iOS strong, Android weak | consider iOS-first MVP |
| Android strong, iOS weak | consider Android-first or price-sensitive market |

Never claim commercialization is proven without revenue evidence.

## App Store / Google Play

Primary use:

- Search result structure.
- Relevance of top results.
- Whether exact vertical apps appear.
- Ratings, review count, update recency.
- Titles, subtitles, screenshots, icon patterns.
- User-facing positioning.

Questions to answer:

- Are users likely to search this exact phrase in an app store?
- Are the top results exact matches or broad tools?
- Is there a smaller vertical app with good reviews or visible monetization?
- Are screenshots selling the same outcome the user wants to build?

## Diandian Data

Primary use:

- Keyword popularity.
- Search result count.
- Search index only as secondary/legacy context.
- Competitor keyword and ASO context if provided.

User's heuristic:

| Metric | Directional threshold |
|---|---|
| popularity > 40 | has basic search demand |
| result count < 100 | easier than crowded terms |
| result count < 50 | best if commercial proof also exists |
| result count > 200 | harder; needs stronger wedge |

Important: Diandian popularity is not official Apple data. Treat it as an auxiliary signal.

## Similarweb / Semrush

Primary use:

- Discover website-side demand.
- Find growing SEO terms.
- Identify high-traffic web competitors.
- Map countries and traffic channels.
- Discover adjacent use cases.

Website-side signals must be translated into app-side checks:

1. Search the keyword in App Store and Google Play.
2. Identify top exact competitors.
3. Check Sensor Tower revenue/downloads.
4. Check reviews and paywall.
5. Decide whether a mobile workflow is natural.

## Google Trends

Primary use:

- Find rising topics.
- Compare seasonality.
- Discover related queries.

Limits:

- It does not show app downloads.
- It does not prove payment willingness.
- It should not drive Go decisions.

Use wording like:

```text
Google Trends supports early discovery, but this remains unvalidated until app-side search structure and Sensor Tower commercial evidence are checked.
```

## Product Experience / Paywall

Capture:

- First meaningful action before paywall.
- Pricing, subscription, one-time purchase, credit pack.
- Free trial requirements.
- Output quality and latency.
- Trust issues: refund, privacy, watermark, unclear billing.

Do not infer pricing from revenue alone. If paywall data is missing, report it as missing.

## Reviews

Prioritize:

- 1-2 star reviews for pain.
- 4-5 star reviews for value proposition.
- Recent reviews over stale reviews.
- Repeated patterns over one-off complaints.

Pain-to-MVP filter:

| Requirement | Why it matters |
|---|---|
| repeated | avoids overfitting one complaint |
| purchase-impacting | matters for business |
| V1-solvable | can become a real wedge |
| tied to positioning | helps acquisition/conversion |

