import { UserRepository } from '../repositories/user.repository.js';
import { AuthUtils } from '../utils/auth.js';
import type { RegisterInput, LoginInput, AuthResponse } from '../types/index.js';

export class AuthService {
  static async register(userData: RegisterInput): Promise<AuthResponse> {
    // Check if email already exists
    const emailExists = await UserRepository.existsByEmail(userData.email);
    if (emailExists) {
      throw new Error('Email already registered');
    }

    // Check if username already exists
    const usernameExists = await UserRepository.existsByUsername(userData.username);
    if (usernameExists) {
      throw new Error('Username already taken');
    }

    // Create user in database
    const user = await UserRepository.create(userData);

    // Generate token
    const token = AuthUtils.generateToken(user.id);

    // Return user without password hash
    const { passwordHash: _hash, ...userWithoutPassword } = user;

    return {
      user: userWithoutPassword,
      token,
    };
  }

  static async login(credentials: LoginInput): Promise<AuthResponse> {
    const { email, password } = credentials;

    // Verify credentials
    const user = await UserRepository.verifyCredentials(email, password);
    if (!user) {
      throw new Error('Invalid email or password');
    }

    // Generate token
    const token = AuthUtils.generateToken(user.id);

    // Return user without password hash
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