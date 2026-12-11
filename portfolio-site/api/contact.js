// Vercel serverless function: POST /api/contact
// Each enquiry from the portfolio's contact form goes to two places at once:
//   1. Email to CONTACT_TO, through Resend (https://resend.com)
//      Vercel env var: RESEND_API_KEY
//   2. A new row in a Google Sheet, through a small Apps Script web app
//      (see google-sheet-log/ in the repo). Vercel env var: SHEET_WEBHOOK_URL
//      That script also emails you and the client from your own Gmail,
//      so with it connected, Resend is optional.
// Either one alone is enough. The browser shows "submitted" only when at
// least one of them confirmed it received the enquiry.
// Optional: CONTACT_TO (default below) and CONTACT_FROM (needs a domain
// verified in Resend; without one, Resend only delivers to the email
// address the Resend account was created with).

const TO = process.env.CONTACT_TO || "editorsandy978@gmail.com";
const FROM = process.env.CONTACT_FROM || "Portfolio enquiries <onboarding@resend.dev>";
const WAIT_MS = 8000;

const clip = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const oneLine = (v) => v.replace(/[\r\n]+/g, " ");
const esc = (v) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// POST JSON with a time limit. Resolves to "ok", "refused" or "timeout".
async function post(name, url, headers, body, accept) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), WAIT_MS);
  try {
    const r = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: ctl.signal, redirect: "follow" });
    const j = await r.json().catch(() => ({}));
    if (accept(r, j)) return "ok";
    console.error("[contact] " + name + " refused the enquiry:", r.status, j && (j.message || j.name || j.error));
    return "refused";
  } catch (e) {
    console.error("[contact] " + name + " did not answer:", e && e.name);
    return e && e.name === "AbortError" ? "timeout" : "refused";
  } finally {
    clearTimeout(timer);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  // GET shows only whether each channel is connected (yes/no). No keys or URLs.
  // "sheet" = Google Sheet script, which also sends the Gmail emails.
  if (req.method === "GET") {
    return res.status(200).json({ sheet: !!process.env.SHEET_WEBHOOK_URL, resend: !!process.env.RESEND_API_KEY });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, code: "method", error: "Use POST." });
  }

  const key = process.env.RESEND_API_KEY;
  const sheetUrl = process.env.SHEET_WEBHOOK_URL;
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
  } else jobs.push(Promise.resolve("off"));

  if (sheetUrl) {
    // Apps Script answers through a redirect; fetch follows it and reads the JSON.
    jobs.push(post("Google Sheet", sheetUrl, { "Content-Type": "text/plain;charset=utf-8" }, d,
      (r, j) => r.ok && j && j.ok === true));
  } else jobs.push(Promise.resolve("off"));

  const [email, sheet] = await Promise.all(jobs);
  const results = { email, sheet };
  if (email === "ok" || sheet === "ok") return res.status(200).json({ ok: true, ...results });

  const allTimedOut = [email, sheet].every((s) => s === "timeout" || s === "off");
  return res.status(allTimedOut ? 504 : 502).json({
    ok: false,
    code: allTimedOut ? "timeout" : "send_failed",
    error: "The enquiry could not be emailed or saved.",
    ...results,
  });
};
