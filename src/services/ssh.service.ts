import { Client } from "ssh2";

interface DeployParams {
  vmIp: string;
  sshUsername: string; // Azure: whatever you set at VM creation, often "azureuser"
  sshPrivateKey: string;
  imageTag: string;
  port: number;
  containerName: string;
  isPrivate: boolean;
  ghcrUsername: string | null;
  ghcrToken: string | null;
  onLine: (line: string) => void;
}

// Connects to the VM, pulls the new image, stops the old container,
// starts the new one. Resolves when all commands finish, rejects on
// any SSH or command failure.
export function deployToVM(params: DeployParams): Promise<void> {
  return new Promise((resolve, reject) => {
    const conn = new Client();

    conn
      .on("ready", () => {
        params.onLine("Connected to VM");

        const loginStep =
          params.isPrivate && params.ghcrToken && params.ghcrUsername
            ? `echo ${params.ghcrToken} | docker login ghcr.io -u ${params.ghcrUsername} --password-stdin && `
            : "";

        // chain of docker commands, run as one shell command
        // each || true after pull/stop ensures one missing thing
        // (like no existing container on first deploy) doesn't kill the chain
        const command = [
          `${loginStep}docker pull ${params.imageTag}`,
          `docker stop ${params.containerName} || true`,
          `docker rm ${params.containerName} || true`,
          `docker run -d --name ${params.containerName} -p ${params.port}:${params.port} --restart unless-stopped ${params.imageTag}`,
        ].join(" && ");

        conn.exec(command, (err, stream) => {
          if (err) {
            conn.end();
            return reject(err);
          }

          stream
            .on("close", (code: number) => {
              conn.end();
              if (code === 0) {
                params.onLine("Deployment finished successfully");
                resolve();
              } else {
                const error = new Error(
                  `Deploy command exited with code ${code}`,
                );
                params.onLine(`ERROR: ${error.message}`);
                reject(error);
              }
            })
            .on("data", (data: Buffer) => {
              // stdout — each chunk might contain multiple lines
              data
                .toString()
                .split("\n")
                .filter(Boolean)
                .forEach(params.onLine);
            })
            .stderr.on("data", (data: Buffer) => {
              data
                .toString()
                .split("\n")
                .filter(Boolean)
                .forEach((line) => params.onLine(`[stderr] ${line}`));
            });
        });
      })
      .on("error", (err) => {
        reject(err);
      })
      .connect({
        host: params.vmIp,
        port: 22,
        username: params.sshUsername,
        privateKey: params.sshPrivateKey,
        readyTimeout: 20000,
      });
  });
}

// Quick health check — used by the status command later
export function checkContainerHealth(params: {
  vmIp: string;
  sshUsername: string;
  sshPrivateKey: string;
  containerName: string;
}): Promise<{ running: boolean; output: string }> {
  return new Promise((resolve, reject) => {
    const conn = new Client();

    conn
      .on("ready", () => {
        conn.exec(
          `docker ps --filter name=${params.containerName} --format "{{.Status}}"`,
          (err, stream) => {
            if (err) {
              conn.end();
              return reject(err);
            }

            let output = "";
            stream
              .on("close", () => {
                conn.end();
                resolve({
                  running: output.trim().length > 0,
                  output: output.trim(),
                });
              })
              .on("data", (data: Buffer) => {
                output += data.toString();
              });
          },
        );
      })
      .on("error", reject)
      .connect({
        host: params.vmIp,
        port: 22,
        username: params.sshUsername,
        privateKey: params.sshPrivateKey,
        readyTimeout: 20000,
      });
  });
}

// stops a container without removing it or pulling anything
export function stopContainer(params: {
  vmIp: string;
  sshUsername: string;
  sshPrivateKey: string;
  containerName: string;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const conn = new Client();

    conn
      .on("ready", () => {
        // stop the container — || true so it doesn't fail if already stopped
        conn.exec(
          `docker stop ${params.containerName} || true`,
          (err, stream) => {
            if (err) {
              conn.end();
              return reject(err);
            }

            stream
              .on("close", () => {
                conn.end();
                resolve();
              })
              .on("data", () => {})
              .stderr.on("data", () => {});
          },
        );
      })
      .on("error", reject)
      .connect({
        host: params.vmIp,
        port: 22,
        username: params.sshUsername,
        privateKey: params.sshPrivateKey,
        readyTimeout: 20000,
      });
  });
}
