// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint8, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Vaultbreak
/// @notice Two-player hidden-information heist game on Zama FHEVM.
///         The Thief (match creator) secretly picks an entry route; the Defender (joiner) secretly
///         guards one route. Both choices are encrypted, compared under FHE, and only the final
///         "detected / not detected" bit is ever made publicly decryptable.
///
/// Routes: 0 = ventilation shaft, 1 = main entrance, 2 = underground tunnel.
///
/// Rules
///  - Thief route == Defender route  -> Thief is detected, Defender wins.
///  - Otherwise                      -> heist succeeds, Thief wins.
///  - An out-of-range ciphertext cannot be rejected (a revert would leak validity), so it is
///    penalised instead: an invalid Defender setup loses to the Thief; an invalid Thief route is
///    always detected. If both are invalid the Defender's fault takes precedence (Thief wins).
///  - Loot: when the Thief gets away by the comparison (not by forfeit), they win a loot tier drawn
///    with FHE randomness over 16 equally likely values: Common 10/16, Rare 5/16, Legendary 1/16.
///    The bound is a power of two, so there is no modulo bias. The draw is independent of both
///    routes, so revealing the tier discloses nothing about either choice.
///  - Timeouts (see SUBMIT_WINDOW): if exactly one player submitted, the absent player forfeits;
///    if neither did, the match expires with no winner.
///
/// Privacy
///  - Route ciphertexts are ACL'd to this contract and to their own submitter only; they are never
///    made publicly decryptable, so neither the opponent nor spectators can ever read them.
///  - Only the encrypted `detected` bit and the independent loot draw are made publicly decryptable,
///    once both choices are in.
///  - Events carry lifecycle information only.
/// @author Vaultbreak
contract Vaultbreak is ZamaEthereumConfig {
    // ------------------------------------------------------------------ types

    enum Phase {
        None, //           0: match does not exist
        Open, //           1: created, waiting for a Defender
        Setup, //          2: both players seated, waiting for hidden submissions
        AwaitingReveal, // 3: both choices locked and compared; result awaiting public decryption
        Completed, //      4: outcome settled
        Cancelled, //      5: creator cancelled before anyone joined
        Expired //         6: nobody submitted before the deadline
    }

    enum Outcome {
        None,
        ThiefWins,
        DefenderWins
    }

    enum Loot {
        None, //      no loot (Thief detected, or match decided by forfeit)
        Common, //    10/16
        Rare, //       5/16
        Legendary //   1/16
    }

    struct Heist {
        address thief;
        Phase phase;
        Outcome outcome;
        bool thiefSubmitted;
        bool defenderSubmitted;
        bool forfeit; // true when the outcome was decided by timeout rather than by FHE comparison
        Loot loot; // set on finalize; None unless the Thief escaped by the comparison
        address defender;
        uint40 createdAt;
        uint40 submitDeadline; // set when the Defender joins (unix seconds; uint40 lasts past year 30000)
        euint8 thiefRoute; // encrypted, ACL: this contract + thief
        euint8 defenderRoute; // encrypted, ACL: this contract + defender
        ebool detected; // encrypted result, made publicly decryptable once both are in
        euint8 lootDraw; // encrypted loot draw (0 common, 1 rare, 2 legendary), independent of routes
    }

    // -------------------------------------------------------------- constants

    /// @notice Number of entry routes: 0 ventilation shaft, 1 main entrance, 2 underground tunnel.
    uint8 public constant ROUTE_COUNT = 3;

    /// @notice Loot draw is uniform over 16 values (power of two => no modulo bias).
    uint8 public constant LOOT_DRAW_RANGE = 16;
    /// @notice Draws below this are Common (10/16).
    uint8 public constant COMMON_BELOW = 10;
    /// @notice Draws below this (and >= COMMON_BELOW) are Rare (5/16); the rest are Legendary (1/16).
    uint8 public constant RARE_BELOW = 15;

    /// @notice Time both players have, from the moment the Defender joins, to submit a choice.
    uint40 public constant SUBMIT_WINDOW = 1 hours;

    // ---------------------------------------------------------------- storage

    /// @notice Number of heists ever created; match ids run 1..matchCount.
    uint256 public matchCount;
    mapping(uint256 matchId => Heist heist) private _heists;

    // ----------------------------------------------------------------- events

    /// @notice A heist was created; its creator is the Thief.
    /// @param matchId The new match id.
    /// @param thief   The creator, seated as Thief.
    event HeistCreated(uint256 indexed matchId, address indexed thief);

    // solhint-disable gas-indexed-events
    /// @notice A Defender took the open seat; both players now have until `submitDeadline` to lock in.
    /// @param matchId        The match.
    /// @param defender       The joiner, seated as Defender.
    /// @param submitDeadline Unix time after which an absent player forfeits.
    event DefenderJoined(uint256 indexed matchId, address indexed defender, uint40 submitDeadline);
    // solhint-enable gas-indexed-events

    /// @notice A player locked in an encrypted choice. Reveals only THAT they locked in, never what.
    /// @param matchId The match.
    /// @param player  The player who locked in.
    event ChoiceLocked(uint256 indexed matchId, address indexed player);

    /// @notice Both choices are in and compared; the encrypted result and loot draw await public decryption.
    /// @param matchId        The match.
    /// @param detectedHandle Handle of the encrypted `detected` bit.
    /// @param lootHandle     Handle of the encrypted loot draw.
    event ResultReady(uint256 indexed matchId, bytes32 detectedHandle, bytes32 lootHandle);

    /// @notice The match is settled.
    /// @param matchId The match.
    /// @param outcome Who won.
    /// @param forfeit True if decided by timeout rather than by the encrypted comparison.
    /// @param loot    Loot awarded to the Thief (None unless they escaped by the comparison).
    event HeistCompleted(uint256 indexed matchId, Outcome outcome, bool forfeit, Loot loot);

    /// @notice The creator withdrew a heist before anyone joined.
    /// @param matchId The match.
    event HeistCancelled(uint256 indexed matchId);

    /// @notice Nobody locked in before the deadline; the match ended with no winner.
    /// @param matchId The match.
    event HeistExpired(uint256 indexed matchId);

    // ----------------------------------------------------------------- errors

    /// @notice No match exists with this id.
    /// @param matchId The unknown id.
    error MatchNotFound(uint256 matchId);
    /// @notice The match is not in the phase this action requires.
    /// @param current The match's actual phase.
    error WrongPhase(Phase current);
    /// @notice The creator cannot also take the Defender seat.
    error CannotJoinOwnHeist();
    /// @notice Only the Thief may do this.
    error NotThief();
    /// @notice Only the Defender may do this.
    error NotDefender();
    /// @notice This player has already locked in; choices cannot be replaced.
    error AlreadySubmitted();
    /// @notice The submit deadline has not passed yet.
    /// @param deadline The deadline.
    error DeadlineNotReached(uint40 deadline);
    /// @notice The submit deadline has passed.
    /// @param deadline The deadline.
    error DeadlinePassed(uint40 deadline);

    // -------------------------------------------------------------- lifecycle

    /// @notice Create a heist. The caller becomes the Thief.
    /// @return matchId The new match id.
    function createHeist() external returns (uint256 matchId) {
        matchId = ++matchCount;
        Heist storage h = _heists[matchId];
        h.thief = msg.sender;
        h.phase = Phase.Open;
        h.createdAt = uint40(block.timestamp);
        emit HeistCreated(matchId, msg.sender);
    }

    /// @notice Join an open heist. The caller becomes the Defender.
    /// @param matchId Match to join.
    function joinHeist(uint256 matchId) external {
        Heist storage h = _get(matchId);
        _requirePhase(h, Phase.Open);
        if (msg.sender == h.thief) revert CannotJoinOwnHeist();

        h.defender = msg.sender;
        h.phase = Phase.Setup;
        h.submitDeadline = uint40(block.timestamp) + SUBMIT_WINDOW;
        emit DefenderJoined(matchId, msg.sender, h.submitDeadline);
    }

    /// @notice Creator may withdraw a heist nobody has joined yet.
    /// @param matchId Match to cancel.
    function cancelHeist(uint256 matchId) external {
        Heist storage h = _get(matchId);
        _requirePhase(h, Phase.Open);
        if (msg.sender != h.thief) revert NotThief();

        h.phase = Phase.Cancelled;
        emit HeistCancelled(matchId);
    }

    // ------------------------------------------------------ encrypted choices

    /// @notice Thief locks in their secret entry route (0..2). One submission, no replacement.
    /// @param matchId    Match to play in.
    /// @param encRoute   Encrypted route handle.
    /// @param inputProof Input proof binding the ciphertext to this contract and the caller.
    function submitRoute(uint256 matchId, externalEuint8 encRoute, bytes calldata inputProof) external {
        Heist storage h = _get(matchId);
        _requirePhase(h, Phase.Setup);
        if (msg.sender != h.thief) revert NotThief();
        if (h.thiefSubmitted) revert AlreadySubmitted();
        if (block.timestamp > h.submitDeadline) revert DeadlinePassed(h.submitDeadline);

        euint8 route = FHE.fromExternal(encRoute, inputProof);
        FHE.allowThis(route);
        FHE.allow(route, msg.sender); // submitter may re-read their own choice, nobody else

        h.thiefRoute = route;
        h.thiefSubmitted = true;
        emit ChoiceLocked(matchId, msg.sender);

        _resolveIfReady(matchId, h);
    }

    /// @notice Defender locks in their secret defended route (0..2). One submission, no replacement.
    /// @param matchId    Match to play in.
    /// @param encRoute   Encrypted route handle.
    /// @param inputProof Input proof binding the ciphertext to this contract and the caller.
    function submitDefense(uint256 matchId, externalEuint8 encRoute, bytes calldata inputProof) external {
        Heist storage h = _get(matchId);
        _requirePhase(h, Phase.Setup);
        if (msg.sender != h.defender) revert NotDefender();
        if (h.defenderSubmitted) revert AlreadySubmitted();
        if (block.timestamp > h.submitDeadline) revert DeadlinePassed(h.submitDeadline);

        euint8 route = FHE.fromExternal(encRoute, inputProof);
        FHE.allowThis(route);
        FHE.allow(route, msg.sender);

        h.defenderRoute = route;
        h.defenderSubmitted = true;
        emit ChoiceLocked(matchId, msg.sender);

        _resolveIfReady(matchId, h);
    }

    // ----------------------------------------------------------------- reveal

    /// @notice Settle a match whose encrypted comparison is done. Permissionless: the KMS
    ///         signatures prove the cleartext, so the caller cannot influence the outcome.
    /// @param matchId               Match to settle.
    /// @param abiEncodedClearValues ABI-encoded cleartexts of (`detected`, `lootDraw`), in that order.
    /// @param decryptionProof       KMS decryption proof for those two handles.
    function finalize(uint256 matchId, bytes calldata abiEncodedClearValues, bytes calldata decryptionProof) external {
        Heist storage h = _get(matchId);
        _requirePhase(h, Phase.AwaitingReveal);

        bytes32[] memory handles = new bytes32[](2);
        handles[0] = FHE.toBytes32(h.detected);
        handles[1] = FHE.toBytes32(h.lootDraw);
        FHE.checkSignatures(handles, abiEncodedClearValues, decryptionProof);

        (bool detected, uint8 draw) = abi.decode(abiEncodedClearValues, (bool, uint8));
        h.outcome = detected ? Outcome.DefenderWins : Outcome.ThiefWins;
        // the draw is only meaningful (and only awarded) when the Thief got away
        h.loot = detected ? Loot.None : Loot(uint8(Loot.Common) + draw);
        h.phase = Phase.Completed;
        emit HeistCompleted(matchId, h.outcome, false, h.loot);
    }

    // --------------------------------------------------------------- timeouts

    /// @notice After the submit deadline, settle a match in which a player never locked in.
    ///         Permissionless and deterministic:
    ///           only Thief submitted    -> Defender forfeits, Thief wins
    ///           only Defender submitted -> Thief forfeits, Defender wins
    ///           nobody submitted        -> Expired, no winner
    /// @param matchId Match to settle.
    function claimTimeout(uint256 matchId) external {
        Heist storage h = _get(matchId);
        _requirePhase(h, Phase.Setup);
        if (block.timestamp < h.submitDeadline + 1) revert DeadlineNotReached(h.submitDeadline);

        if (h.thiefSubmitted) {
            // both-submitted matches leave Setup immediately, so the Defender is the absent one
            h.outcome = Outcome.ThiefWins;
        } else if (h.defenderSubmitted) {
            h.outcome = Outcome.DefenderWins;
        } else {
            h.phase = Phase.Expired;
            emit HeistExpired(matchId);
            return;
        }
        h.forfeit = true;
        h.phase = Phase.Completed;
        emit HeistCompleted(matchId, h.outcome, true, Loot.None);
    }

    // ------------------------------------------------------------------ views

    struct HeistView {
        address thief;
        Phase phase;
        Outcome outcome;
        bool thiefSubmitted;
        bool defenderSubmitted;
        bool forfeit;
        Loot loot;
        address defender;
        uint40 createdAt;
        uint40 submitDeadline;
    }

    /// @notice Public, non-secret match state.
    /// @param matchId Match to read.
    /// @return v The public view of the match.
    function getHeist(uint256 matchId) external view returns (HeistView memory v) {
        Heist storage h = _get(matchId);
        v = HeistView({
            thief: h.thief,
            defender: h.defender,
            phase: h.phase,
            outcome: h.outcome,
            thiefSubmitted: h.thiefSubmitted,
            defenderSubmitted: h.defenderSubmitted,
            forfeit: h.forfeit,
            loot: h.loot,
            createdAt: h.createdAt,
            submitDeadline: h.submitDeadline
        });
    }

    /// @notice Handle of the encrypted result (publicly decryptable). Zero until both choices are in.
    /// @param matchId Match to read.
    /// @return The encrypted `detected` bit.
    function getResultHandle(uint256 matchId) external view returns (ebool) {
        return _get(matchId).detected;
    }

    /// @notice Handle of the encrypted loot draw (publicly decryptable). Zero until both choices are in.
    /// @param matchId Match to read.
    /// @return The encrypted loot draw: 0 common, 1 rare, 2 legendary.
    function getLootHandle(uint256 matchId) external view returns (euint8) {
        return _get(matchId).lootDraw;
    }

    /// @notice Handle of the caller's OWN encrypted choice, for private re-decryption by that player.
    /// @param matchId Match to read.
    /// @return The caller's encrypted route, or zero if the caller is not a player.
    function getMyChoiceHandle(uint256 matchId) external view returns (euint8) {
        Heist storage h = _get(matchId);
        if (msg.sender == h.thief) return h.thiefRoute;
        if (msg.sender == h.defender) return h.defenderRoute;
        return euint8.wrap(bytes32(0));
    }

    // --------------------------------------------------------------- internal

    function _get(uint256 matchId) private view returns (Heist storage h) {
        h = _heists[matchId];
        if (h.phase == Phase.None) revert MatchNotFound(matchId);
    }

    function _requirePhase(Heist storage h, Phase expected) private view {
        if (h.phase != expected) revert WrongPhase(h.phase);
    }

    /// @dev Runs in the same tx as the second submission, so no party can resolve early or alone.
    function _resolveIfReady(uint256 matchId, Heist storage h) private {
        if (!(h.thiefSubmitted && h.defenderSubmitted)) return;

        euint8 t = h.thiefRoute;
        euint8 d = h.defenderRoute;

        ebool thiefValid = FHE.le(t, ROUTE_COUNT - 1);
        ebool defenderValid = FHE.le(d, ROUTE_COUNT - 1);

        // detected = defenderValid && (!thiefValid || t == d)
        ebool detected = FHE.and(defenderValid, FHE.or(FHE.not(thiefValid), FHE.eq(t, d)));

        FHE.allowThis(detected);
        FHE.makePubliclyDecryptable(detected);

        // Loot draw: uniform in [0,16) -> tier. Independent of both routes, so it leaks nothing.
        euint8 r = FHE.randEuint8(LOOT_DRAW_RANGE);
        euint8 draw = FHE.select(
            FHE.lt(r, COMMON_BELOW),
            FHE.asEuint8(0),
            FHE.select(FHE.lt(r, RARE_BELOW), FHE.asEuint8(1), FHE.asEuint8(2))
        );
        FHE.allowThis(draw);
        FHE.makePubliclyDecryptable(draw);

        h.detected = detected;
        h.lootDraw = draw;
        h.phase = Phase.AwaitingReveal;
        emit ResultReady(matchId, FHE.toBytes32(detected), FHE.toBytes32(draw));
    }
}
