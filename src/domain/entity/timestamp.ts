import { type DomainResult, fail, succeed } from "../result";

export type Timestamp = string;

export type TimestampError = { reason: "not_utc_timestamp" };

const utcTimestampPattern =
	/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

const canonicalizeUtcTimestamp = (value: string): string =>
	value.replace(
		/(\.\d{1,3})?Z$/,
		(_match: string, fraction?: string) =>
			`${(fraction ?? ".000").padEnd(4, "0")}Z`,
	);

export const parseUtcTimestamp = (
	value: string,
): DomainResult<number, TimestampError> => {
	if (!utcTimestampPattern.test(value)) {
		return fail({ reason: "not_utc_timestamp" });
	}
	const epochMilliseconds = Date.parse(value);
	if (Number.isNaN(epochMilliseconds)) {
		return fail({ reason: "not_utc_timestamp" });
	}
	if (
		new Date(epochMilliseconds).toISOString() !==
		canonicalizeUtcTimestamp(value)
	) {
		return fail({ reason: "not_utc_timestamp" });
	}
	return succeed(epochMilliseconds);
};

export const isUtcTimestamp = (value: string): value is Timestamp =>
	parseUtcTimestamp(value).ok;

export const addSecondsToTimestamp = (
	value: Timestamp,
	seconds: number,
): DomainResult<Timestamp, TimestampError> => {
	const parsed = parseUtcTimestamp(value);
	if (!parsed.ok) {
		return fail(parsed.error);
	}
	return succeed(new Date(parsed.value + seconds * 1000).toISOString());
};
