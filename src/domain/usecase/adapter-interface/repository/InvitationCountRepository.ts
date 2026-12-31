export interface InvitationCountRepository {
	countExpired(tenantId: string, now: string): Promise<number>;
}
