import { relay } from "../proxy";

// "Hear it" in Settings.
export async function POST(request: Request) {
  return relay(request, "sample");
}
