import { t } from './i18n';
import type { Criterion, DecisionDoc, RatingsDoc } from './schema';
import { ratingKey } from './schema';
import type { Result } from './engine';
import { isGrouped } from './groups';
import { fmtNum, fmtPct, fmtRange, fmtScore, fmtWin, noticeText } from './format';

export interface ReportModel {
	doc: DecisionDoc;
	ratings: RatingsDoc;
	attachments: { id: string; filename: string }[];
}

export interface ReportOptions {
	/** Origin used for attachment links, e.g. `https://example.com`. */
	baseUrl: string;
	/** Link attachments (otherwise only their file names are listed). */
	includeFiles: boolean;
	/** Path prefix of the file route; the attachment id is appended. */
	filePath: string;
	/** ISO date (YYYY-MM-DD) printed in the footer; passed in so the function stays pure. */
	generatedOn: string;
}

const cell = (s: string) => s.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
const line = (s: string) => s.replace(/\r?\n/g, ' ');
const linkText = (s: string) => line(s).replace(/([[\]])/g, '\\$1');
const unitSuffix = (c: Criterion) => (c.unit ? ` ${c.unit}` : '');
const num = (c: Criterion, v: number) => `${fmtNum(v)}${unitSuffix(c)}`;

/** "Decision title" → "decision-title" for download file names. */
export function slugify(title: string): string {
	const s = title
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return s || t('report.untitled');
}

export const reportFilename = (title: string, isoDate: string) => `${slugify(title)}-${isoDate}.md`;

/** SPEC §8. Pure: same inputs ⇒ same string. */
export function renderReport(model: ReportModel, result: Result, opts: ReportOptions): string {
	const { doc, ratings, attachments } = model;
	const optName = (id: string) => doc.options.find((o) => o.id === id)?.name ?? '';
	const out: string[] = [];
	const push = (...l: string[]) => out.push(...l, '');

	push(`# ${line(doc.title)}`);

	if (doc.status === 'decided') {
		const date = (doc.decidedAt ?? '').slice(0, 10);
		const chosen = doc.chosenOptionId ? optName(doc.chosenOptionId) : '';
		let status = chosen
			? t('report.decided', { date, option: chosen })
			: t('report.decidedNoOption', { date });
		if (doc.chosenOptionId && result.topOptionId && doc.chosenOptionId !== result.topOptionId)
			status += ` ${t('report.differs', { top: optName(result.topOptionId) })}`;
		push(status);
	} else push(t('report.draft'));

	if (doc.decisionNote.trim()) push(`## ${t('report.note')}`, '', doc.decisionNote.trim());
	if (doc.description.trim()) push(`## ${t('report.description')}`, '', doc.description.trim());

	// ---- Result ----
	push(`## ${t('report.result')}`);
	const ranked = result.ranking.map((id) => result.options.find((o) => o.optionId === id)!);
	if (ranked.length === 0) push(t('report.noRanking'));
	else {
		out.push(
			`| ${t('results.col.rank')} | ${t('results.col.option')} | ${t('results.col.score')} | ${t('results.col.range')} | ${t('results.col.win')} |`,
			'| ---: | --- | ---: | ---: | ---: |'
		);
		for (const o of ranked)
			out.push(
				`| ${o.rank} | ${cell(optName(o.optionId))} | ${fmtScore(o.score!)} | ${fmtRange(o.scoreMin!, o.scoreMax!)} | ${fmtWin(o.winProbability!)} |`
			);
		out.push('');
	}

	const excluded = result.options.filter((o) => o.status === 'excluded');
	const atRisk = result.options.filter((o) => o.status === 'ranked' && o.atRisk.length > 0);
	const incomplete = result.options.filter((o) => o.status === 'incomplete');
	if (excluded.length + atRisk.length + incomplete.length > 0) {
		push(`### ${t('report.excludedIncomplete')}`);
		for (const o of excluded)
			out.push(
				'- ' +
					t('report.excluded', {
						option: optName(o.optionId),
						reasons: o.excludedReasons
							.map((r) =>
								t('results.excluded.reason', {
									criterion: r.criterionName,
									value: fmtNum(r.value),
									threshold: fmtNum(r.threshold)
								})
							)
							.join('; ')
					})
			);
		for (const o of atRisk)
			out.push(
				'- ' +
					t('report.atRisk', {
						option: optName(o.optionId),
						criteria: o.atRisk.map((r) => r.criterionName).join(', ')
					})
			);
		for (const o of incomplete)
			out.push(
				'- ' +
					t('report.incomplete', {
						option: optName(o.optionId),
						missing: o.missing.map((m) => m.criterionName).join(', '),
						score: o.partialScore === null ? '–' : fmtScore(o.partialScore)
					})
			);
		out.push('');
	}

	push(`### ${t('report.uncertainty')}`);
	if (result.notices.length === 0) out.push(`- ${t('report.noNotices')}`);
	for (const n of result.notices) out.push(`- ${noticeText(n, optName)}`);
	for (const s of result.stability) {
		const c = doc.criteria.find((x) => x.id === s.criterionId);
		if (!c) continue;
		let text = t('results.interval', {
			criterion: c.name,
			lo: fmtPct(s.lo),
			hi: fmtPct(s.hi)
		});
		if (s.sensitive) text += t('report.sensitiveFlag', { flag: t('results.sensitive') });
		out.push(`- ${text}`);
	}
	out.push('');

	// ---- Criteria & weights ----
	push(`## ${t('report.criteria')}`);
	const grouped = isGrouped(doc);
	const groupName = (id: string) => doc.groups.find((g) => g.id === id)?.name ?? '';
	out.push(
		`| ${t('results.col.criterion')} |${grouped ? ` ${t('report.col.group')} |` : ''} ${t('report.col.type')} | ${t('report.col.range')} | ${t('report.col.mustHave')} | ${t('report.col.weightPct')} |`,
		`| --- |${grouped ? ' --- |' : ''} --- | --- | --- | ---: |`
	);
	doc.criteria.forEach((c, i) => {
		const type = c.kind === 'scale' ? t('report.type.scale') : t('report.type.raw');
		const must =
			c.mustHaveThreshold === null
				? '–'
				: `${c.best < c.worst ? '≤' : '≥'} ${num(c, c.mustHaveThreshold)}`;
		out.push(
			`| ${cell(c.name)} |${grouped ? ` ${cell(groupName(c.groupId))} |` : ''} ${type} | ${num(c, c.worst)} → ${num(c, c.best)} | ${must} | ${fmtPct(result.weights[i] ?? 0)} |`
		);
	});
	out.push('');
	if (grouped) {
		push(`### ${t('report.groups')}`);
		for (const g of doc.groups) {
			const w = doc.criteria.reduce(
				(sum, c, i) => (c.groupId === g.id ? sum + (result.weights[i] ?? 0) : sum),
				0
			);
			out.push(`- ${cell(g.name)}: ${fmtPct(w)} %`);
		}
		out.push('');
	}
	if (doc.weightingMode === 'ahp' && result.ahp) {
		if (!grouped) push(t('report.ahp', { cr: result.ahp.cr.toFixed(2) }));
		else {
			for (const m of result.ahpMatrices)
				out.push(
					'- ' +
						(m.groupId === null
							? t('report.ahpGroups', { cr: m.info.cr.toFixed(2) })
							: t('report.ahpInGroup', { name: groupName(m.groupId), cr: m.info.cr.toFixed(2) }))
				);
			out.push('');
		}
	}

	// ---- Ratings & evidence ----
	push(`## ${t('report.ratings')}`);
	const fileLabel = new Map(attachments.map((a) => [a.id, a.filename]));
	for (const o of doc.options) {
		push(`### ${line(o.name)}`);
		out.push(
			`| ${t('results.col.criterion')} | ${t('report.col.value')} | ${t('report.col.minMax')} | ${t('report.col.confidence')} |`,
			'| --- | ---: | ---: | --- |'
		);
		for (const c of doc.criteria) {
			const r = ratings.ratings[ratingKey(o.id, c.id)];
			out.push(
				r
					? `| ${cell(c.name)} | ${num(c, r.value)} | ${fmtNum(r.min)}–${fmtNum(r.max)} | ${r.confidence ?? '–'} |`
					: `| ${cell(c.name)} | – | – | – |`
			);
		}
		out.push('');
		for (const c of doc.criteria) {
			const r = ratings.ratings[ratingKey(o.id, c.id)];
			if (!r) continue;
			const files = r.attachmentIds.filter((id) => fileLabel.has(id));
			if (!r.justification.trim() && r.links.length === 0 && files.length === 0) continue;
			push(`**${line(c.name)}:** ${r.justification.trim()}`.trimEnd());
			for (const l of r.links) out.push(`- [${linkText(l.title ?? l.url)}](${l.url})`);
			for (const id of files) {
				const name = linkText(fileLabel.get(id)!);
				out.push(
					opts.includeFiles ? `- [${name}](${opts.baseUrl}${opts.filePath}/${id})` : `- ${name}`
				);
			}
			if (r.links.length + files.length > 0) out.push('');
		}
	}

	out.push('---', '', t('report.generated', { date: opts.generatedOn }), '');
	return out.join('\n');
}
