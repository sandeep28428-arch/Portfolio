/**
 * Portfolio enquiries, sent from your own Gmail (editorsandy978@gmail.com).
 *
 * Website form enquiry (sandeepramgiri.vercel.app):
 *   1. adds a row to this Google Sheet ("Enquiries" tab),
 *   2. emails the enquiry to you,
 *   3. sends the client a welcome email (if they gave an email address),
 *   4. optional, off by default to keep your number private: a "Send
 *      WhatsApp welcome" button in your alert email (see the PRIVACY setting).
 *
 * Client emails you directly:
 *   every 5 minutes the script checks your inbox for new conversations
 *   from new people, sends them the same welcome email as a reply, adds
 *   them to the sheet, and labels the conversation "Auto-replied".
 *
 * Gmail sends everything, so the emails really come from your address and
 * are trusted by Gmail, Outlook and others.
 * Setup and updates: see SETUP.md next to this file.
 */

var SCRIPT_VERSION = "2026-12-11 v5";   // shown on the website's status check, to confirm the latest version is deployed

/* ---- Settings you can change ------------------------------------------ */

var MY_EMAIL = "editorsandy978@gmail.com";
var MY_NAME = "Sandeep Ramgiri";
var MY_TITLE = "Video Editor & Creative Director";
var SITE = "https://sandeepramgiri.vercel.app";

var EMAIL_ME = true;             // email each website enquiry to MY_EMAIL (same details as the sheet row)
var ALERT_LABEL = "Portfolio enquiries"; // Gmail label put on every enquiry alert
var WELCOME_FORM_CLIENTS = true; // welcome email to people who use the website form
var WELCOME_EMAIL_SENDERS = true;// welcome reply to new people who email you directly

// The welcome email. {name} is replaced with the client's name.
var WELCOME_SUBJECT = "Thank you for your enquiry, {name}";
var WELCOME_LINES = [
  "Thank you for your interest in our services and for choosing to get in touch with us.",
  "We have received your enquiry, and we will get back to you within 24 hours.",
  "If you would like to share anything else in the meantime, such as references, footage links or your deadline, simply reply to this email."
];
// PRIVACY: your phone number is never shown on the website or in any email.
// Messaging or calling a client from your phone shows them your number, so
// the WhatsApp / Call buttons in your alert email are OFF. Turn this on only
// with a separate business number on your phone (for example a second SIM
// with WhatsApp Business) that you are happy for clients to see.
var SHOW_WHATSAPP_AND_CALL_BUTTONS = false;

// The WhatsApp welcome, used only when the setting above is true: the alert
// email then has a "Send WhatsApp welcome" button that opens WhatsApp with
// this message typed in.
var WHATSAPP_WELCOME = "Hello {name}, thank you for your interest in our services and for submitting your enquiry on our website. " +
  "We have received your details, and we will get back to you within 24 hours. " +
  "Warm regards, " + MY_NAME + ", " + MY_TITLE;

var WELCOME_NOTE = "Note: If you can’t find our reply in your inbox within 24 hours, please check your Spam or Junk folder and mark our email as “Not spam”.";

var WELCOMES_PER_DAY = 40;       // safety limit, so nobody can use your form to spam people
var ONE_WELCOME_PER_HOURS = 24;  // the same person gets at most one welcome in this time

/* ---- Sheet layout ------------------------------------------------------ */

var SHEET_NAME = "Enquiries";
var LABEL_NAME = "Auto-replied";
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
  ["Status",            null],
  ["Source",            "source"]
];

/* ---- Website form (web app) -------------------------------------------- */

function doPost(e) {
  var d, row;
  try {
    d = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!d.company || !d.phone) return reply_({ ok: false, error: "missing fields" });
    d.source = "Website form";
    d.received = new Date();
    row = addRow_(d);
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  }

  // The row is saved. Emails are extra: a failure here is logged, not fatal.
  var out = { ok: true, row: row, emailedMe: false, emailedClient: false };
  try { if (EMAIL_ME) { emailMe_(d, row); out.emailedMe = true; } }
  catch (err) { console.error("Alert email failed: " + err); out.emailMeError = String(err); }
  try { out.emailedClient = WELCOME_FORM_CLIENTS ? sendWelcome_(d.email, d.company, null) : false; }
  catch (err) { console.error("Welcome email failed: " + err); out.emailClientError = String(err); }
  return reply_(out);
}

/* Opening the web app URL in a browser shows this, to check it is live. */
function doGet() {
  return reply_({ ok: true, info: "Portfolio enquiry log is running.", version: SCRIPT_VERSION, emailsLeftToday: MailApp.getRemainingDailyQuota() });
}

/* ---- Run these from the editor ---------------------------------------- */

/* Run once (Run > setup): creates the sheet, asks for permissions and
   starts the 5-minute inbox check. Safe to run again. */
function setup() {
  sheet_();
  var props = PropertiesService.getScriptProperties();
  // Only emails that arrive from now on get an auto-reply, never old ones.
  if (!props.getProperty("autoReplySince")) props.setProperty("autoReplySince", String(Math.floor(Date.now() / 1000)));
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === "checkInbox"; });
  if (!has) ScriptApp.newTrigger("checkInbox").timeBased().everyMinutes(5).create();
  label_();
  if (!GmailApp.getUserLabelByName(ALERT_LABEL)) GmailApp.createLabel(ALERT_LABEL);
  Logger.log("Ready (" + SCRIPT_VERSION + "). Inbox check every 5 minutes. Emails left today: " + MailApp.getRemainingDailyQuota());
}

/* Sends you a sample enquiry alert and a sample welcome email. */
function testEmail() {
  emailMe_({ company: "Test client", phone: "+91 98765 43210", email: "", country: "India",
             budget: "$300", requirement: "This is a test enquiry from the Apps Script editor." }, 0);
  var w = welcome_("Test client");
  GmailApp.sendEmail(MY_EMAIL, "[Sample] " + w.subject, w.text, { htmlBody: w.html, name: MY_NAME });
  Logger.log("Sample alert and sample welcome email sent to " + MY_EMAIL);
}

/* Stops the inbox check (the website form keeps working). */
function stopInboxCheck() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "checkInbox") ScriptApp.deleteTrigger(t); });
  Logger.log("Inbox check stopped.");
}

/* ---- Inbox: welcome reply for people who email you directly ----------- */

function checkInbox() {
  try { keepAlertsInInbox_(); } catch (err) { console.error("Alert labelling: " + err); }
  if (!WELCOME_EMAIL_SENDERS) return;
  var props = PropertiesService.getScriptProperties();
  var since = props.getProperty("autoReplySince");
  if (!since) return;                      // setup() has not been run yet
  var cache = CacheService.getScriptCache();
  if (cache.get("checking")) return;       // a previous check is still running
  cache.put("checking", "1", 240);
  try {
    var label = label_();
    var q = 'in:inbox category:primary -from:me -label:"' + LABEL_NAME + '" after:' + since +
            " -from:(noreply OR no-reply OR donotreply OR do-not-reply OR mailer-daemon OR postmaster OR notifications OR resend.dev)";
    var threads = GmailApp.search(q, 0, 20);
    threads.forEach(function (thread) {
      try {
        var msgs = thread.getMessages();
        var first = msgs[0];
        // Only brand-new conversations started by someone else.
        if (msgs.length === 1 && !isAutomated_(first)) {
          var from = parseFrom_(first.getFrom());
          if (from.email && from.email !== MY_EMAIL.toLowerCase()) {
            var sent = sendWelcome_(from.email, from.name, first);
            addRow_({
              company: from.name || from.email, phone: "", email: from.email, country: "", budget: "",
              requirement: (first.getSubject() || "(no subject)") + "\n\n" + String(first.getPlainBody() || "").slice(0, 1500),
              timezone: "", page: "", source: sent ? "Email (welcome sent)" : "Email"
            });
          }
        }
      } catch (err) {
        console.error("Inbox check: " + err);
      }
      thread.addLabel(label);              // handled once, whatever happened
    });
    pruneSent_(props);
  } finally {
    cache.remove("checking");
  }
}

/* Enquiry alerts you sent yourself: make sure they sit in the Inbox,
   marked Important, with the "Portfolio enquiries" label. */
function keepAlertsInInbox_() {
  var label = GmailApp.getUserLabelByName(ALERT_LABEL) || GmailApp.createLabel(ALERT_LABEL);
  var threads = GmailApp.search('from:me to:' + MY_EMAIL + ' subject:"New project enquiry" -label:"' + ALERT_LABEL + '" newer_than:3d', 0, 20);
  threads.forEach(function (t) { t.addLabel(label); t.markImportant(); t.moveToInbox(); });
}

/* ---- Emails ------------------------------------------------------------ */

function welcome_(name) {
  var clean = cleanName_(name);
  var subject = clean ? WELCOME_SUBJECT.replace("{name}", clean) : WELCOME_SUBJECT.replace(/,?\s*\{name\}/, "");
  var greeting = "Dear " + (clean || "Sir/Madam") + ",";
  var sign = ["Warm regards,", MY_NAME, MY_TITLE, SITE.replace(/^https?:\/\//, "")];
  var text = greeting + "\n\n" + WELCOME_LINES.join("\n\n") + "\n\n" + sign.join("\n") + "\n\n" + WELCOME_NOTE;
  var html =
    '<div style="font:15px/1.6 Arial,Helvetica,sans-serif;color:#1f2230;max-width:580px">' +
    "<p>" + esc_(greeting) + "</p>" +
    WELCOME_LINES.map(function (l) { return "<p>" + esc_(l) + "</p>"; }).join("") +
    '<p style="margin-top:24px">Warm regards,<br><strong>' + esc_(MY_NAME) + "</strong><br>" +
    '<span style="color:#5d6075">' + esc_(MY_TITLE) + "</span><br>" +
    '<a href="' + SITE + '" style="color:#5b4bd6">' + esc_(SITE.replace(/^https?:\/\//, "")) + "</a></p>" +
    '<p style="margin-top:24px;padding:12px 14px;background:#f4f4f8;border-radius:8px;font-size:13px;color:#4a4d5e">' +
    esc_(WELCOME_NOTE) + "</p></div>";
  return { subject: subject, text: text, html: html };
}

/* Sends the welcome email. replyToMessage: the client's own email, if they
   wrote to you (the welcome then goes as a reply in that conversation).
   Returns true if sent. Skips invalid addresses, repeats within
   ONE_WELCOME_PER_HOURS, and anything over the daily limits. */
function sendWelcome_(email, name, replyToMessage) {
  var to = String(email || "").trim().toLowerCase();
  if (!validEmail_(to) || to === MY_EMAIL.toLowerCase()) return false;
  if (MailApp.getRemainingDailyQuota() < 5) return false;   // keep room for your own alerts

  var props = PropertiesService.getScriptProperties();
  var last = Number(props.getProperty("sent:" + to) || 0);
  if (last && Date.now() - last < ONE_WELCOME_PER_HOURS * 3600 * 1000) return false;
  var dayKey = "count:" + Utilities.formatDate(new Date(), "Etc/UTC", "yyyy-MM-dd");
  var count = Number(props.getProperty(dayKey) || 0);
  if (count >= WELCOMES_PER_DAY) return false;

  var w = welcome_(name);
  if (replyToMessage) replyToMessage.reply(w.text, { htmlBody: w.html, name: MY_NAME });
  else GmailApp.sendEmail(to, w.subject, w.text, { htmlBody: w.html, name: MY_NAME, replyTo: MY_EMAIL });
  props.setProperty("sent:" + to, String(Date.now()));
  props.setProperty(dayKey, String(count + 1));
  return true;
}

function emailMe_(d, row) {
  var digits = String(d.phone || "").replace(/\D/g, "");
  var hasCode = /^\s*(\+|00)/.test(String(d.phone || ""));
  if (/^00/.test(digits)) digits = digits.slice(2);
  var clean = cleanName_(d.company);
  var waText = WHATSAPP_WELCOME.replace("{name}", clean || "there");
  var waLink = "https://wa.me/" + digits + "?text=" + encodeURIComponent(waText);
  var buttons = SHOW_WHATSAPP_AND_CALL_BUTTONS && digits.length >= 7;
  var waButton = buttons
    ? '<p style="margin:16px 0 4px"><a href="' + waLink + '" style="display:inline-block;background:#25d366;color:#fff;' +
      'text-decoration:none;font-weight:bold;padding:11px 18px;border-radius:999px">Send WhatsApp welcome</a></p>' +
      '<p style="margin:0;color:#5d6075;font-size:13px">Opens WhatsApp with the welcome message typed in. Just press Send.' +
      (hasCode ? "" : " <b>The number was entered without a country code (no +), so check it in WhatsApp before sending.</b>") + "</p>"
    : "";
  // Same fields, same order and same names as the sheet's columns.
  var when = Utilities.formatDate(d.received || new Date(), Session.getScriptTimeZone(), "dd MMM yyyy, hh:mm a");
  var fields = COLUMNS.map(function (c, i) {
    var v = i === 0 ? when : c[0] === "Status" ? "New" : String(d[c[1]] == null ? "" : d[c[1]]);
    return [c[0], v || "-"];
  });
  var rows = fields.map(function (f) {
    var k = f[0], v = f[1], h = esc_(v);
    if (k === "Email" && v !== "-") h = '<a href="mailto:' + esc_(v) + '">' + h + "</a>";
    if (k === "Phone / WhatsApp" && buttons) h += ' &nbsp;<a href="https://wa.me/' + digits + '">Chat</a> · <a href="tel:+' + digits + '">Call</a>';
    if (k === "Page" && /^https?:\/\//.test(v)) h = '<a href="' + esc_(v) + '">' + h + "</a>";
    if (k === "Project") h = '<span style="white-space:pre-wrap;font-weight:normal">' + h + "</span>";
    return [k, h];
  });
  var html =
    '<div style="font:15px/1.55 Arial,sans-serif;color:#12131c">' +
    '<h2 style="margin:0 0 12px;font-size:19px">New project enquiry</h2>' +
    '<table cellpadding="6" style="border-collapse:collapse">' +
    rows.map(function (r) { return '<tr><td style="color:#5d6075;padding:7px 16px 7px 0;vertical-align:top;white-space:nowrap;border-bottom:1px solid #ececf2">' + r[0] + '</td><td style="padding:7px 0;border-bottom:1px solid #ececf2;vertical-align:top"><b>' + r[1] + "</b></td></tr>"; }).join("") +
    "</table>" + waButton +
    '<p style="margin:18px 0 0;color:#5d6075">' +
    (d.email ? "Press Reply to answer " + esc_(d.email) + " directly. " : "No email address was given, so please contact them by phone. ") +
    (row ? 'This enquiry is row ' + row + ' in your <a href="' + SpreadsheetApp.getActiveSpreadsheet().getUrl() + '">enquiry sheet</a>.' : "") +
    "</p></div>";
  var text =
    "New project enquiry\n\n" +
    fields.map(function (f) { return f[0] + ": " + f[1]; }).join("\n") +
    (row ? "\n\nSheet row: " + row : "") +
    (buttons ? "\n\nSend WhatsApp welcome: " + waLink : "");
  var opts = { htmlBody: html, name: "Portfolio enquiry" };
  if (validEmail_(d.email)) opts.replyTo = d.email;
  GmailApp.sendEmail(MY_EMAIL, "New project enquiry: " + oneLine_(d.company).slice(0, 80), text, opts);
}

/* ---- Helpers ----------------------------------------------------------- */

function addRow_(d) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = sheet_();
    sheet.appendRow(COLUMNS.map(function (c, i) {
      if (i === 0) return d.received || new Date();
      if (c[0] === "Status") return "New";
      return asText_(d[c[1]]);
    }));
    return sheet.getLastRow();
  } finally {
    lock.releaseLock();
  }
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME, 0);
  var head = COLUMNS.map(function (c) { return c[0]; });
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(head);
    sheet.setFrozenRows(1);
    sheet.getRange("A:A").setNumberFormat("dd mmm yyyy, hh:mm");
    sheet.setColumnWidth(7, 420);
    sheet.getRange("G:G").setWrap(true);
  } else if (sheet.getLastColumn() < head.length) {
    sheet.getRange(1, 1, 1, head.length).setValues([head]);    // add new columns to an older sheet
  }
  sheet.getRange(1, 1, 1, head.length).setFontWeight("bold").setBackground("#f1f1f4");
  return sheet;
}

function label_() {
  return GmailApp.getUserLabelByName(LABEL_NAME) || GmailApp.createLabel(LABEL_NAME);
}

/* Newsletters, receipts, auto-replies and mailing lists never get a welcome. */
function isAutomated_(m) {
  var h = function (n) { try { return String(m.getHeader(n) || "").toLowerCase(); } catch (e) { return ""; } };
  var auto = h("Auto-Submitted");
  return !!(h("List-Unsubscribe") || h("List-Id") || /bulk|list|junk|auto_reply/.test(h("Precedence")) ||
            (auto && auto !== "no") || h("X-Autoreply") || h("X-Autorespond"));
}

function parseFrom_(from) {
  from = String(from || "");
  var m = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  var email = (m ? m[2] : from).trim().toLowerCase();
  var name = m ? m[1].trim() : "";
  return { email: email, name: name };
}

/* A name safe to put in a greeting, or "" (then "Dear Sir/Madam"). */
function cleanName_(v) {
  v = oneLine_(v).replace(/\s+/g, " ").slice(0, 60);
  if (!v || /https?:|www\.|\.(com|net|org|ru|xyz|io)\b|[<>@{}\[\]]/i.test(v)) return "";
  return v.replace(/(^|[\s'-])([a-z])/g, function (s, a, b) { return a + b.toUpperCase(); });
}

function pruneSent_(props) {
  var all = props.getProperties(), cutoff = Date.now() - 7 * 24 * 3600 * 1000;
  var today = Utilities.formatDate(new Date(), "Etc/UTC", "yyyy-MM-dd");
  Object.keys(all).forEach(function (k) {
    if ((k.indexOf("sent:") === 0 && Number(all[k]) < cutoff) ||
        (k.indexOf("count:") === 0 && k !== "count:" + today)) props.deleteProperty(k);
  });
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
