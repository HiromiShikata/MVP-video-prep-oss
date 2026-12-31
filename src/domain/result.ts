export type DomainResult<T, E> =
	{ ok: true; value: T } | { ok: false; error: E };

export const succeed = <T>(value: T): { ok: true; value: T } => ({
	ok: true,
	value,
});

export const fail = <E>(error: E): { ok: false; error: E } => ({
	ok: false,
	error,
});
