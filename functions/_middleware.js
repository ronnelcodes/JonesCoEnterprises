export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.pathname === "/impact" || url.pathname.startsWith("/impact/")) {
    const target = url.hostname.endsWith(".pages.dev")
      ? "https://jonesco-impact.pages.dev/"
      : "https://impact.jonesycoent.com/";
    return Response.redirect(target, 302);
  }
  return context.next();
}
