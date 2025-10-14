import {
  flattenHeader,
  generateContentDisposition,
  type StandardBody,
  type StandardHeaders
} from "@orpc/standard-server";
import { isAsyncIteratorObject } from "@orpc/shared";
import { Readable } from "node:stream";
import { Blob } from "node:buffer";
import { toEventStream as baseToEventStream } from "@orpc/standard-server-fetch";

export function toFastifyReplyBody(
  body: StandardBody,
  headers: StandardHeaders
): { body: Readable | undefined | string; headers: StandardHeaders } {
  const currentContentDisposition = flattenHeader(headers["content-disposition"]);

  const resultHeaders = structuredClone(headers);

  delete resultHeaders["content-type"];
  delete resultHeaders["content-disposition"];

  if (body === undefined) {
    return { body: undefined, headers: resultHeaders };
  }

  if (body instanceof Blob) {
    resultHeaders["content-type"] = body.type;
    resultHeaders["content-length"] = body.size.toString();
    resultHeaders["content-disposition"] =
      currentContentDisposition ??
      generateContentDisposition(body instanceof File ? body.name : "blob");

    return {
      body: Readable.fromWeb(body.stream()),
      headers: resultHeaders
    };
  }

  if (body instanceof FormData) {
    const response = new Response(body);
    resultHeaders["content-type"] = response.headers.get("content-type")!;

    return {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      body: Readable.fromWeb(response.body! as any),
      headers: resultHeaders
    };
  }

  if (body instanceof URLSearchParams) {
    resultHeaders["content-type"] = "application/x-www-form-urlencoded";

    return {
      body: body.toString(),
      headers: resultHeaders
    };
  }

  if (isAsyncIteratorObject(body)) {
    resultHeaders["content-type"] = "text/event-stream";

    return {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      body: Readable.fromWeb(baseToEventStream(body, {}) as any),
      headers: resultHeaders
    };
  }

  resultHeaders["content-type"] = "application/json";

  return {
    body: JSON.stringify(body),
    headers: resultHeaders
  };
}
