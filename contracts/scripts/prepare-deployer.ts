import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

async function main() {
  const envPath = path.join(__dirname, "..", ".env");
  dotenv.config({ path: envPath });

  let address = "";
  const existingKey = process.env.DEPLOYER_PRIVATE_KEY;

  if (existingKey && existingKey.startsWith("0x") && existingKey.length === 66 && !existingKey.endsWith("000000000000")) {
    const wallet = new ethers.Wallet(existingKey);
    address = wallet.address;
  } else {
    // Genera una cuenta local dedicada exclusivamente para despliegue en Fuji Testnet.
    // La clave privada se guarda únicamente en contracts/.env (ignorado por git) y JAMÁS se imprime en consola ni logs.
    const wallet = ethers.Wallet.createRandom();
    address = wallet.address;
    const content = [
      "# Generado localmente para despliegue en Avalanche Fuji Testnet (IGNORADO POR GIT — NO COMPARTIR)",
      `DEPLOYER_PRIVATE_KEY=${wallet.privateKey}`,
      "FUJI_RPC_URL=https://api.avax-test.network/ext/bc/C/rpc",
      "SNOWTRACE_API_KEY=snowtrace",
      "",
    ].join("\n");
    fs.writeFileSync(envPath, content, { encoding: "utf-8" });
  }

  const provider = new ethers.JsonRpcProvider("https://api.avax-test.network/ext/bc/C/rpc");
  const balance = await provider.getBalance(address);

  // Exportar ABIs limpios JSON desde artifacts compilados al directorio público contracts/abi/
  const abiDir = path.join(__dirname, "..", "abi");
  fs.mkdirSync(abiDir, { recursive: true });
  const contractsList = [
    ["TramaTickets.sol", "TramaTickets"],
    ["TramaCredentialsAndEscrow.sol", "TramaCredentialsAndEscrow"],
    ["TramaDemoUSD.sol", "TramaDemoUSD"],
  ];

  for (const [file, name] of contractsList) {
    const artifactPath = path.join(__dirname, "..", "artifacts", "contracts", file, `${name}.json`);
    if (fs.existsSync(artifactPath)) {
      const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf-8"));
      fs.writeFileSync(
        path.join(abiDir, `${name}.abi.json`),
        JSON.stringify(artifact.abi, null, 2)
      );
    }
  }

  console.log("PUBLIC_DEPLOYER_ADDRESS=" + address);
  console.log("FUJI_BALANCE_AVAX=" + ethers.formatEther(balance));
  console.log("ABI_EXPORTED=true");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
