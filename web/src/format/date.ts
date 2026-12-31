export const formatUtcDate = (timestamp: string): string => {
	const date = new Date(timestamp);
	if (Number.isNaN(date.getTime())) {
		return "—";
	}
	const year = String(date.getFullYear());
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	const hours = String(date.getHours()).padStart(2, "0");
	const minutes = String(date.getMinutes()).padStart(2, "0");
	return `${year}-${month}-${day} ${hours}:${minutes}`;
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
