// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Pqc} from "./Pqc.sol";
import {SignedText} from "./SignedText.sol";

/// @title ReceiptRegistry
/// @notice Records what an AI shopping agent bought and anchors the sealed receipt every party can open.
/// A shop registers by pinning its post-quantum key; a shopping agent places an order that names the
/// native payment it made; the shop confirms the order with an ML-DSA-87 approval; the agent or the shop
/// then anchors the hash of the sealed bundle, with the sealed bytes in an event.
/// @dev Every approval is checked with QoreChain's PQC precompiles through `Pqc.verify`. Each
/// approval's text names the app, the action, the chain, this contract, the signer, what is approved, a
/// single-use nonce and a deadline, so it cannot be reused elsewhere or later.
contract ReceiptRegistry {
    string public constant APP = "receipts-v1";
    string public constant EVM_CHAIN_ID = "9800";
    string public constant COSMOS_CHAIN_ID = "qorechain-diana";

    /// @notice The furthest into the future an approval's deadline may be.
    uint256 public constant MAX_VALIDITY = 1 days;
    /// @notice The largest recipient card, in bytes (a card is about 6.8 KB).
    uint256 public constant MAX_CARD_BYTES = 16384;
    /// @notice The largest sealed bundle, in bytes (three recipients and two signed texts need about 22 KB).
    uint256 public constant MAX_SEALED_BYTES = 65536;
    /// @notice The most parties one bundle can be sealed to.
    uint256 public constant MAX_PARTIES = 8;
    /// @notice The most entries a list call returns.
    uint256 public constant MAX_PAGE = 100;

    struct Order {
        address agent;
        uint64 placedAt;
        bool confirmed;
        address shop;
        bytes32 itemsHash;
        uint256 amount;
        bytes32 paymentTx;
    }

    struct Anchor {
        bytes32 orderId;
        address[] parties;
        bytes32 mandateHash;
        bytes32 paymentTx;
        uint64 anchoredAt;
        uint64 anchoredBlock;
    }

    /// @notice The hash of each registered shop's ML-DSA-87 key; confirmations must come from that key.
    mapping(address shop => bytes32) public shopKeyHash;
    mapping(address account => bytes32) public cardHash;
    /// @notice The block of an account's newest `CardPublished` event, so the card is read without scanning.
    mapping(address account => uint64) public cardBlock;
    mapping(bytes32 orderId => Order) public orders;
    mapping(address signer => mapping(uint256 nonce => bool)) public usedNonce;
    mapping(bytes32 bundleHash => Anchor) private _anchors;
    mapping(address shop => bytes32[]) private _shopOrders;
    mapping(address party => bytes32[]) private _partyBundles;

    event ShopRegistered(address indexed shop, bytes32 keyHash);
    event CardPublished(address indexed account, bytes card);
    event OrderPlaced(
        bytes32 indexed orderId,
        address indexed agent,
        address indexed shop,
        bytes32 itemsHash,
        uint256 amount,
        bytes32 paymentTx
    );
    event OrderConfirmed(bytes32 indexed orderId, address indexed shop);
    event Anchored(
        bytes32 indexed bundleHash,
        bytes32 indexed orderId,
        address[] parties,
        bytes32 mandateHash,
        bytes32 paymentTx,
        bytes sealedBundle
    );

    error NotShop();
    error ShopNotRegistered();
    error KeyChanged();
    error BadOrderId();
    error OrderExists();
    error UnknownOrder();
    error Mismatch();
    error AlreadyConfirmed();
    error NotConfirmed();
    error NotOrderParty();
    error NoCard();
    error CardTooLarge();
    error BadParties();
    error BadBundle();
    error AnchorExists();
    error NonceUsed(uint256 nonce);
    error Expired(uint256 deadline);
    error DeadlineTooFar();

    // ---------------------------------------------------------------- shops

    /// @notice A shop pins its post-quantum key with its signature over `shopText`. Registering again with a
    /// new key replaces the pin.
    function registerShop(address shop, uint256 nonce, uint256 deadline, bytes calldata pqSignature) external {
        if (msg.sender != shop) revert NotShop();
        _checkDeadline(deadline);
        _useNonce(shop, nonce);
        bytes32 keyHash = Pqc.verify(shop, COSMOS_CHAIN_ID, bytes(shopText(shop, nonce, deadline)), pqSignature);
        shopKeyHash[shop] = keyHash;
        emit ShopRegistered(shop, keyHash);
    }

    /// @notice Publishes the caller's recipient card; senders check it against the caller's on-chain keys.
    function publishCard(bytes calldata card) external {
        if (card.length == 0) revert NoCard();
        if (card.length > MAX_CARD_BYTES) revert CardTooLarge();
        cardHash[msg.sender] = keccak256(card);
        cardBlock[msg.sender] = uint64(block.number);
        emit CardPublished(msg.sender, card);
    }

    // --------------------------------------------------------------- orders

    /// @notice The agent records an order for a registered shop and names the native payment it made.
    /// @dev The first 20 bytes of `orderId` must be the agent's address, so nobody can take an order id that
    /// another agent is about to use. The payment is matched to the order by readers (payer, payee, amount
    /// and a memo naming this order id); this contract only records the claim.
    function placeOrder(bytes32 orderId, address shop, bytes32 itemsHash, uint256 amount, bytes32 paymentTx) external {
        if (address(bytes20(orderId)) != msg.sender) revert BadOrderId();
        if (orders[orderId].agent != address(0)) revert OrderExists();
        if (shopKeyHash[shop] == bytes32(0)) revert ShopNotRegistered();
        if (amount == 0 || paymentTx == bytes32(0)) revert Mismatch();
        orders[orderId] = Order(msg.sender, uint64(block.timestamp), false, shop, itemsHash, amount, paymentTx);
        _shopOrders[shop].push(orderId);
        emit OrderPlaced(orderId, msg.sender, shop, itemsHash, amount, paymentTx);
    }

    /// @notice The shop confirms an order with its signature over `confirmText`. The fields must match the
    /// placed order and the signature must come from the key pinned at registration.
    function confirmOrder(
        bytes32 orderId,
        uint256 amount,
        bytes32 itemsHash,
        uint256 nonce,
        uint256 deadline,
        bytes calldata pqSignature
    ) external {
        Order storage order = orders[orderId];
        if (order.agent == address(0)) revert UnknownOrder();
        if (msg.sender != order.shop) revert NotShop();
        if (order.confirmed) revert AlreadyConfirmed();
        if (amount != order.amount || itemsHash != order.itemsHash) revert Mismatch();
        _checkDeadline(deadline);
        _useNonce(msg.sender, nonce);
        bytes memory text = bytes(confirmText(msg.sender, orderId, amount, itemsHash, nonce, deadline));
        if (Pqc.verify(msg.sender, COSMOS_CHAIN_ID, text, pqSignature) != shopKeyHash[msg.sender]) {
            revert KeyChanged();
        }
        order.confirmed = true;
        emit OrderConfirmed(orderId, msg.sender);
    }

    // -------------------------------------------------------------- anchors

    /// @notice The order's agent or shop anchors the hash of the sealed bundle for a confirmed order. Every
    /// party must have published a card. The sealed bundle is emitted, not stored.
    function anchor(
        bytes32 orderId,
        bytes32 bundleHash,
        address[] calldata parties,
        bytes32 mandateHash,
        bytes32 paymentTx,
        bytes calldata sealedBundle
    ) external {
        Order storage order = orders[orderId];
        if (order.agent == address(0)) revert UnknownOrder();
        if (!order.confirmed) revert NotConfirmed();
        if (msg.sender != order.agent && msg.sender != order.shop) revert NotOrderParty();
        if (paymentTx != order.paymentTx) revert Mismatch();
        if (sealedBundle.length == 0 || sealedBundle.length > MAX_SEALED_BYTES || mandateHash == bytes32(0)) {
            revert BadBundle();
        }
        if (_anchors[bundleHash].anchoredAt != 0) revert AnchorExists();
        _checkParties(parties);
        Anchor storage a = _anchors[bundleHash];
        a.orderId = orderId;
        a.parties = parties;
        a.mandateHash = mandateHash;
        a.paymentTx = paymentTx;
        a.anchoredAt = uint64(block.timestamp);
        a.anchoredBlock = uint64(block.number);
        for (uint256 i = 0; i < parties.length; ++i) _partyBundles[parties[i]].push(bundleHash);
        emit Anchored(bundleHash, orderId, parties, mandateHash, paymentTx, sealedBundle);
    }

    // ---------------------------------------------------------------- views

    /// @notice When a bundle was anchored, in which block (its `Anchored` event is in that block alone), for
    /// which order and for which parties. `anchoredAt` is zero for a bundle that was never anchored.
    function status(bytes32 bundleHash)
        external
        view
        returns (
            uint64 anchoredAt,
            uint64 anchoredBlock,
            bytes32 orderId,
            address[] memory parties,
            bytes32 mandateHash,
            bytes32 paymentTx
        )
    {
        Anchor storage a = _anchors[bundleHash];
        return (a.anchoredAt, a.anchoredBlock, a.orderId, a.parties, a.mandateHash, a.paymentTx);
    }

    function shopOrderCount(address shop) external view returns (uint256) {
        return _shopOrders[shop].length;
    }

    /// @notice A page of the shop's order ids, oldest first, at most `MAX_PAGE` per call.
    function shopOrders(address shop, uint256 offset, uint256 limit) external view returns (bytes32[] memory) {
        return _page(_shopOrders[shop], offset, limit);
    }

    function partyBundleCount(address party) external view returns (uint256) {
        return _partyBundles[party].length;
    }

    /// @notice A page of the bundle hashes anchored for `party`, oldest first, at most `MAX_PAGE` per call.
    function partyBundles(address party, uint256 offset, uint256 limit) external view returns (bytes32[] memory) {
        return _page(_partyBundles[party], offset, limit);
    }

    // ---------------------------------------------------------------- texts

    function shopText(address shop, uint256 nonce, uint256 deadline) public view returns (string memory) {
        string[] memory p = new string[](7);
        p[0] = APP;
        p[1] = "shop";
        p[2] = EVM_CHAIN_ID;
        p[3] = SignedText.hexAddress(address(this));
        p[4] = SignedText.hexAddress(shop);
        p[5] = SignedText.decimal(nonce);
        p[6] = SignedText.decimal(deadline);
        return SignedText.join(p);
    }

    function confirmText(
        address shop,
        bytes32 orderId,
        uint256 amount,
        bytes32 itemsHash,
        uint256 nonce,
        uint256 deadline
    ) public view returns (string memory) {
        string[] memory p = new string[](10);
        p[0] = APP;
        p[1] = "confirm";
        p[2] = EVM_CHAIN_ID;
        p[3] = SignedText.hexAddress(address(this));
        p[4] = SignedText.hexAddress(shop);
        p[5] = SignedText.hex32(orderId);
        p[6] = SignedText.decimal(amount);
        p[7] = SignedText.hex32(itemsHash);
        p[8] = SignedText.decimal(nonce);
        p[9] = SignedText.decimal(deadline);
        return SignedText.join(p);
    }

    /// @notice The text the shopper signs in QoreX to give a mandate. The contract does not check mandates; the
    /// shopping agent and the dispute centre do, and this view lets tests hold both sides to one text.
    function mandateText(
        address shopper,
        address agent,
        uint256 maxAmount,
        string calldata category,
        bytes32 shopsHash,
        uint256 expiry,
        uint256 nonce
    ) external view returns (string memory) {
        string[] memory p = new string[](11);
        p[0] = APP;
        p[1] = "mandate";
        p[2] = EVM_CHAIN_ID;
        p[3] = SignedText.hexAddress(address(this));
        p[4] = SignedText.hexAddress(shopper);
        p[5] = SignedText.hexAddress(agent);
        p[6] = SignedText.decimal(maxAmount);
        p[7] = category;
        p[8] = SignedText.hex32(shopsHash);
        p[9] = SignedText.decimal(expiry);
        p[10] = SignedText.decimal(nonce);
        return SignedText.join(p);
    }

    // ------------------------------------------------------------- internal

    function _checkDeadline(uint256 deadline) private view {
        if (block.timestamp > deadline) revert Expired(deadline);
        if (deadline > block.timestamp + MAX_VALIDITY) revert DeadlineTooFar();
    }

    function _useNonce(address signer, uint256 nonce) private {
        if (usedNonce[signer][nonce]) revert NonceUsed(nonce);
        usedNonce[signer][nonce] = true;
    }

    function _checkParties(address[] calldata parties) private view {
        if (parties.length == 0 || parties.length > MAX_PARTIES) revert BadParties();
        for (uint256 i = 0; i < parties.length; ++i) {
            if (parties[i] == address(0)) revert BadParties();
            if (cardHash[parties[i]] == bytes32(0)) revert NoCard();
            for (uint256 j = 0; j < i; ++j) {
                if (parties[j] == parties[i]) revert BadParties();
            }
        }
    }

    function _page(bytes32[] storage list, uint256 offset, uint256 limit) private view returns (bytes32[] memory page) {
        uint256 total = list.length;
        if (offset >= total) return new bytes32[](0);
        uint256 n = total - offset;
        if (limit < n) n = limit;
        if (n > MAX_PAGE) n = MAX_PAGE;
        page = new bytes32[](n);
        for (uint256 i = 0; i < n; ++i) page[i] = list[offset + i];
    }
}
