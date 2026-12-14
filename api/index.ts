// Vercel serverless function: every /api/* request is routed here by vercel.json.
// The same Express app runs locally through server/src/index.ts.
import { createServerlessApp } from "../server/src/bootstrap.js";

export default createServerlessApp();
