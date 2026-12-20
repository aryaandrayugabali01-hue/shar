/**
 * Public image inventory. Keep references here aligned with files in /public.
 * Static JSON manifests mirror the PWA icon entries.
 */
export const PUBLIC_ASSETS = {
  brand: {
    logo: "/logo.svg",
  },
  banners: ["/ban1.png", "/ban2.png", "/ban3.png"],
  pwaIcons: [
    { src: "/logo.svg", sizes: "any", type: "image/svg+xml" },
  ],
} as const;
