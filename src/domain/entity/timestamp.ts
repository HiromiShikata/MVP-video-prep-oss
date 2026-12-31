export type Timestamp = string;

const utcTimestampPattern =
	/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

export const isUtcTimestamp = (value: string): value is Timestamp =>
	utcTimestampPattern.test(value) && !Number.isNaN(Date.parse(value));

export const timestampToEpochMilliseconds = (value: Timestamp): number =>
	Date.parse(value);

export const addSecondsToTimestamp = (
	value: Timestamp,
	seconds: number,
): Timestamp => new Date(Date.parse(value) + seconds * 1000).toISOString();
