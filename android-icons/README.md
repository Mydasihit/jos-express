# Android adaptive icon kit — Jos Express

Generated from the current brand logo. Brand background: `#0B6E4F`.

## Drop-in usage (Capacitor / native Android)

Copy every folder here into `android/app/src/main/res/` (merge with the existing
`mipmap-*` and `values/` folders).

Layout:
```
res/
  mipmap-mdpi/    ic_launcher.png, ic_launcher_round.png, ic_launcher_foreground.png
  mipmap-hdpi/    (same three files, at density)
  mipmap-xhdpi/   ...
  mipmap-xxhdpi/  ...
  mipmap-xxxhdpi/ ...
  mipmap-anydpi-v26/ ic_launcher.xml, ic_launcher_round.xml
  values/         ic_launcher_background.xml  (defines @color/ic_launcher_background)
```

On Android 8+ the system renders the adaptive icon (foreground on the branded
background); Android <8 falls back to the legacy square PNGs.

## No native shell yet?

This project is a PWA. Web installs use `public/manifest.webmanifest`'s
`purpose: "maskable"` icons, which are already wired. Use this kit when wrapping
the PWA with Capacitor (`npx cap add android`) or Bubblewrap (TWA) — copy `res/`
into the generated Android project.
