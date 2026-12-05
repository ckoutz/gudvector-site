import { relay } from "./proxy";

// A clip recorded while the mic button was held; answered by Oma.
export async function POST(request: Request) {
  return relay(request, "");
}
