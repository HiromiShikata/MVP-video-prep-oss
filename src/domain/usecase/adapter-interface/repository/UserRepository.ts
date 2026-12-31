import type { User } from "../../../entity/user";

export interface UserRepository {
	findById(userId: string): Promise<User | null>;
	findByEmail(email: string): Promise<User | null>;
	save(user: User): Promise<void>;
}
