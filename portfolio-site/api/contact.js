// Vercel serverless function: POST /api/contact
// Each enquiry from the portfolio's contact form is delivered through ONE route:
//   Main route (used whenever SHEET_WEBHOOK_URL is set):
//     the Google Apps Script in google-sheet-log/ adds a row to the Google
//     Sheet, emails you, and sends the client a welcome email, all from your
//     own Gmail (editorsandy978@gmail.com).
//   Backup route (only if SHEET_WEBHOOK_URL is NOT set):
//     an email to CONTACT_TO through Resend (RESEND_API_KEY).
// The browser shows "submitted" only when the route confirmed it received
// the enquiry.

const TO = process.env.CONTACT_TO || "editorsandy978@gmail.com";
const FROM = process.env.CONTACT_FROM || "Portfolio enquiries <onboarding@resend.dev>";
const WAIT_MS = 8000;

const clip = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const oneLine = (v) => v.replace(/[\r\n]+/g, " ");
const esc = (v) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// POST JSON with a time limit. Resolves to { state: "ok" | "refused" | "timeout", j: reply JSON }.
async function post(name, url, headers, body, accept) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), WAIT_MS);
  try {
    const r = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: ctl.signal, redirect: "follow" });
    const j = await r.json().catch(() => ({}));
    if (accept(r, j)) return { state: "ok", j };
    console.error("[contact] " + name + " refused the enquiry:", r.status, j && (j.message || j.name || j.error));
    return { state: "refused", j };
  } catch (e) {
    console.error("[contact] " + name + " did not answer:", e && e.name);
    return { state: e && e.name === "AbortError" ? "timeout" : "refused", j: {} };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  // GET shows only whether each channel is connected (yes/no). No keys or URLs.
  if (req.method === "GET") {
    const sheet = !!process.env.SHEET_WEBHOOK_URL, resend = !!process.env.RESEND_API_KEY;
    const out = { route: sheet ? "gmail (Google Sheet script)" : resend ? "resend" : "none", sheet, resend };
    if (sheet) {
      // Ask the script which version is deployed (its doGet). No URL or key is shown.
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 6000);
      try {
        const r = await fetch(process.env.SHEET_WEBHOOK_URL, { signal: ctl.signal, redirect: "follow" });
        const j = await r.json().catch(() => ({}));
        out.script = j.ok ? (j.version || "an older version: publish the latest script as a New version") : "not answering";
        if (typeof j.emailsLeftToday === "number") out.emailsLeftToday = j.emailsLeftToday;
      } catch (e) {
        out.script = "not answering";
      } finally {
        clearTimeout(timer);
      }
    }
    return res.status(200).json(out);
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, code: "method", error: "Use POST." });
  }

  const sheetUrl = process.env.SHEET_WEBHOOK_URL;
  const key = sheetUrl ? "" : process.env.RESEND_API_KEY;   // Resend is only the backup route
  if (!key && !sheetUrl) return res.status(503).json({ ok: false, code: "not_configured", error: "Enquiry delivery is not set up yet." });

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b && typeof b === "object" ? b : {};

  // Honeypot field filled in: a bot. Answer like a success so it moves on.
  if (b._honey) return res.status(200).json({ ok: true });

  const d = {
    company: oneLine(clip(b.company, 120)),
    email: oneLine(clip(b.email, 200)),
    phone: oneLine(clip(b.phone, 40)),
    country: oneLine(clip(b.country, 80)),
    budget: oneLine(clip(b.budget, 80)),
    timezone: oneLine(clip(b.timezone, 60)),
    page: oneLine(clip(b.page, 300)),
    requirement: clip(b.requirement, 5000),
  };
  const phoneOk = d.phone.replace(/\D/g, "").length >= 7 && !/[^\d\s()+.\-]/.test(d.phone);
  if (d.company.length < 2 || d.requirement.length < 10 || !d.country || !phoneOk || (d.email && !EMAIL_RE.test(d.email))) {
    return res.status(400).json({ ok: false, code: "invalid", error: "Some required details are missing or incomplete." });
  }

  const jobs = [];

  if (key) {
    const rows = [
      ["Name / company", d.company],
      ["Phone / WhatsApp", d.phone],
      ["Email", d.email || "-"],
      ["Country", d.country],
      ["Budget", d.budget || "-"],
      ["Time zone", d.timezone || "-"],
    ];
    const html =
      '<div style="font:15px/1.55 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#12131c">' +
      '<h2 style="margin:0 0 12px;font-size:19px">New project enquiry</h2>' +
      '<table cellpadding="6" style="border-collapse:collapse">' +
      rows.map(([k, v]) => '<tr><td style="color:#5d6075;padding-right:16px">' + esc(k) + "</td><td><b>" + esc(v) + "</b></td></tr>").join("") +
      "</table>" +
      '<h3 style="margin:18px 0 6px;font-size:16px">Project</h3>' +
      '<p style="white-space:pre-wrap;margin:0">' + esc(d.requirement) + "</p>" +
      (d.email ? '<p style="margin:18px 0 0;color:#5d6075">Press Reply to answer ' + esc(d.email) + " directly.</p>" : "") +
      "</div>";
    const text =
      rows.map(([k, v]) => k + ": " + v).join("\n") +
      "\n\nProject:\n" + d.requirement +
      (d.page ? "\n\nSent from " + d.page : "");
    const mail = { from: FROM, to: [TO], subject: "New project enquiry: " + d.company, html, text };
    if (d.email) mail.reply_to = d.email;
    jobs.push(post("Email (Resend)", "https://api.resend.com/emails",
      { Authorization: "Bearer " + key, "Content-Type": "application/json" }, mail,
      (r) => r.ok));
  } else jobs.push(Promise.resolve({ state: "off", j: {} }));

  if (sheetUrl) {
    // Apps Script answers through a redirect; fetch follows it and reads the JSON.
    jobs.push(post("Google Sheet", sheetUrl, { "Content-Type": "text/plain;charset=utf-8" }, d,
      (r, j) => r.ok && j && j.ok === true));
  } else jobs.push(Promise.resolve({ state: "off", j: {} }));

  const [mailJob, sheetJob] = await Promise.all(jobs);
  const email = mailJob.state, sheet = sheetJob.state;
  const results = { email, sheet };
  if (email === "ok" || sheet === "ok") {
    // clientNote: the Gmail script confirmed it sent the client a welcome email.
    return res.status(200).json({ ok: true, ...results, clientNote: sheet === "ok" && sheetJob.j.emailedClient === true });
  }

  const allTimedOut = [email, sheet].every((s) => s === "timeout" || s === "off");
  return res.status(allTimedOut ? 504 : 502).json({
    ok: false,
    code: allTimedOut ? "timeout" : "send_failed",
    error: "The enquiry could not be emailed or saved.",
    ...results,
  });
};
