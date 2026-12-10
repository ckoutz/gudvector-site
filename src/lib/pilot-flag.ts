import { isDemo } from "./demo";

/** The friends' pilot (its own deployment and backend); never gudvector.com. */
export const isPilot = !isDemo && process.env.OMA_PILOT === "1";
