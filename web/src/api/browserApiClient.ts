import { createApiClient } from "./apiClient";

export const UNAUTHORIZED_EVENT_NAME = "stylecut:unauthorized";

/**
 * The one API client the screens use. A protected request answered with 401
 * dispatches an event; the session state listens for it and shows the login
 * screen.
 */
export const browserApiClient = createApiClient({
	fetchFunction: (input, init) => fetch(input, init),
	onUnauthorized: () => {
		window.dispatchEvent(new Event(UNAUTHORIZED_EVENT_NAME));
	},
});
