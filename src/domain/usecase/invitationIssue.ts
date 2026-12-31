import type { Clock } from "./adapter-interface/external/Clock";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { TokenGenerator } from "./adapter-interface/external/TokenGenerator";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type {
	InvitationAssignment,
	InvitationRecord,
	InvitationRepository,
} from "./adapter-interface/repository/InvitationRepository";
import { addSecondsToTimestamp } from "../entity/timestamp";

export const invitationLifetimeSeconds = 60 * 60 * 24 * 7;

export type InvitationIssueDependencies = {
	invitationRepository: InvitationRepository;
	tokenGenerator: TokenGenerator;
	tokenHasher: TokenHasher;
	idGenerator: IdGenerator;
	clock: Clock;
};

export type IssuedInvitation = { record: InvitationRecord; token: string };

export const issueInvitation = async (
	dependencies: InvitationIssueDependencies,
	input: {
		tenantId: string;
		email: string;
		assignment: InvitationAssignment;
	},
): Promise<IssuedInvitation> => {
	const now = dependencies.clock.now();
	const token = dependencies.tokenGenerator.generate();
	const expiresAt = addSecondsToTimestamp(now, invitationLifetimeSeconds);
	if (!expiresAt.ok) {
		throw new Error(expiresAt.error.reason);
	}
	const record: InvitationRecord = {
		invitation: {
			id: dependencies.idGenerator.generate(),
			tenantId: input.tenantId,
			email: input.email,
			tokenHash: await dependencies.tokenHasher.hash(token),
			expiresAt: expiresAt.value,
			cancelledAt: null,
			usedAt: null,
		},
		assignment: input.assignment,
	};
	await dependencies.invitationRepository.save(record);
	return { record, token };
};
