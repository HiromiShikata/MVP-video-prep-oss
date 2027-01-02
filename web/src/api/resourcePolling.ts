import type { ResourceState } from "./resourceState";

export const RESOURCE_POLL_INTERVAL_MS = 5000;

export type ResourcePolling<T> = {
	pollWhile: (data: T) => boolean;
};

export const shouldPollResource = <T>(
	state: ResourceState<T>,
	polling: ResourcePolling<T> | undefined,
): boolean =>
	state.status === "loaded" && (polling?.pollWhile(state.data) ?? false);
