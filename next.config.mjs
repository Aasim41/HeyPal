/** @type {import('next').NextConfig} */
const pagesBasePath = process.env.PAGES_BASE_PATH || '';

const nextConfig = {
  output: 'export',
  ...(pagesBasePath ? { basePath: pagesBasePath } : {}),
  trailingSlash: true,
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  images: {
    unoptimized: true
  },
  typescript: {
    ignoreBuildErrors: true
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion', 'chart.js', 'gsap'],
  },
};

export default nextConfig;
