import { relay } from "../proxy";

// The YES and No buttons under Oma's question.
export async function POST(request: Request) {
  return relay(request, "text");
}
