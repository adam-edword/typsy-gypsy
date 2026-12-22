# Typsy Gypsy website

The site for typsygypsyband.com. It's one page built from the files in `content/` and the photos in `media/`.

- **Text, photos and page sections:** edited in Pages CMS (https://app.pagescms.org). Saving there commits to this repo, and Cloudflare rebuilds the site in about a minute.
- **Shows, show notes and the set list:** stay in the "Typsy Gypsy Calendar 2026" Google Sheet. The site reads them live, so no rebuild is needed.

## Hosting on Cloudflare Pages

Workers & Pages > Create > Pages > Connect to Git, pick this repo, then:

| Setting | Value |
|---|---|
| Framework preset | None |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Environment variable | `NODE_VERSION` = `22` |

The `functions/` folder is picked up on its own and runs the booking form at `/api/contact`.

### Booking form email

The form emails through Resend (free tier). In Resend, verify the domain typsygypsyband.com (it gives DNS records to add at GoDaddy) and make an API key. Then in Cloudflare, Pages project > Settings > Variables and secrets, add:

- `RESEND_API_KEY` (as a secret)
- `FROM_EMAIL` = `Typsy Gypsy Website <website@typsygypsyband.com>`
- `TO_EMAIL` = `typsygypsybooking@gmail.com`

Redeploy after adding them. Until they're set, the form tells visitors to email the band instead.

### Domain

Pages project > Custom domains > add `typsygypsyband.com` and `www.typsygypsyband.com`, and add the records it shows at GoDaddy.

## Editing in Pages CMS

Sign in at https://app.pagescms.org with GitHub, open this repo, and the editor follows `.pages.yml`. To give someone access, open the repo there, go to Collaborators, and invite them by email. They don't need a GitHub account.

Event pages and the home page have a **Sections** list. Sections can be added, removed and dragged: text, photo + text, photo row, FAQ, button banner, package cards, small tiles and bullet list. Photos can be any size: the build resizes and crops them. The **Photo focus** field picks what part of a photo to keep (auto finds the subject).

## Working locally

```
npm install
npm run build
npx serve dist
```
