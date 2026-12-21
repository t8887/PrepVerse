# PrepVerse brand assets

The mark is a serif **P** with a lime full stop ("P."). The P is the EB Garamond SemiBold glyph that the app already uses for its titles (SIL Open Font License 1.1), converted to outlines. The full stop is the same font's period, set under the bowl.

## Colours (from `src/theme/tokens.ts`)

| Use | Dark theme | Light theme |
| --- | --- | --- |
| Background | `#0f0e0c` (neutral950) | `#f4f2e6` (neutral50) |
| P | `#eeebe5` (neutral100) | `#0f0e0c` (neutral950) |
| Dot | `#d8de8a` (lime300) | `#3b4320` (olive700) |

## Files

| File | Size | What it is |
| --- | --- | --- |
| `assets/images/icon.png` | 1024 × 1024 | Full-bleed icon (iOS and fallback) |
| `assets/images/android-icon-foreground.png` | 1024 × 1024 | Adaptive icon foreground. The mark stays inside the 66 dp safe circle. |
| `assets/images/android-icon-background.png` | 1024 × 1024 | Adaptive icon background (solid `#0f0e0c`) |
| `assets/images/android-icon-monochrome.png` | 1024 × 1024 | Android 13+ themed icon (white on transparent; the system tints it) |
| `assets/images/splash-icon-dark.png` | 1024 × 1024 | Splash mark for the dark theme (transparent; inside the central 2/3 circle) |
| `assets/images/splash-icon-light.png` | 1024 × 1024 | Splash mark for the light theme |
| `assets/brand/logo.svg` | vector | The icon as outlines (no font needed) |
| `assets/brand/mark.svg` | vector | The mark alone on transparent |

## app.json

```json
{
  "expo": {
    "icon": "./assets/images/icon.png",
    "userInterfaceStyle": "automatic",
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/images/android-icon-foreground.png",
        "backgroundImage": "./assets/images/android-icon-background.png",
        "monochromeImage": "./assets/images/android-icon-monochrome.png"
      }
    },
    "plugins": [
      ["expo-splash-screen", {
        "image": "./assets/images/splash-icon-light.png",
        "backgroundColor": "#f4f2e6",
        "imageWidth": 200,
        "dark": { "image": "./assets/images/splash-icon-dark.png", "backgroundColor": "#0f0e0c" }
      }]
    ]
  }
}
```

Merge these keys into the existing config; don't replace other plugins.
