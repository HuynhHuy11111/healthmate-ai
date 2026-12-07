import jwt, { type SignOptions } from "jsonwebtoken";

const JWT_DURATION_PATTERN = /^[1-9]\d*(?:ms|s|m|h|d|w|y)$/;

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET?.trim();

  if (!secret) {
    throw new Error("JWT configuration is missing");
  }

  return secret;
};

const getJwtConfiguration = (): {
  secret: string;
  expiresIn: SignOptions["expiresIn"];
} => {
  const secret = getJwtSecret();
  const expiresIn = process.env.JWT_EXPIRES_IN?.trim();

  if (!expiresIn) {
    throw new Error("JWT configuration is missing");
  }

  if (!JWT_DURATION_PATTERN.test(expiresIn)) {
    throw new Error("JWT_EXPIRES_IN has an invalid format");
  }

  return {
    secret,
    expiresIn: expiresIn as SignOptions["expiresIn"],
  };
};

export const createAccessToken = (userId: string): string => {
  const { secret, expiresIn } = getJwtConfiguration();

  return jwt.sign({ sub: userId }, secret, { expiresIn });
};

export const assertJwtConfigured = (): void => {
  getJwtConfiguration();
};

export const verifyAccessToken = (token: string): string => {
  const payload = jwt.verify(token, getJwtSecret());

  if (
    typeof payload === "string" ||
    typeof payload.sub !== "string" ||
    payload.sub.length === 0
  ) {
    throw new Error("Invalid token payload");
  }

  return payload.sub;
};
