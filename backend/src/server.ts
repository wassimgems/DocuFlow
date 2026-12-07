import app from "./app";
import { env } from "./config/env";
import { connectDB } from "./db/connect";

connectDB().then(() => {
  app.listen(env.port, () => {
    console.log(`DocuFlow backend running on http://localhost:${env.port}`);
  });
});
