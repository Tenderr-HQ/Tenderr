import { createServer } from "node:http";
import { renderEmail } from "../emails/shared/render";
import Verify from "../emails/verify-email";
import Reset from "../emails/password-reset";
import Welcome from "../emails/welcome";
import Alert from "../emails/login-alert";
import Digest from "../emails/digest";
import Moderation from "../emails/moderation-action";

const templates = new Map([
  ["/verify-email", <Verify key="Verify" {...Verify.PreviewProps} />],
  ["/password-reset", <Reset key="Reset" {...Reset.PreviewProps} />],
  ["/welcome", <Welcome key="Welcome" {...Welcome.PreviewProps} />],
  ["/login-alert", <Alert key="Alert" {...Alert.PreviewProps} />],
  ["/digest", <Digest key="Digest" {...Digest.PreviewProps} />],
  ["/moderation-action", <Moderation key="Moderation" {...Moderation.PreviewProps} />],
] as const);
const index = Array.from(templates.keys(), path => '<p><a href="' + path + '">' + path.slice(1) + '</a></p>').join("");
createServer(async (request, response) => {
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  const path = request.url ?? "/";
  const template = Array.from(templates).find(([key]) => key === path)?.[1];
  try {
    if (template) response.end(await renderEmail(template));
    else if (path === "/") response.end("<title>Ornder email previews</title><h1>Ornder email previews</h1>" + index);
    else response.writeHead(404).end();
  } catch {
    response.writeHead(500).end("Preview could not be rendered.");
  }
}).listen(3001, "127.0.0.1", () => console.log("Ornder email previews at http://127.0.0.1:3001"));
