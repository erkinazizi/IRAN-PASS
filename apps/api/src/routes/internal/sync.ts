import type { FastifyPluginAsync } from "fastify";

import { downloadSources, type Sources, type SourceUrls, syncDraft } from "../../services/sync";

/** Called once a month by .github/workflows/monthly-sync.yml. It only ever creates a draft. */
export const syncRoutes: FastifyPluginAsync<{ sources: SourceUrls }> = async (app, { sources }) => {
  app.post(
    "/sync",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      let downloaded: Sources;
      try {
        downloaded = await downloadSources(sources);
      } catch (error) {
        request.log.error(error, "Could not load the visa sources");
        return reply.code(502).send({
          statusCode: 502,
          error: "Bad Gateway",
          message: "Could not load the visa sources. No draft was created.",
        });
      }

      const result = await syncDraft(app.db, downloaded);
      if (!result.created) return { created: false, snapshotId: result.snapshotId };
      const { snapshotId, periodJalali, periodGregorian, changes } = result.draft;
      return reply.code(201).send({
        created: true,
        snapshotId,
        periodJalali,
        periodGregorian,
        changeCount: changes?.length ?? null,
      });
    },
  );
};
