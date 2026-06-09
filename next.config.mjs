/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Prisma needs to be treated as an external on the server runtime.
  serverExternalPackages: ["@prisma/client", "prisma"],
};

export default nextConfig;
