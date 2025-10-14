import { type Context } from "@orpc/server";
import { type Router } from "@orpc/server";
import { type FastifyInstance, type FastifyRequest, errorCodes } from "fastify";
import fastifyPlugin from "fastify-plugin";
import { FastifyHandler } from "./FastifyRPCHandler.ts";
import { parseFastifyBodyForORPC } from "./parseFastifyBodyForORPC.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface FastifyORPCPluginOptions<R extends Router<any, Context>> {
  prefix?: `/${string}` | undefined;
  router: R;
  createContext: (args: { req: FastifyRequest }) => Promise<Context | undefined>;
  context?: Context | undefined;
  strictGetMethodPluginEnabled?: boolean;
}

export const ORPC_PLUGIN = "orpc-fastify";

async function provideOrpc(
  fastify: FastifyInstance,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  options: FastifyORPCPluginOptions<any>
) {
  const { router, createContext, context, prefix, ...rest } = options;

  fastify.removeAllContentTypeParsers();
  fastify.addContentTypeParser(/.*/, parseFastifyBodyForORPC);

  const handler = new FastifyHandler(router);
  fastify.all("*", async (request, reply) => {
    const result = await handler.handle(request, reply, {
      ...rest,
      context: {
        ...context,
        ...((await createContext({ req: request })) ?? {})
      },
      prefix
    });

    if (!result.matched) {
      throw new errorCodes.FST_ERR_NOT_FOUND();
    }
  });
}

export const orpc = fastifyPlugin(provideOrpc, {
  name: ORPC_PLUGIN
});
