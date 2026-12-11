# Google Sheet + Gmail enquiries: setup

For every enquiry sent from the website's contact form, the script in
[`Code.gs`](Code.gs):

1. adds a row to a Google Sheet owned by **editorsandy978@gmail.com**,
2. emails the enquiry to you, from your own Gmail to your own inbox,
3. emails the client a short "I've received your enquiry" note, also from
   your Gmail (only if they gave an email address).

Because Gmail itself sends these emails, they really come from
editorsandy978@gmail.com, and Gmail, Outlook and others trust them. With
this connected you don't need Resend.

Everything is done while signed in to Google as **editorsandy978@gmail.com**.

---

## Already set up the sheet? Update the script (2 minutes)

1. Open your sheet, then **Extensions → Apps Script**.
2. Click in the code, press **Ctrl + A**, then **Delete**.
3. Open the raw [`Code.gs`](https://raw.githubusercontent.com/sandeep28428-arch/Portfolio/main/google-sheet-log/Code.gs),
   press **Ctrl + A**, **Ctrl + C**, go back and press **Ctrl + V**.
   Then **Ctrl + S** to save.
4. Pick **setup** in the function menu and press **▶ Run**. Google asks for
   permission again, this time to send email as you:
   **Review permissions → your account → Advanced → Go to … (unsafe) → Allow**.
5. Optional: pick **testEmail** and press **▶ Run**. A sample alert arrives
   in your inbox.
6. Publish the new version **without changing the link**:
   **Deploy → Manage deployments → ✏️ (Edit) → Version: New version → Deploy**.
   Don't use "New deployment", which would create a new link.

Nothing needs to change in Vercel.

---

## First-time setup (about 5 minutes)

### 1. Create the sheet and paste the script
1. Go to **sheets.new** and name the sheet `Portfolio enquiries`.
2. **Extensions → Apps Script**. Delete what's there, paste in the whole
   of `Code.gs` and save.
3. Pick **setup** and press **▶ Run**, then allow access
   (**Advanced → Go to … (unsafe) → Allow**). "Unsafe" only means you wrote
   the script yourself and Google hasn't reviewed it.
   An **Enquiries** tab with column headers now exists.

### 2. Publish it as a web app
1. **Deploy → New deployment**, click the gear icon and choose **Web app**.
2. Set **Execute as: Me** and **Who has access: Anyone**, then **Deploy**.
3. Copy the **Web app URL** (it ends in `/exec`), not the Deployment ID.
   Open it in a browser: it should show `"ok":true`.

### 3. Connect it to the website
1. In Vercel, go to **Settings → Environment Variables** and add
   `SHEET_WEBHOOK_URL` with the Web app URL as its value
   (Production + Preview).
2. **Deployments → newest → ⋯ → Redeploy**.
3. Check https://sandeepramgiri.vercel.app/api/contact. It shows
   `"sheet":true` when connected.

Keep the Web app URL private. It lives only in Vercel.

---

## Inbox, not spam

- **Your alerts** come from your own address, so they land in your inbox.
  If you ever find one in Spam, open it and click **Not spam**.
- **Phone pop-ups:** in the Gmail app, go to **Settings → your account →
  Notifications → All**. Gmail may stay quiet for mail you sent to
  yourself. If you get no pop-up after a test enquiry, add the Resend email
  as well (`RESEND_API_KEY` in Vercel). Its alerts come from a different
  address, so they always notify you. You would then get two alerts per
  enquiry; set `EMAIL_ME = false` at the top of the script if you only
  want the Resend one.
- **Client notes and your replies** really come from Gmail's servers, so
  they are trusted. To keep it that way, keep emails short and plain, with
  few links and no large attachments, and ask regular clients to add
  editorsandy978@gmail.com to their contacts.

## Settings at the top of the script

| Setting | What it does |
|---|---|
| `EMAIL_ME` | `true` sends you each enquiry by email |
| `EMAIL_CLIENT` | `true` sends the client a "received" note |
| `CLIENT_SUBJECT`, `CLIENT_LINES` | the wording of the client note |
| `CLIENT_NOTES_PER_DAY` | safety limit (default 40), so nobody can use your form to spam people |

The same address gets at most one client note every 6 hours. Free Gmail
accounts can send about 100 emails a day through scripts.

After changing any setting: **Ctrl + S**, then **Deploy → Manage
deployments → ✏️ → New version → Deploy**.
