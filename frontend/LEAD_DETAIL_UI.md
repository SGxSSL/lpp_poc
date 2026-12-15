# Lead page (`/leads/[id]`)

The page an officer reads before calling. The selected tab is in the address (`?tab=calls`).

| Tab | File in `app/leads/[id]/` | Shows |
|---|---|---|
| Brief | `Brief.jsx` | Next step, worries, last analyzed call, lead details, points behind the score |
| Calls | `Calls.jsx` | Every call, newest first, with its transcript |
| Call quality | `CallQuality.jsx` | Trust, clarity, empathy and chance to convert by call |
| Score history | `ScoreHistory.jsx` | Every saved score and what changed |

`LeadView.jsx` loads the lead, starts the analysis and shows its progress.

Data comes from `GET /leads/{id}/details`, `GET /leads/{id}/score-history` and `POST /leads/{id}/analyze`.
The score formula lives in `backend/app/services/lead_scorer.py`. If it changes, update `app/about/page.jsx` too.
