import { getActor } from '$lib/server/actor';
import { getRepo } from '$lib/server/context';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = (event) => {
	getActor(event);
	event.depends('app:decisions');
	return { decisions: getRepo().list() };
};
