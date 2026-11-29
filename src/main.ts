import './style.css';
import { Alerter } from './alerts';
import { Calibrator, loadBaseline, saveBaseline } from './calibration';
import { openCamera, requestWakeLock } from './camera';
import { CALIBRATION_MS, RULES, TICK_MS } from './config';
import { applyStaticStrings, t } from './i18n';
import { PostureJudge } from './judge';
import { Landmarkers } from './landmarkers';
import { computeMetrics } from './metrics';
import { Overlay } from './overlay';
import { isPipSupported, openPip } from './pip';
import {
  loadMutedIssues,
  loadSensitivity,
  loadSoundEnabled,
  saveMutedIssues,
  saveSensitivity,
  saveSoundEnabled,
} from './storage';
import { initTheme } from './theme';
import type { Baseline, Issue, Sensitivity, Verdict } from './types';
import {
  appendLog,
  breakSecondsLeft,
  buildGauges,
  buildMetricsTable,
  describeVerdict,
  getElements,
  ISSUE_ORDER,
  issueLabel,
  readSensitivity,
  readSoundEnabled,
  renderGauges,
  renderMetrics,
  setVerdict,
  writeSensitivity,
  writeSoundEnabled,
} from './ui';

const els = getElements();
const alerter = new Alerter([els.alarmOverlay, els.pipWash]);
const overlay = new Overlay(els.canvas);

let landmarkers: Landmarkers | null = null;
let judge: PostureJudge | null = null;
let calibrator: Calibrator | null = null;
let baseline: Baseline | null = loadBaseline();
let sensitivity: Sensitivity = loadSensitivity();
const muted: Set<Issue> = loadMutedIssues();
let stream: MediaStream | null = null;
let timer: number | null = null;
let lastVerdictAlarm = false;
let lastVerdictBreak = false;
let lastDetectorError: string | null = null;

const running = (): boolean => timer !== null;

function updateStartButton(): void {
  els.start.dataset.i18n = running() ? 'btnPause' : landmarkers ? 'btnResume' : 'btnStart';
  els.start.textContent = t(els.start.dataset.i18n as 'btnPause' | 'btnResume' | 'btnStart');
}

function applyLocale(): void {
  applyStaticStrings();
  buildGauges(els.issues);
  renderGauges(els.issues, null, muted);
  buildMetricsTable(els.metrics);
  updateStartButton();
  if (!landmarkers) {
    setVerdict(els, 'idle', t('statusIdle'));
    els.fps.textContent = t('fpsWaiting');
  } else if (!running()) {
    setVerdict(els, 'idle', t('paused'));
  }
}

function setMuted(issue: Issue, isMuted: boolean): void {
  if (isMuted) muted.add(issue);
  else muted.delete(issue);
  saveMutedIssues(muted);
  judge?.setMuted(muted);
  renderGauges(els.issues, null, muted);
  els.issueSwitches[issue].checked = !isMuted;
  appendLog(els.log, t(isMuted ? 'checkMutedLog' : 'checkUnmutedLog', { name: issueLabel(issue) }));
}

initTheme(els.theme);
applyLocale();
writeSensitivity(els.sensitivity, sensitivity);
alerter.soundEnabled = loadSoundEnabled();
writeSoundEnabled(els.sound, alerter.soundEnabled);
for (const issue of ISSUE_ORDER) els.issueSwitches[issue].checked = !muted.has(issue);
if (baseline) judge = createJudge(baseline);

function createJudge(base: Baseline): PostureJudge {
  const created = new PostureJudge(base, RULES, sensitivity);
  created.setMuted(muted);
  return created;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Open the camera, verify the YOLO server, then start the non-blocking UI loop. */
async function start(): Promise<void> {
  els.start.disabled = true;
  try {
    alerter.enableAudio();
    void alerter.requestNotificationPermission();

    setVerdict(els, 'busy', t('openingCamera'));
    stream = await openCamera();
    els.video.srcObject = stream;
    await els.video.play();
    els.stageHint.hidden = true;
    overlay.resize(els.video.videoWidth, els.video.videoHeight);

    const firstRun = landmarkers === null;
    if (firstRun) {
      landmarkers = await Landmarkers.load(() =>
        setVerdict(els, 'busy', t('loadingModel', { delegate: 'YOLO server' })),
      );
      appendLog(els.log, t('modelLoaded', { delegate: landmarkers.delegate }));
    } else {
      if (baseline) judge = createJudge(baseline);
      appendLog(els.log, t('resumedLog'));
    }
    lastDetectorError = null;
    await requestWakeLock();

    timer = window.setInterval(tick, TICK_MS);
    els.calibrate.disabled = false;
    els.pip.disabled = !isPipSupported();
    setVerdict(els, judge ? 'ok' : 'busy', judge ? t('runningPrevious') : t('runningCalibrate'));
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    els.video.srcObject = null;
    els.stageHint.hidden = false;
    setVerdict(els, 'bad', t('startFailed', { error: errorMessage(error) }));
  } finally {
    els.start.disabled = false;
    updateStartButton();
  }
}

function pause(): void {
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  calibrator = null;
  landmarkers?.setAlerts([]);
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  els.video.srcObject = null;
  els.stageHint.hidden = false;
  els.stageAlert.hidden = true;
  els.calibrate.disabled = true;
  overlay.draw(null, null);
  alerter.reset();
  lastVerdictAlarm = false;
  lastVerdictBreak = false;
  els.stageAlert.classList.remove('stage__alert--break');
  renderGauges(els.issues, null, muted);
  setVerdict(els, 'idle', t('paused'));
  els.fps.textContent = t('fpsWaiting');
  appendLog(els.log, t('pausedLog'));
  updateStartButton();
}

function tick(): void {
  if (!landmarkers || els.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;

  // Returns the last successful frame immediately and uploads the next JPEG in the background.
  const raw = landmarkers.detect(els.video);
  if (!raw) {
    const error = landmarkers.lastError;
    if (error && error !== lastDetectorError) {
      lastDetectorError = error;
      setVerdict(els, 'bad', t('startFailed', { error }));
      appendLog(els.log, error);
    }
    return;
  }
  if (landmarkers.lastError === null) lastDetectorError = null;

  const now = performance.now();
  const metrics = computeMetrics(raw, els.video.videoWidth, els.video.videoHeight);
  els.fps.textContent = raw.fps.toFixed(1).padStart(4, ' ') + ' fps · YOLO';

  if (calibrator) {
    landmarkers.setAlerts([]);
    calibrator.add(metrics);
    setVerdict(els, 'busy', t('calibrating', { pct: Math.round(calibrator.progress(now) * 100) }));
    overlay.draw(metrics, null);
    if (calibrator.isDone(now)) finishCalibration(calibrator);
    return;
  }

  const verdict: Verdict | null = judge ? judge.update(metrics, now) : null;
  landmarkers.setAlerts(
    verdict ? ISSUE_ORDER.filter((issue) => verdict.issues[issue].active) : [],
  );
  overlay.draw(metrics, verdict);
  renderGauges(els.issues, verdict, muted);
  renderMetrics(els.metrics, metrics, baseline, verdict);

  if (!verdict) return;
  const inBreak = verdict.breakLeftMs !== null;
  const message = inBreak ? t('lookAwayBreak', { seconds: breakSecondsLeft(verdict) }) : describeVerdict(verdict);
  alerter.apply(verdict, message, now);
  els.stageAlert.hidden = !verdict.alarm && !inBreak;
  els.stageAlert.classList.toggle('stage__alert--break', inBreak);
  if (!els.stageAlert.hidden && els.stageAlert.textContent !== message) els.stageAlert.textContent = message;

  if (verdict.alarm !== lastVerdictAlarm) {
    appendLog(els.log, verdict.alarm ? t('alarmLog', { message }) : t('recoveredLog'));
    lastVerdictAlarm = verdict.alarm;
  }
  if (inBreak !== lastVerdictBreak) {
    appendLog(els.log, inBreak ? t('lookAwayBreakStartedLog') : t('lookAwayBreakEndedLog'));
    lastVerdictBreak = inBreak;
  }
  if (inBreak) setVerdict(els, 'ok', message);
  else if (!metrics) setVerdict(els, 'idle', t('noFace'));
  else if (verdict.alarm) setVerdict(els, 'bad', t('adjust', { message }));
  else setVerdict(els, 'ok', t('postureGood'));
}

function finishCalibration(current: Calibrator): void {
  calibrator = null;
  const result = current.finish();
  if (!result) {
    setVerdict(els, 'bad', t('calibrationFailed'));
    appendLog(els.log, t('calibrationFailedLog'));
    return;
  }
  baseline = result;
  saveBaseline(result);
  judge = createJudge(result);
  lastVerdictAlarm = false;
  lastVerdictBreak = false;
  setVerdict(els, 'ok', t('calibrationDone'));
  const shoulders = result.shoulders
    ? t('calibrationShoulders', {
        torso: result.shoulders.torsoRatio.toFixed(2),
        tilt: result.shoulders.tilt.toFixed(1),
      })
    : t('calibrationNoShoulders');
  appendLog(
    els.log,
    t('calibrationLog', {
      ipd: result.ipd.toFixed(1),
      pitch: result.pitch === null ? 'unavailable' : result.pitch.toFixed(1),
      roll: result.roll.toFixed(1),
      shoulders,
    }),
  );
}

els.start.addEventListener('click', () => {
  if (running()) pause();
  else void start();
});

els.calibrate.addEventListener('click', () => {
  calibrator = new Calibrator(performance.now(), CALIBRATION_MS);
  appendLog(els.log, t('calibrationStarted'));
});

els.pip.addEventListener('click', () => {
  els.pip.disabled = true;
  openPip(els.panel, () => {
    els.pip.disabled = false;
  }).catch((error: unknown) => {
    appendLog(els.log, t('pipFailed', { error: errorMessage(error) }));
    els.pip.disabled = false;
  });
});

els.sensitivity.addEventListener('change', () => {
  const value = readSensitivity(els.sensitivity);
  if (!value) return;
  sensitivity = value;
  saveSensitivity(value);
  judge?.setSensitivity(value);
  const level = {
    low: t('sensitivityLow'),
    normal: t('sensitivityNormal'),
    high: t('sensitivityHigh'),
  }[value];
  appendLog(els.log, t('sensitivityLog', { level }));
});

els.sound.addEventListener('change', () => {
  alerter.soundEnabled = readSoundEnabled(els.sound);
  saveSoundEnabled(alerter.soundEnabled);
});

for (const issue of ISSUE_ORDER) {
  const input = els.issueSwitches[issue];
  input.addEventListener('change', () => setMuted(issue, !input.checked));
}

document.addEventListener('visibilitychange', () => {
  appendLog(els.log, document.hidden ? t('wentBackground') : t('cameForeground'));
  if (!document.hidden) void requestWakeLock();
});
