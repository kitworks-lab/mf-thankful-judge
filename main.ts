import { runCli } from "./src/cli.ts";

process.exitCode = runCli(process.argv.slice(2), process.env, {
  stdout: (chunk) => process.stdout.write(chunk),
  stderr: (chunk) => process.stderr.write(chunk),
});
