// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title ContaCoinbaseDeTeste — SÓ PARA TESTES
/// @notice Réplica mínima da lógica de donos (MultiOwnable) da Coinbase Smart Wallet v1.1, para
///         testar o GlinaRecoveryController localmente. Mesmas regras que a recuperação depende:
///         donos guardados como bytes (endereço = abi.encode(address); passkey = abi.encode(x, y)),
///         índices que nunca se repetem, `onlyOwner` aceitando um dono-endereço como msg.sender,
///         `removeOwnerAtIndex` conferindo o dono no índice e recusando remover o último dono.
///         Não valida assinaturas de operação (ERC-4337): aqui o "dono" chama direto.
///         A prova com a implementação real da Coinbase é feita na Base Sepolia.
contract ContaCoinbaseDeTeste {
    mapping(bytes => bool) public isOwnerBytes;
    mapping(uint256 => bytes) private _ownerAtIndex;
    uint256 public nextOwnerIndex;
    uint256 public removedOwnersCount;

    event AddOwner(uint256 indexed index, bytes owner);
    event RemoveOwner(uint256 indexed index, bytes owner);

    error Unauthorized();
    error AlreadyOwner(bytes owner);
    error LastOwner();
    error NoOwnerAtIndex(uint256 index);
    error WrongOwnerAtIndex(uint256 index, bytes expectedOwner, bytes actualOwner);

    constructor(bytes[] memory owners) {
        for (uint256 i; i < owners.length; ++i) _addOwner(owners[i]);
    }

    modifier onlyOwner() {
        if (!(isOwnerAddress(msg.sender) || msg.sender == address(this))) revert Unauthorized();
        _;
    }

    function addOwnerAddress(address owner) external onlyOwner {
        _addOwner(abi.encode(owner));
    }

    function addOwnerPublicKey(bytes32 x, bytes32 y) external onlyOwner {
        _addOwner(abi.encode(x, y));
    }

    function removeOwnerAtIndex(uint256 index, bytes calldata owner) external onlyOwner {
        if (ownerCount() == 1) revert LastOwner();
        bytes memory atual = _ownerAtIndex[index];
        if (atual.length == 0) revert NoOwnerAtIndex(index);
        if (keccak256(atual) != keccak256(owner)) revert WrongOwnerAtIndex(index, owner, atual);
        delete isOwnerBytes[owner];
        delete _ownerAtIndex[index];
        removedOwnersCount++;
        emit RemoveOwner(index, owner);
    }

    /// @notice Executa uma chamada em nome da conta (só donos).
    function execute(address target, uint256 value, bytes calldata data) external payable onlyOwner {
        (bool ok, bytes memory ret) = target.call{value: value}(data);
        if (!ok) {
            assembly {
                revert(add(ret, 32), mload(ret))
            }
        }
    }

    function isOwnerAddress(address account) public view returns (bool) {
        return isOwnerBytes[abi.encode(account)];
    }

    function isOwnerPublicKey(bytes32 x, bytes32 y) external view returns (bool) {
        return isOwnerBytes[abi.encode(x, y)];
    }

    function ownerAtIndex(uint256 index) external view returns (bytes memory) {
        return _ownerAtIndex[index];
    }

    function ownerCount() public view returns (uint256) {
        return nextOwnerIndex - removedOwnersCount;
    }

    function _addOwner(bytes memory owner) private {
        if (isOwnerBytes[owner]) revert AlreadyOwner(owner);
        isOwnerBytes[owner] = true;
        _ownerAtIndex[nextOwnerIndex] = owner;
        emit AddOwner(nextOwnerIndex++, owner);
    }
}
