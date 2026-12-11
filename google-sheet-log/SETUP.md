# Google Sheet enquiry log: setup (about 5 minutes, once)

Every enquiry from the website's contact form is added as a new row in a
Google Sheet owned by **editorsandy978@gmail.com**. This works alongside the
email. Either one alone is enough for the form to work.

## 1. Create the sheet and paste the script

1. Sign in to Google as **editorsandy978@gmail.com**.
2. Open **sheets.new** to create a blank sheet. Name it `Portfolio enquiries`.
3. Go to **Extensions → Apps Script**.
4. Delete everything in `Code.gs`, then paste in the whole of
   [`Code.gs`](Code.gs) from this folder. Press **Save** (the disk icon).
5. In the function menu at the top, pick **setup** and press **Run**.
   - Google asks for permission: choose your account, then
     **Advanced → Go to (project name) (unsafe) → Allow**. "Unsafe" only
     means you wrote the script yourself and Google hasn't reviewed it.
   - Back in the sheet, a tab called **Enquiries** with column headers
     now exists.

## 2. Publish it as a web app

1. In Apps Script, press **Deploy → New deployment**.
2. Click the gear icon next to "Select type" and choose **Web app**.
3. Set:
   - **Execute as:** Me (editorsandy978@gmail.com)
   - **Who has access:** Anyone
4. Press **Deploy**, then copy the **Web app URL**. It ends in `/exec`.

To check it, open that URL in a browser. You should see
`{"ok":true,"info":"Portfolio enquiry log is running."}`

## 3. Connect it to the website

1. In Vercel, open the project, then **Settings → Environment Variables**.
2. Add one:
   - **Key:** `SHEET_WEBHOOK_URL`
   - **Value:** the Web app URL you copied
   - Tick **Production** and **Preview**, then **Save**.
3. Go to **Deployments**, open the newest one, and click **⋯ → Redeploy**.
4. Send a test enquiry from the website. A new row appears in the sheet
   within a second or two.

Keep the Web app URL private. It lives only in Vercel, so visitors never see it.

## See enquiries on your phone

- Install the **Google Sheets** app and sign in as editorsandy978@gmail.com.
  The `Portfolio enquiries` sheet lists every enquiry, newest at the bottom.
- The instant pop-up alert comes from the enquiry email, not the sheet,
  because the script adds rows as you and Google doesn't notify you about
  your own edits.
- Use the **Status** column (it starts as "New") to track who you've replied to.

## If you change the script later

Use **Deploy → Manage deployments → (pencil) Edit → Version: New version →
Deploy**. This keeps the same URL, so nothing in Vercel needs changing.
