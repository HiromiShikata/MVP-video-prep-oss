import type { Env } from "../../../worker/env";
import type { PermissionActor } from "../../../domain/entity/permissionDecision";
import type { User } from "../../../domain/entity/user";

export type ApiBindings = Pick<Env, "DB">;

export type ApiVariables = {
	user: User;
	sessionToken: string;
	sessionId: string;
	actor: PermissionActor;
};

export type ApiEnvironment = {
	Bindings: ApiBindings;
	Variables: ApiVariables;
};

export const sessionCookieName = "stylecut_session";
