/**
 * Website enquiries → the "contact" Google Sheet + an email to cnwcom@gmail.com.
 * Paste into the sheet's Extensions → Apps Script, set the SECRET script property, deploy as a web app.
 * The website's /api/enquiry route POSTs each validated enquiry here (server to server; the URL is never sent to browsers).
 */
const NOTIFY = 'cnwcom@gmail.com';
const HEAD = ['Received', 'Reference', 'Type', 'Name', 'Company', 'Phone', 'Email', 'City', 'Buyer', 'Timeline', 'Models & quantities', 'Message', 'Other brand', 'Old model'];
const KIND = { quote: 'Quote request', contact: 'Enquiry', 'cross-reference': 'Cross-reference request', 'vendor-kit': 'Vendor kit request' };

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'bad request' }); }
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret || d.secret !== secret) return out({ ok: false, error: 'forbidden' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sh.getLastRow() === 0) {
      sh.appendRow(HEAD);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, HEAD.length).setFontWeight('bold');
    }
    const models = (d.lines || []).map(function (l) { return l.model + ' × ' + l.qty + (l.note ? ' (' + l.note + ')' : ''); }).join('\n');
    const row = [new Date(d.at || Date.now()), d.ref, KIND[d.kind] || d.kind, d.name, d.company, d.phone, d.email, d.city, d.buyer, d.timeline, models, d.message, d.brand, d.oldModel];
    sh.appendRow(row.map(cell));
  } finally {
    lock.releaseLock();
  }

  const label = KIND[d.kind] || 'Enquiry';
  const body = [
    label + ' from the website — reference ' + d.ref,
    '',
    'Name: ' + (d.name || ''),
    d.company ? 'Company: ' + d.company : '',
    d.phone ? 'Phone: ' + d.phone : '',
    d.email ? 'Email: ' + d.email : '',
    d.city ? 'City: ' + d.city : '',
    d.buyer ? 'Buyer type: ' + d.buyer : '',
    d.timeline ? 'Timeline: ' + d.timeline : '',
    (d.lines || []).length ? '\nModels:\n' + d.lines.map(function (l) { return '• ' + l.model + ' × ' + l.qty + (l.note ? ' (' + l.note + ')' : ''); }).join('\n') : '',
    d.brand || d.oldModel ? '\nReplacing: ' + [d.brand, d.oldModel].filter(String).join(' ') : '',
    d.message ? '\nMessage:\n' + d.message : '',
    '',
    'Saved to the sheet: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl(),
  ].filter(function (x) { return x !== ''; }).join('\n');
  const mail = { to: NOTIFY, subject: label + ' ' + d.ref + ' — ' + d.name + (d.company ? ' (' + d.company + ')' : ''), body: body, name: 'Cables & Wireless website' };
  if (d.email) mail.replyTo = d.email;
  MailApp.sendEmail(mail);

  return out({ ok: true, ref: d.ref });
}

// Text that starts with = + - @ is stored as plain text, so a submitted value can never run as a sheet formula.
function cell(v) {
  if (v instanceof Date) return v;
  v = v == null ? '' : String(v);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
