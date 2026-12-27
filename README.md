# Orison — Haute Couture N°VII (Vivid Sites Seraph Preview)

Interactive WebGL & 3D luxury fashion showcase featuring custom Three.js shaders, animated instanced feathers, spring physics, smooth scroll via Lenis, and responsive typography.

---

## Project Structure

```text
├── dist/                 # Production-ready built assets (generated via vite build)
│   ├── assets/           # Bundled JS, CSS, images, and video
│   ├── fonts/            # Self-hosted WOFF2 web fonts
│   └── index.html        # Production HTML
├── public/
│   ├── assets/           # Media assets (hero figure, feathers, runway video, etc.)
│   └── fonts/            # DM Mono, General Sans (400, 500), Instrument Serif
├── src/
│   ├── main.js           # Three.js WebGL scene, feather shaders, interactive belt & UI
│   └── style.css         # Styling, tokens, @font-face rules & responsive queries
├── index.html            # Vite application entry point
├── package.json          # Scripts and dependencies (Three.js, Lenis, Vite)
└── vite.config.js        # Vite bundler configuration
```

---

## Available Scripts

### Development Server
```bash
npm run dev
```
Starts local development server at `http://localhost:5173` with instant Hot Module Replacement (HMR).

### Production Build
```bash
npm run build
```
Bundles, tree-shakes, and minifies the application into the `dist/` directory.

### Preview Production Build
```bash
npm run preview
```
Serves the generated `dist/` build locally for verification.
