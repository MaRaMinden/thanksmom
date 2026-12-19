import type { Actor } from '$lib/server/actor';

declare global {
	namespace App {
		interface Locals {
			actor?: Actor;
		}
	}
}
export {};
