/**
 * Reads the length of a video file in the browser, rounded up to whole
 * seconds. This is a browser-native read, so no server call is made for it.
 */
export const readVideoDurationSeconds = (file: Blob): Promise<number> =>
	new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const video = document.createElement("video");
		video.preload = "metadata";
		const finish = (action: () => void) => {
			URL.revokeObjectURL(url);
			video.removeAttribute("src");
			action();
		};
		video.onloadedmetadata = () =>
			finish(() => {
				if (Number.isFinite(video.duration) && video.duration > 0) {
					resolve(Math.ceil(video.duration));
				} else {
					reject(new Error("The video has no readable length"));
				}
			});
		video.onerror = () =>
			finish(() => reject(new Error("The video could not be read")));
		video.src = url;
	});
