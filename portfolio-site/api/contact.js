// Vercel serverless function: POST /api/contact
// Emails each enquiry from the portfolio's contact form to CONTACT_TO
// through Resend (https://resend.com). Setup, once, in Vercel:
//   Settings -> Environment Variables -> RESEND_API_KEY = your Resend key
// Optional: CONTACT_TO (default below) and CONTACT_FROM (needs a domain
// verified in Resend; without one, Resend only delivers to the email
// address the Resend account was created with).
// The browser shows "submitted" only when Resend has accepted the email.

const TO = process.env.CONTACT_TO || "editorsandy978@gmail.com";
const FROM = process.env.CONTACT_FROM || "Portfolio enquiries <onboarding@resend.dev>";

const clip = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const oneLine = (v) => v.replace(/[\r\n]+/g, " ");
const esc = (v) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, code: "method", error: "Use POST." });
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) return res.status(503).json({ ok: false, code: "not_configured", error: "Email sending is not set up yet." });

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
  if (d.company.length < 2 || d.requirement.length < 10 || !d.country || (!d.email && !d.phone) || (d.email && !EMAIL_RE.test(d.email))) {
    return res.status(400).json({ ok: false, code: "invalid", error: "Some required details are missing or incomplete." });
  }

  const rows = [
    ["Name / company", d.company],
    ["Email", d.email || "-"],
    ["Phone", d.phone || "-"],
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

  const payload = {
    from: FROM,
    to: [TO],
    subject: "New project enquiry: " + d.company,
    html,
    text,
  };
  if (d.email) payload.reply_to = d.email;

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctl.signal,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error("[contact] Resend refused the email:", r.status, j && (j.message || j.name));
      return res.status(502).json({ ok: false, code: "send_failed", error: "The email service did not accept the message." });
    }
    return res.status(200).json({ ok: true, id: j.id || null });
  } catch (e) {
    console.error("[contact] Resend did not answer:", e && e.name);
    return res.status(504).json({ ok: false, code: "timeout", error: "The email service did not answer in time." });
  } finally {
    clearTimeout(timer);
  }
};
