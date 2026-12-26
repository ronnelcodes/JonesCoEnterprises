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
- Contact: /contact/
- Privacy: /privacy/
- Terms: /terms/

Old paths /companies.html and /approach.html redirect to /brands/ and /divisions/.

## JonesyCo Impact
The impact/ directory is a separate Cloudflare Pages project (jonesco-impact)
intended for impact.jonesycoent.com. The main project redirects /impact/* to
that subdomain so impact content is not served under the main domain.

## Brand architecture
Eight JonesyCo brands across four divisions: Creative and Media; Travel and Experiences;
Technology, Business, and Professional Services; and Consumer Products and Lifestyle.
Corporate and Shared Services is the parent backbone. Divisions are management categories,
not separate companies. Community impact content lives on the JonesyCo Impact subdomain. Tagline: Creativity. Community. Impact.
Short promise: Welcomed. Seen. Well cared for.

## Design and photography
Styles: assets/css/site.css. Script: assets/js/site.js. Fonts are self-hosted in assets/fonts.
Photo sources and licenses are listed in PHOTO-CREDITS.md.

## Contact form
The form posts to /api/contact, a Cloudflare Pages Function. It validates Turnstile,
stores submissions in the CONTACT_DB D1 database, and emails a notification using
server configured environment variables. Secrets are never stored in this repo.

Public contact: office@jonesycoent.com

## Palette
- Royal Purple: #6A2CA0
- Midnight Navy: #0D1326
- Royal Gold: #D99A2E
- Antique Gold: #B87312
- Platinum: #F2F2F2
- Pure White: #FFFFFF
