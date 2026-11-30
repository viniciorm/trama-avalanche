import { ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const signers = await ethers.getSigners();
  if (signers.length === 0) {
    throw new Error(
      "No hay cuenta configurada para desplegar. Define DEPLOYER_PRIVATE_KEY en contracts/.env (con fondos AVAX en Avalanche Fuji)."
    );
  }

  const [deployer] = signers;
  const net = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log("=== Despliegue TRAMA ===");
  console.log("Red:", network.name, "| Chain ID:", net.chainId.toString());
  console.log("Cuenta desplegadora:", deployer.address);
  console.log("Saldo disponible:", ethers.formatEther(balance), "AVAX");

  if (balance === 0n) {
    throw new Error(
      `La cuenta ${deployer.address} tiene 0 AVAX en ${network.name}. Solicita AVAX de prueba en https://core.app/tools/testnet-faucet/ antes de desplegar.`
    );
  }

  const startBlock = await ethers.provider.getBlockNumber();

  // 1. TramaDemoUSD (activo ERC-20 de demostración claramente identificado)
  const DemoUSD = await ethers.getContractFactory("TramaDemoUSD");
  const demoUsd = await DemoUSD.deploy(deployer.address);
  await demoUsd.waitForDeployment();
  const demoUsdAddress = await demoUsd.getAddress();
  const demoUsdTx = demoUsd.deploymentTransaction()?.hash || "";
  console.log("TramaDemoUSD desplegado en:", demoUsdAddress, "| tx:", demoUsdTx);

  // 2. TramaTickets (entradas General y VIP + sellos de experiencia + llegadas VIP)
  const Tickets = await ethers.getContractFactory("TramaTickets");
  const tickets = await Tickets.deploy(
    deployer.address,
    "TRAMA-SANTIAGO-2026",
    "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
    "Colectivo Produccion Austral (Demo)",
    "Santiago · Edicion Demostracion Fuji"
  );
  await tickets.waitForDeployment();
  const ticketsAddress = await tickets.getAddress();
  const ticketsTx = tickets.deploymentTransaction()?.hash || "";
  console.log("TramaTickets desplegado en:", ticketsAddress, "| tx:", ticketsTx);

  // 3. TramaCredentialsAndEscrow (aislado por organización + reserva atómica + Soulbound EIP-5192)
  const initialOrgName = "Colectivo Produccion Austral (Demo)";
  const Credentials = await ethers.getContractFactory("TramaCredentialsAndEscrow");
  const credentials = await Credentials.deploy(deployer.address, initialOrgName);
  await credentials.waitForDeployment();
  const credentialsAddress = await credentials.getAddress();
  const credentialsTx = credentials.deploymentTransaction()?.hash || "";
  console.log(
    "TramaCredentialsAndEscrow desplegado en:",
    credentialsAddress,
    "| tx:",
    credentialsTx
  );

  const extraOperator = process.env.DEMO_OPERATOR_ADDRESS;
  if (extraOperator && ethers.isAddress(extraOperator)) {
    const tx = await tickets.setOperator(extraOperator, true);
    await tx.wait();
    console.log("Operador adicional autorizado:", extraOperator);
  }

  const extraApprover = process.env.DEMO_APPROVER_ADDRESS;
  if (extraApprover && ethers.isAddress(extraApprover)) {
    const tx = await credentials.setOrgApprover(1, extraApprover, true);
    await tx.wait();
    console.log("Aprobador adicional autorizado en Org #1:", extraApprover);
  }

  const deploymentManifest = {
    network: network.name,
    chainId: Number(net.chainId),
    deploymentStatus: "deployed_fuji",
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
    startBlock,
    explorerBaseUrl:
      Number(net.chainId) === 43113
        ? "https://testnet.snowtrace.io"
        : "https://snowtrace.io",
    contracts: {
      TramaDemoUSD: {
        address: demoUsdAddress,
        deployTxHash: demoUsdTx,
        verified: false,
        constructorArgs: [deployer.address],
      },
      TramaTickets: {
        address: ticketsAddress,
        deployTxHash: ticketsTx,
        verified: false,
        constructorArgs: [
          deployer.address,
          "TRAMA-SANTIAGO-2026",
          "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
          "Colectivo Produccion Austral (Demo)",
          "Santiago · Edicion Demostracion Fuji",
        ],
      },
      TramaCredentialsAndEscrow: {
        address: credentialsAddress,
        deployTxHash: credentialsTx,
        verified: false,
        constructorArgs: [deployer.address, initialOrgName],
      },
    },
    officialCircleUsdcFuji: "0x5425890298aed601595a70AB815c96711a31Bc65",
    demoEvidence: null,
  };

  const outPath = path.join(__dirname, "..", "..", "src", "lib", "contracts", "deployments.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(deploymentManifest, null, 2));
  console.log("Manifiesto actualizado en:", outPath);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
