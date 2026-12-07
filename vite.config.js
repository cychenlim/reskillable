import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const MAX_BODY_BYTES = 200_000;

// Serves the /api functions while developing, the way Vercel does once deployed.
function localApi() {
  return {
    name: "local-api",
    configureServer(server) {
      // Reads the keys from .env.local for the server only. They are never sent to the browser.
      const env = loadEnv(server.config.mode, server.config.root, ["GEMINI_", "YOUTUBE_"]);
      for (const [key, value] of Object.entries(env)) process.env[key] ??= value;

      for (const name of ["analyse", "lessons"]) {
        const path = `/api/${name}`;
        server.middlewares.use(path, async (req, res) => {
          const send = (status, text) => {
            res.statusCode = status;
            res.setHeader("content-type", "application/json");
            res.end(text);
          };
          try {
            if (req.method !== "POST") return send(405, '{"error":"method-not-allowed"}');
            const chunks = [];
            let size = 0;
            for await (const chunk of req) {
              size += chunk.length;
              if (size > MAX_BODY_BYTES) return send(413, '{"error":"bad-request"}');
              chunks.push(chunk);
            }
            const { POST } = await server.ssrLoadModule(`${path}.js`);
            const response = await POST(new Request(`http://localhost${path}`, { method: "POST", body: Buffer.concat(chunks) }));
            send(response.status, await response.text());
          } catch (error) {
            server.config.logger.error(`${path} crashed: ${error.message}`);
            send(500, '{"error":"ai-failed"}');
          }
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localApi()],
});
