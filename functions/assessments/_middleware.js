// Link previews (WhatsApp, email, LinkedIn) read the HTML before any script runs, and every route
// shares index.html, so a shared assessment link used to preview as the recruitment homepage.
// This sets the title, description and Open Graph tags for /assessments and /assessments/<slug>.
// HTMLRewriter escapes the text it writes; the title comes only from a published definition.
const SITE = 'Talent Tree Assessments';
const LANDING = 'Talent Tree recruits for blue-chip companies across South Africa. These short assessments let you show the work-ready skills behind your CV.';

export async function previewFor(env, pathname) {
  const slug = (/^\/assessments\/([a-z0-9-]{1,80})\/?$/.exec(pathname) || [])[1];
  if (!slug || !env?.ASSESSMENT_DB) return {title: SITE, description: LANDING};
  try {
    const row = await env.ASSESSMENT_DB.prepare("SELECT title FROM assessment_definitions WHERE slug=? AND status='published'").bind(slug).first();
    if (row?.title) return {title: `${row.title} — ${SITE}`, description: `${row.title}: a Talent Tree candidate assessment. Read what it involves, then start when you are ready.`};
  } catch { /* the page still loads; it just keeps the generic preview */ }
  return {title: SITE, description: LANDING};
}

export async function onRequest(context) {
  const response = await context.next();
  if (context.request.method !== 'GET' || !(response.headers.get('content-type') || '').includes('text/html')) return response;
  const url = new URL(context.request.url);
  const {title, description} = await previewFor(context.env, url.pathname);
  const meta = (attr, name, content) => `<meta ${attr}="${name}" content="${escapeAttr(content)}">`;
  const tags = [
    meta('property', 'og:type', 'website'), meta('property', 'og:site_name', 'Talent Tree'),
    meta('property', 'og:title', title), meta('property', 'og:description', description),
    meta('property', 'og:url', url.origin + url.pathname), meta('name', 'twitter:card', 'summary'),
  ].join('');
  return new HTMLRewriter()
    .on('title', {element(el) { el.setInnerContent(title); }})
    .on('meta[name="description"]', {element(el) { el.setAttribute('content', description); }})
    .on('head', {element(el) { el.append(tags, {html: true}); }})
    .transform(response);
}

function escapeAttr(value) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
