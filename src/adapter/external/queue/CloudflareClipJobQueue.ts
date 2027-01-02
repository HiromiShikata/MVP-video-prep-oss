import type { ClipJobMessage } from "../../../domain/usecase/clip/ClipJobMessage";
import type { ClipJobQueue } from "../../../domain/usecase/adapter-interface/external/ClipJobQueue";

export class CloudflareClipJobQueue implements ClipJobQueue {
	constructor(private readonly queue: Queue<ClipJobMessage>) {}

	async send(message: ClipJobMessage): Promise<void> {
		await this.queue.send(message);
	}
}
