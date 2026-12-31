export const acceptedVideoExtensions: ReadonlyArray<string> = [".mp4", ".mov"];

export const acceptedVideoMimeTypes: ReadonlyArray<string> = [
	"video/mp4",
	"video/quicktime",
];

/** The file input's `accept` value, so the picker offers only accepted files. */
export const videoFileInputAccept = [
	...acceptedVideoExtensions,
	...acceptedVideoMimeTypes,
].join(",");

/** A file is accepted when its extension or its MIME type is MP4 or MOV. */
export const isAcceptedVideoFile = (file: {
	name: string;
	type: string;
}): boolean => {
	const lowerName = file.name.toLowerCase();
	const byExtension = acceptedVideoExtensions.some((extension) =>
		lowerName.endsWith(extension),
	);
	return byExtension || acceptedVideoMimeTypes.includes(file.type);
};

/**
 * The content type the server stores with a source media. Only MP4 and MOV are
 * accepted, so the type comes from the MIME type when it names one, and from
 * the extension otherwise. Null when the file is not an accepted video.
 */
export const acceptedVideoContentTypeOf = (file: {
	name: string;
	type: string;
}): "video/mp4" | "video/quicktime" | null => {
	if (file.type === "video/mp4" || file.type === "video/quicktime") {
		return file.type;
	}
	const lowerName = file.name.toLowerCase();
	if (lowerName.endsWith(".mp4")) {
		return "video/mp4";
	}
	if (lowerName.endsWith(".mov")) {
		return "video/quicktime";
	}
	return null;
};
