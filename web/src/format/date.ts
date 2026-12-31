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
