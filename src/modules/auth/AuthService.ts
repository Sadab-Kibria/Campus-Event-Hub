import crypto from "crypto";
import { ConflictError, UnauthorizedError, ValidationError } from "@/domain/errors";
import { IUserRepository } from "@/domain/repositories";
import { User, UserRole } from "@/domain/types";

export interface RegisterUserInput {
  name: string;
  email: string;
  role: UserRole;
}

const VALID_ROLES: ReadonlySet<UserRole> = new Set(["STUDENT", "ORGANIZER", "ADMIN"]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Module 1: Authentication & Role Management
 * Handles user registration, email validation, and organizer authorization checks.
 */
export class AuthService {
  constructor(private readonly userRepo: IUserRepository) {}

  /**
   * Registers a new user after validating name, email syntax, role, and uniqueness.
   */
  public async registerUser(input: RegisterUserInput): Promise<User> {
    const trimmedName = input.name?.trim();
    const normalizedEmail = input.email?.trim().toLowerCase();

    if (!trimmedName || trimmedName.length < 2) {
      throw new ValidationError("Name must be at least 2 characters long.");
    }
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      throw new ValidationError("Please provide a valid email address.");
    }
    if (!VALID_ROLES.has(input.role)) {
      throw new ValidationError("Role must be STUDENT, ORGANIZER, or ADMIN.");
    }

    const existing = await this.userRepo.findByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictError(`An account with email '${normalizedEmail}' already exists.`);
    }

    const user: User = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: trimmedName,
      email: normalizedEmail,
      role: input.role,
      createdAt: new Date().toISOString(),
    };

    return this.userRepo.save(user);
  }

  public async getUserById(userId: string): Promise<User | null> {
    return this.userRepo.findById(userId);
  }

  public async listUsers(): Promise<User[]> {
    return this.userRepo.findAll();
  }

  /**
   * Verifies that the given user exists and holds ORGANIZER or ADMIN privileges.
   */
  public async assertCanManageEvents(userId: string): Promise<User> {
    if (!userId) {
      throw new UnauthorizedError("Organizer userId is required.");
    }
    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new UnauthorizedError("User account not found.");
    }
    if (user.role !== "ORGANIZER" && user.role !== "ADMIN") {
      throw new UnauthorizedError(
        `Role '${user.role}' is not authorized to create or manage events.`
      );
    }
    return user;
  }
}
