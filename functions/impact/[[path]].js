export async function onRequest(context) {
  const url = new URL(context.request.url);
  const rest = url.pathname.replace(/^\/impact\/?/, '');
  const base = url.hostname.endsWith('.pages.dev')
    ? 'https://jonesco-impact.pages.dev/'
    : 'https://impact.jonesycoent.com/';
  return Response.redirect(base + rest + url.search, 302);
}
