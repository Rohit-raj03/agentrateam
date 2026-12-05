import dotenv from "dotenv";
dotenv.config();

export const config = {
  PORT: Number(process.env.PORT) || 5050,
  NODE_ENV: process.env.NODE_ENV || "development",
  MONGO_URI: process.env.MONGO_URI,
  ACCESS_TOKEN_SECRET: process.env.ACCESS_TOKEN_SECRET,
  REFRESH_TOKEN_SECRET: process.env.REFRESH_TOKEN_SECRET,
  ACCESS_TOKEN_EXPIRES_IN: process.env.ACCESS_TOKEN_EXPIRES_IN || "15m",
  REFRESH_TOKEN_EXPIRES_IN: process.env.REFRESH_TOKEN_EXPIRES_IN || "7d",
  CLIENT_URL: process.env.CLIENT_URL
    ? process.env.CLIENT_URL.trim().replace(/\/+$/, "")
    : "http://localhost:5173",
  LOCAL_CLIENT_URL: process.env.LOCAL_CLIENT_URL
    ? process.env.LOCAL_CLIENT_URL.trim().replace(/\/+$/, "")
    : "http://localhost:5173",
  IMAGEKIT_PRIVATE_KEY: process.env.IMAGEKIT_PRIVATE_KEY,
  IMAGEKIT_PUBLIC_KEY: process.env.IMAGEKIT_PUBLIC_KEY,
  IMAGEKIT_URL_ENDPOINT: process.env.IMAGEKIT_URL_ENDPOINT,
  MAX_FILE_SIZE_BYTES:
    Number(process.env.MAX_FILE_SIZE_BYTES) || 5 * 1024 * 1024, // 5 MB
  MAX_WORKSPACE_FILE_SIZE_BYTES:
    Number(process.env.MAX_WORKSPACE_FILE_SIZE_BYTES) || 50 * 1024 * 1024, // 50 MB
  TRASH_RETENTION_DAYS: Number(process.env.TRASH_RETENTION_DAYS) || 30,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  GOOGLE_CALLBACK_URL:
    process.env.GOOGLE_CALLBACK_URL ||
    `${(process.env.CLIENT_URL || "http://localhost:5173").trim().replace(/\/+$/, "")}/auth/google/callback`,
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_SECURE: process.env.SMTP_SECURE === "true",
  SMTP_EMAIL: process.env.SMTP_EMAIL || process.env.SMTP_USER,
  SMTP_APP_PASSWORD: process.env.SMTP_APP_PASSWORD || process.env.SMTP_PASS,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  INVITATION_EXPIRY_HOURS: Number(process.env.INVITATION_EXPIRY_HOURS) || 48,
};

export default config;
