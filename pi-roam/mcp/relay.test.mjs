import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { createRelay } from "./relay.mjs";

const KEY = "test-key";
const seen = [];
let answer;
let server;
let url;

before(async () => {
  server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    seen.push({ key: request.headers["x-api-key"], body: JSON.parse(body) });
    answer(response);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${server.address().port}/mcp`;
});

after(() => server.close());

async function send(message, respond) {
  answer = respond;
  const lines = [];
  await createRelay({ url, key: KEY, write: (line) => lines.push(line) })(JSON.stringify(message));
  return lines.map((line) => JSON.parse(line));
}

const request = { jsonrpc: "2.0", id: 7, method: "tools/list" };
const result = { jsonrpc: "2.0", id: 7, result: { text: "caf\u00e9" } };

test("sends the key upstream and returns a JSON answer", async () => {
  const lines = await send(request, (response) => {
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify(result));
  });
  assert.deepEqual(lines, [result]);
  assert.deepEqual(seen.at(-1), { key: KEY, body: request });
});

test("returns each event of a stream, however it is cut", async () => {
  const progress = { jsonrpc: "2.0", method: "notifications/progress", params: {} };
  const bytes = Buffer.from(
    `event: message\r\ndata: ${JSON.stringify(progress)}\r\n\r\n: ping\r\n\r\ndata: ${JSON.stringify(result)}\n\n`,
  );
  const lines = await send(request, async (response) => {
    response.setHeader("content-type", "text/event-stream; charset=utf-8");
    for (const byte of bytes) response.write(Buffer.from([byte]));
    response.end();
  });
  assert.deepEqual(lines, [progress, result]);
});

test("writes nothing for an accepted notification", async () => {
  const lines = await send({ jsonrpc: "2.0", method: "notifications/initialized" }, (response) => {
    response.statusCode = 202;
    response.end();
  });
  assert.deepEqual(lines, []);
});

test("answers a request whose HTTP call failed, without the key", async () => {
  const [line] = await send(request, (response) => {
    response.statusCode = 500;
    response.end(`echo ${KEY}`);
  });
  assert.equal(line.id, 7);
  assert.match(line.error.message, /500/);
  assert.ok(!JSON.stringify(line).includes(KEY));
});

test("answers a request whose stream ended without its result", async () => {
  const [line] = await send(request, (response) => {
    response.setHeader("content-type", "text/event-stream");
    response.end(": ping\n\n");
  });
  assert.equal(line.id, 7);
  assert.ok(line.error);
});

test("never follows a redirect with the key", async () => {
  const count = seen.length;
  const [line] = await send(request, (response) => {
    response.statusCode = 307;
    response.setHeader("location", url);
    response.end();
  });
  assert.ok(line.error);
  assert.equal(seen.length, count + 1);
});
