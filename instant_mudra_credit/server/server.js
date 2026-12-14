// Entry point for Friendly Salary Node.js Application (Passenger / PM2 / Standalone)
// Location: public_html/credit.friendlysalary.site/server.js
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, ".env") });
dotenv.config({ path: path.resolve(__dirname, "env") });
dotenv.config();

import "./src/server.js";
