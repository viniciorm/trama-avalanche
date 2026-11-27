import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("TRAMA — Recorridos Completos y Controles de Seguridad", function () {
  async function deployTramaFixture() {
    const [organizer, operator, approver, vipAttendee, generalAttendee, photographer, soundEngineer, outsider] =
      await ethers.getSigners();

    const DemoUSD = await ethers.getContractFactory("TramaDemoUSD");
    const demoUsd = await DemoUSD.deploy(organizer.address);
    await demoUsd.waitForDeployment();

    const Tickets = await ethers.getContractFactory("TramaTickets");
    const tickets = await Tickets.deploy(
      organizer.address,
      "TRAMA-SANTIAGO-2026",
      "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
      "Colectivo Produccion Austral (Demo)",
      "Santiago · Edicion Demostracion Fuji"
    );
    await tickets.waitForDeployment();

    const Credentials = await ethers.getContractFactory("TramaCredentialsAndEscrow");
    const credentials = await Credentials.deploy(organizer.address);
    await credentials.waitForDeployment();

    // Asignar permisos explícitos
    await tickets.connect(organizer).setOperator(operator.address, true);
    await credentials.connect(organizer).setApprover(approver.address, true);

    return {
      demoUsd,
      tickets,
      credentials,
      organizer,
      operator,
      approver,
      vipAttendee,
      generalAttendee,
      photographer,
      soundEngineer,
      outsider,
    };
  }

  describe("Recorrido A: Asistente VIP y General", function () {
    it("Completa el recorrido VIP de extremo a extremo: emision, ingreso, alerta VIP, atencion y sellos", async function () {
      const { tickets, operator, organizer, vipAttendee } = await loadFixture(deployTramaFixture);

      // 1-2. Asistente reclama entrada VIP (emisión gratuita de demostración identificada)
      await expect(tickets.connect(vipAttendee).claimTicket(1)) // 1 = VIP
        .to.emit(tickets, "TicketIssued");

      const owned = await tickets.getTicketsOfOwner(vipAttendee.address);
      expect(owned.length).to.equal(1);
      expect(owned[0].tier).to.equal(1n); // VIP
      expect(owned[0].isDemoFreeEmission).to.equal(true);
      expect(owned[0].checkedIn).to.equal(false);

      // 4 & 8. Operador autorizado valida ingreso -> genera llegada VIP en panel del organizador
      await expect(tickets.connect(operator).validateEntry(1))
        .to.emit(tickets, "EntryValidated")
        .and.to.emit(tickets, "VipArrivalRegistered");

      const arrivals = await tickets.getVipArrivals();
      expect(arrivals.length).to.equal(1);
      expect(arrivals[0].owner).to.equal(vipAttendee.address);
      expect(arrivals[0].vipAttended).to.equal(false);

      // Organizador registra recepción VIP en sala
      await expect(
        tickets.connect(organizer).acknowledgeVipArrival(1, "Recibida en puerta norte y acreditada pulsera dorada")
      ).to.emit(tickets, "VipArrivalAttended");

      // 6-7. Operador valida experiencia VIP #2 (Soundcheck & Backstage) y #3 (Lounge Dorado)
      await expect(tickets.connect(operator).validateExperience(1, 2))
        .to.emit(tickets, "ExperienceValidated");
      await expect(tickets.connect(operator).validateExperience(1, 3))
        .to.emit(tickets, "ExperienceValidated");

      const [ticketAfter, stamps] = await tickets.getTicketWithStamps(1);
      expect(ticketAfter.checkedIn).to.equal(true);
      expect(ticketAfter.vipAttended).to.equal(true);
      expect(ticketAfter.experiencesCount).to.equal(2n);
      expect(stamps[0].completed).to.equal(false); // Exp 1 no realizada aún
      expect(stamps[1].completed).to.equal(true);  // Exp 2 sellada
      expect(stamps[2].completed).to.equal(true);  // Exp 3 sellada

      const uri = await tickets.tokenURI(1);
      expect(uri).to.contain("data:application/json;base64,");
    });

    it("[Prueba 1] Bloquea operador no autorizado al validar ingreso o experiencia", async function () {
      const { tickets, vipAttendee, outsider, operator } = await loadFixture(deployTramaFixture);
      await tickets.connect(vipAttendee).claimTicket(1);

      await expect(
        tickets.connect(outsider).validateEntry(1)
      ).to.be.revertedWithCustomError(tickets, "AccessControlUnauthorizedAccount");

      await tickets.connect(operator).validateEntry(1);

      await expect(
        tickets.connect(outsider).validateExperience(1, 2)
      ).to.be.revertedWithCustomError(tickets, "AccessControlUnauthorizedAccount");
    });

    it("[Prueba 2] Impide reutilizar el mismo acceso (acceso repetido)", async function () {
      const { tickets, vipAttendee, operator } = await loadFixture(deployTramaFixture);
      await tickets.connect(vipAttendee).claimTicket(1);
      await tickets.connect(operator).validateEntry(1);

      await expect(
        tickets.connect(operator).validateEntry(1)
      ).to.be.revertedWithCustomError(tickets, "TicketAlreadyUsed");
    });

    it("[Prueba 3] Impide que una entrada General utilice un beneficio exclusivo VIP", async function () {
      const { tickets, generalAttendee, operator } = await loadFixture(deployTramaFixture);
      await tickets.connect(generalAttendee).claimTicket(0); // 0 = GENERAL
      await tickets.connect(operator).validateEntry(1);

      // Puede acreditar experiencia general (#1)
      await expect(tickets.connect(operator).validateExperience(1, 1))
        .to.emit(tickets, "ExperienceValidated");

      // Falla al intentar acreditar experiencia VIP (#2)
      await expect(
        tickets.connect(operator).validateExperience(1, 2)
      ).to.be.revertedWithCustomError(tickets, "VipTierRequired");
    });
  });

  describe("Recorrido B: Colaborador Profesional, Pago Automatico y Acreditacion Soulbound", function () {
    it("Completa el caso de la fotografa con reserva en AVAX, aprobacion atomica, pago y perfil publico", async function () {
      const { credentials, organizer, approver, photographer } = await loadFixture(deployTramaFixture);
      const agreedWei = ethers.parseEther("1.5");

      // 1-2. Organización registra trabajo remunerado y reserva fondos en contrato
      await expect(
        credentials.connect(organizer).createWorkOrder(
          {
            eventCode: "TRAMA-SANTIAGO-2026",
            eventTitle: "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
            issuerOrgName: "Colectivo Produccion Austral (Demo)",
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

      // 3. Fotógrafa acepta condiciones vigentes (versión 1)
      await expect(credentials.connect(photographer).acceptWorkTerms(1, 1))
        .to.emit(credentials, "WorkAccepted");

      // 4. Presenta referencia de evidencia
      const evidenceUrl = "https://portafolio-demo.trama.app/entrega/sonar-santiago-galeria-40fotos";
      await expect(credentials.connect(photographer).submitWorkEvidence(1, evidenceUrl))
        .to.emit(credentials, "WorkEvidenceSubmitted");

      // 5-7. Responsable autorizado aprueba -> emite acreditación Soulbound + libera pago atómicamente
      const beforeBalance = await ethers.provider.getBalance(photographer.address);

      await expect(
        credentials.connect(approver).approveWork(1, photographer.address, agreedWei, 1)
      )
        .to.emit(credentials, "CredentialIssued")
        .and.to.emit(credentials, "WorkApprovedAndSettled");

      const afterBalance = await ethers.provider.getBalance(photographer.address);
      expect(afterBalance - beforeBalance).to.equal(agreedWei);

      const work = await credentials.getWork(1);
      expect(work.paymentSettled).to.equal(true);
      expect(work.escrowedAmount).to.equal(0n);
      expect(work.credentialId).to.equal(1n);

      // 8. Consulta de perfil público sin wallet + verificación Soulbound (EIP-5192)
      const holderCreds = await credentials.getCredentialsOfHolder(photographer.address);
      expect(holderCreds.length).to.equal(1);
      expect(holderCreds[0].roleName).to.equal("Fotografa Oficial de Escenario");
      expect(holderCreds[0].evidenceUri).to.equal(evidenceUrl);
      expect(holderCreds[0].revoked).to.equal(false);
      expect(await credentials.locked(1)).to.equal(true);

      // Intento de transferir acreditación profesional falla (Soulbound)
      await expect(
        credentials
          .connect(photographer)
          .transferFrom(photographer.address, organizer.address, 1)
      ).to.be.revertedWithCustomError(credentials, "CredentialNonTransferable");
    });

    it("Soporta otros roles reutilizables (Sonidista) y liquidacion atomica en ERC-20 (tUSD)", async function () {
      const { credentials, demoUsd, organizer, approver, soundEngineer } =
        await loadFixture(deployTramaFixture);
      const usdcAmount = 250n * 10n ** 6n; // 250 tUSD

      await demoUsd.connect(organizer).approve(await credentials.getAddress(), usdcAmount);

      await credentials.connect(organizer).createWorkOrder({
        eventCode: "TRAMA-SANTIAGO-2026",
        eventTitle: "Encuentro TRAMA: Escena, Luz y Sonido 2026 (Demo)",
        issuerOrgName: "Colectivo Produccion Austral (Demo)",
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
        .submitWorkEvidence(1, "https://portafolio-demo.trama.app/entrega/foh-multipista");

      await credentials
        .connect(approver)
        .approveWork(1, soundEngineer.address, usdcAmount, 1);

      expect(await demoUsd.balanceOf(soundEngineer.address)).to.equal(usdcAmount);
    });

    it("[Prueba 4] Bloquea aprobacion de trabajo por alguien sin permisos", async function () {
      const { credentials, organizer, photographer, outsider } = await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("0.5");

      await credentials.connect(organizer).createWorkOrder(
        {
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          issuerOrgName: "Colectivo Austral",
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
      ).to.be.revertedWithCustomError(credentials, "AccessControlUnauthorizedAccount");
    });

    it("[Prueba 5] Bloquea entrega o aprobacion de un trabajo sin aceptacion previa", async function () {
      const { credentials, organizer, approver, photographer } = await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("0.5");

      await credentials.connect(organizer).createWorkOrder(
        {
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          issuerOrgName: "Colectivo Austral",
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
        credentials.connect(approver).approveWork(1, photographer.address, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "TermsNotAccepted");
    });

    it("[Prueba 6] Bloquea deposito incompleto y aprobacion con fondos insuficientes en reserva", async function () {
      const { credentials, organizer, approver, photographer } = await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("1.0");

      // Creado sin fondear reserva todavía
      await credentials.connect(organizer).createWorkOrder({
        eventCode: "TRAMA-SANTIAGO-2026",
        eventTitle: "Encuentro TRAMA",
        issuerOrgName: "Colectivo Austral",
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

      // Intento de fondear menos de lo acordado falla
      await expect(
        credentials.connect(organizer).fundWorkEscrow(1, { value: ethers.parseEther("0.4") })
      ).to.be.revertedWithCustomError(credentials, "InsufficientEscrowDeposit");

      // Intento de aprobar sin fondos reservados falla
      await expect(
        credentials.connect(approver).approveWork(1, photographer.address, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "InsufficientEscrowFunds");
    });

    it("[Prueba 7] Impide pago duplicado e intentos concurrentes (reentrancy)", async function () {
      const { credentials, organizer, approver, photographer } = await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("0.8");

      await credentials.connect(organizer).createWorkOrder(
        {
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          issuerOrgName: "Colectivo Austral",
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
      await credentials.connect(approver).approveWork(1, photographer.address, amount, 1);

      // Segundo intento de aprobar/pagar el mismo trabajo revierte
      await expect(
        credentials.connect(approver).approveWork(1, photographer.address, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "WorkAlreadyApprovedOrPaid");

      // Intento concurrente por reentrada desde contrato receptor malicioso
      const Malicious = await ethers.getContractFactory("RevertingOrReentrantCollaborator");
      const attacker = await Malicious.deploy(await credentials.getAddress(), false, true);
      await attacker.waitForDeployment();
      const attackerAddr = await attacker.getAddress();

      // Incluso si tuviera rol de aprobador, nonReentrant bloquea el cobro doble
      await credentials.connect(organizer).setApprover(attackerAddr, true);
      await credentials.connect(organizer).createWorkOrder(
        {
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          issuerOrgName: "Colectivo Austral",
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
        credentials.connect(approver).approveWork(2, attackerAddr, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "NativePaymentTransferFailed");
    });

    it("[Prueba 8] Exige nueva aceptacion ante cambio de monto o destinatario y bloquea parametros alterados", async function () {
      const { credentials, organizer, approver, photographer, soundEngineer } =
        await loadFixture(deployTramaFixture);
      const originalAmount = ethers.parseEther("1.0");
      const loweredAmount = ethers.parseEther("0.2");

      await credentials.connect(organizer).createWorkOrder(
        {
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          issuerOrgName: "Colectivo Austral",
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

      // Aprobador pasa un destinatario o monto distinto al pactado -> revierte AgreementParametersMismatch
      await expect(
        credentials.connect(approver).approveWork(1, soundEngineer.address, originalAmount, 1)
      ).to.be.revertedWithCustomError(credentials, "AgreementParametersMismatch");

      // Organizador cambia condiciones (monto rebajado) -> incrementa versión a 2 e invalida aceptación v1
      await expect(
        credentials
          .connect(organizer)
          .updateWorkTerms(1, photographer.address, true, ethers.ZeroAddress, loweredAmount, "Condiciones v2")
      ).to.emit(credentials, "WorkTermsUpdated");

      await credentials.connect(organizer).fundWorkEscrow(1, { value: loweredAmount });

      // No se puede aprobar sin que la colaboradora acepte explícitamente la versión 2
      await expect(
        credentials.connect(approver).approveWork(1, photographer.address, loweredAmount, 2)
      ).to.be.revertedWithCustomError(credentials, "TermsNotAccepted");

      // Una vez que acepta la versión 2 y entrega, sí procede
      await credentials.connect(photographer).acceptWorkTerms(1, 2);
      await credentials.connect(photographer).submitWorkEvidence(1, "https://evidencia.demo/v2");
      await expect(
        credentials.connect(approver).approveWork(1, photographer.address, loweredAmount, 2)
      ).to.emit(credentials, "WorkApprovedAndSettled");
    });

    it("[Prueba 9] Revierte atomicamente ante fallo de transferencia sin marcar Pagado", async function () {
      const { credentials, organizer, approver } = await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("0.5");

      const Rejecting = await ethers.getContractFactory("RevertingOrReentrantCollaborator");
      const rejectingCollab = await Rejecting.deploy(await credentials.getAddress(), true, false);
      await rejectingCollab.waitForDeployment();
      const collabAddr = await rejectingCollab.getAddress();

      await credentials.connect(organizer).createWorkOrder(
        {
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          issuerOrgName: "Colectivo Austral",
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
        credentials.connect(approver).approveWork(1, collabAddr, amount, 1)
      ).to.be.revertedWithCustomError(credentials, "NativePaymentTransferFailed");

      // Verifica que el estado sigue Submitted, NO pagado, y el escrow permanece reservado
      const work = await credentials.getWork(1);
      expect(work.paymentSettled).to.equal(false);
      expect(work.status).to.equal(2n); // Submitted
      expect(work.escrowedAmount).to.equal(amount);
    });

    it("[Prueba 10] Permite revocar acreditacion con motivo, conserva historial y NO revierte el pago confirmado", async function () {
      const { credentials, organizer, approver, photographer } = await loadFixture(deployTramaFixture);
      const amount = ethers.parseEther("1.0");

      await credentials.connect(organizer).createWorkOrder(
        {
          eventCode: "TRAMA-SANTIAGO-2026",
          eventTitle: "Encuentro TRAMA",
          issuerOrgName: "Colectivo Austral",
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
      await credentials.connect(approver).approveWork(1, photographer.address, amount, 1);

      const balanceAfterPayment = await ethers.provider.getBalance(photographer.address);

      // Revocación sin motivo falla
      await expect(
        credentials.connect(organizer).revokeCredential(1, "")
      ).to.be.revertedWithCustomError(credentials, "EmptyField");

      // Revocación con motivo válido
      const reason = "Enlace de evidencia reemplazado por solicitud editorial; se emitira nueva acta.";
      await expect(credentials.connect(organizer).revokeCredential(1, reason))
        .to.emit(credentials, "CredentialRevoked");

      const cred = await credentials.getCredential(1);
      expect(cred.revoked).to.equal(true);
      expect(cred.revocationReason).to.equal(reason);
      expect(cred.holder).to.equal(photographer.address);

      const history = await credentials.getCredentialHistory(1);
      expect(history.length).to.equal(2);
      expect(history[0].action).to.equal("ISSUED");
      expect(history[1].action).to.equal("REVOKED");
      expect(history[1].detail).to.equal(reason);

      // El pago confirmado permanece intacto en estado y en saldo de la colaboradora
      const workAfterRevoke = await credentials.getWork(1);
      expect(workAfterRevoke.paymentSettled).to.equal(true);
      expect(await ethers.provider.getBalance(photographer.address)).to.equal(balanceAfterPayment);
    });
  });
});
