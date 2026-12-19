import { getActor } from '$lib/server/actor';
import { getRepo } from '$lib/server/context';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	getActor(event);
	const templates = getRepo()
		.listTemplates()
		.map((x) => ({ id: x.id, name: x.name }));
	return { templates };
};
