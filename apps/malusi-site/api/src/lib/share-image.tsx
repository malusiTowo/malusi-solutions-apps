import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { CategoryIcon } from "@malusi-site/core/content";
import { ImageResponse } from "next/og";
import { Cover } from "~/components/cover";
import { palette, sleeves } from "~/theme/crate";

export const shareImageSize = { width: 1200, height: 630 };

/** The card shown where a page is shared: its title beside a sleeve with its record. */
export const shareImage = async (title: string, icon: CategoryIcon): Promise<ImageResponse> => {
  const font = await readFile(join(process.cwd(), "src/fonts/caprasimo-latin.woff"));
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        alignItems: "center",
        width: "100%",
        height: "100%",
        background: palette.ground,
        color: palette.gold,
      }}
    >
      <div
        style={{
          display: "flex",
          width: 640,
          padding: "0 40px 0 64px",
          fontSize: title.length > 24 ? 60 : 112,
          lineHeight: 0.95,
          letterSpacing: "-0.03em",
        }}
      >
        {title}
      </div>
      <div style={{ display: "flex", position: "relative" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "absolute",
            left: 190,
            top: 8,
            width: 364,
            height: 364,
            borderRadius: "50%",
            background: palette.vinyl,
          }}
        >
          <div
            style={{
              width: 138,
              height: 138,
              borderRadius: "50%",
              background: sleeves[icon].label,
            }}
          />
        </div>
        <Cover icon={icon} />
      </div>
    </div>,
    { ...shareImageSize, fonts: [{ name: "Caprasimo", data: font }] },
  );
};
