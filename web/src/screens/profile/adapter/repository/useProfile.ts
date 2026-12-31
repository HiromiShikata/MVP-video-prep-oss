import { browserApiClient } from "../../../../api/browserApiClient";
import type { SessionUser } from "../../../../session/session";

export type ProfileUpdate = {
	name: string;
	displayLanguage: "ja" | "en";
};

/** `PATCH /api/profile` and `PUT /api/profile/password` for the signed-in user. */
const profileRepository = {
	/** The server answers `{ user }`; the screen reads the user from it. */
	updateProfile: async (update: ProfileUpdate): Promise<SessionUser> => {
		const answer = await browserApiClient.request<{ user: SessionUser }>({
			method: "PATCH",
			path: "/api/profile",
			body: update,
		});
		return answer.user;
	},
	changePassword: (
		currentPassword: string,
		newPassword: string,
	): Promise<void> =>
		browserApiClient.request<void>({
			method: "PUT",
			path: "/api/profile/password",
			body: { currentPassword, newPassword },
		}),
};

export const useProfile = () => profileRepository;
