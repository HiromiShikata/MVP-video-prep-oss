import type { User } from "../../../domain/entity/user";
import type { UserRepository } from "../../../domain/usecase/adapter-interface/repository/UserRepository";

type UserRow = {
	id: string;
	email: string;
	name: string;
	display_language: User["displayLanguage"];
	password_hash: string | null;
	account_kind: User["accountKind"];
};

const toUser = (row: UserRow): User => ({
	id: row.id,
	email: row.email,
	name: row.name,
	displayLanguage: row.display_language,
	passwordHash: row.password_hash,
	accountKind: row.account_kind,
});

export class D1UserRepository implements UserRepository {
	constructor(private readonly db: D1Database) {}

	async findById(userId: string): Promise<User | null> {
		const row = await this.db
			.prepare("SELECT * FROM users WHERE id = ?")
			.bind(userId)
			.first<UserRow>();
		return row === null ? null : toUser(row);
	}

	async findByEmail(email: string): Promise<User | null> {
		const row = await this.db
			.prepare("SELECT * FROM users WHERE email = ?")
			.bind(email)
			.first<UserRow>();
		return row === null ? null : toUser(row);
	}

	async save(user: User): Promise<void> {
		await this.db
			.prepare(
				`INSERT INTO users (id, email, name, display_language, password_hash, account_kind)
				 VALUES (?, ?, ?, ?, ?, ?)
				 ON CONFLICT (id) DO UPDATE SET
				   email = excluded.email,
				   name = excluded.name,
				   display_language = excluded.display_language,
				   password_hash = excluded.password_hash,
				   account_kind = excluded.account_kind`,
			)
			.bind(
				user.id,
				user.email,
				user.name,
				user.displayLanguage,
				user.passwordHash,
				user.accountKind,
			)
			.run();
	}
}
