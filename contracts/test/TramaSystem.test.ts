import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("TRAMA — Recorridos Completos, Controles y Aislamiento Multi-Organizacion", function () {
  async function deployTramaFixture() {
    const [
      orgAOwner,
      operatorA,
      managerA,
      approverA,
      orgBOwner,
      managerB,
      approverB,
      vipAttendee,
      generalAttendee,
      photographer,
      soundEngineer,
      outsider,
    ] = await ethers.getSigners();

    const DemoUSD = await ethers.getContractFactory("TramaDemoUSD");
    const demoUsd = await DemoUSD.deploy(orgAOwner.address);
    await demoUsd.waitForDeployment();

    const Tickets = await ethers.getContractFactory("TramaTickets");
    const tickets = await Tickets.deploy(
      orgAOwner.address,
      "TRAMA-SANTIAGO-2026",
      "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
      "Colectivo Produccion Austral (Demo)",
      "Santiago · Edicion Demostracion Fuji"
    );
    await tickets.waitForDeployment();

    // Despliega TramaCredentialsAndEscrow creando Org #1 para orgAOwner
    const Credentials = await ethers.getContractFactory("TramaCredentialsAndEscrow");
    const credentials = await Credentials.deploy(
      orgAOwner.address,
      "Colectivo Produccion Austral (Demo)"
    );
    await credentials.waitForDeployment();

    // Registra Org #2 independiente controlada exclusivamente por orgBOwner
    await credentials
      .connect(orgBOwner)
      .registerOrganization("Festival Puerto Sonoro (Org B)");

    // Permisos explícitos aislados por organización
    await tickets.connect(orgAOwner).setOperator(operatorA.address, true);
    await credentials.connect(orgAOwner).setOrgManager(1, managerA.address, true);
    await credentials.connect(orgAOwner).setOrgApprover(1, approverA.address, true);

    await credentials.connect(orgBOwner).setOrgManager(2, managerB.address, true);
    await credentials.connect(orgBOwner).setOrgApprover(2, approverB.address, true);

    return {
      demoUsd,
      tickets,
      credentials,
      orgAOwner,
      operatorA,
      managerA,
      approverA,
      orgBOwner,
      managerB,
      approverB,
      vipAttendee,
      generalAttendee,
      photographer,
      soundEngineer,
      outsider,
    };
  }

  describe("Recorrido A: Asistente VIP y General", function () {
    it("Completa el recorrido VIP de extremo a extremo: emision, ingreso, alerta VIP, atencion y sellos", async function () {
      const { tickets, operatorA, orgAOwner, vipAttendee } = await loadFixture(deployTramaFixture);

      await expect(tickets.connect(vipAttendee).claimTicket(1))
        .to.emit(tickets, "TicketIssued");

      const owned = await tickets.getTicketsOfOwner(vipAttendee.address);
      expect(owned.length).to.equal(1);
      expect(owned[0].tier).to.equal(1n);
      expect(owned[0].isDemoFreeEmission).to.equal(true);

      await expect(tickets.connect(operatorA).validateEntry(1))
        .to.emit(tickets, "EntryValidated")
        .and.to.emit(tickets, "VipArrivalRegistered");

      const arrivals = await tickets.getVipArrivals();
      expect(arrivals.length).to.equal(1);
      expect(arrivals[0].owner).to.equal(vipAttendee.address);

      await expect(
        tickets
          .connect(orgAOwner)
          .acknowledgeVipArrival(1, "Recibida en puerta norte y acreditada pulsera dorada")
      ).to.emit(tickets, "VipArrivalAttended");

      await expect(tickets.connect(operatorA).validateExperience(1, 2))
        .to.emit(tickets, "ExperienceValidated");
      await expect(tickets.connect(operatorA).validateExperience(1, 3))
        .to.emit(tickets, "ExperienceValidated");

      const [ticketAfter, stamps] = await tickets.getTicketWithStamps(1);
      expect(ticketAfter.checkedIn).to.equal(true);
      expect(ticketAfter.vipAttended).to.equal(true);
      expect(ticketAfter.experiencesCount).to.equal(2n);
      expect(stamps[0].completed).to.equal(false);
      expect(stamps[1].completed).to.equal(true);
      expect(stamps[2].completed).to.equal(true);
    });

    it("[Prueba 1] Bloquea operador no autorizado al validar ingreso o experiencia", async function () {
      const { tickets, vipAttendee, outsider, operatorA } = await loadFixture(deployTramaFixture);
      await tickets.connect(vipAttendee).claimTicket(1);

      await expect(
        tickets.connect(outsider).validateEntry(1)
      ).to.be.revertedWithCustomError(tickets, "AccessControlUnauthorizedAccount");

      await tickets.connect(operatorA).validateEntry(1);

      await expect(
        tickets.connect(outsider).validateExperience(1, 2)
      ).to.be.revertedWithCustomError(tickets, "AccessControlUnauthorizedAccount");
    });

    it("[Prueba 2] Impide reutilizar el mismo acceso (acceso repetido)", async function () {
      const { tickets, vipAttendee, operatorA } = await loadFixture(deployTramaFixture);
      await tickets.connect(vipAttendee).claimTicket(1);
      await tickets.connect(operatorA).validateEntry(1);

      await expect(
        tickets.connect(operatorA).validateEntry(1)
      ).to.be.revertedWithCustomError(tickets, "TicketAlreadyUsed");
    });

    it("[Prueba 3] Impide que una entrada General utilice un beneficio exclusivo VIP", async function () {
      const { tickets, generalAttendee, operatorA } = await loadFixture(deployTramaFixture);
      await tickets.connect(generalAttendee).claimTicket(0);
      await tickets.connect(operatorA).validateEntry(1);

      await expect(tickets.connect(operatorA).validateExperience(1, 1))
        .to.emit(tickets, "ExperienceValidated");

      await expect(
        tickets.connect(operatorA).validateExperience(1, 2)
      ).to.be.revertedWithCustomError(tickets, "VipTierRequired");
    });
  });

  describe("Recorrido B: Colaborador Profesional, Pago Automatico y Acreditacion Soulbound", function () {
    it("Completa el caso de la fotografa con reserva en AVAX, aprobacion atomica, pago y perfil publico", async function () {
      const { credentials, orgAOwner, approverA, photographer } =
        await loadFixture(deployTramaFixture);
      const agreedWei = ethers.parseEther("1.5");

      await expect(
        credentials.connect(orgAOwner).createWorkOrder(
          {
            orgId: 1,
            eventCode: "TRAMA-SANTIAGO-2026",
            eventTitle: "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
            roleName: "Fotografa Oficial de Escenario",
            conditionsSummary: "Cobertura fotografica de 40 imagenes editadas en alta resolucion.",
            collaborator: photographer.address,
            isPaid: true,
            paymentToken: ethers.ZeroAddress,
            agreedAmount: agreedWei,
            fundImmediately: true,
          },
          { value: agreedWei }
        )
      ).to.emit(credentials, "WorkCreated");

      await expect(credentials.connect(photographer).acceptWorkTerms(1, 1))
        .to.emit(credentials, "WorkAccepted");

      const evidenceUrl = "https://trama-avalanche.vercel.app/evidencia-demo/sonar-santiago-40fotos";
      await expect(credentials.connect(photographer).submitWorkEvidence(1, evidenceUrl))
        .to.emit(credentials, "WorkEvidenceSubmitted");

      const beforeBalance = await ethers.provider.getBalance(photographer.address);

      await expect(
        credentials.connect(approverA).approveWork(1, photographer.address, agreedWei, 1)
      )
        .to.emit(credentials, "CredentialIssued")
        .and.to.emit(credentials, "WorkApprovedAndSettled");

      const afterBalance = await ethers.provider.getBalance(photographer.address);
      expect(afterBalance - beforeBalance).to.equal(agreedWei);

      const work = await credentials.getWork(1);
      expect(work.orgId).to.equal(1n);
      expect(work.issuerOrgName).to.equal("Colectivo Produccion Austral (Demo)");
      expect(work.paymentSettled).to.equal(true);
      expect(work.escrowedAmount).to.equal(0n);
      expect(work.credentialId).to.equal(1n);

      const holderCreds = await credentials.getCredentialsOfHolder(photographer.address);
      expect(holderCreds.length).to.equal(1);
      expect(holderCreds[0].orgId).to.equal(1n);
      expect(holderCreds[0].roleName).to.equal("Fotografa Oficial de Escenario");
      expect(await credentials.locked(1)).to.equal(true);

      await expect(
        credentials
          .connect(photographer)
          .transferFrom(photographer.address, orgAOwner.address, 1)
      ).to.be.revertedWithCustomError(credentials, "CredentialNonTransferable");
    });

    it("Soporta otros roles reutilizables (Sonidista) y liquidacion atomica en ERC-20 (tUSD)", async function () {
      const { credentials, demoUsd, orgAOwner, approverA, soundEngineer } =
        await loadFixture(deployTramaFixture);
      const usdcAmount = 250n * 10n ** 6n;

      await demoUsd.connect(orgAOwner).approve(await credentials.getAddress(), usdcAmount);

      await credentials.connect(orgAOwner).createWorkOrder({
        orgId: 1,
        eventCode: "TRAMA-SANTIAGO-2026",
        eventTitle: "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
        roleName: "Sonidista Principal FOH",
        conditionsSummary: "Mezcla de sala principal y registro multipista.",
        collaborator: soundEngineer.address,
        isPaid: true,
        paymentToken: await demoUsd.getAddress(),
        agreedAmount: usdcAmount,
        fundImmediately: true,
      });

      await credentials.connect(soundEngineer).acceptWorkTerms(1, 1);
      await credentials
        .connect(soundEngineer)
        .submitWorkEvidence(1, "https://trama-avalanche.vercel.app/evidencia-demo/foh-multipista");

      await credentials
        .connect(approverA)
        .approveWork(1, soundEngineer.address, usdcAmount, 1);

      expect(await demoUsd.balanceOf(soundEngineer.address)).to.equal(usdcAmount);
    });

    it("[Prueba 4] Bloquea aprobacion de trabajo por alguien sin permisos en la organizacion", async function () {
      const { credentials, orgAOwner, photographer, outsider } =
        await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("0.5");

      await credentials.connect(orgAOwner).createWorkOrder(
        {
          orgId: 1,
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          roleName: "Iluminador",
          conditionsSummary: "Diseno de luces",
          collaborator: photographer.address,
          isPaid: true,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: amount,
          fundImmediately: true,
        },
        { value: amount }
      );
      await credentials.connect(photographer).acceptWorkTerms(1, 1);
      await credentials.connect(photographer).submitWorkEvidence(1, "https://evidencia.demo/luces");

      await expect(
        credentials.connect(outsider).approveWork(1, photographer.address, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgApprover");
    });

    it("[Prueba 5] Bloquea entrega o aprobacion de un trabajo sin aceptacion previa", async function () {
      const { credentials, orgAOwner, approverA, photographer } =
        await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("0.5");

      await credentials.connect(orgAOwner).createWorkOrder(
        {
          orgId: 1,
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          roleName: "Productora",
          conditionsSummary: "Produccion general",
          collaborator: photographer.address,
          isPaid: true,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: amount,
          fundImmediately: true,
        },
        { value: amount }
      );

      await expect(
        credentials.connect(photographer).submitWorkEvidence(1, "https://evidencia.demo/prod")
      ).to.be.revertedWithCustomError(credentials, "TermsNotAccepted");

      await expect(
        credentials.connect(approverA).approveWork(1, photographer.address, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "TermsNotAccepted");
    });

    it("[Prueba 6] Bloquea deposito incompleto y aprobacion con fondos insuficientes en reserva", async function () {
      const { credentials, orgAOwner, approverA, photographer } =
        await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("1.0");

      await credentials.connect(orgAOwner).createWorkOrder({
        orgId: 1,
        eventCode: "TRAMA-SANTIAGO-2026",
        eventTitle: "Encuentro TRAMA",
        roleName: "Fotografa",
        conditionsSummary: "Cobertura",
        collaborator: photographer.address,
        isPaid: true,
        paymentToken: ethers.ZeroAddress,
        agreedAmount: amount,
        fundImmediately: false,
      });

      await credentials.connect(photographer).acceptWorkTerms(1, 1);
      await credentials.connect(photographer).submitWorkEvidence(1, "https://evidencia.demo/fotos");

      await expect(
        credentials.connect(orgAOwner).fundWorkEscrow(1, { value: ethers.parseEther("0.4") })
      ).to.be.revertedWithCustomError(credentials, "InsufficientEscrowDeposit");

      await expect(
        credentials.connect(approverA).approveWork(1, photographer.address, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "InsufficientEscrowFunds");
    });

    it("[Prueba 7] Impide pago duplicado e intentos concurrentes (reentrancy)", async function () {
      const { credentials, orgAOwner, approverA, photographer } =
        await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("0.8");

      await credentials.connect(orgAOwner).createWorkOrder(
        {
          orgId: 1,
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          roleName: "Fotografa",
          conditionsSummary: "Cobertura",
          collaborator: photographer.address,
          isPaid: true,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: amount,
          fundImmediately: true,
        },
        { value: amount }
      );
      await credentials.connect(photographer).acceptWorkTerms(1, 1);
      await credentials.connect(photographer).submitWorkEvidence(1, "https://evidencia.demo/1");
      await credentials.connect(approverA).approveWork(1, photographer.address, amount, 1);

      await expect(
        credentials.connect(approverA).approveWork(1, photographer.address, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "WorkAlreadyApprovedOrPaid");

      const Malicious = await ethers.getContractFactory("RevertingOrReentrantCollaborator");
      const attacker = await Malicious.deploy(await credentials.getAddress(), false, true);
      await attacker.waitForDeployment();
      const attackerAddr = await attacker.getAddress();

      await credentials.connect(orgAOwner).setOrgApprover(1, attackerAddr, true);
      await credentials.connect(orgAOwner).createWorkOrder(
        {
          orgId: 1,
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          roleName: "Atacante",
          conditionsSummary: "Test reentrancy",
          collaborator: attackerAddr,
          isPaid: true,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: amount,
          fundImmediately: true,
        },
        { value: amount }
      );
      await attacker.acceptAndSubmit(2, 1, "https://evidencia.demo/reentry");
      await attacker.configureAttack(2, amount, 1);

      await expect(
        credentials.connect(approverA).approveWork(2, attackerAddr, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "NativePaymentTransferFailed");
    });

    it("[Prueba 8] Exige nueva aceptacion ante cambio de monto o destinatario y bloquea parametros alterados", async function () {
      const { credentials, orgAOwner, approverA, photographer, soundEngineer } =
        await loadFixture(deployTramaFixture);
      const originalAmount = ethers.parseEther("1.0");
      const loweredAmount = ethers.parseEther("0.2");

      await credentials.connect(orgAOwner).createWorkOrder(
        {
          orgId: 1,
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          roleName: "Fotografa",
          conditionsSummary: "Condiciones v1",
          collaborator: photographer.address,
          isPaid: true,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: originalAmount,
          fundImmediately: true,
        },
        { value: originalAmount }
      );

      await credentials.connect(photographer).acceptWorkTerms(1, 1);
      await credentials.connect(photographer).submitWorkEvidence(1, "https://evidencia.demo/v1");

      await expect(
        credentials.connect(approverA).approveWork(1, soundEngineer.address, originalAmount, 1)
      ).to.be.revertedWithCustomError(credentials, "AgreementParametersMismatch");

      await expect(
        credentials
          .connect(orgAOwner)
          .updateWorkTerms(1, photographer.address, true, ethers.ZeroAddress, loweredAmount, "Condiciones v2")
      ).to.emit(credentials, "WorkTermsUpdated");

      await credentials.connect(orgAOwner).fundWorkEscrow(1, { value: loweredAmount });

      await expect(
        credentials.connect(approverA).approveWork(1, photographer.address, loweredAmount, 2)
      ).to.be.revertedWithCustomError(credentials, "TermsNotAccepted");

      await credentials.connect(photographer).acceptWorkTerms(1, 2);
      await credentials.connect(photographer).submitWorkEvidence(1, "https://evidencia.demo/v2");
      await expect(
        credentials.connect(approverA).approveWork(1, photographer.address, loweredAmount, 2)
      ).to.emit(credentials, "WorkApprovedAndSettled");
    });

    it("[Prueba 9] Revierte atomicamente ante fallo de transferencia sin marcar Pagado", async function () {
      const { credentials, orgAOwner, approverA } = await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("0.5");

      const Rejecting = await ethers.getContractFactory("RevertingOrReentrantCollaborator");
      const rejectingCollab = await Rejecting.deploy(await credentials.getAddress(), true, false);
      await rejectingCollab.waitForDeployment();
      const collabAddr = await rejectingCollab.getAddress();

      await credentials.connect(orgAOwner).createWorkOrder(
        {
          orgId: 1,
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          roleName: "Artista Visual",
          conditionsSummary: "Visuales en vivo",
          collaborator: collabAddr,
          isPaid: true,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: amount,
          fundImmediately: true,
        },
        { value: amount }
      );

      await rejectingCollab.acceptAndSubmit(1, 1, "https://evidencia.demo/vj");

      await expect(
        credentials.connect(approverA).approveWork(1, collabAddr, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "NativePaymentTransferFailed");

      const work = await credentials.getWork(1);
      expect(work.paymentSettled).to.equal(false);
      expect(work.status).to.equal(2n);
      expect(work.escrowedAmount).to.equal(amount);
    });

    it("[Prueba 10] Permite revocar acreditacion con motivo, conserva historial y NO revierte el pago confirmado", async function () {
      const { credentials, orgAOwner, approverA, photographer } =
        await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("1.0");

      await credentials.connect(orgAOwner).createWorkOrder(
        {
          orgId: 1,
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          roleName: "Fotografa Oficial",
          conditionsSummary: "Cobertura oficial",
          collaborator: photographer.address,
          isPaid: true,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: amount,
          fundImmediately: true,
        },
        { value: amount }
      );
      await credentials.connect(photographer).acceptWorkTerms(1, 1);
      await credentials.connect(photographer).submitWorkEvidence(1, "https://evidencia.demo/album");
      await credentials.connect(approverA).approveWork(1, photographer.address, amount, 1);

      const balanceAfterPayment = await ethers.provider.getBalance(photographer.address);

      await expect(
        credentials.connect(orgAOwner).revokeCredential(1, "")
      ).to.be.revertedWithCustomError(credentials, "EmptyField");

      const reason = "Enlace de evidencia reemplazado por solicitud editorial; se emitira nueva acta.";
      await expect(credentials.connect(orgAOwner).revokeCredential(1, reason))
        .to.emit(credentials, "CredentialRevoked");

      const cred = await credentials.getCredential(1);
      expect(cred.revoked).to.equal(true);
      expect(cred.revocationReason).to.equal(reason);

      const history = await credentials.getCredentialHistory(1);
      expect(history.length).to.equal(2);
      expect(history[0].action).to.equal("ISSUED");
      expect(history[1].action).to.equal("REVOKED");

      const workAfterRevoke = await credentials.getWork(1);
      expect(workAfterRevoke.paymentSettled).to.equal(true);
      expect(await ethers.provider.getBalance(photographer.address)).to.equal(balanceAfterPayment);
    });
  });

  describe("Aislamiento Estricto de Permisos entre Dos Organizaciones Diferentes", function () {
    it("[Aislamiento 1] Solo el propietario raiz de una organizacion puede conceder permisos en ella (ni otra org ni gestores delegados ni el deployer)", async function () {
      const { credentials, orgAOwner, managerA, orgBOwner, outsider } =
        await loadFixture(deployTramaFixture);

      // Org B intenta autorizar gestores o aprobadores en Org A (#1) -> rechazado
      await expect(
        credentials.connect(orgBOwner).setOrgManager(1, outsider.address, true)
      ).to.be.revertedWithCustomError(credentials, "NotOrganizationOwner");

      await expect(
        credentials.connect(orgBOwner).setOrgApprover(1, outsider.address, true)
      ).to.be.revertedWithCustomError(credentials, "NotOrganizationOwner");

      // Incluso el deployer (orgAOwner) NO puede conceder permisos dentro de Org B (#2)
      await expect(
        credentials.connect(orgAOwner).setOrgManager(2, outsider.address, true)
      ).to.be.revertedWithCustomError(credentials, "NotOrganizationOwner");

      await expect(
        credentials.connect(orgAOwner).setOrgApprover(2, outsider.address, true)
      ).to.be.revertedWithCustomError(credentials, "NotOrganizationOwner");

      // Un gestor delegado (managerA) tampoco puede escalar privilegios en su propia Org A
      await expect(
        credentials.connect(managerA).setOrgApprover(1, outsider.address, true)
      ).to.be.revertedWithCustomError(credentials, "NotOrganizationOwner");
    });

    it("[Aislamiento 2] Rechaza creacion, fondeo y modificacion cruzada de condiciones entre Organizacion A y Organizacion B", async function () {
      const { credentials, orgAOwner, orgBOwner, managerB, photographer } =
        await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("0.6");

      // Org B no puede crear trabajos bajo Org #1
      await expect(
        credentials.connect(orgBOwner).createWorkOrder({
          orgId: 1,
          eventCode: "TRAMA-2026",
          eventTitle: "Evento Org A",
          roleName: "Fotografa",
          conditionsSummary: "Intento cruzado",
          collaborator: photographer.address,
          isPaid: false,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: 0,
          fundImmediately: false,
        })
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgManager");

      // Org A crea legítimamente el trabajo #1 (sin fondear aún)
      await credentials.connect(orgAOwner).createWorkOrder({
        orgId: 1,
        eventCode: "TRAMA-2026",
        eventTitle: "Evento Org A",
        roleName: "Fotografa Oficial",
        conditionsSummary: "Condiciones legitimas Org A",
        collaborator: photographer.address,
        isPaid: true,
        paymentToken: ethers.ZeroAddress,
        agreedAmount: amount,
        fundImmediately: false,
      });

      // Ni orgBOwner ni managerB pueden fondear o modificar condiciones del trabajo #1 de Org A
      await expect(
        credentials.connect(orgBOwner).fundWorkEscrow(1, { value: amount })
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgManager");

      await expect(
        credentials
          .connect(orgBOwner)
          .updateWorkTerms(1, orgBOwner.address, true, ethers.ZeroAddress, amount, "Sabotaje Org B")
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgManager");

      await expect(
        credentials
          .connect(managerB)
          .updateWorkTerms(1, managerB.address, false, ethers.ZeroAddress, 0, "Sabotaje Manager B")
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgManager");
    });

    it("[Aislamiento 3] Rechaza aprobaciones cruzadas: aprobadores de Org B (y gestores sin rol aprobador) no pueden aprobar trabajos de Org A", async function () {
      const { credentials, orgAOwner, managerA, approverA, orgBOwner, approverB, photographer } =
        await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("0.4");

      await credentials.connect(orgAOwner).createWorkOrder(
        {
          orgId: 1,
          eventCode: "TRAMA-2026",
          eventTitle: "Evento Org A",
          roleName: "Fotografa",
          conditionsSummary: "Cobertura Org A",
          collaborator: photographer.address,
          isPaid: true,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: amount,
          fundImmediately: true,
        },
        { value: amount }
      );
      await credentials.connect(photographer).acceptWorkTerms(1, 1);
      await credentials.connect(photographer).submitWorkEvidence(1, "https://evidencia.demo/org-a");

      // Propietario de Org B rechazado al intentar aprobar trabajo de Org A
      await expect(
        credentials.connect(orgBOwner).approveWork(1, photographer.address, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgApprover");

      // Aprobador válido de Org B rechazado al intentar aprobar trabajo de Org A
      await expect(
        credentials.connect(approverB).approveWork(1, photographer.address, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgApprover");

      // Gestor de Org A que NO fue autorizado como aprobador tampoco puede aprobar
      await expect(
        credentials.connect(managerA).approveWork(1, photographer.address, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgApprover");

      // Aprobador autorizado específicamente en Org A sí puede aprobar
      await expect(
        credentials.connect(approverA).approveWork(1, photographer.address, amount, 1)
      ).to.emit(credentials, "WorkApprovedAndSettled");
    });

    it("[Aislamiento 4] Rechaza revocaciones cruzadas y mantiene independientes las acreditaciones de Org A y Org B para la misma colaboradora", async function () {
      const { credentials, orgAOwner, approverA, orgBOwner, managerB, approverB, photographer } =
        await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("0.25");

      // Trabajo #1 emitido y aprobado en Org A (#1) -> Credencial #1
      await credentials.connect(orgAOwner).createWorkOrder(
        {
          orgId: 1,
          eventCode: "EVENTO-ORG-A",
          eventTitle: "Encuentro Austral",
          roleName: "Fotografa Principal",
          conditionsSummary: "Cobertura Austral",
          collaborator: photographer.address,
          isPaid: true,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: amount,
          fundImmediately: true,
        },
        { value: amount }
      );
      await credentials.connect(photographer).acceptWorkTerms(1, 1);
      await credentials.connect(photographer).submitWorkEvidence(1, "https://evidencia.demo/austral");
      await credentials.connect(approverA).approveWork(1, photographer.address, amount, 1);

      // Trabajo #2 emitido y aprobado en Org B (#2) -> Credencial #2
      await credentials.connect(orgBOwner).createWorkOrder(
        {
          orgId: 2,
          eventCode: "EVENTO-ORG-B",
          eventTitle: "Festival Puerto Sonoro",
          roleName: "Directora de Fotografia",
          conditionsSummary: "Cobertura Puerto Sonoro",
          collaborator: photographer.address,
          isPaid: true,
          paymentToken: ethers.ZeroAddress,
          agreedAmount: amount,
          fundImmediately: true,
        },
        { value: amount }
      );
      await credentials.connect(photographer).acceptWorkTerms(2, 1);
      await credentials.connect(photographer).submitWorkEvidence(2, "https://evidencia.demo/puerto");
      await credentials.connect(approverB).approveWork(2, photographer.address, amount, 1);

      // Org B intenta revocar Credencial #1 de Org A -> rechazado
      await expect(
        credentials.connect(orgBOwner).revokeCredential(1, "Intento de revocacion ajena")
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgManager");

      await expect(
        credentials.connect(managerB).revokeCredential(1, "Intento manager B")
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgManager");

      // Org A intenta revocar Credencial #2 de Org B -> rechazado
      await expect(
        credentials.connect(orgAOwner).revokeCredential(2, "Intento cruzado desde Org A")
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgManager");

      // Un aprobador que no es gestor tampoco puede revocar acreditaciones
      await expect(
        credentials.connect(approverA).revokeCredential(1, "Intento solo aprobador")
      ).to.be.revertedWithCustomError(credentials, "UnauthorizedOrgManager");

      // Org A revoca legítimamente su propia Credencial #1; la Credencial #2 de Org B sigue vigente
      await expect(
        credentials.connect(orgAOwner).revokeCredential(1, "Reemplazo interno de acta en Org A")
      ).to.emit(credentials, "CredentialRevoked");

      const cred1 = await credentials.getCredential(1);
      const cred2 = await credentials.getCredential(2);
      expect(cred1.revoked).to.equal(true);
      expect(cred2.revoked).to.equal(false);
      expect(cred2.issuerOrgName).to.equal("Festival Puerto Sonoro (Org B)");
    });
  });
});
