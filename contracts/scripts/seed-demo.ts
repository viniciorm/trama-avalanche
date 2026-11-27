import { ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

/**
 * Ejecuta transacciones reales de demostración en Avalanche Fuji para dejar evidencia
 * verificable en Snowtrace de ambos recorridos (Asistente VIP + Fotógrafa Profesional con pago atómico).
 */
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
    throw new Error("Ejecuta primero deploy:fuji para generar deployments.json");
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  const [organizer] = await ethers.getSigners();

  // Cuenta colaboradora determinística de demostración derivada únicamente en memoria para ejecutar aceptación y entrega en testnet
  const collabSeedWallet = ethers.Wallet.createRandom().connect(ethers.provider);

  console.log("=== Ejecutando Evidencia Real en", network.name, "===");
  console.log("Organizador / Operador / Aprobador:", organizer.address);
  console.log("Colaboradora Demo (Fotografa):", collabSeedWallet.address);

  const tickets = await ethers.getContractAt(
    "TramaTickets",
    manifest.contracts.TramaTickets.address,
    organizer
  );
  const credentials = await ethers.getContractAt(
    "TramaCredentialsAndEscrow",
    manifest.contracts.TramaCredentialsAndEscrow.address,
    organizer
  );

  // Enviar pequeño gas a la colaboradora demo para firmar aceptación y entrega en Fuji
  const fundGasTx = await organizer.sendTransaction({
    to: collabSeedWallet.address,
    value: ethers.parseEther("0.015"),
  });
  await fundGasTx.wait();

  // Recorrido A: Emitir entrada VIP -> Validar ingreso -> Validar experiencia VIP
  const txClaimVip = await tickets.claimTicket(1);
  await txClaimVip.wait();
  const ticketId = await tickets.totalTickets();

  const txCheckIn = await tickets.validateEntry(ticketId);
  await txCheckIn.wait();

  const txVipExp = await tickets.validateExperience(ticketId, 2);
  await txVipExp.wait();

  // Recorrido B: Crear trabajo de Fotógrafa con reserva en AVAX -> Aceptar -> Entregar evidencia -> Aprobar + Pago atómico + Acreditación Soulbound
  const agreedAmount = ethers.parseEther("0.02");
  const txCreateWork = await credentials.createWorkOrder(
    {
      eventCode: "TRAMA-SANTIAGO-2026",
      eventTitle: "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
      issuerOrgName: "Colectivo Produccion Austral (Demo)",
      roleName: "Fotografa Oficial de Escenario",
      conditionsSummary:
        "Cobertura documental de escenario y backstage (40 fotografias editadas, datos sinteticos de demostracion).",
      collaborator: collabSeedWallet.address,
      isPaid: true,
      paymentToken: ethers.ZeroAddress,
      agreedAmount,
      fundImmediately: true,
    },
    { value: agreedAmount }
  );
  await txCreateWork.wait();
  const workId = await credentials.totalWorks();

  const txAccept = await credentials.connect(collabSeedWallet).acceptWorkTerms(workId, 1);
  await txAccept.wait();

  const txSubmit = await credentials
    .connect(collabSeedWallet)
    .submitWorkEvidence(
      workId,
      "https://trama-avalanche.vercel.app/evidencia-demo/galeria-escenario-2026"
    );
  await txSubmit.wait();

  const txApprovePay = await credentials.approveWork(
    workId,
    collabSeedWallet.address,
    agreedAmount,
    1
  );
  await txApprovePay.wait();

  manifest.demoEvidence = {
    seededAt: new Date().toISOString(),
    collaboratorDemoAddress: collabSeedWallet.address,
    vipTicketId: Number(ticketId),
    workId: Number(workId),
    credentialId: Number(await credentials.totalCredentials()),
    transactions: {
      claimVipTicket: txClaimVip.hash,
      validateVipEntry: txCheckIn.hash,
      validateVipExperience: txVipExp.hash,
      createAndFundWork: txCreateWork.hash,
      acceptWorkTerms: txAccept.hash,
      submitWorkEvidence: txSubmit.hash,
      approveAndSettleAtomicPayment: txApprovePay.hash,
    },
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log("✓ Evidencia real guardada en deployments.json");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
