const TIMEOUT_MS = 120_000;

// Forwards one JSON-RPC line to a Streamable HTTP MCP server and writes each answer as one line.
// No session header: Exa answers every request on its own, so no session can expire under the client.
export function createRelay({ url, key, write }) {
  return async function relay(line) {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }));
      return;
    }
    const isRequest = message.method !== undefined && message.id !== undefined;
    let answered = false;
    const forward = (text) => {
      const answer = JSON.parse(text);
      if (answer.id === message.id && answer.method === undefined) answered = true;
      write(JSON.stringify(answer));
    };

    let problem = "Exa closed the connection without an answer";
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "x-api-key": key,
        },
        body: line,
        // A redirect would carry the key to another address.
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        await response.body?.cancel();
        problem = `Exa answered HTTP ${response.status}`;
      } else if (response.headers.get("content-type")?.includes("text/event-stream")) {
        for await (const data of events(response.body)) forward(data);
      } else {
        const text = await response.text();
        if (text.trim() !== "") forward(text);
      }
    } catch (error) {
      // The error's name only: its message may quote the request.
      problem = `Exa could not be reached (${error.name})`;
    }
    if (isRequest && !answered) {
      write(JSON.stringify({ jsonrpc: "2.0", id: message.id, error: { code: -32000, message: problem } }));
    }
  };
}

// The data of each server-sent event of `body`.
async function* events(body) {
  const decoder = new TextDecoder();
  let pending = "";
  let data = [];
  for await (const chunk of body) {
    pending += decoder.decode(chunk, { stream: true });
    const lines = pending.split("\n");
    pending = lines.pop();
    for (const raw of lines) {
      const line = raw.replace(/\r$/, "");
      if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      else if (line === "" && data.length > 0) {
        yield data.join("\n");
        data = [];
      }
    }
  }
}
