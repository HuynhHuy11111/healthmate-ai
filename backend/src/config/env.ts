import "dotenv/config";

const DEFAULT_PORT = 5000;

const parsePort = (value: string | undefined): number => {
  if (value === undefined || value.trim() === "") {
    return DEFAULT_PORT;
  }

  const port = Number(value);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }

  return port;
};

const getMongoDbUri = (): string => {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    throw new Error("MONGODB_URI is required");
  }

  return uri;
};

export const env = {
  port: parsePort(process.env.PORT),
  mongodbUri: getMongoDbUri(),
} as const;
