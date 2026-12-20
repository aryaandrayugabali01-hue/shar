"use client";

interface BrandLogoProps {
  alt?: string;
  className?: string;
  width?: number;
  height?: number;
  priority?: boolean;
}

/** All application branding uses the single canonical SVG asset. */
export function BrandLogo({
  alt = "ShariaEarn++",
  className = "h-10 w-10 object-contain",
  width = 192,
  height = 192,
  priority = false,
}: BrandLogoProps) {
  return (
    <img
      src="/logo.svg"
      alt={alt}
      width={width}
      height={height}
      className={className}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
    />
  );
}
