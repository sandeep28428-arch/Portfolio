/**
 * Portfolio enquiry log: adds one row to this Google Sheet for every
 * enquiry sent from the contact form on sandeepramgiri.vercel.app.
 *
 * Setup (once, signed in to Google as editorsandy978@gmail.com):
 *   see SETUP.md next to this file.
 *
 * The website never calls this directly. Vercel's /api/contact function
 * posts to it, using the web app URL kept in the SHEET_WEBHOOK_URL
 * environment variable, so the URL is not visible to visitors.
 */

var SHEET_NAME = "Enquiries";
var COLUMNS = [
  ["Received",          null],
  ["Name / company",    "company"],
  ["Phone / WhatsApp",  "phone"],
  ["Email",             "email"],
  ["Country",           "country"],
  ["Budget",            "budget"],
  ["Project",           "requirement"],
  ["Time zone",         "timezone"],
  ["Page",              "page"],
  ["Status",            null]
];

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var d = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!d.company || !d.phone) return reply_({ ok: false, error: "missing fields" });

    var sheet = sheet_();
    var row = COLUMNS.map(function (c, i) {
      if (i === 0) return new Date();
      if (c[0] === "Status") return "New";
      return asText_(d[c[1]]);
    });
    sheet.appendRow(row);
    return reply_({ ok: true, row: sheet.getLastRow() });
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* Opening the web app URL in a browser shows this, to check it is live. */
function doGet() {
  return reply_({ ok: true, info: "Portfolio enquiry log is running." });
}

/* Run this once from the editor (Run > setup) to create the sheet and headers. */
function setup() {
  sheet_();
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME, 0);
  if (sheet.getLastRow() === 0) {
    var head = COLUMNS.map(function (c) { return c[0]; });
    sheet.appendRow(head);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, head.length).setFontWeight("bold").setBackground("#f1f1f4");
    sheet.getRange("A:A").setNumberFormat("dd mmm yyyy, hh:mm");
    sheet.setColumnWidth(7, 420);
    sheet.getRange("G:G").setWrap(true);
  }
  return sheet;
}

/* Keep every value as plain text, so "+91 98765 43210" stays a phone number
   and nothing a visitor types can run as a spreadsheet formula. */
function asText_(v) {
  v = v == null ? "" : String(v).slice(0, 5000);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
