import { getActor } from '$lib/server/actor';
import { getRepo } from '$lib/server/context';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	getActor(event);
	return { thanksmomns: getRepo().list() };
};
