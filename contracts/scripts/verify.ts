import { run } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const manifestPath = path.join(
    __dirname,
    "..",
    "..",
    "src",
    "lib",
    "contracts",
    "deployments.json"
  );
  if (!fs.existsSync(manifestPath)) {
    throw new Error("No existe deployments.json. Ejecuta primero pnpm contracts:deploy:fuji");
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  const entries = Object.entries(manifest.contracts) as Array<
    [string, { address: string; verified?: boolean; constructorArgs: unknown[] }]
  >;

  let allVerified = true;

  for (const [name, info] of entries) {
    if (!info.address || info.address === "0x0000000000000000000000000000000000000000") {
      console.log(`Omitiendo ${name}: sin direccion desplegada.`);
      allVerified = false;
      continue;
    }
    console.log(`Verificando ${name} (${info.address}) en Snowtrace/Routescan Fuji...`);
    try {
      await run("verify:verify", {
        address: info.address,
        constructorArguments: info.constructorArgs,
      });
      info.verified = true;
      console.log(`✓ ${name} verificado.`);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes("already verified")) {
        info.verified = true;
        console.log(`✓ ${name} ya estaba verificado.`);
      } else {
        allVerified = false;
        console.warn(`Aviso al verificar ${name}:`, msg);
      }
    }
  }

  if (allVerified) {
    manifest.deploymentStatus = "verified_fuji";
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
