/**
 * Portfolio enquiries: for every enquiry sent from the contact form on
 * sandeepramgiri.vercel.app this script
 *   1. adds a row to this Google Sheet ("Enquiries" tab),
 *   2. emails the enquiry to you, from your own Gmail, to your inbox,
 *   3. emails the client a short "received" note, from your Gmail.
 * Emails go out through Gmail itself, so they are sent as
 * editorsandy978@gmail.com and are trusted by Gmail, Outlook and others.
 *
 * Setup and updates: see SETUP.md next to this file.
 * The website never calls this directly. Vercel's /api/contact function
 * posts to it, using the web app URL kept in SHEET_WEBHOOK_URL.
 */

/* ---- Settings you can change ------------------------------------------ */

var MY_EMAIL = "editorsandy978@gmail.com";   // where enquiry alerts go
var MY_NAME = "Sandeep Ramgiri";
var SITE = "https://sandeepramgiri.vercel.app";

var EMAIL_ME = true;          // send each enquiry to MY_EMAIL
var EMAIL_CLIENT = true;      // send the client a "received" note (only if they gave an email)

// The note the client receives. Edit the lines freely; keep them short.
var CLIENT_SUBJECT = "Thanks for your enquiry, " + MY_NAME;
var CLIENT_LINES = [
  "Thanks for getting in touch about your project. I've received your details and will get back to you shortly.",
  "If you'd like to add anything, such as references, footage links or a deadline, just reply to this email."
];

var CLIENT_NOTES_PER_DAY = 40; // safety limit, so the form can't be used to spam people

/* ---- Sheet layout ------------------------------------------------------ */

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

/* ---- Web app ----------------------------------------------------------- */

function doPost(e) {
  var lock = LockService.getScriptLock();
  var d, row;
  try {
    lock.waitLock(10000);
    d = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!d.company || !d.phone) return reply_({ ok: false, error: "missing fields" });
    var sheet = sheet_();
    sheet.appendRow(COLUMNS.map(function (c, i) {
      if (i === 0) return new Date();
      if (c[0] === "Status") return "New";
      return asText_(d[c[1]]);
    }));
    row = sheet.getLastRow();
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }

  // The row is saved. Emails are extra: a failure here is logged, not fatal.
  var out = { ok: true, row: row, emailedMe: false, emailedClient: false };
  try { if (EMAIL_ME) { emailMe_(d, row); out.emailedMe = true; } }
  catch (err) { console.error("Alert email failed: " + err); out.emailMeError = String(err); }
  try { out.emailedClient = EMAIL_CLIENT ? emailClient_(d) : false; }
  catch (err) { console.error("Client email failed: " + err); out.emailClientError = String(err); }
  return reply_(out);
}

/* Opening the web app URL in a browser shows this, to check it is live. */
function doGet() {
  return reply_({ ok: true, info: "Portfolio enquiry log is running.", emailsLeftToday: MailApp.getRemainingDailyQuota() });
}

/* Run once from the editor (Run > setup): creates the sheet and asks for permissions. */
function setup() {
  sheet_();
  Logger.log("Sheet ready. Emails left today: " + MailApp.getRemainingDailyQuota());
}

/* Run from the editor (Run > testEmail) to see what the alert looks like. */
function testEmail() {
  emailMe_({ company: "Test client", phone: "+91 98765 43210", email: "", country: "India",
             budget: "$300", requirement: "This is a test enquiry from the Apps Script editor." }, 0);
  Logger.log("Test alert sent to " + MY_EMAIL);
}

/* ---- Emails ------------------------------------------------------------ */

function emailMe_(d, row) {
  var digits = String(d.phone || "").replace(/\D/g, "");
  var rows = [
    ["Name / company", esc_(d.company)],
    ["Phone / WhatsApp", esc_(d.phone) + (digits.length >= 7
      ? ' &nbsp;<a href="https://wa.me/' + digits + '">WhatsApp</a> · <a href="tel:+' + digits + '">Call</a>' : "")],
    ["Email", d.email ? '<a href="mailto:' + esc_(d.email) + '">' + esc_(d.email) + "</a>" : "-"],
    ["Country", esc_(d.country) || "-"],
    ["Budget", esc_(d.budget) || "-"],
    ["Time zone", esc_(d.timezone) || "-"]
  ];
  var html =
    '<div style="font:15px/1.55 Arial,sans-serif;color:#12131c">' +
    '<h2 style="margin:0 0 12px;font-size:19px">New project enquiry</h2>' +
    '<table cellpadding="6" style="border-collapse:collapse">' +
    rows.map(function (r) { return '<tr><td style="color:#5d6075;padding-right:16px;vertical-align:top">' + r[0] + "</td><td><b>" + r[1] + "</b></td></tr>"; }).join("") +
    "</table>" +
    '<h3 style="margin:18px 0 6px;font-size:16px">Project</h3>' +
    '<p style="white-space:pre-wrap;margin:0">' + esc_(d.requirement) + "</p>" +
    '<p style="margin:18px 0 0;color:#5d6075">' +
    (d.email ? "Press Reply to answer " + esc_(d.email) + " directly. " : "No email given: contact them by phone or WhatsApp. ") +
    (row ? '<a href="' + SpreadsheetApp.getActiveSpreadsheet().getUrl() + '">Open the enquiry sheet</a> (row ' + row + ")." : "") +
    "</p></div>";
  var text =
    "New project enquiry\n\n" +
    "Name / company: " + d.company + "\nPhone / WhatsApp: " + d.phone + "\nEmail: " + (d.email || "-") +
    "\nCountry: " + (d.country || "-") + "\nBudget: " + (d.budget || "-") + "\n\nProject:\n" + d.requirement;
  var opts = { htmlBody: html, name: "Portfolio enquiry" };
  if (validEmail_(d.email)) opts.replyTo = d.email;
  GmailApp.sendEmail(MY_EMAIL, "New project enquiry: " + oneLine_(d.company).slice(0, 80), text, opts);
}

/* Returns true if a note was sent. Skips missing/invalid emails, repeats
   to the same address within 6 hours, and anything over the daily limit. */
function emailClient_(d) {
  var to = String(d.email || "").trim().toLowerCase();
  if (!validEmail_(to) || to === MY_EMAIL.toLowerCase()) return false;
  if (MailApp.getRemainingDailyQuota() < 5) return false;          // keep room for your own alerts

  var cache = CacheService.getScriptCache();
  if (cache.get("sent:" + to)) return false;
  var props = PropertiesService.getScriptProperties();
  var dayKey = "notes:" + Utilities.formatDate(new Date(), "Etc/UTC", "yyyy-MM-dd");
  var count = Number(props.getProperty(dayKey) || 0);
  if (count >= CLIENT_NOTES_PER_DAY) return false;

  var name = oneLine_(d.company).slice(0, 60);
  if (!name || /https?:|www\.|\.(com|net|ru|xyz)\b|[<>@]/i.test(name)) name = "there";
  var greeting = "Hi " + name + ",";
  var sign = MY_NAME + "\nVideo Editor & Creative Director\n" + SITE;

  var text = greeting + "\n\n" + CLIENT_LINES.join("\n\n") + "\n\n" + sign;
  var html =
    '<div style="font:15px/1.6 Arial,sans-serif;color:#12131c;max-width:560px">' +
    "<p>" + esc_(greeting) + "</p>" +
    CLIENT_LINES.map(function (l) { return "<p>" + esc_(l) + "</p>"; }).join("") +
    '<p style="margin-top:22px">' + esc_(MY_NAME) + '<br><span style="color:#5d6075">Video Editor &amp; Creative Director</span><br>' +
    '<a href="' + SITE + '">' + SITE.replace(/^https?:\/\//, "") + "</a></p></div>";

  GmailApp.sendEmail(to, CLIENT_SUBJECT, text, { htmlBody: html, name: MY_NAME, replyTo: MY_EMAIL });
  cache.put("sent:" + to, "1", 6 * 60 * 60);
  props.setProperty(dayKey, String(count + 1));
  return true;
}

/* ---- Helpers ----------------------------------------------------------- */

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

function validEmail_(v) { return /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(String(v || "")); }
function oneLine_(v) { return String(v == null ? "" : v).replace(/[\r\n]+/g, " ").trim(); }
function esc_(v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
