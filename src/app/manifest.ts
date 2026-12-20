import { MetadataRoute } from "next";
import { PUBLIC_ASSETS } from "@/lib/assets";
export default function manifest(): MetadataRoute.Manifest {
 return {
  name:"ShariaEarn++",
  short_name:"ShariaEarn",
  start_url:"/",
  display:"standalone",
  background_color:"#04130e",
  theme_color:"#064e3b",
  icons: [{ src: PUBLIC_ASSETS.brand.logo, sizes: "any", type: "image/svg+xml" }],
 };
}
