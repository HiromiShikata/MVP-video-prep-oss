const asciiFileNameCharacterPattern = /[^\x20-\x7e]/g;

export const attachmentContentDisposition = (fileName: string): string => {
	const ascii = fileName
		.replace(asciiFileNameCharacterPattern, "_")
		.replace(/["\\]/g, "_");
	const pct = encodeURIComponent(fileName).replace(
		/['()*]/g,
		(character) =>
			({ "'": "%27", "(": "%28", ")": "%29", "*": "%2A" })[character] ??
			character,
	);
	return `attachment; filename="${ascii}"; filename*=UTF-8''${pct}`;
};
