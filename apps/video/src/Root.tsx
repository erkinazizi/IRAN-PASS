import { Composition } from "remotion";

import { ChangesVideo } from "./ChangesVideo";
import { DURATION_SECONDS, FPS, VIDEO_SIZE, videoPropsSchema } from "./data";

export function Root() {
  return (
    <Composition
      // Must be the same as COMPOSITION_ID. The Studio can only save changes if it is written here.
      id="VisaChanges"
      component={ChangesVideo}
      schema={videoPropsSchema}
      durationInFrames={DURATION_SECONDS * FPS}
      fps={FPS}
      width={VIDEO_SIZE.width}
      height={VIDEO_SIZE.height}
      // Only for the Studio, and clearly not real. Rendering always uses published data.
      defaultProps={{
        lang: "en",
        period: "2000-01",
        items: [
          {
            iso2: "GE",
            name: "Example (made-up change)",
            before: { status: "VISA_REQUIRED", maxStayDays: null },
            after: { status: "VISA_FREE", maxStayDays: 30 },
          },
        ],
        moreCount: 0,
        siteHost: null,
      }}
    />
  );
}
