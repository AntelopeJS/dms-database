import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { HTTPResult, type RequestContext } from "@antelopejs/interface-api";

/** A request context whose query string carries `query`, with no connection. */
export function queryContext(query: Record<string, string>): RequestContext {
  const rawRequest = new IncomingMessage(new Socket());
  return {
    rawRequest,
    rawResponse: new ServerResponse(rawRequest),
    url: new URL(`https://example.test/?${new URLSearchParams(query)}`),
    routeParameters: {},
    response: new HTTPResult(200),
  };
}
