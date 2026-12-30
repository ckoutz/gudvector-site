import { say } from "../proxy";

// Oma's last answer, spoken as it's made (only when GVAS's faster-voice switch is on).
export async function POST(request: Request) {
  return say(request);
}
