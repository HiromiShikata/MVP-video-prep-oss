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
