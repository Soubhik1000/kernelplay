// export class Time {
//   static delta = 0;
//   static fps = 0;
//   static _lastFpsTime = 0;
//   static _frames = 0;

//   static update(delta, time) {
//     Time.delta = delta;
//     Time._frames++;

//     if (time - Time._lastFpsTime >= 1000) {
//       Time.fps = Time._frames;
//       Time._frames = 0;
//       Time._lastFpsTime = time;
//     }
//   }
// }

export class Time {
  // Core deltas (seconds)
  static delta = 0;               // Alias for deltaTime (keeps backwards compatibility)
  static deltaTime = 0;           // Scaled dt (affected by timeScale)
  static unscaledDeltaTime = 0;   // Raw clamped dt (unaffected by timeScale)
  static fixedDeltaTime = 1 / 60; // Base fixed physics step

  // Elapsed time (seconds)
  static time = 0;                // Total scaled game time
  static unscaledTime = 0;        // Total real elapsed time

  // Time scale & stats
  static timeScale = 1.0;         // 1 = normal, 0.5 = slow-mo, 0 = paused
  static maxDeltaTime = 0.1;      // Prevents huge jumps on tab switches
  static fps = 0;
  static frameCount = 0;

  static _lastFpsTime = 0;
  static _frames = 0;

  static update(scaledDt, unscaledDt, now = performance.now()) {
    // Fallback if someone calls update(dt, now) with 2 args
    if (unscaledDt === undefined && typeof scaledDt === "number") {
      unscaledDt = scaledDt;
      scaledDt = unscaledDt * Time.timeScale;
    }

    const clampedUnscaled = Math.min(Math.max(0, unscaledDt), Time.maxDeltaTime);
    const clampedScaled = Math.max(0, scaledDt);

    Time.unscaledDeltaTime = clampedUnscaled;
    Time.deltaTime = clampedScaled;
    Time.delta = clampedScaled;

    Time.unscaledTime += clampedUnscaled;
    Time.time += clampedScaled;

    Time.frameCount++;
    Time._frames++;

    if (now - Time._lastFpsTime >= 1000) {
      Time.fps = Time._frames;
      Time._frames = 0;
      Time._lastFpsTime = now;
    }
  }

  static setTimeScale(scale) {
    Time.timeScale = Math.max(0, scale);
  }

  static pause() {
    Time.timeScale = 0;
  }

  static resume() {
    Time.timeScale = 1.0;
  }
}
