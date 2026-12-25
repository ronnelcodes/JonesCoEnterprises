export async function onRequest(context) {
  const url = new URL(context.request.url);
  const target = url.hostname.endsWith('.pages.dev')
    ? 'https://jonesco-impact.pages.dev/'
    : 'https://impact.jonesycoent.com/';
  return Response.redirect(target, 302);
}
