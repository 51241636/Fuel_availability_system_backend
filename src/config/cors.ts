/**
 * Origins allowed to call the REST API and to open a Socket.IO connection.
 * Extra origins can be added with CORS_ORIGINS="https://a.com,https://b.com" in .env
 */
const defaultOrigins = [
  "https://fuel-availability-system-frontend-8.vercel.app",
  "https://fuel-availability-system-frontend-8jo2-git-main-pis9.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

export const getAllowedOrigins = (): string[] => {
  const extra = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  return [...defaultOrigins, ...extra];
};
