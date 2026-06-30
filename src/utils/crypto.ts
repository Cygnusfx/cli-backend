import crypto from "crypto";
import { env } from "../config/env";

const ALGORITHM = "aes-256-cbc";
const KEY = Buffer.from(env.ENCRYPTION_KEY, "hex");

export function encrypt(text: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  const encrypted = cipher.update(text, "utf8", "hex") + cipher.final("hex");
  // store iv alongside the encrypted text, separated by a colon —
  // you need the same iv to decrypt later
  return iv.toString("hex") + ":" + encrypted;
}

export function decrypt(encryptedText: string): string {
  const [ivHex, encrypted] = encryptedText.split(":");
  const iv = Buffer.from(ivHex, "hex");
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
  return decipher.update(encrypted, "hex", "utf8") + decipher.final("utf8");
}
