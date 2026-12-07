import bcrypt from "bcryptjs";

import UserModel from "../models/User.js";

const BCRYPT_SALT_ROUNDS = 12;

export class EmailAlreadyExistsError extends Error {
  constructor() {
    super("An account with this email already exists");
    this.name = "EmailAlreadyExistsError";
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super("Invalid email or password");
    this.name = "InvalidCredentialsError";
  }
}

interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export interface RegisteredUser {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}

interface LoginUserInput {
  email: string;
  password: string;
}

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}

const isDuplicateKeyError = (error: unknown): error is { code: number } =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11_000;

export const registerUser = async (
  input: RegisterUserInput,
): Promise<RegisteredUser> => {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existingUser = await UserModel.exists({ email: normalizedEmail });

  if (existingUser) {
    throw new EmailAlreadyExistsError();
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);

  try {
    const user = await UserModel.create({
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
    });

    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
    };
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      throw new EmailAlreadyExistsError();
    }

    throw error;
  }
};

export const loginUser = async (
  input: LoginUserInput,
): Promise<AuthenticatedUser> => {
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await UserModel.findOne({ email: normalizedEmail })
    .select("+passwordHash")
    .exec();

  if (!user) {
    throw new InvalidCredentialsError();
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);

  if (!passwordMatches) {
    throw new InvalidCredentialsError();
  }

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
};

export const updateUserName = async (
  userId: string,
  name: string,
): Promise<AuthenticatedUser | null> => {
  const user = await UserModel.findByIdAndUpdate(
    userId,
    { $set: { name } },
    { new: true, runValidators: true },
  ).exec();
  if (!user) return null;

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
};

export const getUserById = async (
  userId: string,
): Promise<AuthenticatedUser | null> => {
  const user = await UserModel.findById(userId).exec();

  if (!user) {
    return null;
  }

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
};
