import { type FastifyRequest } from "fastify";
import { getFilenameFromContentDisposition } from "@orpc/standard-server";
import { parseEmptyableJSON } from "@orpc/shared";
import { toEventIterator as baseToEventIterator } from "@orpc/standard-server-fetch";
import { File } from "node:buffer";
import { Readable } from "node:stream";
import http from "node:http";

export async function parseFastifyBodyForORPC(req: FastifyRequest, payload: http.IncomingMessage) {
  const contentDisposition = req.headers["content-disposition"];
  const contentType = req.headers["content-type"];

  if (typeof contentDisposition === "string") {
    const fileName = getFilenameFromContentDisposition(contentDisposition) ?? "blob";

    return _streamToFile(payload, fileName, contentType ?? "");
  }

  if (!contentType || contentType.startsWith("application/json")) {
    const text = await _streamToString(payload);
    return parseEmptyableJSON(text);
  }

  if (contentType.startsWith("multipart/form-data")) {
    return _streamToFormData(Readable.toWeb(payload) as BodyInit, contentType);
  }

  if (contentType.startsWith("application/x-www-form-urlencoded")) {
    const text = await _streamToString(payload);
    return new URLSearchParams(text);
  }

  if (contentType.startsWith("text/event-stream")) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return baseToEventIterator(Readable.toWeb(payload) as any, {});
  }

  if (contentType.startsWith("text/plain")) {
    return _streamToString(payload);
  }

  return _streamToFile(payload, "blob", contentType);
}

function _streamToFormData(stream: BodyInit, contentType: string): Promise<FormData> {
  const response = new Response(stream, {
    headers: {
      "content-type": contentType
    }
  });

  return response.formData();
}

async function _streamToString(stream: Readable): Promise<string> {
  let string = "";

  for await (const chunk of stream) {
    string += chunk.toString();
  }

  return string;
}

async function _streamToFile(
  stream: Readable,
  fileName: string,
  contentType: string
): Promise<File> {
  const chunks: Buffer[] = [];

  for await (const chunk of stream) {
    chunks.push(chunk);
  }

  return new File(chunks, fileName, { type: contentType });
}
