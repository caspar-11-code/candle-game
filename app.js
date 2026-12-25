/*!
Required Notice: Copyright 2026 Kacper (KWH), https://candles.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/candle-game/blob/main/LICENSE
*/
/* ============================================================
   CANDLE: the daily market-reading puzzle
   Pure client side: no dependencies, no accounts, no paid services.
   The only network request is optional: "Real market" fetches public
   price history from Binance.

   Parts, in order: config, texts, model and indicators, storage, state,
   chart, signals, readings (HARD), clock (BLITZ), analysis, academy,
   game loop, statistics, results and sharing, dialogs, wiring.
   ============================================================ */
"use strict";

(function () {
  const APP_VERSION = "v13";

  /* ---------------- Config ---------------- */
  const CONFIG = {
    WARMUP: 50,
    HISTORY: 24,
    ROUNDS: 6,
    PASS: 4,
    EPOCH: new Date(2026, 0, 1),
    SUR_LIVES: 3,
    SUR_MAX: 120,
    BLITZ_S: 10,
    BLITZ_S_HARD: 25,
    // your own candle, measured in typical candles (ATR)
    REACH: 1.5, // room kept free over and under the last price
    EXACT: 0.1, // a close this near to your price is an exact hit
    // how long the next candle trades before it closes
    LIVE_MS: { daily: 1500, practice: 1200, academy: 1200, survival: 950, blitz: 480 },
  };
  const VISIBLE = CONFIG.HISTORY + CONFIG.ROUNDS;
  const GEN_TOTAL = CONFIG.WARMUP + VISIBLE;
  const SUR_TOTAL = CONFIG.WARMUP + CONFIG.HISTORY + CONFIG.SUR_MAX;
  const VIS_START = CONFIG.WARMUP;

  const ALL_INDS = ["ma", "vol", "rsi", "macd", "sr", "bb", "stoch", "fib"];
  const LEVELS = [
    { id: 1, inds: [] },
    { id: 2, inds: ["ma"] },
    { id: 3, inds: ["ma", "vol", "rsi"] },
    { id: 4, inds: ["ma", "vol", "rsi", "macd", "sr"] },
    { id: 5, inds: ["ma", "vol", "rsi", "macd", "sr", "bb", "stoch"] },
    { id: 6, inds: ["ma", "vol", "rsi", "macd", "sr", "bb", "stoch", "fib"] },
  ];
  // indicator -> index in the LESSONS bank (for the "weakest read" hint)
  const LESSON_FOR_KEY = { ma: 9, vol: 4, rsi: 6, macd: 10, sr: 7, bb: 15, stoch: 16, fib: 17 };

  // Real-market data sources (free public endpoints, no key)
  const REAL_SYMBOLS = [
    ["BTCUSDT", "BTC/USDT", "Bitcoin", Date.UTC(2017, 8, 15)],
    ["ETHUSDT", "ETH/USDT", "Ethereum", Date.UTC(2017, 8, 15)],
    ["BNBUSDT", "BNB/USDT", "BNB", Date.UTC(2017, 10, 15)],
    ["XRPUSDT", "XRP/USDT", "XRP", Date.UTC(2018, 5, 1)],
    ["DOGEUSDT", "DOGE/USDT", "Dogecoin", Date.UTC(2019, 7, 1)],
    ["SOLUSDT", "SOL/USDT", "Solana", Date.UTC(2020, 8, 1)],
  ];
  const REAL_INTERVALS = [
    ["1d", "1D", 86400000],
    ["4h", "4H", 14400000],
    ["1h", "1H", 3600000],
  ];

  // Academy missions: one tool at a time, finished with an exam
  const MISSIONS = [
    { id: "m1", inds: [], pass: 3, pic: "t-candles" },
    { id: "m2", inds: ["ma"], pass: 4, pic: "t-ma" },
    { id: "m3", inds: ["ma", "vol"], pass: 4, pic: "t-vol" },
    { id: "m4", inds: ["rsi"], pass: 4, pic: "t-rsi" },
    { id: "m5", inds: ["macd"], pass: 4, pic: "t-macd" },
    { id: "m6", inds: ["sr"], pass: 4, pic: "t-sr" },
    { id: "m7", inds: ["bb"], pass: 4, pic: "t-bb" },
    { id: "m8", inds: ["stoch"], pass: 4, pic: "t-stoch" },
    { id: "m9", inds: ["fib"], pass: 4, pic: "t-fib" },
    { id: "m10", inds: ["ma", "vol", "rsi", "macd", "sr", "bb", "stoch", "fib"], pass: 5, pic: "t-exam" },
  ];

  const KEYS = {
    stats: "candle.stats.v1",
    statsHard: "candle.stats.hard.v1",
    prefs: "candle.prefs.v1",
    survival: "candle.survival.v1",
    badges: "candle.badges.v1",
    academy: "candle.academy.v1",
    daily: (n, hard) => `candle.daily${hard ? ".hard" : ""}.v2.${n}`,
  };

  /* ---------------- i18n ---------------- */
  const STR = {
    en: {
      doc_title: "CANDLE: the daily market-reading puzzle",
      brand_tag: "read the market",
      skip_link: "Skip to the buttons",

      tab_daily: "Daily",
      tab_practice: "Practice",
      tab_survival: "Survival",
      tab_academy: "Academy",

      lv_title: "Level",
      lv_1: "Pure price",
      lv_2: "+ Averages",
      lv_3: "+ Momentum",
      lv_4: "Pro",
      lv_5: "Expert",
      lv_6: "Master",
      inds_title: "Indicators on the chart",
      opts_title: "Game options",
      new_chart: "New chart",

      o_hard: "Read the indicators before each call. A separate streak in the daily.",
      o_blitz: "A clock on every decision: {s} seconds.",
      o_real_n: "Real market",
      o_real: "Pieces of real crypto history instead of the simulator.",
      o_cb_n: "Colourblind-friendly",
      o_cb: "Blue and orange instead of green and red.",

      question_html: 'Will the next candle close <b class="up">higher</b> or <b class="down">lower</b>?',
      question_last: 'This call decides the game: <b class="up">higher</b> or <b class="down">lower</b>?',
      question_life: 'Your last life: <b class="up">higher</b> or <b class="down">lower</b>?',
      pull_tip: "Drag me",
      pull_hint: "Drag the candle up or down and let go.",
      pull_up: 'Let go: <b class="up">higher</b>, to {p} ({c})',
      pull_down: 'Let go: <b class="down">lower</b>, to {p} ({c})',
      lb_grip: "Your candle. The up and down arrows move its close, Enter makes the call.",
      bull_hint: "closes higher",
      bear_hint: "closes lower",
      round_of: "Round {r} of {n}",
      round_n: "Round {r}",
      hits_goal: "Hits {a}, goal {b}",
      hits_best: "Hits {a}, best {b}",
      lives_left: "Lives left: {n}",
      end_line: "Finished: {s} of {n}",
      end_line_sur: "The run is over: {s} hits",
      btn_result: "See the result",
      streak_chip: "Streak: {n}",

      fb_live: "Your call: {word}.",
      fb_live_to: "Your call: {word}, to {p}.",
      fb_correct: "Correct: it closed {word}.",
      fb_run: "Correct, {n} in a row!",
      fb_exact: "Bull's-eye! Right on your price.",
      fb_exact_life: "Bull's-eye! You win a life back.",
      fb_wrong: "Missed: it closed {word}.",
      fb_tag_first: "HARD: read every indicator first.",
      fb_tag_left: "HARD: indicators left to read: {n}",
      fb_timeout: "Time's up, that counts as a miss.",
      w_green: "higher",
      w_red: "lower",
      w_greens: "rising",
      w_reds: "falling",
      w_greens_vol: "rising",
      w_reds_vol: "falling",
      word_up: "a rise (BULL)",
      word_down: "a fall (BEAR)",

      practice_sub: "A fresh chart, does not affect your stats",
      practice_sub_real: "Real, anonymous market history, revealed at the end",
      challenge_sub: "Challenge: exactly the same chart your friend had",
      sur_sub: "Three misses end the run, a bull's-eye gives a life back",

      reads_title: "Your reading of the indicators",
      reads_sub: "What does each one say about the next candle?",
      reads_keys: "Keys: 1 up, 2 neutral, 3 down",
      read_up: "up",
      read_flat: "neutral",
      read_down: "down",
      you_said: "You:",
      ind_name_ma: "Trend (MA)",
      ind_name_vol: "Volume",
      ind_name_rsi: "RSI",
      ind_name_macd: "MACD",
      ind_name_sr: "Support, resistance",
      ind_name_bb: "Bollinger",
      ind_name_stoch: "Stochastic",
      ind_name_fib: "Fibonacci",
      ind_name_streak: "Candle streak",

      ch_open: "O",
      ch_high: "H",
      ch_low: "L",
      ch_close: "C",
      ch_vol: "Volume",
      ch_res: "resistance",
      ch_sup: "support",
      ch_live: "your calls",
      ch_gap: "{d}% off",
      ch_exact: "Bull's-eye!",
      ch_focus: "Highlight on the chart",

      analysis_title: "Round {n}: what the chart was saying",
      an_correct_with: "Good call, the signals backed you up.",
      an_correct_mixed: "Good instinct: the signals were mixed and you read it anyway.",
      an_correct_against: "Bold: you went against the signals and the market proved you right. Don't make it a habit.",
      an_wrong_signals: "The toolkit leaned toward {word} and your call went the other way. See the breakdown below.",
      an_wrong_luck:
        "Your call matched the signals, the market simply broke the pattern this time. That is trading: think in probabilities, not certainties.",
      an_wrong_mixed: "The signals were truly mixed, almost a coin flip. Skipping unclear setups is a skill too.",
      an_timeout: "Time ran out and the market doesn't wait. A skipped call counts as a miss.",
      an_lead: "Sum of the signals: {txt}",
      lead_up: "leaning bullish ({s})",
      lead_down: "leaning bearish ({s})",
      lead_flat: "neutral (0)",
      an_bears: "bears",
      an_bulls: "bulls",
      an_hit: "pointed the right way",
      an_miss: "pointed the wrong way",
      an_flat: "no direction",
      an_neutral: "No direction ({n})",

      sig_trend_up: "EMA 9 above SMA 20 and price above both averages: an uptrend",
      sig_trend_down: "EMA 9 below SMA 20 and price below both averages: a downtrend",
      sig_trend_mixed: "Averages intertwined, no clear trend",
      sig_rsi_ob: "{v}, overbought: the risk of a pullback grows (strong trends can stay hot for a while)",
      sig_rsi_os: "{v}, oversold: the odds of a bounce grow",
      sig_rsi_bull: "{v}, the zone of bullish momentum (55 to 70)",
      sig_rsi_bear: "{v}, the zone of bearish momentum (30 to 45)",
      sig_rsi_flat: "{v}, neutral",
      sig_macd_bull: "Histogram positive and rising: upward momentum is building",
      sig_macd_bear: "Histogram negative and falling: downward momentum is building",
      sig_macd_fadeup: "Histogram still positive but shrinking: the rise is losing steam",
      sig_macd_fadedown: "Histogram still negative but rising: the fall is losing steam",
      sig_macd_flat: "Flat, little momentum either way",
      sig_sr_res: "Price just under resistance at about {lvl}: rejections are common here unless it breaks out",
      sig_sr_sup: "Price just above support at about {lvl}: bounces are common here unless it breaks down",
      sig_sr_none: "No key level nearby",
      sig_vol_conf: "Well above average: real conviction behind the last, {color} candle",
      sig_vol_low: "Below average: weak conviction, such moves fade easily",
      sig_vol_norm: "Around average, no extra signal",
      sig_bb_above: "Close above the upper band: stretched, returns to the average are common (strong trends can ride the band)",
      sig_bb_below: "Close below the lower band: stretched down, the odds of a bounce grow",
      sig_bb_squeeze: "The bands are squeezed: a breakout is brewing, direction unknown",
      sig_bb_inside: "Price inside the bands, no extreme",
      sig_stoch_ob: "{k}, the overbought zone (above 80)",
      sig_stoch_os: "{k}, the oversold zone (below 20)",
      sig_stoch_xup: "%K crossed above %D: fresh bullish momentum",
      sig_stoch_xdown: "%K crossed below %D: fresh bearish momentum",
      sig_stoch_flat: "{k}, mid-range, no signal",
      sig_fib_sup: "Price tests the {r} retracement of the rise: a classic place for a bounce",
      sig_fib_res: "Price tests the {r} retracement of the fall: a classic place for a rejection",
      sig_fib_none: "No level in play",
      sig_streak: "{n} {color} candles in a row: momentum often carries on, but long runs like to snap back",

      headline_6: "Flawless read.",
      headline_5: "Sharp eye.",
      headline_4: "You beat the market.",
      headline_3: "So close.",
      headline_2: "Rough session.",
      headline_1: "The market won today.",
      headline_0: "Brutal. Time for some practice.",
      sur_over: "You lasted {rounds}.",
      sur_new_record: "A new record!",
      res_title: "Your result",
      res_share: "Share as text",
      res_share_img: "Share as image",
      res_img_alt: "Preview of the image to share",
      res_practice: "Go to practice",
      res_again: "Play again",
      res_next: "Next daily in",
      mini_streak: "streak",
      mini_max: "best streak",
      mini_win: "% of days won",
      mini_reads: "% of readings right",
      mini_rounds: "rounds",
      mini_hits: "hits",
      mini_best: "best",
      lesson_title: "Lesson of the day",
      eq_stake: "Stake of 100 per round:",
      eq_you: "you",
      eq_hold: "buy and hold",

      stats_title: "Statistics",
      st_normal: "Normal",
      st_played: "played",
      st_beat: "% won",
      st_streak: "streak",
      st_max: "best streak",
      st_reads: "Indicator readings right so far: {pct}%",
      exact_n: "Bull's-eyes: {n}",
      acc_title: "Accuracy of your readings",
      acc_weak_tip: "Weakest: {name}. A lesson for you:",
      dist_title: "Results",
      heat_title: "Last 12 weeks",
      heat_none: "not played",
      badges_title: "Badges",
      sur_title: "Survival records",
      btn_export: "Export progress",
      btn_import: "Import",
      exp_done: "Backup downloaded",
      imp_confirm: "The import will replace your current progress. Continue?",
      imp_fail: "This is not a valid backup",
      new_badge: "New badge:",
      b_first_win_n: "First win",
      b_first_win_d: "Beat the daily market (4 of 6 or more)",
      b_perfect_n: "Flawless",
      b_perfect_d: "Score 6 of 6 in a daily",
      b_exact_n: "Bull's-eye",
      b_exact_d: "Draw a candle that closes right on your price",
      b_streak7_n: "A week on fire",
      b_streak7_d: "Reach a 7-day streak",
      b_streak30_n: "Iron month",
      b_streak30_d: "Reach a 30-day streak",
      b_hard_n: "Hardcore",
      b_hard_d: "Win a HARD daily",
      b_reads90_n: "Market reader",
      b_reads90_d: "90% of readings right in a HARD daily",
      b_survivor_n: "Marathoner",
      b_survivor_d: "Score 20 hits in Survival",
      b_comeback_n: "Second life",
      b_comeback_d: "Win back a life in Survival with a bull's-eye",
      b_scholar_n: "Scholar",
      b_scholar_d: "Finish practice on all 6 levels",
      b_blitz_n: "Reflex",
      b_blitz_d: "Win a BLITZ practice round (4 of 6 or more)",
      b_grad_n: "Graduate",
      b_grad_d: "Complete all Academy missions",

      academy_title: "One tool at a time",
      academy_sub: "Ten short missions: from bare candles to a final exam with the full toolkit.",
      academy_progress: "{a} of {b} missions",
      mis_n: "Mission {n}",
      mis_back: "All missions",
      mis_goal: "Goal: {n} of 6",
      mis_open: "Play",
      mis_done: "Passed",
      mis_locked: "Locked",
      mis_passed: "Mission passed!",
      mis_failed: "Not this time. Read the brief and try again.",
      mis_next: "Next mission",
      m1_t: "Candles",
      m1_b: "No indicators, just bodies and wicks. A big body means conviction, a long wick means that price was rejected. Three candles of the same colour in a row carry momentum.",
      m2_t: "Moving averages",
      m2_b: "EMA 9 (blue) above SMA 20 (orange) with price above both means an uptrend, and a trend continues more often than it turns. Go with the slope, not against it.",
      m3_t: "Volume",
      m3_b: "Volume is the lie detector: moves on tall bars deserve trust, moves on thin volume fade easily. Compare the bars with the dotted average.",
      m4_t: "RSI",
      m4_b: "Above 70 stretched, below 30 washed out, 55 to 70 healthy bullish momentum. Think in zones, not single values.",
      m5_t: "MACD",
      m5_b: "Watch the histogram: when it grows, the move accelerates, when it shrinks, the move runs out of fuel, often before price turns.",
      m6_t: "Support and resistance",
      m6_b: "Price usually reacts near a dashed level. Bounces are more common than breaks, but a clean break tends to keep going.",
      m7_t: "Bollinger Bands",
      m7_b: "A close outside the bands is like a stretched rubber band: it often snaps back. A tight squeeze means a breakout is loading.",
      m8_t: "Stochastic",
      m8_b: "Look for extremes above 80 or below 20 and for %K crossing %D. It shines in sideways markets, in a strong trend it sticks to the extreme.",
      m9_t: "Fibonacci",
      m9_b: "Retracements of the last big swing: 0.382, 0.5 and 0.618 are classic floors and ceilings where price reacts.",
      m10_t: "Final exam",
      m10_b: "The full toolkit, no excuses. Prove you can read the market: 5 of 6.",

      real_loading: "Fetching a real chart…",
      real_fail: "Live data is not available, using the simulator.",
      real_reveal: "That was {sym}, {from} to {to}",
      real_look: "What happened then?",
      freeze_used: "Streak shield used: your streak survived the missed day.",
      challenge_btn: "Challenge a friend",
      challenge_text: "CANDLE challenge: I scored {s}/6. Same chart, beat me:",
      other_daily_hard: "Play the HARD daily",
      other_daily_norm: "Play the normal daily",
      upd_text: "A new version is ready",
      upd_btn: "Refresh",
      review_final: "Replay: drag to go through the game step by step",
      review_round: "Round {r} of {n}",

      tt_sound_on: "Turn the sound on",
      tt_sound_off: "Turn the sound off",
      tt_light: "Switch to the light theme",
      tt_dark: "Switch to the dark theme",
      tt_lang: "Zmień język na polski",
      lb_options: "Options",
      lb_home: "All games on gamestheory.org",
      lb_progress: "Round progress",
      lb_mode: "Game mode",
      lb_replay: "Position in the replay",
      lb_code: "Source code on GitHub",
      lb_close: "Close",
      lb_stats_mode: "Which games",
      lb_dist: "Results of the daily games",
      lb_heat: "Calendar of the last 12 weeks",
      lb_chart_end: "Final chart. Score {s}.",
      lb_chart_green: "Round {r}. The last candle closed higher. Call the next one.",
      lb_chart_red: "Round {r}. The last candle closed lower. Call the next one.",

      tour_skip: "Skip",
      tour_next: "Next",
      tour_done: "Play",
      tour_1: "This is the price chart. Read the recent candles: trend, momentum, volatility. Point at any candle to see its numbers.",
      tour_2: "The next candle appears here. Grab it, drag it to where you think it will close, then let go.",
      tour_3: "Or simply press a button: BULL for higher, BEAR for lower. After each round the game explains what the chart was saying.",
      tour_4: "Four modes: the daily puzzle, practice, survival and the academy. The rules are always under the question mark. Good luck!",

      sur_milestone: "{n} hits, keep going!",
      cert_title: "CERTIFICATE",
      cert_sub: "CANDLE Academy, course completed",
      cert_missions: "all 10 missions passed",
      cert_btn: "Download the certificate",
      cert_ready: "All missions passed. Your certificate is ready.",

      footer_note: "Skill, not luck, but the market always has the last word. Your scores stay on your device. This is a game, not financial advice.",
      footer_how: "How it works",
      ann_practice: "Practice round started.",
      ann_survival: "Survival run started.",
      share_copied: "Copied to the clipboard",
      share_failed: "Copying failed",
      img_saved: "Image saved",
      img_failed: "Could not create the image",

      help_title: "How to play",
      help_html: `
        <p>Every day brings <strong>one chart</strong>, the same for everyone. Read it, then call whether the next candle closes <b class="up">higher</b> (BULL) or <b class="down">lower</b> (BEAR). Six calls a day: with <strong>4 hits or more</strong> you beat the market and keep your streak.</p>
        <p class="help-pull">{t-pull}<span><strong>Drag the next candle</strong> to where you think it will close and let go, or use the buttons. The direction is what counts. If the close lands right on your price, that is a <strong>bull's-eye</strong>.</span></p>
        <h3>Your toolkit</h3>
        <ul class="tools">
          <li>{t-ma}<span><strong>Moving averages.</strong> SMA 20 (orange) shows the slow trend, EMA 9 (blue) reacts faster. The fast one above the slow one and price above both: an uptrend.</span></li>
          <li>{t-rsi}<span><strong>RSI 14.</strong> Above 70 overbought, below 30 oversold, around 50 neutral.</span></li>
          <li>{t-macd}<span><strong>MACD 12, 26, 9.</strong> Histogram above zero and growing: bulls accelerate. Shrinking: the move is losing fuel.</span></li>
          <li>{t-sr}<span><strong>Support and resistance.</strong> Dashed lines where price turned before. It often bounces off them, and after a clean break it often runs on.</span></li>
          <li>{t-vol}<span><strong>Volume.</strong> Tall bars mean conviction. A push on weak volume is easy to distrust.</span></li>
          <li>{t-bb}<span><strong>Bollinger Bands 20, 2.</strong> Price outside the bands is stretched. A tight squeeze: a breakout is brewing.</span></li>
          <li>{t-stoch}<span><strong>Stochastic 14, 3, 3.</strong> Above 80 or below 20 are extremes, %K crossing %D is fresh momentum.</span></li>
          <li>{t-fib}<span><strong>Fibonacci.</strong> Retracements of the last big swing (0.382, 0.5, 0.618), classic places where price reacts.</span></li>
        </ul>
        <h3>Modes</h3>
        <ul class="icon-list">
          <li>{i-calendar}<span><strong>Daily.</strong> One puzzle a day, one streak to keep.</span></li>
          <li>{i-candles}<span><strong>Practice.</strong> No limits, six levels, a new random chart every time.</span></li>
          <li>{i-heart}<span><strong>Survival.</strong> Rounds without end, three misses finish the run. A bull's-eye gives a life back.</span></li>
          <li>{i-academy}<span><strong>Academy.</strong> Ten missions, one tool at a time.</span></li>
          <li>{i-hard}<span><strong>HARD.</strong> Before every call you read each indicator yourself and the game grades your readings.</span></li>
          <li>{i-bolt}<span><strong>BLITZ.</strong> A clock on every decision, in practice and survival.</span></li>
        </ul>
        <p class="keys"><span><kbd>↑</kbd><kbd>B</kbd> bull</span><span><kbd>↓</kbd><kbd>S</kbd> bear</span></p>
        <p class="muted">Indicators give probabilities, not promises, and that is the whole lesson. This is a game, not financial advice.</p>`,
    },

    pl: {
      doc_title: "CANDLE: codzienna łamigłówka z czytania wykresu",
      brand_tag: "czytaj rynek",
      skip_link: "Przejdź do przycisków",

      tab_daily: "Dzienna",
      tab_practice: "Trening",
      tab_survival: "Survival",
      tab_academy: "Akademia",

      lv_title: "Poziom",
      lv_1: "Czysta cena",
      lv_2: "+ Średnie",
      lv_3: "+ Momentum",
      lv_4: "Pro",
      lv_5: "Ekspert",
      lv_6: "Mistrz",
      inds_title: "Wskaźniki na wykresie",
      opts_title: "Opcje gry",
      new_chart: "Nowy wykres",

      o_hard: "Przed każdym typem odczytujesz wskaźniki. W dziennej osobna seria.",
      o_blitz: "Zegar przy każdej decyzji: {s} sekund.",
      o_real_n: "Prawdziwy rynek",
      o_real: "Fragmenty prawdziwej historii kryptowalut zamiast symulatora.",
      o_cb_n: "Kolory dla daltonistów",
      o_cb: "Niebieski i pomarańczowy zamiast zielonego i czerwonego.",

      question_html: 'Następna świeca zamknie się <b class="up">wyżej</b> czy <b class="down">niżej</b>?',
      question_last: 'Ten typ decyduje o wyniku: <b class="up">wyżej</b> czy <b class="down">niżej</b>?',
      question_life: 'Ostatnie życie: <b class="up">wyżej</b> czy <b class="down">niżej</b>?',
      pull_tip: "Pociągnij",
      pull_hint: "Pociągnij świecę w górę albo w dół i puść.",
      pull_up: 'Puść: <b class="up">wyżej</b>, do {p} ({c})',
      pull_down: 'Puść: <b class="down">niżej</b>, do {p} ({c})',
      lb_grip: "Twoja świeca. Strzałki w górę i w dół przesuwają zamknięcie, Enter zatwierdza typ.",
      bull_hint: "zamknięcie wyżej",
      bear_hint: "zamknięcie niżej",
      round_of: "Runda {r} z {n}",
      round_n: "Runda {r}",
      hits_goal: "Trafienia: {a}, cel: {b}",
      hits_best: "Trafienia: {a}, rekord: {b}",
      lives_left: "Pozostałe życia: {n}",
      end_line: "Koniec: {s} z {n}",
      end_line_sur: "Koniec biegu, trafienia: {s}",
      btn_result: "Zobacz wynik",
      streak_chip: "Seria: {n}",

      fb_live: "Twój typ: {word}.",
      fb_live_to: "Twój typ: {word}, do {p}.",
      fb_correct: "Trafione: świeca zamknęła się {word}.",
      fb_run: "Trafione, już {n} z rzędu!",
      fb_exact: "W punkt! Dokładnie w Twoją cenę.",
      fb_exact_life: "W punkt! Odzyskujesz jedno życie.",
      fb_wrong: "Pudło: świeca zamknęła się {word}.",
      fb_tag_first: "HARD: najpierw odczytaj wszystkie wskaźniki.",
      fb_tag_left: "HARD: wskaźniki do odczytania: {n}",
      fb_timeout: "Czas minął, liczy się jak pudło.",
      w_green: "wyżej",
      w_red: "niżej",
      w_greens: "wzrostowych",
      w_reds: "spadkowych",
      w_greens_few: "wzrostowe",
      w_reds_few: "spadkowe",
      w_greens_vol: "wzrostową",
      w_reds_vol: "spadkową",
      word_up: "wzrostu (BULL)",
      word_down: "spadku (BEAR)",

      practice_sub: "Świeży wykres, nie wpływa na statystyki",
      practice_sub_real: "Prawdziwa, anonimowa historia rynku, odkryje się na koniec",
      challenge_sub: "Wyzwanie: dokładnie ten sam wykres co u znajomego",
      sur_sub: "Trzy pomyłki kończą bieg, trafienie w punkt oddaje życie",

      reads_title: "Twój odczyt wskaźników",
      reads_sub: "Co każdy z nich mówi o następnej świecy?",
      reads_keys: "Klawisze: 1 wzrost, 2 neutralnie, 3 spadek",
      read_up: "wzrost",
      read_flat: "neutralnie",
      read_down: "spadek",
      you_said: "Ty:",
      ind_name_ma: "Trend (MA)",
      ind_name_vol: "Wolumen",
      ind_name_rsi: "RSI",
      ind_name_macd: "MACD",
      ind_name_sr: "Wsparcie i opór",
      ind_name_bb: "Bollinger",
      ind_name_stoch: "Stochastic",
      ind_name_fib: "Fibonacci",
      ind_name_streak: "Seria świec",

      ch_open: "otw.",
      ch_high: "maks.",
      ch_low: "min.",
      ch_close: "zamk.",
      ch_vol: "Wolumen",
      ch_res: "opór",
      ch_sup: "wsparcie",
      ch_live: "Twoje typy",
      ch_gap: "{d}% od celu",
      ch_exact: "W punkt!",
      ch_focus: "Wyróżnij na wykresie",

      analysis_title: "Runda {n}: co mówił wykres",
      an_correct_with: "Dobry odczyt, wskaźniki to potwierdzały.",
      an_correct_mixed: "Dobry instynkt: sygnały były mieszane, a typ i tak trafiony.",
      an_correct_against: "Odważnie: typ wbrew wskaźnikom, a rynek przyznał Ci rację. Nie rób z tego nawyku.",
      an_wrong_signals: "Wskaźniki przeważały w stronę {word}, a Twój typ poszedł w drugą. Rozbicie poniżej.",
      an_wrong_luck:
        "Twój typ zgadzał się ze wskaźnikami, rynek po prostu złamał tym razem schemat. Tak działa giełda: myśl prawdopodobieństwami, nie pewnikami.",
      an_wrong_mixed: "Sygnały były naprawdę mieszane, prawie rzut monetą. Odpuszczanie niejasnych okazji to też umiejętność.",
      an_timeout: "Czas się skończył, a rynek nie czeka. Brak decyzji liczy się jak pudło.",
      an_lead: "Wypadkowa sygnałów: {txt}",
      lead_up: "przewaga byków ({s})",
      lead_down: "przewaga niedźwiedzi ({s})",
      lead_flat: "neutralna (0)",
      an_bears: "niedźwiedzie",
      an_bulls: "byki",
      an_hit: "wskazywał dobrze",
      an_miss: "wskazywał błędnie",
      an_flat: "bez kierunku",
      an_neutral: "Bez kierunku ({n})",

      sig_trend_up: "EMA 9 nad SMA 20, a cena powyżej obu średnich: trend wzrostowy",
      sig_trend_down: "EMA 9 pod SMA 20, a cena poniżej obu średnich: trend spadkowy",
      sig_trend_mixed: "Średnie splecione, brak wyraźnego trendu",
      sig_rsi_ob: "{v}, wykupienie: rośnie ryzyko korekty (w silnym trendzie potrafi długo zostać wysoko)",
      sig_rsi_os: "{v}, wyprzedanie: rośnie szansa odbicia",
      sig_rsi_bull: "{v}, strefa byczego momentum (55 do 70)",
      sig_rsi_bear: "{v}, strefa niedźwiedziego momentum (30 do 45)",
      sig_rsi_flat: "{v}, neutralnie",
      sig_macd_bull: "Histogram dodatni i rosnący: momentum wzrostowe przybiera",
      sig_macd_bear: "Histogram ujemny i malejący: momentum spadkowe przybiera",
      sig_macd_fadeup: "Histogram wciąż dodatni, ale maleje: wzrost traci impet",
      sig_macd_fadedown: "Histogram wciąż ujemny, ale rośnie: spadek traci impet",
      sig_macd_flat: "Płasko, brak wyraźnego momentum",
      sig_sr_res: "Cena tuż pod oporem około {lvl}: częste odbicia w dół, chyba że dojdzie do wybicia",
      sig_sr_sup: "Cena tuż nad wsparciem około {lvl}: częste odbicia w górę, chyba że wsparcie pęknie",
      sig_sr_none: "Brak istotnego poziomu w pobliżu",
      sig_vol_conf: "Wyraźnie powyżej średniej: za ostatnią, {color} świecą stoi przekonanie",
      sig_vol_low: "Poniżej średniej: słabe przekonanie, taki ruch łatwo gaśnie",
      sig_vol_norm: "W okolicy średniej, bez dodatkowego sygnału",
      sig_bb_above: "Zamknięcie nad górną wstęgą: rozciągnięcie, częste powroty do średniej (silny trend potrafi jechać po wstędze)",
      sig_bb_below: "Zamknięcie pod dolną wstęgą: rozciągnięcie w dół, rośnie szansa odbicia",
      sig_bb_squeeze: "Wstęgi ściśnięte: szykuje się wybicie, kierunek nieznany",
      sig_bb_inside: "Cena wewnątrz wstęg, bez ekstremum",
      sig_stoch_ob: "{k}, strefa wykupienia (powyżej 80)",
      sig_stoch_os: "{k}, strefa wyprzedania (poniżej 20)",
      sig_stoch_xup: "%K przecięło %D od dołu: świeże bycze momentum",
      sig_stoch_xdown: "%K przecięło %D od góry: świeże niedźwiedzie momentum",
      sig_stoch_flat: "{k}, środek zakresu, bez sygnału",
      sig_fib_sup: "Cena testuje zniesienie {r} fali wzrostowej: klasyczne miejsce odbicia",
      sig_fib_res: "Cena testuje zniesienie {r} fali spadkowej: klasyczne miejsce odrzucenia",
      sig_fib_none: "Żaden poziom nie jest w grze",
      sig_streak: "{n} {candles} {color} z rzędu: momentum często niesie dalej, ale długie serie lubią się cofać",

      headline_6: "Bezbłędny odczyt.",
      headline_5: "Sokole oko.",
      headline_4: "Pokonujesz rynek.",
      headline_3: "O włos.",
      headline_2: "Ciężka sesja.",
      headline_1: "Dziś wygrał rynek.",
      headline_0: "Brutalnie. Czas na trening.",
      sur_over: "Przetrwane: {rounds}.",
      sur_new_record: "Nowy rekord!",
      res_title: "Twój wynik",
      res_share: "Udostępnij tekst",
      res_share_img: "Udostępnij obrazek",
      res_img_alt: "Podgląd obrazka do udostępnienia",
      res_practice: "Przejdź do treningu",
      res_again: "Zagraj jeszcze raz",
      res_next: "Następna dzienna za",
      mini_streak: "seria",
      mini_max: "najdłuższa seria",
      mini_win: "% wygranych dni",
      mini_reads: "% dobrych odczytów",
      mini_rounds: "rundy",
      mini_hits: "trafienia",
      mini_best: "rekord",
      lesson_title: "Lekcja dnia",
      eq_stake: "Stawka 100 na rundę:",
      eq_you: "Ty",
      eq_hold: "kup i trzymaj",

      stats_title: "Statystyki",
      st_normal: "Zwykłe",
      st_played: "rozegrane",
      st_beat: "% wygranych",
      st_streak: "seria",
      st_max: "najdłuższa seria",
      st_reads: "Dobre odczyty wskaźników łącznie: {pct}%",
      exact_n: "Trafienia w punkt: {n}",
      acc_title: "Celność Twoich odczytów",
      acc_weak_tip: "Najsłabiej: {name}. Lekcja dla Ciebie:",
      dist_title: "Wyniki",
      heat_title: "Ostatnie 12 tygodni",
      heat_none: "nie grano",
      badges_title: "Odznaki",
      sur_title: "Rekordy w Survivalu",
      btn_export: "Eksport postępów",
      btn_import: "Import",
      exp_done: "Kopia pobrana",
      imp_confirm: "Import zastąpi obecne postępy. Kontynuować?",
      imp_fail: "To nie jest poprawna kopia",
      new_badge: "Nowa odznaka:",
      b_first_win_n: "Pierwsza wygrana",
      b_first_win_d: "Pokonaj dzienny rynek (co najmniej 4 z 6)",
      b_perfect_n: "Bezbłędnie",
      b_perfect_d: "Wynik 6 z 6 w dziennej",
      b_exact_n: "W punkt",
      b_exact_d: "Narysuj świecę, która zamknie się dokładnie w Twojej cenie",
      b_streak7_n: "Tydzień z rynkiem",
      b_streak7_d: "Osiągnij serię 7 dni",
      b_streak30_n: "Żelazny miesiąc",
      b_streak30_d: "Osiągnij serię 30 dni",
      b_hard_n: "Twardziel",
      b_hard_d: "Wygraj dzienną HARD",
      b_reads90_n: "Czytasz rynek",
      b_reads90_d: "90% dobrych odczytów w dziennej HARD",
      b_survivor_n: "Maratończyk",
      b_survivor_d: "Zdobądź 20 trafień w Survivalu",
      b_comeback_n: "Drugie życie",
      b_comeback_d: "Odzyskaj życie w Survivalu trafieniem w punkt",
      b_scholar_n: "Akademik",
      b_scholar_d: "Ukończ trening na wszystkich 6 poziomach",
      b_blitz_n: "Refleks",
      b_blitz_d: "Wygraj trening BLITZ (co najmniej 4 z 6)",
      b_grad_n: "Absolwent",
      b_grad_d: "Ukończ wszystkie misje Akademii",

      academy_title: "Jedno narzędzie naraz",
      academy_sub: "Dziesięć krótkich misji: od samych świec do egzaminu z pełnym zestawem narzędzi.",
      academy_progress: "{a} z {b} misji",
      mis_n: "Misja {n}",
      mis_back: "Wszystkie misje",
      mis_goal: "Cel: {n} z 6",
      mis_open: "Zagraj",
      mis_done: "Zaliczona",
      mis_locked: "Zablokowana",
      mis_passed: "Misja zaliczona!",
      mis_failed: "Nie tym razem. Przeczytaj wskazówkę i spróbuj ponownie.",
      mis_next: "Następna misja",
      m1_t: "Świece",
      m1_b: "Bez wskaźników, tylko korpusy i knoty. Duży korpus to przekonanie, długi knot to odrzucenie ceny. Trzy świece tego samego koloru z rzędu niosą momentum.",
      m2_t: "Średnie kroczące",
      m2_b: "EMA 9 (niebieska) nad SMA 20 (pomarańczową) i cena nad obiema to trend wzrostowy, a trend częściej trwa, niż się odwraca. Graj z nachyleniem, nie pod prąd.",
      m3_t: "Wolumen",
      m3_b: "Wolumen to wykrywacz kłamstw: ruchy na wysokich słupkach zasługują na zaufanie, ruchy na cienkim wolumenie łatwo gasną. Porównuj słupki z kropkowaną średnią.",
      m4_t: "RSI",
      m4_b: "Powyżej 70 rozciągnięty, poniżej 30 wyprzedany, od 55 do 70 zdrowe bycze momentum. Myśl strefami, nie pojedynczymi wartościami.",
      m5_t: "MACD",
      m5_b: "Patrz na histogram: gdy rośnie, ruch przyspiesza, gdy maleje, ruchowi kończy się paliwo, często zanim zawróci cena.",
      m6_t: "Wsparcia i opory",
      m6_b: "Cena przy przerywanym poziomie zwykle reaguje. Odbicia są częstsze niż wybicia, ale czyste wybicie zwykle ciągnie ruch dalej.",
      m7_t: "Wstęgi Bollingera",
      m7_b: "Zamknięcie poza wstęgą jest jak naciągnięta guma: często wraca. Mocne ściśnięcie wstęg oznacza, że ładuje się wybicie.",
      m8_t: "Stochastic",
      m8_b: "Szukaj ekstremów powyżej 80 i poniżej 20 oraz przecięć %K z %D. Błyszczy w konsolidacji, w silnym trendzie przykleja się do ekstremum.",
      m9_t: "Fibonacci",
      m9_b: "Zniesienia ostatniej dużej fali: 0,382, 0,5 i 0,618 to klasyczne podłogi i sufity, przy których cena reaguje.",
      m10_t: "Egzamin maklerski",
      m10_b: "Pełny zestaw narzędzi, zero wymówek. Udowodnij, że czytasz rynek: 5 z 6.",

      real_loading: "Pobieram prawdziwy wykres…",
      real_fail: "Dane na żywo niedostępne, gra używa symulatora.",
      real_reveal: "To był {sym}, od {from} do {to}",
      real_look: "Co się wtedy działo?",
      freeze_used: "Tarcza serii zużyta: Twoja seria przetrwała opuszczony dzień.",
      challenge_btn: "Rzuć wyzwanie znajomym",
      challenge_text: "Wyzwanie CANDLE: mam {s}/6. Ten sam wykres, pobij mnie:",
      other_daily_hard: "Zagraj dzienną HARD",
      other_daily_norm: "Zagraj zwykłą dzienną",
      upd_text: "Nowa wersja gotowa",
      upd_btn: "Odśwież",
      review_final: "Powtórka: przeciągnij, by przejść grę krok po kroku",
      review_round: "Runda {r} z {n}",

      tt_sound_on: "Włącz dźwięk",
      tt_sound_off: "Wyłącz dźwięk",
      tt_light: "Włącz jasny motyw",
      tt_dark: "Włącz ciemny motyw",
      tt_lang: "Switch to English",
      lb_options: "Opcje",
      lb_home: "Wszystkie gry na gamestheory.org",
      lb_progress: "Postęp rundy",
      lb_mode: "Tryb gry",
      lb_replay: "Miejsce w powtórce",
      lb_code: "Kod źródłowy na GitHubie",
      lb_close: "Zamknij",
      lb_stats_mode: "Które gry",
      lb_dist: "Wyniki gier dziennych",
      lb_heat: "Kalendarz ostatnich 12 tygodni",
      lb_chart_end: "Końcowy wykres. Wynik {s}.",
      lb_chart_green: "Runda {r}. Ostatnia świeca zamknęła się wyżej. Wytypuj następną.",
      lb_chart_red: "Runda {r}. Ostatnia świeca zamknęła się niżej. Wytypuj następną.",

      tour_skip: "Pomiń",
      tour_next: "Dalej",
      tour_done: "Gramy",
      tour_1: "To wykres ceny. Czytaj ostatnie świece: trend, momentum, zmienność. Wskaż dowolną świecę, a zobaczysz jej liczby.",
      tour_2: "Tutaj pojawi się następna świeca. Chwyć ją i pociągnij tam, gdzie według Ciebie się zamknie, a potem puść.",
      tour_3: "Możesz też po prostu nacisnąć przycisk: BULL, gdy wyżej, BEAR, gdy niżej. Po każdej rundzie gra wyjaśnia, co mówił wykres.",
      tour_4: "Cztery tryby: codzienna łamigłówka, trening, survival i akademia. Zasady są zawsze pod znakiem zapytania. Powodzenia!",

      sur_milestone: "{n} trafień, tak trzymać!",
      cert_title: "CERTYFIKAT",
      cert_sub: "Akademia CANDLE, ukończenie kursu",
      cert_missions: "zaliczone wszystkie 10 misji",
      cert_btn: "Pobierz certyfikat",
      cert_ready: "Wszystkie misje zaliczone. Twój certyfikat jest gotowy.",

      footer_note: "Umiejętności, nie szczęście, ale ostatnie słowo zawsze należy do rynku. Wyniki zostają na Twoim urządzeniu. To gra, nie porada inwestycyjna.",
      footer_how: "Jak to działa",
      ann_practice: "Runda treningowa rozpoczęta.",
      ann_survival: "Bieg Survival rozpoczęty.",
      share_copied: "Skopiowano do schowka",
      share_failed: "Kopiowanie nie wyszło",
      img_saved: "Obrazek zapisany",
      img_failed: "Nie udało się stworzyć obrazka",

      help_title: "Jak grać",
      help_html: `
        <p>Każdego dnia dostajesz <strong>jeden wykres</strong>, ten sam dla wszystkich. Odczytaj go i oceń, czy następna świeca zamknie się <b class="up">wyżej</b> (BULL), czy <b class="down">niżej</b> (BEAR). Sześć typów dziennie: przy <strong>co najmniej 4 trafieniach</strong> pokonujesz rynek i podtrzymujesz serię.</p>
        <p class="help-pull">{t-pull}<span><strong>Pociągnij następną świecę</strong> tam, gdzie według Ciebie się zamknie, i puść. Możesz też użyć przycisków. Liczy się kierunek, a gdy zamknięcie wypadnie dokładnie w Twojej cenie, masz <strong>trafienie w punkt</strong>.</span></p>
        <h3>Twój zestaw narzędzi</h3>
        <ul class="tools">
          <li>{t-ma}<span><strong>Średnie kroczące.</strong> SMA 20 (pomarańczowa) pokazuje wolny trend, EMA 9 (niebieska) reaguje szybciej. Szybka nad wolną i cena nad obiema: trend wzrostowy.</span></li>
          <li>{t-rsi}<span><strong>RSI 14.</strong> Powyżej 70 wykupienie, poniżej 30 wyprzedanie, około 50 neutralnie.</span></li>
          <li>{t-macd}<span><strong>MACD 12, 26, 9.</strong> Histogram nad zerem i rosnący: byki przyspieszają. Malejący: ruch traci paliwo.</span></li>
          <li>{t-sr}<span><strong>Wsparcie i opór.</strong> Przerywane linie tam, gdzie cena już zawracała. Często się od nich odbija, a po czystym wybiciu często idzie dalej.</span></li>
          <li>{t-vol}<span><strong>Wolumen.</strong> Wysokie słupki to przekonanie. Ruch na słabym wolumenie łatwo podważyć.</span></li>
          <li>{t-bb}<span><strong>Wstęgi Bollingera 20, 2.</strong> Cena poza wstęgami to rozciągnięcie. Mocne ściśnięcie: szykuje się wybicie.</span></li>
          <li>{t-stoch}<span><strong>Stochastic 14, 3, 3.</strong> Powyżej 80 i poniżej 20 to ekstrema, a przecięcie %K z %D to świeże momentum.</span></li>
          <li>{t-fib}<span><strong>Fibonacci.</strong> Zniesienia ostatniej dużej fali (0,382, 0,5, 0,618), klasyczne miejsca reakcji ceny.</span></li>
        </ul>
        <h3>Tryby</h3>
        <ul class="icon-list">
          <li>{i-calendar}<span><strong>Dzienna.</strong> Jedna łamigłówka dziennie i jedna seria do utrzymania.</span></li>
          <li>{i-candles}<span><strong>Trening.</strong> Bez limitu, sześć poziomów, za każdym razem nowy losowy wykres.</span></li>
          <li>{i-heart}<span><strong>Survival.</strong> Rundy bez końca, trzy pomyłki kończą bieg. Trafienie w punkt oddaje życie.</span></li>
          <li>{i-academy}<span><strong>Akademia.</strong> Dziesięć misji, jedno narzędzie naraz.</span></li>
          <li>{i-hard}<span><strong>HARD.</strong> Przed każdym typem odczytujesz wskaźniki bez podpowiedzi, a gra ocenia Twoje odczyty.</span></li>
          <li>{i-bolt}<span><strong>BLITZ.</strong> Zegar przy każdej decyzji, w treningu i survivalu.</span></li>
        </ul>
        <p class="keys"><span><kbd>↑</kbd><kbd>B</kbd> bull</span><span><kbd>↓</kbd><kbd>S</kbd> bear</span></p>
        <p class="muted">Wskaźniki dają prawdopodobieństwa, nie obietnice, i to jest cała lekcja. To gra, nie porada inwestycyjna.</p>`,
    },
  };

  // "1 round, 5 rounds" / "1 runda, 3 rundy, 5 rund"
  function plural(n, en, pl) {
    if (prefs.lang !== "pl") return en[n === 1 ? 0 : 1];
    const d = n % 10,
      h = n % 100;
    return pl[n === 1 ? 0 : d >= 2 && d <= 4 && (h < 12 || h > 14) ? 1 : 2];
  }
  const rounds = (n) => n + " " + plural(n, ["round", "rounds"], ["runda", "rundy", "rund"]);
  const hitsWord = (n) => plural(n, ["hit", "hits"], ["trafienie", "trafienia", "trafień"]);

  /* ---------------- Lessons of the day ---------------- */
  const LESSONS = {
    en: [
      ["Doji", "A candle with a tiny body means buyers and sellers fought to a draw. After a strong trend, a doji is often the first hint that the move is running out of conviction."],
      ["Engulfing pattern", "When a candle's body completely swallows the previous one in the opposite colour, sentiment may be flipping. The bigger the engulfing body and volume, the stronger the message."],
      ["Wicks tell stories", "A long lower wick means sellers pushed price down and got rejected. The close matters more than the journey: wicks show who lost the battle inside the candle."],
      ["The trend is your friend", "Most failed calls come from fighting the trend. A trend continues more often than it turns, so betting on a turn needs stronger evidence than betting on more of the same."],
      ["Volume confirms", "A breakout on high volume has conviction behind it, the same breakout on thin volume is suspect. Watch what volume does at key levels, it is the market's lie detector."],
      ["Divergence", "When price makes a new high but RSI doesn't, momentum is quietly leaving the move. Divergences don't time the turn, they warn that fuel is running low."],
      ["Overbought ≠ sell", "RSI above 70 means stretched, not doomed. In strong trends RSI can stay overbought for a long time. Extremes are warnings, not triggers."],
      ["Role reversal", "Broken resistance often becomes support, and broken support becomes resistance. The market remembers prices where many people changed their minds."],
      ["False breakouts", "Price pokes above resistance, sucks in buyers, then collapses back: a classic trap. Wait for the close beyond the level, not just the wick."],
      ["Averages lag", "Moving-average crossovers confirm trends, they don't predict them. By the time the golden cross prints, part of the move is gone. They are filters, not crystal balls."],
      ["MACD anatomy", "The MACD histogram measures the gap between momentum and its own average. A shrinking histogram often turns before price does."],
      ["Two market modes", "Markets switch between trending and moving sideways. Momentum tools shine in trends, oscillators shine in ranges. The most expensive mistake is using the right tool at the wrong time."],
      ["Position sizing", "Professionals don't win because they predict better, they lose less when wrong. Risking a small, fixed part per trade survives losing streaks that wipe out over-leveraged accounts."],
      ["Priced in", "Markets move on surprises, not on news. If everyone expects good news, it is already in the price. That is why prices can fall on good headlines."],
      ["Round numbers", "Levels like 100 or 50 000 act as psychological magnets and barriers. Orders cluster there, which is exactly why price reacts around them."],
      ["Bollinger squeeze", "When the bands pinch tight, volatility is compressed like a spring. The direction is unknown, but a bigger move is getting likely."],
      ["Stochastic in context", "The stochastic works best in sideways markets: buy oversold, sell overbought. In a strong trend it stays pinned at the extreme, so context first, oscillator second."],
      ["Confluence", "One indicator is an opinion, three agreeing are a setup. A Fibonacci level sitting on old support with RSI oversold is stronger than any of them alone."],
      ["Gaps", "Stocks gap because news lands while markets are closed. Many gaps get filled in the end, but the end can take years. Crypto trades around the clock and barely gaps at all."],
      ["Survivorship bias", "You hear from the trader who turned a thousand into a million, never from the thousand who blew up with the same strategy. Judge strategies by all outcomes, not by the winners' stories."],
      ["Think in bets", "A good decision can lose and a bad decision can win, once. Judge your process over many rounds, not single results. That is the difference between trading and gambling."],
      ["Keep a journal", "Writing down why you made each call exposes patterns your memory hides. Most traders discover one repeating mistake, and you can't fix what you don't measure."],
      ["FOMO is expensive", "Chasing a move that already happened is buying other people's profits. If you missed it, you missed it. The market brings new opportunities every day."],
      ["Revenge trading", "Doubling down to win it back after a loss is how small losses become big ones. The market doesn't know you're angry. Step away, the chart will still be there tomorrow."],
    ],
    pl: [
      ["Doji", "Świeca z maleńkim korpusem oznacza remis kupujących i sprzedających. Po silnym trendzie doji bywa pierwszą oznaką, że ruchowi kończy się przekonanie."],
      ["Formacja objęcia", "Gdy korpus świecy całkowicie pochłania poprzednią w przeciwnym kolorze, sentyment może się odwracać. Im większy korpus i wolumen objęcia, tym mocniejszy sygnał."],
      ["Knoty opowiadają historie", "Długi dolny knot znaczy, że podaż zepchnęła cenę w dół i została odrzucona. Zamknięcie znaczy więcej niż droga: knot pokazuje, kto przegrał bitwę wewnątrz świecy."],
      ["Trend jest Twoim przyjacielem", "Najwięcej pudeł bierze się z walki z trendem. Trend częściej trwa, niż się odwraca, więc typ na zwrot wymaga mocniejszych dowodów niż typ na dalszy ciąg."],
      ["Wolumen potwierdza", "Wybicie na wysokim wolumenie ma za sobą przekonanie, to samo wybicie na cienkim wolumenie jest podejrzane. Obserwuj wolumen przy kluczowych poziomach, to wykrywacz kłamstw rynku."],
      ["Dywergencja", "Gdy cena robi nowy szczyt, a RSI już nie, momentum po cichu opuszcza ruch. Dywergencje nie wyznaczają momentu zwrotu, ostrzegają, że kończy się paliwo."],
      ["Wykupienie ≠ sprzedawaj", "RSI powyżej 70 znaczy rozciągnięte, nie skazane. W silnym trendzie RSI potrafi długo zostać wykupione. Ekstrema to ostrzeżenia, nie spusty."],
      ["Zamiana ról", "Przebity opór często staje się wsparciem, a przebite wsparcie oporem. Rynek pamięta ceny, przy których wielu ludzi zmieniło zdanie."],
      ["Fałszywe wybicia", "Cena wystaje ponad opór, wciąga kupujących i zapada się z powrotem: klasyczna pułapka. Czekaj na zamknięcie ponad poziomem, nie na sam knot."],
      ["Średnie się spóźniają", "Przecięcia średnich potwierdzają trendy, nie przewidują ich. Zanim pojawi się złoty krzyż, część ruchu już minęła. To filtry, nie szklane kule."],
      ["Anatomia MACD", "Histogram MACD mierzy odstęp między momentum a jego własną średnią. Malejący histogram często zawraca wcześniej niż cena."],
      ["Dwa tryby rynku", "Rynek na zmianę trenduje i chodzi bokiem. Narzędzia momentum błyszczą w trendach, oscylatory w konsolidacjach. Najdroższy błąd to dobre narzędzie w złym momencie."],
      ["Wielkość pozycji", "Zawodowcy nie wygrywają, bo lepiej przewidują, tylko mniej tracą, gdy się mylą. Ryzykowanie małej, stałej części na transakcję pozwala przeżyć serie strat, które zmiatają przelewarowane konta."],
      ["W cenach", "Rynki ruszają się na zaskoczeniach, nie na wiadomościach. Jeśli wszyscy oczekują dobrych wieści, są już w cenie. Dlatego kursy potrafią spadać po dobrych nagłówkach."],
      ["Okrągłe liczby", "Poziomy jak 100 czy 50 000 działają jak psychologiczne magnesy i bariery. Grupują się tam zlecenia i właśnie dlatego cena wokół nich reaguje."],
      ["Ściśnięcie Bollingera", "Gdy wstęgi się zwężają, zmienność jest ściśnięta jak sprężyna. Kierunku nie da się przewidzieć, ale większy ruch robi się coraz bardziej prawdopodobny."],
      ["Stochastic w kontekście", "Stochastic najlepiej działa w konsolidacji: kupuj wyprzedanie, sprzedawaj wykupienie. W silnym trendzie wisi przyklejony do ekstremum, więc najpierw kontekst, potem oscylator."],
      ["Konfluencja", "Jeden wskaźnik to opinia, trzy zgodne to okazja. Poziom Fibonacciego leżący na starym wsparciu przy wyprzedanym RSI znaczy więcej niż każdy z nich osobno."],
      ["Luki", "Akcje robią luki, bo wiadomości spadają przy zamkniętym rynku. Wiele luk w końcu się domyka, ale to „w końcu” potrafi trwać latami. Kryptowaluty handlowane są całą dobę i luk prawie nie mają."],
      ["Błąd przeżywalności", "Słyszysz o kimś, kto zamienił tysiąc w milion, nigdy o tysiącu osób, które wyzerowały konta tą samą strategią. Oceniaj strategie po wszystkich wynikach, nie po opowieściach zwycięzców."],
      ["Myśl zakładami", "Dobra decyzja może przegrać, a zła wygrać, ale raz. Oceniaj swój proces na wielu rundach, nie na pojedynczych wynikach. To różnica między tradingiem a hazardem."],
      ["Prowadź dziennik", "Zapisywanie, skąd wzięła się każda decyzja, obnaża schematy, które pamięć ukrywa. Większość traderów odkrywa jeden powtarzalny błąd, a nie da się naprawić tego, czego się nie mierzy."],
      ["FOMO kosztuje", "Gonienie ruchu, który już się wydarzył, to kupowanie cudzych zysków. Uciekł, to uciekł. Rynek codziennie daje nowe okazje."],
      ["Trading z zemsty", "Podwajanie stawki, żeby odrobić stratę, to przepis na zamianę małych strat w duże. Rynek nie wie, że się złościsz. Odejdź od ekranu, wykres będzie tu jutro."],
    ],
  };

  // Polish typography: one-letter words (a, i, o, u, w, z) never stay alone at the end of a line
  const glue = (x) => x.replace(/(^|[\s(„])([aiouwz]) (?=\S|$)/gi, "$1$2\u00a0");
  const nb = (x) => (typeof x === "string" ? x.replace(/<[^>]*>|[^<]+/g, (m) => (m[0] === "<" ? m : glue(glue(m)))) : x);
  for (const k in STR.pl) STR.pl[k] = nb(STR.pl[k]);
  LESSONS.pl = LESSONS.pl.map((l) => l.map(nb));

  /* ---------------- Badges ---------------- */
  const BADGES = [
    { id: "first_win", icon: "i-check" },
    { id: "perfect", icon: "i-trophy" },
    { id: "exact", icon: "i-target" },
    { id: "streak7", icon: "i-flame" },
    { id: "streak30", icon: "i-calendar" },
    { id: "hard", icon: "i-hard" },
    { id: "reads90", icon: "i-eye" },
    { id: "survivor", icon: "i-heart" },
    { id: "comeback", icon: "i-refresh" },
    { id: "scholar", icon: "i-levels" },
    { id: "blitz", icon: "i-bolt" },
    { id: "grad", icon: "i-academy" },
  ];

  /* ---------------- Tiny utilities ---------------- */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const SVGNS = "http://www.w3.org/2000/svg";

  function svg(name, attrs, parent) {
    const e = document.createElementNS(SVGNS, name);
    if (attrs) for (const k in attrs) e.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(e);
    return e;
  }
  function clampInt(v, min, max) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }
  function fmtPrice(p) {
    return p >= 100 ? p.toFixed(1) : p.toFixed(2);
  }

  /* ---------------- Seeded RNG ---------------- */
  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }
  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeRng(seedStr) {
    return mulberry32(xmur3(seedStr)());
  }
  function gaussian(rand) {
    let u = 0,
      v = 0;
    while (u === 0) u = rand();
    while (v === 0) v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* ---------------- Market model ---------------- */
  function generateSeries(seedStr, total) {
    const N = total || GEN_TOTAL;
    const rand = makeRng(seedStr);
    const candles = [];
    const base = 80 + rand() * 120;
    let price = base;
    const drift = (rand() - 0.5) * 0.0016;
    const vol = 0.012 + rand() * 0.022;
    const phi = rand() * 0.9 - 0.3;
    const reversion = 0.01 + rand() * 0.02;

    let prevRet = 0;
    for (let i = 0; i < N; i++) {
      const open = price;
      const pull = Math.log(base / price) * reversion;
      const noise = gaussian(rand) * vol;
      let ret = drift + phi * prevRet + noise + pull;
      ret = Math.max(-0.12, Math.min(0.12, ret));
      prevRet = ret;

      let close = open * (1 + ret);
      if (close <= 1) close = 1 + rand();

      const span = Math.abs(close - open);
      const high = Math.max(open, close) + span * (0.2 + rand() * 0.9) + open * vol * 0.15 * rand();
      const low = Math.min(open, close) - span * (0.2 + rand() * 0.9) - open * vol * 0.15 * rand();
      const volume = Math.round(40 + 1500 * Math.min(0.06, Math.abs(ret)) + 35 * rand());

      candles.push({ open, close, high, low: Math.max(0.5, low), bull: close >= open, volume });
      price = close;
    }
    return candles;
  }

  /* ---------------- Indicators (textbook formulas) ---------------- */
  function smaArr(vals, n) {
    const out = new Array(vals.length).fill(null);
    let sum = 0;
    for (let i = 0; i < vals.length; i++) {
      sum += vals[i];
      if (i >= n) sum -= vals[i - n];
      if (i >= n - 1) out[i] = sum / n;
    }
    return out;
  }
  function emaArr(vals, n) {
    const out = new Array(vals.length).fill(null);
    if (vals.length < n) return out;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += vals[i];
    let prev = sum / n;
    out[n - 1] = prev;
    const k = 2 / (n + 1);
    for (let i = n; i < vals.length; i++) {
      prev = vals[i] * k + prev * (1 - k);
      out[i] = prev;
    }
    return out;
  }
  function rsiArr(closes, n) {
    const out = new Array(closes.length).fill(null);
    if (closes.length <= n) return out;
    let g = 0,
      l = 0;
    for (let i = 1; i <= n; i++) {
      const d = closes[i] - closes[i - 1];
      if (d >= 0) g += d;
      else l -= d;
    }
    let ag = g / n,
      al = l / n;
    out[n] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    for (let i = n + 1; i < closes.length; i++) {
      const d = closes[i] - closes[i - 1];
      ag = (ag * (n - 1) + Math.max(0, d)) / n;
      al = (al * (n - 1) + Math.max(0, -d)) / n;
      out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    }
    return out;
  }
  function macdCalc(closes, fast, slow, sigN) {
    const ef = emaArr(closes, fast);
    const es = emaArr(closes, slow);
    const line = closes.map((_, i) => (ef[i] != null && es[i] != null ? ef[i] - es[i] : null));
    const signal = new Array(closes.length).fill(null);
    const start = line.findIndex((v) => v != null);
    if (start >= 0 && start + sigN <= closes.length) {
      let sum = 0;
      for (let i = start; i < start + sigN; i++) sum += line[i];
      let prev = sum / sigN;
      signal[start + sigN - 1] = prev;
      const k = 2 / (sigN + 1);
      for (let i = start + sigN; i < closes.length; i++) {
        prev = line[i] * k + prev * (1 - k);
        signal[i] = prev;
      }
    }
    const hist = line.map((v, i) => (v != null && signal[i] != null ? v - signal[i] : null));
    return { line, signal, hist };
  }
  function atrArr(series, n) {
    const out = new Array(series.length).fill(null);
    if (series.length <= n) return out;
    const trs = [series[0].high - series[0].low];
    for (let i = 1; i < series.length; i++) {
      const c = series[i],
        p = series[i - 1];
      trs.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
    }
    let sum = 0;
    for (let i = 1; i <= n; i++) sum += trs[i];
    let prev = sum / n;
    out[n] = prev;
    for (let i = n + 1; i < series.length; i++) {
      prev = (prev * (n - 1) + trs[i]) / n;
      out[i] = prev;
    }
    return out;
  }
  function bollingerArr(closes, n, mult) {
    const up = new Array(closes.length).fill(null);
    const lo = new Array(closes.length).fill(null);
    let sum = 0,
      sumsq = 0;
    for (let i = 0; i < closes.length; i++) {
      sum += closes[i];
      sumsq += closes[i] * closes[i];
      if (i >= n) {
        sum -= closes[i - n];
        sumsq -= closes[i - n] * closes[i - n];
      }
      if (i >= n - 1) {
        const mean = sum / n;
        const sd = Math.sqrt(Math.max(0, sumsq / n - mean * mean));
        up[i] = mean + mult * sd;
        lo[i] = mean - mult * sd;
      }
    }
    return { up, lo };
  }
  function stochArr(series, n, smooth, dN) {
    const raw = new Array(series.length).fill(null);
    for (let i = n - 1; i < series.length; i++) {
      let hi = -Infinity,
        lo = Infinity;
      for (let j = i - n + 1; j <= i; j++) {
        if (series[j].high > hi) hi = series[j].high;
        if (series[j].low < lo) lo = series[j].low;
      }
      raw[i] = hi === lo ? 50 : (100 * (series[i].close - lo)) / (hi - lo);
    }
    const smaOf = (arr, m) => {
      const out = new Array(arr.length).fill(null);
      const q = [];
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] == null) continue;
        q.push(arr[i]);
        if (q.length > m) q.shift();
        if (q.length === m) out[i] = q.reduce((a, b) => a + b, 0) / m;
      }
      return out;
    };
    const k = smaOf(raw, smooth);
    const d = smaOf(k, dN);
    return { k, d };
  }

  function computeIndicators(series) {
    const closes = series.map((c) => c.close);
    const vols = series.map((c) => c.volume);
    return {
      sma20: smaArr(closes, 20),
      ema9: emaArr(closes, 9),
      rsi14: rsiArr(closes, 14),
      macd: macdCalc(closes, 12, 26, 9),
      volAvg10: smaArr(vols, 10),
      atr14: atrArr(series, 14),
      bb: bollingerArr(closes, 20, 2),
      stoch: stochArr(series, 14, 3, 3),
    };
  }

  /* ---------------- Support / resistance ---------------- */
  function findLevels(series, startAbs, endAbs, tol) {
    const piv = [];
    for (let i = startAbs + 2; i <= endAbs - 2; i++) {
      const h = series[i].high,
        l = series[i].low;
      if (h >= series[i - 1].high && h >= series[i - 2].high && h >= series[i + 1].high && h >= series[i + 2].high)
        piv.push(h);
      if (l <= series[i - 1].low && l <= series[i - 2].low && l <= series[i + 1].low && l <= series[i + 2].low)
        piv.push(l);
    }
    piv.sort((a, b) => a - b);
    const clusters = [];
    for (const p of piv) {
      const last = clusters[clusters.length - 1];
      if (last && p - last.sum / last.n <= tol) {
        last.sum += p;
        last.n++;
      } else {
        clusters.push({ sum: p, n: 1 });
      }
    }
    return clusters.map((c) => ({ price: c.sum / c.n, touches: c.n }));
  }

  /* ---------------- Fibonacci ---------------- */
  const FIB_RATIOS = [0.236, 0.382, 0.5, 0.618, 0.786];
  function computeFib(series, startAbs, endAbs, atr) {
    let hi = -Infinity,
      lo = Infinity,
      hiI = startAbs,
      loI = startAbs;
    for (let i = startAbs; i <= endAbs; i++) {
      if (series[i].high > hi) {
        hi = series[i].high;
        hiI = i;
      }
      if (series[i].low < lo) {
        lo = series[i].low;
        loI = i;
      }
    }
    if (!isFinite(hi) || !isFinite(lo) || hi - lo < (atr || 0) * 3) return null;
    const up = loI < hiI;
    return {
      up,
      hi,
      lo,
      levels: FIB_RATIOS.map((r) => ({ r, price: up ? hi - (hi - lo) * r : lo + (hi - lo) * r })),
    };
  }

  /* ---------------- Dates / storage / prefs ---------------- */
  function startOfDay(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function puzzleNumberFor(date) {
    // rounded, not cut: a day with a clock change has 23 or 25 hours, and the number still has to grow by one
    return Math.round((startOfDay(date) - CONFIG.EPOCH) / 86400000) + 1;
  }
  function dateForNumber(n) {
    const d = new Date(CONFIG.EPOCH);
    d.setDate(d.getDate() + (n - 1));
    return d;
  }
  function formatDate(date) {
    try {
      return date.toLocaleDateString(prefs.lang === "pl" ? "pl-PL" : "en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } catch {
      return date.toDateString();
    }
  }

  const Store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        if (raw == null) return fallback;
        return JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, val) {
      try {
        localStorage.setItem(key, JSON.stringify(val));
      } catch {
        /* private mode / quota */
      }
    },
  };

  function defaultStats() {
    return {
      played: 0,
      passes: 0,
      perfect: 0,
      totalCorrect: 0,
      currentStreak: 0,
      maxStreak: 0,
      lastNumber: null,
      dist: [0, 0, 0, 0, 0, 0, 0],
      readsCorrect: 0,
      readsTotal: 0,
      readsByKey: {},
      history: {},
      freezeUsedAt: null,
      exact: 0,
    };
  }
  function normalizeStats(raw) {
    const d = defaultStats();
    if (!raw || typeof raw !== "object") return d;
    d.played = clampInt(raw.played, 0, 1e9);
    d.passes = clampInt(raw.passes, 0, 1e9);
    d.perfect = clampInt(raw.perfect, 0, 1e9);
    d.totalCorrect = clampInt(raw.totalCorrect, 0, 1e12);
    d.exact = clampInt(raw.exact, 0, 1e9);
    d.currentStreak = clampInt(raw.currentStreak, 0, 1e9);
    d.maxStreak = clampInt(raw.maxStreak, 0, 1e9);
    d.lastNumber = raw.lastNumber == null ? null : clampInt(raw.lastNumber, -1e9, 1e9);
    d.freezeUsedAt = raw.freezeUsedAt == null ? null : clampInt(raw.freezeUsedAt, 0, 1e9);
    if (Array.isArray(raw.dist) && raw.dist.length === 7) d.dist = raw.dist.map((x) => clampInt(x, 0, 1e9));
    d.readsCorrect = clampInt(raw.readsCorrect, 0, 1e12);
    d.readsTotal = clampInt(raw.readsTotal, 0, 1e12);
    if (raw.readsByKey && typeof raw.readsByKey === "object") {
      for (const k of ALL_INDS) {
        const e = raw.readsByKey[k];
        if (e && typeof e === "object") {
          d.readsByKey[k] = { c: clampInt(e.c, 0, 1e9), t: clampInt(e.t, 0, 1e9) };
        }
      }
    }
    if (raw.history && typeof raw.history === "object") {
      for (const n in raw.history) {
        const num = clampInt(n, 1, 1e6);
        d.history[num] = clampInt(raw.history[n], 0, CONFIG.ROUNDS);
      }
    }
    return d;
  }

  function defaultSurvival() {
    return { best: { norm: 0, hard: 0, "norm-blitz": 0, "hard-blitz": 0 }, games: 0 };
  }
  function normalizeSurvival(raw) {
    const d = defaultSurvival();
    if (!raw || typeof raw !== "object") return d;
    d.games = clampInt(raw.games, 0, 1e9);
    if (raw.best && typeof raw.best === "object") {
      for (const k in d.best) d.best[k] = clampInt(raw.best[k], 0, 1e6);
    }
    return d;
  }

  function defaultBadgeStore() {
    return { earned: {}, levelsDone: [] };
  }
  function normalizeBadgeStore(raw) {
    const d = defaultBadgeStore();
    if (!raw || typeof raw !== "object") return d;
    if (raw.earned && typeof raw.earned === "object") {
      for (const b of BADGES) if (raw.earned[b.id]) d.earned[b.id] = clampInt(raw.earned[b.id], 0, 1e6);
    }
    if (Array.isArray(raw.levelsDone)) {
      d.levelsDone = raw.levelsDone.map((x) => clampInt(x, 1, LEVELS.length)).filter((v, i, a) => a.indexOf(v) === i);
    }
    return d;
  }

  function defaultPrefs() {
    const nav = (navigator.language || "").toLowerCase();
    return {
      sound: true,
      theme: "dark",
      seenHelp: false,
      seenTour: false,
      pulled: false,
      cb: false,
      lang: nav.startsWith("pl") ? "pl" : "en",
      practiceLevel: 1,
      hard: false,
      blitz: false,
      real: false,
      indOn: { ma: true, vol: true, rsi: true, macd: true, sr: true, bb: true, stoch: true, fib: true },
    };
  }
  function normalizePrefs(raw) {
    const d = defaultPrefs();
    if (!raw || typeof raw !== "object") return d;
    d.sound = raw.sound !== false;
    d.theme = raw.theme === "light" ? "light" : "dark";
    d.seenHelp = raw.seenHelp === true;
    d.seenTour = raw.seenTour === true;
    d.pulled = raw.pulled === true;
    d.cb = raw.cb === true;
    d.lang = raw.lang === "pl" ? "pl" : raw.lang === "en" ? "en" : d.lang;
    d.practiceLevel = clampInt(raw.practiceLevel, 1, LEVELS.length) || 1;
    d.hard = raw.hard === true;
    d.blitz = raw.blitz === true;
    d.real = raw.real === true;
    if (raw.indOn && typeof raw.indOn === "object") {
      for (const k of ALL_INDS) d.indOn[k] = raw.indOn[k] !== false;
    }
    return d;
  }

  /* ---------------- Sound ---------------- */
  const Sound = {
    ctx: null,
    ensure() {
      if (this.ctx) return this.ctx;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
      return this.ctx;
    },
    // one soft note that slides from f1 to f2
    tone(f1, f2, dur, vol, delay, type) {
      const at = this.ctx.currentTime + (delay || 0),
        o = this.ctx.createOscillator(),
        g = this.ctx.createGain();
      o.type = type || "sine";
      o.connect(g);
      g.connect(this.ctx.destination);
      o.frequency.setValueAtTime(f1, at);
      o.frequency.exponentialRampToValueAtTime(f2, at + dur);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.02, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.start(at);
      o.stop(at + dur + 0.02);
    },
    // n: hits in a row for "good", the place between the low (-1) and the high (1) for "live"
    play(kind, n) {
      if (!prefs.sound) return;
      const ctx = this.ensure();
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      if (kind === "good") {
        const up = Math.pow(2, [0, 2, 4, 5, 7, 9, 11, 12][clampInt(n - 1, 0, 7)] / 12); // up the major scale
        this.tone(523.25 * up, 783.99 * up, 0.18, 0.12);
      } else if (kind === "exact") [659.25, 880, 1318.51].forEach((f, i) => this.tone(f, f, 0.2, 0.1, i * 0.08));
      else if (kind === "live") this.tone(440 * Math.pow(2, n * 0.75), 430 * Math.pow(2, n * 0.75), 0.04, 0.03, 0, "triangle");
      else if (kind === "bad") this.tone(311.13, 196, 0.22, 0.12);
      else if (kind === "tick") this.tone(880, 870, 0.05, 0.12);
      else this.tone(659.25, 987.77, 0.3, 0.12);
    },
  };

  /* ---------------- State ---------------- */
  let prefs = normalizePrefs(Store.get(KEYS.prefs, null));
  // Language handed over by gamestheory.org (?lang=pl|en): use it, remember it, drop it from the address bar.
  try {
    const u = new URL(location.href);
    if (u.searchParams.has("lang")) {
      const l = u.searchParams.get("lang");
      u.searchParams.delete("lang");
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
      if (l === "pl" || l === "en") { prefs.lang = l; Store.set(KEYS.prefs, prefs); }
    }
  } catch { /* ignore */ }
  let stats = {
    normal: normalizeStats(Store.get(KEYS.stats, null)),
    hard: normalizeStats(Store.get(KEYS.statsHard, null)),
  };
  let survival = normalizeSurvival(Store.get(KEYS.survival, null));
  let badgeStore = normalizeBadgeStore(Store.get(KEYS.badges, null));
  let academy = (function () {
    const raw = Store.get(KEYS.academy, null);
    const d = { done: [] };
    if (raw && Array.isArray(raw.done)) {
      d.done = raw.done.filter((id) => MISSIONS.some((m) => m.id === id));
    }
    return d;
  })();
  let academyListOpen = false;

  let game = null;
  let lastAnalysis = null;
  let reviewIndex = null; // post-game replay scrubber position (null = full final chart)
  let hardReads = {};
  let practiceCounter = 0;
  let survivalCounter = 0;
  let busy = false;
  let countdownTimer = null;
  let statsView = "normal";
  let previewURL = null;
  let blitzTimer = { id: null, end: 0 };
  let newBadgesQueue = [];

  function t(key, vars) {
    const pack = STR[prefs.lang] || STR.en;
    let s = pack[key] != null ? pack[key] : STR.en[key] != null ? STR.en[key] : key;
    if (vars) for (const k in vars) s = s.split("{" + k + "}").join(String(vars[k]));
    return s;
  }
  function bucketStats() {
    return game && game.hard ? stats.hard : stats.normal;
  }
  function saveStats() {
    Store.set(KEYS.stats, stats.normal);
    Store.set(KEYS.statsHard, stats.hard);
  }
  function surFlavor() {
    return (prefs.hard ? "hard" : "norm") + (prefs.blitz ? "-blitz" : "");
  }

  /* ---------------- Page elements ---------------- */
  const byId = (id) => document.getElementById(id);
  const dom = {
    stage: byId("stage"),
    chartWrap: byId("chart-wrap"),
    chart: byId("chart"),
    hud: $(".hud"),
    ohlc: byId("ohlc"),
    ovl: byId("ovl"),
    grip: byId("grip"),
    modeWord: byId("mode-word"),
    number: byId("puzzle-number"),
    marks: byId("mode-marks"),
    date: byId("puzzle-date"),
    streak: byId("streak-chip"),
    streakTxt: byId("streak-txt"),
    back: byId("mb-back"),
    btnNewChart: byId("btn-newchart"),
    ask: byId("ask"),
    roundLbl: byId("round-lbl"),
    hitsLbl: byId("hits-lbl"),
    progress: byId("progress"),
    question: byId("question"),
    feedback: byId("feedback"),
    controls: byId("controls"),
    bull: byId("btn-bull"),
    bear: byId("btn-bear"),
    after: byId("after"),
    btnResult: byId("btn-result"),
    btnAfter: byId("btn-after"),
    live: byId("aria-live"),
    tabDaily: byId("tab-daily"),
    tabPractice: byId("tab-practice"),
    tabSurvival: byId("tab-survival"),
    tabAcademy: byId("tab-academy"),
    levelbox: byId("levelbox"),
    levelbar: byId("levelbar"),
    indbox: byId("indbox"),
    indbar: byId("indbar"),
    btnHard: byId("btn-hard"),
    btnBlitz: byId("btn-blitz"),
    blitzDesc: byId("blitz-desc"),
    btnReal: byId("btn-real"),
    btnCb: byId("btn-cb"),
    academyList: byId("academy-list"),
    brief: byId("mission-brief"),
    timer: byId("blitz-timer"),
    timerFill: byId("bt-fill"),
    timerSecs: byId("bt-secs"),
    reads: byId("reads"),
    readsList: byId("reads-list"),
    analysis: byId("analysis"),
    anTitle: byId("analysis-title"),
    anHeadline: byId("analysis-headline"),
    anSum: byId("analysis-sum"),
    anLead: byId("analysis-lead"),
    anList: byId("analysis-list"),
    anMore: byId("analysis-more"),
    anMoreLbl: byId("analysis-more-lbl"),
    anFlat: byId("analysis-flat"),
    help: byId("modal-help"),
    helpBody: byId("help-body"),
    stats: byId("modal-stats"),
    result: byId("modal-result"),
    resultTitle: byId("result-title"),
    resultHeadline: byId("result-headline"),
    resultScore: byId("result-score"),
    resultOf: byId("result-of"),
    resultGrid: byId("result-grid"),
    resultMini: byId("result-mini"),
    realReveal: byId("real-reveal"),
    newBadges: byId("new-badges"),
    equity: byId("equity"),
    equityCap: byId("equity-cap"),
    equitySvg: byId("equity-svg"),
    btnPracticeRes: byId("btn-practice"),
    lesson: byId("lesson"),
    lessonName: byId("lesson-name"),
    lessonBody: byId("lesson-body"),
    sharePreview: byId("share-preview"),
    countdown: byId("countdown"),
    review: byId("review"),
    reviewSlider: byId("review-slider"),
    reviewLabel: byId("review-label"),
    reviewPrev: byId("review-prev"),
    reviewNext: byId("review-next"),
    tour: byId("tour"),
    tourSpot: byId("tour-spot"),
    tourBox: byId("tour-box"),
    tourText: byId("tour-text"),
    tourNext: byId("tour-next"),
    tourCount: byId("tour-count"),
  };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // a drawing from the icon set in index.html
  function icon(id, cls) {
    const s = svg("svg", { class: cls || "ic", "aria-hidden": "true", focusable: "false" });
    svg("use", { href: "#" + id }, s);
    return s;
  }
  const dirIcon = (dir) => icon(dir > 0 ? "d-up" : dir < 0 ? "d-down" : "d-flat", "dir");
  const dirWord = (dir) => t(dir > 0 ? "read_up" : dir < 0 ? "read_down" : "read_flat");

  // decimal comma in Polish
  const loc = (s) => (prefs.lang === "pl" ? String(s).replace(".", ",") : String(s));
  const signed = (v, d) => (v < 0 ? "\u2212" : "+") + loc(Math.abs(v).toFixed(d));

  function announce(msg) {
    dom.live.textContent = "";
    window.requestAnimationFrame(() => (dom.live.textContent = msg));
  }

  /* ---------------- Indicator visibility ---------------- */
  function activeIndSet() {
    if (game && game.mode === "academy") return new Set(game.mission.inds);
    if (!game || game.mode !== "practice") return new Set(ALL_INDS);
    return new Set(LEVELS[prefs.practiceLevel - 1].inds);
  }
  function hardActive() {
    return prefs.hard && game && game.mode !== "academy";
  }
  function displayedInds() {
    const act = activeIndSet();
    // Daily is the canonical shared puzzle and Academy missions teach a fixed
    // toolset, both must show every relevant indicator regardless of the chip
    // toggles (which are a personal practice/survival convenience only).
    if (game && (game.mode === "academy" || game.mode === "daily")) return act;
    return new Set(ALL_INDS.filter((k) => act.has(k) && prefs.indOn[k]));
  }
  function readKeys() {
    return ALL_INDS.filter((k) => displayedInds().has(k));
  }

  /* ---------------- Geometry / view window ---------------- */
  // post-game replay: when set (0..ROUNDS-1) the fixed-window modes redraw
  // the chart up to that prediction round so you can study what you saw.
  function reviewing() {
    return game.finished && reviewIndex != null && reviewIndex < CONFIG.ROUNDS && !reviewSurvivalBlocked();
  }
  function reviewSurvivalBlocked() {
    return game.mode === "survival";
  }
  function effectiveRound() {
    // while a candle trades its result is already stored, but the chart does not show it yet
    return reviewing() ? reviewIndex : live ? game.round - 1 : game.round;
  }
  function revealedTotal() {
    return CONFIG.HISTORY + effectiveRound();
  }
  function lastRevealedAbs() {
    return VIS_START + revealedTotal() - 1;
  }
  // The chart always shows VISIBLE slots; in survival the window slides.
  function viewWin() {
    const revealed = revealedTotal();
    if (game.mode === "survival") {
      const nShow = Math.min(game.finished ? VISIBLE : VISIBLE - 1, revealed);
      const winStart = VIS_START + revealed - nShow;
      const divSlot = CONFIG.HISTORY - (revealed - nShow);
      return {
        winStart,
        nShow,
        divSlot: divSlot >= 0 && divSlot <= nShow ? divSlot : null,
        placeholder: !game.finished,
      };
    }
    const rev = reviewing();
    const nShow = rev ? revealed : game.finished ? VISIBLE : Math.min(VISIBLE, revealed);
    return {
      winStart: VIS_START,
      nShow,
      divSlot: CONFIG.HISTORY,
      placeholder: rev ? true : !game.finished && nShow < VISIBLE,
    };
  }
  /* ---------------- The chart ---------------- */
  // One drawing for all panes on a common time axis: price with volume, RSI, MACD, Stochastic.
  let view = null; // geometry of the last drawing: the crosshair, your candle and the tour use it
  let closing = null; // the round that closes in the next drawing: { ok, exact }, for the effects

  function text(parent, cls, x, y, str, anchor) {
    const e = svg("text", { class: cls, x, y }, parent);
    if (anchor) e.setAttribute("text-anchor", anchor);
    e.textContent = str;
    return e;
  }
  const pathOf = (pts) => "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L");
  // 1, 2, 2.5 or 5 times a power of ten
  function niceStep(span, count) {
    const raw = span / Math.max(1, count),
      p = Math.pow(10, Math.floor(Math.log10(raw))),
      m = raw / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  // the two nearest levels on each side of the price
  function nearLevels(w, i) {
    const close = game.series[i].close;
    const all = findLevels(game.series, w.winStart, i, (game.ind.atr14[i] || close * 0.02) * 0.8);
    return {
      res: all.filter((L) => L.price > close).sort((a, b) => a.price - b.price).slice(0, 2),
      sup: all.filter((L) => L.price <= close).sort((a, b) => b.price - a.price).slice(0, 2),
    };
  }

  // glide: start where the previous drawing was, so a change of the scale is a movement and not a jump
  function renderCharts(glide) {
    if (!game || academyListOpen) return;
    const W = dom.chartWrap.clientWidth,
      H = dom.chartWrap.clientHeight;
    if (W < 60 || H < 60) return;
    const c = dom.chart,
      old = glide === true ? view : null,
      fx = closing,
      ind = game.ind,
      shown = displayedInds(),
      w = viewWin(),
      iLast = lastRevealedAbs(),
      last = game.series[iLast],
      atr = ind.atr14[iLast] || last.close * 0.02,
      sm = W < 640;
    closing = null;
    renderLegend(shown, sm);
    c.textContent = "";
    c.setAttribute("viewBox", `0 0 ${W} ${H}`);
    c.classList.toggle("chart--sm", sm);

    /* rows, from the top: names, price, volume, oscillators, time axis */
    const osc = ["rsi", "macd", "stoch"].filter((k) => shown.has(k));
    const plotL = shown.has("fib") ? (sm ? 33 : 44) : sm ? 8 : 16,
      plotR = W - (sm ? 47 : 60),
      slotW = (plotR - plotL) / VISIBLE,
      axisY = H - (sm ? 22 : 28),
      oscH = Math.round(Math.min(sm ? 62 : 104, Math.max(48, axisY * (sm ? 0.118 : 0.13)))),
      priceB = axisY - osc.length * oscH,
      volH = shown.has("vol") ? Math.round(Math.max(26, priceB * (sm ? 0.115 : 0.13))) : 0,
      names = dom.hud.offsetTop + dom.hud.offsetHeight,
      top = names + (sm ? 21 : 26),
      bottom = priceB - (volH ? volH + (sm ? 9 : 13) : 12);
    const xOf = (v) => Math.round(plotL + slotW * (v + 0.5));
    const at = (v) => w.winStart + v;

    let min = Infinity,
      max = -Infinity;
    for (let v = 0; v < w.nShow; v++) {
      const k = game.series[at(v)];
      min = Math.min(min, k.low);
      max = Math.max(max, k.high);
      if (shown.has("bb") && ind.bb.up[at(v)] != null) {
        min = Math.min(min, ind.bb.lo[at(v)]);
        max = Math.max(max, ind.bb.up[at(v)]);
      }
    }
    const room = (max - min || max * 0.02 || 1) * 0.05;
    min -= room;
    max += room;
    // the next candle may go either way, so there is always room for it (and for the one you drew last)
    const drawn = game.finished || live ? -1 : effectiveRound() - 1,
      kept = drawn >= 0 && game.targets[drawn] != null ? game.targets[drawn] : last.close;
    if (w.placeholder) {
      min = Math.min(min, last.close - atr * CONFIG.REACH, kept - room);
      max = Math.max(max, last.close + atr * CONFIG.REACH, kept + room);
    }
    if (live && live.wide) {
      min = Math.min(min, live.k.low - room);
      max = Math.max(max, live.k.high + room);
    }
    const yOf = (p) => top + (1 - (p - min) / (max - min)) * (bottom - top),
      pOf = (y) => min + (1 - (y - top) / (bottom - top)) * (max - min);
    const inside = (p) => p >= min && p <= max;
    const hLine = (g, cls, y, x1, x2) =>
      svg("line", { class: cls, x1: x1 == null ? plotL : x1, x2: x2 == null ? plotR : x2, y1: Math.round(y) + 0.5, y2: Math.round(y) + 0.5 }, g);
    const line = (g, cls, pts) => pts.length > 1 && svg("path", { class: "c-ln " + cls, d: pathOf(pts) }, g);
    const points = (arr, y) => {
      const out = [];
      for (let v = 0; v < w.nShow; v++) if (arr[at(v)] != null) out.push([xOf(v), y(arr[at(v)])]);
      return out;
    };
    const layer = (k) => svg("g", { class: "ov", "data-k": k }, c);

    /* background: grid, the part with your calls */
    const back = svg("g", null, c),
      grid = svg("g", null, c), // the round prices, they move with the scale
      cols = svg("g", null, c); // tinted candles (highlight of a streak)
    if (w.divSlot != null) {
      const x = Math.round(plotL + slotW * w.divSlot);
      svg("rect", { class: "c-future", x, y: names + 3, width: plotR - x, height: axisY - names - 3 }, back);
      svg("line", { class: "c-live", x1: x + 0.5, x2: x + 0.5, y1: names + 3, y2: axisY }, back);
      text(back, "c-live-lbl halo", x + (sm ? 5 : 8), names + (sm ? 14 : 18), t("ch_live"));
    }
    svg("line", { class: "c-sep", x1: plotR + 0.5, x2: plotR + 0.5, y1: 0, y2: axisY }, back);

    /* price axis: levels next to the last price first, then the round numbers that still fit */
    const yLast = yOf(last.close),
      taken = [yLast],
      marks = [], // the numbers on the price axis: one gives way when the moving price passes over it
      prices = svg("g", null, c);
    const free = (y, gap) => taken.every((q) => Math.abs(q - y) >= gap);
    const levels = shown.has("sr") ? nearLevels(w, iLast) : null;
    if (levels) {
      const g = layer("sr");
      for (const side of ["res", "sup"]) {
        let y = yLast;
        for (const L of levels[side]) {
          if (!inside(L.price)) continue;
          hLine(g, `sr-ln ${side}${L.touches < 2 ? " weak" : ""}`, yOf(L.price));
          y = side === "res" ? Math.min(y - 16, yOf(L.price)) : Math.max(y + 16, yOf(L.price));
          marks.push([y, text(g, "sr-lbl " + side, plotR + 8, y + 4, loc(fmtPrice(L.price)))]);
          taken.push(y);
        }
      }
    }
    const step = niceStep(max - min, Math.max(2, (bottom - top) / 54)),
      dec = step >= 1 && step % 1 === 0 ? 0 : step >= 0.1 ? 1 : 2;
    for (let p = Math.ceil(min / step) * step; p <= max; p += step) {
      const y = yOf(p);
      hLine(grid, "c-grid", y);
      if (free(y, 14)) marks.push([y, text(prices, "c-tick", plotR + 8, y + 4, loc(p.toFixed(dec)))]);
    }

    /* overlays on the price */
    if (shown.has("bb")) {
      const g = layer("bb"),
        up = points(ind.bb.up, yOf),
        lo = points(ind.bb.lo, yOf);
      if (up.length > 1) svg("path", { class: "bb-fill", d: pathOf(up.concat(lo.slice().reverse())) + "Z" }, g);
      line(g, "ln-bb", up);
      line(g, "ln-bb", lo);
    }
    const fib = shown.has("fib") ? computeFib(game.series, w.winStart, iLast, ind.atr14[iLast]) : null;
    if (fib) {
      const g = layer("fib");
      let prev = -99;
      for (const L of fib.levels.slice().sort((a, b) => b.price - a.price)) {
        if (!inside(L.price)) continue;
        const y = yOf(L.price);
        hLine(g, "fib-ln", y);
        if (y - prev < 11) continue;
        text(g, "fib-lbl", plotL - 5, y + 3.5, loc(L.r), "end");
        prev = y;
      }
    }
    let volTxt = null;
    if (volH) {
      const g = layer("vol"),
        base = priceB - 1;
      let vMax = 1;
      for (let v = 0; v < w.nShow; v++) vMax = Math.max(vMax, game.series[at(v)].volume);
      const bw = Math.max(3, Math.round(slotW * 0.64));
      for (let v = 0; v < w.nShow; v++) {
        const k = game.series[at(v)],
          h = Math.max(1, Math.round((k.volume / vMax) * volH));
        svg("rect", { class: "vol " + (k.bull ? "bull" : "bear"), x: xOf(v) - Math.floor(bw / 2), y: base - h, width: bw, height: h }, g);
      }
      const avg = points(ind.volAvg10, (a) => base - (a / vMax) * volH);
      if (avg.length > 1) svg("path", { class: "vol-avg", d: pathOf(avg) }, g);
      const lb = text(g, "halo", 8, priceB - volH + 6, "");
      svg("tspan", { class: "c-name" }, lb).textContent = t("ch_vol");
      volTxt = svg("tspan", { class: "c-val", dx: 7 }, lb);
    }
    if (shown.has("ma")) {
      const g = layer("ma");
      line(g, "ln-sma", points(ind.sma20, yOf));
      line(g, "ln-ema", points(ind.ema9, yOf));
    }

    /* candles: whole pixels, the wick exactly in the middle of the body */
    const wick = slotW >= 24 ? 2 : 1;
    let body = Math.max(3, Math.min(25, Math.floor(slotW * 0.64)));
    if ((body & 1) !== (wick & 1)) body -= 1;
    const candles = svg("g", null, c);
    for (let v = 0; v < w.nShow; v++) {
      const k = game.series[at(v)],
        x = xOf(v),
        missed = fx && !fx.ok && v === w.nShow - 1;
      const g = svg("g", { class: "candle " + (k.bull ? "bull" : "bear") + (missed ? " is-miss" : "") }, candles);
      const yH = Math.round(yOf(k.high)),
        yL = Math.round(yOf(k.low)),
        yT = Math.round(yOf(Math.max(k.open, k.close))),
        yB = Math.round(yOf(Math.min(k.open, k.close)));
      svg("rect", { class: "wick", x: x - (wick >> 1), y: yH, width: wick, height: Math.max(1, yL - yH) }, g);
      svg("rect", { class: "body", x: x - (body >> 1), y: yT, width: body, height: Math.max(wick, yB - yT), rx: slotW > 14 ? 1.5 : 0.5 }, g);
    }

    /* the last price, and the place of the candle nobody knows yet (see drawNext) */
    hLine(prices, "last-ln " + (last.bull ? "bull" : "bear"), yLast, xOf(w.nShow - 1) + (body >> 1) + 3, plotR);
    const calls = svg("g", null, c),
      next = svg("g", null, c);
    let ghost = null;
    if (w.placeholder) {
      const gw = Math.max(sm ? 13 : 17, body + 2),
        half = Math.max(15, Math.min(yLast - yOf(last.close + atr * 0.8), 46));
      ghost = { cx: xOf(w.nShow), x: xOf(w.nShow) - gw / 2, y: yLast - half, w: gw, h: 2 * half };
    }

    /* oscillators */
    const panes = {},
      vals = { vol: volTxt };
    osc.forEach((key, n) => {
      const y0 = priceB + n * oscH,
        g = layer(key);
      hLine(back, "c-sep", y0, 0, W);
      const cap = sm ? 15 : 21; // room for the name, so the lines never cross it
      let y;
      if (key === "macd") {
        const { line: ml, signal, hist } = ind.macd;
        let m = 0;
        for (let v = 0; v < w.nShow; v++) for (const a of [ml, signal, hist]) if (a[at(v)] != null) m = Math.max(m, Math.abs(a[at(v)]));
        m = m || 1;
        const half = (oscH - cap - 5) / 2,
          mid = Math.round(y0 + cap + half);
        y = (a) => mid - (a / m) * half;
        hLine(g, "zone-ln", mid);
        text(g, "c-tick", plotR + 8, mid + 4, "0");
        const bw = Math.max(3, Math.round(slotW * 0.5));
        for (let v = 0; v < w.nShow; v++) {
          const a = hist[at(v)],
            p = hist[at(v) - 1];
          if (a == null) continue;
          const h = Math.max(1, Math.round((Math.abs(a) / m) * half));
          // paler when the momentum is running out
          const fade = p != null && Math.sign(p) === Math.sign(a) && Math.abs(a) < Math.abs(p);
          svg("rect", { class: "hist " + (a >= 0 ? "bull" : "bear") + (fade ? " is-fade" : ""), x: xOf(v) - (bw >> 1), y: a >= 0 ? mid - h : mid, width: bw, height: h }, g);
        }
        line(g, "ln-sma", points(signal, y));
        line(g, "ln-ema", points(ml, y));
      } else {
        const hi = key === "rsi" ? 70 : 80,
          lo = 100 - hi,
          main = points(key === "rsi" ? ind.rsi14 : ind.stoch.k, (y = (a) => y0 + cap + (1 - a / 100) * (oscH - cap - 5)));
        svg("rect", { class: "zone", x: plotL, y: y(hi), width: plotR - plotL, height: y(lo) - y(hi) }, g);
        for (const lim of [hi, lo]) {
          hLine(g, "zone-ln", y(lim));
          text(g, "c-tick", plotR + 8, y(lim) + 4, lim);
        }
        // the part of the line beyond a limit is filled
        if (main.length > 1)
          for (const lim of [hi, lo]) {
            const id = `cp-${key}-${lim}`,
              cp = svg("clipPath", { id }, g);
            svg("rect", { x: 0, y: lim === hi ? y0 : y(lo), width: W, height: lim === hi ? y(hi) - y0 : y0 + oscH - y(lo) }, cp);
            svg("path", { class: lim === hi ? "ext-hi" : "ext-lo", "clip-path": `url(#${id})`, d: pathOf(main.concat([[main[main.length - 1][0], y(lim)], [main[0][0], y(lim)]])) + "Z" }, g);
          }
        if (key === "stoch") line(g, "ln-sma", points(ind.stoch.d, y));
        line(g, "ln-ema", main);
      }
      const lb = text(g, "halo", 8, y0 + (sm ? 12 : 16), "");
      svg("tspan", { class: "c-name" }, lb).textContent = key === "rsi" ? "RSI 14" : key === "macd" ? (sm ? "MACD" : "MACD 12, 26, 9") : sm ? "Stochastic" : "Stochastic 14, 3, 3";
      vals[key] = svg("tspan", { class: "c-val", dx: 7 }, lb);
      panes[key] = { y0, y };
    });

    /* time axis: candles before your first call, then the rounds */
    hLine(back, "c-sep", axisY, 0, W);
    const axis = svg("g", null, c),
      mid = axisY + (H - axisY) / 2,
      first = VIS_START + CONFIG.HISTORY,
      lastRound = game.mode === "survival" ? CONFIG.SUR_MAX : CONFIG.ROUNDS;
    for (let v = 0; v < VISIBLE; v++) {
      const r = at(v) - first,
        x = xOf(v);
      if (r < 0) {
        if (r % 5 === 0 && (!sm || r % 10 === 0)) text(axis, "c-tick", x, mid + 4, "\u2212" + -r, "middle");
        continue;
      }
      if (r >= lastRound || (game.finished && r >= game.results.length)) break;
      const done = r < effectiveRound(),
        ok = game.results[r],
        exact = done && exactAt(r),
        now = !done && r === effectiveRound(),
        cls = "rd" + (done ? (exact ? " exact" : ok ? " ok" : " no") : now ? " now" : "");
      if (slotW < 17) {
        svg("circle", { class: cls, cx: x, cy: mid, r: 3.6 }, axis);
        continue;
      }
      svg("rect", { class: cls, x: x - 9, y: mid - 9, width: 18, height: 18, rx: 5 }, axis);
      if (exact) for (const q of [4.6, 1]) svg("circle", { class: "rd-ic", cx: x, cy: mid, r: q }, axis);
      else if (done) svg("path", { class: "rd-ic", d: ok ? `M${x - 3.6} ${mid + 0.4}l2.6 2.6 4.6-5.2` : `M${x - 3} ${mid - 3}l6 6M${x + 3} ${mid - 3}l-6 6` }, axis);
      else text(axis, "rd-n" + (now ? " now" : ""), x, mid + 4, r + 1, "middle");
    }

    view = { W, H, sm, w, shown, plotL, plotR, slotW, xOf, yOf, pOf, names, top, bottom, axisY, min, max, panes, oscH, vals, ghost, cols, last, atr, body, wick, marks, calls, next, cross: svg("g", null, c) };
    drawCalls(drawn, fx);
    drawNext();
    placeGrip();
    showValues(w.nShow - 1);
    applyFocus();
    if (old && !calm.matches) {
      const wide = [grid, prices].concat([...c.querySelectorAll('[data-k="sr"], [data-k="fib"]')]),
        tall = [candles, calls, next].concat([...c.querySelectorAll('[data-k="ma"], [data-k="bb"]')]),
        flat = osc.concat("vol").map((k) => c.querySelector(`[data-k="${k}"]`)).filter(Boolean);
      glideFrom(old, wide, tall, flat);
    }
    c.setAttribute(
      "aria-label",
      game.finished ? t("lb_chart_end", { s: score() }) : t(last.bull ? "lb_chart_green" : "lb_chart_red", { r: game.round + 1 })
    );
  }

  // the new drawing starts from the place of the old one: the scale follows the price, in survival the chart moves on
  function glideFrom(old, wide, tall, flat) {
    if (old.W !== view.W || old.H !== view.H || old.top !== view.top || old.bottom !== view.bottom) return;
    const h = view.bottom - view.top,
      k = (view.max - view.min) / (old.max - old.min),
      dy = view.bottom * (1 - k) - (h * (view.min - old.min)) / (old.max - old.min),
      dx = view.w.winStart === old.w.winStart + 1 ? view.slotW : 0;
    if (!dx && Math.abs(k - 1) < 0.001 && Math.abs(dy) < 0.5) return;
    const from = (g, x, a, y) => g.animate([{ transform: `matrix(1, 0, 0, ${a}, ${x}, ${y})` }, { transform: "matrix(1, 0, 0, 1, 0, 0)" }], { duration: 300, easing: "cubic-bezier(.3, .7, .2, 1)" });
    for (const g of wide) from(g, 0, k, dy);
    for (const g of tall) from(g, dx, k, dy);
    if (dx) for (const g of flat) from(g, dx, 1, 0);
  }

  /* names of the overlays above the chart: each one can be highlighted */
  function renderLegend(shown, sm) {
    const keys = ["ma", "bb", "fib", "sr"].filter((k) => shown.has(k));
    const sig = [prefs.lang, sm ? "s" : "w"].concat(keys).join(" ");
    dom.hud.classList.toggle("hud--sm", sm);
    if (dom.ovl.dataset.sig === sig) return;
    dom.ovl.dataset.sig = sig;
    dom.ovl.textContent = "";
    for (const k of keys) {
      const b = el("button");
      b.type = "button";
      b.dataset.k = k;
      b.title = t("ch_focus");
      const add = (cls, name, val) => {
        b.appendChild(el("i", cls));
        b.appendChild(el("span", "", name));
        if (val && !sm) b.appendChild(el("b")).dataset.v = val;
      };
      if (k === "ma") {
        add("k-ema", "EMA 9", "ema");
        add("k-sma", "SMA 20", "sma");
      } else if (k === "bb") add("k-bb", "Bollinger");
      else if (k === "fib") add("k-fib is-dash", "Fibonacci");
      else if (sm) add("k-sr is-dash", "S/R");
      else {
        add("k-res is-dash", t("ch_res"));
        add("k-sup is-dash", t("ch_sup"));
      }
      dom.ovl.appendChild(b);
    }
  }

  /* numbers of one candle: the last one, or the one under the pointer */
  function showValues(v) {
    const i = view.w.winStart + v,
      k = game.series[i],
      ind = game.ind;
    const put = (n, txt, cls) => {
      if (!n) return;
      n.textContent = txt;
      n.setAttribute("class", "c-val" + (cls ? " " + cls : ""));
    };
    dom.ohlc.className = "ohlc " + (k.bull ? "bull" : "bear");
    dom.ohlc.textContent = "";
    for (const [name, val] of [
      [t("ch_open"), loc(fmtPrice(k.open))],
      [t("ch_high"), loc(fmtPrice(k.high))],
      [t("ch_low"), loc(fmtPrice(k.low))],
      [t("ch_close"), loc(fmtPrice(k.close))],
      ["", signed((k.close / k.open - 1) * 100, 1) + "%"],
    ])
      dom.ohlc.appendChild(el("span", "", name)).appendChild(el("b", "", val));
    for (const b of dom.ovl.querySelectorAll("[data-v]")) {
      const a = (b.dataset.v === "ema" ? ind.ema9 : ind.sma20)[i];
      b.textContent = a == null ? "" : loc(fmtPrice(a));
    }
    put(view.vals.vol, String(k.volume));
    const r = ind.rsi14[i];
    put(view.vals.rsi, r == null ? "" : Math.round(r), r >= 70 ? "down" : r <= 30 ? "up" : "");
    const h = ind.macd.hist[i],
      hp = ind.macd.hist[i - 1];
    put(view.vals.macd, h == null ? "" : signed(h, 2) + (hp == null ? "" : h >= hp ? " \u2191" : " \u2193"), h >= 0 ? "up" : "down");
    const s = ind.stoch.k[i],
      d = ind.stoch.d[i];
    put(view.vals.stoch, s == null ? "" : `%K ${Math.round(s)}` + (d == null || view.sm ? "" : `  %D ${Math.round(d)}`), s >= 80 ? "down" : s <= 20 ? "up" : "");
  }

  /* ---------------- The next candle ---------------- */
  // One place on the chart with three states: it waits for your call, you hold it, it trades live.
  const block = (g, cls, x, w, y1, y2, rx) => svg("rect", { class: cls, x: x - w / 2, y: Math.min(y1, y2), width: w, height: Math.max(1.5, Math.abs(y2 - y1)), rx: rx || 0 }, g);
  const percentTo = (p) => signed((p / view.last.close - 1) * 100, 1) + "%";
  function arrow(g, x, y, dir) {
    svg("path", { class: "c-dir " + (dir > 0 ? "up" : "down"), d: dir > 0 ? `M${x - 5} ${y + 3.5}h10l-5-7z` : `M${x - 5} ${y - 3.5}h10l-5 7z` }, g);
  }
  function priceTag(g, p, cls) {
    const y = view.yOf(p);
    for (const [at, mark] of view.marks) mark.style.visibility = Math.abs(at - y) < 13 ? "hidden" : "";
    svg("rect", { class: "tag " + cls, x: view.plotR + 2, y: y - 9, width: view.W - view.plotR - 5, height: 18, rx: 4 }, g);
    text(g, "tag-txt", view.plotR + 8, y + 4, loc(fmtPrice(p)));
  }
  // a short label next to the candle, never outside the chart
  function pill(g, cls, x, y, str) {
    const box = svg("g", { class: "pill " + cls }, g),
      t0 = text(box, "", 0, 0, str, "middle"),
      w = Math.ceil(t0.getComputedTextLength()) + 16,
      cx = Math.max(view.plotL + w / 2, Math.min(view.plotR - 3 - w / 2, x)),
      cy = Math.max(view.names + 14, y);
    box.insertBefore(svg("rect", { x: cx - w / 2, y: cy - 10, width: w, height: 20, rx: 10 }), t0);
    t0.setAttribute("x", cx);
    t0.setAttribute("y", cy + 4);
  }
  // the candle you drew: an outline from the last price to yours
  function drawMine(g, x, from, to) {
    const w = view.body + (view.sm ? 5 : 11),
      d = w / 2 + (view.sm ? 1.5 : 4),
      y = view.yOf(to),
      m = svg("g", { class: "mine " + (to > from ? "up" : "down") }, g);
    block(m, "mine-box", x, w, view.yOf(from), y, 3);
    svg("line", { class: "mine-end", x1: x - d, x2: x + d, y1: y, y2: y }, m);
  }

  // your prices on the closed candles: the whole outline on the newest one, short marks on the others
  function drawCalls(newest, fx) {
    const g = view.calls,
      w = view.w,
      first = VIS_START + CONFIG.HISTORY;
    for (let r = Math.max(0, w.winStart - first); r < effectiveRound(); r++) {
      const v = first + r - w.winStart,
        x = view.xOf(v),
        k = game.series[first + r],
        to = game.targets[r];
      if (r === newest && to != null) drawMine(g, x, game.series[first + r - 1].close, to);
      else if (to != null && to > view.min && to < view.max) {
        const y = view.yOf(to),
          d = view.body / 2 + 3;
        svg("line", { class: "mine-mark" + (exactAt(r) ? " exact" : ""), x1: x - d, x2: x + d, y1: y, y2: y }, g);
      }
      if (r !== effectiveRound() - 1 || !fx) continue;
      if (fx.ok) svg("circle", { class: "fx-ring" + (fx.exact ? " exact" : ""), cx: x, cy: view.yOf(k.close), r: fx.exact ? 34 : 22 }, g);
      if (to != null) {
        const off = Math.abs(to / k.close - 1) * 100;
        pill(g, "pill--gap" + (fx.exact ? " exact" : ""), x, Math.min(view.yOf(to), view.yOf(k.high)) - 17, fx.exact ? t("ch_exact") : t("ch_gap", { d: loc(off.toFixed(1)) }));
      }
    }
  }

  function drawNext() {
    const g = view.next,
      n = view.ghost,
      last = view.last,
      hold = pull && pull.dir ? pull : demo && demo.dir ? demo : null;
    g.textContent = "";
    if (!n || (!live && !hold)) priceTag(g, last.close, last.bull ? "bull" : "bear");
    if (!n) return;
    const x = n.cx,
      y0 = view.yOf(last.close);

    if (live) {
      const { k, price, hi, lo, dir, to } = live,
        cls = price >= k.open ? "bull" : "bear",
        y = view.yOf(price);
      if (to != null) drawMine(g, x, last.close, to);
      else if (dir) arrow(g, x, dir > 0 ? n.y - 9 : n.y + n.h + 9, dir);
      const cd = svg("g", { class: "candle " + cls }, g);
      block(cd, "wick", x, view.wick, view.yOf(hi), view.yOf(lo));
      block(cd, "body", x, view.body, view.yOf(k.open), y, view.slotW > 14 ? 1.5 : 0.5);
      svg("line", { class: "last-ln " + cls, x1: x + view.body / 2 + 3, x2: view.plotR, y1: y, y2: y }, g);
      return priceTag(g, price, cls);
    }

    if (hold) {
      const up = hold.dir > 0,
        cls = up ? "bull" : "bear",
        y = view.yOf(hold.price),
        w = view.body + (view.sm ? 3 : 1);
      svg("line", { class: "last-ln " + cls, x1: x + w / 2 + 3, x2: view.plotR, y1: y, y2: y }, g);
      block(g, "hold " + cls, x, w, y0, y, 2);
      svg("circle", { class: "hold-end " + cls, cx: x, cy: y, r: view.sm ? 4.5 : 6 }, g);
      priceTag(g, hold.price, cls);
      // over the drawing, and a little higher when a finger covers its upper end
      return pill(g, "pill--" + (up ? "up" : "down"), x, Math.min(y0, y) - (up ? (hold.touch ? 46 : 21) : 15), percentTo(hold.price));
    }

    const rev = reviewing(),
      box = svg("g", { class: "ghost" }, g);
    if (rev && game.targets[reviewIndex] != null) return drawMine(box, x, last.close, game.targets[reviewIndex]);
    svg("rect", { class: "c-ghost" + (rev ? "" : " c-pulse"), x: n.x, y: n.y, width: n.w, height: n.h, rx: 3 }, box);
    if (rev && game.preds[reviewIndex]) return arrow(box, x, y0, game.preds[reviewIndex]);
    text(box, "c-q halo", x, y0 + (view.sm ? 4.5 : 5.5), "?", "middle");
    if (rev || game.finished) return;
    const a = view.sm ? 4 : 5;
    svg("path", { class: "chev chev--up", d: `M${x - a} ${n.y - 6}l${a}-${a} ${a} ${a}` }, box);
    svg("path", { class: "chev chev--down", d: `M${x - a} ${n.y + n.h + 6}l${a} ${a} ${a}-${a}` }, box);
    if (!prefs.pulled && game.round === 0) {
      const over = n.y - 27 > view.names + 34; // the name of this part of the chart stays readable
      pill(box, "pill--tip", x, over ? n.y - 27 : n.y + n.h + 27, t("pull_tip"));
    }
  }

  /* ---------------- Your candle: drag it, let go, and the call is made ---------------- */
  const SLOP = 5; // so close to the start there is no call yet, so there is always a way back
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let pull = null, // the candle in your hand: { price, dir, … }
    demo = null; // the same, moved by the tour to show the gesture
  const canCall = () => !busy && !loading && game && !game.finished && !academyListOpen && roundsLeft();

  // a transparent handle over the candle, wide enough for a finger
  function placeGrip() {
    const n = view.ghost,
      on = !!n && !game.finished,
      css = dom.grip.style;
    dom.grip.hidden = !on;
    if (!on || pull || live) return;
    const w = Math.max(46, n.w + 22);
    css.left = n.cx - w / 2 + "px";
    css.top = n.y - 22 + "px";
    css.width = w + "px";
    css.height = n.h + 44 + "px";
    describeGrip();
  }
  function describeGrip() {
    const p = pull ? pull.price : view.last.close,
      set = (name, v) => dom.grip.setAttribute("aria-value" + name, v);
    set("min", fmtPrice(view.pOf(view.bottom)));
    set("max", fmtPrice(view.pOf(view.top)));
    set("now", fmtPrice(p));
    set("text", pull && pull.dir ? `${t(pull.dir > 0 ? "w_green" : "w_red")}, ${loc(fmtPrice(p))}, ${percentTo(p)}` : loc(fmtPrice(p)));
  }
  function setPull(price, dir) {
    if (dir && dir !== pull.dir) buzz(7);
    pull.price = Number(fmtPrice(price));
    pull.dir = dir;
    if (dir) say("");
    showPull();
  }
  function showPull() {
    const dir = pull ? pull.dir : 0;
    dom.bull.classList.toggle("is-picked", dir > 0);
    dom.bear.classList.toggle("is-picked", dir < 0);
    dom.chartWrap.classList.toggle("is-holding", !!pull);
    // the sentence changes under your hand, the card under it must not
    if (pull && !dom.question.style.minHeight) dom.question.style.minHeight = dom.question.offsetHeight + "px";
    drawNext();
    describeGrip();
    renderAsk();
  }

  function startPull(e) {
    if (!canCall() || !view || !view.ghost || !e.isPrimary || e.button > 0) return;
    e.preventDefault();
    if (!gateOpen()) return readFirst();
    unpoint();
    try {
      dom.grip.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer is already gone */
    }
    // a finger moves the close more slowly when the candles are small: more precise, and the finger does not cover it
    const touch = e.pointerType !== "mouse",
      typical = view.yOf(view.last.close - view.atr) - view.yOf(view.last.close);
    pull = { id: e.pointerId, y: e.clientY, at: e.timeStamp, touch, gear: touch ? Math.max(0.45, Math.min(1, typical / 44)) : 1, moved: false, price: view.last.close, dir: 0 };
    showPull();
  }
  function movePull(e) {
    if (!pull || e.pointerId !== pull.id) return;
    const d = e.clientY - pull.y,
      off = Math.abs(d) <= SLOP ? 0 : (d - Math.sign(d) * SLOP) * pull.gear;
    if (off) pull.moved = true;
    setPull(view.pOf(Math.max(view.top, Math.min(view.bottom, view.yOf(view.last.close) + off))), -Math.sign(off));
  }
  function endPull(e) {
    if (!pull || e.pointerId !== pull.id) return;
    // a quick swipe that happened to start here was meant for the page, not for the candle
    const swipe = pull.touch && e.timeStamp - pull.at < 170;
    if (pull.dir && !swipe) return letGo();
    const tapped = !pull.moved || swipe;
    dropPull();
    if (tapped) say(t("pull_hint"), "", 2400);
  }
  function letGo() {
    const { dir, price } = pull;
    pull = null;
    dom.chartWrap.classList.remove("is-holding");
    if (!prefs.pulled) {
      prefs.pulled = true;
      savePrefs();
    }
    call(dir > 0, price);
  }
  function dropPull() {
    if (!pull) return;
    pull = null;
    if (view && view.ghost) showPull();
  }
  // the same with the keyboard: arrows move the close, Enter makes the call, Escape takes it back
  function gripKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || live) return;
    const step = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
    if (step) {
      if (!canCall()) return;
      if (!gateOpen()) readFirst();
      else {
        if (!pull) pull = { id: null, touch: false, price: view.last.close, dir: 0 };
        const last = view.last.close,
          p = Math.max(view.pOf(view.bottom), Math.min(view.pOf(view.top), pull.price + step * view.atr * 0.1));
        setPull(p, Math.abs(p - last) < view.atr * 0.05 ? 0 : Math.sign(p - last));
      }
    } else if ((e.key === "Enter" || e.key === " ") && pull && pull.dir) letGo();
    else if (e.key === "Escape" && pull) dropPull();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  /* ---------------- The next candle trades before it closes ---------------- */
  // Its four prices were fixed before your call. Only the way between them is drawn here, and it is
  // random which end of the wick comes first, so the first move gives nothing away.
  let live = null;

  function roadOf(k) {
    const rand = makeRng(`road ${k.open} ${k.close}`),
      N = 60,
      up = rand() < 0.5,
      stops = [
        [0, k.open],
        [Math.round(N * (0.22 + rand() * 0.16)), up ? k.high : k.low],
        [Math.round(N * (0.58 + rand() * 0.18)), up ? k.low : k.high],
        [N, k.close],
      ],
      road = [k.open];
    let drift = 0;
    for (let s = 1; s < stops.length; s++) {
      const [a, from] = stops[s - 1],
        [b, to] = stops[s];
      for (let i = a + 1; i <= b; i++) {
        const u = (i - a) / (b - a);
        drift = drift * 0.72 + gaussian(rand) * (k.high - k.low) * 0.09;
        const p = from + (to - from) * u + drift * Math.sin(Math.PI * u);
        road.push(Math.max(k.low, Math.min(k.high, p)));
      }
    }
    return road;
  }

  function trade(k, dir, to, done) {
    if (calm.matches) return done();
    const road = roadOf(k);
    live = { k, dir, to, road, done, ms: CONFIG.LIVE_MS[game.blitz ? "blitz" : game.mode], t0: 0, at: 0, price: k.open, hi: k.open, lo: k.open, wide: false, raf: 0 };
    renderCharts();
    live.raf = window.requestAnimationFrame(tradeFrame);
  }
  function tradeFrame(now) {
    const L = live;
    if (!L) return;
    if (!L.t0) L.t0 = now;
    const u = Math.min(1, (now - L.t0) / L.ms);
    if (u >= 1) return closeTrade();
    const f = u * (L.road.length - 1),
      i = Math.floor(f);
    L.price = L.road[i] + (L.road[i + 1] - L.road[i]) * (f - i);
    // a slow frame may jump over a few prices: the wick still has to remember them
    for (let j = L.at; j <= i; j++) {
      L.hi = Math.max(L.hi, L.road[j]);
      L.lo = Math.min(L.lo, L.road[j]);
    }
    L.hi = Math.max(L.hi, L.price);
    L.lo = Math.min(L.lo, L.price);
    if (Math.floor(i / 5) !== Math.floor(L.at / 5)) Sound.play("live", (2 * (L.price - L.k.low)) / (L.k.high - L.k.low || 1) - 1);
    L.at = i;
    if (!L.wide && (L.hi > view.max || L.lo < view.min)) {
      L.wide = true;
      renderCharts(true);
    } else drawNext();
    L.raf = window.requestAnimationFrame(tradeFrame);
  }
  function stopTrade() {
    if (live) window.cancelAnimationFrame(live.raf);
    live = null;
  }
  function closeTrade() {
    const { done } = live;
    stopTrade();
    done();
  }
  // no patience: a tap or a key closes the candle at once (but not the second click of a double click)
  function hurry() {
    if (live && live.t0 && performance.now() - live.t0 > 260) closeTrade();
  }

  // the close was right on your price: within a tenth of a typical candle, and the direction was good
  function exactAt(r) {
    const to = game.targets[r],
      i = VIS_START + CONFIG.HISTORY + r;
    return to != null && !!game.results[r] && Math.abs(to - game.series[i].close) <= CONFIG.EXACT * (game.ind.atr14[i - 1] || game.series[i - 1].close * 0.02);
  }
  const exactCount = () => game.results.filter((_, r) => exactAt(r)).length;
  const resultIcon = (r) => (exactAt(r) ? "i-target" : game.results[r] ? "i-check" : "i-x");
  const resultClass = (r) => (exactAt(r) ? "ok exact" : game.results[r] ? "ok" : "no");

  /* crosshair: point at any candle to read its numbers */
  let crossTimer = 0;
  function pointAt(e) {
    if (!view || !game || pull || academyListOpen || (e.target.closest && e.target.closest("button"))) return;
    if (e.target === dom.grip) return unpoint();
    window.clearTimeout(crossTimer);
    const box = dom.chartWrap.getBoundingClientRect(),
      px = e.clientX - box.left,
      py = e.clientY - box.top,
      g = view.cross;
    g.textContent = "";
    if (px > view.plotR || py > view.axisY) return unpoint();
    const v = Math.max(0, Math.min(view.w.nShow - 1, Math.floor((px - view.plotL) / view.slotW))),
      x = view.xOf(v) + 0.5;
    dom.hud.classList.add("is-pointing");
    svg("line", { class: "x-ln", x1: x, x2: x, y1: view.names + 3, y2: view.axisY }, g);
    showValues(v);
    // the number at the height of the pointer
    let label = null;
    if (py >= view.top - 12 && py <= view.bottom + 6) {
      label = loc(fmtPrice(view.pOf(py)));
    } else
      for (const key in view.panes) {
        const { y0, y } = view.panes[key];
        if (py < y0 || py >= y0 + view.oscH) continue;
        const a = (y(0) - py) / (y(0) - y(1));
        label = key === "macd" ? signed(a, 2) : String(Math.max(0, Math.min(100, Math.round(a))));
      }
    if (label == null) return;
    const y = Math.round(py) + 0.5;
    svg("line", { class: "x-ln", x1: view.plotL, x2: view.plotR, y1: y, y2: y }, g);
    svg("rect", { class: "x-tag", x: view.plotR + 2.5, y: y - 9, width: view.W - view.plotR - 6, height: 18, rx: 4 }, g);
    text(g, "x-txt", view.plotR + 8, y + 4, label);
  }
  function unpoint() {
    window.clearTimeout(crossTimer);
    dom.hud.classList.remove("is-pointing");
    if (!view || !game || !view.cross.isConnected) return;
    view.cross.textContent = "";
    showValues(view.w.nShow - 1);
  }

  /* one indicator stands out, the others fade. Nothing is hidden, so the rules stay the same. */
  let focusKey = null, // picked with a click
    hoverKey = null; // under the mouse
  function applyFocus() {
    if (!view) return;
    const an = currentAnalysis(),
      streak = an && an.signals.find((s) => s.key === "streak"),
      wanted = hoverKey || focusKey,
      k = wanted === "streak" ? (streak ? wanted : null) : view.shown.has(wanted) ? wanted : null;
    for (const g of dom.chart.querySelectorAll(".ov")) {
      g.classList.toggle("is-dim", !!k && g.dataset.k !== k);
      g.classList.toggle("is-on", g.dataset.k === k);
    }
    view.cols.textContent = "";
    if (k === "streak") {
      const to = VIS_START + CONFIG.HISTORY + an.round - 2 - view.w.winStart; // the last candle seen before that call
      for (let v = Math.max(0, to - streak.vars.n + 1); v <= to; v++)
        svg("rect", { class: "c-col", x: view.xOf(v) - view.slotW / 2, y: view.names + 3, width: view.slotW, height: view.axisY - view.names - 3 }, view.cols);
    }
    for (const b of dom.ovl.children) b.setAttribute("aria-pressed", String(focusKey === b.dataset.k));
    for (const n of document.querySelectorAll("#reads-list li, #analysis li")) n.classList.toggle("is-focus", focusKey === n.dataset.k);
  }
  function wireFocus(box) {
    const keyOf = (e) => {
      const n = e.target.closest("[data-k]");
      return n ? n.dataset.k : null;
    };
    box.addEventListener("pointerover", (e) => {
      if (e.pointerType !== "mouse" || hoverKey === keyOf(e)) return;
      hoverKey = keyOf(e);
      applyFocus();
    });
    box.addEventListener("pointerleave", () => {
      hoverKey = null;
      applyFocus();
    });
    box.addEventListener("click", (e) => {
      const k = keyOf(e);
      if (!k || e.target.closest(".rb")) return;
      focusKey = focusKey === k ? null : k;
      hoverKey = null;
      applyFocus();
      const r = dom.chartWrap.getBoundingClientRect();
      if (focusKey && (r.bottom < 200 || r.top < -r.height / 2)) dom.chartWrap.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  /* ---------------- Signals ---------------- */
  function computeSignals() {
    const i = lastRevealedAbs();
    const s = game.series;
    const ind = game.ind;
    const close = s[i].close;
    const shown = displayedInds();
    const w = viewWin();
    const out = [];

    if (shown.has("ma")) {
      const ef = ind.ema9[i],
        es = ind.sma20[i];
      if (ef != null && es != null) {
        if (ef > es && close > es) out.push({ key: "ma", tKey: "sig_trend_up", dir: 1, w: 2 });
        else if (ef < es && close < es) out.push({ key: "ma", tKey: "sig_trend_down", dir: -1, w: 2 });
        else out.push({ key: "ma", tKey: "sig_trend_mixed", dir: 0, w: 0 });
      }
    }

    if (shown.has("rsi")) {
      const v = ind.rsi14[i];
      if (v != null) {
        const r = Math.round(v);
        if (v >= 70) out.push({ key: "rsi", tKey: "sig_rsi_ob", vars: { v: r }, dir: -1, w: 1 });
        else if (v <= 30) out.push({ key: "rsi", tKey: "sig_rsi_os", vars: { v: r }, dir: 1, w: 1 });
        else if (v >= 55) out.push({ key: "rsi", tKey: "sig_rsi_bull", vars: { v: r }, dir: 1, w: 1 });
        else if (v <= 45) out.push({ key: "rsi", tKey: "sig_rsi_bear", vars: { v: r }, dir: -1, w: 1 });
        else out.push({ key: "rsi", tKey: "sig_rsi_flat", vars: { v: r }, dir: 0, w: 0 });
      }
    }

    if (shown.has("macd")) {
      const h = ind.macd.hist[i],
        hp = ind.macd.hist[i - 1];
      if (h != null && hp != null) {
        const eps = close * 0.0001;
        if (h > eps && h >= hp) out.push({ key: "macd", tKey: "sig_macd_bull", dir: 1, w: 1 });
        else if (h < -eps && h <= hp) out.push({ key: "macd", tKey: "sig_macd_bear", dir: -1, w: 1 });
        else if (h > eps && h < hp) out.push({ key: "macd", tKey: "sig_macd_fadeup", dir: 0, w: 0 });
        else if (h < -eps && h > hp) out.push({ key: "macd", tKey: "sig_macd_fadedown", dir: 0, w: 0 });
        else out.push({ key: "macd", tKey: "sig_macd_flat", dir: 0, w: 0 });
      }
    }

    if (shown.has("sr")) {
      const atr = ind.atr14[i] || close * 0.02;
      const levels = findLevels(s, w.winStart, i, atr * 0.8);
      let res = null,
        sup = null;
      for (const L of levels) {
        if (L.price > close && (!res || L.price < res.price)) res = L;
        if (L.price <= close && (!sup || L.price > sup.price)) sup = L;
      }
      const dRes = res ? res.price - close : Infinity;
      const dSup = sup ? close - sup.price : Infinity;
      const nearRes = dRes <= atr * 0.9;
      const nearSup = dSup <= atr * 0.9;
      if (nearRes && (!nearSup || dRes <= dSup))
        out.push({ key: "sr", tKey: "sig_sr_res", vars: { lvl: fmtPrice(res.price) }, dir: -1, w: 1 });
      else if (nearSup) out.push({ key: "sr", tKey: "sig_sr_sup", vars: { lvl: fmtPrice(sup.price) }, dir: 1, w: 1 });
      else out.push({ key: "sr", tKey: "sig_sr_none", dir: 0, w: 0 });
    }

    if (shown.has("vol")) {
      const v = s[i].volume,
        a = ind.volAvg10[i];
      if (a) {
        if (v > a * 1.25)
          out.push({
            key: "vol",
            tKey: "sig_vol_conf",
            vars: { colorKey: s[i].bull ? "w_greens" : "w_reds" },
            dir: s[i].bull ? 1 : -1,
            w: 1,
          });
        else if (v < a * 0.75) out.push({ key: "vol", tKey: "sig_vol_low", dir: 0, w: 0 });
        else out.push({ key: "vol", tKey: "sig_vol_norm", dir: 0, w: 0 });
      }
    }

    if (shown.has("bb")) {
      const up = ind.bb.up[i],
        lo = ind.bb.lo[i],
        mid = ind.sma20[i];
      if (up != null && lo != null && mid) {
        let wSum = 0,
          wN = 0;
        for (let v = 0; v < w.nShow; v++) {
          const u2 = ind.bb.up[w.winStart + v],
            l2 = ind.bb.lo[w.winStart + v],
            m2 = ind.sma20[w.winStart + v];
          if (u2 != null && l2 != null && m2) {
            wSum += (u2 - l2) / m2;
            wN++;
          }
        }
        const avgW = wN ? wSum / wN : 0;
        const width = (up - lo) / mid;
        if (close > up) out.push({ key: "bb", tKey: "sig_bb_above", dir: -1, w: 1 });
        else if (close < lo) out.push({ key: "bb", tKey: "sig_bb_below", dir: 1, w: 1 });
        else if (avgW && width < avgW * 0.65) out.push({ key: "bb", tKey: "sig_bb_squeeze", dir: 0, w: 0 });
        else out.push({ key: "bb", tKey: "sig_bb_inside", dir: 0, w: 0 });
      }
    }

    if (shown.has("stoch")) {
      const k = ind.stoch.k[i],
        d = ind.stoch.d[i],
        kp = ind.stoch.k[i - 1],
        dp = ind.stoch.d[i - 1];
      if (k != null && d != null) {
        const r = Math.round(k);
        const xUp = kp != null && dp != null && kp <= dp && k > d;
        const xDown = kp != null && dp != null && kp >= dp && k < d;
        if (k >= 80) out.push({ key: "stoch", tKey: "sig_stoch_ob", vars: { k: r }, dir: -1, w: 1 });
        else if (k <= 20) out.push({ key: "stoch", tKey: "sig_stoch_os", vars: { k: r }, dir: 1, w: 1 });
        else if (xUp) out.push({ key: "stoch", tKey: "sig_stoch_xup", dir: 1, w: 1 });
        else if (xDown) out.push({ key: "stoch", tKey: "sig_stoch_xdown", dir: -1, w: 1 });
        else out.push({ key: "stoch", tKey: "sig_stoch_flat", vars: { k: r }, dir: 0, w: 0 });
      }
    }

    if (shown.has("fib")) {
      const atr = ind.atr14[i] || close * 0.02;
      const fib = computeFib(s, w.winStart, i, atr);
      let pushed = false;
      if (fib) {
        let best = null;
        for (const L of fib.levels) {
          const dst = Math.abs(close - L.price);
          if (dst <= atr * 0.35 && (!best || dst < best.dst)) best = { L, dst };
        }
        if (best) {
          out.push({
            key: "fib",
            tKey: fib.up ? "sig_fib_sup" : "sig_fib_res",
            vars: { r: best.L.r },
            dir: fib.up ? 1 : -1,
            w: 1,
          });
          pushed = true;
        }
      }
      if (!pushed) out.push({ key: "fib", tKey: "sig_fib_none", dir: 0, w: 0 });
    }

    let n = 1;
    while (n < 6 && s[i - n] && s[i - n].bull === s[i].bull) n++;
    if (n >= 3)
      out.push({
        key: "streak",
        tKey: "sig_streak",
        vars: { n, colorKey: s[i].bull ? "w_greens" : "w_reds" },
        dir: s[i].bull ? 1 : -1,
        w: 1,
      });

    return out;
  }

  function consensusOf(signals) {
    return signals.reduce((acc, s) => acc + s.dir * s.w, 0);
  }

  /* ---------------- HARD: your own readings ---------------- */
  let readsCursor = 0; // keyboard cursor over the list

  const readsLeft = () => readKeys().filter((k) => ![1, 0, -1].includes(hardReads[k])).length;
  const readsComplete = () => readsLeft() === 0;

  function setRead(k, dir) {
    if (busy || !game || game.finished) return;
    hardReads[k] = dir;
    renderReads();
    updateCallGate();
    renderAsk();
  }
  // keys 1 up, 2 neutral, 3 down: the row under the cursor, then on to the next empty one
  function tagCursorRead(dir) {
    const keys = readKeys();
    if (!keys.length) return;
    if (readsCursor >= keys.length) readsCursor = 0;
    const k = keys[readsCursor];
    const next = keys.findIndex((q, i) => i > readsCursor && hardReads[q] === undefined);
    readsCursor = next !== -1 ? next : Math.min(readsCursor + 1, keys.length - 1);
    setRead(k, dir);
  }

  function renderReads() {
    const keys = readKeys(),
      list = dom.readsList,
      show = hardActive() && !game.finished && keys.length > 0,
      sig = show ? [prefs.lang].concat(keys).join(" ") : "";
    dom.reads.hidden = !show;
    // built once per game, later only the pressed buttons change: the keyboard focus stays in place
    if (list.dataset.sig !== sig) {
      list.dataset.sig = sig;
      list.textContent = "";
      if (show)
        for (const k of keys) {
          const li = el("li");
          li.dataset.k = k;
          li.appendChild(el("span", "", t("ind_name_" + k)));
          const rb = li.appendChild(el("span", "rb"));
          rb.setAttribute("role", "group");
          rb.setAttribute("aria-label", t("ind_name_" + k));
          for (const dir of [1, 0, -1]) {
            const b = el("button", dir > 0 ? "up" : dir < 0 ? "down" : "flat");
            b.type = "button";
            b.dataset.dir = dir;
            b.title = dirWord(dir);
            b.setAttribute("aria-label", dirWord(dir));
            b.appendChild(dirIcon(dir));
            rb.appendChild(b);
          }
          list.appendChild(li);
        }
    }
    [...list.children].forEach((li, i) => {
      li.classList.toggle("cursor", i === readsCursor);
      for (const b of li.querySelectorAll("button")) b.setAttribute("aria-pressed", String(hardReads[li.dataset.k] === Number(b.dataset.dir)));
    });
  }

  const gateOpen = () => !hardActive() || readsComplete();
  function updateCallGate() {
    if (!game || game.finished) return;
    // before the readings are done a button explains what is missing, so it is not disabled
    const locked = !!loading || !gateOpen();
    for (const b of [dom.bull, dom.bear]) {
      b.disabled = !!loading;
      b.setAttribute("aria-disabled", String(locked || busy));
    }
    dom.controls.classList.toggle("is-locked", locked);
    dom.chartWrap.classList.toggle("is-locked", locked);
    dom.chartWrap.classList.toggle("is-busy", busy);
  }

  /* ---------------- BLITZ: a clock on every decision ---------------- */
  function blitzSeconds() {
    return prefs.hard ? CONFIG.BLITZ_S_HARD : CONFIG.BLITZ_S;
  }
  function blitzActive() {
    return prefs.blitz && game && (game.mode === "practice" || game.mode === "survival") && !game.finished;
  }
  function stopTimer() {
    if (blitzTimer.id) {
      window.clearInterval(blitzTimer.id);
      blitzTimer.id = null;
    }
  }
  function scheduleTimer() {
    stopTimer();
    if (!blitzActive()) {
      dom.timer.hidden = true;
      return;
    }
    dom.timer.hidden = false;
    const total = blitzSeconds() * 1000;
    blitzTimer.end = performance.now() + total;
    let lastSec = null;
    const tick = () => {
      const left = blitzTimer.end - performance.now();
      if (left <= 0) {
        stopTimer();
        dom.timerFill.style.width = "0%";
        dom.timerSecs.textContent = "0";
        timeoutRound();
        return;
      }
      const pct = (left / total) * 100;
      dom.timerFill.style.width = pct.toFixed(1) + "%";
      dom.timer.classList.toggle("low", pct < 30);
      const sec = Math.ceil(left / 1000);
      if (sec !== lastSec) {
        lastSec = sec;
        if (sec <= 3) Sound.play("tick"); // audible countdown under pressure
      }
      dom.timerSecs.textContent = String(sec);
    };
    tick();
    blitzTimer.id = window.setInterval(tick, 100);
  }

  /* ---------------- Analysis: what the chart was saying ---------------- */
  let shownAnalysis = null;
  // in the replay: the same analysis for the round you are looking at
  function analysisAt(r) {
    const signals = computeSignals(),
      dir = game.preds[r] || 0;
    return {
      round: r + 1,
      signals,
      consensus: consensusOf(signals),
      userDir: dir,
      actualDir: game.series[VIS_START + CONFIG.HISTORY + r].bull ? 1 : -1,
      reads: (game.readsLog && game.readsLog[r]) || null,
      timeout: dir === 0,
    };
  }
  const currentAnalysis = () => shownAnalysis;

  function renderAnalysis() {
    const an = (shownAnalysis = game && reviewing() ? analysisAt(reviewIndex) : lastAnalysis);
    dom.analysis.hidden = !an;
    if (!an) return;
    const { round, signals, consensus, userDir, actualDir, reads, timeout } = an;
    dom.anTitle.textContent = t("analysis_title", { n: round });

    const cDir = Math.sign(consensus);
    let hKey, hClass;
    if (timeout) {
      hKey = "an_timeout";
      hClass = "bad";
    } else if (userDir === actualDir) {
      hKey = cDir === 0 ? "an_correct_mixed" : cDir !== userDir ? "an_correct_against" : "an_correct_with";
      hClass = "good";
    } else if (cDir === 0) {
      hKey = "an_wrong_mixed";
      hClass = "neutral";
    } else if (cDir === actualDir) {
      hKey = "an_wrong_signals";
      hClass = "bad";
    } else {
      hKey = "an_wrong_luck";
      hClass = "neutral";
    }
    dom.anHeadline.className = "an-headline " + hClass;
    dom.anHeadline.textContent = "";
    dom.anHeadline.appendChild(icon(hClass === "good" ? "i-check" : "i-x"));
    dom.anHeadline.appendChild(el("span", "", t(hKey, { word: t(actualDir > 0 ? "word_up" : "word_down") })));

    const sum = signed(consensus, 0),
      lead = cDir > 0 ? t("lead_up", { s: sum }) : cDir < 0 ? t("lead_down", { s: sum }) : t("lead_flat"),
      x = 50 + (Math.max(-6, Math.min(6, consensus)) / 6) * 47;
    dom.anLead.textContent = lead;
    dom.anSum.setAttribute("aria-label", t("an_lead", { txt: lead }));
    dom.anSum.classList.toggle("is-down", cDir < 0);
    byId("sum-dot").style.left = x + "%";
    byId("sum-fill").style.left = Math.min(50, x) + "%";
    byId("sum-fill").style.width = Math.abs(x - 50) + "%";

    dom.anList.textContent = "";
    dom.anFlat.textContent = "";
    let flat = 0;
    for (const sig of signals) {
      const li = el("li");
      li.dataset.k = sig.key;
      li.appendChild(el("span", "an-dir " + (sig.dir > 0 ? "up" : sig.dir < 0 ? "down" : "flat"))).appendChild(dirIcon(sig.dir));

      const vars = Object.assign({}, sig.vars);
      if (vars.colorKey) {
        // Polish: "3 świece spadkowe", but "5 świec spadkowych"
        const form = sig.key === "vol" ? "_vol" : plural(vars.n, ["", ""], ["", "_few", ""]);
        vars.color = t(vars.colorKey + form);
        vars.candles = plural(vars.n, ["", ""], ["świeca", "świece", "świec"]);
      }
      for (const k of ["lvl", "r"]) if (vars[k] != null) vars[k] = loc(vars[k]);
      const box = li.appendChild(el("div"));
      box.appendChild(el("span", "an-name", t("ind_name_" + sig.key)));
      if (reads && Object.prototype.hasOwnProperty.call(reads, sig.key)) {
        const ok = reads[sig.key] === sig.dir,
          you = box.appendChild(el("span", "an-you " + (ok ? "hit" : "miss"), t("you_said") + " "));
        you.appendChild(dirIcon(reads[sig.key]));
        you.appendChild(el("span", "visually-hidden", dirWord(reads[sig.key])));
        you.appendChild(icon(ok ? "i-check" : "i-x", "ic ic--xs"));
      }
      box.appendChild(el("p", "an-text", t(sig.tKey, vars)));

      const hit = sig.dir === actualDir,
        v = li.appendChild(el("span", "an-verdict " + (sig.dir === 0 ? "flat" : hit ? "hit" : "miss")));
      if (sig.dir !== 0) {
        v.title = t(hit ? "an_hit" : "an_miss");
        v.appendChild(icon(hit ? "i-check" : "i-x"));
        v.appendChild(el("span", "visually-hidden", v.title));
      } else flat++;
      (sig.dir === 0 ? dom.anFlat : dom.anList).appendChild(li);
    }
    dom.anMore.hidden = !flat;
    dom.anMoreLbl.textContent = t("an_neutral", { n: flat });
    if (reads || flat === signals.length) dom.anMore.open = true;
    applyFocus();
  }

  /* ---------------- The decision card ---------------- */
  let sayTimer = 0;
  // a short message in place of the question; ms = 0: until the next one
  function say(msg, cls, ms) {
    window.clearTimeout(sayTimer);
    dom.feedback.textContent = msg;
    dom.feedback.className = "feedback" + (cls ? " " + cls : "");
    dom.ask.classList.toggle("is-saying", !!msg);
    if (msg && ms) sayTimer = window.setTimeout(() => say(""), ms);
  }

  function score() {
    return game.results.filter(Boolean).length;
  }
  function endLine() {
    if (game.mode === "survival") return t("sur_over", { rounds: rounds(game.round) });
    if (game.mode === "academy") return t(game.missionPassed ? "mis_passed" : "mis_failed");
    return t("headline_" + score());
  }
  // what comes after a finished game: the same under the chart and in the result window
  function nextStep() {
    if (game.mode === "survival") return { label: t("res_again"), icon: "i-heart", go: () => startSurvival() };
    if (game.mode === "academy") {
      const next = game.missionPassed && MISSIONS[missionIndex(game.mission) + 1];
      return next
        ? { label: t("mis_next"), icon: "i-next", go: () => startMission(next) }
        : { label: t("res_again"), icon: "i-refresh", go: () => startMission(game.mission) };
    }
    if (game.mode === "practice") return { label: t("new_chart"), icon: "i-refresh", go: () => startPractice() };
    return { label: t("res_practice"), icon: "i-candles", go: () => startPractice() };
  }

  function renderAsk() {
    const s = score(),
      n = CONFIG.ROUNDS,
      over = game.finished,
      sur = game.mode === "survival",
      goal = game.mode === "academy" ? game.mission.pass : CONFIG.PASS;
    dom.roundLbl.textContent = over
      ? sur ? t("end_line_sur", { s }) : t("end_line", { s, n })
      : sur ? t("round_n", { r: game.round + 1 }) : t("round_of", { r: Math.min(game.round + 1, n), n });
    dom.hitsLbl.textContent = over
      ? ""
      : sur ? t("hits_best", { a: s, b: survival.best[surFlavor()] || 0 }) : t("hits_goal", { a: s, b: goal });
    const left = n - game.round;
    if (!pull) dom.question.style.minHeight = "";
    if (over) dom.question.textContent = endLine();
    else if (!gateOpen()) dom.question.textContent = t("fb_tag_left", { n: readsLeft() });
    else if (pull && pull.dir) dom.question.innerHTML = t(pull.dir > 0 ? "pull_up" : "pull_down", { p: loc(fmtPrice(pull.price)), c: percentTo(pull.price) });
    // the moments that decide the game are worth saying out loud
    else if (sur && game.lives === 1) dom.question.innerHTML = t("question_life");
    else if (!sur && left === 1 && s === goal - 1) dom.question.innerHTML = t("question_last");
    else dom.question.innerHTML = t("question_html");
    dom.controls.hidden = over;
    dom.after.hidden = !over;
    if (over) dom.btnAfter.textContent = nextStep().label;
  }

  // fresh: the round has just closed, so its place in the row comes in with a small bounce
  function renderProgress(fresh) {
    const ol = dom.progress,
      sur = game.mode === "survival";
    ol.textContent = "";
    ol.classList.toggle("progress--lives", sur);
    ol.setAttribute("aria-label", sur ? t("lives_left", { n: game.lives }) : t("lb_progress"));
    if (sur) {
      for (let i = 0; i < CONFIG.SUR_LIVES; i++) ol.appendChild(el("li", (i < game.lives ? "on" : "") + (fresh === "life" && i === game.lives - 1 ? " is-new" : ""))).appendChild(icon("i-heart"));
      return;
    }
    for (let i = 0; i < CONFIG.ROUNDS; i++) {
      const li = el("li");
      if (i < game.results.length) {
        li.className = resultClass(i) + (fresh && i === game.results.length - 1 ? " is-new" : "");
        li.appendChild(icon(resultIcon(i)));
      } else {
        if (i === game.round && !game.finished) li.className = "now";
        li.textContent = i + 1;
      }
      ol.appendChild(li);
    }
  }

  /* ---------------- Tabs, options, headline ---------------- */
  function renderModeBars() {
    const mode = academyListOpen ? "academy" : loading || (game ? game.mode : "daily"),
      free = mode === "practice" || mode === "survival";
    for (const [tab, m] of [[dom.tabDaily, "daily"], [dom.tabPractice, "practice"], [dom.tabSurvival, "survival"], [dom.tabAcademy, "academy"]])
      tab.setAttribute("aria-pressed", String(m === mode));
    dom.stage.dataset.view = academyListOpen ? "list" : "game";
    dom.academyList.hidden = !academyListOpen;
    dom.back.hidden = mode !== "academy";
    dom.btnNewChart.hidden = !free;
    dom.levelbox.hidden = mode !== "practice";
    dom.btnHard.hidden = mode === "academy";
    dom.btnBlitz.hidden = dom.btnReal.hidden = !free;
    dom.btnHard.setAttribute("aria-checked", String(prefs.hard));
    dom.btnBlitz.setAttribute("aria-checked", String(prefs.blitz));
    dom.btnReal.setAttribute("aria-checked", String(prefs.real));
    dom.blitzDesc.textContent = t("o_blitz", { s: blitzSeconds() });
    for (const b of dom.levelbar.children) b.setAttribute("aria-pressed", String(Number(b.dataset.level) === prefs.practiceLevel));
    const act = activeIndSet();
    for (const b of dom.indbar.children) {
      b.hidden = !act.has(b.dataset.ind);
      b.setAttribute("aria-pressed", String(prefs.indOn[b.dataset.ind] !== false));
    }
    // switching indicators off is a personal convenience: only in practice and survival
    dom.indbox.hidden = !free || act.size === 0;
  }

  const upFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function modeMarks(box, hard, blitz) {
    box.textContent = "";
    if (hard) box.appendChild(el("span", "mark", "HARD"));
    if (blitz) box.appendChild(el("span", "mark", "BLITZ"));
  }
  function updateMetaTitle() {
    const m = game.mode;
    dom.modeWord.textContent = t("tab_" + m);
    dom.number.textContent = m === "academy" ? t("mis_n", { n: game.number }) : "#" + game.number;
    modeMarks(dom.marks, game.hard, game.blitz);
    dom.date.textContent =
      m === "daily" ? upFirst(formatDate(dateForNumber(game.number)))
      : m === "academy" ? t(game.mission.id + "_t")
      : m === "survival" ? t(game.real ? "practice_sub_real" : "sur_sub")
      : t(game.challenge ? "challenge_sub" : game.real ? "practice_sub_real" : "practice_sub");
    const st = m === "daily" ? bucketStats() : null;
    dom.streak.hidden = !st || st.currentStreak < 2;
    if (st) dom.streakTxt.textContent = t("streak_chip", { n: st.currentStreak });
  }

  /* ---------------- Academy ---------------- */
  function missionIndex(m) {
    return MISSIONS.findIndex((x) => x.id === m.id);
  }
  function missionUnlocked(idx) {
    return idx === 0 || academy.done.includes(MISSIONS[idx - 1].id);
  }
  function saveAcademy() {
    Store.set(KEYS.academy, academy);
  }
  const thumb = (id) => icon(id, "thumb");

  function renderAcademyList() {
    const wrap = dom.academyList,
      done = academy.done.length;
    wrap.textContent = "";
    const head = wrap.appendChild(el("div", "ac__head")),
      titles = head.appendChild(el("div"));
    titles.appendChild(el("h1", "", t("academy_title")));
    titles.appendChild(el("p", "", t("academy_sub")));
    const prog = head.appendChild(el("div", "ac__prog"));
    prog.appendChild(el("span", "", t("academy_progress", { a: done, b: MISSIONS.length })));
    const bar = prog.appendChild(el("div", "ac__bar"));
    for (const m of MISSIONS) bar.appendChild(el("i", academy.done.includes(m.id) ? "done" : ""));

    if (done >= MISSIONS.length) {
      const cert = wrap.appendChild(el("div", "ac__cert card"));
      cert.appendChild(icon("i-medal"));
      cert.appendChild(el("p", "", t("cert_ready")));
      const b = cert.appendChild(el("button", "btn btn--primary", t("cert_btn")));
      b.type = "button";
      b.addEventListener("click", () => buildCertCanvas().toBlob((blob) => blob && download(blob, "candle-certificate.png"), "image/png"));
    }

    const grid = wrap.appendChild(el("div", "ac__grid")),
      next = MISSIONS.findIndex((m, i) => missionUnlocked(i) && !academy.done.includes(m.id));
    MISSIONS.forEach((m, i) => {
      const passed = academy.done.includes(m.id),
        open = missionUnlocked(i),
        b = grid.appendChild(el("button", "mission card" + (passed ? " done" : i === next ? " is-next" : "")));
      b.type = "button";
      b.disabled = !open;
      const pic = b.appendChild(el("span", "mission__pic"));
      pic.appendChild(thumb(m.pic));
      pic.appendChild(el("span", "mission__st")).appendChild(icon(passed ? "i-check" : open ? "i-play" : "i-lock"));
      const box = b.appendChild(el("span", "mission__txt"));
      box.appendChild(el("span", "mission__n", t("mis_n", { n: i + 1 })));
      box.appendChild(el("span", "mission__t", t(m.id + "_t")));
      box.appendChild(el("span", "mission__g", t("mis_goal", { n: m.pass })));
      box.appendChild(el("span", "visually-hidden", t(passed ? "mis_done" : open ? "mis_open" : "mis_locked")));
      b.addEventListener("click", () => startMission(m));
    });
  }

  function showAcademyList() {
    newTicket();
    academyListOpen = true;
    closeAllModals();
    renderAcademyList();
    renderModeBars();
    window.scrollTo(0, 0);
  }
  function leaveAcademyList() {
    academyListOpen = false;
    dom.academyList.hidden = true;
    dom.stage.dataset.view = "game";
  }

  function renderMissionBrief() {
    const m = game.mode === "academy" ? game.mission : null;
    dom.brief.hidden = !m;
    if (!m) return;
    byId("mb-thumb").setAttribute("href", "#" + m.pic);
    byId("mb-n").textContent = t("mis_n", { n: game.number });
    byId("mb-goal").textContent = t("mis_goal", { n: m.pass });
    byId("mb-title").textContent = t(m.id + "_t");
    byId("mb-tip").textContent = t(m.id + "_b");
  }

  /* ---------------- Game loop ---------------- */
  // Every start gets a number. An answer that arrives later (market data, the pause after a call)
  // carries an older number and is dropped, so it can never touch the next game.
  let ticket = 0,
    loading = null; // the mode whose chart is being fetched

  function newTicket() {
    ticket += 1;
    loading = null;
    busy = false;
    pull = null;
    closing = null;
    stopTrade();
    stopTimer();
    for (const b of [dom.bull, dom.bear]) b.classList.remove("is-picked");
    dom.chartWrap.classList.remove("is-holding");
    dom.chartWrap.classList.remove("is-loading");
    return ticket;
  }

  function newGame(fields) {
    game = Object.assign(
      {
        hard: prefs.hard,
        blitz: false,
        ind: computeIndicators(fields.series),
        round: 0,
        results: [],
        preds: [],
        targets: [], // the prices you drew, null for a call made with a button
        readsLog: [],
        finished: false,
        over: false,
        readsCorrect: 0,
        readsTotal: 0,
        readsByKey: {},
        lives: 0,
      },
      fields
    );
    lastAnalysis = null;
    reviewIndex = null;
    hardReads = {};
    readsCursor = 0;
    focusKey = hoverKey = null;
    leaveAcademyList();
    updateMetaTitle();
    refreshAll();
  }

  function refreshAll() {
    renderModeBars();
    renderMissionBrief();
    renderReads();
    renderCharts();
    renderProgress();
    renderAsk();
    renderAnalysis();
    renderReview();
    updateCallGate();
    scheduleTimer();
    say("");
  }

  function startDaily() {
    newTicket();
    const number = puzzleNumberFor(new Date()),
      saved = Store.get(KEYS.daily(number, prefs.hard), null),
      series = generateSeries("candle-daily-" + number, GEN_TOTAL);
    const stored = saved && Array.isArray(saved.results) ? saved.results.map(Boolean).slice(0, CONFIG.ROUNDS) : [];
    // round and results always advance together, so a damaged save can never skip a round
    const round = Math.min(saved ? clampInt(saved.round, 0, CONFIG.ROUNDS) : 0, stored.length),
      results = stored.slice(0, round),
      done = !!(saved && saved.finished);
    newGame({
      mode: "daily",
      number,
      series,
      round,
      results,
      // the calls of a restored game follow from its results
      preds: results.map((ok, r) => (ok === series[VIS_START + CONFIG.HISTORY + r].bull ? 1 : -1)),
      targets: results.map((_, r) => {
        const to = saved && Array.isArray(saved.targets) ? saved.targets[r] : null;
        return typeof to === "number" && to > 0 && to < 1e6 ? to : null;
      }),
      finished: done || round >= CONFIG.ROUNDS,
      readsCorrect: saved ? clampInt(saved.readsCorrect, 0, 999) : 0,
      readsTotal: saved ? clampInt(saved.readsTotal, 0, 999) : 0,
      readsByKey: saved && saved.readsByKey && typeof saved.readsByKey === "object" ? saved.readsByKey : {},
    });
    if (!game.finished) return;
    if (!done) {
      settle(); // all calls made, but the page was left before the result was stored
      updateMetaTitle();
    }
    openResult(false);
  }

  function practiceGame(series, real, seed, challenge) {
    newGame({ mode: "practice", blitz: prefs.blitz, number: practiceCounter, series, real: real || null, seed: seed || null, challenge: !!challenge });
    announce(t("ann_practice"));
  }
  function startPractice(forcedSeed) {
    newTicket();
    closeAllModals();
    practiceCounter += 1;
    // challenge link: an identical chart for both players
    if (forcedSeed) return practiceGame(generateSeries(forcedSeed, GEN_TOTAL), null, forcedSeed, true);
    const seed = "candle-practice-" + practiceCounter + "-" + Math.floor(performance.now()),
      simulated = () => practiceGame(generateSeries(seed, GEN_TOTAL), null, seed, false);
    if (prefs.real) fromMarket("practice", GEN_TOTAL, practiceGame, simulated);
    else simulated();
  }

  function survivalGame(series, real) {
    newGame({ mode: "survival", blitz: prefs.blitz, number: survivalCounter, series, real: real || null, lives: CONFIG.SUR_LIVES });
    announce(t("ann_survival"));
  }
  function startSurvival() {
    newTicket();
    closeAllModals();
    survivalCounter += 1;
    const seed = "candle-survival-" + survivalCounter + "-" + Math.floor(performance.now()),
      simulated = () => survivalGame(generateSeries(seed, SUR_TOTAL), null);
    if (prefs.real) fromMarket("survival", SUR_TOTAL, survivalGame, simulated);
    else simulated();
  }

  function startMission(m) {
    newTicket();
    closeAllModals();
    // the Fibonacci mission needs a chart with a clear swing, so the levels are there from round one
    let series = null;
    for (let tryN = 0; tryN < 25 && !series; tryN++) {
      const s = generateSeries("candle-academy-" + m.id + "-" + Math.floor(performance.now()) + "-" + tryN, GEN_TOTAL);
      const iLast = VIS_START + CONFIG.HISTORY - 1;
      if (!m.inds.includes("fib") || computeFib(s, VIS_START, iLast, atrArr(s, 14)[iLast])) series = s;
    }
    newGame({
      mode: "academy",
      hard: false,
      mission: m,
      number: missionIndex(m) + 1,
      series: series || generateSeries("candle-academy-fallback-" + Math.floor(performance.now()), GEN_TOTAL),
      missionPassed: false,
    });
    window.scrollTo(0, 0);
  }

  // real history: shown when it arrives, the simulator if it does not
  function fromMarket(mode, total, start, simulated) {
    const my = ticket;
    loading = mode;
    leaveAcademyList();
    renderModeBars();
    updateCallGate();
    dom.chartWrap.classList.add("is-loading");
    say(t("real_loading"));
    fetchRealSeries(total)
      .catch(() => null)
      .then((got) => {
        if (my !== ticket) return; // the player is already somewhere else
        loading = null;
        dom.chartWrap.classList.remove("is-loading");
        if (got) return start(got.series, got.real);
        simulated();
        say(t("real_fail"), "bad", 4000);
      });
  }

  /* ---------------- Real market data (free public API, no key) ---------------- */
  async function fetchRealSeries(total) {
    const N = total || GEN_TOTAL;
    const [sym, symLabel, symName, earliest] = REAL_SYMBOLS[Math.floor(Math.random() * REAL_SYMBOLS.length)];
    const [iv, tf, ivMs] = REAL_INTERVALS[Math.floor(Math.random() * REAL_INTERVALS.length)];
    const latest = Date.now() - (N + 5) * ivMs;
    const start = Math.floor(earliest + Math.random() * Math.max(1, latest - earliest));
    const qs = `symbol=${sym}&interval=${iv}&limit=${N}&startTime=${start}`;
    const hosts = ["https://data-api.binance.vision", "https://api.binance.com"];
    let rows = null;
    for (const h of hosts) {
      try {
        const ctl = new AbortController();
        const to = window.setTimeout(() => ctl.abort(), 6000);
        const res = await fetch(`${h}/api/v3/klines?${qs}`, { signal: ctl.signal });
        window.clearTimeout(to);
        if (!res.ok) continue;
        const data = await res.json();
        // times and prices have to be real numbers, otherwise the next address or a simulated market
        const good = (r) => Array.isArray(r) && [0, 1, 2, 3, 4].every((i) => Number(r[i]) > 0 && Number(r[i]) < 1e15) && Number(r[5]) >= 0 && Number(r[5]) < 1e18;
        if (Array.isArray(data) && data.length === N && data.every(good)) {
          rows = data;
          break;
        }
      } catch {
        /* try next host */
      }
    }
    if (!rows) throw new Error("no data");

    // anonymize: rebase prices to 100 and volumes to ~85 average
    const f = 100 / parseFloat(rows[0][4]);
    let volSum = 0;
    for (const r of rows) volSum += parseFloat(r[5]);
    const vf = 85 / (volSum / rows.length || 1);
    const series = rows.map((r) => {
      const o = parseFloat(r[1]) * f,
        h2 = parseFloat(r[2]) * f,
        l = parseFloat(r[3]) * f,
        c = parseFloat(r[4]) * f;
      return {
        open: o,
        high: h2,
        low: l,
        close: c,
        bull: c >= o,
        volume: Math.max(5, Math.round(parseFloat(r[5]) * vf)),
      };
    });
    const fmt = (ts) =>
      new Date(ts).toLocaleDateString(prefs.lang === "pl" ? "pl-PL" : "en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    const midTs = rows[Math.floor(rows.length / 2)][0];
    const monthYear = new Date(midTs).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    return {
      series,
      real: {
        sym: symLabel,
        tf,
        from: fmt(rows[VIS_START][0]),
        to: fmt(rows[rows.length - 1][6]),
        q: `${symName} ${monthYear} crypto market`,
      },
    };
  }

  /* ---------------- One round ---------------- */
  function roundsLeft() {
    if (game.mode === "survival") return game.lives > 0 && game.round < CONFIG.SUR_MAX;
    return game.round < CONFIG.ROUNDS;
  }

  // to: the price you dragged the candle to, or nothing when the call was made with a button or a key
  function resolveRound(predictBull, isTimeout, to) {
    const my = ticket;
    busy = true;
    stopTimer();

    const signals = computeSignals();
    const consensus = consensusOf(signals);

    let readsSnapshot = null;
    if (!isTimeout && hardActive() && readKeys().length > 0) {
      readsSnapshot = Object.assign({}, hardReads);
      for (const sig of signals) {
        if (Object.prototype.hasOwnProperty.call(readsSnapshot, sig.key)) {
          game.readsTotal += 1;
          if (!game.readsByKey[sig.key]) game.readsByKey[sig.key] = { c: 0, t: 0 };
          game.readsByKey[sig.key].t += 1;
          if (readsSnapshot[sig.key] === sig.dir) {
            game.readsCorrect += 1;
            game.readsByKey[sig.key].c += 1;
          }
        }
      }
    }

    const r = game.round,
      target = game.series[VIS_START + CONFIG.HISTORY + r],
      correct = isTimeout ? false : target.bull === predictBull,
      dir = isTimeout ? 0 : predictBull ? 1 : -1;
    game.readsLog[r] = readsSnapshot;
    game.results.push(correct);
    game.preds.push(dir);
    game.targets[r] = to == null ? null : to;
    game.round += 1;
    const exact = exactAt(r);
    let life = false;
    if (game.mode === "survival") {
      if (!correct) game.lives -= 1;
      else if (exact && game.lives < CONFIG.SUR_LIVES) {
        game.lives += 1;
        life = game.comeback = true;
      }
    }

    // stored at once, before any animation: leaving the page now loses nothing
    const over = !roundsLeft();
    if (over) settle();
    else if (game.mode === "daily") saveDaily();

    const analysis = { round: r + 1, signals, consensus, userDir: dir, actualDir: target.bull ? 1 : -1, reads: readsSnapshot, timeout: !!isTimeout };
    const word = t(dir > 0 ? "w_green" : "w_red");
    if (isTimeout) say(t("fb_timeout"), "bad", 0);
    else {
      buzz(12);
      say(to == null ? t("fb_live", { word }) : t("fb_live_to", { word, p: loc(fmtPrice(to)) }), "", 0);
    }
    updateCallGate();
    trade(target, dir, to == null ? null : to, () => {
      if (my !== ticket) return; // another game has started in the meantime
      showClose({ correct, exact, life, isTimeout, analysis });
      window.setTimeout(() => {
        if (my !== ticket) return;
        dom.bull.classList.remove("is-picked");
        dom.bear.classList.remove("is-picked");
        busy = false;
        if (over) return finishGame();
        updateCallGate();
        scheduleTimer();
      }, 620);
    });
  }

  // the candle has closed: now everything may show how the call ended
  function showClose({ correct, exact, life, isTimeout, analysis }) {
    lastAnalysis = analysis;
    hardReads = {};
    readsCursor = 0;
    focusKey = null;
    closing = { ok: correct, exact };
    renderCharts(true);
    renderProgress(life ? "life" : true);
    renderAsk();
    renderAnalysis();
    renderReads();
    updateCallGate();

    let run = 0; // hits in a row
    while (run < game.results.length && game.results[game.results.length - 1 - run]) run++;
    Sound.play(exact ? "exact" : correct ? "good" : "bad", run);
    buzz(exact ? [25, 40, 25, 40, 60] : correct ? 30 : [60, 40, 60]);
    if (isTimeout) say(t("fb_timeout"), "bad", 1900);
    else if (exact) say(t(life ? "fb_exact_life" : "fb_exact"), "exact", 2600);
    else if (game.mode === "survival" && correct && score() % 10 === 0) {
      Sound.play("win");
      say(t("sur_milestone", { n: score() }), "good", 2400);
    } else if (run >= 3) say(t("fb_run", { n: run }), "good", 1900);
    else say(t(correct ? "fb_correct" : "fb_wrong", { word: t(analysis.actualDir > 0 ? "w_green" : "w_red") }), correct ? "good" : "bad", 1900);
  }

  // HARD: the list of readings comes first
  function readFirst() {
    say(t("fb_tag_first"), "bad", 2000);
    // on a phone the list may be under the edge of the screen
    const r = dom.reads.getBoundingClientRect();
    if (r.top > window.innerHeight * 0.7 || r.bottom < 0) dom.reads.scrollIntoView({ behavior: "smooth", block: "end" });
  }
  function call(predictBull, to) {
    if (live) return hurry();
    if (!canCall()) return;
    if (!gateOpen()) return readFirst();
    pull = null;
    (predictBull ? dom.bull : dom.bear).classList.add("is-picked");
    resolveRound(predictBull, false, to);
  }
  function timeoutRound() {
    if (!canCall()) return;
    // the clock stops while you hold the candle: it is called just as you hold it
    if (pull && pull.dir) return letGo();
    dropPull();
    resolveRound(false, true);
  }
  function buzz(pattern) {
    try {
      // browsers allow it only after the first tap
      if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(pattern);
    } catch {
      /* ignore */
    }
  }

  // results, records, passed missions and badges
  function settle() {
    game.over = true;
    if (game.mode === "daily") {
      recordDailyResult();
      saveDaily();
    } else if (game.mode === "survival") {
      game.newRecord = recordSurvival();
    } else if (game.mode === "academy") {
      game.missionPassed = score() >= game.mission.pass;
      if (game.missionPassed && !academy.done.includes(game.mission.id)) {
        academy.done.push(game.mission.id);
        saveAcademy();
      }
    } else if (!badgeStore.levelsDone.includes(prefs.practiceLevel)) {
      badgeStore.levelsDone.push(prefs.practiceLevel);
      Store.set(KEYS.badges, badgeStore);
    }
    evaluateBadges();
    game.newBadges = newBadgesQueue;
    newBadgesQueue = [];
  }

  function finishGame() {
    const my = ticket;
    game.finished = true;
    dom.timer.hidden = true;
    reviewIndex = null;
    updateMetaTitle();
    renderCharts(true);
    renderProgress();
    renderAsk();
    renderReads();
    renderReview();
    const won = game.mode === "survival" ? score() >= 10 : score() >= CONFIG.PASS;
    window.setTimeout(() => {
      if (my !== ticket) return;
      Sound.play(won ? "win" : "bad");
      openResult(true);
    }, 700);
  }

  /* ---------------- Replay of a finished game ---------------- */
  function setReview(idx) {
    // the last position is the whole chart, the others show it just before that call
    const n = Math.max(0, Math.min(CONFIG.ROUNDS, idx));
    reviewIndex = n >= CONFIG.ROUNDS ? null : n;
    renderCharts(true);
    renderReview();
    renderAnalysis();
  }
  function renderReview() {
    const show = game.finished && game.mode !== "survival";
    dom.review.hidden = !show;
    if (!show) return;
    const r = reviewIndex == null ? CONFIG.ROUNDS : reviewIndex,
      lab = dom.reviewLabel;
    dom.reviewSlider.value = String(r);
    dom.reviewSlider.style.setProperty("--b", (r / CONFIG.ROUNDS) * 100 + "%");
    dom.reviewPrev.disabled = r === 0;
    dom.reviewNext.disabled = r === CONFIG.ROUNDS;
    if (r === CONFIG.ROUNDS) {
      lab.textContent = t("review_final");
      dom.reviewSlider.setAttribute("aria-valuetext", t("review_final"));
      return;
    }
    const ok = game.results[r],
      bull = game.series[VIS_START + CONFIG.HISTORY + r].bull;
    lab.textContent = `${t("review_round", { r: r + 1, n: CONFIG.ROUNDS })} · ${t("you_said")} `;
    lab.appendChild(dirIcon(game.preds[r]));
    lab.appendChild(document.createTextNode(" · "));
    const res = lab.appendChild(el("span", ok ? "rv-hit" : "rv-miss", t(bull ? "w_green" : "w_red") + " "));
    res.appendChild(icon(ok ? "i-check" : "i-x", "ic ic--xs"));
    dom.reviewSlider.setAttribute("aria-valuetext", `${t("review_round", { r: r + 1, n: CONFIG.ROUNDS })}, ${t("you_said")} ${dirWord(game.preds[r])}, ${t(bull ? "w_green" : "w_red")}`);
  }

  /* ---------------- Stats + persistence ---------------- */
  function recordDailyResult() {
    const st = bucketStats();
    if (st.lastNumber === game.number) return;
    const s = score();
    const pass = s >= CONFIG.PASS;

    st.played += 1;
    st.totalCorrect += s;
    st.exact += exactCount();
    st.dist[s] = (st.dist[s] || 0) + 1;
    if (s === CONFIG.ROUNDS) st.perfect += 1;
    if (pass) st.passes += 1;
    st.readsCorrect += game.readsCorrect;
    st.readsTotal += game.readsTotal;
    for (const k in game.readsByKey) {
      if (!st.readsByKey[k]) st.readsByKey[k] = { c: 0, t: 0 };
      st.readsByKey[k].c += game.readsByKey[k].c;
      st.readsByKey[k].t += game.readsByKey[k].t;
    }
    st.history[game.number] = s;

    if (pass) {
      if (st.lastNumber === game.number - 1) {
        st.currentStreak += 1;
      } else if (
        st.lastNumber === game.number - 2 &&
        st.currentStreak > 0 &&
        (st.freezeUsedAt == null || game.number - st.freezeUsedAt >= 30)
      ) {
        // streak shield: one skipped day forgiven, recharges every 30 days
        st.currentStreak += 1;
        st.freezeUsedAt = game.number;
        game.freezeUsed = true;
      } else {
        st.currentStreak = 1;
      }
    } else {
      st.currentStreak = 0;
    }
    if (st.currentStreak > st.maxStreak) st.maxStreak = st.currentStreak;
    st.lastNumber = game.number;
    saveStats();
  }

  function recordSurvival() {
    survival.games += 1;
    const f = surFlavor();
    const s = score();
    let isNew = false;
    if (s > (survival.best[f] || 0)) {
      survival.best[f] = s;
      isNew = true;
    }
    Store.set(KEYS.survival, survival);
    return isNew;
  }

  function saveDaily() {
    Store.set(KEYS.daily(game.number, game.hard), {
      round: game.round,
      results: game.results,
      targets: game.targets,
      finished: game.finished || game.over,
      readsCorrect: game.readsCorrect,
      readsTotal: game.readsTotal,
      readsByKey: game.readsByKey,
    });
  }

  // one-time backfill of stats history from per-day saves
  function backfillHistory() {
    try {
      const re = /^candle\.daily(\.hard)?\.v2\.(\d+)$/;
      let dirty = false;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        const m = key && key.match(re);
        if (!m) continue;
        const data = Store.get(key, null);
        if (!data || !data.finished || !Array.isArray(data.results)) continue;
        const n = clampInt(m[2], 1, 1e6);
        const st = m[1] ? stats.hard : stats.normal;
        if (st.history[n] == null) {
          st.history[n] = data.results.filter(Boolean).length;
          dirty = true;
        }
      }
      if (dirty) saveStats();
    } catch {
      /* ignore */
    }
  }

  /* ---------------- Badges ---------------- */
  function badgeEarned(id) {
    return !!badgeStore.earned[id];
  }
  function earnBadge(id) {
    if (badgeEarned(id)) return;
    badgeStore.earned[id] = puzzleNumberFor(new Date());
    Store.set(KEYS.badges, badgeStore);
    newBadgesQueue.push(id);
  }
  function evaluateBadges() {
    const anyBest = Math.max(...Object.values(survival.best));
    const both = [stats.normal, stats.hard];
    if (both.some((s) => s.passes >= 1)) earnBadge("first_win");
    if (both.some((s) => (s.dist[6] || 0) >= 1)) earnBadge("perfect");
    if (both.some((s) => s.maxStreak >= 7)) earnBadge("streak7");
    if (both.some((s) => s.maxStreak >= 30)) earnBadge("streak30");
    if (stats.hard.passes >= 1) earnBadge("hard");
    if (anyBest >= 20) earnBadge("survivor");
    if (game && exactCount()) earnBadge("exact");
    if (game && game.comeback) earnBadge("comeback");
    if ([1, 2, 3, 4, 5, 6].every((l) => badgeStore.levelsDone.includes(l))) earnBadge("scholar");
    if (academy.done.length >= MISSIONS.length) earnBadge("grad");
    if (
      game &&
      game.mode === "daily" &&
      game.hard &&
      game.over &&
      game.readsTotal >= 24 &&
      game.readsCorrect / game.readsTotal >= 0.9
    )
      earnBadge("reads90");
    if (game && game.mode === "practice" && game.blitz && game.over && score() >= CONFIG.PASS) earnBadge("blitz");
  }
  function renderBadges() {
    const wrap = byId("badges");
    wrap.textContent = "";
    for (const b of BADGES) {
      const d = wrap.appendChild(el("div", "badge " + (badgeEarned(b.id) ? "earned" : "locked")));
      d.appendChild(el("span", "badge__ic")).appendChild(icon(badgeEarned(b.id) ? b.icon : "i-lock"));
      const box = d.appendChild(el("span"));
      box.appendChild(el("strong", "", t("b_" + b.id + "_n")));
      box.appendChild(el("span", "", t("b_" + b.id + "_d")));
    }
  }

  /* ---------------- Equity curve: your calls against buy and hold ---------------- */
  function equityData() {
    const you = [0],
      hold = [0];
    for (let i = 0; i < game.round; i++) {
      const k = game.series[VIS_START + CONFIG.HISTORY + i];
      const ret = (k.close - k.open) / k.open;
      you.push(you[i] + (game.results[i] ? 1 : -1) * 100 * Math.abs(ret));
      hold.push(hold[i] + 100 * ret);
    }
    return { you, hold };
  }
  function renderEquity() {
    dom.equity.hidden = game.round === 0;
    if (game.round === 0) return;
    const { you, hold } = equityData(),
      cap = dom.equityCap,
      end = (a) => signed(Math.round(a[a.length - 1]), 0);
    cap.textContent = "";
    cap.appendChild(el("span", "", t("eq_stake")));
    cap.appendChild(el("span", "eq-you", `${t("eq_you")} ${end(you)}`));
    cap.appendChild(el("span", "eq-hold", `${t("eq_hold")} ${end(hold)}`));

    const c = dom.equitySvg,
      W = c.clientWidth || 440,
      H = c.clientHeight || 96;
    c.textContent = "";
    c.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const all = you.concat(hold),
      mn = Math.min(...all),
      mx = Math.max(...all),
      span = mx - mn || 1;
    const pts = (a) => a.map((v, i) => [4 + (i / (a.length - 1)) * (W - 12), 8 + (1 - (v - mn) / span) * (H - 16)]);
    const zero = Math.round(8 + (1 - (0 - mn) / span) * (H - 16)) + 0.5,
      p = pts(you),
      e = p[p.length - 1];
    svg("line", { class: "eq-zero", x1: 4, y1: zero, x2: W - 8, y2: zero }, c);
    svg("path", { class: "eq-area", d: pathOf(p.concat([[e[0], zero], [p[0][0], zero]])) + "Z" }, c);
    svg("path", { class: "eq-l-hold", d: pathOf(pts(hold)) }, c);
    svg("path", { class: "eq-l-you", d: pathOf(p) }, c);
    svg("circle", { class: "eq-dot", cx: e[0], cy: e[1], r: 4 }, c);
  }

  /* ---------------- Result window ---------------- */
  function readsPct(correct, total) {
    return total ? Math.round((correct / total) * 100) : 0;
  }
  function winRate(st) {
    return st.played ? Math.round((st.passes / st.played) * 100) : 0;
  }
  function tile(val, label) {
    const d = el("div", "tile");
    d.appendChild(el("strong", /^[\d+\u2212]/.test(String(val)) ? "" : "is-word", val));
    d.appendChild(el("span", "", label));
    return d;
  }

  function openResult(announceIt) {
    const s = score(),
      m = game.mode,
      sur = m === "survival";
    dom.resultTitle.textContent = t("res_title") + " ";
    modeMarks(dom.resultTitle.appendChild(el("span", "marks")), game.hard, game.blitz);
    dom.resultHeadline.textContent = endLine() + (game.newRecord ? " " + t("sur_new_record") : "");
    dom.resultScore.textContent = s;
    dom.resultOf.textContent = sur ? hitsWord(s) : "/ " + CONFIG.ROUNDS;
    dom.resultGrid.textContent = "";
    dom.resultGrid.hidden = sur;
    if (!sur) game.results.forEach((_, r) => dom.resultGrid.appendChild(el("li", resultClass(r))).appendChild(icon(resultIcon(r))));

    // real market: what it was, and a link to what happened then
    dom.realReveal.hidden = !game.real;
    if (game.real) {
      const r = game.real;
      dom.realReveal.textContent = "";
      dom.realReveal.appendChild(el("span", "", t("real_reveal", { sym: r.sym + (r.tf ? " " + r.tf : ""), from: r.from, to: r.to })));
      if (r.q) {
        const a = dom.realReveal.appendChild(el("a"));
        a.href = "https://www.google.com/search?q=" + encodeURIComponent(r.q);
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.appendChild(icon("i-search"));
        a.appendChild(el("span", "", t("real_look")));
      }
    }

    const st = bucketStats(),
      tiles =
        m === "daily" ? [[st.currentStreak, t("mini_streak")], [st.maxStreak, t("mini_max")], [winRate(st), t("mini_win")]]
        : sur ? [[game.round, t("mini_rounds")], [s, t("mini_hits")], [survival.best[surFlavor()] || 0, t("mini_best")]]
        : m === "academy" ? [[t(game.mission.id + "_t"), t("mis_n", { n: game.number })], [`${academy.done.length} / ${MISSIONS.length}`, t("tab_academy")]]
        : [[t("lv_" + prefs.practiceLevel).replace(/^\+ /, ""), `${t("lv_title")} ${prefs.practiceLevel}`]];
    if (game.hard && game.readsTotal > 0) tiles.push([readsPct(game.readsCorrect, game.readsTotal), t("mini_reads")]);
    dom.resultMini.textContent = "";
    for (const [val, label] of tiles) dom.resultMini.appendChild(tile(val, label));

    // new badges, and the shield that saved a streak
    const notes = [];
    if (exactCount()) notes.push(["i-target", t("exact_n", { n: exactCount() })]);
    if (game.freezeUsed) notes.push(["i-shield", t("freeze_used")]);
    if (game.newBadges && game.newBadges.length) notes.push(["i-medal", `${t("new_badge")} ${game.newBadges.map((id) => t("b_" + id + "_n")).join(", ")}`]);
    dom.newBadges.hidden = !notes.length;
    dom.newBadges.textContent = "";
    for (const [ic, msg] of notes) {
      const p = dom.newBadges.appendChild(el("span", "callout__row"));
      p.appendChild(icon(ic));
      p.appendChild(el("span", "", msg));
    }

    dom.lesson.hidden = m !== "daily";
    if (m === "daily") {
      const bank = LESSONS[prefs.lang] || LESSONS.en,
        l = bank[((game.number % bank.length) + bank.length) % bank.length];
      dom.lessonName.textContent = l[0];
      dom.lessonBody.textContent = l[1];
    }

    const next = nextStep();
    byId("practice-use").setAttribute("href", "#" + next.icon);
    byId("practice-lbl").textContent = next.label;
    // in the daily the picture to share comes first, elsewhere the next game
    dom.btnPracticeRes.classList.toggle("btn--primary", m !== "daily");
    byId("btn-share-img").classList.toggle("btn--primary", m === "daily");
    // a challenge replays the chart from its seed, so only simulated practice charts have one
    byId("btn-challenge").hidden = !(m === "practice" && game.seed && !game.real);
    // the other daily of the day (normal or HARD), if not played yet
    const other = m === "daily" ? Store.get(KEYS.daily(game.number, !game.hard), null) : null;
    byId("btn-other-daily").hidden = m !== "daily" || !!(other && other.finished);
    byId("other-use").setAttribute("href", game.hard ? "#i-calendar" : "#i-hard");
    byId("other-lbl").textContent = t(game.hard ? "other_daily_norm" : "other_daily_hard");
    dom.sharePreview.hidden = true;

    startCountdown();
    showModal(dom.result);
    renderEquity(); // after the window is open: the drawing needs its width
    if (announceIt) announce(sur ? endLine() : t("end_line", { s, n: CONFIG.ROUNDS }));
  }

  /* ---------------- Sharing ---------------- */
  // The shared text keeps its coloured squares: this is how results travel in messages.
  function shareLabel() {
    const hard = game.hard ? " HARD" : "";
    const blitz = game.blitz ? " ⚡" : "";
    if (game.mode === "daily") return `CANDLE${hard} #${game.number}`;
    if (game.mode === "survival") return `CANDLE SURVIVAL${hard}${blitz}`;
    if (game.mode === "academy") return `CANDLE ACADEMY M${game.number}`;
    if (game.real) return `CANDLE${hard}${blitz} 🌍 ${game.real.sym}`;
    return `CANDLE${hard}${blitz} practice·L${prefs.practiceLevel}`;
  }
  function shareText() {
    const s = score();
    const reads = game.hard && game.readsTotal ? ` · 👁️ ${readsPct(game.readsCorrect, game.readsTotal)}%` : "";
    const url = shareUrl();
    if (game.mode === "survival") return `${shareLabel()}  ${s} 🟩${exactCount() ? ` ${exactCount()} 🎯` : ""} / ${rounds(game.round)}${reads}${url ? "\n" + url : ""}`;
    const grid = game.results.map((ok, r) => (exactAt(r) ? "🎯" : ok ? "🟩" : "🟥")).join("");
    return `${shareLabel()}  ${s}/${CONFIG.ROUNDS}${reads}\n${grid}${url ? "\n" + url : ""}`;
  }
  function shareUrl() {
    if (location.protocol === "http:" || location.protocol === "https:") {
      return location.origin + location.pathname.replace(/index\.html$/, "");
    }
    return "";
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      /* fall through */
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  async function sendText(btn, msg) {
    if (navigator.share) {
      try {
        await navigator.share({ text: msg });
        return;
      } catch {
        /* cancelled */
      }
    }
    flashBtn(btn, (await copyToClipboard(msg)) ? "share_copied" : "share_failed");
  }

  // a short answer on the button itself, then its own label again
  function flashBtn(btn, key) {
    const lab = btn.querySelector("[data-i18n]") || btn;
    lab.textContent = t(key);
    announce(lab.textContent);
    window.clearTimeout(btn.flash);
    btn.flash = window.setTimeout(() => (lab.textContent = t(lab.dataset.i18n)), 2200);
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  /* ---------------- Pictures: result and certificate (canvas) ---------------- */
  const IMG = {
    bg: "#0a0e16",
    panel: "#101725",
    line: "#1e293b",
    text: "#e9eff7",
    dim: "#a9b6c9",
    faint: "#8595ac",
    accent: "#6aa1ff",
    gold: "#ffb545",
    grid: "rgba(150,175,215,0.09)",
  };
  const imgColors = () => (prefs.cb ? { bull: "#5b9dff", bear: "#ff9440", ok: "#1f66d6", no: "#ad5209", exact: "#1f66d6" } : { bull: "#27b885", bear: "#ee5162", ok: "#0a8457", no: "#cf3646", exact: "#a86200" });
  const font = (weight, px) => `${weight} ${px}px "Segoe UI Variable Display", "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif`;

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  // the same icons as on the page, read from the icon set in index.html
  function drawIcon(ctx, id, x, y, size, color, lw) {
    const k = size / 24;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw || 1.75;
    ctx.lineCap = ctx.lineJoin = "round";
    for (const n of byId(id).children) {
      const a = (q) => Number(n.getAttribute(q)) || 0;
      const p = n.tagName === "path" ? new Path2D(n.getAttribute("d")) : new Path2D();
      if (n.tagName === "circle") p.arc(a("cx"), a("cy"), a("r"), 0, 7);
      if (n.tagName === "rect") p.rect(a("x"), a("y"), a("width"), a("height"));
      ctx.stroke(p);
    }
    ctx.restore();
  }
  function drawMark(ctx, x, y, k) {
    const C = imgColors();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.lineCap = "round";
    ctx.lineWidth = 1.6;
    for (const [cx, y1, y2, top, h, col] of [[7, 5.5, 24.5, 10, 9.5, C.bear], [18, 2.5, 23.5, 6, 13, C.bull]]) {
      ctx.strokeStyle = ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx, y1);
      ctx.lineTo(cx, y2);
      ctx.stroke();
      rr(ctx, cx - 3, top, 6, h, 1.3);
      ctx.fill();
    }
    ctx.strokeStyle = IMG.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(29, 1.8);
    ctx.lineTo(29, 4.5);
    ctx.moveTo(29, 16);
    ctx.lineTo(29, 18.7);
    ctx.stroke();
    ctx.setLineDash([2.4, 2.1]);
    rr(ctx, 26, 4.9, 6, 10.7, 1.3);
    ctx.stroke();
    ctx.restore();
  }
  function newCanvas(glowY) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1080;
    const ctx = cv.getContext("2d"),
      g = ctx.createRadialGradient(540, glowY, 60, 540, glowY, 900);
    ctx.fillStyle = IMG.bg;
    ctx.fillRect(0, 0, 1080, 1080);
    g.addColorStop(0, "#17233c");
    g.addColorStop(1, "rgba(10,14,22,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1080, 1080);
    return [cv, ctx];
  }
  function write(ctx, str, x, y, f, color, align, maxW) {
    ctx.font = f;
    ctx.fillStyle = color;
    ctx.textAlign = align || "left";
    if (maxW) ctx.fillText(str, x, y, maxW);
    else ctx.fillText(str, x, y);
    return ctx.measureText(str).width;
  }

  function buildShareCanvas() {
    const [cv, ctx] = newCanvas(-160),
      C = imgColors(),
      sur = game.mode === "survival",
      s = score();

    /* name, mode */
    drawMark(ctx, 58, 52, 2.5);
    let x = 172 + write(ctx, "CANDLE", 166, 107, font(750, 54), IMG.text);
    for (const word of [game.hard && "HARD", game.blitz && "BLITZ"]) {
      if (!word) continue;
      ctx.font = font(700, 26);
      const w = ctx.measureText(word).width + 32;
      ctx.fillStyle = "rgba(106,161,255,0.16)";
      rr(ctx, x + 18, 68, w, 44, 12);
      ctx.fill();
      write(ctx, word, x + 34, 99, font(700, 26), IMG.accent);
      x += w + 12;
    }
    const tag = game.mode === "daily" ? `#${game.number}` : game.mode === "academy" ? t("mis_n", { n: game.number }) : game.real ? game.real.sym : t("tab_" + game.mode);
    write(ctx, tag, 1016, 105, font(600, 38), IMG.dim, "right");

    /* chart */
    const X = 64, Y = 168, WW = 952, HH = 468;
    ctx.fillStyle = IMG.panel;
    rr(ctx, X, Y, WW, HH, 26);
    ctx.fill();
    ctx.strokeStyle = IMG.line;
    ctx.lineWidth = 2;
    ctx.stroke();
    const w = viewWin(),
      list = game.series.slice(w.winStart, w.winStart + w.nShow),
      min0 = Math.min(...list.map((k) => k.low)),
      max0 = Math.max(...list.map((k) => k.high)),
      pad = (max0 - min0 || 1) * 0.05,
      min = min0 - pad,
      max = max0 + pad;
    const px = X + 30, pw = WW - 60, py = Y + 28, ph = HH - 96;
    const slot = pw / Math.max(list.length, 1),
      yOf = (p) => py + (1 - (p - min) / (max - min)) * ph;
    ctx.strokeStyle = IMG.grid;
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px, py + (ph * i) / 4);
      ctx.lineTo(px + pw, py + (ph * i) / 4);
      ctx.stroke();
    }
    const first = VIS_START + CONFIG.HISTORY - w.winStart; // slot of the first call
    if (w.divSlot != null) {
      const dx = px + slot * w.divSlot;
      ctx.save();
      rr(ctx, X + 1, Y + 1, WW - 2, HH - 2, 25);
      ctx.clip();
      ctx.fillStyle = "rgba(106,161,255,0.06)";
      ctx.fillRect(dx, Y, X + WW - dx, HH);
      ctx.restore();
      ctx.strokeStyle = "#2f3d55";
      ctx.setLineDash([7, 8]);
      ctx.beginPath();
      ctx.moveTo(dx, Y + 2);
      ctx.lineTo(dx, Y + HH - 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const bw = Math.max(6, slot * 0.6);
    list.forEach((k, v) => {
      const cx = px + slot * (v + 0.5),
        yT = yOf(Math.max(k.open, k.close)),
        yB = yOf(Math.min(k.open, k.close));
      ctx.fillStyle = k.bull ? C.bull : C.bear;
      ctx.fillRect(cx - 1.5, yOf(k.high), 3, yOf(k.low) - yOf(k.high));
      rr(ctx, cx - bw / 2, yT, bw, Math.max(3, yB - yT), 2.5);
      ctx.fill();
      // your calls under their candles
      const r = v - first;
      if (r < 0 || r >= game.results.length) return;
      const q = Math.min(30, slot * 0.92);
      ctx.fillStyle = exactAt(r) ? C.exact : game.results[r] ? C.ok : C.no;
      rr(ctx, cx - q / 2, Y + HH - 47 - q / 2 + 6, q, q, q * 0.28);
      ctx.fill();
      drawIcon(ctx, resultIcon(r), cx - q * 0.36, Y + HH - 47 - q * 0.36 + 6, q * 0.72, "#ffffff", 3.2);
    });

    /* score */
    const big = write(ctx, String(s), 64, 826, font(760, 190), IMG.text);
    const small = write(ctx, sur ? hitsWord(s) : "/ " + CONFIG.ROUNDS, 64 + big + 22, 826, font(650, 56), IMG.faint);
    const tx = Math.max(430, 64 + big + 22 + small + 54);
    write(ctx, endLine() + (game.newRecord ? " " + t("sur_new_record") : ""), tx, sur ? 790 : 748, font(700, 46), IMG.text, "left", 1016 - tx);
    if (!sur)
      game.results.forEach((ok, i) => {
        const q = 62, xx = tx + i * (q + 13);
        ctx.fillStyle = exactAt(i) ? C.exact : ok ? C.ok : C.no;
        rr(ctx, xx, 780, q, q, 16);
        ctx.fill();
        drawIcon(ctx, resultIcon(i), xx + 13, 793, 36, "#ffffff", 2.8);
      });

    /* facts */
    const st = bucketStats(),
      facts = [];
    if (game.mode === "daily" && st.currentStreak > 1) facts.push(["i-flame", t("streak_chip", { n: st.currentStreak })]);
    if (exactCount()) facts.push(["i-target", t("exact_n", { n: exactCount() })]);
    if (game.hard && game.readsTotal > 0) facts.push(["i-eye", `${readsPct(game.readsCorrect, game.readsTotal)}${t("mini_reads")}`]);
    if (sur) facts.push(["i-trophy", `${upFirst(t("mini_best"))}: ${survival.best[surFlavor()] || 0}`]);
    if (game.mode === "practice") facts.push(["i-levels", `${t("lv_title")} ${prefs.practiceLevel}`]);
    if (game.mode === "academy") facts.push(["i-academy", t(game.mission.id + "_t")]);
    const earned = BADGES.filter((b) => badgeEarned(b.id));
    if (earned.length) facts.push(["i-medal", `${t("badges_title")}: ${earned.length}`]);
    let fx = 64;
    for (const [ic, str] of facts) {
      drawIcon(ctx, ic, fx, 901, 38, IMG.gold, 1.9);
      fx += 50 + write(ctx, str, fx + 50, 931, font(600, 30), IMG.dim) + 44;
    }

    ctx.fillStyle = IMG.line;
    ctx.fillRect(64, 976, 952, 2);
    write(ctx, "candles.gamestheory.org", 64, 1030, font(600, 30), IMG.accent);
    write(ctx, t("brand_tag") + " · KWH", 1016, 1030, font(500, 30), IMG.faint, "right");
    return cv;
  }

  function buildCertCanvas() {
    const [cv, ctx] = newCanvas(500);
    ctx.strokeStyle = IMG.gold;
    ctx.lineWidth = 5;
    rr(ctx, 48, 48, 984, 984, 30);
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.5;
    rr(ctx, 66, 66, 948, 948, 20);
    ctx.stroke();
    ctx.globalAlpha = 1;
    drawIcon(ctx, "i-academy", 440, 150, 200, IMG.gold, 1.2);
    write(ctx, t("cert_title"), 540, 438, font(760, 78), IMG.gold, "center");
    write(ctx, t("cert_sub"), 540, 498, font(500, 34), IMG.dim, "center");
    write(ctx, t("b_grad_n"), 540, 652, font(760, 116), IMG.text, "center");
    write(ctx, t("cert_missions"), 540, 722, font(600, 36), imgColors().bull, "center");
    write(ctx, upFirst(formatDate(new Date())), 540, 800, font(500, 32), IMG.dim, "center");
    drawMark(ctx, 388, 879, 2);
    write(ctx, "CANDLE", 474, 925, font(750, 46), IMG.text);
    write(ctx, "candles.gamestheory.org", 540, 982, font(500, 26), IMG.faint, "center");
    return cv;
  }

  function doShareImage() {
    const cert = game.mode === "academy" && game.mission.id === "m10" && game.missionPassed,
      btn = byId("btn-share-img"),
      name = cert ? "candle-certificate.png" : `candle-${game.mode === "daily" ? game.number : game.mode}${game.hard ? "-hard" : ""}.png`;
    // the picture shows the whole game, also when it is made in the middle of a replay
    const at = reviewIndex;
    reviewIndex = null;
    let cv;
    try {
      cv = cert ? buildCertCanvas() : buildShareCanvas();
    } catch {
      return flashBtn(btn, "img_failed");
    } finally {
      reviewIndex = at;
    }
    cv.toBlob(async (blob) => {
      if (!blob) return flashBtn(btn, "img_failed");
      const file = new File([blob], name, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: shareText() });
          return;
        } catch {
          /* cancelled */
        }
      }
      download(blob, name);
      if (previewURL) URL.revokeObjectURL(previewURL);
      dom.sharePreview.src = previewURL = URL.createObjectURL(blob);
      dom.sharePreview.hidden = false;
      flashBtn(btn, "img_saved");
    }, "image/png");
  }

  /* ---------------- Time to the next daily ---------------- */
  function startCountdown() {
    if (countdownTimer) window.clearInterval(countdownTimer);
    const tick = () => {
      const now = new Date(),
        left = Math.max(0, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now),
        pad = (x) => String(Math.floor(x)).padStart(2, "0");
      dom.countdown.textContent = `${pad(left / 3600000)}:${pad((left % 3600000) / 60000)}:${pad((left % 60000) / 1000)}`;
      // midnight has passed: the finished puzzle gives way to the new one
      if (game && game.mode === "daily" && game.finished && !academyListOpen && !dom.stats.open && !dom.help.open && puzzleNumberFor(now) !== game.number) {
        closeAllModals();
        startDaily();
      }
    };
    tick();
    countdownTimer = window.setInterval(tick, 1000);
  }

  /* ---------------- Statistics window ---------------- */
  function renderHeatmap(st) {
    const wrap = byId("heatmap"),
      DAYS = 84,
      today = startOfDay(new Date()),
      todayN = puzzleNumberFor(today),
      start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (DAYS - 1)),
      offset = (start.getDay() + 6) % 7; // weeks start on Monday
    wrap.textContent = "";
    let col = null;
    for (let d = -offset; d < DAYS; d++) {
      if ((d + offset) % 7 === 0) col = wrap.appendChild(el("div", "heat__col"));
      if (d < 0) {
        col.appendChild(el("div", "hc void"));
        continue;
      }
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d),
        n = puzzleNumberFor(day),
        sc = st.history[n];
      const cell = col.appendChild(el("div", "hc" + (sc == null ? "" : sc >= 6 ? " w1" : sc >= 4 ? " w0" : sc >= 2 ? " l0" : " l1") + (n === todayN ? " today" : "")));
      cell.title = `${day.toLocaleDateString(prefs.lang === "pl" ? "pl-PL" : "en-US")}: ${sc != null ? sc + "/6" : t("heat_none")}`;
    }
    const legend = byId("heat-legend");
    legend.textContent = "";
    for (const [cls, label] of [["", t("heat_none")], ["l1", "0\u20131"], ["l0", "2\u20133"], ["w0", "4\u20135"], ["w1", "6"]]) {
      const s = legend.appendChild(el("span"));
      s.appendChild(el("i", "hc " + cls));
      s.appendChild(document.createTextNode(label));
    }
  }

  function renderIndAcc(st) {
    const keys = ALL_INDS.filter((k) => st.readsByKey[k] && st.readsByKey[k].t > 0),
      list = byId("ind-acc-list"),
      tip = byId("acc-tip");
    byId("ind-acc").hidden = statsView !== "hard" || keys.length === 0;
    list.textContent = "";
    let weakest = null;
    for (const k of keys) {
      const e = st.readsByKey[k],
        pct = Math.round((e.c / e.t) * 100);
      const row = list.appendChild(el("div", "acc__row" + (pct >= 75 ? " strong" : "")));
      row.appendChild(el("span", "", t("ind_name_" + k)));
      row.appendChild(el("div", "acc__bar")).appendChild(el("i")).style.width = pct + "%";
      row.appendChild(el("span", "", `${pct}% (${e.c}/${e.t})`));
      if (e.t >= 4 && (!weakest || e.c / e.t < weakest.pct)) weakest = { k, pct: e.c / e.t, row };
    }
    tip.hidden = !weakest;
    if (!weakest) return;
    weakest.row.className = "acc__row weak";
    const l = (LESSONS[prefs.lang] || LESSONS.en)[LESSON_FOR_KEY[weakest.k]];
    byId("acc-tip-eyebrow").textContent = t("acc_weak_tip", { name: t("ind_name_" + weakest.k) });
    byId("acc-tip-name").textContent = l[0];
    byId("acc-tip-body").textContent = l[1];
  }

  function renderStats() {
    const hard = statsView === "hard",
      st = hard ? stats.hard : stats.normal;
    byId("st-tab-normal").setAttribute("aria-pressed", String(!hard));
    byId("st-tab-hard").setAttribute("aria-pressed", String(hard));
    byId("st-played").textContent = st.played;
    byId("st-winrate").textContent = winRate(st);
    byId("st-streak").textContent = st.currentStreak;
    byId("st-maxstreak").textContent = st.maxStreak;
    const reads = byId("st-reads");
    reads.hidden = !(hard && st.readsTotal > 0);
    reads.textContent = t("st_reads", { pct: readsPct(st.readsCorrect, st.readsTotal) });
    const exact = byId("st-exact");
    exact.hidden = !st.exact;
    exact.textContent = t("exact_n", { n: st.exact });
    renderIndAcc(st);

    const wrap = byId("dist"),
      most = Math.max(1, ...st.dist),
      now = game && game.mode === "daily" && game.finished && game.hard === hard ? score() : -1;
    wrap.textContent = "";
    for (let i = CONFIG.ROUNDS; i >= 0; i--) {
      const n = st.dist[i] || 0,
        row = wrap.appendChild(el("div", "dist__row" + (i >= CONFIG.PASS ? " is-win" : "") + (i === now ? " is-now" : "")));
      row.appendChild(el("span", "", i));
      row.appendChild(el("div", "dist__track")).appendChild(el("i")).style.width = Math.round((n / most) * 100) + "%";
      row.appendChild(el("span", "", n));
    }
    renderHeatmap(st);
    renderBadges();
    const best = byId("sur-best");
    best.textContent = "";
    for (const [k, label] of [["norm", t("st_normal")], ["hard", "HARD"], ["norm-blitz", "BLITZ"], ["hard-blitz", "HARD + BLITZ"]]) best.appendChild(tile(survival.best[k] || 0, label));
  }
  function openStats() {
    statsView = prefs.hard ? "hard" : "normal";
    renderStats();
    showModal(dom.stats);
  }

  /* ---------------- Export, import ---------------- */
  function doExport() {
    const data = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("candle.")) data[k] = localStorage.getItem(k);
      }
    } catch {
      /* ignore */
    }
    const payload = { app: "candle", v: 1, exported: new Date().toISOString(), data };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const d = new Date();
    const pad = (x) => String(x).padStart(2, "0");
    download(blob, `candle-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`);
    flashBtn($("#btn-export"), "exp_done");
  }

  function doImport(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const payload = JSON.parse(String(reader.result));
        if (!payload || payload.app !== "candle" || !payload.data || typeof payload.data !== "object") {
          flashBtn($("#btn-import"), "imp_fail");
          return;
        }
        if (!window.confirm(t("imp_confirm"))) return;
        for (const k in payload.data) {
          if (k.startsWith("candle.") && typeof payload.data[k] === "string") {
            try {
              JSON.parse(payload.data[k]); // must be valid JSON
              localStorage.setItem(k, payload.data[k]);
            } catch {
              /* skip invalid entries */
            }
          }
        }
        location.reload();
      } catch {
        flashBtn($("#btn-import"), "imp_fail");
      }
    };
    reader.readAsText(file);
  }

  /* ---------------- Windows ---------------- */
  function showModal(dlg) {
    closeAllModals();
    if (typeof dlg.showModal === "function") {
      try {
        dlg.showModal();
        return;
      } catch {
        /* already open */
      }
    }
    dlg.setAttribute("open", "");
  }
  function closeAllModals() {
    [dom.help, dom.stats, dom.result].forEach((d) => {
      if (d.open) {
        if (typeof d.close === "function") d.close();
        else d.removeAttribute("open");
      }
    });
  }

  /* ---------------- Theme, sound, colours ---------------- */
  function tip(node, label) {
    node.title = label;
    node.setAttribute("aria-label", label);
  }
  function applyTheme() {
    const light = prefs.theme === "light";
    document.documentElement.dataset.theme = prefs.theme;
    document.querySelector('meta[name="theme-color"]').content = light ? "#f3f6fb" : "#0a0e16";
    byId("theme-use").setAttribute("href", light ? "#i-moon" : "#i-sun");
    tip(byId("btn-theme"), t(light ? "tt_dark" : "tt_light"));
  }
  function applySound() {
    byId("sound-use").setAttribute("href", prefs.sound ? "#i-sound" : "#i-mute");
    tip(byId("btn-sound"), t(prefs.sound ? "tt_sound_off" : "tt_sound_on"));
  }
  function applyCb() {
    document.documentElement.dataset.cb = prefs.cb ? "1" : "0";
    dom.btnCb.setAttribute("aria-checked", String(prefs.cb));
  }
  function savePrefs() {
    Store.set(KEYS.prefs, prefs);
  }

  /* ---------------- First visit: a short tour ---------------- */
  const TOUR_STEPS = [
    { key: "tour_1", of: () => dom.chartWrap.getBoundingClientRect() },
    {
      key: "tour_2", // the place of the next candle, with room for the move the tour makes
      of: () => {
        const b = dom.chartWrap.getBoundingClientRect(),
          g = view && view.ghost;
        if (!g) return b;
        const y = (k) => b.top + view.yOf(view.last.close + k * view.atr);
        return { left: b.left + g.cx - 34, top: y(1.2) - 32, width: 68, height: y(-1.2) - y(1.2) + 46 };
      },
    },
    { key: "tour_3", of: () => dom.controls.getBoundingClientRect() },
    { key: "tour_4", of: () => byId("tabs").getBoundingClientRect() },
  ];
  let tourStep = 0;
  function startTour() {
    tourStep = 0;
    dom.tour.hidden = false;
    showTourStep();
    window.addEventListener("resize", positionTour);
    window.addEventListener("scroll", positionTour, { passive: true });
    dom.tourNext.focus({ preventScroll: true });
  }
  function endTour() {
    if (dom.tour.hidden) return;
    dom.tour.hidden = true;
    window.removeEventListener("resize", positionTour);
    window.removeEventListener("scroll", positionTour);
    prefs.seenTour = true;
    prefs.seenHelp = true;
    savePrefs();
    window.scrollTo(0, 0);
  }
  function tourNext() {
    tourStep += 1;
    if (tourStep >= TOUR_STEPS.length) endTour();
    else showTourStep();
    if (tourStep === 1) showGesture();
  }
  // the candle goes up, down and back on its own: this is what your finger can do
  function showGesture() {
    if (calm.matches || !view || !view.ghost) return;
    const t0 = performance.now();
    const frame = (now) => {
      const on = !dom.tour.hidden && tourStep === 1 && view.ghost && !live;
      if (on) {
        const a = Math.sin(((now - t0) / 3400) * 2 * Math.PI),
          s = Math.sign(a) * Math.pow(Math.abs(a), 0.7);
        demo = { price: Number(fmtPrice(view.last.close + 1.2 * view.atr * s)), dir: Math.abs(s) < 0.06 ? 0 : Math.sign(s) };
      } else demo = null;
      if (view.ghost && !live) drawNext();
      if (on) window.requestAnimationFrame(frame);
    };
    window.requestAnimationFrame(frame);
  }
  function showTourStep() {
    dom.tourText.textContent = t(TOUR_STEPS[tourStep].key);
    dom.tourNext.textContent = t(tourStep === TOUR_STEPS.length - 1 ? "tour_done" : "tour_next");
    dom.tourCount.textContent = `${tourStep + 1} / ${TOUR_STEPS.length}`;
    const r = TOUR_STEPS[tourStep].of();
    if (r.top < 0 || r.top + r.height > window.innerHeight) window.scrollTo(0, Math.max(0, window.scrollY + r.top - 90));
    positionTour();
  }
  function positionTour() {
    if (dom.tour.hidden) return;
    const r = TOUR_STEPS[tourStep].of(),
      vw = document.documentElement.clientWidth,
      vh = window.innerHeight,
      pad = 5,
      spot = dom.tourSpot.style,
      box = dom.tourBox;
    const x = Math.max(3, r.left - pad),
      y = Math.max(3, r.top - pad),
      x2 = Math.min(vw - 3, r.left + r.width + pad),
      y2 = Math.min(vh - 3, r.top + r.height + pad);
    spot.left = x + "px";
    spot.top = y + "px";
    spot.width = x2 - x + "px";
    spot.height = y2 - y + "px";
    // under the highlighted place, else over it, else inside at its bottom edge
    const bh = box.offsetHeight,
      bw = box.offsetWidth;
    const top = y2 + 14 + bh < vh ? y2 + 14 : y - 14 - bh > 0 ? y - 14 - bh : vh - bh - 18;
    box.style.top = top + "px";
    box.style.left = Math.max(14, Math.min(vw - bw - 14, (x + x2) / 2 - bw / 2)) + "px";
  }

  /* ---------------- Language ---------------- */
  function applyLang() {
    if (live) closeTrade();
    dropPull();
    document.documentElement.lang = prefs.lang;
    document.title = t("doc_title");
    byId("btn-lang").textContent = prefs.lang.toUpperCase();
    // links to the hub carry the language, so gamestheory.org opens in the same one
    $$('a[href^="https://gamestheory.org/"]').forEach((a) => (a.href = "https://gamestheory.org/?lang=" + prefs.lang));
    $$("[data-i18n]").forEach((n) => (n.textContent = t(n.dataset.i18n)));
    $$("[data-i18n-label]").forEach((n) => n.setAttribute("aria-label", t(n.dataset.i18nLabel)));
    $$("[data-i18n-tip]").forEach((n) => tip(n, t(n.dataset.i18nTip)));
    dom.sharePreview.alt = t("res_img_alt");
    // {t-rsi} and {i-heart} in the text stand for a small chart and an icon
    dom.helpBody.innerHTML = t("help_html").replace(/\{((t|i)-[a-z]+)\}/g, (_, id, kind) => `<svg class="${kind === "t" ? "thumb" : "ic"}" aria-hidden="true" focusable="false"><use href="#${id}"></use></svg>`);
    applyTheme();
    applySound();
    announce("");
    if (!game) return;
    updateMetaTitle();
    renderModeBars();
    renderMissionBrief();
    renderCharts();
    renderReads();
    renderProgress();
    renderAsk();
    renderReview();
    renderAnalysis();
    if (academyListOpen) renderAcademyList();
    if (loading) say(t("real_loading"));
    if (dom.result.open) openResult(false);
    if (dom.stats.open) renderStats();
    if (!dom.tour.hidden) showTourStep();
  }

  /* ---------------- Wiring ---------------- */
  function restartCurrentMode() {
    const mode = loading || game.mode;
    if (mode === "daily") startDaily();
    else if (mode === "survival") startSurvival();
    else startPractice();
  }
  // the game left on the table when the academy was opened
  function backToGame(mode) {
    if (loading || !game || game.mode !== mode || game.over || game.finished) return false;
    if (academyListOpen) {
      leaveAcademyList();
      refreshAll();
    }
    return true;
  }
  const toggle = (key, after) => () => {
    prefs[key] = !prefs[key];
    savePrefs();
    after();
  };

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (dom.help.open || dom.stats.open || dom.result.open || academyListOpen || !game || game.finished) return;
    if (!dom.tour.hidden) return e.key === "Escape" ? endTour() : undefined;
    if (e.target.closest && e.target.closest("input, select, textarea")) return;
    const k = e.key.toLowerCase(),
      tag = { 1: 1, 2: 0, 3: -1 }[k];
    if (live) {
      if (!["arrowup", "arrowdown", "b", "s", "enter", " "].includes(k)) return;
      hurry();
    } else if (k === "arrowup" || k === "b") call(true);
    else if (k === "arrowdown" || k === "s") call(false);
    else if (k === "escape" && pull) dropPull();
    else if (k === "escape" && focusKey) {
      focusKey = null;
      return applyFocus();
    } else if (tag !== undefined && !dom.reads.hidden && !busy) tagCursorRead(tag);
    else return;
    e.preventDefault();
  }

  function wire() {
    const on = (id, fn) => byId(id).addEventListener("click", fn);
    dom.bull.addEventListener("click", () => call(true));
    dom.bear.addEventListener("click", () => call(false));
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", hurry);

    // your candle on the chart
    dom.grip.addEventListener("pointerdown", startPull);
    dom.grip.addEventListener("pointermove", movePull);
    dom.grip.addEventListener("pointerup", endPull);
    dom.grip.addEventListener("pointercancel", dropPull);
    dom.grip.addEventListener("keydown", gripKey);
    dom.grip.addEventListener("blur", () => pull && pull.id === null && dropPull());
    // a button under the mouse shows on the chart which way it points
    for (const [b, cls] of [[dom.bull, "lean-up"], [dom.bear, "lean-down"]]) {
      b.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && dom.chartWrap.classList.add(cls));
      b.addEventListener("pointerleave", () => dom.chartWrap.classList.remove(cls));
    }

    dom.tabDaily.addEventListener("click", () => {
      if (game.mode === "daily" && !academyListOpen && !loading) return;
      startDaily();
    });
    dom.tabPractice.addEventListener("click", () => loading === "practice" || backToGame("practice") || startPractice());
    dom.tabSurvival.addEventListener("click", () => loading === "survival" || backToGame("survival") || startSurvival());
    dom.tabAcademy.addEventListener("click", showAcademyList);
    dom.back.addEventListener("click", showAcademyList);
    dom.btnNewChart.addEventListener("click", restartCurrentMode);

    dom.btnHard.addEventListener("click", toggle("hard", restartCurrentMode));
    dom.btnBlitz.addEventListener("click", toggle("blitz", restartCurrentMode));
    dom.btnReal.addEventListener("click", toggle("real", restartCurrentMode));
    dom.btnCb.addEventListener("click", toggle("cb", applyCb));
    on("btn-sound", toggle("sound", () => {
      applySound();
      Sound.play("good");
    }));
    on("btn-theme", () => {
      prefs.theme = prefs.theme === "light" ? "dark" : "light";
      applyTheme();
      savePrefs();
    });
    on("btn-lang", () => {
      prefs.lang = prefs.lang === "pl" ? "en" : "pl";
      savePrefs();
      applyLang();
    });

    dom.levelbar.addEventListener("click", (e) => {
      const b = e.target.closest("[data-level]"),
        lv = b && clampInt(b.dataset.level, 1, LEVELS.length);
      if (!b || lv === prefs.practiceLevel) return;
      prefs.practiceLevel = lv;
      savePrefs();
      startPractice();
    });
    dom.indbar.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ind]");
      if (!b) return;
      const k = b.dataset.ind;
      prefs.indOn[k] = prefs.indOn[k] === false;
      savePrefs();
      delete hardReads[k];
      renderModeBars();
      renderCharts();
      renderReads();
      renderAsk();
      updateCallGate();
      if (reviewing()) renderAnalysis();
    });

    dom.readsList.addEventListener("click", (e) => {
      const b = e.target.closest("[data-dir]");
      if (!b) return;
      const k = b.closest("li").dataset.k;
      readsCursor = readKeys().indexOf(k);
      setRead(k, Number(b.dataset.dir));
    });
    for (const box of [dom.ovl, dom.readsList, dom.anList, dom.anFlat]) wireFocus(box);

    // the crosshair: under the mouse, or under a finger (then it stays for a moment)
    const wrap = dom.chartWrap;
    wrap.addEventListener("pointermove", pointAt);
    wrap.addEventListener("pointerdown", pointAt);
    wrap.addEventListener("pointercancel", unpoint);
    wrap.addEventListener("pointerleave", (e) => {
      window.clearTimeout(crossTimer);
      if (e.pointerType === "mouse") unpoint();
      else crossTimer = window.setTimeout(unpoint, 1800);
    });

    dom.reviewSlider.addEventListener("input", (e) => setReview(Number(e.target.value)));
    dom.reviewPrev.addEventListener("click", () => setReview((reviewIndex == null ? CONFIG.ROUNDS : reviewIndex) - 1));
    dom.reviewNext.addEventListener("click", () => setReview((reviewIndex == null ? CONFIG.ROUNDS : reviewIndex) + 1));

    on("btn-help", () => showModal(dom.help));
    on("btn-how-footer", () => showModal(dom.help));
    on("btn-stats", openStats);
    for (const v of ["normal", "hard"])
      on("st-tab-" + v, () => {
        statsView = v;
        renderStats();
      });
    on("btn-export", doExport);
    on("btn-import", () => byId("import-file").click());
    byId("import-file").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) doImport(f);
      e.target.value = "";
    });
    // a click outside closes a window
    for (const d of [dom.help, dom.stats, dom.result]) d.addEventListener("click", (e) => e.target === d && d.close());

    dom.btnResult.addEventListener("click", () => openResult(false));
    dom.btnAfter.addEventListener("click", () => nextStep().go());
    dom.btnPracticeRes.addEventListener("click", () => nextStep().go());
    on("btn-other-daily", () => {
      prefs.hard = !prefs.hard;
      savePrefs();
      closeAllModals();
      startDaily();
    });
    on("btn-share", () => sendText(byId("btn-share"), shareText()));
    on("btn-share-img", doShareImage);
    on("btn-challenge", () => game.seed && sendText(byId("btn-challenge"), `${t("challenge_text", { s: score() })}\n${shareUrl()}?c=${encodeURIComponent(game.seed)}`));

    dom.tourNext.addEventListener("click", tourNext);
    on("tour-skip", endTour);

    let raf = 0;
    const redraw = () => {
      if (!raf)
        raf = window.requestAnimationFrame(() => {
          raf = 0;
          renderCharts();
          positionTour();
        });
    };
    if ("ResizeObserver" in window) new ResizeObserver(redraw).observe(dom.chartWrap);
    else window.addEventListener("resize", redraw);
  }

  /* ---------------- Service worker, notice about a new version ---------------- */
  function showUpdateToast() {
    const toast = $("#update-toast");
    if (toast) toast.hidden = false;
  }
  function registerSW() {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol !== "https:" && location.hostname !== "localhost") return;
    $("#btn-update").addEventListener("click", () => location.reload());
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("sw.js")
        .then((reg) => {
          // a fresh version finished installing while an old one controls the page
          if (reg.waiting && navigator.serviceWorker.controller) showUpdateToast();
          reg.addEventListener("updatefound", () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener("statechange", () => {
              if (nw.state === "installed" && navigator.serviceWorker.controller) showUpdateToast();
            });
          });
        })
        .catch(() => {});
    });
  }

  /* ---------------- Start ---------------- */
  function init() {
    applyCb();
    wire();
    applyLang();
    backfillHistory();
    byId("app-version").textContent = APP_VERSION;

    // challenge link (?c=<seed>): exactly the friend's chart
    let challengeSeed = null;
    try {
      const c = new URLSearchParams(location.search).get("c");
      if (c && /^[\w.\-]{1,80}$/.test(c)) challengeSeed = c;
    } catch {
      /* ignore */
    }
    if (challengeSeed) startPractice(challengeSeed);
    else startDaily();

    // the first visit: a short tour (not over a challenge or a finished daily)
    if (!prefs.seenTour && !challengeSeed && !game.finished) startTour();
    else if (!prefs.seenHelp) {
      prefs.seenHelp = true;
      savePrefs();
      if (!game.finished) showModal(dom.help);
    }
    registerSW();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
