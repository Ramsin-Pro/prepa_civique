import MarkdownIt from 'markdown-it';

// Pages éditoriales (FAQ, pages légales) écrites en Markdown dans le back-office.
// Le HTML brut est refusé : seul le Markdown est interprété.
const md = new MarkdownIt({ html: false, linkify: true, typographer: false });

// Liens et images acceptés : adresses web, email, téléphone, chemins du site et ancres. Tout le reste (javascript:,
// data:, vbscript:, file:…) est rendu en texte simple, même si un compte du back-office l'a saisi. Pour une image,
// seules celles du site : la politique de sécurité du contenu bloquerait de toute façon les autres.
const SAFE_LINK = /^(https?:\/\/|mailto:|tel:|\/(?![/\\])|#)/i;
const SAFE_IMAGE = /^\/(?![/\\])/;
md.validateLink = (url: string) => {
  const trimmed = url.trim();
  return SAFE_LINK.test(trimmed) && !/[\u0000-\u001f\u007f]/.test(trimmed);
};
const defaultImage = md.renderer.rules.image ?? ((tokens, index, options, _env, self) => self.renderToken(tokens, index, options));
md.renderer.rules.image = (tokens, index, options, env, self) => {
  const token = tokens[index]!;
  if (!SAFE_IMAGE.test(String(token.attrGet('src') ?? ''))) return md.utils.escapeHtml(token.content);
  return defaultImage(tokens, index, options, env, self);
};

// Les liens vers d'autres sites s'ouvrent dans un nouvel onglet.
const defaultLinkOpen = md.renderer.rules.link_open ?? ((tokens, index, options, _env, self) => self.renderToken(tokens, index, options));
md.renderer.rules.link_open = (tokens, index, options, env, self) => {
  const href = String(tokens[index]!.attrGet('href') ?? '');
  if (/^https?:\/\//i.test(href)) {
    tokens[index]!.attrSet('target', '_blank');
    tokens[index]!.attrSet('rel', 'noopener noreferrer');
  }
  return defaultLinkOpen(tokens, index, options, env, self);
};

// Chaque titre reçoit une ancre (« /cgv#17-packs-de-places-pour-les-structures ») : les autres pages peuvent y renvoyer.
const slugify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

md.renderer.rules.heading_open = (tokens, index, options, _env, self) => {
  const heading = tokens[index]!;
  const text = tokens[index + 1]?.children?.map((child) => child.content).join('') ?? '';
  if (text && (heading.tag === 'h2' || heading.tag === 'h3')) heading.attrSet('id', slugify(text));
  return self.renderToken(tokens, index, options);
};

export const renderMarkdown = (source: string) => md.render(source);
