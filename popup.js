const els = {
  body: document.body,
  themeToggle: document.getElementById("themeToggle"),
  timerTab: document.getElementById("timerTab"),
  stopwatchTab: document.getElementById("stopwatchTab"),
  timerPanel: document.getElementById("timerPanel"),
  stopwatchPanel: document.getElementById("stopwatchPanel"),
  timerDisplay: document.getElementById("timerDisplay"),
  stopwatchDisplay: document.getElementById("stopwatchDisplay"),
  hInput: document.getElementById("hoursInput"),
  mInput: document.getElementById("minutesInput"),
  sInput: document.getElementById("secondsInput"),
  timerStartPause: document.getElementById("timerStartPause"),
  timerReset: document.getElementById("timerReset"),
  stopwatchStartPause: document.getElementById("stopwatchStartPause"),
  stopwatchReset: document.getElementById("stopwatchReset"),
  doneModal: document.getElementById("doneModal"),
  dismissModal: document.getElementById("dismissModal")
};

const timerState = {
  running: false,
  endAt: 0,
  remainingMs: 0,
  intervalId: null
};

const stopwatchState = {
  elapsedMs: 0,
  running: false,
  startTs: 0,
  intervalId: null
};

init();

async function init() {
  await loadTheme();
  bindEvents();
  await syncTimerState();
  renderStopwatch();
}

function bindEvents() {
  els.themeToggle.addEventListener("click", toggleTheme);

  els.timerTab.addEventListener("click", () => switchMode("timer"));
  els.stopwatchTab.addEventListener("click", () => switchMode("stopwatch"));

  [els.hInput, els.mInput, els.sInput].forEach((input) => {
    input.addEventListener("input", () => {
      clampInput(input);
      if (!timerState.running) {
        timerState.remainingMs = getInputDurationMs();
        renderTimer();
      }
    });
  });

  els.timerStartPause.addEventListener("click", onTimerStartPause);
  els.timerReset.addEventListener("click", resetTimer);

  els.stopwatchStartPause.addEventListener("click", onStopwatchStartPause);
  els.stopwatchReset.addEventListener("click", resetStopwatch);

  els.dismissModal.addEventListener("click", hideDoneModal);

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "TIMER_FINISHED") {
      stopTimerRenderLoop();
      timerState.running = false;
      timerState.endAt = 0;
      timerState.remainingMs = 0;
      els.timerStartPause.textContent = "Start";
      renderTimer();
      showDoneModal();
    }
  });
}

function switchMode(mode) {
  const timerActive = mode === "timer";

  els.timerTab.classList.toggle("active", timerActive);
  els.stopwatchTab.classList.toggle("active", !timerActive);
  els.timerTab.setAttribute("aria-selected", String(timerActive));
  els.stopwatchTab.setAttribute("aria-selected", String(!timerActive));
  els.timerPanel.classList.toggle("active", timerActive);
  els.stopwatchPanel.classList.toggle("active", !timerActive);
}

async function loadTheme() {
  const { theme = "dark" } = await chrome.storage.local.get("theme");
  applyTheme(theme);
}

function applyTheme(theme) {
  const isLight = theme === "light";
  els.body.dataset.theme = isLight ? "light" : "dark";
  els.themeToggle.textContent = isLight ? "Dark" : "Light";
}

async function toggleTheme() {
  const nextTheme = els.body.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
  await chrome.storage.local.set({ theme: nextTheme });
}

function clampInput(input) {
  const min = Number(input.min || 0);
  const max = Number(input.max || 999);
  const value = Number(input.value || 0);
  const clamped = Math.max(min, Math.min(max, Number.isNaN(value) ? min : value));
  input.value = String(clamped);
}

function getInputDurationMs() {
  const h = Number(els.hInput.value || 0);
  const m = Number(els.mInput.value || 0);
  const s = Number(els.sInput.value || 0);
  return (h * 3600 + m * 60 + s) * 1000;
}

function setInputsFromMs(ms) {
  const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;

  els.hInput.value = String(Math.min(23, h));
  els.mInput.value = String(m);
  els.sInput.value = String(s);
}

async function onTimerStartPause() {
  if (timerState.running) {
    const result = await sendRuntimeMessage({ type: "PAUSE_TIMER" });
    applyTimerState(result.state);
    return;
  }

  const durationMs = timerState.remainingMs > 0 ? timerState.remainingMs : getInputDurationMs();
  if (durationMs <= 0) {
    return;
  }

  const result = await sendRuntimeMessage({ type: "START_TIMER", durationMs });
  applyTimerState(result.state);
}

async function resetTimer() {
  await sendRuntimeMessage({ type: "RESET_TIMER" });
  stopTimerRenderLoop();
  timerState.running = false;
  timerState.endAt = 0;
  timerState.remainingMs = getInputDurationMs();
  els.timerStartPause.textContent = "Start";
  renderTimer();
}

function startTimerRenderLoop() {
  stopTimerRenderLoop();
  timerState.intervalId = window.setInterval(() => {
    timerState.remainingMs = Math.max(0, timerState.endAt - Date.now());
    renderTimer();

    if (timerState.remainingMs === 0) {
      stopTimerRenderLoop();
      timerState.running = false;
      timerState.endAt = 0;
      els.timerStartPause.textContent = "Start";
    }
  }, 200);
}

function stopTimerRenderLoop() {
  if (timerState.intervalId !== null) {
    window.clearInterval(timerState.intervalId);
    timerState.intervalId = null;
  }
}

function applyTimerState(state) {
  timerState.running = Boolean(state?.running);
  timerState.endAt = Number(state?.endAt || 0);
  timerState.remainingMs = Math.max(0, Number(state?.remainingMs || 0));

  els.timerStartPause.textContent = timerState.running ? "Pause" : "Start";

  if (timerState.running) {
    startTimerRenderLoop();
  } else {
    stopTimerRenderLoop();
  }

  renderTimer();
}

async function syncTimerState() {
  const stateResult = await sendRuntimeMessage({ type: "GET_TIMER_STATE" });
  applyTimerState(stateResult.state || {});

  if (!timerState.running && timerState.remainingMs === 0) {
    timerState.remainingMs = getInputDurationMs();
    renderTimer();
  }

  if (!timerState.running && timerState.remainingMs > 0) {
    setInputsFromMs(timerState.remainingMs);
  }

  const finishedResult = await sendRuntimeMessage({ type: "CONSUME_TIMER_FINISHED" });
  if (finishedResult.finished) {
    showDoneModal();
  }
}

async function sendRuntimeMessage(message) {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok) {
    throw new Error(response?.error || "Unknown extension error.");
  }
  return response;
}

function onStopwatchStartPause() {
  if (stopwatchState.running) {
    pauseStopwatch();
  } else {
    startStopwatch();
  }
}

function startStopwatch() {
  stopwatchState.running = true;
  stopwatchState.startTs = Date.now() - stopwatchState.elapsedMs;
  els.stopwatchStartPause.textContent = "Pause";

  stopwatchState.intervalId = window.setInterval(() => {
    stopwatchState.elapsedMs = Date.now() - stopwatchState.startTs;
    renderStopwatch();
  }, 80);
}

function pauseStopwatch() {
  stopwatchState.running = false;
  if (stopwatchState.intervalId !== null) {
    window.clearInterval(stopwatchState.intervalId);
    stopwatchState.intervalId = null;
  }
  els.stopwatchStartPause.textContent = "Start";
}

function resetStopwatch() {
  pauseStopwatch();
  stopwatchState.elapsedMs = 0;
  renderStopwatch();
}

function showDoneModal() {
  els.doneModal.classList.add("show");
  els.doneModal.setAttribute("aria-hidden", "false");
}

function hideDoneModal() {
  els.doneModal.classList.remove("show");
  els.doneModal.setAttribute("aria-hidden", "true");
}

function renderTimer() {
  els.timerDisplay.textContent = formatMs(timerState.remainingMs);
}

function renderStopwatch() {
  els.stopwatchDisplay.textContent = formatMs(stopwatchState.elapsedMs);
}

function formatMs(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds].map((n) => String(n).padStart(2, "0")).join(":");
}
