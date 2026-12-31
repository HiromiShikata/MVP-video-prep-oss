import type { SessionState } from "./session";

export type SessionLoadState =
	| { status: "loading" }
	| { status: "signedOut" }
	| { status: "signedIn"; session: SessionState }
	| { status: "failed"; message: string };
