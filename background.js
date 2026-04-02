const TIMER_ALARM = "aps-time-timer";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error) => {
      console.error("Ap's time background error:", error);
      sendResponse({ ok: false, error: String(error?.message || error) });
    });

  return true;
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== TIMER_ALARM) {
    return;
  }

  await chrome.storage.local.set({
    timerRunning: false,
    timerEndAt: 0,
    timerRemainingMs: 0,
    timerFinished: true
  });

  chrome.notifications.create({
    type: "basic",
    iconUrl: chrome.runtime.getURL("icon-128.png"),
    title: "Ap's time",
    message: "Your timer has finished.",
    priority: 2
  });

  chrome.runtime.sendMessage({ type: "TIMER_FINISHED" }).catch(() => {
    // Popup may not be open.
  });
});

async function handleMessage(message) {
  if (!message?.type) {
    return {};
  }

  if (message.type === "START_TIMER") {
    const durationMs = Math.max(0, Number(message.durationMs || 0));
    if (durationMs <= 0) {
      throw new Error("Timer duration must be greater than zero.");
    }

    const endAt = Date.now() + durationMs;
    await chrome.alarms.clear(TIMER_ALARM);
    await chrome.alarms.create(TIMER_ALARM, { when: endAt });

    await chrome.storage.local.set({
      timerRunning: true,
      timerEndAt: endAt,
      timerRemainingMs: durationMs,
      timerFinished: false
    });

    return { state: { running: true, endAt, remainingMs: durationMs, finished: false } };
  }

  if (message.type === "PAUSE_TIMER") {
    const state = await getTimerState();
    const remainingMs = state.running ? Math.max(0, state.endAt - Date.now()) : state.remainingMs;

    await chrome.alarms.clear(TIMER_ALARM);
    await chrome.storage.local.set({
      timerRunning: false,
      timerEndAt: 0,
      timerRemainingMs: remainingMs,
      timerFinished: false
    });

    return { state: { running: false, endAt: 0, remainingMs, finished: false } };
  }

  if (message.type === "RESET_TIMER") {
    await chrome.alarms.clear(TIMER_ALARM);
    await chrome.storage.local.set({
      timerRunning: false,
      timerEndAt: 0,
      timerRemainingMs: 0,
      timerFinished: false
    });

    return { state: { running: false, endAt: 0, remainingMs: 0, finished: false } };
  }

  if (message.type === "GET_TIMER_STATE") {
    const state = await getTimerState();
    return { state };
  }

  if (message.type === "CONSUME_TIMER_FINISHED") {
    const { timerFinished = false } = await chrome.storage.local.get("timerFinished");
    if (timerFinished) {
      await chrome.storage.local.set({ timerFinished: false });
    }
    return { finished: timerFinished };
  }

  return {};
}

async function getTimerState() {
  const {
    timerRunning = false,
    timerEndAt = 0,
    timerRemainingMs = 0,
    timerFinished = false
  } = await chrome.storage.local.get([
    "timerRunning",
    "timerEndAt",
    "timerRemainingMs",
    "timerFinished"
  ]);

  if (timerRunning) {
    const remainingMs = Math.max(0, timerEndAt - Date.now());

    if (remainingMs === 0) {
      await chrome.alarms.clear(TIMER_ALARM);
      await chrome.storage.local.set({
        timerRunning: false,
        timerEndAt: 0,
        timerRemainingMs: 0,
        timerFinished: true
      });
      return { running: false, endAt: 0, remainingMs: 0, finished: true };
    }

    return { running: true, endAt: timerEndAt, remainingMs, finished: timerFinished };
  }

  return {
    running: false,
    endAt: 0,
    remainingMs: Math.max(0, Number(timerRemainingMs || 0)),
    finished: timerFinished
  };
}
