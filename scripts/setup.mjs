// Cross-platform setup: copies .env.example to .env, then runs the local
// infrastructure (postgres, redis, minio, bull board).
import { copyFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

if (!existsSync(resolve(root, ".env"))) {
  copyFileSync(resolve(root, ".env.example"), resolve(root, ".env"));
  console.log("Created .env from .env.example");
} else {
  console.log(".env already exists, leaving it alone");
}

const docker = spawnSync("docker", ["compose", "-f", "infra/docker/docker-compose.yml", "up", "-d"], {
  stdio: "inherit",
  cwd: root,
});
process.exit(docker.status ?? 0);
