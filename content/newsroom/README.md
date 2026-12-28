# How to post a story

1. Copy any story in this folder and rename it. The file name becomes the web address,
   so `spring-cruise-news.md` becomes `/newsroom/spring-cruise-news/`.
2. Fill in the details between the `---` lines, then write the story below them.
3. Set `published: true` when it is ready. With `published: false` it stays off the website,
   but this repository is public, so anyone can still read the draft on GitHub.

| Field | What it does |
|---|---|
| title, date, category, summary | Required. Date format is 2026-12-31, or 2026-12 when only the month is known. |
| brand | The brand the story is about. |
| image | A photo name from assets/images/photos (such as `cruise-deck`), or a full path such as `/assets/images/news/my-photo.jpg`. |
| image_alt | A short description of the photo. |
| image_position | Optional. Moves the crop, such as `50% 20%` for near the top. |
| link, link_text | Optional button at the end of the story. |
| featured | Set to true to hold the story in the top spot. |

Story text supports paragraphs, `## Headings`, `- lists`, `**bold**`, `*italics*`, and `[links](/contact/)`.

Pages are built by `node scripts/build-newsroom.mjs`.
