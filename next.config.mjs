/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ["sql.js", "basic-ftp"],
  },
};

export default nextConfig;
