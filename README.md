# Tailcast

**Forecast the long tail. Daily.** A native Android app for Solana Seeker. Pick up to ten long-tail assets a day, call each one higher or lower in 24 hours, say how sure you are, and get scored with a Brier score. Every forecast is signed on Solana before the price moves.

Built for **Long Tail: Seeker Mobile Apps with Coingecko Data** (Superteam Earn × Coingecko API × Solana Mobile, 1–15 Dec 2026). Data by Coingecko API.

## For judges: Tailcast in 2 minutes

**Watch.** [Demo video](https://youtu.be/fDXhJFUdyGM), 2 min 54: the real wallet flow, then real results scored 25 hours later.

**Try it.** Install the Fake Wallet (`npx solana-mobile@latest device install fakewallet`) and the APK from the [latest GitHub release](../../releases/latest). Connect, tap a deck, choose 3 calls, lift or pull for each, then **Lift to sign**. No SOL needed: Tailcast pays the fee. Open the transaction on Solana Explorer (devnet), then add the Tailcast widget from the home screen.

**Track checklist.**

| Requirement | Where to find it |
|---|---|
| Native Android app built from the official Solana Mobile template (`expo-kit-wallet`) | [package.json](package.json), [How Solana Mobile is used](#how-solana-mobile-is-used) |
| Mobile Wallet Adapter: `signTransactions` on a sponsored Memo transaction | [src/features/tailcast/data-access/commit-forecast.ts](src/features/tailcast/data-access/commit-forecast.ts) |
| Coingecko API at the core, through a server proxy, no API key in the APK | [server/lib/coingecko.js](server/lib/coingecko.js), [server/lib/universe.js](server/lib/universe.js) |
| Coingecko on-chain API: trending Solana pools and a token safety check | [server/lib/coingecko.js](server/lib/coingecko.js) |
| SKR and Seeker: SKR in the Solana & Seeker deck, `.skr` name and Seeker Genesis Token on the profile | [server/lib/universe.js](server/lib/universe.js), [src/features/wallet/data-access/](src/features/wallet/data-access/) |
| Mobile-native: gesture dial with haptics, notifications, home-screen widget | [src/features/tailcast/ui/lift-dial.tsx](src/features/tailcast/ui/lift-dial.tsx), [src/features/tailcast/widget/](src/features/tailcast/widget/) |
| Verifiable: forecasts are Memo transactions on Solana devnet; the leaderboard is rebuilt from the chain | [server/lib/chain.js](server/lib/chain.js), [server/lib/score.js](server/lib/score.js) |

**What makes it different.**

- **A daily habit for the long tail.** Play a themed deck, or hand-pick from a 3D ring of about 100 assets.
- **A proper scoring rule.** Calls are scored with a Brier score, so stating your honest confidence wins. A wrong call at 90% costs 224 points.
- **Auditable on chain, no database.** Every forecast is a Memo transaction; the leaderboard is rebuilt from the chain and Coingecko prices.

| | |
|---|---|
| APK | [Latest GitHub release](../../releases/latest) |
| Demo video | https://youtu.be/fDXhJFUdyGM |
| Server (Coingecko proxy, fee sponsor, leaderboard) | https://tailcast-dun.vercel.app/api/today |
| Network | Solana **devnet** for forecasts; mainnet read-only for the `.skr` name and the Seeker Genesis Token |

## What you can do

- **Decks, for a quick round.** Tap a theme (Memecoins, Solana & Seeker, DePIN, AI agents, Stocks & gold, Trending on-chain), choose 3, 5 or 10 calls, and the cards are dealt.
- **Pro pick, for players who know what they want.** Spin a 3D ring of about 100 assets and hand-pick up to 10. SKR, the Seeker token, opens the ring.
- **The real long tail.** The Trending on-chain deck is today's hottest Solana pools from the Coingecko on-chain API. Each one comes with a safety check: GeckoTerminal score, mint and freeze authority, and the share held by the top 10 holders.
- **Crowd signal.** Each card shows the share of today's calls that say higher, and the same share among well-calibrated players. If those players lean against your call, the app tells you after you lock in.
- **One gesture per call.** Lift for higher, pull for lower. How far you go sets your confidence: 55, 65, 75 or 90%. Haptics mark each level.
- **One signature.** Mobile Wallet Adapter signs a Memo transaction on Solana. Tailcast pays the fee, so players need no SOL.
- **Results, leaderboard, calibration.** Scores land 25 hours later, with a local notification. The leaderboard ranks average points per call; your profile shows your streak and a calibration chart (stated confidence against hit rate).
- **Home-screen widget.** Shows whether today's round is open, or your calls and the countdown to their results. Tapping it opens the app.

## Why it belongs on a phone

Tailcast is a one-minute daily habit: open from the widget, make your calls, sign once, close. It leans on things a browser tab can't do well: a gesture per call with haptics, a Seed Vault signature through Mobile Wallet Adapter, scheduled notifications that bring you back for results, and a home-screen widget. On a Seeker, the profile shows your `.skr` name and a "Seeker verified" badge when the wallet holds the Seeker Genesis Token.

## How a round works

1. Every UTC day is a round. A player commits one forecast per round with 1 to 10 calls.
2. The app asks the server for an unsigned transaction: one **Memo** instruction signed by the player, with the Tailcast sponsor as fee payer. The wallet signs through MWA. The server checks the signature and the forecast, co-signs as fee payer and sends it. If the sponsor is down, the app falls back to a self-paid transaction.
3. The forecast is now public and timestamped on chain, for example:
   `tailcast:1:20261209:seeker+75,anthropic-xstock-55,p:<pool address>-90`
   (`+` higher, `-` lower, then the confidence; `p:` marks an on-chain pool).
4. 24 hours after the block time, each call is scored against Coingecko hourly prices: coin prices from `market_chart/range`, pool prices from on-chain hourly OHLCV.
   - The call becomes a probability that the price goes up: `p = confidence` for higher, `1 − confidence` for lower.
   - **Brier score** `b = (p − outcome)²`, from 0 (perfect) to 1 (confidently wrong).
   - **Points** `= 100 × (1 − 4b)`. A coin flip scores 0, a right call at 90% scores +96, a wrong one at 90% scores −224.

   This is a proper scoring rule: the best long-run strategy is to state your true confidence.
5. **Leaderboard:** players are ranked by average points per scored call, so playing more is not an edge by itself. You need 10 scored calls to rank; until then you are listed as provisional.

There is no database. Every forecast touches the sponsor address, so `getSignaturesForAddress(sponsor)` plus Coingecko prices is the whole state, and anyone can audit it.

## How Coingecko API is used

All calls go through the Tailcast server (`server/lib/coingecko.js`), so **no API key ships in the APK**. Every screen that shows data says "Data by Coingecko API".

| Endpoint | Used for |
|---|---|
| `/coins/markets?category=…` (solana-meme-coins, solana-ecosystem, depin, ai-agents, ai-meme-coins, xstocks-ecosystem, tokenized-gold) | Building the decks: about 100 assets with price, logo, 24 h and 7 d change, 7-day sparkline |
| `/coins/markets?ids=…` | Curated Solana & Seeker deck (SKR, SOL, JUP, JTO, RAY, PYTH…) and labels for past picks |
| `/coins/{id}/market_chart/range` | Hourly price history to score coin calls |
| `/onchain/networks/solana/trending_pools` | Trending on-chain deck |
| `/onchain/networks/solana/tokens/{address}/info` | Safety check: GeckoTerminal score, mint and freeze authority, honeypot flag, holder concentration |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` | Pool sparklines, and hourly closes to score on-chain calls |
| `/onchain/networks/solana/pools/{pool}` | Labels for pools that are no longer trending |

Stablecoins and wrapped or staked tokens are filtered out. Trending pools need at least $20k of liquidity. Settled hourly series are cached for a day, live data for a minute to ten minutes.

## How Solana Mobile is used

- **Scaffolded from the official template** `expo-kit-wallet` (`npx solana-mobile@latest create`): Expo, React Native, Solana Kit, `@wallet-ui/react-native-kit`.
- **Mobile Wallet Adapter:** connect, then `signTransactions` on the sponsored memo transaction (`src/features/tailcast/data-access/commit-forecast.ts`). The fallback path uses `sendTransactions`.
- **Seeker features:** `.skr` primary domain (`@solana-mobile/skr-domain`) and Seeker Genesis Token check (`@solana-mobile/skr-genesis-token`) on the profile. SKR has its own place in the Solana & Seeker deck.
- **Native Android:** gesture dial with haptics (`expo-haptics`), scheduled local notifications (`expo-notifications`), home-screen widget (`react-native-android-widget`, rendered in a headless task).

## Run it

### Server

```bash
cd server
npm install
cp .env.example .env.local   # COINGECKO_API_KEY, COINGECKO_PLAN, SPONSOR_SECRET_KEY (devnet, funded)
npm test                      # scoring, memo format, signature checks, and every day from now to +1 month
node dev-server.js            # http://localhost:8787/api/today
```

Deploy the `server/` folder to Vercel with the same environment variables.

| Route | |
|---|---|
| `GET /api/today` | Decks, assets, crowd signal, round timing |
| `GET /api/token?address=&pool=` | Safety check and sparkline for an on-chain token |
| `POST /api/prepare` | Unsigned forecast transaction |
| `POST /api/submit` | Checks, co-signs and sends the signed transaction |
| `GET /api/player?wallet=` | History, scores, calibration, rank |
| `GET /api/leaderboard` | Ranking rebuilt from the chain |

### App

```bash
npm install
# point "extra.apiUrl" in app.json to your server
npx expo prebuild -p android
cd android && ./gradlew assembleRelease
# APK: android/app/build/outputs/apk/release/app-release.apk
```

### Test it like a judge

1. Install the Fake Wallet: `npx solana-mobile@latest device install fakewallet` (or the `fakewallet` APK from the mobile-wallet-adapter releases).
2. Install the APK from the latest release, open it, tap **Connect wallet to play** and approve in the wallet.
3. Tap a deck and choose 3 calls, or switch to **Pro pick** and tap a few cards on the ring.
4. Lift or pull for each call, then **Lift to sign** and approve. Open the transaction on Solana Explorer (devnet).
5. Long-press the home screen, then Widgets, then Tailcast, to add the widget.
6. Results land 25 hours later; the leaderboard lists you as soon as the transaction confirms.

## Repository

```
src/app/                         tabs: Play, Results, Ranks, You
src/features/tailcast/           screens, deck and pro pickers, 3D ring, gesture dial, data access, notifications
src/features/tailcast/widget/    Android home-screen widget
server/api/                      today, token, prepare, submit, player, leaderboard, health
server/lib/                      decks, memo format, scoring, crowd signal, Solana, Coingecko
server/test/                     node --test suite
```

Everything in this repository was built during the hackathon window (from 1 Dec 2026), starting from the official Solana Mobile template.

## License

MIT
