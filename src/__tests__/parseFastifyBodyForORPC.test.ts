import { parseFastifyBodyForORPC } from "../parseFastifyBodyForORPC";
import { File } from "node:buffer";
import { FastifyRequest } from "fastify";
import { Readable } from "node:stream";
import http from "node:http";
import { toEventIterator } from "@orpc/standard-server-fetch";
import { parseEmptyableJSON } from "@orpc/shared";

function createMockFastifyRequest(overrides: Partial<FastifyRequest> = {}): FastifyRequest {
  const mockRaw = {
    on: jest.fn(),
    aborted: false,
    destroyed: false,
    url: "/test",
    ...overrides.raw
  } as unknown as FastifyRequest["raw"];

  return {
    method: "GET",
    url: "/test",
    originalUrl: "/test",
    protocol: "http",
    hostname: "localhost",
    headers: {},
    body: undefined,
    raw: mockRaw,
    socket: { encrypted: false },
    ...overrides
  } as FastifyRequest;
}

function createMockIncomingMessage(data: string = ""): http.IncomingMessage {
  const chunks = [Buffer.from(data)];
  let index = 0;

  const readable = new Readable({
    read() {
      if (index < chunks.length) {
        this.push(chunks[index]);
        index++;
      } else {
        this.push(null);
      }
    }
  });

  return readable as http.IncomingMessage;
}

jest.mock("@orpc/standard-server", () => ({
  getFilenameFromContentDisposition: jest.fn((disposition: string) => {
    if (disposition.includes('filename="test.txt"')) return "test.txt";
    return null;
  })
}));

jest.mock("@orpc/shared", () => ({
  parseEmptyableJSON: jest.fn((text: string) => {
    if (!text) return undefined;
    return JSON.parse(text);
  })
}));

jest.mock("@orpc/standard-server-fetch", () => ({
  toEventIterator: jest.fn(() => ({}))
}));

describe("parseFastifyBodyForORPC", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("content-disposition handling", () => {
    it("should handle file uploads with content-disposition header", async () => {
      const request = createMockFastifyRequest({
        headers: {
          "content-disposition": 'attachment; filename="test.txt"',
          "content-type": "text/plain"
        }
      });

      const payload = createMockIncomingMessage("file content");
      const result = await parseFastifyBodyForORPC(request, payload);

      expect(result).toBeInstanceOf(File);
      expect((result as File).name).toBe("test.txt");
      expect((result as File).type).toBe("text/plain");
    });

    it("should use default filename when content-disposition has no filename", async () => {
      const request = createMockFastifyRequest({
        headers: {
          "content-disposition": "attachment",
          "content-type": "text/plain"
        }
      });

      const payload = createMockIncomingMessage("file content");
      const result = await parseFastifyBodyForORPC(request, payload);

      expect(result).toBeInstanceOf(File);
      expect((result as File).name).toBe("blob");
    });
  });

  describe("JSON content handling", () => {
    it("should parse JSON content with application/json content-type", async () => {
      const request = createMockFastifyRequest({
        headers: {
          "content-type": "application/json"
        }
      });

      const jsonData = JSON.stringify({ test: "value" });
      const payload = createMockIncomingMessage(jsonData);
      const result = await parseFastifyBodyForORPC(request, payload);

      expect(result).toEqual({ test: "value" });
    });

    it("should parse JSON content with no content-type (defaults to JSON)", async () => {
      const request = createMockFastifyRequest({
        headers: {}
      });

      const jsonData = JSON.stringify({ test: "value" });
      const payload = createMockIncomingMessage(jsonData);
      const result = await parseFastifyBodyForORPC(request, payload);

      expect(result).toEqual({ test: "value" });
    });

    it("should handle empty JSON content", async () => {
      const request = createMockFastifyRequest({
        headers: {
          "content-type": "application/json"
        }
      });

      const payload = createMockIncomingMessage("");
      await parseFastifyBodyForORPC(request, payload);

      expect(
        parseEmptyableJSON as jest.MockedFunction<typeof parseEmptyableJSON>
      ).toHaveBeenCalledWith("");
    });
  });

  describe("form data handling", () => {
    it("should handle multipart/form-data content-type", async () => {
      const request = createMockFastifyRequest({
        headers: {
          "content-type": "multipart/form-data; boundary=----boundary"
        }
      });

      const formData =
        '------boundary\r\nContent-Disposition: form-data; name="field"\r\n\r\nvalue\r\n------boundary--';
      const payload = createMockIncomingMessage(formData);

      global.Response = jest.fn().mockImplementation(() => ({
        formData: jest.fn().mockResolvedValue(new FormData())
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      })) as any;

      const result = await parseFastifyBodyForORPC(request, payload);
      expect(result).toBeInstanceOf(FormData);
    });

    it("should handle application/x-www-form-urlencoded content-type", async () => {
      const request = createMockFastifyRequest({
        headers: {
          "content-type": "application/x-www-form-urlencoded"
        }
      });

      const formData = "field1=value1&field2=value2";
      const payload = createMockIncomingMessage(formData);
      const result = await parseFastifyBodyForORPC(request, payload);

      expect(result).toBeInstanceOf(URLSearchParams);
      expect((result as URLSearchParams).get("field1")).toBe("value1");
      expect((result as URLSearchParams).get("field2")).toBe("value2");
    });
  });

  describe("streaming content handling", () => {
    it("should handle text/event-stream content-type", async () => {
      const request = createMockFastifyRequest({
        headers: {
          "content-type": "text/event-stream"
        }
      });

      const payload = createMockIncomingMessage("data: test event\n\n");
      const result = await parseFastifyBodyForORPC(request, payload);

      expect(toEventIterator as jest.MockedFunction<typeof toEventIterator>).toHaveBeenCalled();
      expect(result).toEqual({});
    });

    it("should handle text/plain content-type", async () => {
      const request = createMockFastifyRequest({
        headers: {
          "content-type": "text/plain"
        }
      });

      const textData = "plain text content";
      const payload = createMockIncomingMessage(textData);
      const result = await parseFastifyBodyForORPC(request, payload);

      expect(result).toBe("plain text content");
    });
  });

  describe("fallback handling", () => {
    it("should fall back to file for unknown content-types", async () => {
      const request = createMockFastifyRequest({
        headers: {
          "content-type": "application/octet-stream"
        }
      });

      const binaryData = "binary content";
      const payload = createMockIncomingMessage(binaryData);
      const result = await parseFastifyBodyForORPC(request, payload);

      expect(result).toBeInstanceOf(File);
      expect((result as File).name).toBe("blob");
      expect((result as File).type).toBe("application/octet-stream");
    });
  });
});
