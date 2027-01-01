/**
 * Draws the first frame (0 seconds) of a chosen video onto a canvas in the
 * browser and returns it as PNG bytes. The promise rejects when the browser
 * cannot decode the frame.
 */
export const captureFirstFrame = (file: File): Promise<Uint8Array> =>
	new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const video = document.createElement("video");
		video.muted = true;
		video.preload = "auto";
		const finish = () => {
			URL.revokeObjectURL(url);
			video.removeAttribute("src");
			video.load();
		};
		video.onloadeddata = () => {
			const canvas = document.createElement("canvas");
			canvas.width = video.videoWidth;
			canvas.height = video.videoHeight;
			const context = canvas.getContext("2d");
			if (context === null) {
				finish();
				reject(new Error("The canvas context is not available"));
				return;
			}
			context.drawImage(video, 0, 0, canvas.width, canvas.height);
			canvas.toBlob((blob) => {
				finish();
				if (blob === null) {
					reject(new Error("The first frame could not be encoded"));
					return;
				}
				blob.arrayBuffer().then(
					(buffer) => resolve(new Uint8Array(buffer)),
					(error: unknown) => reject(error),
				);
			}, "image/png");
		};
		video.onerror = () => {
			finish();
			reject(new Error("The first frame could not be decoded"));
		};
		video.src = url;
	});
