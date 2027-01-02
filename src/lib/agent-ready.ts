/** Public discovery only. No authentication, storage, or payment operations. */
export const origin = 'https://www.hacktivisthaven.tech';
export const description = 'Structured cybersecurity education through live instruction, guided learning and practical demonstrations, managed by Nexaris.my.';
export const social = [
  'https://www.instagram.com/hacktivisthaven/',
  'https://www.threads.net/@hacktivisthaven',
  'https://www.tiktok.com/@hacktivisthaven',
];
const pages = [
  ['/', 'Home'],
  ['/#about', 'About Hacktivist Haven'],
  ['/#programmes', 'Programmes and fees'],
  ['/#classes', 'Live class schedule'],
  ['/#trials', 'Trial sessions'],
  ['/#faq', 'Frequently asked questions'],
  ['/about/founder', 'Founder biography'],
  ['/about/team', 'Team'],
  ['/about/vision-mission', 'Vision and mission'],
  ['/about/csr', 'Corporate social responsibility'],
  ['/merchandise', 'Merchandise'],
  ['/#contact', 'Contact'],
  ['/privacy-policy', 'Privacy policy'],
  ['/terms-of-service', 'Terms of service'],
  ['/refund-policy', 'Refund and cancellation policy'],
  ['/acceptable-use-policy', 'Acceptable use policy'],
] as const;
const links = pages.map(([path, title]) => '- [' + title + '](' + origin + path + ')').join('\n');
export const markdown = '# Hacktivist Haven\n\n> ' + description + '\n\n'
  + 'Hacktivist Haven provides instructor-guided cybersecurity education, with practical demonstrations and responsible learning. '
  + 'Programmes include Adult, IT Student, Kids and eligible special initiatives such as Breaking Barriers: Women in Cybersecurity. '
  + 'Current fees, eligibility, class dates and availability are provided on the public homepage.\n\n'
  + '## Public pages\n\n' + links + '\n\n'
  + '## Official profiles\n\n' + social.map(url => '- ' + url).join('\n') + '\n\n'
  + 'Contact: kitten@nexaris.my. Student records, account information and payments are not available through agent tools.\n';
export const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': origin + '/#organization', name: 'Hacktivist Haven',
      url: origin + '/', logo: origin + '/brand/hh.png', description, sameAs: social,
      contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: 'kitten@nexaris.my' } },
    { '@type': 'WebSite', '@id': origin + '/#website', name: 'Hacktivist Haven', url: origin + '/',
      publisher: { '@id': origin + '/#organization' }, inLanguage: 'en' },
    { '@type': 'WebPage', '@id': origin + '/#webpage', url: origin + '/', name: 'Hacktivist Haven | Practical Cybersecurity Education',
      description, isPartOf: { '@id': origin + '/#website' }, about: { '@id': origin + '/#organization' } },
    { '@type': 'Service', '@id': origin + '/#education', name: 'Cybersecurity education', serviceType: 'Instructor-guided cybersecurity training',
      provider: { '@id': origin + '/#organization' }, url: origin + '/#programmes' },
  ],
};
const definitions = [
  { name: 'get_hh_overview', description: 'Read Hacktivist Haven public organisation and programme overview.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'list_hh_public_pages', description: 'Find official public pages, schedule, fees, contact and policies.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
];
const toolText: Record<string, string> = { get_hh_overview: markdown, list_hh_public_pages: links };
export const webMcpScript = '(() => {const ctx=document.modelContext ?? navigator.modelContext; if(!ctx||typeof ctx.registerTool!=="function")return; const defs='
  + JSON.stringify(definitions) + ';const texts=' + JSON.stringify(toolText)
  + ';for(const def of defs){try{Promise.resolve(ctx.registerTool({...def,execute:async()=>({content:[{type:"text",text:texts[def.name]}]})})).catch(()=>{});}catch{}}})();';
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + pages.filter(([path]) => !path.includes('#')).map(([path]) => '<url><loc>' + origin + path + '</loc></url>').join('') + '</urlset>';
const robots = [
  'User-agent: *', 'Allow: /', 'Disallow: /dashboard/', 'Disallow: /auth/', 'Disallow: /api/',
  'Disallow: /preview/', 'Disallow: /login', 'Disallow: /register', 'Disallow: /forgot-password',
  'Disallow: /reset-password', 'Content-Signal: search=yes, ai-input=yes, ai-train=no', 'Sitemap: ' + origin + '/sitemap.xml', '',
].join('\n');
const card = {
  name: 'Hacktivist Haven', version: '1.0.0', description,
  serverInfo: { name: 'hacktivist-haven', version: '1.0.0' },
  protocolVersion: '2025-11-25', endpoint: origin + '/mcp',
  transport: { type: 'streamable-http', endpoint: origin + '/mcp', url: origin + '/mcp' },
  capabilities: { tools: { listChanged: false } }, tools: definitions,
};
export function prefersMarkdown(accept: string) {
  const ranges = accept.toLowerCase().split(',').map(item => {
    const [type, ...parameters] = item.trim().split(';');
    const quality = parameters.find(p => p.trim().startsWith('q='));
    return { type: type.trim(), q: quality ? Number(quality.trim().slice(2)) : 1 };
  });
  const md = ranges.find(r => r.type === 'text/markdown');
  const html = ranges.find(r => r.type === 'text/html');
  return !!md && md.q > 0 && md.q >= (html?.q ?? 0);
}
function publicText(body: string, contentType: string, head: boolean, vary = '') {
  return new Response(head ? null : body, { headers: {
    'Content-Type': contentType, 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff',
    ...(vary ? { Vary: vary } : {}),
  } });
}
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
async function mcp(request: Request) {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  const requestOrigin = request.headers.get('origin');
  if (requestOrigin && requestOrigin !== origin && requestOrigin !== 'https://hacktivisthaven.tech') return new Response(null, { status: 403, headers });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST' } });
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return new Response(null, { status: 415, headers });
  const rpc = (value: unknown, status = 200) => Response.json(value, { status, headers });
  const fail = (id: unknown, code: number, message: string, status = 200) => rpc({ jsonrpc: '2.0', id, error: { code, message } }, status);
  let message: unknown;
  try {
    const reader = request.body?.getReader();
    if (!reader) return fail(null, -32700, 'Parse error', 400);
    const decoder = new TextDecoder(); let body = ''; let size = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 16384) { await reader.cancel(); return new Response(null, { status: 413, headers }); }
      body += decoder.decode(part.value, { stream: true });
    }
    message = JSON.parse(body + decoder.decode());
  } catch { return fail(null, -32700, 'Parse error', 400); }
  if (!isRecord(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') return fail(null, -32600, 'Invalid Request', 400);
  const id = message.id;
  if (id !== undefined && typeof id !== 'string' && typeof id !== 'number') return fail(null, -32600, 'Invalid Request', 400);
  if (id === undefined) return new Response(null, { status: 202, headers });
  const result = (value: unknown) => rpc({ jsonrpc: '2.0', id, result: value });
  const params = isRecord(message.params) ? message.params : {};
  switch (message.method) {
    case 'initialize':
      return result({ protocolVersion: ['2025-11-25', '2025-06-18', '2025-03-26'].includes(String(params.protocolVersion)) ? params.protocolVersion : card.protocolVersion, capabilities: card.capabilities, serverInfo: card.serverInfo });
    case 'ping': return result({});
    case 'tools/list': return result({ tools: definitions });
    case 'tools/call': {
      const name = params.name;
      if (typeof name !== 'string' || !Object.hasOwn(toolText, name)) return fail(id, -32602, 'Unknown tool');
      if (params.arguments !== undefined && (!isRecord(params.arguments) || Object.keys(params.arguments).length)) return fail(id, -32602, 'No arguments expected');
      return result({ content: [{ type: 'text', text: toolText[name] }] });
    }
    default: return fail(id, -32601, 'Method not found');
  }
}
/** Called only for explicit public routes by the existing Next.js proxy. */
export async function agentResponse(request: Request, path: string): Promise<Response | null> {
  if (path === '/mcp') return mcp(request);
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const head = request.method === 'HEAD';
  if (path === '/sitemap.xml') return publicText(sitemap, 'application/xml; charset=utf-8', head);
  if (path === '/about' || path === '/contact') return Response.redirect(origin + (path === '/about' ? '/#about' : '/#contact'), 307);
  if (path === '/robots.txt') return publicText(robots, 'text/plain; charset=utf-8', head);
  if (path === '/llms.txt') return publicText(markdown, 'text/plain; charset=utf-8', head);
  if (path === '/.well-known/mcp/server-card.json') return publicText(JSON.stringify(card), 'application/json; charset=utf-8', head);
  if (path === '/index.md' || (path === '/' && prefersMarkdown(request.headers.get('accept') ?? ''))) {
    return publicText(markdown, 'text/markdown; charset=utf-8', head, 'Accept');
  }
  return null;
}
