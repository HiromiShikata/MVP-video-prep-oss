/** Formats a UTC timestamp as `YYYY-MM-DD` in UTC, so every viewer sees the same day. */
export const formatUtcDate = (timestamp: string): string => {
	const date = new Date(timestamp);
	if (Number.isNaN(date.getTime())) {
		return "—";
	}
	const year = String(date.getUTCFullYear());
	const month = String(date.getUTCMonth() + 1).padStart(2, "0");
	const day = String(date.getUTCDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
};

/**
 * Formats a UTC timestamp in the viewer's time zone as `YYYY-MM-DD HH:mm`,
 * without a time zone name.
 */
export const formatLocalDateTime = (timestamp: string): string => {
	const date = new Date(timestamp);
	if (Number.isNaN(date.getTime())) {
		return "—";
	}
	const pad = (value: number): string => String(value).padStart(2, "0");
	const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
