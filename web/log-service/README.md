# The play log

When somebody plays, the game tells a small service (`worker.js`) on Cloudflare's free plan. `log.html`, behind the "Play log" button on the start page, reads it with a passphrase. The service checks the passphrase itself, so the page gives nothing away without it.

Kept for one year: internet address, country, region, city and network (from Cloudflare); device and browser, language, time zone, screen size, the page they came from; time played in VR and on the screen, areas with time, finished or not and frame rate, the ending reached, problems starting VR. The start page tells players so.

## Switching it on (once, about 5 minutes)
1. Make a free account at https://dash.cloudflare.com/sign-up and confirm the email address. No payment card is needed.
2. Open [this link](https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%5D&accountId=*&zoneId=all&name=crater-lake-log). It fills in a new API token that may edit Workers scripts and read account settings. Choose **Continue to summary**, **Create Token**, and copy the token. Cloudflare shows it only once.
3. On GitHub, open [the repository's Actions secrets](https://github.com/bbagnall72/crater_lake/settings/secrets/actions) and add two with **New repository secret**:
   - `CLOUDFLARE_API_TOKEN`: the token
   - `LOG_PASSPHRASE`: words of your choice that open the log, at least 12 letters. Four random words are good.
4. Open [the publishing workflow](https://github.com/bbagnall72/crater_lake/actions/workflows/pages.yml), choose **Run workflow** and run it on `main`.

After a few minutes the start page says that play is logged, and the "Play log" button asks for the passphrase. A brand-new Cloudflare address can take a few minutes longer.

To change the passphrase, change the secret and run the workflow again. If the token reaches more than one Cloudflare account, also add `CLOUDFLARE_ACCOUNT_ID`.

## How it works
- `publish.mjs` runs in the workflow before the page is built. It puts the service on Cloudflare and gives its address to the build as `LOG_URL`. Without the secrets, or in a local build, there is no log and nothing is sent.
- The free plan allows 100,000 messages a day. The game sends one when play starts and stops and one a minute in between.
- Eight wrong passphrases from one address close the log to that address for 15 minutes.
- `npm run test:log` checks all of it on your own computer, without an account.
