# Decisions

| ID    | Date       | Decision                                                                | Why                                                                                                            |
| ----- | ---------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| D-001 | 2026-12-15 | Expo + TypeScript, not native Kotlin                                    | Onkar's React Native experience; one language; React Native ExecuTorch covers on-device AI                     |
| D-002 | 2026-12-15 | expo-sqlite with FTS5 and sqlite-vec                                    | Keyword, code and vector search in one database file                                                           |
| D-003 | 2026-12-15 | Own retrieval instead of react-native-rag                               | Q&A-aware chunks and hybrid ranking fit this repo better than a generic splitter                               |
| D-004 | 2026-12-15 | Tarball first sync, tree-diff updates                                   | 3 REST calls the first time, 2 after, inside the 60-an-hour unauthenticated limit                              |
| D-005 | 2026-12-15 | WebView reader over cached HTML                                         | Tables, `<details>`, code highlighting and Mermaid render as they do on GitHub                                 |
| D-006 | 2026-12-15 | Gemini Nano hidden on the POCO F7                                       | The base F7 is not on Google's Prompt API device list                                                          |
| D-007 | 2026-12-15 | Private folders: 06, 12, 16, 21, 22                                     | Onkar's choice                                                                                                 |
| D-008 | 2026-12-15 | The app never writes to the content repo                                | Onkar's choice; progress stays on the phone, with a JSON backup                                                |
| D-009 | —          | Default generator: filled in at P0-T04                                  | Benchmark on the F7                                                                                            |
| D-010 | 2026-12-15 | Scaffold by hand in the existing folder, not `create-expo-app` template | Template ships demo code and a nested folder; `npx expo install` picks SDK 58 versions                         |
| D-011 | 2026-12-15 | ESLint 9.39.5, not 10                                                   | `eslint-config-expo` 58's bundled `eslint-plugin-react` crashes on ESLint 10 (`getFilename is not a function`) |
| D-012 | 2026-12-15 | `tsconfig` sets `types: ["jest"]`                                       | TypeScript 6 no longer auto-includes `@types/*`                                                                |
| D-013 | 2026-12-15 | `@testing-library/react-native` deferred                                | No component tests in P0-T01; add when a task needs it                                                         |

## Versions installed in P0-T01 (Expo SDK 58)

Runtime: expo ~58.1.3 · react / react-dom 19.3.0 · react-native 0.88.2 · expo-router ~58.1.0 · expo-dev-client ~58.0.23 · expo-sqlite ~58.0.19 · expo-file-system ~58.0.18 · expo-secure-store ~58.0.4 · expo-font ~58.0.12 · expo-build-properties ~58.0.12 · expo-linking ~58.0.17 · expo-constants ~58.0.16 · expo-status-bar ~58.0.6 · expo-system-ui ~58.0.7 · expo-splash-screen ~58.0.15 · @expo/ui ~58.1.2 · expo-symbols ~58.0.5 · react-native-web ^0.21.4 · react-native-screens ~4.31.0 · react-native-safe-area-context ~5.11.1 · react-native-reanimated 4.7.1 · react-native-worklets 0.13.0 · react-native-gesture-handler ~3.3.0

Dev: typescript ~6.0.3 · @types/react ~19.3.0 · jest ^30.5.2 · jest-expo ~58.0.16 · @types/jest ^30.0.0 · eslint ^9 (9.39.5) · eslint-config-expo ~58.0.4 · eslint-config-prettier ^10.2.0 · prettier ^3.10.3 · tsx ^4.23.16
