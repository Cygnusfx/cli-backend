import dotenv from "dotenv";
dotenv.config();

// This function crashes the process immediately if a required
// env variable is missing — better to fail at startup than
// randomly at runtime when a request comes in
function required(key: string): string {
  const value = process.env[key];
  if (!value) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
  return value;
}

export const env = {
  PORT: parseInt(process.env.PORT ?? "3000"),
  DATABASE_URL: required("DATABASE_URL"),
  DIRECT_URL: required("DIRECT_URL"),
  ENCRYPTION_KEY: required("ENCRYPTION_KEY"),
  JWT_SECRET: required("JWT_SECRET"),
  NODE_ENV: process.env.NODE_ENV ?? "development",
  isDev: process.env.NODE_ENV !== "production",
};
