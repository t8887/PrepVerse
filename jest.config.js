const preset = require('jest-expo/jest-preset');

// github-slugger is ESM-only; let babel-jest transform it alongside the Expo packages.
const ESM_PACKAGES = ['github-slugger'];
const transformIgnorePatterns = preset.transformIgnorePatterns.map((p) =>
  p.startsWith('/node_modules/(?!(')
    ? p.replace('/node_modules/(?!(', `/node_modules/(?!(${ESM_PACKAGES.join('|')}|`)
    : p,
);

module.exports = {
  preset: 'jest-expo',
  transformIgnorePatterns,
  testMatch: ['**/__tests__/**/*.test.ts?(x)'],
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/test/fixtures/full/'],
  moduleNameMapper: {
    '^react-native-audio-api$': '<rootDir>/node_modules/react-native-audio-api/mock',
  },
};
