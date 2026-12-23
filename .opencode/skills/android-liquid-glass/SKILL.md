---
name: android-liquid-glass
description: >
  Implements iOS-grade Liquid Glass optics, fluid refraction, specular rims,
  and adaptive Android API tier fallbacks in Android applications based on
  @rajolabs/glass architecture and native Android RuntimeShader/RenderEffect.
---

# Android Liquid Glass Skill (Rajo Glass Architecture)

Use this skill whenever building or restyling Android screens with refractive
iOS-style Liquid Glass surfaces, floating navigation bars, pull-from-camera
refresh droplets, progressive header fades, or liquid-merging controls.

## 1. Core Architectural Invariant (Non-Negotiable)

Glass MUST stay **adjacent** to the content it refracts — never inside it.
A `GlassView` placed inside its own `GlassSource` cannot sample or bend
that source.

```
Screen Root
├── GlassSource (background wallpaper, ScrollView, FlatList, Canvas)
└── Sibling Overlay Layer (GlassView, GlassTabBar, GlassFade, GlassButton)
```

- Wrap the entire app root inside `<GlassHost>` (outside any `GlassSource`)
  so `GlassMenu` popovers render cleanly above every surface.
- Wrap screen-level pull-to-refresh with `<GlassRefresh>` outside both
  `GlassSource` and floating glass controls so droplets emerge from the front
  camera cutout.

## 2. Tuned Optical Token Defaults

| Token | Default | Purpose |
| --- | --- | --- |
| `frost` | `4` dp | Backdrop blur radius (`0` = crystal clear) |
| `refraction` | `1.0` | Rim bending strength (negative bends outward) |
| `edge` | `14` dp | Width of the refractive rim |
| `dispersion` | `0.25` | Chromatic RGB split along the edge (0–1) |
| `shine` | `0.65` | Specular rim highlight intensity (0–1) |
| `depth` | `0.18` | Inner rim shading (0–1) |
| `shadow` | `0.22` | Elevation shadow underneath glass (0–1) |
| `elasticity` | `1.0` | Touch swell & spring slosh multiplier |
| `tiltShine` | `true` | Tilt-reactive specular angle |

## 3. React Native Implementation (`@rajolabs/glass`)

- Requires React Native `0.80+` with the New Architecture enabled (native Android build required; does not run in Expo Go).
- Install: `npm install @rajolabs/glass`
- Core primitives:
  1. `GlassTabBar`: 3–5 tabs or icon-only (`pill={false}`, `labels={false}`). Holding/dragging lifts a sloshing water lens.
  2. `GlassSegments`: Segmented control whose sliding droplet refracts underlying text.
  3. `GlassMenu`: Context popover rendered inside `GlassHost` (`small` icon row up to 4, `line` separators, `checked`, `destructive`, `opens="longPress"`).
  4. `GlassButton`: Capsule with `label`, circular icon button without `label`.
  5. `GlassToggle`: Spring-elastic glass toggle.
  6. `GlassSlider`: Draggable glass thumb track.
  7. `GlassRefresh`: Pull-down camera-cutout liquid droplet.
  8. `GlassFade`: Progressive edge blur (`edge="top" | "bottom"`).
  9. `GlassContainer`: Merges up to 8 adjacent `GlassView` droplets (`spacing={24}`).
  10. `GlassView`: General-purpose glass surface with `onBrightness` light/dark callback.

## 4. Android Device Tier Matrix & Performance Rules

| Android Level | Visual Capabilities |
| --- | --- |
| **Android 13+ (API 33+)** | Full AGSL `RuntimeShader` rim bending, chromatic dispersion, `RenderEffect` blur, specular rim, tilt shine |
| **Android 12 (API 31–32)** | Frosted `RenderEffect` blur, tint, and specular rim (no rim bending) |
| **Android 7–11 (API 24–30)** | Translucent tint and specular rim (no blur, no bending) |

### Low-RAM & Frame-Budget Guardrails
1. **Never place glass in every scrolling row**: Glass redraws whenever pixels behind it move. Keep glass on persistent chrome (tab bars, floating players, action buttons, headers).
2. **Degrade gracefully on budget hardware**: Check `isLowRamDevice()`. Disable `GlassFade` first (highest cost), then set `frost={0}` while increasing tint opacity (`rgba(30,30,30,0.85)`) so labels stay readable.
3. **Accessibility & System Preferences**: Automatically respect Android's *Remove animations* setting (`elasticity={0}` and disable post-touch icon overshoots) and RTL layout mirroring.

## 5. Tactile Post-Touch Icon Micro-Animations (Taaktil-Style Flair)

Pair `GlassTabBar`'s sloshing liquid lens with **post-touch mechanical icon animations** that continue settling *after* finger lift (~650–760ms spring overshoot, keeping the detail visible once the thumb leaves the icon):

- **Timer Dial**: Sweep the outer radial arc + rotate the center pointer hand with spring overshoot.
- **Routines Grid (2×2)**: Trigger a staggered domino scale/rotation wave across the 4 tiles (`0ms`, `65ms`, `120ms`, `180ms`) with the primary tile highlighted in accent orange.
- **Clock Face**: Sweep the accent second-hand `+150°` per tap with damped mechanical settle.
- **Serrated Settings Knob**: Rotate a 16-tooth knurled dial + accent indicator notch `+68°` per tap with spring overshoot.
- **Rule**: Drive each icon with an incrementing `triggerCount` on tap so even re-tapping the active tab replays the tactile detent motion.

## 6. Continuous Scrub-Draggable Navbar (WhatsApp iOS Liquid Lens Gesture)

Support **both tap-to-switch and continuous horizontal scrubbing** across the floating glass navbar:

1. **Continuous Finger Tracking**: Map horizontal pan coordinates to `[0 .. tabCount - 1]` in real time rather than jumping discretely mid-drag.
2. **Lens Lift & Jelly Velocity Stretch**: Lift the refractive glass pill (`scale ~1.14`, `translateY(-3dp)`) and deform `scaleX`/`scaleY` proportionally to drag velocity (`dx / dt * elasticity`).
3. **Edge Rubber-Banding**: Apply damped resistance (`overflow * 0.28`) when pulled past the first or last tab.
4. **Proximity Icon Magnification**: Magnify icons near the moving droplet (`1 + max(0, 1 - |dragPos - i|) * 0.14`).
5. **Spring Snap & Detent**: Snap cleanly to the nearest tab on release and trigger that tab's post-touch icon micro-animation + haptic tick.

## 6. Continuous Scrub-Draggable Navbar (WhatsApp iOS Liquid Lens Gesture)

Support **both tap-to-switch and continuous horizontal scrubbing** across the floating glass navbar:

1. **Continuous Finger Tracking**: Map horizontal pan coordinates to `[0 .. tabCount - 1]` in real time rather than jumping discretely mid-drag.
2. **Lens Lift & Jelly Velocity Stretch**: Lift the refractive glass pill (`scale ~1.14`, `translateY(-3dp)`) and deform `scaleX`/`scaleY` proportionally to drag velocity (`dx / dt * elasticity`).
3. **Edge Rubber-Banding**: Apply damped resistance (`overflow * 0.28`) when pulled past the first or last tab.
4. **Proximity Icon Magnification**: Magnify icons near the moving droplet (`1 + max(0, 1 - |dragPos - i|) * 0.14`).
5. **Spring Snap & Detent**: Snap cleanly to the nearest tab on release and trigger that tab's post-touch icon micro-animation + haptic tick.
