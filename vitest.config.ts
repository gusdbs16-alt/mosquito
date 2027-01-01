import { defineConfig } from 'vitest/config';

// 봇이 여러 밤을 끝까지 하는 시험은 느린 컴퓨터에서 5초를 넘는다
export default defineConfig({ test: { include: ['tests/*.test.ts'], setupFiles: ['tests/setup.mjs'], testTimeout: 60000 } });
