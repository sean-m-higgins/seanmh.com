export const T = {
  DT: 1 / 120,
  PRESSURE_START: 65,
  PRESSURE_MAX: 100,
  PRESSURE_DRAIN: 4.9,
  PRESSURE_DRAIN_HEAT: 2.1,
  // The late-bout ramp is the hard clock: at full stretch the drain (4.9 + 2.1
  // + 18 = 25/s) outruns even flawless flurry countering (~23.4/s), so every
  // bout ends well inside the leaderboard's 300s plausibility ceiling.
  PRESSURE_DRAIN_TIME: 0.09,
  PRESSURE_DRAIN_TIME_MAX: 18,
  HIT_DAMAGE: 24,
  WHIFF_DAMAGE: 7,
  CLEAN_GAIN: 6,
  PERFECT_GAIN: 9,
  TELEGRAPH_SLOW: 0.88,
  TELEGRAPH_FAST: 0.36,
  DEFENSE_WINDOW_SLOW: 0.48,
  DEFENSE_WINDOW_FAST: 0.22,
  COUNTER_WINDOW_SLOW: 0.36,
  COUNTER_WINDOW_FAST: 0.22,
  PERFECT_MIN: 0.055,
  PERFECT_MAX: 0.135,
  RECOVER_NORMAL: 0.42,
  RECOVER_FLURRY: 0.16,
  RECOVER_HIT: 0.68,
  HEAT_CLEAN: 0.038,
  HEAT_PERFECT: 0.06,
  HEAT_HIT_LOSS: 0.24,
  HEAT_MISS_LOSS: 0.1,
  // Opening-bell easing. The first WARMUP_SECONDS of every bout run at a
  // fraction of the fighter's real heat, so telegraphs stay slow and the
  // defense window stays wide while you learn the reads. It ramps to full
  // difficulty on a clock, identically for every player, so global scores
  // stay directly comparable.
  WARMUP_SECONDS: 30,
  WARMUP_CURVE: 2,
  WARMUP_HEAT_SCALE: 0.4,
  WARMUP_GAIN_SCALE: 0.4,
  // At the bell the defense window covers nearly the whole telegraph, so a fast
  // correct read is never punished as "early" — by far the biggest source of
  // early washouts. It tapers back to the designed window over the warmup.
  WARMUP_WINDOW_FRACTION: 0.95,
  // The counter opening gets the same treatment, widened then eased back.
  WARMUP_COUNTER_BONUS: 1.6,
  SCORE_BASE: 100,
  CHAIN_STEP: 0.2,
  CHAIN_CAP: 4,
  // Counters it takes to put an opponent down, and how long the interlude runs
  // before the next one steps in. The bout clock is stopped throughout.
  KNOCKDOWN_COUNTERS: 10,
  KNOCKDOWN_SECONDS: 2.6,
  // A landed counter leaves him open to follow-ups. The first has whatever is
  // left of his recovery; each one that lands buys the time for the next.
  // Nothing here changes a bout in which nobody follows up.
  COMBO_LENGTH: 4,
  // Punches leave no faster than this. Anything pressed sooner waits its turn.
  COMBO_GAP: 0.14,
  // The beat: seconds since the last punch at which the next lands crisp.
  // Mashing always comes in ahead of it.
  BEAT_MIN: 0.18,
  BEAT_MAX: 0.29,
  COMBO_WINDOW_SLOW: 0.46,
  COMBO_WINDOW_FAST: 0.34,
  COMBO_RECOVER: 0.55,
  // A punch pressed this soon after he starts his next one was meant for the
  // last exchange, unless it is the right answer to this one.
  COMBO_LATE: 0.1,
  // A counter and its follow-ups together can never score more than 600 a
  // punch, which is what the Worker allows.
  FOLLOW_UP_BASE: 50,
  FINISHER_BASE: 100,
  NAMED_BASE: 200,
  // Kept small so that even flawless combinations lose to the late-bout drain.
  FOLLOW_UP_GAIN: 1,
  CRISP_GAIN: 2,
  NAMED_GAIN: 4,
  // Notches a finisher adds toward a knockdown.
  FINISHER_DAMAGE: 1,
  NAMED_DAMAGE: 2,
} as const;
