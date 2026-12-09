# Tailcast

**Forecast the long tail. Daily.** A native Android app for Solana Seeker where you call five long-tail markets a day, higher or lower in 24 hours, say how sure you are, and get scored with a Brier score.

Built for **Long Tail: Seeker Mobile Apps with Coingecko Data** (Superteam Earn × Coingecko API × Solana Mobile, 1–15 Dec 2026). Data by Coingecko API.

| | |
|---|---|
| APK | [GitHub Releases](../../releases/latest) (`tailcast.apk`) |
| Demo video | _link in the release notes_ |
| Server (Coingecko proxy + sponsor) | https://tailcast-dun.vercel.app/api/round |
| Network | Solana **devnet** (forecasts) · mainnet read-only (`.skr` name, Seeker Genesis Token) |

## Why it only makes sense on a phone

Tailcast is a 30-second daily habit: open, swipe five cards, sign once, close. The loop is driven by things a browser tab can't do well:

- **Swipe cards with haptics.** Right for higher, left for lower, after picking a confidence (55, 65, 75 or 90%).
- **One wallet signature through Mobile Wallet Adapter / Seeker Seed Vault** locks the forecast on Solana.
- **Push notifications.** A local notification lands 25 hours later ("Your Tailcast results are in"), and a reminder when the next round opens, which keeps the streak alive.
- **Seeker identity.** The profile shows your `.skr` name and a "Seeker verified" badge when the wallet holds the Seeker Genesis Token. **SKR is in every round.**

## How a round works

1. Every UTC day, the server deals the same five assets to everyone, chosen deterministically from the date: three Solana tokens (memecoins, DeFi, DePIN), one real-world asset (a tokenized stock or tokenized gold) and SKR. Anyone can recompute the set (`server/lib/round.js`).
2. For each asset the player picks higher or lower and a confidence.
3. The app asks the server for an unsigned transaction: one **Memo** instruction, signed by the player, with the Tailcast sponsor as fee payer. The wallet signs through MWA, the server checks the signature and the forecast, co-signs as fee payer and sends it. **Players need no SOL.** If the sponsor is down, the app falls back to a self-paid transaction.
4. The forecast is now public and timestamped on chain, for example:
   `tailcast:1:20261209:bonk+55,official-trump-65,pyth-network+75,apple-xstock-90,seeker+65`
5. 24 hours after the block time, each call is scored against Coingecko's hourly price history:
   - the call becomes a probability that the price goes up (`p = confidence` for higher, `1 − confidence` for lower),
   - **Brier score** `b = (p − outcome)²`, from 0 (perfect) to 1 (confidently wrong),
   - **points** `= 100 × (1 − 4b)`: a coin flip scores 0, a right call at 90% scores +96, a wrong one at 90% scores −224.

   This is a proper scoring rule: the best long-run strategy is to state your true confidence. Bluffing costs more than it earns.
6. Results, a leaderboard and a **calibration chart** (stated confidence against hit rate) show how well calibrated you are.

The leaderboard has no database. The server rebuilds it from the chain: every forecast touches the sponsor address, so `getSignaturesForAddress(sponsor)` plus Coingecko prices is the whole state. Anyone can audit it.

## How Coingecko API is used

All calls go through the Tailcast server (`server/lib/coingecko.js`), so **no API key ships in the APK**. Every screen that shows data says "Data by Coingecko API".

| Endpoint | Used for |
|---|---|
| `/coins/markets?ids=…&sparkline=true&price_change_percentage=24h,7d` | The daily cards: price, logo, 24 h and 7 d change, 7-day sparkline |
| `/coins/{id}/market_chart/range` | Hourly price history used to score every forecast (start price at block time, end price 24 h later) |

Coingecko covers the full range of the round in one API: Solana memecoins (BONK, WIF, POPCAT, PENGU, FARTCOIN, TRUMP), Solana DeFi and DePIN (JUP, JTO, RAY, PYTH, RENDER, HNT), **tokenized stocks** (NVDAx, TSLAx, AAPLx), **tokenized gold** (XAUt) and **SKR**. Settled hourly series are cached for a day; live data for a minute.

## How Solana Mobile is used

- **Scaffolded from the official template** `expo-kit-wallet` (`npx solana-mobile@latest create`), Expo + React Native + Solana Kit + `@wallet-ui/react-native-kit`.
- **Mobile Wallet Adapter**: connect, then `signTransactions` on the sponsored memo transaction (`src/features/tailcast/data-access/commit-forecast.ts`). Fallback path uses `sendTransactions`.
- **Seeker features**: `.skr` primary domain (`@solana-mobile/skr-domain`) and Seeker Genesis Token check (`@solana-mobile/skr-genesis-token`) on the profile; SKR is one of the five assets in every round.
- **Native Android**: swipe gestures, haptics (`expo-haptics`), scheduled local notifications (`expo-notifications`) on their own channel.

## Run it

### Server (Coingecko proxy, sponsor, leaderboard)

```bash
cd server
npm install
cp .env.example .env.local   # COINGECKO_API_KEY, COINGECKO_PLAN, SPONSOR_SECRET_KEY (devnet, funded)
npm test                      # scoring, memo, signature checks, and every day from now to +1 month
node dev-server.js            # http://localhost:8787/api/round
```

Deploy the `server/` folder to Vercel with the same environment variables.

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
2. Install `tailcast.apk`, open it, tap **Connect wallet to play**, approve in the wallet.
3. Swipe the five cards, tap **Sign & lock in on Solana**, approve. The transaction opens on Solana Explorer (devnet).
4. Results land after 24 h; the leaderboard updates as soon as the transaction confirms.

## Repository

```
src/app/                       tabs: Play, Results, Ranks, You
src/features/tailcast/         screens, swipe card, data access, notifications
server/api/                    round, prepare, submit, player, leaderboard, health
server/lib/                    round selection, memo format, scoring, Solana, Coingecko
server/test/                   node --test suite
```

Everything in this repository was built during the hackathon window (from 1 Dec 2026), starting from the official Solana Mobile template.

## License

MIT
