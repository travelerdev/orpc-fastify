import type { StandardHeaders, StandardResponse } from "@orpc/standard-server";
import type { FastifyReply } from "fastify";
import { toFastifyReplyBody } from "./toFastifyReplyBody.ts";

export async function sendStandardResponse(
  reply: FastifyReply,
  standardResponse: StandardResponse
): Promise<FastifyReply> {
  const resHeaders: StandardHeaders = { ...standardResponse.headers };

  const { body, headers } = toFastifyReplyBody(standardResponse.body, resHeaders);

  return reply.status(standardResponse.status).headers(headers).send(body);
}
