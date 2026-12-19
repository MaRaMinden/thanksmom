import { getActor } from '$lib/server/actor';
import { getRepo } from '$lib/server/context';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	getActor(event);
	return {
		templates: getRepo()
			.listTemplates()
			.map((x) => ({
				id: x.id,
				name: x.name,
				description: x.description,
				builtin: x.builtin,
				criteria: x.payload.criteria.map((c) => c.name)
			}))
	};
};
