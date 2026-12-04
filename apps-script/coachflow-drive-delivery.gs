/**
 * CoachFlow Studio — daily Google Drive delivery (Google Apps Script, script.google.com).
 *
 * Replaces the Claude chat task: runs on its own in Google's cloud, no chat / laptop / Claude needed.
 * Every 15 minutes it looks at GitHub Actions for a new "daily-video-N" artifact (one race video every 4 hours), checks
 * the licence line, and saves <video-id>.json and then <video-id>.mp4 into Drive "Video Studio/coachflow-studio" —
 * each artifact only once, so every video is in Drive well before your YouTube uploader's next run (this script never
 * touches YouTube and doesn't change your uploader).
 *
 * IT IS ALSO THE RENDER CLOCK: GitHub's own schedule never fired for this repo, so each check starts the current 4-hour
 * slot's render when no run has started 5 minutes into the slot. That needs the token's "Actions: Read and write"
 * (github.com/settings/personal-access-tokens → CoachFlow Drive delivery → Repository permissions → Actions).
 *
 * ALREADY INSTALLED? Switch to the 15-minute check WITHOUT re-running setup (setup marks pending videos as handled):
 * replace the code with this file → Save → choose `useFastDelivery` → Run. Or: Triggers (alarm clock) → deliverDailyVideo
 * → edit → Minutes timer → Every 15 minutes → Save.
 *
 * ONE-TIME SETUP (5 minutes)
 * 1. GitHub token (read-only): github.com/settings/personal-access-tokens/new → name "CoachFlow Drive delivery" →
 *    longest expiration → Repository access: Only select repositories → "sample" → Repository permissions →
 *    Actions: Read and write → Generate token → copy it. Never paste it into a chat.
 * 2. script.google.com (same account as your YouTube uploader) → New project → name it "CoachFlow Drive delivery" →
 *    replace the code with this file → Save.
 * 3. Project Settings (⚙) → Script Properties → Add script property: GITHUB_TOKEN = <the token> → Save.
 * 4. Choose `setup` in the toolbar → Run → allow access. It remembers the current videos as "already handled"
 *    (so nothing old is re-sent) and creates the 15-minute trigger. From the next render on, videos arrive on their own.
 *
 * Check it any time: Executions (list icon) shows each run's log.
 */

const REPO = 'Inam-Ur-Rehman1/sample'; // the Stickman Finance repo (2026-12-04)
// Stickman Finance (2026-12-04): paste this channel's own Drive folder id here before running setup(). Until then
// DriveApp.getFolderById fails, so nothing is ever delivered into the old channel's folder by mistake.
const FOLDER_ID = 'PASTE_FINANCE_DRIVE_FOLDER_ID';
const MAX_AGE_HOURS = 26;                                // only recent renders; older artifacts are ignored
const CHECK_EVERY_MINUTES = 15;                          // a finished render reaches Drive within 15 minutes
const WORKFLOW = 'daily-forever-render.yml';             // the 4-hour render (GitHub's own cron is unreliable)
const SLOT_HOURS = 4, START_AFTER_MINUTES = 5;           // slots start 00/04/08/12/16/20 UTC

/** Run once on a fresh install: marks the current artifacts as handled and creates the 15-minute trigger. */
function setup() {
  if (!token_()) throw new Error('Add the GITHUB_TOKEN script property first (Project Settings → Script Properties).');
  const props = PropertiesService.getScriptProperties();
  const existing = listArtifacts_();
  existing.forEach(function (a) { props.setProperty('artifact:' + a.id, 'before-setup'); });
  replaceTrigger_();
  Logger.log('Ready: GitHub connection works (' + existing.length + ' current artifact(s) marked as already handled), ' +
             'Drive folder "' + DriveApp.getFolderById(FOLDER_ID).getName() + '" found, ' + CHECK_EVERY_MINUTES + '-minute trigger created.');
}

/** Safe any time: switches the check to every 15 minutes and keeps every pending video (unlike setup). */
function useFastDelivery() {
  replaceTrigger_();
  Logger.log('Delivery now checks GitHub every ' + CHECK_EVERY_MINUTES + ' minutes; pending videos are untouched.');
}

function replaceTrigger_() {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'deliverDailyVideo'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('deliverDailyVideo').timeBased().everyMinutes(CHECK_EVERY_MINUTES).create();
}

/** Every 15 minutes: start a missed render, then deliver each new licensed daily video (.json first, then .mp4) — once. */
function deliverDailyVideo() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // the previous run is still busy
  try {
    const props = PropertiesService.getScriptProperties();
    startMissedRender_(props);
    const cutoff = Date.now() - MAX_AGE_HOURS * 3600 * 1000;
    const fresh = listArtifacts_().filter(function (a) {
      return !props.getProperty('artifact:' + a.id) && new Date(a.created_at).getTime() >= cutoff;
    });
    if (!fresh.length) { Logger.log('No new daily video.'); return; }
    const folder = DriveApp.getFolderById(FOLDER_ID);
    fresh.forEach(function (a) {
      const files = download_(a);
      const licence = files['voice-licence.txt'] ? files['voice-licence.txt'].getDataAsString() : '';
      Object.keys(files).filter(function (n) { return /\.mp4$/i.test(n); }).forEach(function (mp4Name) {
        const id = mp4Name.replace(/\.mp4$/i, '');
        const jsonName = id + '.json';
        if (!new RegExp('^' + escape_(id) + ' commercial:', 'm').test(licence)) { Logger.log(id + ': skipped — voice licence not verified'); return; }
        if (!files[jsonName]) { Logger.log(id + ': skipped — no matching .json'); return; }
        if (inFolderTree_(folder, mp4Name)) { Logger.log(id + ': already in Drive'); return; }
        folder.createFile(files[jsonName].setName(jsonName).setContentType('application/json')); // .json FIRST
        folder.createFile(files[mp4Name].setName(mp4Name).setContentType('video/mp4'));
        Logger.log(id + ': delivered to Drive (' + a.name + ')');
      });
      props.setProperty('artifact:' + a.id, new Date().toISOString()); // never handle this artifact again
    });
  } finally {
    lock.releaseLock();
  }
}

/**
 * The render clock. GitHub's scheduled runs proved unreliable (none fired on 2026-12-02/03), so every check also makes
 * sure the current 4-hour slot's render has started: if no "Daily forever render" run exists since the slot began
 * (+5 min), it starts one (workflow_dispatch on main). The workflow's own one-per-slot check stops any duplicate.
 * Needs the token's "Actions: Read and write"; with read-only it only logs a note and delivery carries on.
 */
function startMissedRender_(props) {
  try {
    const now = new Date(Date.now());
    const slotStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
                               Math.floor(now.getUTCHours() / SLOT_HOURS) * SLOT_HOURS);
    if (now.getTime() - slotStart < START_AFTER_MINUTES * 60e3) return;
    const slot = new Date(slotStart).toISOString().slice(0, 13); // e.g. 2026-12-03T08
    if (props.getProperty('started:' + slot)) return;
    const base = 'https://api.github.com/repos/' + REPO + '/actions/workflows/' + WORKFLOW;
    const runs = JSON.parse(gh_(base + '/runs?per_page=1&created=' + encodeURIComponent('>=' + new Date(slotStart).toISOString())).getContentText());
    if ((runs.total_count || 0) > 0) { props.setProperty('started:' + slot, 'github'); return; }
    const res = gh_(base + '/dispatches', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ ref: 'main' }) });
    if (res.getResponseCode() !== 204) throw new Error('HTTP ' + res.getResponseCode());
    props.setProperty('started:' + slot, new Date(Date.now()).toISOString());
    Logger.log('Started the render for slot ' + slot + ' UTC (no run had started).');
  } catch (e) {
    Logger.log('Could not start a missed render: ' + e.message + ' — give the token "Actions: Read and write" ' +
               '(github.com/settings/personal-access-tokens → CoachFlow Drive delivery → Actions). Delivery continues.');
  }
}

// ── helpers ─────────────────────────────────────────────────────────────────────────────────────────────────────────
function token_() {
  return PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
}

function gh_(url, opts) {
  const res = UrlFetchApp.fetch(url, Object.assign({
    headers: { Authorization: 'Bearer ' + token_(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    muteHttpExceptions: true
  }, opts || {}));
  const code = res.getResponseCode();
  if (code === 401 || code === 403 || code === 404) {
    let why = '';
    try { why = JSON.parse(res.getContentText()).message || ''; } catch (e) { /* not JSON */ }
    const fix = code === 401 ? 'The token is wrong or expired — create a new one and replace the GITHUB_TOKEN property.'
      : code === 403 ? 'The token can see the repository but lacks "Actions: Read" — edit the token at github.com/settings/personal-access-tokens and add Actions → Read.'
      : 'The token cannot see the repository — edit the token: Repository access → Only select repositories → "sample".';
    throw new Error('GitHub refused the request (HTTP ' + code + (why ? ': ' + why : '') + '). ' + fix);
  }
  return res;
}

function listArtifacts_() {
  const res = gh_('https://api.github.com/repos/' + REPO + '/actions/artifacts?per_page=30');
  if (res.getResponseCode() !== 200) throw new Error('GitHub artifacts list failed: HTTP ' + res.getResponseCode());
  return (JSON.parse(res.getContentText()).artifacts || []).filter(function (a) {
    return a.name.indexOf('daily-video-') === 0 && !a.expired;
  });
}

/** The artifact zip: GitHub answers with a short-lived signed link, fetched without the token. Returns {name: blob}. */
function download_(a) {
  const res = gh_(a.archive_download_url, { followRedirects: false });
  const h = res.getAllHeaders();
  const link = h.Location || h.location;
  const zip = link ? UrlFetchApp.fetch(link).getBlob() : res.getBlob();
  const out = {};
  Utilities.unzip(zip.setContentType('application/zip')).forEach(function (b) { out[b.getName().split('/').pop()] = b; });
  return out;
}

/** True when a file with this name is in the folder or one level below it (e.g. "Uploaded"). */
function inFolderTree_(folder, name) {
  if (folder.getFilesByName(name).hasNext()) return true;
  const subs = folder.getFolders();
  while (subs.hasNext()) {
    if (subs.next().getFilesByName(name).hasNext()) return true;
  }
  return false;
}

function escape_(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
