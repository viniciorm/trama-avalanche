import { ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

/**
 * Ejecuta en Avalanche Fuji los dos recorridos completos con dos billeteras de prueba separadas:
 *   - Billetera 1 (Organización / Operador / Aprobador de Org #1): cuenta desplegadora en contracts/.env
 *   - Billetera 2 (Colaborador profesional separado): cuenta independiente creada para el recorrido,
 *     que recibe gas propio, acepta condiciones por su cuenta, presenta evidencia y recibe el pago
 *     atómico + Acreditación Profesional Soulbound EIP-5192.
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
  const [organizerWallet] = await ethers.getSigners();

  // Segunda billetera de prueba separada para el rol de Colaboradora Profesional (clave solo en memoria, jamás persistida en repo ni logs)
  const collaboratorWallet = ethers.Wallet.createRandom().connect(ethers.provider);

  console.log("=== Ejecutando Recorridos Reales en", network.name, "===");
  console.log("Billetera 1 (Organizacion Org #1):", organizerWallet.address);
  console.log("Billetera 2 (Colaboradora — Fotografa):", collaboratorWallet.address);

  const tickets = await ethers.getContractAt(
    "TramaTickets",
    manifest.contracts.TramaTickets.address,
    organizerWallet
  );
  const credentials = await ethers.getContractAt(
    "TramaCredentialsAndEscrow",
    manifest.contracts.TramaCredentialsAndEscrow.address,
    organizerWallet
  );

  // Fondear gas de red a la Billetera 2 para que firme independientemente aceptación y entrega
  const txFundCollabGas = await organizerWallet.sendTransaction({
    to: collaboratorWallet.address,
    value: ethers.parseEther("0.008"),
  });
  await txFundCollabGas.wait();

  // ─── Recorrido Entradas y Experiencias VIP ───────────────────────────────
  const txClaimVip = await tickets.claimTicket(1);
  await txClaimVip.wait();
  const ticketId = await tickets.totalTickets();

  const txCheckIn = await tickets.validateEntry(ticketId);
  await txCheckIn.wait();

  const txVipAttend = await tickets.acknowledgeVipArrival(
    ticketId,
    "Recepcion preferencial confirmada en puerta norte (evidencia demo Fuji)."
  );
  await txVipAttend.wait();

  const txVipExp = await tickets.validateExperience(ticketId, 2);
  await txVipExp.wait();

  // ─── Recorrido Central con Dos Billeteras Separadas (Organización + Colaborador) ─
  const agreedAmount = ethers.parseEther("0.02");

  // 1. Billetera 1 (Organización) registra el trabajo y reserva 0.02 AVAX en el contrato
  const txCreateAndEscrow = await credentials.createWorkOrder(
    {
      orgId: 1,
      eventCode: "TRAMA-SANTIAGO-2026",
      eventTitle: "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
      roleName: "Fotografa Oficial de Escenario",
      conditionsSummary:
        "Cobertura documental de escenario y backstage (40 fotografias editadas, datos sinteticos de demostracion).",
      collaborator: collaboratorWallet.address,
      isPaid: true,
      paymentToken: ethers.ZeroAddress,
      agreedAmount,
      fundImmediately: true,
    },
    { value: agreedAmount }
  );
  await txCreateAndEscrow.wait();
  const workId = await credentials.totalWorks();

  const workAfterEscrow = await credentials.getWork(workId);
  console.log(
    "Reserva verificada en contrato:",
    ethers.formatEther(workAfterEscrow.escrowedAmount),
    "AVAX"
  );

  // 2. Billetera 2 (Colaboradora) firma aceptación de condiciones v1
  const txAccept = await credentials.connect(collaboratorWallet).acceptWorkTerms(workId, 1);
  await txAccept.wait();

  // 3. Billetera 2 (Colaboradora) presenta referencia pública de evidencia
  const txSubmit = await credentials
    .connect(collaboratorWallet)
    .submitWorkEvidence(
      workId,
      "https://trama-avalanche.vercel.app/evidencia-demo/galeria-escenario-2026"
    );
  await txSubmit.wait();

  const collabBalanceBeforeApproval = await ethers.provider.getBalance(
    collaboratorWallet.address
  );

  // 4. Billetera 1 (Responsable autorizado de Org #1) aprueba -> emite Soulbound + libera pago atómico
  const txApproveAndPay = await credentials.approveWork(
    workId,
    collaboratorWallet.address,
    agreedAmount,
    1
  );
  await txApproveAndPay.wait();

  const collabBalanceAfterApproval = await ethers.provider.getBalance(
    collaboratorWallet.address
  );
  const netReceived = collabBalanceAfterApproval - collabBalanceBeforeApproval;
  const credentialId = await credentials.totalCredentials();
  const cred = await credentials.getCredential(credentialId);

  console.log("Pago recibido por Billetera 2:", ethers.formatEther(netReceived), "AVAX");
  console.log("Acreditacion Soulbound emitida #:", credentialId.toString(), "| Titular:", cred.holder);

  manifest.demoEvidence = {
    seededAt: new Date().toISOString(),
    orgId: 1,
    organizationWallet: organizerWallet.address,
    collaboratorDemoAddress: collaboratorWallet.address,
    vipTicketId: Number(ticketId),
    workId: Number(workId),
    credentialId: Number(credentialId),
    agreedAndPaidAvax: ethers.formatEther(netReceived),
    transactions: {
      fundCollaboratorGas: txFundCollabGas.hash,
      claimVipTicket: txClaimVip.hash,
      validateVipEntry: txCheckIn.hash,
      acknowledgeVipArrival: txVipAttend.hash,
      validateVipExperience: txVipExp.hash,
      createAndFundWorkEscrow: txCreateAndEscrow.hash,
      acceptWorkTermsByCollaborator: txAccept.hash,
      submitWorkEvidenceByCollaborator: txSubmit.hash,
      approveAndSettleAtomicPayment: txApproveAndPay.hash,
    },
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log("✓ Evidencia completa de dos billeteras guardada en deployments.json");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
