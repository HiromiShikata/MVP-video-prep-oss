export type ResourceState<T> =
	| { status: "loading" }
	| { status: "failed"; message: string }
	| { status: "loaded"; data: T };
