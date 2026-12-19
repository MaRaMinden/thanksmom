import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../markdown';

describe('renderMarkdown XSS', () => {
	const bad = [
		'<script>alert(1)</script>',
		'<img src=x onerror=alert(1)>',
		'[x](javascript:alert(1))',
		'[x](data:text/html,<script>alert(1)</script>)',
		'text <b onclick="x()">hi</b> and <a href="javascript:x">y</a>',
		'![x](javascript:alert(1))',
		'<https://ok.example>',
		'<mailto:a@b.c>'
	];
	for (const src of bad)
		it(`neutralises ${src}`, () => {
			const html = renderMarkdown(src);
			expect(html).not.toMatch(/<script/i);
			expect(html).not.toMatch(/<img/i);
			expect(html).not.toMatch(/<[a-z][^>]*\son\w+\s*=/i);
			expect(html).not.toMatch(/href="(javascript|data|mailto):/i);
		});

	it('escapes raw HTML as text', () => {
		expect(renderMarkdown('<script>alert(1)</script>')).toContain('&lt;script&gt;');
	});

	it('renders normal Markdown', () => {
		const html = renderMarkdown(
			'# Title\n\n- one\n- two\n\n*em* and **strong**\n\n[ok](https://example.com/a?b=1&c=2)'
		);
		expect(html).toContain('<h1>Title</h1>');
		expect(html).toContain('<ul>');
		expect(html).toContain('<li>one</li>');
		expect(html).toContain('<em>em</em>');
		expect(html).toContain('<strong>strong</strong>');
		expect(html).toContain(
			'<a href="https://example.com/a?b=1&amp;c=2" rel="noopener noreferrer nofollow" target="_blank">ok</a>'
		);
	});
});
