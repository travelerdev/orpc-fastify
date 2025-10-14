import type { Context, Router } from "@orpc/server";
import { StrictGetMethodPlugin } from "@orpc/server/plugins";
import {
  FriendlyStandardHandleOptions,
  StandardHandleOptions,
  StandardRPCHandler,
  StandardRPCHandlerOptions
} from "@orpc/server/standard";
import { type FastifyReply, type FastifyRequest } from "fastify";
import { sendStandardResponse } from "./sendStandardResponse.ts";
import { toStandardLazyRequest } from "./toStandardLazyRequest.ts";

export type FastifyHandleResult = { matched: true } | { matched: false };

export interface FastifyHandlerInterceptorOptions<T extends Context>
  extends StandardHandleOptions<T> {
  request: FastifyRequest;
  response: FastifyReply;
}

export class FastifyHandler<T extends Context> {
  standardHandler: StandardRPCHandler<T>;

  constructor(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    router: Router<any, T>,
    options: StandardRPCHandlerOptions<T> & {
      strictGetMethodPluginEnabled?: boolean;
    } = {}
  ) {
    if (options.strictGetMethodPluginEnabled ?? true) {
      options.plugins ??= [];
      options.plugins.push(new StrictGetMethodPlugin());
    }

    this.standardHandler = new StandardRPCHandler(router, options);
  }

  async handle(
    request: FastifyRequest,
    response: FastifyReply,
    options: FriendlyStandardHandleOptions<T>
  ): Promise<FastifyHandleResult> {
    const standardRequest = toStandardLazyRequest(request);

    const result = await this.standardHandler.handle(
      standardRequest,
      options as StandardHandleOptions<T>
    );

    if (!result.matched) {
      return { matched: false };
    }

    await sendStandardResponse(response, result.response);

    return { matched: true };
  }
}
