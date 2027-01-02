import type { ClipJobMessage } from "../../clip/ClipJobMessage";

export interface ClipJobQueue {
	send(message: ClipJobMessage): Promise<void>;
}
