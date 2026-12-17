const REPO = 'Inam-Ur-Rehman1/sample';
const FOLDER_ID = '1LqnlGl0huVoAzTF8U5LZF9heUDq3V-ND';
const UPLOADED_ID = '1ULHAg2AE9KvPkSbg1z09upJ2HuRwAOwR';
const MAX_AGE_HOURS = 26;                                // only recent renders; older artifacts are ignored
const CHECK_EVERY_MINUTES = 15;                          // a finished render reaches Drive within 15 minutes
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
        const archive = DriveApp.getFolderById(UPLOADED_ID);
        // Verify existing bytes before recovering from a partial upload.
        // JSON first so the uploader always sees metadata by the time video arrives.
        ensureFile_(folder, archive, jsonName, files[jsonName], 'application/json');
        ensureFile_(folder, archive, mp4Name, files[mp4Name], 'video/mp4');
        Logger.log(id + ': delivered to Drive (' + a.name + ')');
      });
      props.setProperty('artifact:' + a.id, new Date().toISOString()); // never handle this artifact again
    });
  } finally {
    lock.releaseLock();
  }
}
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

function digest_(blob) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, blob.getBytes()));
}

function ensureFile_(incoming, archive, name, blob, type) {
  const expected = digest_(blob);
  const found = [];
  [incoming, archive].forEach(function (folder) {
    const matches = folder.getFilesByName(name);
    while (matches.hasNext()) found.push(matches.next());
  });
  if (found.length > 1) throw new Error('Multiple Drive copies of ' + name);
  const file = found[0] || incoming.createFile(blob.setName(name).setContentType(type));
  if (file.getSize() !== blob.getBytes().length || digest_(file.getBlob()) !== expected) {
    throw new Error('Drive checksum mismatch for ' + name);
  }
}

function escape_(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
