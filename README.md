# Realty AI

A property sales agent that answers on WhatsApp, Instagram, Messenger and the phone, in the customer's own mix of English and Hindi. It searches the agency's listings, books site visits, and hands over to a person when it should.

**[Open the site](https://realestate-lead-management.vercel.app)** · **[Watch the demo](https://realestate-lead-management.vercel.app/watch-demo)** (narrated in English or Hindi)

The agency and its 23 listings are made up.

## How a message is answered

```mermaid
flowchart LR
  W[WhatsApp] --> D
  I[Instagram] --> D
  F[Messenger] --> D
  D[Wait for the full message] --> T
  V[Phone call] --> T[One turn]
  T <--> G[Gemini]
  G -- asks for --> A[Six actions]
  A --> S[(Supabase)]
  A --> C[Google Calendar]
  T --> R[Reply]
```

Every channel uses the same turn (`lib/services/conversationService.ts`). The model can't touch the database. It can only ask for one of six actions: search properties, update the lead, change the lead's status, book a visit, cancel a visit, or call a person. The code runs the action and gives the model the real result, so it doesn't have to guess a price or a booking.

## Problems worth reading about

**Replies that vanished.** People send "hi", then "2 BHK in Noida", then "under 80 lakh". The app waits a few seconds so it can answer once. On a serverless host the function is frozen as soon as the webhook returns, and the waiting reply is lost with it. The webhook now answers at once and `waitUntil` keeps the function alive until the reply is sent. (`lib/utils/debounce.ts`)

**An agent that forgot the conversation.** The history query took the *first* 24 messages, not the last. Short chats looked perfect. Long ones went in circles. (`lib/services/leadService.ts`)

**Models that disappear.** If a model is retired, busy or over its limit, the next one in the list takes the turn. Errors that another model couldn't avoid stop at once. (`lib/utils/modelErrors.ts`)

## Security

- Meta and Twilio webhooks are refused unless their signature is valid.
- The dashboard and its API need a signed session cookie. The check is in `proxy.ts`.
- The Supabase service key stays on the server.

## Run it

You need Node 20.9 or newer, a [Supabase](https://supabase.com) project and a [Gemini key](https://aistudio.google.com/app/apikey).

```bash
npm install
cp .env.example .env     # fill in Supabase, Gemini, ADMIN_PASSWORD and SESSION_SECRET
npm run dev              # http://localhost:3000
npm test
```

In the Supabase SQL editor run `supabase/schema.sql`, then `supabase/seed.sql`. Existing databases also need `supabase/migrations/add_calendar_fields.sql`.

Then sign in at `/login`. The dashboard shows leads, listings, booked visits and handovers, and lets you talk to the agent by voice.

### Connect real channels

| Channel | Webhook address | Settings |
|---|---|---|
| WhatsApp | `/webhooks/whatsapp` | `WHATSAPP_*`, `META_APP_SECRET` |
| Messenger | `/webhooks/facebook` | `META_PAGE_ACCESS_TOKEN`, `META_VERIFY_TOKEN`, `META_APP_SECRET` |
| Instagram | `/webhooks/instagram` | `META_INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_APP_SECRET` |
| Phone | `/webhooks/voice/incoming` | `TWILIO_AUTH_TOKEN`, `SARVAM_API_KEY`, and `BASE_URL` set to your exact public address |

`.env.example` explains each setting.

## Layout

```
app/          pages, API and webhooks (Next.js 16)
lib/channels  WhatsApp, Meta and Twilio
lib/services  the turn, the model loop, leads, calendar
lib/tools     the six actions
supabase/     tables and sample listings
tests/        waiting, signatures, sessions, fallbacks, prices
```

## Limits

- Messages are joined in memory, so two quick messages that reach two different server instances get two replies. A busy agency would need a shared queue.
- One agency per deployment. The tables already carry an `org_id`, but the app reads it from one setting.
