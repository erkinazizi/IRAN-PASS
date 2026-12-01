import { type AddressInfo, createServer } from "node:net";

/** Just enough SMTP to receive emails. They never leave this machine. */
export async function startMailServer() {
  const emails: string[] = [];
  const server = createServer((socket) => {
    let content: string | null = null;
    let buffer = "";
    const reply = (text: string) => socket.write(`${text}\r\n`);

    function read(line: string) {
      if (content !== null) {
        if (line !== ".") {
          content += `${line}\n`;
          return;
        }
        emails.push(content);
        content = null;
        reply("250 OK");
      } else if (line === "DATA") {
        content = "";
        reply("354 Go ahead");
      } else if (line === "QUIT") {
        socket.end("221 Bye\r\n");
      } else {
        reply("250 OK");
      }
    }

    socket.on("error", () => {});
    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split("\r\n");
      buffer = lines.pop() ?? "";
      lines.forEach(read);
    });
    reply("220 Test");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    emails,
    url: `smtp://127.0.0.1:${port}/?ignoreTLS=true`,
    close: () => void server.close(),
  };
}
