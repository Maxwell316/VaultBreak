import { FhevmType } from "@fhevm/hardhat-plugin";
import { expect } from "chai";
import { deployments, ethers, fhevm, network } from "hardhat";
import { Vaultbreak } from "../types";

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

/**
 * One full match against the REAL Zama infrastructure on Sepolia (relayer + KMS), not the mock.
 *
 *   npm run deploy:sepolia
 *   npm run test:sepolia
 *
 * The Thief is the funded PRIVATE_KEY account. The Defender is a throwaway wallet created here,
 * funded from the Thief, and swept back at the end.
 */
describe("Vaultbreak (Sepolia, real FHE infrastructure)", function () {
  this.timeout(10 * 60 * 1000);

  let game: Vaultbreak;
  let gameAddress: string;

  before(async function () {
    if (fhevm.isMock) {
      console.warn("This suite only runs on Sepolia: npm run test:sepolia");
      this.skip();
    }
    try {
      const d = await deployments.get("Vaultbreak");
      gameAddress = d.address;
    } catch {
      console.warn("Vaultbreak is not deployed on this network. Run: npm run deploy:sepolia");
      this.skip();
    }
    await fhevm.initializeCLIApi();
    game = (await ethers.getContractAt("Vaultbreak", gameAddress)) as unknown as Vaultbreak;
    console.log(`  Vaultbreak @ ${gameAddress} (chain ${network.config.chainId})`);
  });

  it("plays a full heist: encrypted choices -> FHE comparison -> public decryption -> finalize", async function () {
    const [thief] = await ethers.getSigners();
    const defender = ethers.Wallet.createRandom().connect(ethers.provider);
    const step = (m: string) => console.log(`  - ${m}`);

    // fund the throwaway Defender
    await (await thief.sendTransaction({ to: defender.address, value: ethers.parseEther("0.02") })).wait();
    step(`defender wallet ${defender.address} funded`);

    try {
      // 1. create + join
      let tx = await game.connect(thief).createHeist();
      await tx.wait();
      const id = await game.matchCount();
      step(`heist #${id} created by thief`);

      tx = await game.connect(defender).joinHeist(id);
      await tx.wait();
      expect((await game.getHeist(id)).phase).to.eq(Phase.Setup);
      step("defender joined");

      // 2. defender locks route 1 (main entrance), thief picks 0 (ventilation) -> not detected
      const THIEF_ROUTE = 0;
      const DEFENDED_ROUTE = 1;

      const encD = await fhevm.createEncryptedInput(gameAddress, defender.address).add8(DEFENDED_ROUTE).encrypt();
      tx = await game.connect(defender).submitDefense(id, encD.handles[0], encD.inputProof);
      await tx.wait();
      step("defender locked an encrypted defense");

      // while only one side is in, there is no result handle
      expect(await game.getResultHandle(id)).to.eq(ethers.ZeroHash);

      const encT = await fhevm.createEncryptedInput(gameAddress, thief.address).add8(THIEF_ROUTE).encrypt();
      tx = await game.connect(thief).submitRoute(id, encT.handles[0], encT.inputProof);
      await tx.wait();
      expect((await game.getHeist(id)).phase).to.eq(Phase.AwaitingReveal);
      step("thief locked an encrypted route -> FHE comparison executed on-chain");

      // 3. the opponent cannot read a locked choice, the owner can
      const thiefHandle = await game.connect(thief).getMyChoiceHandle(id);
      expect(await fhevm.userDecryptEuint(FhevmType.euint8, thiefHandle, gameAddress, thief)).to.eq(
        BigInt(THIEF_ROUTE),
      );
      step("thief can privately decrypt their own route");

      // 4. real public decryption through the relayer / KMS, then settle on-chain
      const dec = await fhevm.publicDecrypt([await game.getResultHandle(id), await game.getLootHandle(id)]);
      step("KMS public decryption received");

      tx = await game.finalize(id, dec.abiEncodedClearValues, dec.decryptionProof);
      const receipt = await tx.wait();
      step(`finalized in tx ${receipt!.hash}`);

      const h = await game.getHeist(id);
      expect(h.phase).to.eq(Phase.Completed);
      expect(h.outcome).to.eq(THIEF_ROUTE === DEFENDED_ROUTE ? Outcome.DefenderWins : Outcome.ThiefWins);
      step(
        `outcome: ${Outcome[Number(h.outcome)]}, loot tier: ${Number(h.loot)} (0 none, 1 common, 2 rare, 3 legendary)`,
      );
      expect(Number(h.loot)).to.be.within(1, 3); // the Thief escaped by the comparison, so loot is awarded
    } finally {
      // sweep leftover funds back to the thief
      const bal = await ethers.provider.getBalance(defender.address);
      const fee = await ethers.provider.getFeeData();
      const gas = 21000n * (fee.maxFeePerGas ?? fee.gasPrice ?? 0n) * 2n;
      if (bal > gas) {
        await (await defender.sendTransaction({ to: thief.address, value: bal - gas })).wait();
      }
    }
  });
});
