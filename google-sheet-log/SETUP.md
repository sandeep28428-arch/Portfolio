# Enquiries through your Gmail: setup

Everything runs from your own Google account (**editorsandy978@gmail.com**),
so every email really comes from your Gmail address and is trusted by
Gmail, Outlook and others.

**When someone fills in the website form**
1. A new row is added to your Google Sheet (**Enquiries** tab).
2. You get an alert email with the client's details.
3. The client gets a welcome email (if they gave an email address).

**When someone emails you directly**
Every 5 minutes the script checks your inbox. Each new conversation from a
new person gets the same welcome email as a reply, is added to the sheet,
and gets the Gmail label **Auto-replied**. Newsletters, receipts,
automatic emails and ongoing conversations are skipped, and so is all
mail that arrived before you ran `setup`.

**The welcome email**

> Dear {Name},
>
> Thank you for your interest in our services and for choosing to get in touch with us.
>
> We have received your enquiry, and we will get back to you within 24 hours.
>
> If you would like to share anything else in the meantime, such as references, footage links or your deadline, simply reply to this email.
>
> Warm regards,
> Sandeep Ramgiri
> Video Editor & Creative Director
> sandeepramgiri.vercel.app
>
> *Note: If you can't find our reply in your inbox within 24 hours, please check your Spam or Junk folder and mark our email as "Not spam".*

---

## Update the script (you already have the sheet set up)

1. Open your sheet, then **Extensions → Apps Script**.
2. Click in the code, press **Ctrl + A**, then **Delete**.
3. Open the raw [`Code.gs`](https://raw.githubusercontent.com/sandeep28428-arch/Portfolio/main/google-sheet-log/Code.gs),
   press **Ctrl + A**, **Ctrl + C**, go back and press **Ctrl + V**. Then
   press **Ctrl + S** to save.
4. Choose **setup** in the function menu and press **▶ Run**. Google asks for
   permission again (to send email, read your inbox for the auto-reply, and
   run every 5 minutes):
   **Review permissions → your account → Advanced → Go to … (unsafe) → Allow**.
   The log at the bottom says *"Ready. Inbox check every 5 minutes."*
5. Optional: choose **testEmail** and press **▶ Run**. You receive a sample
   alert and a sample welcome email.
6. Publish the new version **without changing the link**:
   **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**.
   Don't use "New deployment", which would create a new link.

Nothing needs to change in Vercel. If `RESEND_API_KEY` is still set there,
it is ignored while the Gmail script is connected, so you get one alert
per enquiry, not two. You can delete it if you like.

---

## First-time setup

1. Go to **sheets.new** and name the sheet.
2. **Extensions → Apps Script**: delete what's there, paste in the whole of
   `Code.gs`, then save.
3. Run **setup** and allow access, as in step 4 above.
4. **Deploy → New deployment**, click the gear icon, choose **Web app**,
   set **Execute as: Me** and **Who has access: Anyone**, then **Deploy**.
5. Copy the **Web app URL** (it ends in `/exec`), not the Deployment ID.
6. In Vercel, go to **Settings → Environment Variables** and add
   `SHEET_WEBHOOK_URL` with that URL (Production and Preview). Then go to
   **Deployments → newest → ⋯ → Redeploy**.
7. Check https://sandeepramgiri.vercel.app/api/contact. It shows
   `"route":"gmail (Google Sheet script)"` when connected.

Keep the Web app URL private. It lives only in Vercel.

---

## Settings at the top of the script

| Setting | What it does |
|---|---|
| `EMAIL_ME` | `true`: email each website enquiry to you |
| `WELCOME_FORM_CLIENTS` | `true`: welcome email to people who use the form |
| `WELCOME_EMAIL_SENDERS` | `true`: welcome reply to new people who email you directly |
| `WELCOME_SUBJECT`, `WELCOME_LINES`, `WELCOME_NOTE` | the wording of the welcome email |
| `SHOW_WHATSAPP_AND_CALL_BUTTONS` | `false` (default) keeps your number private; see "Your phone number" below |
| `WHATSAPP_WELCOME` | the message typed in by the WhatsApp button, if it is switched on |
| `WELCOMES_PER_DAY` | safety limit (default 40), so nobody can use your form to spam people |
| `ONE_WELCOME_PER_HOURS` | the same person gets at most one welcome in this time (default 24) |

After changing a setting: press **Ctrl + S**, then **Deploy → Manage deployments
→ ✏️ → New version → Deploy**.

To stop the inbox auto-reply, run **stopInboxCheck** (the website form keeps
working). To start it again, run **setup**.

Free Gmail accounts can send about 100 emails a day through scripts.

## Keeping emails out of Spam

- Your alerts come from your own address, so they land in your inbox. If
  one ever goes to Spam, open it and click **Not spam**.
- Phone pop-ups: in the Gmail app, go to **Settings → your account →
  Notifications → All**.
- Welcome emails and your replies come from Gmail's own servers, so they are
  trusted. Keep emails short and plain, with few links and no large
  attachments, and ask regular clients to add you to their contacts.

## Your phone number stays private

Your phone number is not on the website, in the welcome email, in the
sheet the website reads, or anywhere in this repository. Clients only ever
see your email address.

Keep in mind: **messaging or calling a client from your own phone shows
them your number** (WhatsApp shows the sender's number, and calls show
caller ID). That's why the alert email has no WhatsApp or Call buttons. To
stay private, reply to clients by email.

If you later want to contact clients by WhatsApp without revealing your
personal number:
- Get a separate business number (for example a second SIM) and use it
  with the **WhatsApp Business** app. Then set
  `SHOW_WHATSAPP_AND_CALL_BUTTONS = true` to get a one-tap **Send WhatsApp
  welcome** button in each alert (it opens WhatsApp with the welcome
  message typed in).
- Or use Meta's WhatsApp Business API for fully automatic messages from a
  business number. That needs a Meta Business account, a message template
  approved by Meta, and a small charge per message.
