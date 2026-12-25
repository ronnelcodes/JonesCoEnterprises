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

## Brand architecture
Eight JonesyCo brands across four divisions: Creative and Media; Travel and Experiences;
Technology, Business, and Professional Services; and Consumer Products and Lifestyle.
Corporate and Shared Services is the parent backbone. Divisions are management categories,
not separate companies. Phoenix Pride Project is an independent nonprofit in planning,
separate from JonesyCo ownership and governance.

Tagline: Creativity. Community. Impact.
Short promise: Welcomed. Seen. Well cared for.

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
