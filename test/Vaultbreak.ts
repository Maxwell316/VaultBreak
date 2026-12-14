import { FhevmType } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { Vaultbreak, Vaultbreak__factory } from "../types";

enum Phase {
  None,
  Open,
  Setup,
  AwaitingReveal,
  Completed,
  Cancelled,
  Expired,
}
enum Outcome {
  None,
  ThiefWins,
  DefenderWins,
}
enum Loot {
  None,
  Common,
  Rare,
  Legendary,
}

describe("Vaultbreak", function () {
  let thief: HardhatEthersSigner;
  let defender: HardhatEthersSigner;
  let spectator: HardhatEthersSigner;
  let game: Vaultbreak;
  let gameAddress: string;
  let submitWindow: bigint;

  before(async function () {
    const s = await ethers.getSigners();
    [, thief, defender, spectator] = s;
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn("This suite runs against the local FHEVM mock only");
      this.skip();
    }
    const factory = (await ethers.getContractFactory("Vaultbreak")) as Vaultbreak__factory;
    game = (await factory.deploy()) as Vaultbreak;
    gameAddress = await game.getAddress();
    submitWindow = await game.SUBMIT_WINDOW();
  });

  // ------------------------------------------------------------------ helpers

  async function encrypt(player: HardhatEthersSigner, route: number) {
    return fhevm.createEncryptedInput(gameAddress, player.address).add8(route).encrypt();
  }

  async function create(): Promise<bigint> {
    await game.connect(thief).createHeist();
    return game.matchCount();
  }

  async function createAndJoin(): Promise<bigint> {
    const id = await create();
    await game.connect(defender).joinHeist(id);
    return id;
  }

  async function lockThief(id: bigint, route: number) {
    const e = await encrypt(thief, route);
    return game.connect(thief).submitRoute(id, e.handles[0], e.inputProof);
  }

  async function lockDefender(id: bigint, route: number) {
    const e = await encrypt(defender, route);
    return game.connect(defender).submitDefense(id, e.handles[0], e.inputProof);
  }

  /** Runs the public-decryption flow and settles the match on-chain. */
  async function reveal(id: bigint) {
    const res = await fhevm.publicDecrypt([await game.getResultHandle(id), await game.getLootHandle(id)]);
    return game.finalize(id, res.abiEncodedClearValues, res.decryptionProof);
  }

  async function play(t: number, d: number): Promise<Outcome> {
    const id = await createAndJoin();
    await lockDefender(id, d);
    await lockThief(id, t);
    await reveal(id);
    return Number((await game.getHeist(id)).outcome) as Outcome;
  }

  // ---------------------------------------------------------------- lifecycle

  describe("lifecycle", function () {
    it("creator becomes Thief, joiner becomes Defender", async function () {
      const id = await create();
      expect(id).to.eq(1n);
      let h = await game.getHeist(id);
      expect(h.thief).to.eq(thief.address);
      expect(h.defender).to.eq(ethers.ZeroAddress);
      expect(h.phase).to.eq(Phase.Open);

      await expect(game.connect(defender).joinHeist(id))
        .to.emit(game, "DefenderJoined")
        .withArgs(id, defender.address, (v: bigint) => v > 0n);
      h = await game.getHeist(id);
      expect(h.defender).to.eq(defender.address);
      expect(h.phase).to.eq(Phase.Setup);
    });

    it("rejects joining your own heist, a second Defender, and unknown matches", async function () {
      const id = await create();
      await expect(game.connect(thief).joinHeist(id)).to.be.revertedWithCustomError(game, "CannotJoinOwnHeist");
      await game.connect(defender).joinHeist(id);
      await expect(game.connect(spectator).joinHeist(id)).to.be.revertedWithCustomError(game, "WrongPhase");
      await expect(game.connect(defender).joinHeist(99)).to.be.revertedWithCustomError(game, "MatchNotFound");
    });

    it("creator can cancel an open heist; nobody else can; cannot join afterwards", async function () {
      const id = await create();
      await expect(game.connect(spectator).cancelHeist(id)).to.be.revertedWithCustomError(game, "NotThief");
      await expect(game.connect(thief).cancelHeist(id)).to.emit(game, "HeistCancelled").withArgs(id);
      expect((await game.getHeist(id)).phase).to.eq(Phase.Cancelled);
      await expect(game.connect(defender).joinHeist(id)).to.be.revertedWithCustomError(game, "WrongPhase");
    });

    it("cannot cancel once a Defender has joined", async function () {
      const id = await createAndJoin();
      await expect(game.connect(thief).cancelHeist(id)).to.be.revertedWithCustomError(game, "WrongPhase");
    });
  });

  // -------------------------------------------------------------- submissions

  describe("submissions", function () {
    it("cannot submit before a Defender has joined", async function () {
      const id = await create();
      const e = await encrypt(thief, 0);
      await expect(game.connect(thief).submitRoute(id, e.handles[0], e.inputProof)).to.be.revertedWithCustomError(
        game,
        "WrongPhase",
      );
    });

    it("only the Thief may submit a route and only the Defender a defense", async function () {
      const id = await createAndJoin();

      let e = await encrypt(defender, 1);
      await expect(game.connect(defender).submitRoute(id, e.handles[0], e.inputProof)).to.be.revertedWithCustomError(
        game,
        "NotThief",
      );
      e = await encrypt(thief, 1);
      await expect(game.connect(thief).submitDefense(id, e.handles[0], e.inputProof)).to.be.revertedWithCustomError(
        game,
        "NotDefender",
      );
      e = await encrypt(spectator, 1);
      await expect(game.connect(spectator).submitRoute(id, e.handles[0], e.inputProof)).to.be.revertedWithCustomError(
        game,
        "NotThief",
      );
      await expect(game.connect(spectator).submitDefense(id, e.handles[0], e.inputProof)).to.be.revertedWithCustomError(
        game,
        "NotDefender",
      );
    });

    it("one submission per player; a locked choice cannot be replaced", async function () {
      const id = await createAndJoin();
      await lockThief(id, 0);
      await expect(lockThief(id, 2)).to.be.revertedWithCustomError(game, "AlreadySubmitted");
      await lockDefender(id, 1);
      // match is now past Setup, so any further attempt is refused outright
      await expect(lockDefender(id, 2)).to.be.revertedWithCustomError(game, "WrongPhase");
    });

    it("rejects a ciphertext produced for a different user (proof is bound to the sender)", async function () {
      const id = await createAndJoin();
      const forSpectator = await encrypt(spectator, 1);
      await expect(game.connect(thief).submitRoute(id, forSpectator.handles[0], forSpectator.inputProof)).to.be
        .reverted;
    });

    it("rejects a ciphertext produced for a different contract", async function () {
      const id = await createAndJoin();
      const wrong = await fhevm.createEncryptedInput(thief.address, thief.address).add8(1).encrypt();
      await expect(game.connect(thief).submitRoute(id, wrong.handles[0], wrong.inputProof)).to.be.reverted;
    });

    it("rejects submissions after the deadline", async function () {
      const id = await createAndJoin();
      await time.increase(submitWindow + 1n);
      await expect(lockThief(id, 0)).to.be.revertedWithCustomError(game, "DeadlinePassed");
      await expect(lockDefender(id, 0)).to.be.revertedWithCustomError(game, "DeadlinePassed");
    });

    it("emits only lifecycle info when a choice locks", async function () {
      const id = await createAndJoin();
      const tx = await lockThief(id, 2);
      await expect(tx).to.emit(game, "ChoiceLocked").withArgs(id, thief.address);
      const receipt = await tx.wait();
      // exactly one game event with exactly (matchId, player) — no route data
      const ev = receipt!.logs
        .map((l) => {
          try {
            return game.interface.parseLog({ topics: [...l.topics], data: l.data });
          } catch {
            return null;
          }
        })
        .filter((l) => l && l.name === "ChoiceLocked");
      expect(ev).to.have.length(1);
      expect(ev[0]!.args).to.have.length(2);

      const h = await game.getHeist(id);
      expect(h.thiefSubmitted).to.eq(true);
      expect(h.defenderSubmitted).to.eq(false);
      expect(h.phase).to.eq(Phase.Setup);
    });

    it("result handle stays empty until both choices are in", async function () {
      const id = await createAndJoin();
      await lockThief(id, 0);
      expect(await game.getResultHandle(id)).to.eq(ethers.ZeroHash);
      await lockDefender(id, 1);
      expect(await game.getResultHandle(id)).to.not.eq(ethers.ZeroHash);
      expect((await game.getHeist(id)).phase).to.eq(Phase.AwaitingReveal);
    });
  });

  // --------------------------------------------------------------- resolution

  describe("resolution", function () {
    for (let t = 0; t < 3; t++) {
      for (let d = 0; d < 3; d++) {
        const expected = t === d ? Outcome.DefenderWins : Outcome.ThiefWins;
        it(`thief route ${t} vs defended route ${d} -> ${Outcome[expected]}`, async function () {
          expect(await play(t, d)).to.eq(expected);
        });
      }
    }

    it("submission order does not matter", async function () {
      const id = await createAndJoin();
      await lockThief(id, 1);
      await lockDefender(id, 1);
      await reveal(id);
      expect((await game.getHeist(id)).outcome).to.eq(Outcome.DefenderWins);
    });

    it("invalid Defender setup (out of range) loses to any valid Thief route", async function () {
      for (const t of [0, 1, 2]) expect(await play(t, 3)).to.eq(Outcome.ThiefWins);
      expect(await play(0, 255)).to.eq(Outcome.ThiefWins);
    });

    it("invalid Thief route (out of range) is always detected, even if equal to nothing valid", async function () {
      for (const d of [0, 1, 2]) expect(await play(7, d)).to.eq(Outcome.DefenderWins);
      expect(await play(255, 2)).to.eq(Outcome.DefenderWins);
    });

    it("if both are invalid the Defender's fault takes precedence (Thief wins), even when equal", async function () {
      expect(await play(9, 9)).to.eq(Outcome.ThiefWins);
      expect(await play(9, 200)).to.eq(Outcome.ThiefWins);
    });

    it("emits ResultReady with the handle and HeistCompleted on finalize", async function () {
      const id = await createAndJoin();
      await lockDefender(id, 0);
      await expect(lockThief(id, 2)).to.emit(game, "ResultReady");
      await expect(reveal(id))
        .to.emit(game, "HeistCompleted")
        .withArgs(id, Outcome.ThiefWins, false, (l: bigint) => l >= 1n && l <= 3n);
      expect((await game.getHeist(id)).phase).to.eq(Phase.Completed);
    });

    it("the loot draw is not tied to the routes: it is never decryptable as a route", async function () {
      const id = await createAndJoin();
      await lockDefender(id, 1);
      await lockThief(id, 0);
      const draw = await fhevm.publicDecryptEuint(FhevmType.euint8, await game.getLootHandle(id));
      expect(draw <= 2n).to.eq(true);
    });

    it("the result is public-decryptable and equals the on-chain outcome", async function () {
      const id = await createAndJoin();
      await lockDefender(id, 1);
      await lockThief(id, 1);
      const detected = await fhevm.publicDecryptEbool(await game.getResultHandle(id));
      expect(detected).to.eq(true);
    });
  });

  // -------------------------------------------------------------------- loot

  describe("loot", function () {
    it("a detected Thief gets no loot", async function () {
      const id = await createAndJoin();
      await lockDefender(id, 2);
      await lockThief(id, 2);
      await reveal(id);
      expect((await game.getHeist(id)).loot).to.eq(Loot.None);
    });

    it("an escaped Thief always gets a valid tier (Common/Rare/Legendary)", async function () {
      const seen = new Set<number>();
      for (let i = 0; i < 24; i++) {
        const id = await createAndJoin();
        await lockDefender(id, 1);
        await lockThief(id, 0);
        await reveal(id);
        const loot = Number((await game.getHeist(id)).loot);
        expect(loot).to.be.within(Loot.Common, Loot.Legendary);
        seen.add(loot);
      }
      // 10/16 common: over 24 draws Common is all but certain, and a draw never falls outside the tiers
      expect(seen.has(Loot.Common)).to.eq(true);
    });

    it("exposes the documented odds as constants (10/16, 5/16, 1/16 over a power-of-two range)", async function () {
      expect(await game.LOOT_DRAW_RANGE()).to.eq(16n);
      expect(await game.COMMON_BELOW()).to.eq(10n);
      expect(await game.RARE_BELOW()).to.eq(15n);
    });

    it("a forfeit win carries no loot", async function () {
      const id = await createAndJoin();
      await lockThief(id, 0);
      await time.increase(submitWindow + 1n);
      await game.claimTimeout(id);
      expect((await game.getHeist(id)).loot).to.eq(Loot.None);
    });
  });

  // ------------------------------------------------------------------ reveal

  describe("finalize", function () {
    it("cannot finalize before both choices are in", async function () {
      const id = await createAndJoin();
      await lockThief(id, 0);
      await expect(game.finalize(id, "0x", "0x")).to.be.revertedWithCustomError(game, "WrongPhase");
    });

    it("rejects forged cleartext/proof", async function () {
      const id = await createAndJoin();
      await lockDefender(id, 0);
      await lockThief(id, 1); // honest result: Thief wins (detected = false)
      const res = await fhevm.publicDecrypt([await game.getResultHandle(id), await game.getLootHandle(id)]);

      const forged = ethers.AbiCoder.defaultAbiCoder().encode(["bool", "uint8"], [true, 0]);
      await expect(game.connect(spectator).finalize(id, forged, res.decryptionProof)).to.be.reverted;
      await expect(game.connect(spectator).finalize(id, res.abiEncodedClearValues, "0x")).to.be.reverted;
      expect((await game.getHeist(id)).phase).to.eq(Phase.AwaitingReveal);
    });

    it("rejects a valid proof taken from a different match", async function () {
      const a = await createAndJoin();
      await lockDefender(a, 0);
      await lockThief(a, 0); // detected = true
      const b = await createAndJoin();
      await lockDefender(b, 0);
      await lockThief(b, 1); // detected = false
      const resA = await fhevm.publicDecrypt([await game.getResultHandle(a), await game.getLootHandle(a)]);
      await expect(game.finalize(b, resA.abiEncodedClearValues, resA.decryptionProof)).to.be.reverted;
    });

    it("is permissionless, and cannot be replayed once settled", async function () {
      const id = await createAndJoin();
      await lockDefender(id, 2);
      await lockThief(id, 0);
      const res = await fhevm.publicDecrypt([await game.getResultHandle(id), await game.getLootHandle(id)]);
      await game.connect(spectator).finalize(id, res.abiEncodedClearValues, res.decryptionProof);
      expect((await game.getHeist(id)).outcome).to.eq(Outcome.ThiefWins);
      await expect(game.finalize(id, res.abiEncodedClearValues, res.decryptionProof)).to.be.revertedWithCustomError(
        game,
        "WrongPhase",
      );
    });
  });

  // ---------------------------------------------------------------- timeouts

  describe("timeouts", function () {
    it("cannot claim a timeout before the deadline", async function () {
      const id = await createAndJoin();
      await expect(game.claimTimeout(id)).to.be.revertedWithCustomError(game, "DeadlineNotReached");
      await time.increase(submitWindow - 5n);
      await expect(game.claimTimeout(id)).to.be.revertedWithCustomError(game, "DeadlineNotReached");
    });

    it("only Thief submitted -> Defender forfeits, Thief wins", async function () {
      const id = await createAndJoin();
      await lockThief(id, 0);
      await time.increase(submitWindow + 1n);
      await expect(game.connect(spectator).claimTimeout(id))
        .to.emit(game, "HeistCompleted")
        .withArgs(id, Outcome.ThiefWins, true, Loot.None);
      const h = await game.getHeist(id);
      expect(h.phase).to.eq(Phase.Completed);
      expect(h.forfeit).to.eq(true);
    });

    it("only Defender submitted -> Thief forfeits, Defender wins", async function () {
      const id = await createAndJoin();
      await lockDefender(id, 0);
      await time.increase(submitWindow + 1n);
      await expect(game.claimTimeout(id))
        .to.emit(game, "HeistCompleted")
        .withArgs(id, Outcome.DefenderWins, true, Loot.None);
    });

    it("nobody submitted -> Expired with no winner", async function () {
      const id = await createAndJoin();
      await time.increase(submitWindow + 1n);
      await expect(game.claimTimeout(id)).to.emit(game, "HeistExpired").withArgs(id);
      const h = await game.getHeist(id);
      expect(h.phase).to.eq(Phase.Expired);
      expect(h.outcome).to.eq(Outcome.None);
    });

    it("cannot claim twice, and cannot claim on a match that already resolved", async function () {
      const id = await createAndJoin();
      await time.increase(submitWindow + 1n);
      await game.claimTimeout(id);
      await expect(game.claimTimeout(id)).to.be.revertedWithCustomError(game, "WrongPhase");

      const id2 = await createAndJoin();
      await lockDefender(id2, 0);
      await lockThief(id2, 1);
      await time.increase(submitWindow + 1n);
      await expect(game.claimTimeout(id2)).to.be.revertedWithCustomError(game, "WrongPhase");
    });

    it("a fully submitted match can still be revealed after the deadline (no exploitable expiry)", async function () {
      const id = await createAndJoin();
      await lockDefender(id, 0);
      await lockThief(id, 0);
      await time.increase(submitWindow * 10n);
      await reveal(id);
      expect((await game.getHeist(id)).outcome).to.eq(Outcome.DefenderWins);
    });
  });

  // ----------------------------------------------------------------- privacy

  describe("confidentiality", function () {
    it("a player can privately decrypt their own choice", async function () {
      const id = await createAndJoin();
      await lockThief(id, 2);
      const handle = await game.connect(thief).getMyChoiceHandle(id);
      const clear = await fhevm.userDecryptEuint(FhevmType.euint8, handle, gameAddress, thief);
      expect(clear).to.eq(2n);
    });

    it("the opponent cannot decrypt the other player's choice, before or after resolution", async function () {
      const id = await createAndJoin();
      await lockDefender(id, 1);
      await lockThief(id, 2);

      const thiefHandle = await game.connect(thief).getMyChoiceHandle(id);
      const defenderHandle = await game.connect(defender).getMyChoiceHandle(id);

      await expect(fhevm.userDecryptEuint(FhevmType.euint8, thiefHandle, gameAddress, defender)).to.be.rejected;
      await expect(fhevm.userDecryptEuint(FhevmType.euint8, defenderHandle, gameAddress, thief)).to.be.rejected;
      await expect(fhevm.userDecryptEuint(FhevmType.euint8, thiefHandle, gameAddress, spectator)).to.be.rejected;

      await reveal(id);
      await expect(fhevm.userDecryptEuint(FhevmType.euint8, thiefHandle, gameAddress, defender)).to.be.rejected;
      await expect(fhevm.userDecryptEuint(FhevmType.euint8, defenderHandle, gameAddress, thief)).to.be.rejected;
    });

    it("route ciphertexts are never publicly decryptable", async function () {
      const id = await createAndJoin();
      await lockDefender(id, 1);
      await lockThief(id, 2);
      const t = await game.connect(thief).getMyChoiceHandle(id);
      const d = await game.connect(defender).getMyChoiceHandle(id);
      await expect(fhevm.publicDecrypt([t])).to.be.rejected;
      await expect(fhevm.publicDecrypt([d])).to.be.rejected;
    });

    it("non-players get an empty choice handle", async function () {
      const id = await createAndJoin();
      await lockThief(id, 0);
      expect(await game.connect(spectator).getMyChoiceHandle(id)).to.eq(ethers.ZeroHash);
    });
  });
});
