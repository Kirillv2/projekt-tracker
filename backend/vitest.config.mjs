export default {
  test: {
    globals: true,
    testTimeout: 30000,
    hookTimeout: 30000,
    env: {
      JWT_SECRET: 'test-secret',
    },
  },
};