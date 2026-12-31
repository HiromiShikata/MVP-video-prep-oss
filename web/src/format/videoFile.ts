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
