import { UserRepository } from '../repositories/user.repository.js';
import { AuthUtils } from '../utils/auth.js';
import type { RegisterInput, LoginInput, AuthResponse } from '../types/index.js';

export class AuthService {
  static async register(userData: RegisterInput): Promise<AuthResponse> {
    // 1. Business logic: verify uniqueness
    const emailExists = await UserRepository.existsByEmail(userData.email);
    if (emailExists) {
      throw new Error('Email already registered');
    }

    const usernameExists = await UserRepository.existsByUsername(userData.username);
    if (usernameExists) {
      throw new Error('Username already taken');
    }

    // 2. Business logic: hash password in AuthService
    const passwordHash = await AuthUtils.hashPassword(userData.password);

    // 3. Persist via repository
    const user = await UserRepository.create({
      email: userData.email,
      username: userData.username,
      passwordHash,
      firstName: userData.firstName ?? null,
      lastName: userData.lastName ?? null,
    });

    // 4. Generate token
    const token = AuthUtils.generateToken(user.id);

    // 5. Return sanitized user data
    const { passwordHash: _hash, ...userWithoutPassword } = user;

    return {
      user: userWithoutPassword,
      token,
    };
  }

  static async login(credentials: LoginInput): Promise<AuthResponse> {
    const { email, password } = credentials;

    // 1. Retrieve user by email
    const user = await UserRepository.findByEmail(email);
    if (!user) {
      throw new Error('Invalid email or password');
    }

    // 2. Business logic: verify password hash in AuthService
    const isValid = await AuthUtils.verifyPassword(password, user.passwordHash);
    if (!isValid) {
      throw new Error('Invalid email or password');
    }

    // 3. Generate token
    const token = AuthUtils.generateToken(user.id);

    // 4. Return sanitized user data
    const { passwordHash: _hash, ...userWithoutPassword } = user;

    return {
      user: userWithoutPassword,
      token,
    };
  }

  static async verifyToken(token: string): Promise<{ userId: string } | null> {
    return AuthUtils.verifyToken(token);
  }

  static async getCurrentUser(userId: string) {
    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new Error('User not found');
    }

    const { passwordHash: _hash, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }
}