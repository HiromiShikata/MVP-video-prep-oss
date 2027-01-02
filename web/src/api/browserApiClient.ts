import { createApiClient } from "./apiClient";

export const UNAUTHORIZED_EVENT_NAME = "stylecut:unauthorized";

export const browserApiClient = createApiClient({
	fetchFunction: (input, init) => fetch(input, init),
	onUnauthorized: () => {
		window.dispatchEvent(new Event(UNAUTHORIZED_EVENT_NAME));
	},
});
