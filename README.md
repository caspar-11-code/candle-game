# CANDLE: the daily market-reading puzzle

[![CANDLE: one chart a day, will the next candle close higher or lower?](og-image.jpg)](https://candles.gamestheory.org)

**Play it live: <https://candles.gamestheory.org>**

One price chart a day, the same for everyone. Read the trend, momentum and
volatility, then call whether the next candle closes **higher (BULL)** or
**lower (BEAR)**. Six calls per day. Get at least four right to beat the market
and keep your streak, then share your result.

**Draw your call.** Take the next candle on the chart, drag it to where you think
it will close and let go (or use the buttons, or the arrow keys). Then watch it
trade until the close: only the last price counts. The direction decides about a
hit. When the close lands right on your price, that is a **bull's-eye**.

**The full toolkit**, computed in the browser with textbook formulas and no
lookahead: EMA 9 and SMA 20, RSI 14, MACD 12, 26, 9, volume with its average,
automatic support and resistance (swing pivots grouped by ATR), Bollinger Bands
20, 2, slow Stochastic 14, 3, 3 and Fibonacci retracements of the dominant swing.

**Game modes**

- **Daily**: one chart per day, the same for everyone. Normal and **HARD** have
  separate streaks. In HARD you read every indicator yourself before each call
  and the game grades your readings (keys `1`, `2`, `3`).
- **Practice**: unlimited charts, six levels, and a **real market** option:
  anonymous fragments of real BTC, ETH, BNB, XRP, DOGE and SOL history, revealed
  with dates at the end.
- **Survival**: rounds without end, three misses finish the run and a bull's-eye
  gives one life back. Separate records for each variant, also with **BLITZ** (a clock on every decision).
- **Academy**: ten missions, from bare candles through every tool to a final exam
  with a certificate.

**It teaches.** After every call the game explains what each indicator was
saying and gives an honest verdict, including "your call agreed with the
indicators, the market just broke the pattern". You can point at any candle to
see its numbers, highlight one indicator, and replay a finished game step by
step. There is a lesson of the day, the accuracy of your readings per indicator,
your result against buy and hold, a calendar, twelve badges, and a streak shield
(one missed day forgiven every 30 days).

English and Polish, dark and light theme, colours for colour-blind players
(blue and orange, with hollow rising candles), keyboard control, works offline.

## Run it locally

A static web app: HTML, CSS and JavaScript. No build step, no backend, no
third-party code. Start any static server in this folder and open
<http://localhost:8000>:

```powershell
python -m http.server 8000
```

Opening `index.html` straight from the disk works for the game itself; the
service worker (offline mode) needs `https://` or `localhost`.

## Hosting

Any static host works: no build command, the publish directory is this folder.
`_headers` holds the response headers for Cloudflare Pages (the same content
security policy is repeated in `index.html`, so the game stays protected on hosts
that ignore this file). `404.html` is served for every address that does not exist.

The game stores your progress in the browser (`localStorage`) and sends nothing.
The only request to another server is the price history for the real market
option, from Binance's free public API; without it the game uses its simulator.

## How it works

- **The daily chart** comes from the day number since 1 January 2026: the text
  `candle-daily-<number>` seeds a random generator (xmur3, mulberry32), so every
  player gets the identical chart.
- **The simulated market** has momentum, gentle drift and a pull back towards the
  starting level, so charts trend and turn like real ones and reading them beats a
  coin flip.
- **The next candle** is fixed before your call: its open, high, low and close come
  from the chart. Only the road between these four prices is drawn on the spot, and
  chance decides which end of the wick comes first, so the first move tells you
  nothing. A tap or a key closes the candle at once, and with reduced motion it
  closes right away.
- **A bull's-eye** is a hit whose close is within a tenth of a typical candle (ATR
  14) from the price you drew.
- **Saved data** is checked when it is read; anything damaged falls back to safe
  defaults. Progress can be exported to a file and imported on another device.

## Changing it

- Length and difficulty: `CONFIG` at the top of `app.js`.
- Colours: the tokens at the top of `styles.css`.
- After every change raise the `?v=` numbers in `index.html` and `sw.js` and the
  `CACHE` name in `sw.js`, so returning players get the new version.

## Fair play

The game is built to be engaging through fair, transparent mechanics: one puzzle a
day, a streak you earn, a result you can share. No endless feed, no loot boxes, no
fake urgency, no tracking.

This is a game. It is **not financial advice.**

## License

Made by Kacper (KWH), copyright 2026. License: [PolyForm Noncommercial 1.0.0](LICENSE).

You may use, change and share this project for any noncommercial purpose. Every copy you pass on has to come with the license
and with the `Required Notice` line that says who made it. Commercial use needs a license from the author:
[write to me](https://gamestheory.org/meczydupek/en/#contact) or open an issue here.
