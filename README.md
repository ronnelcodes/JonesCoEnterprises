# JonesyCo Enterprises Website

Parent company website for JonesyCo Enterprises, Las Vegas, Nevada.
Live site: https://jonesycoent.com
Platform: Cloudflare Pages, static HTML, CSS, and JavaScript. No build command. Output root.

## Pages
- Home: /
- About: /about/
- Divisions: /divisions/
- Brands: /brands/
- Values: /values/
- Founder: /founder/
- Impact: /impact/
- Newsroom: /newsroom/
- Contact: /contact/
- Privacy: /privacy/
- Terms: /terms/
- Staff intranet: /staff/ (sign-in required, hidden from search engines)

Old paths /companies.html and /approach.html redirect to /brands/ and /divisions/.

## JonesyCo Impact
Impact is a page of this site at /impact/. The old address, impact.jonesycoent.com,
is a separate Cloudflare Pages project (jonesco-impact) that builds from the impact/
directory. impact/_redirects sends its visitors to https://jonesycoent.com/impact/.

## Newsroom
Stories are text files in content/newsroom. See the README there for how to post one.
The build script writes /newsroom/, the homepage news section, the RSS feed, and the sitemap.
GitHub runs it when a story changes on main.

## Brand architecture
Eight JonesyCo brands across four divisions: Creative and Media; Travel and Experiences;
Technology, Business, and Professional Services; and Consumer Products and Lifestyle.
Corporate and Shared Services is the parent backbone. Divisions are management categories,
not separate companies. Community impact content lives at /impact/. Tagline: Creativity. Community. Impact.
Short promise: Welcomed. Seen. Well cared for.

## Design and photography
Styles: assets/css/site.css. Script: assets/js/site.js. Fonts are self-hosted in assets/fonts.
Photo sources and licenses are listed in PHOTO-CREDITS.md.

## Contact form
The form posts to /api/contact, a Cloudflare Pages Function. It validates Turnstile,
stores submissions in the CONTACT_DB D1 database, and emails a notification using
server configured environment variables. Secrets are never stored in this repo.

Public contact: office@jonesycoent.com

## Staff intranet
Staff sign in at /staff/ to read announcements, guides, work links, brand standards, and the staff list.
Administrators post content and manage people from inside the site.

This repository is public. Staff content, names, and keys never go in it. Content is stored in the
D1 database (STAFF_DB if bound, otherwise CONTACT_DB) in tables that start with staff_, which the
site creates by itself. The API is the last section of _worker.js. It only answers on jonesycoent.com.

First setup, once:
1. In Cloudflare Pages, open the project, then Settings, then Variables and Secrets.
2. For Production, add a Secret named STAFF_SETUP_KEY with a long random value (20 characters or more).
3. Redeploy, open /staff/, and create the first administrator.
4. Delete STAFF_SETUP_KEY. Setup stays closed once an administrator exists.

To add someone: People, Add a person, then send them the link. Links work once and expire in 7 days.
When someone leaves: People, Turn off access. This signs them out right away.

## Palette
- Royal Purple: #6A2CA0
- Midnight Navy: #0D1326
- Royal Gold: #D99A2E
- Antique Gold: #B87312
- Platinum: #F2F2F2
- Pure White: #FFFFFF

## Thank-you message and automatic reply
After someone sends the form they see a thank-you with what happens next. The site also emails them a short automatic reply
from this brand's public address, using the same Cloudflare Email Sending settings as the notification email. Sending to customers
needs the Workers Paid plan and this domain set up under Email Sending. Until then the form still works and the reply is skipped.
The Cloudflare logs show "auto_reply sent" or the reason it failed. Set the variable AUTO_REPLY to off to stop it.
