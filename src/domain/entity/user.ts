export type DisplayLanguage = "ja" | "en";

export type AccountKind = "member" | "superAdmin";

export type User = {
	id: string;
	email: string;
	name: string;
	displayLanguage: DisplayLanguage;
	passwordHash: string | null;
	accountKind: AccountKind;
};
