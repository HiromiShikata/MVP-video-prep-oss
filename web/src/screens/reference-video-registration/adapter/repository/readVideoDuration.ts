/**
 * Reads the length of a chosen video from its metadata in the browser, so the
 * user never types it. The result is whole seconds; the promise rejects when
 * the browser cannot read the metadata.
 */
export const readVideoDurationSeconds = (file: File): Promise<number> =>
	new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const video = document.createElement("video");
		const finish = () => {
			URL.revokeObjectURL(url);
			video.removeAttribute("src");
			video.load();
		};
		video.preload = "metadata";
		video.onloadedmetadata = () => {
			const seconds = video.duration;
			finish();
			if (Number.isFinite(seconds)) {
				resolve(Math.floor(seconds));
			} else {
				reject(new Error("The video duration is not a finite number"));
			}
		};
		video.onerror = () => {
			finish();
			reject(new Error("The video metadata could not be read"));
		};
		video.src = url;
	});
