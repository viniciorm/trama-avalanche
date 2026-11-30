import { ethers } from "hardhat";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.join(__dirname, "..", ".env") });

async function main() {
  const key = process.env.DEPLOYER_PRIVATE_KEY || "";
  if (!key || !key.startsWith("0x") || key.length !== 66) {
    throw new Error("DEPLOYER_PRIVATE_KEY no configurada en contracts/.env");
  }

  const wallet = new ethers.Wallet(key);
  const fujiProvider = new ethers.JsonRpcProvider(
    process.env.FUJI_RPC_URL || "https://api.avax-test.network/ext/bc/C/rpc"
  );

  const [balanceWei, blockNum, feeData] = await Promise.all([
    fujiProvider.getBalance(wallet.address),
    fujiProvider.getBlockNumber(),
    fujiProvider.getFeeData(),
  ]);

  // Medir gas real de despliegue + recorridos en EVM local (Cancun)
  const [orgSigner, collabSigner] = await ethers.getSigners();
  let totalGas = 0n;

  const DemoUSD = await ethers.getContractFactory("TramaDemoUSD", orgSigner);
  const demoUsd = await DemoUSD.deploy(orgSigner.address);
  await demoUsd.waitForDeployment();
  totalGas += (await demoUsd.deploymentTransaction()!.wait())!.gasUsed;

  const Tickets = await ethers.getContractFactory("TramaTickets", orgSigner);
  const tickets = await Tickets.deploy(
    orgSigner.address,
    "TRAMA-SANTIAGO-2026",
    "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
    "Colectivo Produccion Austral (Demo)",
    "Santiago · Edicion Demostracion Fuji"
  );
  await tickets.waitForDeployment();
  totalGas += (await tickets.deploymentTransaction()!.wait())!.gasUsed;

  const Creds = await ethers.getContractFactory("TramaCredentialsAndEscrow", orgSigner);
  const creds = await Creds.deploy(orgSigner.address, "Colectivo Produccion Austral (Demo)");
  await creds.waitForDeployment();
  totalGas += (await creds.deploymentTransaction()!.wait())!.gasUsed;

  // Recorrido entradas VIP
  totalGas += (await (await tickets.claimTicket(1)).wait())!.gasUsed;
  totalGas += (await (await tickets.validateEntry(1)).wait())!.gasUsed;
  totalGas += (
    await (await tickets.acknowledgeVipArrival(1, "Recepcion VIP confirmada en sala")).wait()
  )!.gasUsed;
  totalGas += (await (await tickets.validateExperience(1, 2)).wait())!.gasUsed;

  // Recorrido 2 billeteras (Organización + Colaborador) con reserva de 0.02 AVAX
  const escrowAmount = ethers.parseEther("0.02");
  totalGas += (
    await (
      await creds.createWorkOrder(
        {
          orgId: 1,
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
          roleName: "Fotografa Oficial de Escenario",
          conditionsSummary: "Cobertura documental de escenario (datos sinteticos).",
          collaborator: collabSigner.address,
          isPaid: true,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: escrowAmount,
          fundImmediately: true,
        },
        { value: escrowAmount }
      )
    ).wait()
  )!.gasUsed;
  totalGas += (await (await creds.connect(collabSigner).acceptWorkTerms(1, 1)).wait())!.gasUsed;
  totalGas += (
    await (
      await creds
        .connect(collabSigner)
        .submitWorkEvidence(1, "https://trama-avalanche.vercel.app/evidencia-demo/galeria-2026")
    ).wait()
  )!.gasUsed;
  totalGas += (
    await (await creds.approveWork(1, collabSigner.address, escrowAmount, 1)).wait()
  )!.gasUsed;

  const gasPriceWei = feeData.maxFeePerGas ?? feeData.gasPrice ?? ethers.parseUnits("25", "gwei");
  // Margen de 1.35x sobre gas medido + 0.02 AVAX de reserva pago + 0.005 AVAX gas para billetera colaboradora
  const estimatedGasCostWei = (totalGas * gasPriceWei * 135n) / 100n;
  const totalNeededWei = estimatedGasCostWei + escrowAmount + ethers.parseEther("0.005");

  console.log(
    JSON.stringify(
      {
        deployerAddress: wallet.address,
        fujiCurrentBlock: blockNum,
        fujiCurrentBalanceAvax: ethers.formatEther(balanceWei),
        fujiGasPriceGwei: ethers.formatUnits(gasPriceWei, "gwei"),
        measuredTotalGasUnits: totalGas.toString(),
        estimatedGasOnlyAvax: ethers.formatEther(estimatedGasCostWei),
        escrowAndCollabGasAvax: "0.025",
        minimumTotalAvaxNeeded: ethers.formatEther(totalNeededWei),
        recommendedAvaxToSend: "0.25",
      },
      null,
      2
    )
  );
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
