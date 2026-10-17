import { eq, or } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { users, type User, type NewUser } from '../../db/schema.js';
import { AuthUtils } from '../utils/auth.js';
import type { UserInput, RegisterInput } from '../types/index.js';

export class UserRepository {
  static async create(userData: RegisterInput): Promise<User> {
    const passwordHash = await AuthUtils.hashPassword(userData.password);

    const newUser: NewUser = {
      email: userData.email,
      username: userData.username,
      passwordHash,
      firstName: userData.firstName ?? null,
      lastName: userData.lastName ?? null,
    };

    const [user] = await db.insert(users).values(newUser).returning();
    return user;
  }

  static async findByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    return user;
  }

  static async findByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username)).limit(1);
    return user;
  }

  static async findById(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return user;
  }

  static async findByEmailOrUsername(email: string, username: string): Promise<User | undefined> {
    const [user] = await db
      .select()
      .from(users)
      .where(or(eq(users.email, email), eq(users.username, username)))
      .limit(1);
    return user;
  }

  static async update(id: string, userData: Partial<UserInput & { password?: string }>): Promise<User | undefined> {
    const updateData: Partial<NewUser> = {
      ...userData,
      updatedAt: new Date(),
    };

    if (userData.password) {
      updateData.passwordHash = await AuthUtils.hashPassword(userData.password);
      delete (updateData as any).password;
    }

    const [user] = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, id))
      .returning();

    return user;
  }

  static async delete(id: string): Promise<boolean> {
    const result = await db.delete(users).where(eq(users.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  static async verifyCredentials(email: string, password: string): Promise<User | null> {
    const user = await this.findByEmail(email);
    if (!user) {
      return null;
    }

    const isValid = await AuthUtils.verifyPassword(password, user.passwordHash);
    return isValid ? user : null;
  }

  static async existsByEmail(email: string): Promise<boolean> {
    const user = await this.findByEmail(email);
    return !!user;
  }

  static async existsByUsername(username: string): Promise<boolean> {
    const user = await this.findByUsername(username);
    return !!user;
  }
}