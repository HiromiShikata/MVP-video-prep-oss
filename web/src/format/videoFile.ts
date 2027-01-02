export const acceptedVideoExtensions: ReadonlyArray<string> = [".mp4", ".mov"];

export const acceptedVideoMimeTypes: ReadonlyArray<string> = [
	"video/mp4",
	"video/quicktime",
];

export const videoFileInputAccept = [
	...acceptedVideoExtensions,
	...acceptedVideoMimeTypes,
].join(",");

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
