import { type FastifyRequest } from "fastify";
import { type StandardLazyRequest } from "@orpc/standard-server";

import { AbortError } from "@orpc/shared";

export function toAbortSignal(req: FastifyRequest): AbortSignal {
  const controller = new AbortController();

  req.raw.on("error", (error) => controller.abort(error));

  req.raw.on("close", () => {
    if (req.raw.aborted || req.raw.destroyed) {
      controller.abort(new AbortError("Writable stream closed before it finished writing"));
    }
  });

  return controller.signal;
}

export function toStandardUrl(req: FastifyRequest): URL {
  const protocol =
    req.protocol ?? ("encrypted" in req.socket && req.socket.encrypted ? "https" : "http");
  const host = req.headers.host ?? req.hostname ?? "localhost";
  const pathname = req.originalUrl ?? req.url ?? req.raw.url ?? "/";
  const url = new URL(pathname, `${protocol}://${host}`);

  return url;
}

export function toStandardLazyRequest(req: FastifyRequest): StandardLazyRequest {
  const signal = toAbortSignal(req);

  return {
    method: req.method,
    url: toStandardUrl(req),
    headers: req.headers,
    body: async () => req.body,
    signal
  };
}
