import { Marked, type Tokens } from 'marked';

const esc = (s: string) =>
	s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

const isHttp = (href: string) => {
	try {
		const u = new URL(href);
		return u.protocol === 'http:' || u.protocol === 'https:';
	} catch {
		return false;
	}
};

const marked = new Marked({
	gfm: true,
	breaks: false,
	async: false,
	renderer: {
		// All raw HTML (block and inline) is escaped, never emitted.
		html: ({ text }: Tokens.HTML | Tokens.Tag) => esc(text),
		link(this, { href, title, tokens }: Tokens.Link) {
			const inner = this.parser.parseInline(tokens);
			if (!isHttp(href)) return inner;
			const ttl = title ? ` title="${esc(title)}"` : '';
			return `<a href="${esc(href)}"${ttl} rel="noopener noreferrer nofollow" target="_blank">${inner}</a>`;
		},
		// Images would load remote resources; show the alt text only.
		image: ({ text }: Tokens.Image) => esc(text)
	}
});

/** The single Markdown → HTML function (SPEC §3, §9). */
export function renderMarkdown(src: string): string {
	return marked.parse(src, { async: false });
}
