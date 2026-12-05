import type {NextConfig} from 'next'

const nextConfig: NextConfig = {
  output: process.env.REVIEW_STACK_STANDALONE === '1' ? 'standalone' : undefined,
  poweredByHeader: false,
  reactStrictMode: true,
}

export default nextConfig
