# Typsy Gypsy website

The site for typsygypsyband.com. It's one page built from the files in `content/` and the photos in `media/`.

- **Text, photos and page sections:** edited in Pages CMS (https://app.pagescms.org). Saving there commits to this repo, and Cloudflare rebuilds the site in a minute or two.
- **Shows, show notes and the set list:** stay in the "Typsy Gypsy Calendar 2026" Google Sheet. The site reads them live, so no rebuild is needed.

## Hosting on Cloudflare (Workers)

The site runs as a Cloudflare Worker: `dist/` is served as static files, and `worker/` handles the booking form at `/api/contact`. Settings live in `wrangler.jsonc`.

Workers & Pages > Create application > From Git repository > Continue with GitHub, pick this repo, then:

| Setting | Value |
|---|---|
| Project name | `typsy-gypsy` (must match `name` in wrangler.jsonc) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Non-production branch deploy command | `npx wrangler versions upload` |
| Path / root directory | leave blank |

No build variables are needed: `.node-version` sets Node 22. Every push to `main` (including Pages CMS saves) rebuilds and deploys.

### Booking form email

The form emails through Resend (free tier). `FROM_EMAIL` and `TO_EMAIL` are already set in `wrangler.jsonc`. In Resend, verify the domain typsygypsyband.com and make an API key. Then in Cloudflare, open the Worker > Settings > Variables and secrets and add `RESEND_API_KEY` as a **Secret**. Until it's set, the form tells visitors to email the band instead.

### Domain

A Worker custom domain needs the domain's DNS on Cloudflare, so the domain stays registered at GoDaddy but its nameservers move:

1. Cloudflare dashboard > Add a domain > `typsygypsyband.com`, Free plan. Cloudflare copies the existing DNS records; check that any email (MX) records came over.
2. At GoDaddy, change the domain's nameservers to the two Cloudflare gives you, and wait for Cloudflare to show the domain as active.
3. Worker > Settings > Domains & Routes > Add > Custom domain: `typsygypsyband.com`, then again for `www.typsygypsyband.com`. Remove any old A or CNAME records for those names first if Cloudflare says they conflict.
4. Add Resend's DNS records in Cloudflare's DNS page (not GoDaddy).

## Editing in Pages CMS

Sign in at https://app.pagescms.org with GitHub, open this repo, and the editor follows `.pages.yml`. To give someone access, open the repo there, go to Collaborators, and invite them by email. They don't need a GitHub account.

Event pages and the home page have a **Sections** list. Sections can be added, removed and dragged: text, photo + text, photo row, FAQ, button banner, package cards, small tiles and bullet list. Photos can be any size: the build resizes and crops them. The **Photo focus** field picks what part of a photo to keep (auto finds the subject).

## Working locally

```
npm install
npm run build
npx wrangler dev   # site and booking form at http://localhost:8787
```
