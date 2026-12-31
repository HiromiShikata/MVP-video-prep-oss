import type { ResourceState } from "./resourceState";

type StatesOf<Values extends readonly unknown[]> = {
	[Index in keyof Values]: ResourceState<Values[Index]>;
};

/**
 * One state for a screen that needs several resources: loading while any is
 * loading, failed when any failed, and loaded with the combined data when all
 * are loaded.
 */
export const combineResourceStates = <
	Values extends readonly unknown[],
	Result,
>(
	states: StatesOf<Values>,
	combine: (...values: Values) => Result,
): ResourceState<Result> => {
	const list: ReadonlyArray<ResourceState<unknown>> = states;
	const failed = list.find((state) => state.status === "failed");
	if (failed !== undefined && failed.status === "failed") {
		return { status: "failed", message: failed.message };
	}
	if (list.some((state) => state.status === "loading")) {
		return { status: "loading" };
	}
	const values = list.map((state) =>
		state.status === "loaded" ? state.data : undefined,
	) as unknown as Values;
	return { status: "loaded", data: combine(...values) };
};
